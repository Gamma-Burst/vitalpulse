import { describe, expect, it } from "vitest";
import {
  buildFrenchVoiceAnnouncement,
  buildLiveWorkoutSession,
  computeLiveActivityMetrics,
  formatElapsedHms,
  haversineDistanceKm,
  LIVE_SPORT_PRESETS,
  shouldAcceptGpsDelta,
} from "@/lib/live-sport-tracker";

describe("live-sport-tracker (GPS, km, calories nettes & coach vocal FR)", () => {
  it("calcule correctement une distance orthodromique Haversine (~1,11 km par 0,01° lat)", () => {
    const d = haversineDistanceKm(50.85, 4.35, 50.86, 4.35);
    expect(d).toBeGreaterThan(1.05);
    expect(d).toBeLessThan(1.18);
  });

  it("filtre la dérive GPS (< 4 m, imprécision > 50 m ou saut irréaliste > 75 km/h)", () => {
    expect(shouldAcceptGpsDelta(0.001, 2, 10)).toBe(false);
    expect(shouldAcceptGpsDelta(0.05, 5, 80)).toBe(false);
    expect(shouldAcceptGpsDelta(0.5, 2, 10)).toBe(false); // 900 km/h
    expect(shouldAcceptGpsDelta(0.025, 8, 12)).toBe(true); // ~11,25 km/h
  });

  it("calcule les calories nettes, l'allure et les pas équivalents par sport", () => {
    const run = computeLiveActivityMetrics({
      sport: "running",
      elapsedSec: 1800,
      distanceKm: 5.0,
      weightKg: 75,
      bmrKcal: 1650,
    });
    expect(run.completedKm).toBe(5);
    expect(run.paceMinPerKmLabel).toBe("6'00\"");
    expect(run.speedKmh).toBe(10);
    expect(run.netKcal).toBeGreaterThan(250);
    expect(run.estimatedStepsOverlap).toBe(5 * LIVE_SPORT_PRESETS.running.stepsPerKm);

    const cycle = computeLiveActivityMetrics({
      sport: "cycling",
      elapsedSec: 1800,
      distanceKm: 12.0,
      weightKg: 75,
      bmrKcal: 1650,
    });
    expect(cycle.estimatedStepsOverlap).toBe(0);
    expect(cycle.speedKmh).toBe(24);
  });

  it("formate la durée et génère une annonce vocale française claire au kilomètre et à l'arrivée", () => {
    expect(formatElapsedHms(65)).toBe("01:05");
    expect(formatElapsedHms(3665)).toBe("1:01:05");

    const kmMsg = buildFrenchVoiceAnnouncement({
      sport: "running",
      kind: "milestone",
      distanceKm: 1.04,
      elapsedSec: 342,
      netKcal: 68,
    });
    expect(kmMsg).toContain("kilomètre 1");
    expect(kmMsg).toContain("68 kilocalories");

    const finishMsg = buildFrenchVoiceAnnouncement({
      sport: "walking",
      kind: "finish",
      distanceKm: 2.35,
      elapsedSec: 1500,
      netKcal: 112,
    });
    expect(finishMsg).toContain("2,35 kilomètres");
    expect(finishMsg).toContain("112 kilocalories");
  });

  it("construit une séance WorkoutSession valide prête à enregistrer dans le bilan du jour", () => {
    const wo = buildLiveWorkoutSession({
      sport: "running",
      dateKey: "2026-11-27",
      elapsedSec: 900,
      distanceKm: 2.5,
      weightKg: 72,
      bmrKcal: 1550,
    });
    expect(wo.category).toBe("endurance_cardio");
    expect(wo.durationMinutes).toBe(15);
    expect(wo.netCaloriesBurned).toBeGreaterThan(100);
    expect(wo.title).toContain("Course à pied");
    expect(wo.title).toContain("2,50 km");
  });
});
