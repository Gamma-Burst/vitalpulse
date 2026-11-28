import { describe, expect, it } from "vitest";
import {
  activateFreezeForToday,
  buyStreakFreeze,
  collectDailyActionsFromState,
  createDefaultStreakState,
  reconcileStreakState,
  recordManualStreakCheckIn,
  repairStreakWithDailyChallenge,
  repairStreakWithGems,
  shiftUtcDateKey,
  STREAK_DAILY_GEM_REWARD,
  STREAK_FREEZE_COST_GEMS,
  STREAK_FREEZE_MAX_STOCK,
  STREAK_REPAIR_COST_GEMS,
  type StreakActivityInput,
} from "../src/lib/streak-engine";
import {
  buildFacebookShareUrl,
  buildStreakShareText,
  buildTwitterShareUrl,
  buildWhatsAppShareUrl,
} from "../src/lib/streak-share";
import {
  isValidCommunityMemberId,
  sanitizeCommunityAvatarEmoji,
  sanitizeCommunityDisplayName,
  sanitizeCommunityMotto,
} from "../src/lib/streak-cloud-repo";
import type { MealEntry, WeightEntry } from "../src/types/vitalpulse";

function emptyActivity(): StreakActivityInput {
  return {
    meals: [],
    waters: [],
    steps: [],
    workouts: [],
    weights: [],
    measurements: [],
    fasting: {
      protocolId: "16_8",
      fastHours: 16,
      eatHours: 8,
      activeStartIso: null,
      plannedStartIso: null,
      history: [],
    },
    medications: [],
    challenges: [],
    completedMindsetDates: [],
  };
}

function makeDummyMeal(dateKey: string, id = "m1"): MealEntry {
  return {
    id,
    createdAt: `${dateKey}T12:00:00Z`,
    dateKey,
    mealType: "lunch",
    userNotes: "Salade poulet",
    plateDiameterCm: 26,
    portionEatenPct: 100,
    dishTitle: "Salade poulet",
    summaryFr: "Repas équilibré",
    confidence: 0.9,
    analysisProvider: "ciqual-deterministic",
    caloriesCentral: 500,
    caloriesMin: 450,
    caloriesMax: 550,
    macros: {
      proteinG: 35,
      carbsG: 30,
      fatG: 18,
      fiberG: 6,
      sugarG: 3,
      satFatG: 4,
      sodiumMg: 400,
    },
    micronutrients: {
      ironMg: 2,
      magnesiumMg: 50,
      calciumMg: 80,
      potassiumMg: 400,
      vitCMg: 15,
      vitDUg: 1,
    },
    novaGroup: 1,
    glycemicLoad: 10,
    satietyScore: 80,
    healthScore: 85,
    items: [],
    smartClarifier: {
      oilLevel: "none",
      appliedOilDeltaKcal: 0,
      questionFr: "",
    },
    clinicalSources: [],
    revisions: [],
  };
}

