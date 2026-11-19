// Pack de production : archive ZIP, résolution des PNG, fiche PDF, noms de fichiers.
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { GARMENTS } from "../src/atelier/garments.js";
import { fitsWinAnsi, Pdf, winAnsi } from "../src/atelier/export/pdf.js";
import { pngDpi, setPngDpi } from "../src/atelier/export/png.js";
import { imageDpi, pieceSize, printFileName } from "../src/atelier/export/production.js";
import { crc32, zip } from "../src/atelier/export/zip.js";

/** Lit une archive ZIP par son répertoire central (comme un vrai lecteur). */
function unzip(buf: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = new Map<string, Uint8Array>();
  const end = buf.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  let p = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + n));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = buf.subarray(start, start + size), data = method === 0 ? raw : inflateRawSync(raw);
    expect(crc32(data)).toBe(crc);
    out.set(name, data);
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

describe("pack de production", () => {
  it("crc32 : valeur de référence", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("zip : plusieurs fichiers, noms accentués, contenu intact", () => {
    const a = new TextEncoder().encode("fiche"), b = new Uint8Array(70_000).map((_, i) => (i * 31) & 255);
    const files = unzip(zip([{ name: "fiche-technique.pdf", data: a }, { name: "impressions/côté_été.png", data: b }, { name: "vide.txt", data: new Uint8Array(0) }], new Date(2026, 10, 19, 20, 43, 10)));
    expect([...files.keys()]).toEqual(["fiche-technique.pdf", "impressions/côté_été.png", "vide.txt"]);
    expect([...files.get("fiche-technique.pdf")!]).toEqual([...a]);
    expect(files.get("impressions/côté_été.png")!.length).toBe(70_000);
    expect(files.get("impressions/côté_été.png")![69_999]).toBe((69_999 * 31) & 255);
  });

  it("png : la résolution est inscrite (et remplacée si elle existe déjà)", () => {
    // PNG 1 × 1 minimal : signature, IHDR, IDAT, IEND.
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    expect(pngDpi(png)).toBeNull();
    const at300 = setPngDpi(png, 300);
    expect(pngDpi(at300)).toBe(300);
    expect(at300.length).toBe(png.length + 21);
    // Le bloc pHYs suit IHDR et son contrôle est juste.
    expect(String.fromCharCode(...at300.subarray(37, 41))).toBe("pHYs");
    expect(new DataView(at300.buffer).getUint32(50)).toBe(crc32(at300.subarray(37, 50)));
    const at150 = setPngDpi(at300, 150);
    expect(pngDpi(at150)).toBe(150);
    expect(at150.length).toBe(at300.length);
    expect(() => setPngDpi(new Uint8Array(40), 300)).toThrow();
  });

  it("noms et dimensions : pièce, taille réelle en cm, résolution", () => {
    const g = GARMENTS.tee;
    expect(pieceSize(g, "front")).toEqual({ w: 54, h: 72 });
    expect(pieceSize(g, "sleeveL")).toEqual({ w: 44, h: 21 });
    expect(printFileName("Devant", 54, 72, 300)).toBe("devant_54x72cm_300dpi.png");
    expect(printFileName("Manche G", 44, 21.5, 150)).toBe("manche-g_44x21-5cm_150dpi.png");
    // 1 200 px imprimés sur 30 cm : 102 dpi ; sur 10 cm : 305 dpi.
    expect(imageDpi(1200, 30)).toBe(102);
    expect(imageDpi(1200, 10)).toBe(305);
  });

  it("pdf : accents d'Europe de l'Ouest, symboles usuels, caractères hors jeu signalés", () => {
    expect(winAnsi("été")).toEqual([0xe9, 0x74, 0xe9]);
    expect(winAnsi("5″ × 7″ — œuf €")).toEqual([0x35, 0x22, 0x20, 0xd7, 0x20, 0x37, 0x22, 0x20, 0x97, 0x20, 0x9c, 0x75, 0x66, 0x20, 0x80]);
    expect(fitsWinAnsi("Fiche technique · 54 × 72 cm")).toBe(true);
    expect(fitsWinAnsi("ورشة")).toBe(false);
  });

  it("pdf : document valide (en-tête, table des objets, pages, image)", () => {
    const pdf = new Pdf();
    pdf.text(16, 20, "Fiche technique — été", { size: 14, bold: true });
    const y = pdf.paragraph(16, 30, "Un paragraphe assez long pour être coupé en plusieurs lignes dans une colonne étroite.", 40, { size: 9 });
    expect(y).toBeGreaterThan(30 + 2 * 9 * 0.45);
    expect(pdf.textWidth("VYRA", 10, true)).toBeGreaterThan(pdf.textWidth("VYRA", 10));
    expect(pdf.textWidth("été", 10)).toBeCloseTo(pdf.textWidth("ete", 10), 6);
    pdf.rect(16, 50, 10, 5, [0.2, 0.3, 0.25]); pdf.line(16, 60, 100, 60);
    pdf.image(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 2, 1, 16, 70, 40, 40);
    pdf.page(); pdf.text(16, 20, "Page 2");
    expect(pdf.pageCount).toBe(2);
    const bytes = pdf.build({ title: "Essai" }), text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text).toContain("/Filter /DCTDecode");
    // Chaque position de la table des objets tombe bien sur « n 0 obj ».
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]), table = text.slice(xref).split("\n");
    expect(table[0]).toBe("xref");
    const count = Number(table[1].split(" ")[1]);
    for (let n = 1; n < count; n++) expect(text.slice(Number(table[2 + n].slice(0, 10))).startsWith(`${n} 0 obj`)).toBe(true);
  });
});
