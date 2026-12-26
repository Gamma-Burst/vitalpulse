import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeMultiViewSlotRect,
  computeSlotCanvasPixelSize,
  computeTileTiltAngles,
  HOME_TILE_3D_MANIFEST,
  resolveHeroAuroraPalette,
} from "@/lib/home-3d-manifest";

describe("Home 3D Tripo GLBs, GSAP Tilt & WebGL Aurora Helpers", () => {
  it("contient les 6 modèles 3D GLB optimisés (< 600 Ko) dans public/models/home/", () => {
    const entries = Object.values(HOME_TILE_3D_MANIFEST);
    expect(entries).toHaveLength(8);

    for (const spec of entries) {
      const cleanRelPath = spec.modelUrl.split("?")[0].replace(/^\//, "");
      const absPath = path.join(process.cwd(), "public", cleanRelPath);
      expect(fs.existsSync(absPath)).toBe(true);
      const stat = fs.statSync(absPath);
      expect(stat.size).toBeGreaterThan(10_000);
      expect(stat.size).toBeLessThan(600_000);
    }
  });

  it("calcule des angles d'inclinaison magnétique GSAP bornés et symétriques", () => {
    const center = computeTileTiltAngles(0, 0);
    expect(center.rotateX).toBeCloseTo(0, 5);
    expect(center.rotateY).toBeCloseTo(0, 5);
    expect(center.spotXPct).toBe(50);
    expect(center.spotYPct).toBe(50);

    const extreme = computeTileTiltAngles(5, -5, 4.5);
    expect(extreme.rotateX).toBe(4.5);
    expect(extreme.rotateY).toBe(4.5);
    expect(extreme.spotXPct).toBe(100);
    expect(extreme.spotYPct).toBe(0);
  });

  it("retourne une palette WebGL distincte pour on_track vs behind et mode clair vs sombre", () => {
    const okDark = resolveHeroAuroraPalette("on_track", false);
    const behindDark = resolveHeroAuroraPalette("behind", false);
    const okLight = resolveHeroAuroraPalette("on_track", true);

    expect(okDark.colorA[1]).toBeGreaterThan(okDark.colorA[0]); // dominant émeraude
    expect(behindDark.colorA[0]).toBeGreaterThan(behindDark.colorA[1]); // dominant rouge/corail doux
    expect(okLight.intensity).toBeLessThan(okDark.intensity);
  });

  it("convertit exactement un slot DOM en coordonnées canvas Multi-View WebGL sans dérive DPI/transform", () => {
    const canvasRect = {
      left: 10,
      top: 20,
      right: 1290,
      bottom: 820,
      width: 1280,
      height: 800,
    };
    const slotRect = {
      left: 410,
      top: 520,
      right: 460,
      bottom: 570,
      width: 50,
      height: 50,
    };

    const vp = computeMultiViewSlotRect(slotRect, canvasRect, 20, 820);
    expect(vp).toEqual({
      x: 400,
      y: 250,
      w: 50,
      h: 50,
      scissorY: 250,
      scissorH: 50,
      visible: true,
    });

    // Clipping sous la barre haute mobile (minVisibleTop = 550)
    const clipped = computeMultiViewSlotRect(slotRect, canvasRect, 550, 820);
    expect(clipped.visible).toBe(true);
    expect(clipped.y).toBe(250);
    expect(clipped.scissorY).toBe(250);
    expect(clipped.scissorH).toBe(20);
  });

  it("borne la résolution physique des canvas 3D natifs entre 64 et 256 px selon le DPR", () => {
    expect(computeSlotCanvasPixelSize(50, 1)).toBe(64);
    expect(computeSlotCanvasPixelSize(50, 2)).toBe(100);
    expect(computeSlotCanvasPixelSize(50, 3)).toBe(100); // DPR plafonné à 2
    expect(computeSlotCanvasPixelSize(180, 2)).toBe(256); // plafond 256 px
  });
});
