// Atelier vêtement : maquettes 3D sculptées (T-shirt, sweat, hoodie), à la manière d'une photo « mannequin
// invisible ». Le vêtement est décrit comme un volume lisse (champ de distance : buste, manches unies en
// douceur aux emmanchures, col, capuche posée dans le dos), avec de vrais plis dans la forme ; il est maillé
// (surface nets), ouvert à l'encolure, à l'ourlet et aux poignets, puis déplié sur l'atlas du patron (même
// texture que le patron 2D : une impression posée sur le patron tombe au même endroit sur la maquette).
// Pur TypeScript, sans DOM : testable tel quel. Indicatif : une forme idéale, pas un essayage.
import { type Garment, type Layout, topEdge } from "./garments.js";

export interface Mockup {
  /** Ombre des creux par sommet (1 = dégagé, vers 0 = au fond d'un pli, d'une aisselle, sous le col). */
  ao: Float32Array;
  /** Triangles indépendants (3 sommets chacun) : positions, normales, coordonnées de texture (atlas). */
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  /** Cordons de capuche (polylignes, cm), vides sans capuche. */
  cords: [number, number, number][][];
  /** Haut du col au dos (cm), pour poser le cintre. */
  top: number;
  /** Demi-largeur d'épaules (cm), pour la barre du cintre. */
  shoulder: number;
  triangles: number;
  pose: Pose;
}

/** Présentation : « hang » à plat comme sur un cintre ; « worn » en volume, comme porté par un mannequin invisible. */
export type Pose = "hang" | "worn";

