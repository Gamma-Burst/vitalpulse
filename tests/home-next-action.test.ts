import { describe, expect, it } from "vitest";
import {
  computeNextBestAction,
  computeWeightGoalProgress,
  type NextActionInput,
} from "@/lib/home-next-action";

const base: NextActionInput = {
  hour: 13,
  mealsCount: 1,
  waterMl: 1200,
  waterTargetMl: 2200,
  steps: 6000,
  stepGoal: 8000,
  weighedToday: true,
  homePriority: "weight",
  isFastingNow: false,
  streakDays: 4,
  streakProtectedToday: true,
};

describe("home-next-action", () => {
  it("propose la pesée du matin quand le poids est la priorité", () => {
    const a = computeNextBestAction({ ...base, hour: 8, weighedToday: false });
    expect(a.kind).toBe("weight");
    expect(a.ctaFr).toBe("Ajouter mon poids");
  });

  it("propose le premier repas après 11 h, sauf pendant le jeûne", () => {
    expect(computeNextBestAction({ ...base, mealsCount: 0 }).kind).toBe("meal");
    expect(computeNextBestAction({ ...base, mealsCount: 0, isFastingNow: true }).kind).not.toBe("meal");
  });

  it("propose de boire quand l'hydratation est en retard", () => {
    const a = computeNextBestAction({ ...base, hour: 16, waterMl: 300 });
    expect(a.kind).toBe("water");
    expect(a.ctaFr).toBe("+250 mL");
  });

  it("propose une marche l'après-midi si les pas sont en retard", () => {
    const a = computeNextBestAction({ ...base, hour: 18, waterMl: 2000, steps: 1500 });
    expect(a.kind).toBe("walk");
  });

  it("protège la flamme avec l'action la plus simple puis félicite quand tout va bien", () => {
    const unlit = computeNextBestAction({ ...base, streakProtectedToday: false });
    expect(unlit.kind).toBe("water");
    expect(unlit.rewardFr).toContain("flamme");
    expect(unlit.introFr).toContain("1 action suffit");

    const done = computeNextBestAction(base);
    expect(done.allGood).toBe(true);
    expect(done.kind).toBe("coach");
    expect(done.rewardFr).toBeNull();

    const notOnTrack = computeNextBestAction({ ...base, coachOnTrack: false });
    expect(notOnTrack.allGood).toBe(false);
    expect(notOnTrack.kind).toBe("coach");
    expect(notOnTrack.titleFr).not.toContain("bonne voie");
  });

  it("calcule la progression vers le poids cible en perte comme en prise", () => {
    expect(computeWeightGoalProgress(130, 120, 90)).toBeCloseTo(0.25, 5);
    expect(computeWeightGoalProgress(60, 63, 66)).toBeCloseTo(0.5, 5);
    expect(computeWeightGoalProgress(80, 85, 75)).toBe(0);
    expect(computeWeightGoalProgress(75, 75, 75)).toBe(1);
  });
});
