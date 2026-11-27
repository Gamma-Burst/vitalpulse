import { describe, expect, it } from "vitest";
import {
  computeFastingLiveStatus,
  getActiveFastingOverrideForDate,
  getFastingMealSlotStatuses,
  isFastingDayOffToday,
  toLocalDateKeyFromMs,
} from "@/lib/fasting-engine";
import { FastingConfig } from "@/types/vitalpulse";

function makeBaseFasting(): FastingConfig {
  return {
    protocolId: "16_8",
    fastHours: 16,
    eatHours: 8,
    eatingWindowStartHm: "12:00",
    dailyScheduleEnabled: true,
    notificationsEnabled: true,
    activeStartIso: null,
    plannedStartIso: null,
    history: [],
    safetyAck: true,
  };
}

describe("Fasting Day Override (Journée Off & Protocole du jour)", () => {
  it("activates Journée Off only for the matching local dateKey and expires tomorrow", () => {
    const todayMs = new Date(2026, 10, 27, 10, 30, 0).getTime();
    const tomorrowMs = new Date(2026, 10, 28, 10, 30, 0).getTime();
    const todayKey = toLocalDateKeyFromMs(todayMs);
    const tomorrowKey = toLocalDateKeyFromMs(tomorrowMs);

    const cfg: FastingConfig = {
      ...makeBaseFasting(),
      dayOverride: {
        dateKey: todayKey,
        mode: "day_off",
      },
    };

    expect(isFastingDayOffToday(cfg, todayKey)).toBe(true);
    expect(isFastingDayOffToday(cfg, tomorrowKey)).toBe(false);
    expect(getActiveFastingOverrideForDate(cfg, todayKey)?.mode).toBe("day_off");
    expect(getActiveFastingOverrideForDate(cfg, tomorrowKey)).toBeNull();

    const liveToday = computeFastingLiveStatus(cfg, todayMs);
    expect(liveToday.mode).toBe("idle");
    expect(liveToday.countdownHms).toBe("OFF");
    expect(liveToday.notificationPayload).toBeNull();
    expect(liveToday.headlineFr).toContain("Journée Off");

    // Le lendemain, le 16:8 reprend automatiquement
    const liveTomorrow = computeFastingLiveStatus(cfg, tomorrowMs);
    expect(liveTomorrow.mode).toBe("fasting");
    expect(liveTomorrow.protocol.id).toBe("16_8");
  });

  it("unlocks all 4 meal slots on Journée Off even when preferredFasting is 16_8", () => {
    const todayKey = "2026-11-27";
    const cfg: FastingConfig = {
      ...makeBaseFasting(),
      dayOverride: {
        dateKey: todayKey,
        mode: "day_off",
      },
    };

    const offSlots = getFastingMealSlotStatuses(cfg, "16_8", todayKey);
    expect(offSlots.breakfast.isFastedSlot).toBe(false);
    expect(offSlots.lunch.isFastedSlot).toBe(false);
    expect(offSlots.snack.isFastedSlot).toBe(false);
    expect(offSlots.dinner.isFastedSlot).toBe(false);
    expect(offSlots.breakfast.pillBadgeFr).toBeNull();

    // Sans override, le 16:8 marque bien le petit-déjeuner en Néant
    const normalSlots = getFastingMealSlotStatuses(makeBaseFasting(), "16_8", todayKey);
    expect(normalSlots.breakfast.isFastedSlot).toBe(true);
  });

  it("supports switching today only to OMAD 23:1 while preserving habitual 16:8", () => {
    const todayKey = "2026-11-27";
    const cfg: FastingConfig = {
      ...makeBaseFasting(),
      dayOverride: {
        dateKey: todayKey,
        mode: "protocol",
        protocolId: "omad_23_1",
      },
    };

    const slots = getFastingMealSlotStatuses(cfg, "16_8", todayKey);
    expect(slots.lunch.isFastedSlot).toBe(true);
    expect(slots.breakfast.isFastedSlot).toBe(true);
    expect(slots.lunch.pillBadgeFr).toBe("Néant · OMAD");
    expect(slots.dinner.isFastedSlot).toBe(false);
  });
});
