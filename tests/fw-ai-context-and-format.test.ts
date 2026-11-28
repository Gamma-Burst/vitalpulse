import { describe, expect, it } from "vitest";
import {
  buildPersonalizedFwAiBriefing,
  computeDailyGoalHealthStatus,
  parseSimpleMarkdownBlocks,
  type FwAiContextPayload,
} from "@/lib/fw-ai-engine";

const SAMPLE_CTX: FwAiContextPayload = {
  profile: {
    name: "Camille",
    age: 31,
    sex: "female",
    weightKg: 63.5,
    targetWeightKg: 59,
    primaryGoal: "recomposition",
    specialMode: "standard",
  },
  anthro: {
    bmi: 22.1,
    targetIntakeKcal: 1850,
    clinicalFloorKcal: 1400,
    estimatedMaintenanceKcal: 2150,
    perMealProteinBolusG: 30,
    targets: {
      proteinG: 120,
      carbsG: 185,
      fatG: 65,
      fiberG: 28,
      waterMl: 2200,
      sodiumMaxMg: 2300,
    },
  },
  todayBalance: {
    intakeKcal: 1120,
    targetIntakeKcal: 1980,
    sportRefuelKcal: 130,
    remainingToTargetKcal: 860,
    activeCaloriesKcal: 310,
    workoutMinutes: 35,
    rawSteps: 8240,
    waterMl: 1400,
    macros: {
      proteinG: 72,
      carbsG: 110,
      fatG: 34,
      fiberG: 18,
      sodiumMg: 1100,
    },
  },
  todayMeals: [
    {
      title: "Bol skyr & flocons d'avoine",
      mealType: "breakfast",
      kcal: 420,
      proteinG: 32,
      novaGroup: 1,
    },
  ],
  wearable: {
    deviceName: "Huawei Watch GT",
    heartRateBpm: 68,
  },
};

describe("FW AI briefing personnalisé & parseur markdown sûr", () => {
  it("intègre le prénom, les métriques du jour, le repas saisi et la montre dans le briefing", () => {
    const briefing = buildPersonalizedFwAiBriefing(SAMPLE_CTX);
    expect(briefing.greetingFr).toContain("Camille");
    expect(briefing.greetingFr).toContain("1120 kcal");
    expect(briefing.greetingFr).toContain("72/120 g");
    expect(briefing.greetingFr).toContain("Bol skyr & flocons d'avoine");
    expect(briefing.greetingFr).toContain("68 bpm");
    expect(briefing.statusPills.some((p) => p.label.includes("68 bpm"))).toBe(true);
    expect(briefing.suggestedPrompts.length).toBeGreaterThanOrEqual(3);
  });

  it("parse proprement les paragraphes, listes à puces et segments en gras", () => {
    const blocks = parseSimpleMarkdownBlocks(
      "Voici votre plan :\n- **Dîner** : 150 g de saumon\n- Hydratation : 500 mL d'eau"
    );
    expect(blocks).toHaveLength(3);
    expect(blocks[0].type).toBe("paragraph");
    expect(blocks[1].type).toBe("bullet");
    expect(blocks[1].segments[0]).toEqual({ type: "bold", text: "Dîner" });
  });

  it("bascule le voyant mascotte au rouge doux si les objectifs du jour ne sont pas encore atteints et au vert sinon", () => {
    const incomplete = computeDailyGoalHealthStatus({
      intakeKcal: 0,
      targetIntakeKcal: 2000,
      proteinG: 0,
      targetProteinG: 120,
      waterMl: 250,
      targetWaterMl: 2200,
      rawSteps: 1200,
      dailyStepGoal: 8000,
      workoutMinutes: 0,
    });
    expect(incomplete.status).toBe("attention");
    expect(incomplete.metCount).toBe(0);
    expect(incomplete.pillLabelFr).toBe("Objectifs en cours");

    const onTrack = computeDailyGoalHealthStatus({
      intakeKcal: 1850,
      targetIntakeKcal: 2000,
      proteinG: 112,
      targetProteinG: 120,
      waterMl: 1950,
      targetWaterMl: 2200,
      rawSteps: 7400,
      dailyStepGoal: 8000,
      workoutMinutes: 30,
    });
    expect(onTrack.status).toBe("on_track");
    expect(onTrack.metCount).toBe(4);
    expect(onTrack.pillLabelFr).toBe("Objectifs au vert");
  });
});
