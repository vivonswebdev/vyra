// Inscrit la résolution d'impression dans un PNG (bloc pHYs) : ouvert dans un logiciel de mise en page ou
// chez un imprimeur, le fichier a alors sa taille réelle en centimètres.
import { crc32 } from "./zip.js";

export function setPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((b, i) => png[i] !== b)) throw new Error("PNG attendu");
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); // « pHYs »
  v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1; // unité : mètre
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Après IHDR (toujours le premier bloc, 25 octets) ; un pHYs déjà présent est remplacé.
  const rest: Uint8Array[] = [];
  for (let p = 33; p + 12 <= png.length; ) {
    const len = new DataView(png.buffer, png.byteOffset + p, 4).getUint32(0), type = String.fromCharCode(...png.subarray(p + 4, p + 8));
    if (type !== "pHYs") rest.push(png.subarray(p, p + 12 + len));
    p += 12 + len;
  }
  const out = new Uint8Array(33 + 21 + rest.reduce((n, r) => n + r.length, 0));
  out.set(png.subarray(0, 33)); out.set(chunk, 33);
  let p = 54;
  for (const r of rest) { out.set(r, p); p += r.length; }
  return out;
}

/** Résolution lue dans un PNG (points par pouce), ou null s'il n'en déclare pas. */
export function pngDpi(png: Uint8Array): number | null {
  for (let p = 8; p + 12 <= png.length; ) {
    const v = new DataView(png.buffer, png.byteOffset + p), len = v.getUint32(0);
    if (String.fromCharCode(...png.subarray(p + 4, p + 8)) === "pHYs") return Math.round(v.getUint32(8) * 0.0254);
    p += 12 + len;
  }
  return null;
}
