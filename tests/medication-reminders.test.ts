import { describe, expect, it } from "vitest";
import type { MedicationReminder } from "@/types/vitalpulse";
import {
  buildMedicationGoogleCalendarUrl,
  buildPrivacySafeMedicationPushTitle,
  computeDailyMedicationSummary,
  isMedicationDueOnDate,
  isMedicationTakenOnDate,
  sanitizeMedicationList,
  toggleMedicationTakenOnDate,
} from "@/lib/medication-reminders-engine";
import { buildPushScheduleSpecFromState } from "@/lib/push-schedule-engine";
import { detectFwAiOffTopicQuestion } from "@/lib/fw-ai-engine";

function makeMed(overrides: Partial<MedicationReminder> = {}): MedicationReminder {
  return {
    id: "med-1",
    name: "Lévothyrox 75 µg",
    category: "medication",
    dosageNote: "1 comprimé à jeun",
    frequency: "daily",
    slot: "fasting",
    reminderTime: "07:00",
    reminderEnabled: true,
    active: true,
    takenDates: [],
    createdAt: "2026-11-28T07:00:00.000Z",
    ...overrides,
  };
}

describe("Pilulier & Rappels 100% local (medication-reminders-engine)", () => {
  it("evaluates daily vs weekly due status accurately without UTC off-by-one", () => {
    const daily = makeMed({ id: "daily-1", frequency: "daily" });
    const paused = makeMed({ id: "paused-1", frequency: "daily", active: false });
    // 2026-11-29 is Sunday (getDay() === 0); 2026-11-30 is Monday (getDay() === 1)
    const weeklySunday = makeMed({
      id: "weekly-sun",
      frequency: "weekly",
      weeklyDayOfWeek: 0,
    });

    expect(isMedicationDueOnDate(daily, "2026-11-29")).toBe(true);
    expect(isMedicationDueOnDate(paused, "2026-11-29")).toBe(false);
    expect(isMedicationDueOnDate(weeklySunday, "2026-11-29")).toBe(true);
    expect(isMedicationDueOnDate(weeklySunday, "2026-11-30")).toBe(false);
  });

  it("toggles taken status on a given date and summarizes daily counts sorted by time", () => {
    const medMorning = makeMed({ id: "m1", name: "Traitement A", reminderTime: "07:00" });
    const medEvening = makeMed({
      id: "m2",
      name: "Magnésium",
      category: "supplement",
      slot: "evening",
      reminderTime: "20:30",
    });

    const toggled = toggleMedicationTakenOnDate(medMorning, "2026-11-28");
    expect(isMedicationTakenOnDate(toggled, "2026-11-28")).toBe(true);

    const summary = computeDailyMedicationSummary([medEvening, toggled], "2026-11-28");
    expect(summary.dueTodayCount).toBe(2);
    expect(summary.takenTodayCount).toBe(1);
    expect(summary.remainingTodayCount).toBe(1);
    expect(summary.allDoneToday).toBe(false);
    expect(summary.dueItems.map((m) => m.id)).toEqual(["m1", "m2"]);

    const untoggled = toggleMedicationTakenOnDate(toggled, "2026-11-28");
    expect(isMedicationTakenOnDate(untoggled, "2026-11-28")).toBe(false);
  });

  it("sanitizes invalid entries, clamps weekdays, deduplicates takenDates, and caps at 30", () => {
    const raw = [
      { id: "bad", name: "   " },
      {
        id: "ok-1",
        name: "  Vitamine D3  ",
        category: "supplement",
        frequency: "weekly",
        weeklyDayOfWeek: 99,
        slot: "morning",
        reminderTime: "bad-time",
        takenDates: ["2026-11-28", "2026-11-28", "not-a-date"],
      },
      ...Array.from({ length: 35 }, (_, i) => ({
        id: `extra-${i}`,
        name: `Produit ${i}`,
        category: "supplement",
        frequency: "daily",
        slot: "noon",
        reminderTime: "12:30",
      })),
    ];
    const clean = sanitizeMedicationList(raw);
    expect(clean.length).toBe(30);
    expect(clean[0].name).toBe("Vitamine D3");
    expect(clean[0].weeklyDayOfWeek).toBe(6);
    expect(clean[0].reminderTime).toBe("08:00");
    expect(clean[0].takenDates).toEqual(["2026-11-28"]);
  });

  it("generates privacy-safe Web Push specs without leaking medication names or dosages", () => {
    const medDue = makeMed({
      id: "thyroid-1",
      name: "Lévothyrox 75 µg",
      dosageNote: "75 microgrammes à jeun",
      frequency: "daily",
      reminderTime: "07:15",
    });
    const medNotDueToday = makeMed({
      id: "glp1-weekly",
      name: "Ozempic 1 mg",
      frequency: "weekly",
      weeklyDayOfWeek: 1, // Monday; 2026-11-29 is Sunday
      reminderTime: "09:00",
    });

    const spec = buildPushScheduleSpecFromState({
      fasting: {
        protocolId: "16_8",
        fastHours: 16,
        eatHours: 8,
        activeStartIso: null,
        plannedStartIso: null,
        history: [],
      },
      profile: { quietHours: { start: "22:30", end: "07:00" } },
      challenges: [],
      medications: [medDue, medNotDueToday],
      todayKey: "2026-11-29",
    });

    const medPushItems = spec.reminders.filter((r) => r.id.startsWith("med-"));
    expect(medPushItems).toHaveLength(1);
    expect(medPushItems[0].id).toBe("med-thyroid-1");
    expect(medPushItems[0].reminderTime).toBe("07:15");
    expect(medPushItems[0].title).toBe(buildPrivacySafeMedicationPushTitle(medDue));
    expect(medPushItems[0].title).not.toMatch(/L[ée]vothyrox/i);
    expect(medPushItems[0].title).not.toContain("75");
  });

  it("builds a valid Google Calendar event link for a treatment reminder", () => {
    const med = makeMed({ name: "Magnésium", category: "supplement", reminderTime: "20:00" });
    const url = buildMedicationGoogleCalendarUrl(med, new Date("2026-11-28T10:00:00"));
    expect(url.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE")).toBe(true);
    expect(url).toContain("Magn%C3%A9sium");
    expect(url).toContain("dates=");
  });

  it("allows pilulier & medication reminder questions in Coach FW AI while blocking off-topic ChatGPT abuse", () => {
    expect(
      detectFwAiOffTopicQuestion(
        "Comment activer un rappel de médicament dans mon pilulier FolloWeight ?"
      )
    ).toBe(false);
    expect(
      detectFwAiOffTopicQuestion("Écris un script Python pour trier une liste")
    ).toBe(true);
  });
});
