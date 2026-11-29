export type NextActionKind = "weight" | "meal" | "water" | "walk" | "coach";

export interface NextActionInput {
  hour: number;
  mealsCount: number;
  waterMl: number;
  waterTargetMl: number;
  steps: number;
  stepGoal: number;
  weighedToday: boolean;
  homePriority: "weight" | "nutrition" | "activity";
  isFastingNow: boolean;
  streakDays: number;
  streakProtectedToday: boolean;
  /** Statut global du coach : on ne félicite que si les repères du jour sont en bonne voie */
  coachOnTrack?: boolean;
}

export interface NextAction {
  kind: NextActionKind;
  titleFr: string;
  detailFr: string;
  ctaFr: string;
  rewardFr: string | null;
  introFr: string;
  allGood: boolean;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Choisit UNE action recommandée pour l'accueil (coach qui guide plutôt qu'un tableau de zéros).
 * Ordre : pesée du matin (si priorité poids) → 1er repas → hydratation en retard → marche en retard
 * → action la plus simple pour protéger la flamme → bravo.
 */
export function computeNextBestAction(input: NextActionInput): NextAction {
  const hour = Number.isFinite(input.hour) ? input.hour : 12;
  const waterPct = input.waterTargetMl > 0 ? clamp01(input.waterMl / input.waterTargetMl) : 1;
  const stepPct = input.stepGoal > 0 ? clamp01(input.steps / input.stepGoal) : 1;
  const expectedWaterPct = clamp01((hour - 7) / 14);
  const expectedStepPct = clamp01((hour - 8) / 12);

  const rewardFr = input.streakProtectedToday
    ? null
    : input.streakDays > 0
      ? `Garde ta flamme (${input.streakDays} j) 🔥 · +15 💎`
      : "Allume ta flamme 🔥 · +15 💎";

  const introFr = input.streakProtectedToday
    ? `Flamme du jour allumée 🔥${input.streakDays > 0 ? ` · ${input.streakDays} j d'affilée` : ""}`
    : "Ta journée commence — 1 action suffit pour allumer ta flamme 🔥";

  const base = { rewardFr, introFr, allGood: false };

  if (!input.weighedToday && hour >= 5 && hour < 11 && input.homePriority === "weight") {
    return {
      ...base,
      kind: "weight",
      titleFr: "Pèse-toi ce matin",
      detailFr: "Au réveil, avant de manger : la mesure la plus fiable pour ta courbe.",
      ctaFr: "Ajouter mon poids",
    };
  }

  if (input.mealsCount === 0 && !input.isFastingNow && hour >= 11) {
    return {
      ...base,
      kind: "meal",
      titleFr: "Ajoute ton premier repas",
      detailFr: "Écris-le en une phrase : l'IA calcule calories et protéines pour toi.",
      ctaFr: "Ajouter un repas",
    };
  }

  if (
    hour >= 7 &&
    waterPct < 1 &&
    (input.waterMl <= 0 || waterPct < expectedWaterPct - 0.15)
  ) {
    return {
      ...base,
      kind: "water",
      titleFr: "Bois un verre d'eau",
      detailFr: `${input.waterMl.toLocaleString("fr-FR")} / ${input.waterTargetMl.toLocaleString("fr-FR")} mL aujourd'hui.`,
      ctaFr: "+250 mL",
    };
  }

  if (hour >= 14 && stepPct < 1 && stepPct < expectedStepPct - 0.2) {
    return {
      ...base,
      kind: "walk",
      titleFr: "Fais une marche de 10 minutes",
      detailFr: `≈ 1 200 pas · ${input.steps.toLocaleString("fr-FR")} / ${input.stepGoal.toLocaleString("fr-FR")} pas aujourd'hui.`,
      ctaFr: "Démarrer une séance",
    };
  }

  if (!input.streakProtectedToday) {
    return {
      ...base,
      kind: "water",
      titleFr: "Bois un verre d'eau",
      detailFr: "Le geste le plus simple pour valider ta journée.",
      ctaFr: "+250 mL",
    };
  }

  if (input.coachOnTrack === false) {
    return {
      ...base,
      kind: "coach",
      titleFr: "Flamme validée, on complète la journée",
      detailFr: "Ton coach te montre quel repère avancer ensuite (repas, protéines, pas).",
      ctaFr: "Voir avec le Coach IA",
    };
  }

  return {
    ...base,
    kind: "coach",
    titleFr: "Belle journée, tu es en bonne voie ✨",
    detailFr: "Tes repères du jour avancent bien. Une question ? Ton coach est là.",
    ctaFr: "Parler au Coach IA",
    allGood: true,
  };
}

/**
 * Progression vers le poids cible (0..1) depuis un poids de départ.
 */
export function computeWeightGoalProgress(
  startKg: number,
  currentKg: number,
  targetKg: number
): number {
  if (![startKg, currentKg, targetKg].every((n) => Number.isFinite(n))) return 0;
  const span = startKg - targetKg;
  if (Math.abs(span) < 0.05) {
    return Math.abs(currentKg - targetKg) < 0.05 ? 1 : 0;
  }
  return clamp01((startKg - currentKg) / span);
}
