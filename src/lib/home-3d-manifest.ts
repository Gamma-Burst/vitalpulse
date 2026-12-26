export type HomeTile3DKind =
  | "fasting"
  | "hydration"
  | "steps"
  | "weight"
  | "meals"
  | "body"
  | "fiber"
  | "bank";

export interface HomeTile3DSpec {
  kind: HomeTile3DKind;
  labelFr: string;
  modelUrl: string;
  accentHex: string;
  secondaryHex: string;
  baseScale: number;
  spinSpeed: number;
  floatAmp: number;
  initialRotY: number;
  initialRotX: number;
}

export const HOME_TILE_3D_MANIFEST: Record<HomeTile3DKind, HomeTile3DSpec> = {
  fasting: {
    kind: "fasting",
    labelFr: "Jeûne & OMAD",
    modelUrl: "/models/home/tile-fasting.glb",
    accentHex: "#fbbf24",
    secondaryHex: "#10b981",
    baseScale: 1.0,
    spinSpeed: 0.45,
    floatAmp: 0.055,
    initialRotY: 0.25,
    initialRotX: 0.14,
  },
  hydration: {
    kind: "hydration",
    labelFr: "Hydratation",
    modelUrl: "/models/home/tile-hydration.glb",
    accentHex: "#38bdf8",
    secondaryHex: "#22d3ee",
    baseScale: 1.02,
    spinSpeed: 0.55,
    floatAmp: 0.065,
    initialRotY: 0.15,
    initialRotX: 0.15,
  },
  steps: {
    kind: "steps",
    labelFr: "Pas & Activité",
    modelUrl: "/models/home/tile-steps.glb?v=2",
    accentHex: "#34d399",
    secondaryHex: "#10b981",
    baseScale: 1.08,
    spinSpeed: 0.6,
    floatAmp: 0.05,
    initialRotY: -0.75,
    initialRotX: 0.14,
  },
  weight: {
    kind: "weight",
    labelFr: "Poids & Tendance",
    modelUrl: "/models/home/tile-weight.glb",
    accentHex: "#22d3ee",
    secondaryHex: "#34d399",
    baseScale: 1.06,
    spinSpeed: 0.38,
    floatAmp: 0.045,
    initialRotY: -0.35,
    initialRotX: 0.54,
  },
  meals: {
    kind: "meals",
    labelFr: "Repas & Scan",
    modelUrl: "/models/home/tile-meals.glb",
    accentHex: "#f59e0b",
    secondaryHex: "#34d399",
    baseScale: 1.04,
    spinSpeed: 0.48,
    floatAmp: 0.055,
    initialRotY: 0.2,
    initialRotX: 0.44,
  },
  body: {
    kind: "body",
    labelFr: "Corps & Sang",
    modelUrl: "/models/home/tile-body.glb?v=2",
    accentHex: "#fb7185",
    secondaryHex: "#34d399",
    baseScale: 1.04,
    spinSpeed: 0.42,
    floatAmp: 0.06,
    initialRotY: 0.1,
    initialRotX: 0.16,
  },
  fiber: {
    kind: "fiber",
    labelFr: "Fibres & micro",
    modelUrl: "/models/home/tile-fiber.glb",
    accentHex: "#a78bfa",
    secondaryHex: "#34d399",
    baseScale: 1.04,
    spinSpeed: 0.5,
    floatAmp: 0.055,
    initialRotY: 0.3,
    initialRotX: 0.16,
  },
  bank: {
    kind: "bank",
    labelFr: "Marge 7 jours",
    modelUrl: "/models/home/tile-bank.glb",
    accentHex: "#34d399",
    secondaryHex: "#fbbf24",
    baseScale: 1.04,
    spinSpeed: 0.44,
    floatAmp: 0.055,
    initialRotY: -0.6,
    initialRotX: 0.14,
  },
};

export interface TileTiltAngles {
  rotateX: number;
  rotateY: number;
  spotXPct: number;
  spotYPct: number;
}

/**
 * Calcule l'inclinaison 3D magnétique et les coordonnées du reflet spéculaire
 * à partir de la position relative normalisée [-1..1] du curseur sur une tuile.
 */
