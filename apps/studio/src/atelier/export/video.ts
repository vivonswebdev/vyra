// Atelier vêtement : vidéo de broderie, au format vertical (1080 × 1920) pour Reels, TikTok et Shorts.
// Le motif du projet se brode point par point dans l'ordre réel du moteur, puis le vêtement tourne en 3D.
// Enregistrée dans le navigateur (MediaRecorder) : rien n'est envoyé au serveur. Durée : une douzaine de
// secondes, en temps réel. Le déroulé (pur, testable) est séparé de l'enregistrement.
import { STITCH, stitchThreadIndex, type Plan } from "@vyra/engine";

export const VIDEO_W = 1080;
export const VIDEO_H = 1920;
export const VIDEO_FPS = 30;

export interface VideoPlan { intro: number; stitch: number; reveal: number; spin: number; outro: number; total: number }
/** Durées (secondes) des séquences selon ce que le projet contient. */
export function videoPlan(hasEmbroidery: boolean, has3d: boolean): VideoPlan {
  const intro = 0.7, stitch = hasEmbroidery ? 6 : 0, reveal = hasEmbroidery ? 0.9 : 0, spin = has3d ? 5 : 0, outro = 0.8;
  return { intro, stitch, reveal, spin, outro, total: intro + stitch + reveal + spin + outro };
}
export type VideoPhase = "intro" | "stitch" | "reveal" | "spin" | "outro";
/** Séquence en cours à l'instant t, et avancement (0 à 1) dans cette séquence. */
export function phaseAt(p: VideoPlan, t: number): { phase: VideoPhase; k: number } {
  let a = 0;
  for (const phase of ["intro", "stitch", "reveal", "spin", "outro"] as const) {
    const d = p[phase];
    if (d > 0 && t < a + d) return { phase, k: Math.max(0, (t - a) / d) };
    a += d;
  }
  return { phase: "outro", k: 1 };
}
/** Nombre de points brodés à l'avancement k : départ et arrivée ralentis, milieu soutenu. */
export function stitchesAt(total: number, k: number): number {
  const e = k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  return Math.round(total * e);
}
/** Format d'enregistrement pris en charge par ce navigateur (MP4 de préférence), ou null. */
export function pickVideoMime(supported: (mime: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  for (const [mime, ext] of [["video/mp4;codecs=avc1.42E01E", "mp4"], ["video/mp4", "mp4"], ["video/webm;codecs=vp9", "webm"], ["video/webm;codecs=vp8", "webm"], ["video/webm", "webm"]] as const) {
    if (supported(mime)) return { mime, ext };
  }
  return null;
}

export interface VideoInput {
  title: string;
  /** Ligne sous le titre (vêtement, tissu). */
  subtitle: string;
  /** Texte de la séquence de broderie : compteur de points, avec {n} et {total}. */
  counter: (n: number, total: number) => string;
  /** Mention finale. */
  credit: string;
  /** Couleur du tissu (fond de la séquence de broderie). */
  fabric: string;
  /** Plan du moteur (points dans l'ordre de broderie) et rendu réaliste final ; null sans motif. */
  plan: Plan | null;
  art: HTMLCanvasElement | null;
  /** Canevas de la vue 3D et commande d'angle (radians) ; null si la 3D est indisponible. */
  view3d: HTMLCanvasElement | null;
  setAngle: (theta: number) => void;
  onProgress?: (fraction: number) => void;
}

const lum = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

/** Enregistre la vidéo et la rend avec son extension. Rejette si l'enregistrement vidéo n'est pas possible. */
export async function recordVideo(inp: VideoInput): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const fmt = typeof MediaRecorder === "function" ? pickVideoMime((m) => MediaRecorder.isTypeSupported(m)) : null;
  const c = document.createElement("canvas");
  c.width = VIDEO_W; c.height = VIDEO_H;
  const ctx = c.getContext("2d");
  if (!fmt || !ctx || typeof c.captureStream !== "function") throw new Error("video-unsupported");
  const W = VIDEO_W, H = VIDEO_H, dark = lum(inp.fabric) < 0.5, ink = dark ? "#f6f1e8" : "#2a1b13", soft = dark ? "rgba(246,241,232,.7)" : "rgba(42,27,19,.65)";
  const plan = inp.plan && inp.plan.stitches.length ? inp.plan : null;
  const vp = videoPlan(!!plan, !!inp.view3d);

  // Broderie : dessinée au fur et à mesure sur un calque gardé d'une image à l'autre (seuls les nouveaux points).
  const layer = document.createElement("canvas");
  layer.width = W; layer.height = H;
  const lctx = layer.getContext("2d")!;
  let drawn = 0, needle: [number, number] | null = null, box = { x: 0, y: 0, w: 0, h: 0 }, k = 1;
  const idx = plan ? stitchThreadIndex(plan) : null;
  if (plan) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of plan.stitches) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
    k = Math.min((W * 0.78) / Math.max(1, x1 - x0), (H * 0.5) / Math.max(1, y1 - y0)); // pixels par mm
    box = { w: (x1 - x0) * k, h: (y1 - y0) * k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: H * 0.47 - ((y1 - y0) * k) / 2 - y0 * k };
    lctx.lineCap = "round"; lctx.lineJoin = "round";
  }
  const stitchTo = (n: number) => {
    if (!plan || !idx) return;
    for (let i = Math.max(1, drawn); i < n; i++) {
      const a = plan.stitches[i - 1], b = plan.stitches[i];
      if (b.c !== STITCH) continue;
      needle = [box.x + b.x * k, box.y + b.y * k];
      if (a.c !== STITCH && i > 1 && plan.stitches[i - 2]?.c !== STITCH) continue;
      const rgb = plan.threads[Math.max(0, idx[i])]?.rgb ?? "#888888";
      // Un point : le fil, puis un reflet plus clair et plus fin par-dessus (brillance du fil).
      lctx.strokeStyle = rgb; lctx.lineWidth = Math.max(2, 0.38 * k);
      lctx.beginPath(); lctx.moveTo(box.x + a.x * k, box.y + a.y * k); lctx.lineTo(needle[0], needle[1]); lctx.stroke();
      lctx.strokeStyle = "rgba(255,255,255,.28)"; lctx.lineWidth = Math.max(1, 0.12 * k);
      lctx.beginPath(); lctx.moveTo(box.x + a.x * k, box.y + a.y * k - 0.08 * k); lctx.lineTo(needle[0], needle[1] - 0.08 * k); lctx.stroke();
    }
    drawn = Math.max(drawn, n);
  };

  const fabricBg = () => {
    ctx.fillStyle = inp.fabric; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.47, W * 0.2, W / 2, H * 0.5, H * 0.75);
    g.addColorStop(0, "rgba(255,255,255,.07)"); g.addColorStop(1, "rgba(0,0,0,.22)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
  const text = (s: string, y: number, size: number, weight: number, color: string, alpha = 1, spacing = 0) => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `${weight} ${size}px "Inter Variable", Inter, system-ui, sans-serif`;
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${spacing}px`;
    let t = s;
    while (t.length > 4 && ctx.measureText(t).width > W - 120) t = t.slice(0, -2);
    ctx.fillText(t === s ? s : t + "…", W / 2, y);
    ctx.restore();
  };
  const cover3d = (alpha: number) => {
    const v = inp.view3d;
    if (!v || !v.width || !v.height) return;
    // Cadrage serré sur le vêtement (au centre de la vue), remonté pour laisser la place au texte.
    const s = Math.max(W / v.width, H / v.height) * 1.3, w = v.width * s, h = v.height * s;
    ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(v, (W - w) / 2, (H - h) / 2 - H * 0.03, w, h); ctx.restore();
    // Bandeau sombre en bas pour la lisibilité du texte.
    const g = ctx.createLinearGradient(0, H * 0.72, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${0.55 * alpha})`);
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.72, W, H * 0.28);
  };
  const embroidery = (realistic: number) => {
    ctx.drawImage(layer, 0, 0);
    if (realistic > 0 && inp.art) { ctx.save(); ctx.globalAlpha = realistic; ctx.drawImage(inp.art, (W - box.w) / 2, H * 0.47 - box.h / 2, box.w, box.h); ctx.restore(); }
  };
  const frame = (t: number) => {
    const { phase, k: q } = phaseAt(vp, t);
    if (phase === "spin" || (phase === "outro" && inp.view3d)) {
      if (phase === "spin") inp.setAngle(q * Math.PI * 2);
      if (plan && phase === "spin" && q < 0.12) { fabricBg(); embroidery(1); cover3d(q / 0.12); } else cover3d(1);
      text(inp.title, H - 250, 62, 700, "#f6f1e8");
      text(inp.subtitle, H - 180, 34, 500, "rgba(246,241,232,.8)");
      text(inp.credit, H - 96, 30, 700, "#d8b892", phase === "outro" ? 1 : 0.85, 6);
      return;
    }
    fabricBg();
    if (phase === "intro") {
      text(inp.title, H * 0.44, 84, 700, ink, Math.min(1, q * 2.2));
      text(inp.subtitle, H * 0.44 + 92, 36, 500, soft, Math.min(1, Math.max(0, q * 2.2 - 0.4)));
    } else {
      const total = plan?.stitches.length ?? 0, n = phase === "stitch" ? stitchesAt(total, q) : total;
      stitchTo(n);
      embroidery(phase === "stitch" ? 0 : phase === "reveal" ? Math.min(1, q * 1.6) : 1);
      if (phase === "stitch" && needle && n < total) {
        ctx.fillStyle = dark ? "#ffffff" : "#2a1b13"; ctx.beginPath(); ctx.arc(needle[0], needle[1], 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = dark ? "rgba(255,255,255,.45)" : "rgba(42,27,19,.4)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(needle[0], needle[1], 20, 0, Math.PI * 2); ctx.stroke();
      }
      text(inp.title, 190, 58, 700, ink);
      if (total) text(inp.counter(n, total), H - 250, 36, 600, soft);
    }
    text(inp.credit, H - 96, 30, 700, dark ? "#d8b892" : "#8b5e3c", 0.9, 6);
  };

  const stream = c.captureStream(VIDEO_FPS), chunks: Blob[] = [];
  const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: 8_000_000 });
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>((res, rej) => { rec.onstop = () => res(); rec.onerror = () => rej(new Error("video-record")); });
  frame(0);
  rec.start(250);
  const t0 = performance.now();
  await new Promise<void>((res) => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      frame(Math.min(t, vp.total - 0.001));
      inp.onProgress?.(Math.min(1, t / vp.total));
      if (t >= vp.total) res(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((tr) => tr.stop());
  inp.setAngle(0);
  return { blob: new Blob(chunks, { type: fmt.mime.split(";")[0] }), ext: fmt.ext };
}
