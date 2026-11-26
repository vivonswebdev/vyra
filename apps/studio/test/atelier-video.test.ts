// Vidéo de broderie : déroulé des séquences, avancement des points, choix du format.
import { describe, expect, it } from "vitest";
import { phaseAt, pickVideoMime, stitchesAt, videoPlan, VIDEO_H, VIDEO_W } from "../src/atelier/export/video.js";

describe("vidéo de broderie", () => {
  it("format vertical 9:16", () => {
    expect(VIDEO_W / VIDEO_H).toBeCloseTo(9 / 16, 6);
  });

  it("déroulé : titre, broderie, révélation, vêtement qui tourne, fin", () => {
    const p = videoPlan(true, true);
    expect(p.total).toBeCloseTo(p.intro + p.stitch + p.reveal + p.spin + p.outro, 9);
    expect(p.total).toBeGreaterThan(10);
    expect(p.total).toBeLessThan(16);
    expect(phaseAt(p, 0).phase).toBe("intro");
    expect(phaseAt(p, p.intro + 0.01).phase).toBe("stitch");
    expect(phaseAt(p, p.intro + p.stitch / 2).k).toBeCloseTo(0.5, 6);
    expect(phaseAt(p, p.intro + p.stitch + 0.01).phase).toBe("reveal");
    expect(phaseAt(p, p.intro + p.stitch + p.reveal + 0.01).phase).toBe("spin");
    expect(phaseAt(p, p.total - 0.01).phase).toBe("outro");
    expect(phaseAt(p, p.total + 5)).toEqual({ phase: "outro", k: 1 });
  });

  it("sans motif : pas de séquence de broderie ; sans 3D : pas de rotation", () => {
    const noEmb = videoPlan(false, true), no3d = videoPlan(true, false);
    expect(noEmb.stitch + noEmb.reveal).toBe(0);
    expect(phaseAt(noEmb, noEmb.intro + 0.01).phase).toBe("spin");
    expect(no3d.spin).toBe(0);
    expect(phaseAt(no3d, no3d.intro + no3d.stitch + no3d.reveal + 0.01).phase).toBe("outro");
  });

  it("points brodés : de 0 au total, sans jamais reculer", () => {
    expect(stitchesAt(9541, 0)).toBe(0);
    expect(stitchesAt(9541, 1)).toBe(9541);
    expect(stitchesAt(9541, 0.5)).toBe(Math.round(9541 / 2));
    let prev = 0;
    for (let i = 0; i <= 200; i++) { const n = stitchesAt(9541, i / 200); expect(n).toBeGreaterThanOrEqual(prev); prev = n; }
    expect(stitchesAt(9541, -1)).toBe(0);
    expect(stitchesAt(9541, 2)).toBe(9541);
  });

  it("format : MP4 de préférence, sinon WebM, sinon rien", () => {
    expect(pickVideoMime(() => true)).toEqual({ mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" });
    expect(pickVideoMime((m) => m.startsWith("video/webm"))).toEqual({ mime: "video/webm;codecs=vp9", ext: "webm" });
    expect(pickVideoMime((m) => m === "video/webm")).toEqual({ mime: "video/webm", ext: "webm" });
    expect(pickVideoMime(() => false)).toBeNull();
  });
});