type V3 = [number, number, number];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (e0: number, e1: number, x: number) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** Distance (approchée) à une ellipse de demi-axes a, b. */
function ellipse(x: number, z: number, a: number, b: number) {
  const k0 = Math.hypot(x / a, z / b), k1 = Math.hypot(x / (a * a), z / (b * b));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b);
}
function ellipsoid(x: number, y: number, z: number, r: V3) {
  const k0 = Math.hypot(x / r[0], y / r[1], z / r[2]), k1 = Math.hypot(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
}

/** Forme d'un vêtement : fonctions de distance de ses parties, découpes et dépliage. */
export function mockupShape(g: Garment, pose: Pose = "hang") {
  const yT = 1, yH = 1 - g.H, long = g.L > 30, worn = pose === "worn";
  // Tour de poitrine : deux largeurs à plat. Section aplatie, comme un vêtement sur mannequin invisible
  // (vu de face, presque sa largeur à plat).
  const P = 2 * g.W * 0.97, ratio = worn ? 0.56 : 0.34;
  const a0 = P / (Math.PI * (3 * (1 + ratio) - Math.sqrt((3 + ratio) * (1 + 3 * ratio)))), b0 = a0 * ratio;
  const aTop = a0 * 0.93, bTop = b0 * 0.78;
  const ribH = g.rib ? 6 : 0;
  const aOf = (y: number) => {
    const t = (yT - y) / g.H;
    let s = 0.93 + 0.07 * smooth(0, 0.22, t);
    if (ribH) s *= 1 - (worn ? 0.13 : 0.07) * smooth(1 - (ribH + (worn ? 3 : 0)) / g.H, 1 - (worn ? ribH * 0.6 : 0) / g.H, t);
    // Porté : épaules marquées, taille un peu rentrée, tissu qui blouse au-dessus de la côte.
    if (worn) s *= 1 + 0.03 * smooth(0.05, 0.2, t) - 0.045 * smooth(0.25, 0.6, t) * (1 - smooth(0.7, 0.86, t)) + (ribH ? 0.03 * smooth(0.62, 0.82, t) : 0);
    return a0 * s;
  };
  const bOf = (y: number) => {
    const t = (yT - y) / g.H;
    let s = 0.8 + 0.2 * smooth(0, 0.3, t) + 0.06 * t;
    if (ribH) s *= 1 - (worn ? 0.14 : 0.08) * smooth(1 - (ribH + (worn ? 3 : 0)) / g.H, 1 - (worn ? ribH * 0.6 : 0) / g.H, t);
    if (worn) s *= 1 + 0.08 * smooth(0.08, 0.3, t) * (1 - smooth(0.4, 0.75, t));
    return b0 * s;
  };
  const nw = g.W * 0.2 * (aTop / (g.W / 2)); // demi-largeur d'encolure, à l'échelle de la maquette
  const ytop = (x: number) => yT - (worn ? 5.4 : 4.2) * Math.pow(clamp((Math.abs(x) - nw) / (aTop - nw), 0, 1), 1.1);
  // Mains dans la poche (hoodie porté) : deux bosses sous la poche, où entre le bout des manches.
  const hands: V3[] = [];
  const torso = (x: number, y: number, z: number) => {
    let d = smax(ellipse(x, z, aOf(y), bOf(y)), y - ytop(x), 3);
    for (const c of hands) d = smin(d, ellipsoid(x - c[0], y - c[1], z - c[2], [7, 5.6, 4.6]), 3.5);
    return d;
  };

  // Manches : cônes elliptiques, plus écartés pour un T-shirt, plus près du corps pour les manches longues.
  // Porté : bras le long du corps ; manches longues pliées au coude (mains dans la poche d'un hoodie).
  const th = (worn ? (long ? 28 : 30) : long ? 21 : g.drop ? 46 : 43) * (Math.PI / 180);
  const r0 = (g.circ / (2 * Math.PI)) * 1.08, r1 = (g.cuff / (2 * Math.PI)) * 1.04;
  const rMid = g.rib ? Math.max(r1 * 1.5, r0 * 0.78) : r1;
  const flat = worn ? 0.86 : 0.62;
  const rOf = (t: number) => {
    // Départ adouci (pas de cassure là où la manche entre dans le buste).
    const ease = (u: number) => (u <= 0 ? 0 : u < 0.15 ? (u * u) / 0.3 : u - 0.075) / 0.925;
    if (!g.rib) return r0 + (r1 - r0) * Math.min(1, ease(t / g.L));
    const k = g.L - 7;
    return t < k ? r0 + (rMid - r0) * Math.min(1, ease(t / k)) : rMid + (r1 - rMid) * smooth(k, g.L - 4, t);
  };
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const bent = worn && long, Le = g.L * 0.5;
  // Départ de manche : sa ligne du dessus prolonge la pente d'épaule (pas de bosse au-dessus de l'épaule).
  const sleeves = [1, -1].map((s) => {
    const S: V3 = [s * (aTop - (g.drop ? -0.5 : 1.5) - Math.cos(th) * r0 * 0.85), yT - (g.drop ? 6.2 : 4.2) - Math.sin(th) * r0 * 0.85, 0];
    const d = unit([s * Math.sin(th), -Math.cos(th), bent ? 0.14 : 0]);
    const u = unit((() => { const u0: V3 = [s * Math.cos(th), Math.sin(th), 0], k = dot(u0, d); return [u0[0] - k * d[0], u0[1] - k * d[1], u0[2] - k * d[2]] as V3; })());
    let w = cross(d, u); if (w[2] < 0) w = [-w[0], -w[1], -w[2]];
    const sl = { s, key: (s > 0 ? "sleeveL" : "sleeveR") as "sleeveL" | "sleeveR", S, d, u, w, E: S, d2: d, u2: u, w2: w, n: d, c: 1, comp: 1 };
    if (bent) {
      // Coude, puis avant-bras vers la poche (hoodie) ou simplement ramené devant la hanche (sweat).
      const E: V3 = [S[0] + d[0] * Le, S[1] + d[1] * Le, S[2] + d[2] * Le];
      // Hoodie : la manche entre dans la poche par le côté ; son bout est enfoui sous la poche.
      const yW = g.hood ? yT - 0.69 * g.H : E[1] - (g.L - Le) * 0.8;
      const W: V3 = g.hood ? [s * 11, yW, bOf(yW) * Math.sqrt(1 - (11 / aOf(yW)) ** 2) - 1.8] : [s * (aOf(yW) * 0.86), yW, bOf(yW) * 0.75 + 4];
      const d2 = unit([W[0] - E[0], W[1] - E[1], W[2] - E[2]]);
      // Repère de l'avant-bras : celui du bras, tourné de l'angle du coude (les deux coïncident au pli).
      const k = unit(cross(d, d2)), cs = dot(d, d2), sn = Math.hypot(...cross(d, d2));
      const rot = (v: V3): V3 => { const kv = cross(k, v), kd = dot(k, v) * (1 - cs); return [v[0] * cs + kv[0] * sn + k[0] * kd, v[1] * cs + kv[1] * sn + k[1] * kd, v[2] * cs + kv[2] * sn + k[2] * kd]; };
      const n = unit([d[0] + d2[0], d[1] + d2[1], d[2] + d2[2]]);
      // La manche est plus longue que le trajet coude-poche : le tissu se tasse (dépliage comprimé).
      Object.assign(sl, { E, d2, u2: rot(u), w2: rot(w), n, c: dot(d2, n), comp: Math.min(1, Math.hypot(W[0] - E[0], W[1] - E[1], W[2] - E[2]) / (g.L - Le)) });
      if (g.hood) hands.push([W[0] + d2[0] * 4.5, W[1] + d2[1] * 4.5, W[2] + d2[2] * 4.5 + 0.6]);
    }
    return sl;
  });
  /** Coordonnées dans la manche : t le long de l'axe, (ru, rw) dans la section ; tu : t pour le dépliage
   *  (continu au coude : près du pli, les lignes de niveau suivent le plan du pli). */
  const sleeveLocal = (sl: (typeof sleeves)[number], x: number, y: number, z: number) => {
    if (bent) {
      const q: V3 = [x - sl.E[0], y - sl.E[1], z - sl.E[2]], D = dot(q, sl.n);
      const fore = D > 0, ax = fore ? sl.d2 : sl.d, a = dot(q, ax);
      const shear = D / sl.c - a, k = 1 - smooth(0, 10, Math.abs(D) / sl.c);
      const m = fore ? sl.comp : 1;
      return { t: Le + a / m, tu: Le + (a + shear * k) / m, ru: dot(q, fore ? sl.u2 : sl.u), rw: dot(q, fore ? sl.w2 : sl.w) };
    }
    const q: V3 = [x - sl.S[0], y - sl.S[1], z - sl.S[2]], t = dot(q, sl.d);
    return { t, tu: t, ru: dot(q, sl.u), rw: dot(q, sl.w) };
  };
  const sleeve = (sl: (typeof sleeves)[number], x: number, y: number, z: number) => {
    if (bent) {
      // Deux tubes (bras, avant-bras) et une rotule au coude, unis en douceur.
      const q1: V3 = [x - sl.S[0], y - sl.S[1], z - sl.S[2]], t1 = dot(q1, sl.d);
      const q2: V3 = [x - sl.E[0], y - sl.E[1], z - sl.E[2]], t2 = dot(q2, sl.d2), rE = rOf(Le);
      const ra = rOf(clamp(t1, 0, Le)), rb = rOf(clamp(Le + t2 / sl.comp, Le, g.L + 4));
      const up = smax(smax(ellipse(dot(q1, sl.u), dot(q1, sl.w), ra, ra * flat), -(t1 + 2.5), 4), t1 - Le, 2);
      const fo = smax(smax(ellipse(dot(q2, sl.u2), dot(q2, sl.w2), rb, rb * flat), -t2, 2), t2 - ((g.L - Le) * sl.comp + 1), 2);
      const ball = ellipsoid(q2[0], q2[1], q2[2], [rE, rE, rE * flat]);
      return smin(smin(up, fo, 3), ball, 2.5);
    }
    const { t, ru, rw } = sleeveLocal(sl, x, y, z);
    // Tube limité en douceur aux deux bouts : court dans le buste (il ne ressort pas au-dessus de l'épaule).
    const r = rOf(Math.min(t, g.L + 4));
    return smax(smax(ellipse(ru, rw, r, r * flat), -(t + 2.5), 4), t - (g.L + 4), 2);
  };

  // Capuche posée dans le dos et col qui en part (hoodie).
  // Capuche à plat dans le dos : deux moitiés arrondies et une couture au milieu, plus étroite en bas.
  const hoodR: V3 = [8.6, 14, 4.6];
  const hoodY = yT - 13, hoodZ = -(bTop + 3.2);
  const hoodCs: V3[] = [[5.6, hoodY, hoodZ], [-5.6, hoodY, hoodZ]];
  const drop = (z: number) => g.neckDropBack + (g.neckDrop - g.neckDropBack) * smooth(-bTop * 0.6, bTop * 0.6, z);
  const yrim = (x: number, z: number) => yT + 0.2 - drop(z) * Math.sqrt(Math.max(0, 1 - (x / nw) ** 2));
  const ring: V3[] = [];
  for (let i = 0; i <= 48; i++) {
    const f = (i / 48) * Math.PI * 2, x = (nw + 0.6) * Math.cos(f), z = (bTop + 0.4) * Math.sin(f);
    ring.push([x, yrim(x * 0.97, z) - 0.6, z]);
  }
  const collar = (x: number, y: number, z: number) => {
    if (Math.abs(x) > nw + 8 || y < yT - g.neckDrop - 8 || y > yT + 6) return 1e3;
    let best = 1e9;
    for (let i = 0; i < ring.length - 1; i++) {
      const A = ring[i], B = ring[i + 1];
      const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - A[0], py = y - A[1], pz = z - A[2];
      const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
      best = Math.min(best, (px - bx * h) ** 2 + (py - by * h) ** 2 + (pz - bz * h) ** 2);
    }
    return Math.sqrt(best) - 2.3;
  };
  const hood = (x: number, y: number, z: number) => {
    const taper = 1 - 0.35 * smooth(hoodY + 3, hoodY - 14, y); // plus étroite vers la pointe
    let d = 1e9;
    for (const c of hoodCs) d = Math.min(d, ellipsoid((x - c[0] * taper) / taper, y - c[1], z - c[2], hoodR) * Math.min(1, taper));
    return smin(d, collar(x, y, z), 3);
  };

  /** Plis dans la forme (cm) : tombants en bas, de suspension sous les épaules, en anneaux aux manches. */
  const armY = yT - 6.5 - r0 * 1.5; // hauteur de l'aisselle
  const folds = (x: number, y: number, z: number) => {
    const t = (yT - y) / g.H, ax = Math.abs(x), back = z > 0 ? 1 : 0.7;
    // Tombé : quelques grands plis verticaux irréguliers, qui s'ouvrent vers l'ourlet.
    const warp = 1.6 * Math.sin(y * 0.045 + 0.8) + 0.9 * Math.sin(y * 0.11 + x * 0.05);
    const drape = 0.6 * Math.sin(x * 0.34 + warp) + 0.5 * Math.sin(x * 0.17 - warp * 0.7 + 2);
    let f = 0.5 * smooth(0.3, 0.95, t) * drape * back;
    // Tension : plis qui rayonnent depuis chaque aisselle vers le milieu du buste.
    const dx = aOf(y) - ax, dy = armY - y, rad = Math.hypot(dx, dy * 0.8);
    // (multiple entier de l'angle et enveloppes lisses : aucune rupture dans la surface)
    f += 0.5 * smooth(7, 16, rad) * Math.exp(-rad / 16) * smooth(-8, 3, dy) * Math.sin(Math.atan2(dy + 2, dx + 1) * 4 + 0.9) * back;
    // Plis des manches : seulement hors du buste (masque progressif, aucune coupure), angles en multiples
    // entiers (pas de saut au raccord de l'angle).
    const onSleeve = smooth(-0.5, 2.5, torso(x, y, z));
    if (onSleeve > 0) for (const sl of sleeves) {
      if (x * sl.s <= 0) continue;
      const { tu: ts, ru, rw } = sleeveLocal(sl, x, y, z);
      const ph = Math.atan2(rw, ru), w = onSleeve * smooth(0, 4, ts) * (1 - smooth(g.L - 3, g.L, ts));
      if (long) {
        // Coude : plis de compression en biais ; au-dessus du poignet : fronces du tissu retenu par la côte.
        f += w * 0.42 * smooth(g.L * 0.3, g.L * 0.45, ts) * (1 - smooth(g.L * 0.68, g.L * 0.82, ts)) * Math.sin(ts * 0.52 + ph + sl.s);
        f += w * 0.3 * smooth(g.L - 15, g.L - 9, ts) * (1 - smooth(g.L - 7, g.L - 5, ts)) * Math.sin(ph * 6 + ts * 0.25);
      } else {
        f += w * 0.18 * smooth(2, 8, ts) * Math.sin(ts * 0.6 + ph * 2 + sl.s);
      }
    }
    // Poche kangourou (hoodie) : une pièce rapportée sur le devant, ouvertures en biais.
    if (g.hood && z > 0) {
      const top = yT - 0.56 * g.H, bot = yH + ribH + 0.5, v = (top - y) / (top - bot);
      const half = 10.5 + 5.5 * smooth(0.05, 0.6, v);
      f -= 0.75 * smooth(0, 0.7, half - ax) * smooth(0, 0.7, top - y) * smooth(0, 0.7, y - bot);
    }
    return f;
  };

  const base = (x: number, y: number, z: number) => {
    let d = torso(x, y, z);
    for (const sl of sleeves) d = smin(d, sleeve(sl, x, y, z), 4.5);
    if (g.hood) d = smin(d, hood(x, y, z), 2.5);
    return d;
  };
  const sdf = (x: number, y: number, z: number) => base(x, y, z) + folds(x, y, z);

  /** Découpes : on garde là où toutes les valeurs sont positives (encolure, ourlet, poignets). */
  const nzc = bTop + 3;
  const cuts = (x: number, y: number, z: number): number[] => {
    // Encolure : on garde sous le bord du col, ou hors de son contour (valeur continue : bord net, sans créneaux).
    // Le col d'un hoodie fait partie de la capuche : il n'est pas entaillé par la découpe d'encolure.
    const neck = Math.min(1, Math.max(yrim(x, z) - y, ((x / nw) ** 2 + (z / nzc) ** 2 - 1) * 6));
    const out = [g.hood && neck < 0 ? Math.max(neck, torso(x, y, z) - hood(x, y, z)) : neck, y - yH];
    // Poignet : seulement sur la manche (le bas du buste est aussi « loin » sur l'axe de la manche).
    const dt = torso(x, y, z);
    for (const sl of sleeves) out.push(x * sl.s > (bent ? 2 : aTop * 0.5) && !(bent && g.hood) && sleeve(sl, x, y, z) < dt + 1 ? g.L - sleeveLocal(sl, x, y, z).t : 1);
    return out;
  };

  /** Fraction du tour (0 à 1, depuis le côté gauche, vers l'avant) parcourue sur une ellipse de rapport
   *  b/a jusqu'à l'angle paramétrique a : le dépliage suit la longueur de tissu, pas l'angle. */
  const arc = (ang: number, ratio: number) => {
    const n = 48, len = (t: number) => Math.hypot(Math.cos(t), ratio * Math.sin(t));
    const total = (() => { let s = 0; for (let i = 0; i < n * 4; i++) s += len(((i + 0.5) / (n * 4)) * 2 * Math.PI); return s; })();
    const a = ((ang + Math.PI / 2) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    let s = 0;
    const m = Math.max(1, Math.round((a / (2 * Math.PI)) * n * 4));
    for (let i = 0; i < m; i++) s += len(-Math.PI / 2 + ((i + 0.5) / m) * a);
    return ((s * a) / m) / ((total * 2 * Math.PI) / (n * 4));
  };

  /** Pièce du patron sous un point, et coordonnées dans l'atlas (cm). */
  /** Coutures : valeur > 0 du côté de la manche gauche, de la manche droite, de la capuche (sinon buste). */
  const seams = (x: number, y: number, z: number): number[] => {
    const dt = torso(x, y, z);
    // Emmanchure : plan en travers de la manche à son départ (couture nette), limité au voisinage de la manche.
    // … et à sa section : la poitrine sous l'aisselle, hors du tube de la manche, reste au buste.
    return [...sleeves.map((sl) => {
      const q = sleeveLocal(sl, x, y, z);
      return Math.min(q.t, dt - sleeve(sl, x, y, z) + 1, x * sl.s - (bent ? 2 : aTop * 0.5), q.ru + rOf(Math.max(0, q.t)) * 1.12);
    }), g.hood ? dt - hood(x, y, z) + 0.4 : -1];
  };
  const PARTS = ["sleeveL", "sleeveR", "hood"] as const;
  const atlasOf = (layout: Layout, which: "torso" | "sleeveL" | "sleeveR" | "hood", x: number, y: number, z: number): [number, number] => {
    if (which === "torso") {
      const ay = aOf(y), by = bOf(y);
      const u = arc(Math.atan2(x / ay, z / by), by / ay) * 2 * g.W;
      return [u, clamp(yT - y, 0, g.H)];
    }
    if (which === "hood") { const p = layout.regions.plain; return [p.x0 + p.w / 2, p.y0 + p.h / 2]; }
    const sl = sleeves.find((q) => q.key === which)!, r = layout.regions[which];
    const { tu, ru, rw } = sleeveLocal(sl, x, y, z);
    const ph = Math.atan2(rw, ru);
    return [r.x0 + ((ph + Math.PI) / (2 * Math.PI)) * r.w, r.y0 + clamp(tu, 0, g.L)];
  };

  // Encombrement (cm) : demi-largeur et profondeur vers l'avant, bras compris.
  const ext = { x: a0 + 8 + g.L * Math.sin(th) + 4, zf: b0 * 1.15 + 6 };
  if (bent) for (const sl of sleeves) {
    const wz = Math.max(sl.E[2], sl.E[2] + sl.d2[2] * (g.L - Le) * sl.comp);
    ext.x = Math.max(a0 + 6, Math.abs(sl.E[0]) + r0 + 5); ext.zf = Math.max(ext.zf, wz + r0 + 4);
  }
  return { yT, yH, a0, b0, aTop, bTop, nw, th, sleeves, sdf, base, cuts, seams, PARTS, atlasOf, yrim, ext, pose };
}

/** Maille la maquette d'un vêtement. h : pas de la grille (cm) ; 0,7 donne des plis nets. */
export function buildMockup(g: Garment, layout: Layout, h = 0.7, pose: Pose = "hang"): Mockup {
  const sh = mockupShape(g, pose);
  const xm = sh.ext.x;
  const x0 = -xm, y0 = sh.yH - 3, z0 = -(sh.bTop + (g.hood ? 14 : 6)) - 2;
  const nx = Math.ceil((2 * xm) / h) + 1, ny = Math.ceil((sh.yT + (g.hood ? 8 : 5) - y0) / h) + 1, nz = Math.ceil((sh.ext.zf - z0) / h) + 1;
  const val = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[at(i, j, k)] = sh.sdf(x0 + i * h, y0 + j * h, z0 + k * h);

  // Surface nets : un sommet par cellule traversée (moyenne des croisements d'arêtes), un quad par arête.
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cat = (i: number, j: number, k: number) => (k * (ny - 1) + j) * (nx - 1) + i;
  const verts: number[] = [];
  const E: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { cv[c] = val[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; if (cv[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += (a & 1) + (((b & 1) - (a & 1)) * t); sy += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t); sz += ((a >> 2) & 1) + ((((b >> 2) & 1) - ((a >> 2) & 1)) * t);
      n++;
    }
    cell[cat(i, j, k)] = verts.length / 3;
    verts.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  }
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push(a, b, c, b, d, c); else tris.push(a, c, b, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = val[at(i, j, k)] < 0;
    if (v0 !== (val[at(i + 1, j, k)] < 0)) quad(cell[cat(i, j - 1, k - 1)], cell[cat(i, j, k - 1)], cell[cat(i, j - 1, k)], cell[cat(i, j, k)], v0);
    if (v0 !== (val[at(i, j + 1, k)] < 0)) quad(cell[cat(i - 1, j, k - 1)], cell[cat(i - 1, j, k)], cell[cat(i, j, k - 1)], cell[cat(i, j, k)], v0);
    if (v0 !== (val[at(i, j, k + 1)] < 0)) quad(cell[cat(i - 1, j - 1, k)], cell[cat(i, j - 1, k)], cell[cat(i - 1, j, k)], cell[cat(i, j, k)], v0);
  }

  // Normales lisses : gradient du champ en chaque sommet.
  const nv = verts.length / 3, nrm = new Float32Array(nv * 3), e = 0.3;
  for (let v = 0; v < nv; v++) {
    const x = verts[v * 3], y = verts[v * 3 + 1], z = verts[v * 3 + 2];
    let gx = sh.sdf(x + e, y, z) - sh.sdf(x - e, y, z), gy = sh.sdf(x, y + e, z) - sh.sdf(x, y - e, z), gz = sh.sdf(x, y, z + e) - sh.sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    nrm[v * 3] = gx; nrm[v * 3 + 1] = gy; nrm[v * 3 + 2] = gz;
  }

  // Ombre des creux : on avance le long de la normale ; si le tissu reste proche, le point est encaissé.
  const occ = new Float32Array(nv), HS = [0.7, 1.6, 3.2, 5.5, 9], WS = [0.3, 0.25, 0.2, 0.15, 0.1];
  for (let v = 0; v < nv; v++) {
    const x = verts[v * 3], y = verts[v * 3 + 1], z = verts[v * 3 + 2];
    let o = 0;
    for (let i = 0; i < 5; i++) { const hh = HS[i]; o += WS[i] * clamp((hh - sh.sdf(x + nrm[v * 3] * hh, y + nrm[v * 3 + 1] * hh, z + nrm[v * 3 + 2] * hh)) / hh, 0, 1); }
    occ[v] = clamp(1 - 1.5 * o, 0.12, 1);
  }

  // Découpe des triangles (bords nets), dépliage sur l'atlas, triangles indépendants.
  const P: number[] = [], N: number[] = [], U: number[] = [], O: number[] = [];
  type Pt = { p: V3; n: V3; c: number[]; s: number[]; o: number };
  const mk = (v: number): Pt => {
    const p: V3 = [verts[v * 3], verts[v * 3 + 1], verts[v * 3 + 2]];
    return { p, n: [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]], c: sh.cuts(...p), s: sh.seams(...p), o: occ[v] };
  };
  const lerp = (a: Pt, b: Pt, t: number): Pt => ({
    p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t],
    n: [a.n[0] + (b.n[0] - a.n[0]) * t, a.n[1] + (b.n[1] - a.n[1]) * t, a.n[2] + (b.n[2] - a.n[2]) * t],
    c: a.c.map((v, i) => v + (b.c[i] - v) * t),
    s: a.s.map((v, i) => v + (b.s[i] - v) * t),
    o: a.o + (b.o - a.o) * t,
  });
  /** Coupe un polygone selon le signe de f : [partie f ≥ 0, partie f < 0]. */
  const split = (poly: Pt[], f: (q: Pt) => number): [Pt[], Pt[]] => {
    const pos: Pt[] = [], neg: Pt[] = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length], a = f(A), b = f(B);
      (a >= 0 ? pos : neg).push(A);
      if ((a >= 0) !== (b >= 0)) { const m = lerp(A, B, a / (a - b)); pos.push(m); neg.push(m); }
    }
    return [pos, neg];
  };
  const pts = new Map<number, Pt>();
  const get = (v: number) => { let q = pts.get(v); if (!q) { q = mk(v); pts.set(v, q); } return q; };
  for (let f = 0; f < tris.length; f += 3) {
    let poly: Pt[] = [get(tris[f]), get(tris[f + 1]), get(tris[f + 2])];
    const nc = poly[0].c.length;
    for (let ci = 0; ci < nc && poly.length >= 3; ci++) if (!poly.every((q) => q.c[ci] >= 0)) poly = split(poly, (q) => q.c[ci])[0];
    if (poly.length < 3) continue;
    // Coutures exactes : le polygone est partagé entre buste et manche (ou capuche) le long de la couture.
    let pieces: { poly: Pt[]; which: "torso" | "sleeveL" | "sleeveR" | "hood" }[] = [{ poly, which: "torso" }];
    sh.PARTS.forEach((part, pi) => {
      const next: typeof pieces = [];
      for (const pc of pieces) {
        if (pc.which !== "torso" || pc.poly.every((q) => q.s[pi] < 0)) { next.push(pc); continue; }
        const [on, off] = split(pc.poly, (q) => q.s[pi]);
        if (on.length >= 3) next.push({ poly: on, which: part });
        if (off.length >= 3) next.push({ poly: off, which: "torso" });
      }
      pieces = next;
    });
    for (const { poly, which } of pieces) emit(poly, which);
  }
  function emit(poly: Pt[], which: "torso" | "sleeveL" | "sleeveR" | "hood") {
    const uvs = poly.map((q) => sh.atlasOf(layout, which, ...q.p));
    // Couture de dépliage (côté gauche du buste, dessous des manches) : un triangle qui l'enjambe reste
    // d'un seul côté.
    const span = which === "torso" ? g.W : which === "hood" ? Infinity : layout.regions[which].w / 2;
    const us = uvs.map((q) => q[0]);
    if (Math.max(...us) - Math.min(...us) > span) {
      const lo = which === "torso" ? 0 : layout.regions[which as "sleeveL"].x0, w = which === "torso" ? 2 * g.W : layout.regions[which as "sleeveL"].w;
      for (const q of uvs) if (q[0] < lo + w / 2) q[0] = lo + w;
      for (const q of uvs) q[0] = Math.min(q[0], lo + w);
    }
    for (let i = 1; i < poly.length - 1; i++) for (const k of [0, i, i + 1]) {
      const q = poly[k], l = Math.hypot(...q.n) || 1;
      P.push(...q.p); N.push(q.n[0] / l, q.n[1] / l, q.n[2] / l); O.push(q.o);
      U.push(uvs[k][0] / layout.width, 1 - uvs[k][1] / layout.height);
    }
  }

  // Cordons : deux lacets qui tombent de l'encolure, légèrement écartés.
  const cords: [number, number, number][][] = [];
  if (g.hood) {
    for (const s of [1, -1]) {
      const x = s * 4.2, y = sh.yrim(x, sh.bTop) - 0.8, line: [number, number, number][] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        line.push([x + s * 2.2 * t * t, y - 30 * t, sh.bTop + 2.6 + 2.2 * t - 0.6 * Math.sin(t * Math.PI)]);
      }
      cords.push(line);
    }
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(U), ao: new Float32Array(O), cords, top: sh.yT, shoulder: sh.aTop, triangles: P.length / 9, pose };
}
