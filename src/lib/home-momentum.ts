export type MomentumPillarId = "hydration" | "steps" | "meals" | "fasting";

export interface DailyMomentumPillar {
  id: MomentumPillarId;
  labelFr: string;
  valueLabelFr: string;
  ratio: number; // 0..1
  colorClass: string;
  accentHex: string;
}

export interface DailyMomentumInput {
  waterMl: number;
  waterTargetMl: number;
  rawSteps: number;
  stepGoal: number;
  mealsCount: number;
  proteinG: number;
  proteinTargetG: number;
  fastingActive: boolean;
  fastingProgress: number; // 0..1
  streakProtectedToday: boolean;
}

export interface DailyMomentumSummary {
  scorePct: number;
  labelFr: string;
  toneClass: string;
  pillars: DailyMomentumPillar[];
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/**
 * Calcule un score bienveillant de « Rythme du jour » (0..100 %) inspiré de Gentler Streak / MacroFactor.
 * Pondération équilibrée : Eau 25 %, Pas 25 %, Repas & Protéines 30 %, Jeûne ou Habitudes 20 %.
 */
export function computeDailyMomentumSummary(
  input: DailyMomentumInput
): DailyMomentumSummary {
  const waterTarget = Math.max(1200, input.waterTargetMl || 2200);
  const waterRatio = clamp01((input.waterMl || 0) / waterTarget);

  const stepGoal = Math.max(1500, input.stepGoal || 8000);
  const stepsRatio = clamp01((input.rawSteps || 0) / stepGoal);

  const proteinTarget = Math.max(50, input.proteinTargetG || 100);
  const proteinRatio = clamp01((input.proteinG || 0) / proteinTarget);
  const mealsPresence = input.mealsCount >= 1 ? 0.3 : 0;
  const mealsRatio = clamp01(mealsPresence + proteinRatio * 0.7);

  const routineRatio = input.fastingActive
    ? clamp01(input.fastingProgress)
    : input.streakProtectedToday
      ? 1
      : input.mealsCount >= 1 || input.waterMl > 0 || input.rawSteps > 0
        ? 0.45
        : 0;

  const weighted =
    waterRatio * 0.25 +
    stepsRatio * 0.25 +
    mealsRatio * 0.3 +
    routineRatio * 0.2;
  const scorePct = Math.round(weighted * 100);

  let labelFr = "Tout commence maintenant";
  let toneClass = "text-slate-300 border-slate-500/30 bg-slate-500/15";
  if (scorePct >= 90) {
    labelFr = "Journée validée";
    toneClass = "text-emerald-200 border-emerald-400/45 bg-emerald-500/20";
  } else if (scorePct >= 65) {
    labelFr = "Super élan";
    toneClass = "text-emerald-300 border-emerald-400/35 bg-emerald-500/15";
  } else if (scorePct >= 30) {
    labelFr = "Bon rythme";
    toneClass = "text-cyan-200 border-cyan-400/35 bg-cyan-500/15";
  } else if (scorePct > 0) {
    labelFr = "Journée lancée";
    toneClass = "text-amber-200 border-amber-400/35 bg-amber-500/15";
  }

  return {
    scorePct,
    labelFr,
    toneClass,
    pillars: [
      {
        id: "hydration",
        labelFr: "Eau",
        valueLabelFr: `${Math.round(waterRatio * 100)} %`,
        ratio: waterRatio,
        colorClass: "bg-sky-400",
        accentHex: "#38bdf8",
      },
      {
        id: "steps",
        labelFr: "Pas",
        valueLabelFr: `${Math.round(stepsRatio * 100)} %`,
        ratio: stepsRatio,
        colorClass: "bg-emerald-400",
        accentHex: "#34d399",
      },
      {
        id: "meals",
        labelFr: "Protéines",
        valueLabelFr: `${Math.round(proteinRatio * 100)} %`,
        ratio: mealsRatio,
        colorClass: "bg-amber-400",
        accentHex: "#fbbf24",
      },
      {
        id: "fasting",
        labelFr: input.fastingActive ? "Jeûne" : "Habitude",
        valueLabelFr: `${Math.round(routineRatio * 100)} %`,
        ratio: routineRatio,
        colorClass: "bg-cyan-400",
        accentHex: "#22d3ee",
      },
    ],
  };
}
