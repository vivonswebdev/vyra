import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@vyra/ui";
import { Atlas, FONTS, type AtelierLayer } from "../atelier/atlas.js";
import { autoInk, GARMENTS, type GarmentId, layoutFor } from "../atelier/garments.js";
import { GarmentScene } from "../atelier/scene.js";

const COLORS = ["#f3efe6", "#1c1c1f", "#6d1f2c", "#23345f", "#5d6b4e"];
const IDS: GarmentId[] = ["tee", "teeOver", "sweat", "hoodie"];

/** Vêtement 3D de la page d'accueil : la vraie maquette de l'atelier, en rotation, sans compte. */
export default function LandingHero() {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<GarmentScene | null>(null);
  const atlas = useMemo(() => new Atlas(), []);
  const [id, setId] = useState<GarmentId>("teeOver");
  const [color, setColor] = useState(COLORS[1]!);
  const [text, setText] = useState("VYRA");
  const [fonts, setFonts] = useState(0);
  const [failed, setFailed] = useState(false);
  const garment = GARMENTS[id], layout = useMemo(() => layoutFor(garment), [garment]);

  useEffect(() => {
    let gs: GarmentScene | null = null;
    try {
      gs = new GarmentScene(canvas.current!, atlas);
      gs.setBackdrop({ color: "#d9d3c8", shadow: "window" });
      gs.setHanger(true);
      gs.start();
      gs.turntable = true;
      scene.current = gs;
    } catch {
      setFailed(true);
    }
    let alive = true;
    Promise.all(FONTS.map((f) => document.fonts.load(`${f.style} ${f.weight} 100px ${f.css.split(",")[0]}`).catch(() => null))).then(() => alive && setFonts((n) => n + 1));
    return () => { alive = false; gs?.dispose(); scene.current = null; };
  }, [atlas]);

  useEffect(() => { scene.current?.setGarment(garment, layout); }, [garment, layout]);
  useEffect(() => { scene.current?.setGarmentColor(color); }, [color, garment]);
  useEffect(() => {
    const ink = autoInk(color), base = { rotate: 0, visible: true, layout: "box", align: "center", bend: 0.3, leading: 1.15, ink, autoInk: true, opacity: 1 } as const;
    const layers: AtelierLayer[] = [
      { ...base, id: 1, kind: "text", piece: "front", x: 0, y: 26, text: (text || "VYRA").toUpperCase(), font: "anton", cap: 5.2, width: 34, tracking: 0.04 },
      { ...base, id: 2, kind: "text", piece: "front", x: 0, y: 33.5, text: "ATELIER · 2026", font: "mono", cap: 0.9, width: 30, tracking: 0.3 },
      { ...base, id: 3, kind: "text", piece: "back", x: 0, y: 12, text: (text || "VYRA").toUpperCase(), font: "mono", cap: 1, width: 30, tracking: 0.3 },
    ];
    atlas.render({ garment, layout, render: "fabric", colorway: color, printType: "screen", layers, embroidery: null, wrinkles: 0, labels: { front: "", back: "" } });
  }, [atlas, garment, layout, color, text, fonts]);

  return (
    <div className="lp-hero-3d">
      {failed ? <div className="lp-hero-fallback" aria-hidden="true">VYRA</div> : <canvas ref={canvas} data-testid="lp-3d" aria-label={t("lp.heroAlt")} />}
      <div className="lp-try">
        <div className="lp-try-row" role="group" aria-label={t("at.garment")}>
          {IDS.map((g) => (
            <button key={g} type="button" aria-pressed={g === id} onClick={() => setId(g)}>{t(`at.g.${g}`)}</button>
          ))}
        </div>
        <div className="lp-try-row">
          <div className="lp-swatches" role="group" aria-label={t("at.colorway")}>
            {COLORS.map((c) => (
              <button key={c} type="button" aria-pressed={c === color} aria-label={c} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
          <input data-testid="lp-text" value={text} maxLength={12} onChange={(e) => setText(e.target.value)} aria-label={t("lp.yourText")} placeholder={t("lp.yourText")} />
        </div>
      </div>
    </div>
  );
}
