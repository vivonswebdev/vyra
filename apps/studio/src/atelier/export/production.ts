// Atelier vêtement : pack de production. Une archive ZIP avec, pour chaque pièce imprimée, son fichier
// d'impression à taille réelle (PNG transparent, résolution inscrite dans le fichier), une fiche technique
// PDF, les aperçus, et les fichiers de broderie produits par le moteur quand le projet en a.
// Tout est fabriqué dans le navigateur, sauf la broderie, demandée au serveur (contrôle qualité, historique).
import { safeFileName, type PlanStats, type Thread } from "@vyra/engine";
import { type Atlas, type AtelierLayer, type AtlasInput, fontOf } from "../atlas.js";
import { PIECES, type Garment, type PieceId } from "../garments.js";
import { Pdf } from "./pdf.js";
import { setPngDpi } from "./png.js";
import { zip, type ZipEntry } from "./zip.js";

export interface EmbroideryFiles {
  /** Fichiers produits par le serveur ; vide si l'export est bloqué ou si le projet n'a pas de motif. */
  files: { name: string; label: string; data: Uint8Array }[];
  /** Raisons du blocage par le contrôle qualité, le cas échéant. */
  blocked: string[] | null;
  stats: PlanStats | null;
  threads: Thread[];
  machine: string;
  hoop: string;
}
export interface PackInput {
  projectName: string;
  garmentLabel: string;
  fabricLabel: string;
  atlas: Atlas;
  input: AtlasInput;
  /** Résolution demandée (points par pouce). */
  dpi: number;
  /** Vue 3D telle qu'affichée, pour l'aperçu ; null si la 3D est indisponible. */
  view3d: HTMLCanvasElement | null;
  embroidery: EmbroideryFiles | null;
  /** Texte d'interface dans la langue de la fiche. */
  tr: (key: string, params?: Record<string, string | number>) => string;
  locale: string;
  date: Date;
  onProgress?: (step: string) => void;
}
export interface PackReport {
  prints: { piece: PieceId; name: string; widthCm: number; heightCm: number; widthPx: number; heightPx: number; dpi: number }[];
  /** Images dont la résolution réelle, à leur taille d'impression, est sous le seuil conseillé. */
  lowRes: { name: string; dpi: number }[];
  /** Résolution réellement obtenue (plus basse que demandé si le navigateur refuse de grands canevas). */
  dpi: number;
  embroidery: number;
}
export const LOW_RES_DPI = 150;