export function computeTileTiltAngles(
  relX: number,
  relY: number,
  maxDeg: number = 4.5
): TileTiltAngles {
  const cx = Math.max(-1, Math.min(1, Number.isFinite(relX) ? relX : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(relY) ? relY : 0));
  const clampedMax = Math.max(0, Math.min(12, maxDeg));

  return {
    rotateX: +(-cy * clampedMax).toFixed(2),
    rotateY: +(cx * clampedMax).toFixed(2),
    spotXPct: +((cx + 1) * 50).toFixed(1),
    spotYPct: +((cy + 1) * 50).toFixed(1),
  };
}

export interface HeroAuroraPalette {
  colorA: [number, number, number];
  colorB: [number, number, number];
  colorC: [number, number, number];
  intensity: number;
}

/**
 * Palette du shader GLSL WebGL de la carte Hero selon l'état des objectifs du jour
 * et le thème (clair ou sombre).
 */
export function resolveHeroAuroraPalette(
  status: "on_track" | "attention" | "behind",
  isLightTheme: boolean
): HeroAuroraPalette {
  if (status === "on_track") {
    return {
      colorA: [0.06, 0.72, 0.5], // émeraude FolloWeight
      colorB: [0.22, 0.74, 0.97], // cyan électrique
      colorC: [0.2, 0.83, 0.6], // menthe vive
      intensity: isLightTheme ? 0.16 : 0.34,
    };
  }
  return {
    colorA: [0.95, 0.35, 0.28], // corail / rouge doux (cohérent poitrine mascotte)
    colorB: [0.96, 0.62, 0.12], // ambre chaud
    colorC: [0.08, 0.62, 0.45], // émeraude base
    intensity: isLightTheme ? 0.14 : 0.3,
  };
}

export interface MultiViewRectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface MultiViewSlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
  scissorY: number;
  scissorH: number;
  visible: boolean;
}

/**
 * Convertit le rectangle viewport d'un slot DOM en coordonnées Three.js `setViewport` / `setScissor`
 * strictement relatives au rectangle réel du canvas (insensible au zoom OS/DPR ou aux transforms parents).
 */
export function computeMultiViewSlotRect(
  slotRect: MultiViewRectLike,
  canvasRect: MultiViewRectLike,
  minVisibleTop: number,
  maxVisibleBottom: number
): MultiViewSlotRect {
  const cw = canvasRect.width;
  const ch = canvasRect.height;

  if (
    slotRect.width <= 4 ||
    slotRect.height <= 4 ||
    cw <= 4 ||
    ch <= 4 ||
    slotRect.bottom <= minVisibleTop ||
    slotRect.top >= maxVisibleBottom ||
    slotRect.right <= canvasRect.left ||
    slotRect.left >= canvasRect.right
  ) {
    return { x: 0, y: 0, w: 0, h: 0, scissorY: 0, scissorH: 0, visible: false };
  }

  const x = Math.round(slotRect.left - canvasRect.left);
  const y = Math.round(canvasRect.bottom - slotRect.bottom);
  const w = Math.max(1, Math.round(slotRect.width));
  const h = Math.max(1, Math.round(slotRect.height));

  const minCanvasY = Math.max(0, Math.round(canvasRect.bottom - maxVisibleBottom));
  const maxCanvasY = Math.min(ch, Math.round(canvasRect.bottom - minVisibleTop));

  const scissorY = Math.max(y, minCanvasY);
  const scissorTop = Math.min(y + h, maxCanvasY);
  const scissorH = Math.max(0, scissorTop - scissorY);

  if (scissorH <= 2) {
    return { x, y, w, h, scissorY, scissorH: 0, visible: false };
  }

  return { x, y, w, h, scissorY, scissorH, visible: true };
}

/**
 * Calcule la résolution physique (px) d'un canvas de tuile 3D native à partir de sa taille CSS
 * et du DPR écran, bornée entre 64 px et 256 px pour garder une netteté Retina sans surcoût GPU.
 */
export function computeSlotCanvasPixelSize(cssSize: number, dpr: number): number {
  const safeCss = Number.isFinite(cssSize) && cssSize > 0 ? cssSize : 50;
  const safeDpr = Number.isFinite(dpr) && dpr > 0 ? Math.min(2, dpr) : 1;
  return Math.max(64, Math.min(256, Math.round(safeCss * safeDpr)));
}
