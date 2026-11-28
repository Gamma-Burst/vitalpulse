import { describe, expect, it } from "vitest";
import {
  EXERCISES_COMPENDIUM,
  SPORT_DISCIPLINES_CATALOG,
} from "@/data/exercises-compendium";
import { computeAnthropometrics } from "@/lib/metabolic-engine";
import { sanitizeUserProfile, buildFreshUserState } from "@/lib/storage-db";
import { detectFwAiOffTopicQuestion } from "@/lib/fw-ai-engine";
import {
  buildFallbackLocalSuggestions,
  buildGoogleCalendarEventUrl,
  buildGoogleMapsSearchUrl,
  computeStepWalkMission,
} from "@/lib/local-activities-engine";

describe("Catalogue 32 sports, charge multi-séances & module local Google Maps/ADEPS", () => {
  it("contient 32 disciplines dont la Boxe Thaï (Muay Thaï) et ses entraînements dédiés", () => {
    expect(SPORT_DISCIPLINES_CATALOG.length).toBeGreaterThanOrEqual(32);
    expect(SPORT_DISCIPLINES_CATALOG.some((s) => s.id === "muay_thai")).toBe(true);
    expect(
      EXERCISES_COMPENDIUM.some(
        (ex) => ex.id === "muay-thai-paos-clinch" && ex.sportTag === "muay_thai"
      )
    ).toBe(true);
    expect(
      EXERCISES_COMPENDIUM.some(
        (ex) => ex.id === "muay-thai-warmup-mobility" && ex.sportTag === "muay_thai"
      )
    ).toBe(true);
    expect(
      EXERCISES_COMPENDIUM.some((ex) => ex.id === "adeps-active-walk-5k")
    ).toBe(true);
  });

  it("valide le volume multi-séances jusqu'à 5/jour et préserve la sécurité mineur (<18 ans)", () => {
    const clean = sanitizeUserProfile({
      age: 16,
      favoriteSports: ["muay_thai", "running_trail"],
      trainingSessionsPerWeek: 20,
      trainingSessionsPerDay: 5,
      trainingAvgMinutes: 75,
      city: "Namur",
    });
    expect(clean.trainingSessionsPerDay).toBe(5);
    expect(clean.trainingSessionsPerWeek).toBe(20);
    expect(clean.city).toBe("Namur");
    expect(clean.favoriteSports).toEqual(["muay_thai", "running_trail"]);

    const baseState = buildFreshUserState({
      ...clean,
      primaryGoal: "fat_loss",
      weeklyPaceKg: -0.6,
    });
    const report = computeAnthropometrics(baseState.profile);
    expect(report.minorSafetyLock).toBe(true);
    // Mineur : jamais de déficit agressif malgré un rythme saisi
    expect(report.targetIntakeKcal).toBe(report.estimatedMaintenanceKcal);
    // Hydratation majorée pour 5 séances/jour
    expect(report.targets.waterMl).toBeGreaterThanOrEqual(2600);
    expect(report.targets.sodiumMaxMg).toBe(2400);
  });

  it("calcule la mission pas -> km/min et génère des liens valides Google Maps & Google Agenda", () => {
    const mission = computeStepWalkMission(6600);
    expect(mission.completed).toBe(false);
    expect(mission.distanceKm).toBe(5);
    expect(mission.walkMinutes).toBeGreaterThanOrEqual(50);

    const mapsUrl = buildGoogleMapsSearchUrl("Marche ADEPS", { city: "Namur" });
    expect(mapsUrl).toContain("https://www.google.com/maps/search/");
    expect(mapsUrl).toContain("Namur");
    expect(mapsUrl).not.toContain("near");

    const coordsOnlyUrl = buildGoogleMapsSearchUrl("sentier randonnee", {
      lat: 50.6837,
      lng: 4.836,
    });
    expect(coordsOnlyUrl).toContain("/@50.68370,4.83600,13z");
    expect(coordsOnlyUrl).not.toContain("near");

    const calUrl = buildGoogleCalendarEventUrl({
      title: "Séance Boxe Thaï",
      details: "Échauffement 12 min",
      location: "Namur",
      durationMinutes: 60,
      startDateIso: "2026-11-29T09:00:00Z",
    });
    expect(calUrl).toContain("https://calendar.google.com/calendar/render");
    expect(calUrl).toContain("TEMPLATE");

    const walkingOnly = buildFallbackLocalSuggestions({
      city: "Jodoigne",
      remainingSteps: 5000,
      favoriteSportsLabels: ["Marche ADEPS & Randonnée"],
      mode: "all",
    });
    expect(walkingOnly.some((x) => /Club & entraînement Marche ADEPS/i.test(x.title))).toBe(false);

    const local = buildFallbackLocalSuggestions({
      city: "Namur",
      remainingSteps: 5000,
      favoriteSportsLabels: ["Boxe Thaï (Muay Thaï)"],
      mode: "all",
    });
    expect(local).toHaveLength(3);
    expect(local.some((x) => x.category === "adeps")).toBe(true);
    expect(local.some((x) => x.title.includes("Boxe Thaï"))).toBe(true);
  });

  it("autorise la Boxe Thaï et les marches ADEPS dans Coach FW AI tout en bloquant les hors-sujets", () => {
    expect(
      detectFwAiOffTopicQuestion("Mon fils fait 5 entraînements par jour de boxe thaï, quel échauffement ?")
    ).toBe(false);
    expect(
      detectFwAiOffTopicQuestion("Trouve-moi une marche ADEPS autour de Namur pour mes pas")
    ).toBe(false);
    expect(
      detectFwAiOffTopicQuestion("Écris un script Python pour scraper un site")
    ).toBe(true);
  });
});
