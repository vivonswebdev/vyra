// Écrivain PDF minimal pour la fiche technique : texte (Helvetica, accents d'Europe de l'Ouest), traits,
// aplats et images JPEG, sur des pages A4. Unités : millimètres, origine en haut à gauche. Pur TypeScript.
const MM = 72 / 25.4;
// Largeurs Helvetica (millièmes de corps), caractères 32 à 126.
const W = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const CP1252: Record<string, number> = { "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97, "œ": 0x9c, "Œ": 0x8c, " ": 0x20, " ": 0x20, "″": 0x22, "′": 0x27, "•": 0x95, "‑": 0x2d, "−": 0x2d, "≥": 0x3e, "≤": 0x3c };

/** Texte → octets WinAnsi ; un caractère hors de ce jeu devient « ? ». */
export function winAnsi(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    out.push(CP1252[ch] ?? (c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : 0x3f));
  }
  return out;
}
/** Vrai si tout le texte s'écrit avec le jeu de caractères de la fiche. */
export const fitsWinAnsi = (s: string) => !winAnsi(s).includes(0x3f) || s.includes("?");

export interface TextOpts { size?: number; bold?: boolean; color?: [number, number, number]; align?: "left" | "right" | "center" }
interface Img { id: number; data: Uint8Array; w: number; h: number }

export class Pdf {
  readonly width = 210;
  readonly height = 297;
  private pages: string[] = [];
  private images: Img[] = [];
  private cur = "";

  constructor() { this.page(); }
  page() { if (this.cur || this.pages.length) this.pages.push(this.cur); this.cur = ""; }
  get pageCount() { return this.pages.length + 1; }

  /** Largeur d'un texte en mm. */
  textWidth(s: string, size = 10, bold = false): number {
    let w = 0;
    for (const b of winAnsi(s)) {
      // Lettres accentuées : largeur de la lettre de base.
      const base = b >= 0xc0 ? "AAAAAAACEEEEIIIIDNOOOOOxOUUUUYPsaaaaaaaceeeeiiiidnooooo/ouuuuypy".charCodeAt(b - 0xc0) : b;
      w += W[base - 32] ?? 556;
    }
    return ((w / 1000) * size * (bold ? 1.06 : 1)) / MM;
  }
  /** Coupe un texte en lignes d'au plus maxWidth mm. */
  wrap(s: string, maxWidth: number, size = 10, bold = false): string[] {
    const lines: string[] = [];
    for (const para of s.split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? line + " " + word : word;
        if (line && this.textWidth(next, size, bold) > maxWidth) { lines.push(line); line = word; } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }
  text(x: number, y: number, s: string, o: TextOpts = {}) {
    const size = o.size ?? 10, w = this.textWidth(s, size, o.bold);
    const tx = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    const [r, g, b] = o.color ?? [0.1, 0.09, 0.08];
    const hex = winAnsi(s).map((c) => c.toString(16).padStart(2, "0")).join("");
    this.cur += `BT /${o.bold ? "F2" : "F1"} ${size} Tf ${r} ${g} ${b} rg ${(tx * MM).toFixed(2)} ${((this.height - y) * MM).toFixed(2)} Td <${hex}> Tj ET\n`;
  }
  /** Paragraphe coupé à la largeur ; rend la position y sous le dernier trait de texte. */
  paragraph(x: number, y: number, s: string, maxWidth: number, o: TextOpts = {}): number {
    const size = o.size ?? 10, lh = size * 0.45;
    for (const line of this.wrap(s, maxWidth, size, o.bold)) { this.text(x, y, line, o); y += lh; }
    return y;
  }
  line(x1: number, y1: number, x2: number, y2: number, color: [number, number, number] = [0.75, 0.72, 0.68], width = 0.25) {
    this.cur += `${color.join(" ")} RG ${(width * MM).toFixed(2)} w ${(x1 * MM).toFixed(2)} ${((this.height - y1) * MM).toFixed(2)} m ${(x2 * MM).toFixed(2)} ${((this.height - y2) * MM).toFixed(2)} l S\n`;
  }
  rect(x: number, y: number, w: number, h: number, fill: [number, number, number], stroke?: [number, number, number]) {
    this.cur += `${fill.join(" ")} rg ${stroke ? stroke.join(" ") + " RG 0.5 w " : ""}${(x * MM).toFixed(2)} ${((this.height - y - h) * MM).toFixed(2)} ${(w * MM).toFixed(2)} ${(h * MM).toFixed(2)} re ${stroke ? "B" : "f"}\n`;
  }
  /** Image JPEG (octets tels quels), posée dans un cadre w × h mm en gardant ses proportions. */
  image(jpeg: Uint8Array, pxW: number, pxH: number, x: number, y: number, w: number, h: number) {
    const k = Math.min(w / pxW, h / pxH), dw = pxW * k, dh = pxH * k;
    const img = { id: this.images.length + 1, data: jpeg, w: pxW, h: pxH };
    this.images.push(img);
    this.cur += `q ${(dw * MM).toFixed(2)} 0 0 ${(dh * MM).toFixed(2)} ${((x + (w - dw) / 2) * MM).toFixed(2)} ${((this.height - y - dh) * MM).toFixed(2)} cm /Im${img.id} Do Q\n`;
  }

  build(info: { title: string; creator?: string } = { title: "" }): Uint8Array {
    const pages = [...this.pages, this.cur];
    const enc = new TextEncoder(), chunks: Uint8Array[] = [], offsets: number[] = [];
    let size = 0;
    const push = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; chunks.push(u); size += u.length; };
    const obj = (n: number, body: string, stream?: Uint8Array) => {
      offsets[n] = size;
      push(`${n} 0 obj\n${body}\n`);
      if (stream) { push("stream\n"); push(stream); push("\nendstream\n"); }
      push("endobj\n");
    };
    // Objets : 1 catalogue, 2 pages, 3 et 4 polices, 5 informations, puis images, puis (page, contenu) par page.
    const imgBase = 6, pageBase = imgBase + this.images.length, total = pageBase + pages.length * 2;
    const hexStr = (s: string) => "<FEFF" + [...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("") + ">";
    push("%PDF-1.4\n%âãÏÓ\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageBase + i * 2} 0 R`).join(" ")}] >>`);
    obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    obj(5, `<< /Title ${hexStr(info.title)} /Creator ${hexStr(info.creator ?? "VYRA")} >>`);
    this.images.forEach((im, i) => obj(imgBase + i, `<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>`, im.data));
    const xobj = this.images.map((im, i) => `/Im${im.id} ${imgBase + i} 0 R`).join(" ");
    pages.forEach((content, i) => {
      const body = enc.encode(content);
      obj(pageBase + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(this.width * MM).toFixed(2)} ${(this.height * MM).toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xobj} >> >> /Contents ${pageBase + i * 2 + 1} 0 R >>`);
      obj(pageBase + i * 2 + 1, `<< /Length ${body.length} >>`, body);
    });
    const xref = size;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let n = 1; n < total; n++) push(String(offsets[n]).padStart(10, "0") + " 00000 n \n");
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(size);
    let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }
}
