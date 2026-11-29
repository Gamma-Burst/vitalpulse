import { createECDH, randomBytes } from "crypto";
import { describe, expect, it } from "vitest";
import {
  computeDeviceId,
  decryptPushSubscription,
  deriveDeterministicVapidKeys,
  encryptPushSubscription,
  webpush,
} from "@/lib/push-store";
import {
  buildPushScheduleSpecFromState,
  buildSmartCoachPushReminders,
  evaluateDueScheduledNotifications,
  pickLiveCoachPreviewTip,
  PushScheduleSpec,
  sanitizePushScheduleSpec,
} from "@/lib/push-schedule-engine";
import type {
  AnthropometricReport,
  DailyEnergyBalance,
  FastingConfig,
  UserProfile,
} from "@/types/vitalpulse";
import type { PushSubscription } from "web-push";

function createSampleSubscription(): PushSubscription {
  const clientEcdh = createECDH("prime256v1");
  clientEcdh.generateKeys();
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/sample-device-token-12345",
    expirationTime: null,
    keys: {
      p256dh: clientEcdh.getPublicKey(undefined, "uncompressed").toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    },
  };
}

function makeSampleSchedule(overrides?: Partial<PushScheduleSpec>): PushScheduleSpec {
  return {
    fasting: {
      enabled: true,
      protocolId: "16_8",
      protocolBadge: "16:8",
      dailyScheduleEnabled: true,
      eatingWindowStartHm: "12:00",
      eatHours: 8,
      fastHours: 16,
      activeEndIso: null,
      plannedStartIso: null,
    },
    quietHours: {
      start: "22:30",
      end: "07:30",
    },
    reminders: [
      {
        id: "chal-steps-8000",
        title: "Cap des 8000 pas",
        targetValue: 8000,
        unit: "pas",
        reminderTime: "18:30",
        completedToday: false,
      },
      {
        id: "chal-night-ignored",
        title: "Rappel nocturne",
        targetValue: 1,
        unit: "session",
        reminderTime: "23:15",
        completedToday: false,
      },
    ],
    ...overrides,
  };
}

