import { describe, expect, it } from "vitest";
import { computeDailyMomentumSummary } from "@/lib/home-momentum";

describe("computeDailyMomentumSummary", () => {
  it("retourne 0 % et un message neutre au démarrage de la journée", () => {
    const res = computeDailyMomentumSummary({
      waterMl: 0,
      waterTargetMl: 2400,
      rawSteps: 0,
      stepGoal: 8000,
      mealsCount: 0,
      proteinG: 0,
      proteinTargetG: 120,
      fastingActive: false,
      fastingProgress: 0,
      streakProtectedToday: false,
    });
    expect(res.scorePct).toBe(0);
    expect(res.labelFr).toBe("Tout commence maintenant");
    expect(res.pillars).toHaveLength(4);
    expect(res.pillars[3].labelFr).toBe("Habitude");
  });

  it("valorise une progression intermédiaire sans culpabiliser", () => {
    const res = computeDailyMomentumSummary({
      waterMl: 1200,
      waterTargetMl: 2400,
      rawSteps: 4000,
      stepGoal: 8000,
      mealsCount: 1,
      proteinG: 60,
      proteinTargetG: 120,
      fastingActive: true,
      fastingProgress: 0.5,
      streakProtectedToday: true,
    });
    expect(res.scorePct).toBeGreaterThanOrEqual(45);
    expect(res.scorePct).toBeLessThan(70);
    expect(res.labelFr).toBe("Bon rythme");
    expect(res.pillars[3].labelFr).toBe("Jeûne");
  });

  it("plafonne à 100 % et affiche Journée validée quand tous les objectifs sont remplis", () => {
    const res = computeDailyMomentumSummary({
      waterMl: 3000,
      waterTargetMl: 2400,
      rawSteps: 10000,
      stepGoal: 8000,
      mealsCount: 2,
      proteinG: 150,
      proteinTargetG: 120,
      fastingActive: false,
      fastingProgress: 0,
      streakProtectedToday: true,
    });
    expect(res.scorePct).toBe(100);
    expect(res.labelFr).toBe("Journée validée");
  });
});