const blobOf = (c: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Uint8Array>((res, rej) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error("canvas"))), type, q));
/** Aperçu JPEG (fond blanc) d'un canevas, réduit à maxPx. */
async function jpegOf(src: HTMLCanvasElement, maxPx: number, bg = "#ffffff") {
  const k = Math.min(1, maxPx / Math.max(src.width, src.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { data: await blobOf(c, "image/jpeg", 0.9), w: c.width, h: c.height };
}

/** Patron à plat pour la fiche : devant et dos côte à côte, manches dessous, avec le tissu et les décors. */
function flatPattern(inp: PackInput): HTMLCanvasElement {
  const g = inp.input.garment, R = inp.input.layout.regions, S = inp.atlas.canvas.width / inp.input.layout.width;
  const gap = 6, pad = 4, label = 5, w = 2 * g.W + gap + 2 * pad, h = g.H + g.L + 2 * label + gap + 2 * pad, k = 8; // 8 px par cm
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.font = `600 ${2.6 * k}px system-ui, sans-serif`; ctx.fillStyle = "#3a332d"; ctx.textAlign = "center"; ctx.textBaseline = "top";
  const put = (piece: PieceId, x: number, y: number) => {
    const r = R[piece];
    ctx.drawImage(inp.atlas.canvas, r.x0 * S, r.y0 * S, r.w * S, r.h * S, x * k, y * k, r.w * k, r.h * k);
    ctx.strokeStyle = "#b9b1a8"; ctx.lineWidth = 1; ctx.strokeRect(x * k + 0.5, y * k + 0.5, r.w * k - 1, r.h * k - 1);
    ctx.fillText(`${inp.tr("at.pc." + piece)} · ${Math.round(r.w)} × ${Math.round(r.h)} cm`, (x + r.w / 2) * k, (y + r.h + 1) * k);
  };
  put("front", pad, pad); put("back", pad + g.W + gap, pad);
  const sy = pad + g.H + label + gap;
  put("sleeveL", pad + (g.W - g.circ) / 2, sy); put("sleeveR", pad + g.W + gap + (g.W - g.circ) / 2, sy);
  return c;
}

/** Résolution réelle (dpi) d'un calque image à sa taille d'impression. */
export function imageDpi(pixelWidth: number, widthCm: number): number {
  return Math.round(pixelWidth / (widthCm / 2.54));
}
/** Dimensions d'une pièce du patron (cm). */
export function pieceSize(g: Garment, piece: PieceId): { w: number; h: number } {
  return piece === "front" || piece === "back" ? { w: g.W, h: g.H } : { w: g.circ, h: g.L };
}
/** Nom du fichier d'impression d'une pièce : pièce, dimensions réelles et résolution. */
export function printFileName(pieceLabel: string, wCm: number, hCm: number, dpi: number): string {
  const n = (v: number) => String(Math.round(v * 10) / 10).replace(".", "-");
  return `${safeFileName(pieceLabel).toLowerCase()}_${n(wCm)}x${n(hCm)}cm_${dpi}dpi.png`;
}

export async function buildPack(inp: PackInput): Promise<{ data: Uint8Array; name: string; report: PackReport }> {
  const { tr, input, atlas } = inp, g = input.garment;
  const entries: ZipEntry[] = [];
  const report: PackReport = { prints: [], lowRes: [], dpi: inp.dpi, embroidery: inp.embroidery?.files.length ?? 0 };
  const num = (v: number, d = 1) => v.toLocaleString(inp.locale, { minimumFractionDigits: d, maximumFractionDigits: d });

  // 1. Fichiers d'impression, pièce par pièce. Si le navigateur refuse un canevas de cette taille, on
  //    redescend en résolution (et la fiche le dit) plutôt que de livrer un fichier vide.
  for (const piece of PIECES) {
    inp.onProgress?.(tr("at.ex.stepPrint", { piece: tr("at.pc." + piece) }));
    const size = pieceSize(g, piece);
    let dpi = Math.min(inp.dpi, report.dpi), canvas: HTMLCanvasElement | null = null;
    for (;;) {
      try { canvas = atlas.renderPrint(input, piece, dpi / 2.54); break; } catch (e) {
        if (dpi <= 72) throw e;
        dpi = dpi > 150 ? 150 : 72;
      }
    }
    if (!canvas) continue;
    report.dpi = Math.min(report.dpi, dpi);
    const name = printFileName(tr("at.pc." + piece), size.w, size.h, dpi);
    entries.push({ name: `impressions/${name}`, data: setPngDpi(await blobOf(canvas, "image/png"), dpi) });
    report.prints.push({ piece, name, widthCm: size.w, heightCm: size.h, widthPx: canvas.width, heightPx: canvas.height, dpi });
    canvas.width = canvas.height = 1; // libère la mémoire tout de suite
    await new Promise((r) => setTimeout(r)); // laisse l'interface respirer
  }
  for (const L of input.layers) {
    if (L.kind !== "image" || !L.visible) continue;
    const img = input.images?.get(L.id) as HTMLImageElement | undefined;
    const d = img?.naturalWidth ? imageDpi(img.naturalWidth, L.w) : 0;
    if (d && d < LOW_RES_DPI) report.lowRes.push({ name: L.name || tr("at.image"), dpi: d });
  }

  // 2. Aperçus.
  inp.onProgress?.(tr("at.ex.stepSheet"));
  const v3 = inp.view3d ? await jpegOf(inp.view3d, 1400) : null;
  const v2 = await jpegOf(flatPattern(inp), 1400);
  if (v3) entries.push({ name: "apercus/vue-3d.jpg", data: v3.data });
  entries.push({ name: "apercus/patron.jpg", data: v2.data });

  // 3. Broderie (fichiers du moteur, tels quels).
  for (const f of inp.embroidery?.files ?? []) entries.push({ name: `broderie/${f.name}`, data: f.data });

  // 4. Fiche technique.
  const pdf = new Pdf(), M = 16, RIGHT = pdf.width - M, grey: [number, number, number] = [0.42, 0.38, 0.34], accent: [number, number, number] = [0.55, 0.37, 0.24];
  let y = 0;
  const header = () => {
    pdf.text(M, 17, "VYRA", { size: 15, bold: true, color: accent });
    pdf.text(M + 21, 17, tr("at.ex.sheetTitle"), { size: 11, color: grey });
    pdf.text(RIGHT, 17, inp.date.toLocaleDateString(inp.locale, { year: "numeric", month: "long", day: "numeric" }), { size: 9, color: grey, align: "right" });
    pdf.line(M, 21, RIGHT, 21, accent, 0.4);
    y = 31;
  };
  const room = (h: number) => { if (y + h > pdf.height - 22) { pdf.page(); header(); } };
  const title = (s: string) => { room(16); y += 3; pdf.text(M, y, s, { size: 12, bold: true }); y += 2.5; pdf.line(M, y, RIGHT, y); y += 6; };
  const row = (label: string, value: string) => {
    const lines = pdf.wrap(value, RIGHT - M - 52, 9.5);
    room(lines.length * 4.6 + 1);
    pdf.text(M, y, label, { size: 9.5, color: grey });
    for (const l of lines) { pdf.text(M + 52, y, l, { size: 9.5 }); y += 4.6; }
    y += 0.8;
  };
  /** Tableau : colonnes de largeurs données (mm), ligne d'en-tête puis lignes. */
  const table = (cols: { head: string; w: number }[], rows: string[][]) => {
    room(12);
    let x = M;
    for (const c of cols) { pdf.text(x, y, c.head, { size: 8, bold: true, color: grey }); x += c.w; }
    y += 2; pdf.line(M, y, RIGHT, y); y += 4.6;
    for (const r of rows) {
      const cells = r.map((v, i) => pdf.wrap(v, cols[i].w - 2, 8.5));
      const h = Math.max(...cells.map((c) => c.length)) * 4;
      room(h + 2);
      x = M;
      cells.forEach((c, i) => { c.forEach((l, k) => pdf.text(x, y + k * 4, l, { size: 8.5 })); x += cols[i].w; });
      y += h + 1.4; pdf.line(M, y - 3.6, RIGHT, y - 3.6, [0.9, 0.88, 0.85], 0.15);
    }
    y += 2;
  };
  header();
  pdf.text(M, y + 2, inp.projectName, { size: 19, bold: true });
  y += 9;
  pdf.text(M, y, `${inp.garmentLabel} · ${inp.fabricLabel}`, { size: 10.5, color: grey });
  y += 7;
  {
    // Aperçu 3D à gauche (un tiers), patron à plat à droite (deux tiers).
    const w3 = v3 ? (RIGHT - M - 6) * 0.36 : 0, x2 = v3 ? M + w3 + 6 : M, h = 84;
    if (v3) pdf.image(v3.data, v3.w, v3.h, M, y, w3, h);
    pdf.image(v2.data, v2.w, v2.h, x2, y, RIGHT - x2, h);
    y += h + 5;
    if (v3) pdf.text(M, y, tr("at.ex.cap3d"), { size: 8, color: grey });
    pdf.text(x2, y, tr("at.ex.capPattern"), { size: 8, color: grey });
    y += 6;
  }
  title(tr("at.ex.secGarment"));
  row(tr("at.garment"), inp.garmentLabel);
  row(tr("at.fabricSec"), inp.fabricLabel);
  {
    room(6);
    pdf.text(M, y, tr("at.colorway"), { size: 9.5, color: grey });
    const hex = input.render === "blueprint" ? "#fbfcfd" : input.colorway, n = parseInt(hex.slice(1, 7), 16);
    pdf.rect(M + 52, y - 3.4, 9, 4.4, [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255], [0.6, 0.6, 0.6]);
    pdf.text(M + 64, y, hex.toUpperCase(), { size: 9.5 });
    y += 5.4;
  }
  if (input.finish && input.finish !== "plain" && input.render !== "blueprint") row(tr("at.finish"), tr("at.fi." + input.finish));
  row(tr("at.print"), tr("at.p." + input.printType));
  row(tr("at.ex.patternDims"), PIECES.map((p) => `${tr("at.pc." + p)} ${num(pieceSize(g, p).w, 0)} × ${num(pieceSize(g, p).h, 0)} cm`).join("   ·   "));

  title(tr("at.ex.secPrints"));
  if (report.prints.length) {
    table(
      [{ head: tr("at.piece"), w: 28 }, { head: tr("at.ex.colFile"), w: 76 }, { head: tr("at.ex.colSize"), w: 30 }, { head: tr("at.ex.colPixels"), w: 30 }, { head: "DPI", w: 14 }],
      report.prints.map((p) => [tr("at.pc." + p.piece), p.name, `${num(p.widthCm, 0)} × ${num(p.heightCm, 0)} cm`, `${p.widthPx} × ${p.heightPx}`, String(p.dpi)]),
    );
    y = pdf.paragraph(M, y, tr("at.ex.printNote"), RIGHT - M, { size: 8.5, color: grey }) + 2;
    if (report.dpi < inp.dpi) y = pdf.paragraph(M, y, tr("at.ex.dpiLowered", { asked: inp.dpi, got: report.dpi }), RIGHT - M, { size: 8.5, bold: true }) + 2;
    for (const l of report.lowRes) y = pdf.paragraph(M, y, tr("at.ex.lowRes", { name: l.name, dpi: l.dpi, min: LOW_RES_DPI }), RIGHT - M, { size: 8.5, bold: true }) + 1;
  } else {
    y = pdf.paragraph(M, y, tr("at.ex.noPrints"), RIGHT - M, { size: 9.5, color: grey }) + 2;
  }

  title(tr("at.ex.secLayers"));
  const kind = (L: AtelierLayer) => tr(L.kind === "embroidery" ? "at.k.embroidery" : L.kind === "image" ? "at.image" : L.kind === "shape" ? "at.shape" : "at.text");
  const layerName = (L: AtelierLayer) =>
    L.kind === "embroidery" ? tr("at.embroidery") : L.kind === "image" ? L.name || tr("at.image") : L.kind === "shape" ? tr("at.sh." + L.shape) : L.text.replace(/\s+/g, " ").slice(0, 60);
  const detail = (L: AtelierLayer) =>
    L.kind === "text" ? `${fontOf(L.font).name} · ${L.ink.toUpperCase()} · ${tr("at.ex.capH", { h: num(L.cap) })}`
      : L.kind === "shape" ? L.fill.toUpperCase()
        : L.kind === "image" ? (() => { const im = input.images?.get(L.id) as HTMLImageElement | undefined; return im?.naturalWidth ? `${im.naturalWidth} × ${im.naturalHeight} px · ${imageDpi(im.naturalWidth, L.w)} dpi` : ""; })()
          : tr("at.ex.embReal");
  const shown = input.layers.filter((L) => L.visible);
  if (shown.length) {
    table(
      [{ head: tr("at.ex.colType"), w: 17 }, { head: tr("at.ex.colName"), w: 33 }, { head: tr("at.piece"), w: 23 }, { head: tr("at.ex.colPos"), w: 25 }, { head: tr("at.ex.colSize"), w: 26 }, { head: tr("at.rotate"), w: 14 }, { head: tr("at.ex.colDetail"), w: 40 }],
      shown.map((L) => {
        const b = atlas.boxes.get(L.id);
        return [kind(L), layerName(L), tr("at.pc." + L.piece), L.piece === "sheet" ? "—" : `x ${num(L.x)} · y ${num(L.y)}`, b ? `${num(b.w)} × ${num(b.h)} cm` : "—", `${Math.round(L.rotate)}°`, detail(L)];
      }),
    );
    y = pdf.paragraph(M, y, tr("at.ex.posNote"), RIGHT - M, { size: 8.5, color: grey }) + 2;
  } else {
    y = pdf.paragraph(M, y, tr("at.ex.noLayers"), RIGHT - M, { size: 9.5, color: grey }) + 2;
  }

  title(tr("at.ex.secEmb"));
  const e = inp.embroidery;
  if (!e || (!e.stats && !e.blocked)) {
    y = pdf.paragraph(M, y, tr("at.embEmpty"), RIGHT - M, { size: 9.5, color: grey }) + 2;
  } else {
    if (e.stats) {
      row(tr("at.ex.embSize"), `${num(e.stats.widthMm)} × ${num(e.stats.heightMm)} mm`);
      row(tr("at.ex.embStitches"), e.stats.stitches.toLocaleString(inp.locale));
      row(tr("at.ex.embColors"), String(e.threads.length));
      row(tr("at.ex.embThread"), `${num(e.stats.threadLengthM)} m`);
      row(tr("at.ex.embMachine"), [e.machine, e.hoop].filter(Boolean).join(" · "));
      if (e.threads.length) table(
        [{ head: "#", w: 10 }, { head: tr("at.ex.colThread"), w: 70 }, { head: tr("at.ex.colCode"), w: 50 }, { head: tr("at.fill"), w: 48 }],
        e.threads.map((t, i) => [String(i + 1), t.name, [t.brand, t.code].filter(Boolean).join(" "), t.rgb.toUpperCase()]),
      );
    }
    if (e.files.length) row(tr("at.ex.embFiles"), e.files.map((f) => `${f.name} (${f.label})`).join(", "));
    if (e.blocked) y = pdf.paragraph(M, y, tr("at.ex.embBlocked") + " " + e.blocked.join(" ; "), RIGHT - M, { size: 9, bold: true }) + 2;
    y = pdf.paragraph(M, y, tr("at.ex.embNote"), RIGHT - M, { size: 8.5, color: grey }) + 2;
  }

  title(tr("at.ex.secNotes"));
  y = pdf.paragraph(M, y, tr("at.ex.notes"), RIGHT - M, { size: 9, color: grey });
  const fiche = pdf.build({ title: `${inp.projectName} — ${tr("at.ex.sheetTitle")}` });
  entries.unshift({ name: "fiche-technique.pdf", data: fiche });

  // 5. Mode d'emploi du pack.
  const lines = [
    `VYRA — ${tr("at.ex.packTitle")}`, inp.projectName, inp.date.toISOString().slice(0, 10), "",
    ...entries.map((x) => `  ${x.name}`), "", tr("at.ex.printNote"), "", tr("at.ex.embNote"), "", tr("at.ex.notes"), "",
  ];
  entries.push({ name: tr("at.ex.readme"), data: new TextEncoder().encode("﻿" + lines.join("\r\n")) });
  inp.onProgress?.(tr("at.ex.stepZip"));
  return { data: zip(entries, inp.date), name: `${safeFileName(inp.projectName)}_pack-production.zip`, report };
}
