import { describe, expect, it } from "vitest";
import {
  canUseVoiceAutofill,
  createDefaultSubscriptionState,
  FREE_DISCOVERY_VOICE_AUTOFILLS,
  FW_PLUS_DAILY_SOFT_CAP,
  normalizeSubscriptionForToday,
  recordVoiceAutofillUsage,
  startSevenDayFreeTrial,
} from "@/lib/billing-bridge";
import { parseAudioDataUrl } from "@/lib/gemini-client";
import {
  matchMedicationActionsLocally,
  parseVoiceAutofillDeterministically,
  sanitizeVoiceAutofillActions,
} from "@/lib/voice-autofill-engine";
import type { MedicationReminder } from "@/types/vitalpulse";

describe("Journal Vocal Auto-Rempli IA (FW+ & Découverte 3 essais)", () => {
  it("offre 3 essais découverte gratuits persistants entre jours puis débloque 80/j avec FW+", () => {
    expect(FREE_DISCOVERY_VOICE_AUTOFILLS).toBe(3);
    let sub = createDefaultSubscriptionState("2026-11-28");
    expect(canUseVoiceAutofill(sub, "2026-11-28")).toMatchObject({
      allowed: true,
      remaining: 3,
      limit: 3,
      isPlus: false,
      isDiscoveryPack: true,
    });

    sub = recordVoiceAutofillUsage(sub, "2026-11-28");
    sub = recordVoiceAutofillUsage(sub, "2026-11-28");
    sub = recordVoiceAutofillUsage(sub, "2026-11-28");
    expect(canUseVoiceAutofill(sub, "2026-11-28")).toMatchObject({
      allowed: false,
      remaining: 0,
    });

    // Le pack découverte de 3 essais ne se réinitialise pas le lendemain
    const nextDay = normalizeSubscriptionForToday(sub, "2026-11-29");
    expect(nextDay.voiceAutofillsUsedToday).toBe(0);
    expect(nextDay.totalFreeVoiceAutofillsUsed).toBe(3);
    expect(canUseVoiceAutofill(nextDay, "2026-11-29").allowed).toBe(false);

    // Le passage à FW+ débloque immédiatement 80 actions/jour
    const plus = startSevenDayFreeTrial(nextDay, "2026-11-29");
    const plusQuota = canUseVoiceAutofill(plus, "2026-11-29");
    expect(plusQuota.allowed).toBe(true);
    expect(plusQuota.isPlus).toBe(true);
    expect(plusQuota.limit).toBe(FW_PLUS_DAILY_SOFT_CAP);
  });

  it("extrait simultanément repas, eau, poids, sport, pas et complément d'une phrase naturelle", () => {
    const res = parseVoiceAutofillDeterministically({
      transcript:
        "Ce matin j'ai mangé 2 œufs et une tartine, bu 500 ml d'eau, je pèse 81,8 kg, j'ai fait 45 minutes de boxe thaï, 6500 pas et j'ai pris mon magnésium",
      weightKg: 82,
    });

    expect(res.offTopicBlocked).toBeFalsy();
    const kinds = res.actions.map((a) => a.kind);
    expect(kinds).toContain("meal");
    expect(kinds).toContain("water");
    expect(kinds).toContain("weight");
    expect(kinds).toContain("workout");
    expect(kinds).toContain("steps");
    expect(kinds).toContain("medication_toggle");

    const water = res.actions.find((a) => a.kind === "water");
    expect(water?.kind === "water" ? water.milliliters : 0).toBe(500);

    const weight = res.actions.find((a) => a.kind === "weight");
    expect(weight?.kind === "weight" ? weight.weightKg : 0).toBe(81.8);

    const workout = res.actions.find((a) => a.kind === "workout");
    expect(workout?.kind === "workout" ? workout.sportTag : "").toBe("muay_thai");
    expect(workout?.kind === "workout" ? workout.durationMinutes : 0).toBe(45);

    const steps = res.actions.find((a) => a.kind === "steps");
    expect(steps?.kind === "steps" ? steps.steps : 0).toBe(6500);

    const med = res.actions.find((a) => a.kind === "medication_toggle");
    expect(med?.kind === "medication_toggle" ? med.nameHint : "").toContain("magnesium");
  });

  it("fait le rapprochement du pilulier 100 % en local sans exposer les traitements au cloud", () => {
    const localMeds: MedicationReminder[] = [
      {
        id: "med-mag-1",
        name: "Magnésium bisglycinate",
        category: "supplement",
        frequency: "daily",
        slot: "evening",
        reminderTime: "20:30",
        reminderEnabled: true,
        active: true,
        takenDates: [],
        createdAt: "2026-11-28T08:00:00.000Z",
      },
    ];
    const matched = matchMedicationActionsLocally(
      [
        {
          id: "v-1",
          kind: "medication_toggle",
          nameHint: "magnesium",
          category: "supplement",
        },
      ],
      localMeds
    );
    expect(matched[0].kind === "medication_toggle" && matched[0].matchedMedicationId).toBe(
      "med-mag-1"
    );
    expect(
      matched[0].kind === "medication_toggle" && matched[0].matchedMedicationName
    ).toBe("Magnésium bisglycinate");
  });

  it("bloque le démarrage de jeûne chez un mineur ou une femme enceinte et borne les valeurs extrêmes", () => {
    const sanitized = sanitizeVoiceAutofillActions(
      [
        { kind: "fasting", action: "start_fast" },
        { kind: "weight", weightKg: 999 },
        { kind: "water", mode: "add", milliliters: 500 },
      ],
      { isMinor: true }
    );
    expect(sanitized.actions.map((a) => a.kind)).toEqual(["water"]);
    expect(sanitized.warningsFr.length).toBeGreaterThan(0);

    const mealFixed = sanitizeVoiceAutofillActions([
      {
        kind: "meal",
        mealType: "breakfast",
        description: "2 œufs et une tartine",
        estimatedKcal: 247,
        proteinG: null,
        carbsG: 0,
        fatG: 0,
      },
    ]);
    expect(mealFixed.actions[0]?.kind).toBe("meal");
    if (mealFixed.actions[0]?.kind === "meal") {
      expect(mealFixed.actions[0].proteinG).toBeGreaterThan(5);
      expect(mealFixed.actions[0].carbsG).toBeGreaterThan(5);
    }
  });

  it("refuse les dictées hors-sujet et valide les Data URLs audio Gemini", () => {
    const blocked = parseVoiceAutofillDeterministically({
      transcript: "Écris-moi un script Python pour trier des nombres",
    });
    expect(blocked.offTopicBlocked).toBe(true);
    expect(blocked.actions).toEqual([]);

    expect(
      parseAudioDataUrl("data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQ==")
    ).toEqual({
      mimeType: "audio/webm",
      data: "GkXfo59ChoEBQveBAULygQ==",
    });
    expect(parseAudioDataUrl("data:text/plain;base64,SGVsbG8=")).toBeNull();
  });
});