describe("Cloud scheduled Web Push crypto & schedule evaluator", () => {
  it("derives deterministic valid P-256 VAPID keys accepted by web-push", () => {
    const a1 = deriveDeterministicVapidKeys("test-secret-alpha-2026");
    const a2 = deriveDeterministicVapidKeys("test-secret-alpha-2026");
    const b1 = deriveDeterministicVapidKeys("test-secret-beta-2026");

    expect(a1).toEqual(a2);
    expect(a1.publicKey).not.toBe(b1.publicKey);
    expect(a1.privateKey).not.toBe(b1.privateKey);

    const pubBytes = Buffer.from(a1.publicKey, "base64url");
    const privBytes = Buffer.from(a1.privateKey, "base64url");
    expect(pubBytes.length).toBe(65);
    expect(pubBytes[0]).toBe(0x04);
    expect(privBytes.length).toBe(32);

    const sub = createSampleSubscription();
    const reqDetails = webpush.generateRequestDetails(
      sub,
      JSON.stringify({ title: "Test FolloWeight", body: "Ping" }),
      {
        vapidDetails: {
          subject: "mailto:contact@followeight.com",
          publicKey: a1.publicKey,
          privateKey: a1.privateKey,
        },
      }
    );

    expect(reqDetails.endpoint).toBe(sub.endpoint);
    expect(reqDetails.headers.Authorization).toMatch(/^vapid /i);
  });

  it("encrypts/decrypts PushSubscription with AES-256-GCM and rejects tampering", () => {
    const secret = "unit-test-hmac-secret-for-gcm";
    const sub = createSampleSubscription();

    const id1 = computeDeviceId(sub.endpoint);
    const id2 = computeDeviceId(`  ${sub.endpoint}  `);
    expect(id1).toBe(id2);
    expect(id1).toMatch(/^[0-9a-f]{64}$/);

    const encrypted = encryptPushSubscription(sub, secret);
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(decryptPushSubscription(encrypted, secret)).toEqual(sub);

    const parts = encrypted.split(".");
    const badTagChar = parts[2][0] === "A" ? "B" : "A";
    const tampered = [parts[0], parts[1], badTagChar + parts[2].slice(1), parts[3]].join(".");
    expect(() => decryptPushSubscription(tampered, secret)).toThrow();
  });

  it("triggers daily 16:8 eating open (12:00) and fast resume (20:00) in Europe/Brussels with idempotency", () => {
    const spec = makeSampleSchedule({ reminders: [] });

    // 11:59 CET -> must never fire early
    const early = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T10:59:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    expect(early).toEqual([]);

    // 12:00:10 CET -> eating window opens
    const atOpen = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T11:00:10Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    expect(atOpen).toHaveLength(1);
    expect(atOpen[0].key).toBe("fast-eat-open:2026-11-15:12:00");
    expect(atOpen[0].tag).toBe("fw-fast-open-2026-11-15");

    // 12:05 CET -> still matches forward tolerance if missed earlier, suppressed once recorded
    const retryOpen = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T11:05:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    expect(retryOpen).toHaveLength(1);
    expect(retryOpen[0].key).toBe("fast-eat-open:2026-11-15:12:00");

    const alreadyFiredOpen = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T11:05:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: ["fast-eat-open:2026-11-15:12:00"],
    });
    expect(alreadyFiredOpen).toEqual([]);

    // 20:00:05 CET -> fasting resume notification
    const atClose = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T19:00:05Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: ["fast-eat-open:2026-11-15:12:00"],
    });
    expect(atClose).toHaveLength(1);
    expect(atClose[0].key).toBe("fast-close:2026-11-15:20:00");
    expect(atClose[0].tag).toBe("fw-fast-close-2026-11-15");
  });

  it("fires daytime goal reminders when incomplete, skips completedToday and suppresses overnight quietHours", () => {
    const spec = makeSampleSchedule();

    // 18:31 CET -> daytime reminder fires when completedToday is false
    const dueGoal = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T17:31:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    expect(dueGoal).toHaveLength(1);
    expect(dueGoal[0].key).toBe("rem:chal-steps-8000:2026-11-15:18:30");

    // Completed today -> suppressed even at exact scheduled minute
    const completedSpec = makeSampleSchedule({
      reminders: [
        {
          ...spec.reminders[0],
          completedToday: true,
        },
        spec.reminders[1],
      ],
    });
    const skippedCompleted = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T17:31:00Z"),
      timezone: "Europe/Brussels",
      spec: completedSpec,
      firedKeys: [],
    });
    expect(skippedCompleted).toEqual([]);

    // 23:15 CET inside 22:30 -> 07:30 quietHours -> goal reminder suppressed
    const suppressedQuiet = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-15T22:15:30Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    expect(suppressedQuiet).toEqual([]);
  });

  it("generates real-figure Coach Push reminders for hydration, steps, meals and skips quotas already met", () => {
    const profile: UserProfile = {
      name: "Chris",
      age: 35,
      sex: "male",
      heightCm: 180,
      weightKg: 85,
      targetWeightKg: 78,
      activityProfile: "active",
      primaryGoal: "fat_loss",
      weeklyPaceKg: -0.5,
      dailyStepGoal: 8000,
      dailyWaterGoalMl: 2500,
      specialMode: "standard",
      quietHours: { start: "22:30", end: "07:30" },
    };
    const anthro = {
      targets: { proteinG: 140, waterMl: 2500 },
    } as unknown as AnthropometricReport;
    const balance = {
      dateKey: "2026-11-29",
      waterMl: 500,
      rawSteps: 3200,
      mealsCount: 0,
      macros: { proteinG: 45, carbsG: 0, fatG: 0, fiberG: 0 },
    } as unknown as DailyEnergyBalance;
    const fasting: FastingConfig = {
      protocolId: "16_8",
      fastHours: 16,
      eatHours: 8,
      eatingWindowStartHm: "12:00",
      dailyScheduleEnabled: true,
      notificationsEnabled: true,
      activeStartIso: null,
      plannedStartIso: null,
      history: [],
    };

    const coachReminders = buildSmartCoachPushReminders({
      todayBalance: balance,
      anthro,
      profile,
      fasting,
      streak: { currentStreak: 4, completedToday: false },
      todayKey: "2026-11-29",
    });

    const water11 = coachReminders.find((r) => r.id === "coach-water-1100");
    expect(water11).toBeDefined();
    expect(water11?.completedToday).toBe(false);
    expect(water11?.customBody).toContain("500 / 2500 mL");
    expect(water11?.customBody).toContain("20 %");
    expect(water11?.customBody).toContain("2000 mL");

    const steps1730 = coachReminders.find((r) => r.id === "coach-steps-1730");
    expect(steps1730?.completedToday).toBe(false);
    expect(steps1730?.customBody).toContain("3200 / 8000 pas");
    expect(steps1730?.customBody).toContain("4800 pas");
    expect(steps1730?.customBody).toContain("44 min");

    // Once hydration reaches >= 40% (1100 mL) and steps reach 8000, morning water & steps become completedToday=true
    const metReminders = buildSmartCoachPushReminders({
      todayBalance: {
        ...balance,
        waterMl: 1100,
        rawSteps: 8200,
      },
      anthro,
      profile,
      fasting,
      streak: { currentStreak: 4, completedToday: true },
      todayKey: "2026-11-29",
    });
    expect(metReminders.find((r) => r.id === "coach-water-1100")?.completedToday).toBe(true);
    expect(metReminders.find((r) => r.id === "coach-steps-1730")?.completedToday).toBe(true);
    expect(metReminders.find((r) => r.id === "streak-daily-guard")?.completedToday).toBe(true);
  });

  it("respects OMAD fasting window (skips 13:30 lunch tip, shifts protein reminder to 19:45) and category toggles", () => {
    const profile: UserProfile = {
      name: "Chris",
      age: 35,
      sex: "male",
      heightCm: 180,
      weightKg: 85,
      targetWeightKg: 78,
      activityProfile: "active",
      primaryGoal: "fat_loss",
      weeklyPaceKg: -0.5,
      dailyStepGoal: 5000,
      dailyWaterGoalMl: 2400,
      specialMode: "standard",
      quietHours: { start: "22:30", end: "07:30" },
      coachPushPrefs: {
        enabled: true,
        hydration: false,
        steps: true,
        mealsProtein: true,
        streak: false,
      },
    };
    const omadFasting: FastingConfig = {
      protocolId: "omad_23_1",
      fastHours: 23,
      eatHours: 1,
      eatingWindowStartHm: "19:00",
      dailyScheduleEnabled: true,
      notificationsEnabled: true,
      activeStartIso: null,
      plannedStartIso: null,
      history: [],
    };
    const balance = {
      dateKey: "2026-11-29",
      waterMl: 0,
      rawSteps: 0,
      mealsCount: 0,
      macros: { proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
    } as unknown as DailyEnergyBalance;

    const list = buildSmartCoachPushReminders({
      todayBalance: balance,
      anthro: { targets: { proteinG: 130, waterMl: 2400 } } as unknown as AnthropometricReport,
      profile,
      fasting: omadFasting,
      streak: { currentStreak: 5, completedToday: false },
      todayKey: "2026-11-29",
    });

    expect(list.some((r) => r.category === "coach_hydration")).toBe(false);
    expect(list.some((r) => r.id === "streak-daily-guard")).toBe(false);
    expect(list.some((r) => r.id === "coach-meal-1330")).toBe(false);
    expect(list.find((r) => r.id === "coach-protein-evening")?.reminderTime).toBe("19:45");

    // Master switch OFF -> zero coach reminders
    const paused = buildSmartCoachPushReminders({
      todayBalance: balance,
      anthro: { targets: { proteinG: 130, waterMl: 2400 } } as unknown as AnthropometricReport,
      profile: {
        ...profile,
        coachPushPrefs: { ...profile.coachPushPrefs!, enabled: false },
      },
      fasting: omadFasting,
      todayKey: "2026-11-29",
    });
    expect(paused).toEqual([]);
  });

  it("prevents stale yesterday numbers on Day 2 via fallbackBody and fires within 15-min Cron window", () => {
    const profile: UserProfile = {
      name: "Chris",
      age: 35,
      sex: "male",
      heightCm: 180,
      weightKg: 85,
      targetWeightKg: 78,
      activityProfile: "active",
      primaryGoal: "fat_loss",
      weeklyPaceKg: -0.5,
      dailyStepGoal: 8000,
      dailyWaterGoalMl: 2500,
      specialMode: "standard",
      quietHours: { start: "22:30", end: "07:30" },
    };
    const balance = {
      dateKey: "2026-11-29",
      waterMl: 2500,
      rawSteps: 3000,
      mealsCount: 1,
      macros: { proteinG: 80, carbsG: 0, fatG: 0, fiberG: 0 },
    } as unknown as DailyEnergyBalance;
    const rawSpec = buildPushScheduleSpecFromState({
      fasting: {
        protocolId: "none",
        fastHours: 0,
        eatHours: 24,
        activeStartIso: null,
        plannedStartIso: null,
        history: [],
      },
      profile,
      challenges: [],
      todayBalance: balance,
      anthro: { targets: { proteinG: 120, waterMl: 2500 } } as unknown as AnthropometricReport,
      todayKey: "2026-11-29",
    });

    // Verify sanitizePushScheduleSpec preserves customBody, fallbackBody, dateKey, category
    const spec = sanitizePushScheduleSpec(rawSpec);

    // Same day (2026-11-29 17:44 CET = 16:44Z -> within 18 min of 17:30): sends exact real-figure customBody
    const sameDayDue = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-29T16:44:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    const stepNotif = sameDayDue.find((n) => n.key.startsWith("rem:coach-steps-1730:"));
    expect(stepNotif).toBeDefined();
    expect(stepNotif?.body).toContain("3000 / 8000 pas");

    // Next day (2026-11-30 11:05 CET = 10:05Z) BEFORE user re-opened app:
    // coach-water-1100 was completedToday=true yesterday, MUST still fire with timeless fallbackBody
    const nextDayDue = evaluateDueScheduledNotifications({
      nowMs: Date.parse("2026-11-30T10:05:00Z"),
      timezone: "Europe/Brussels",
      spec,
      firedKeys: [],
    });
    const nextDayWater = nextDayDue.find((n) => n.key.startsWith("rem:coach-water-1100:"));
    expect(nextDayWater).toBeDefined();
    expect(nextDayWater?.body).not.toContain("2500 / 2500 mL");
    expect(nextDayWater?.body).toContain("matin");
  });

  it("pickLiveCoachPreviewTip highlights the next unmet quota or celebrates when all quotas are met", () => {
    const profile: UserProfile = {
      name: "Chris",
      age: 35,
      sex: "male",
      heightCm: 180,
      weightKg: 85,
      targetWeightKg: 78,
      activityProfile: "active",
      primaryGoal: "fat_loss",
      weeklyPaceKg: -0.5,
      dailyStepGoal: 6000,
      dailyWaterGoalMl: 2000,
      specialMode: "standard",
      quietHours: { start: "22:30", end: "07:30" },
    };
    const fasting: FastingConfig = {
      protocolId: "none",
      fastHours: 0,
      eatHours: 24,
      activeStartIso: null,
      plannedStartIso: null,
      history: [],
    };
    const anthro = { targets: { proteinG: 100, waterMl: 2000 } } as unknown as AnthropometricReport;

    const deficitTip = pickLiveCoachPreviewTip({
      todayBalance: {
        dateKey: "2026-11-29",
        waterMl: 250,
        rawSteps: 1000,
        mealsCount: 1,
        macros: { proteinG: 40, carbsG: 0, fatG: 0, fiberG: 0 },
      } as unknown as DailyEnergyBalance,
      anthro,
      profile,
      fasting,
      todayKey: "2026-11-29",
    });
    expect(deficitTip.allMet).toBe(false);
    expect(deficitTip.body).toContain("250 / 2000 mL");

    const allDoneTip = pickLiveCoachPreviewTip({
      todayBalance: {
        dateKey: "2026-11-29",
        waterMl: 2100,
        rawSteps: 6500,
        mealsCount: 2,
        macros: { proteinG: 110, carbsG: 0, fatG: 0, fiberG: 0 },
      } as unknown as DailyEnergyBalance,
      anthro,
      profile,
      fasting,
      streak: { currentStreak: 3, completedToday: true },
      todayKey: "2026-11-29",
    });
    expect(allDoneTip.allMet).toBe(true);
    expect(allDoneTip.title).toContain("atteints");
  });
});
