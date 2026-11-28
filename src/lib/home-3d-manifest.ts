export type HomeTile3DKind =
  | "fasting"
  | "hydration"
  | "steps"
  | "weight"
  | "meals"
  | "body";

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