describe("streak-engine", () => {
  const todayKey = "2026-11-28";

  it("ignores initial onboarding weights and requires meaningful water/steps", () => {
    const activity = emptyActivity();
    const initWeight: WeightEntry = {
      id: "w-init",
      dateKey: todayKey,
      timestamp: `${todayKey}T08:00:00Z`,
      weightKg: 80,
      note: "Mesure initiale de départ",
    };
    activity.weights = [initWeight];
    activity.waters = [{ dateKey: todayKey, milliliters: 150 }];
    activity.steps = [{ dateKey: todayKey, steps: 600, source: "manual", updatedAt: "" }];

    const res = collectDailyActionsFromState(activity, todayKey);
    expect(res.activeDateSet.size).toBe(0);
    expect(res.todayActionLabels).toEqual([]);

    // Threshold reached: water >= 250 mL and steps >= 1000
    activity.waters = [{ dateKey: todayKey, milliliters: 250 }];
    activity.steps = [{ dateKey: todayKey, steps: 1000, source: "manual", updatedAt: "" }];
    const res2 = collectDailyActionsFromState(activity, todayKey);
    expect(res2.activeDateSet.has(todayKey)).toBe(true);
    expect(res2.todayActionLabels).toEqual(["Hydratation", "Pas"]);
  });

  it("computes consecutive streaks and awards daily + milestone gems idempotently", () => {
    const activity = emptyActivity();
    for (let i = 0; i < 3; i++) {
      const dk = shiftUtcDateKey(todayKey, -i);
      activity.meals.push(makeDummyMeal(dk, `m-${i}`));
    }

    const initial = createDefaultStreakState({ gems: 100 });
    const first = reconcileStreakState(initial, activity, todayKey);
    expect(first.snapshot.currentStreak).toBe(3);
    expect(first.snapshot.status).toBe("active_today");
    expect(first.snapshot.currentMilestone.labelFr).toBe("Flamme lancée");
    // +15 daily + 50 milestone 3j = +65
    expect(first.nextStreak.gems).toBe(100 + STREAK_DAILY_GEM_REWARD + 50);

    // Second reconciliation is completely idempotent
    const second = reconcileStreakState(first.nextStreak, activity, todayKey);
    expect(second.hasChanges).toBe(false);
    expect(second.nextStreak.gems).toBe(first.nextStreak.gems);
  });

  it("auto-consumes 1 Streak Freeze to save yesterday's streak without resetting", () => {
    const activity = emptyActivity();
    // Active d-3 and d-2, missed yesterday (d-1), nothing yet today
    activity.meals.push(makeDummyMeal(shiftUtcDateKey(todayKey, -3), "m3"));
    activity.meals.push(makeDummyMeal(shiftUtcDateKey(todayKey, -2), "m2"));

    const initial = createDefaultStreakState({ freezeInventory: 1, gems: 150 });
    const res = reconcileStreakState(initial, activity, todayKey);

    expect(res.snapshot.currentStreak).toBe(2);
    expect(res.snapshot.freezeInventory).toBe(0);
    expect(res.snapshot.autoFreezeAppliedYesterday).toBe(shiftUtcDateKey(todayKey, -1));
    expect(res.snapshot.status).toBe("at_risk");
    expect(res.nextStreak.frozenDates).toContain(shiftUtcDateKey(todayKey, -1));
  });

  it("buys freezes up to cap and lets user freeze today preventively", () => {
    const start = createDefaultStreakState({ gems: 400, freezeInventory: 1 });
    const bought = buyStreakFreeze(start);
    expect(bought.ok).toBe(true);
    expect(bought.nextStreak.freezeInventory).toBe(STREAK_FREEZE_MAX_STOCK);
    expect(bought.nextStreak.gems).toBe(400 - STREAK_FREEZE_COST_GEMS);

    const overCap = buyStreakFreeze(bought.nextStreak);
    expect(overCap.ok).toBe(false);

    const frozenToday = activateFreezeForToday(bought.nextStreak, todayKey);
    expect(frozenToday.ok).toBe(true);
    expect(frozenToday.nextStreak.frozenDates).toContain(todayKey);
    expect(frozenToday.nextStreak.freezeInventory).toBe(1);
  });

  it("detects a broken streak after 1 missed day without freeze and supports both repair paths", () => {
    const activity = emptyActivity();
    for (let i = 2; i <= 5; i++) {
      activity.meals.push(makeDummyMeal(shiftUtcDateKey(todayKey, -i), `m-${i}`));
    }
    const zeroFreeze = createDefaultStreakState({ freezeInventory: 0, gems: 260 });
    const broken = reconcileStreakState(zeroFreeze, activity, todayKey);

    expect(broken.snapshot.currentStreak).toBe(0);
    expect(broken.snapshot.status).toBe("broken_repairable");
    expect(broken.snapshot.brokenStreakSnapshot?.previousStreak).toBe(4);
    expect(broken.snapshot.brokenStreakSnapshot?.missedDateKeys).toEqual([
      shiftUtcDateKey(todayKey, -1),
    ]);

    // Path A: Repair with 200 gems
    const paidRepair = repairStreakWithGems(broken.nextStreak);
    expect(paidRepair.ok).toBe(true);
    expect(paidRepair.nextStreak.gems).toBe(260 - STREAK_REPAIR_COST_GEMS);
    const restoredA = reconcileStreakState(paidRepair.nextStreak, activity, todayKey);
    expect(restoredA.snapshot.currentStreak).toBe(5);
    expect(restoredA.snapshot.status).toBe("at_risk");

    // Path B: Repair for free after 2 actions today
    activity.waters.push({ dateKey: todayKey, milliliters: 500 });
    activity.steps.push({ dateKey: todayKey, steps: 2500, source: "manual", updatedAt: "" });
    const withActions = reconcileStreakState(broken.nextStreak, activity, todayKey);
    expect(withActions.snapshot.canFreeRepairToday).toBe(true);

    const freeRepair = repairStreakWithDailyChallenge(
      withActions.nextStreak,
      withActions.snapshot.freeRepairActionsDone
    );
    expect(freeRepair.ok).toBe(true);
    const restoredB = reconcileStreakState(freeRepair.nextStreak, activity, todayKey);
    expect(restoredB.snapshot.currentStreak).toBe(6);
    expect(restoredB.snapshot.status).toBe("active_today");
  });

  it("supports manual check-in for days without meals or sport", () => {
    const start = createDefaultStreakState();
    const checked = recordManualStreakCheckIn(start, todayKey);
    const reconciled = reconcileStreakState(checked, emptyActivity(), todayKey);
    expect(reconciled.snapshot.currentStreak).toBe(1);
    expect(reconciled.snapshot.todayActionLabels).toEqual(["Check-in"]);
  });

  it("builds valid WhatsApp and social sharing URLs and sanitizes community fields", () => {
    const msg = buildStreakShareText({
      displayName: "Christophe",
      currentStreak: 14,
      bestStreak: 21,
      milestoneLabel: "Habitude ancrée",
      motto: "Tous les jours 1 verre d'eau!",
    });
    expect(msg).toContain("14 jours consécutifs");
    expect(msg).toContain("Habitude ancrée");
    expect(msg).toContain("https://followeight.com");

    expect(buildWhatsAppShareUrl(msg)).toContain("https://wa.me/?text=");
    expect(buildTwitterShareUrl(msg)).toContain("https://twitter.com/intent/tweet?text=");
    expect(buildFacebookShareUrl(msg)).toContain("https://www.facebook.com/sharer/sharer.php");

    expect(isValidCommunityMemberId("fw_abc123_test")).toBe(true);
    expect(isValidCommunityMemberId("../bad!")).toBe(false);
    expect(sanitizeCommunityDisplayName("  <script>Chris  \n")).toBe("scriptChris");
    expect(sanitizeCommunityAvatarEmoji("🏆")).toBe("🏆");
    expect(sanitizeCommunityAvatarEmoji("💀")).toBe("🔥");
    expect(sanitizeCommunityMotto("   Bravo   à   tous  ")).toBe("Bravo à tous");
  });
});
