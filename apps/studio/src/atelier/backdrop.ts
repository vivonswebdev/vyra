// Atelier vêtement : fond de studio photo dessiné en 2D (dégradé, vignettage, ombre de feuillage portée),
// utilisé comme arrière-plan de la scène 3D et donc présent sur la photo exportée.

/** Ombre portée sur le mur : aucune, feuillage, fenêtre à croisillons, stores. */
export type ShadowKind = "none" | "leaves" | "window" | "blinds";
export interface Backdrop { color: string; shadow: ShadowKind }

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0xd8d2c8;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (c: [number, number, number], t: [number, number, number], k: number) =>
  `rgb(${c.map((v, i) => Math.round(v + (t[i] - v) * k)).join(",")})`;

/** Générateur pseudo-aléatoire déterministe : le feuillage est le même à chaque rendu. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function drawBackdrop(canvas: HTMLCanvasElement, w: number, h: number, b: Backdrop) {
  canvas.width = Math.max(2, Math.round(w));
  canvas.height = Math.max(2, Math.round(h));
  const ctx = canvas.getContext("2d")!;
  const c = rgb(b.color), white: [number, number, number] = [255, 255, 255], black: [number, number, number] = [0, 0, 0];
  const W = canvas.width, H = canvas.height;
  // Mur éclairé au centre, plus sombre vers les bords ; sol légèrement plus clair sous le vêtement.
  const g = ctx.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.05, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, mix(c, white, 0.16));
  g.addColorStop(0.55, mix(c, black, 0.04));
  g.addColorStop(1, mix(c, black, 0.3));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Fenêtre et stores : le mur passe dans la pénombre, sauf la tache de lumière de la fenêtre, traversée
  // par l'ombre des croisillons ou des lames. Tout est flouté par ombre portée (compatible Safari).
  if (b.shadow === "window" || b.shadow === "blinds") {
    const off = 100000, s = Math.min(W, H) / 900, blur = Math.max(6, Math.round(22 * s));
    ctx.fillStyle = mix(c, black, 0.2); ctx.globalAlpha = 0.55; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    // Tache de lumière : un parallélogramme incliné, comme un soleil bas par une fenêtre.
    const x0 = W * 0.12, y0 = H * 0.06, ww = W * 0.72, hh = H * 0.78, skew = W * 0.16;
    const quad = (ax: number, ay: number, bx: number, by: number, t0: number, t1: number, u0: number, u1: number) => {
      // Coin (u, t) du parallélogramme : u en largeur, t en hauteur, avec l'inclinaison.
      const P = (u: number, t: number): [number, number] => [ax + (bx - ax) * u + skew * t, ay + (by - ay) * t];
      const pts = [P(u0, t0), P(u1, t0), P(u1, t1), P(u0, t1)];
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x - off, y) : ctx.moveTo(x - off, y))); ctx.closePath(); ctx.fill();
    };
    ctx.save();
    ctx.shadowOffsetX = off; ctx.shadowBlur = blur; ctx.fillStyle = "#000";
    ctx.shadowColor = mix(c, white, 0.42);
    quad(x0, y0, x0 + ww, y0 + hh, 0, 1, 0, 1);
    ctx.shadowColor = mix(c, black, 0.3); ctx.shadowBlur = Math.round(blur * 0.7); ctx.globalAlpha = 0.75;
    if (b.shadow === "window") {
      for (const u of [1 / 3, 2 / 3]) quad(x0, y0, x0 + ww, y0 + hh, 0, 1, u - 0.012, u + 0.012);
      for (const t of [0.34, 0.67]) quad(x0, y0, x0 + ww, y0 + hh, t - 0.009, t + 0.009, 0, 1);
    } else {
      for (let i = 0; i < 15; i++) { const t = (i + 0.5) / 15; quad(x0, y0, x0 + ww, y0 + hh, t - 0.014, t + 0.014, 0, 1); }
    }
    ctx.restore();
  }
  if (b.shadow === "leaves") {
    // Ombre de feuillage : feuilles floues, groupées en branches, venant du haut à droite.
    const r = rand(7), s = Math.min(W, H) / 900;
    // Flou par ombre portée (ctx.filter n'existe pas dans Safari) : les feuilles sont dessinées hors du
    // canevas, seule leur ombre floue y revient.
    const off = 100000;
    ctx.save();
    ctx.shadowColor = mix(c, black, 0.32);
    ctx.shadowBlur = Math.max(6, Math.round(26 * s));
    ctx.shadowOffsetX = off;
    ctx.fillStyle = "#000";
    ctx.globalAlpha = 0.5;
    for (let br = 0; br < 7; br++) {
      let x = W * (0.55 + r() * 0.55), y = H * (-0.05 + r() * 0.55);
      const dir = Math.PI * (0.75 + r() * 0.35);
      for (let i = 0; i < 16; i++) {
        x += Math.cos(dir) * 26 * s + (r() - 0.5) * 30 * s;
        y += Math.sin(dir) * 26 * s + (r() - 0.5) * 30 * s;
        const len = (26 + r() * 30) * s, wid = len * (0.38 + r() * 0.15);
        ctx.save();
        ctx.translate(x - off, y);
        ctx.rotate(r() * Math.PI);
        ctx.beginPath();
        ctx.ellipse(0, 0, len, wid, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // Vignettage final, léger.
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}
