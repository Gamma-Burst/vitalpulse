import type {
  AnthropometricReport,
  CoachPushPreferences,
  CustomChallenge,
  DailyEnergyBalance,
  FastingConfig,
  MedicationReminder,
  UserProfile,
} from "@/types/vitalpulse";
import {
  computeFastingLiveStatus,
  formatAllowedDurationFr,
  getDefaultEatingStartHm,
  getProtocolSpec,
} from "@/lib/fasting-engine";
import {
  buildPrivacySafeMedicationPushTitle,
  isMedicationDueOnDate,
  isMedicationTakenOnDate,
} from "@/lib/medication-reminders-engine";

export type PushReminderCategory =
  | "challenge"
  | "medication"
  | "streak"
  | "coach_hydration"
  | "coach_steps"
  | "coach_meals";

export interface PushScheduledReminderSpec {
  id: string;
  title: string;
  targetValue: number;
  unit: string;
  reminderTime: string; // HH:mm
  completedToday: boolean;
  customTitle?: string;
  customBody?: string;
  fallbackBody?: string;
  dateKey?: string; // YYYY-MM-DD (anti-stale protection)
  category?: PushReminderCategory;
}

export const DEFAULT_COACH_PUSH_PREFS: CoachPushPreferences = {
  enabled: true,
  hydration: true,
  steps: true,
  mealsProtein: true,
  streak: true,
};

export function resolveCoachPushPreferences(
  prefs?: Partial<CoachPushPreferences> | null
): CoachPushPreferences {
  if (!prefs || typeof prefs !== "object") {
    return { ...DEFAULT_COACH_PUSH_PREFS };
  }
  return {
    enabled: prefs.enabled !== false,
    hydration: prefs.hydration !== false,
    steps: prefs.steps !== false,
    mealsProtein: prefs.mealsProtein !== false,
    streak: prefs.streak !== false,
  };
}

export interface PushScheduleSpec {
  fasting: {
    enabled: boolean;
    protocolId: string;
    protocolBadge: string;
    dailyScheduleEnabled: boolean;
    eatingWindowStartHm: string;
    eatHours: number;
    fastHours: number;
    activeEndIso: string | null;
    plannedStartIso: string | null;
  };
  quietHours: {
    start: string;
    end: string;
  };
  reminders: PushScheduledReminderSpec[];
}

export interface DuePushNotification {
  key: string;
  title: string;
  body: string;
  tag: string;
  url: string;
}

export function parseHmToMinutes(hm?: string | null): number | null {
  if (!hm || typeof hm !== "string") return null;
  const match = hm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export function formatMinutesAsHm(totalMinutes: number): string {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function isMinuteInQuietHours(
  minuteOfDay: number,
  quietStartHm?: string | null,
  quietEndHm?: string | null
): boolean {
  const startMin = parseHmToMinutes(quietStartHm);
  const endMin = parseHmToMinutes(quietEndHm);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }
  if (startMin < endMin) {
    return minuteOfDay >= startMin && minuteOfDay < endMin;
  }
  // Plage nocturne traversant minuit (ex: 22:30 -> 07:30)
  return minuteOfDay >= startMin || minuteOfDay < endMin;
}

export function resolveLocalClockInTimezone(
  nowMs: number,
  timezone: string
): {
  dateKey: string;
  hour: number;
  minute: number;
  minuteOfDay: number;
} {
  const safeTz = (() => {
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(nowMs);
      return timezone;
    } catch {
      return "Europe/Brussels";
    }
  })();

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(nowMs);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const year = lookup("year");
  const month = lookup("month");
  const day = lookup("day");
  const rawHour = Number(lookup("hour")) % 24;
  const minute = Number(lookup("minute")) % 60;

  return {
    dateKey: `${year}-${month}-${day}`,
    hour: rawHour,
    minute,
    minuteOfDay: rawHour * 60 + minute,
  };
}

function shiftDateKeyMinusOneDay(dateKey: string): string {
  const parsed = Date.parse(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return dateKey;
  return new Date(parsed - 86_400_000).toISOString().slice(0, 10);
}

function checkForwardWindow(
  currentDateKey: string,
  currentMin: number,
  targetMin: number,
  toleranceMinutes = 12
): { matched: boolean; eventDateKey: string } {
  const diff = (currentMin - targetMin + 1440) % 1440;
  if (diff > toleranceMinutes) {
    return { matched: false, eventDateKey: currentDateKey };
  }
  // Si la cible était juste avant minuit (ex: 23:55) et qu'il est 00:02, la date de l'événement est la veille.
  const eventDateKey =
    currentMin < targetMin ? shiftDateKeyMinusOneDay(currentDateKey) : currentDateKey;
  return { matched: true, eventDateKey };
}

const ALLOWED_REMINDER_CATEGORIES = new Set<PushReminderCategory>([
  "challenge",
  "medication",
  "streak",
  "coach_hydration",
  "coach_steps",
  "coach_meals",
]);

export function sanitizePushScheduleSpec(raw: unknown): PushScheduleSpec {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<PushScheduleSpec>;
  const rawFast = (obj.fasting && typeof obj.fasting === "object"
    ? obj.fasting
    : {}) as Partial<PushScheduleSpec["fasting"]>;
  const rawQuiet = (obj.quietHours && typeof obj.quietHours === "object"
    ? obj.quietHours
    : {}) as Partial<PushScheduleSpec["quietHours"]>;
  const rawReminders = Array.isArray(obj.reminders) ? obj.reminders : [];

  const reminders: PushScheduledReminderSpec[] = rawReminders
    .slice(0, 40)
    .map((r) => {
      const cat =
        typeof r?.category === "string" &&
        ALLOWED_REMINDER_CATEGORIES.has(r.category as PushReminderCategory)
          ? (r.category as PushReminderCategory)
          : undefined;
      const customTitle =
        typeof r?.customTitle === "string" && r.customTitle.trim()
          ? r.customTitle.trim().slice(0, 120)
          : undefined;
      const customBody =
        typeof r?.customBody === "string" && r.customBody.trim()
          ? r.customBody.trim().slice(0, 260)
          : undefined;
      const fallbackBody =
        typeof r?.fallbackBody === "string" && r.fallbackBody.trim()
          ? r.fallbackBody.trim().slice(0, 260)
          : undefined;
      const dateKey =
        typeof r?.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey.trim())
          ? r.dateKey.trim()
          : undefined;
      return {
        id: String(r?.id || "").slice(0, 80),
        title: String(r?.title || "Objectif du jour").slice(0, 100),
        targetValue: Number.isFinite(Number(r?.targetValue)) ? Number(r.targetValue) : 0,
        unit: String(r?.unit || "").slice(0, 24),
        reminderTime:
          parseHmToMinutes(r?.reminderTime) !== null ? String(r.reminderTime).trim() : "",
        completedToday: Boolean(r?.completedToday),
        ...(customTitle ? { customTitle } : {}),
        ...(customBody ? { customBody } : {}),
        ...(fallbackBody ? { fallbackBody } : {}),
        ...(dateKey ? { dateKey } : {}),
        ...(cat ? { category: cat } : {}),
      };
    })
    .filter((r) => Boolean(r.id) && Boolean(r.reminderTime));

  return {
    fasting: {
      enabled: Boolean(rawFast.enabled),
      protocolId: String(rawFast.protocolId || "none").slice(0, 24),
      protocolBadge: String(rawFast.protocolBadge || "16:8").slice(0, 24),
      dailyScheduleEnabled: Boolean(rawFast.dailyScheduleEnabled),
      eatingWindowStartHm:
        parseHmToMinutes(rawFast.eatingWindowStartHm) !== null
          ? String(rawFast.eatingWindowStartHm).trim()
          : "12:00",
      eatHours: Number.isFinite(Number(rawFast.eatHours))
        ? Math.max(0, Math.min(24, Number(rawFast.eatHours)))
        : 8,
      fastHours: Number.isFinite(Number(rawFast.fastHours))
        ? Math.max(0, Math.min(48, Number(rawFast.fastHours)))
        : 16,
      activeEndIso:
        typeof rawFast.activeEndIso === "string" && Number.isFinite(Date.parse(rawFast.activeEndIso))
          ? rawFast.activeEndIso
          : null,
      plannedStartIso:
        typeof rawFast.plannedStartIso === "string" &&
        Number.isFinite(Date.parse(rawFast.plannedStartIso))
          ? rawFast.plannedStartIso
          : null,
    },
    quietHours: {
      start: parseHmToMinutes(rawQuiet.start) !== null ? String(rawQuiet.start).trim() : "22:30",
      end: parseHmToMinutes(rawQuiet.end) !== null ? String(rawQuiet.end).trim() : "07:30",
    },
    reminders,
  };
}

export interface SmartCoachPushInput {
  todayBalance?: DailyEnergyBalance | null;
  anthro?: AnthropometricReport | null;
  profile: Pick<UserProfile, "quietHours"> &
    Partial<Pick<UserProfile, "dailyWaterGoalMl" | "dailyStepGoal" | "coachPushPrefs">>;
  fasting: Pick<FastingConfig, "protocolId" | "eatingWindowStartHm">;
  streak?: { currentStreak: number; completedToday: boolean } | null;
  todayKey: string;
}

export function buildSmartCoachPushReminders(
  input: SmartCoachPushInput
): PushScheduledReminderSpec[] {
  const { todayBalance, anthro, profile, fasting, streak, todayKey } = input;
  const prefs = resolveCoachPushPreferences(profile.coachPushPrefs);
  if (!prefs.enabled) return [];

  const reminders: PushScheduledReminderSpec[] = [];

  const waterTargetMl = Math.max(
    1200,
    Math.round(profile.dailyWaterGoalMl ?? anthro?.targets?.waterMl ?? 2200)
  );
  const waterMl = Math.max(0, Math.round(todayBalance?.waterMl ?? 0));
  const waterPct = Math.min(999, Math.round((waterMl / waterTargetMl) * 100));
  const waterRemaining = Math.max(0, waterTargetMl - waterMl);

  const stepGoal = Math.max(1500, Math.round(profile.dailyStepGoal || 8000));
  const rawSteps = Math.max(0, Math.round(todayBalance?.rawSteps ?? 0));
  const stepsRemaining = Math.max(0, stepGoal - rawSteps);
  const walkMins = Math.max(5, Math.round(stepsRemaining / 110));

  const proteinTargetG = Math.max(50, Math.round(anthro?.targets?.proteinG ?? 100));
  const proteinG = Math.max(0, Math.round(todayBalance?.macros?.proteinG ?? 0));
  const proteinRemaining = Math.max(0, proteinTargetG - proteinG);
  const mealsCount = Math.max(0, Math.round(todayBalance?.mealsCount ?? 0));

  // 1) Coach Hydratation (11:00, 15:30, 18:30)
  if (prefs.hydration) {
    reminders.push(
      {
        id: "coach-water-1100",
        title: "Hydratation matin",
        targetValue: waterTargetMl,
        unit: "mL",
        reminderTime: "11:00",
        completedToday: waterMl >= waterTargetMl * 0.4,
        customTitle: "💧 Coach Eau · Coup de boost matin",
        customBody: `Tu es à ${waterMl} / ${waterTargetMl} mL (${waterPct} %). Il te reste ${waterRemaining} mL — bois un grand verre de 250 mL maintenant !`,
        fallbackBody: `Pense à lancer ton hydratation du matin (objectif ${waterTargetMl} mL) : un grand verre d'eau de 250 mL relance énergie et satiété.`,
        dateKey: todayKey,
        category: "coach_hydration",
      },
      {
        id: "coach-water-1530",
        title: "Hydratation après-midi",
        targetValue: waterTargetMl,
        unit: "mL",
        reminderTime: "15:30",
        completedToday: waterMl >= waterTargetMl * 0.7,
        customTitle: "💧 Coach Eau · Point d'après-midi",
        customBody: `Tu n'as pas encore atteint ton quota d'eau : ${waterMl} / ${waterTargetMl} mL (${waterPct} %). Il te reste ${waterRemaining} mL — bois un verre de 250 mL !`,
        fallbackBody: `Pause hydratation : vérifie ton niveau d'eau pour rester sur ton cap de ${waterTargetMl} mL et éviter les coups de fatigue.`,
        dateKey: todayKey,
        category: "coach_hydration",
      },
      {
        id: "coach-water-1830",
        title: "Hydratation soirée",
        targetValue: waterTargetMl,
        unit: "mL",
        reminderTime: "18:30",
        completedToday: waterMl >= waterTargetMl * 0.95,
        customTitle: "💧 Coach Eau · Dernière ligne droite",
        customBody: `Dernière ligne droite hydratation : ${waterMl} / ${waterTargetMl} mL (${waterPct} %). Plus que ${waterRemaining} mL avant ce soir !`,
        fallbackBody: `Dernière ligne droite avant ce soir : complète ton quota d'eau (${waterTargetMl} mL) avec un verre ou une tisane.`,
        dateKey: todayKey,
        category: "coach_hydration",
      }
    );
  }

  // 2) Coach Repas & Protéines (respectueux du jeûne OMAD / fenêtre alimentaire)
  if (prefs.mealsProtein) {
    const eatStartMin =
      fasting.protocolId !== "none" && fasting.eatingWindowStartHm
        ? parseHmToMinutes(fasting.eatingWindowStartHm)
        : null;
    const isFastingPastLunch = eatStartMin !== null && eatStartMin > 13 * 60 + 30;

    if (!isFastingPastLunch) {
      reminders.push({
        id: "coach-meal-1330",
        title: "Suivi repas du midi",
        targetValue: 1,
        unit: "repas",
        reminderTime: "13:30",
        completedToday: mealsCount >= 1,
        customTitle: "🍽️ Coach Repas · Photo ou saisie 5 sec",
        customBody:
          "Aucun repas enregistré aujourd'hui : prends une photo ou scanne ton déjeuner pour suivre tes calories et protéines !",
        fallbackBody:
          "Pense à noter ou photographier ton repas du jour dans FolloWeight pour garder un bilan précis.",
        dateKey: todayKey,
        category: "coach_meals",
      });
    }

    const eveningProteinHm =
      eatStartMin !== null && eatStartMin >= 19 * 60
        ? formatMinutesAsHm(Math.min(21 * 60, eatStartMin + 45))
        : "19:00";

    reminders.push({
      id: "coach-protein-evening",
      title: "Quota protéines du soir",
      targetValue: proteinTargetG,
      unit: "g",
      reminderTime: eveningProteinHm,
      completedToday: proteinG >= proteinTargetG * 0.85,
      customTitle: "🥩 Coach Protéines · Quota du soir",
      customBody: `Protéines du jour : ${proteinG} / ${proteinTargetG} g. Il te reste ${proteinRemaining} g pour protéger ta masse musculaire et la satiété.`,
      fallbackBody: `Point protéines du soir : vise ${proteinTargetG} g sur la journée (œufs, poisson, yaourt grec ou tofu) pour préserver ta masse maigre.`,
      dateKey: todayKey,
      category: "coach_meals",
    });
  }

  // 3) Coach Pas (17:30)
  if (prefs.steps) {
    reminders.push({
      id: "coach-steps-1730",
      title: "Quota de pas quotidien",
      targetValue: stepGoal,
      unit: "pas",
      reminderTime: "17:30",
      completedToday: rawSteps >= stepGoal,
      customTitle: "👟 Coach Pas · Fin d'après-midi",
      customBody: `Tu es à ${rawSteps} / ${stepGoal} pas aujourd'hui. Il te reste ${stepsRemaining} pas (~${walkMins} min de marche) pour valider ton quota !`,
      fallbackBody: `Cap sur tes ${stepGoal} pas du jour : une courte marche de 15 à 20 min fait toute la différence sur ta dépense active.`,
      dateKey: todayKey,
      category: "coach_steps",
    });
  }

  // 4) Garde-fou Flamme quotidienne (20:30)
  if (prefs.streak && streak && streak.currentStreak >= 1) {
    reminders.push({
      id: "streak-daily-guard",
      title: `Flamme quotidienne (${streak.currentStreak} j) — 1 action avant minuit`,
      targetValue: 1,
      unit: "action",
      reminderTime: "20:30",
      completedToday: Boolean(streak.completedToday),
      customTitle: `🔥 Sauve ta série de ${streak.currentStreak} jour${
        streak.currentStreak > 1 ? "s" : ""
      } !`,
      customBody:
        "Ta flamme s'éteint à minuit : 1 verre d'eau (+250 mL) ou 1 check-in suffit pour la garder allumée !",
      fallbackBody:
        "Ta série compte sur toi : ouvre FolloWeight pour enregistrer 1 action (eau, repas, pas ou pesée) avant minuit !",
      dateKey: todayKey,
      category: "streak",
    });
  }

  return reminders;
}

export interface LiveCoachPreviewTip {
  title: string;
  body: string;
  reminderTime: string;
  category: PushReminderCategory | "coach_pause";
  allMet: boolean;
}

export function pickLiveCoachPreviewTip(
  input: SmartCoachPushInput
): LiveCoachPreviewTip {
  const prefs = resolveCoachPushPreferences(input.profile.coachPushPrefs);
  if (!prefs.enabled) {
    return {
      title: "🔕 Coach Push en pause",
      body: "Active le Coach Push ci-dessus pour recevoir des rappels chiffrés dès qu'un quota (eau, pas, protéines, flamme) est en retard.",
      reminderTime: "--:--",
      category: "coach_pause",
      allMet: false,
    };
  }

  const coachReminders = buildSmartCoachPushReminders(input);
  const pending = coachReminders.filter((r) => !r.completedToday);

  if (pending.length === 0) {
    return {
      title: "🏆 Tous tes quotas Coach du jour sont atteints !",
      body: "Eau, pas, protéines et habitudes quotidiennes sont validés pour aujourd'hui. Continue sur cette belle lancée !",
      reminderTime: "OK",
      category: "coach_hydration",
      allMet: true,
    };
  }

  // Priorité : Eau la plus urgente -> Pas -> Repas/Protéines -> Flamme
  const priorityOrder: PushReminderCategory[] = [
    "coach_hydration",
    "coach_steps",
    "coach_meals",
    "streak",
  ];
  let chosen = pending[0];
  for (const cat of priorityOrder) {
    const found = pending.find((r) => r.category === cat);
    if (found) {
      chosen = found;
      break;
    }
  }

  return {
    title: chosen.customTitle || chosen.title,
    body: chosen.customBody || chosen.fallbackBody || "",
    reminderTime: chosen.reminderTime,
    category: chosen.category || "coach_hydration",
    allMet: false,
  };
}

export function buildPushScheduleSpecFromState(input: {
  fasting: FastingConfig;
  profile: Pick<UserProfile, "quietHours"> &
    Partial<Pick<UserProfile, "dailyWaterGoalMl" | "dailyStepGoal" | "coachPushPrefs">>;
  challenges: CustomChallenge[];
  medications?: MedicationReminder[];
  goalEvaluations?: Record<string, { reachedToday: boolean }>;
  streak?: { currentStreak: number; completedToday: boolean };
  todayBalance?: DailyEnergyBalance | null;
  anthro?: AnthropometricReport | null;
  todayKey: string;
  nowMs?: number;
}): PushScheduleSpec {
  const {
    fasting,
    profile,
    challenges,
    medications = [],
    goalEvaluations,
    streak,
    todayBalance,
    anthro,
    todayKey,
    nowMs = Date.now(),
  } = input;
  const spec = getProtocolSpec(fasting.protocolId);
  const fastHours =
    fasting.protocolId === "none"
      ? 0
      : Math.max(12, Math.min(36, fasting.fastHours || spec.fastHours || 16));
  const eatHours =
    fasting.protocolId === "none" || fasting.protocolId === "5_2"
      ? 0
      : Math.max(0, fasting.eatHours ?? spec.eatHours ?? Math.max(0, 24 - fastHours));
  const eatingWindowStartHm =
    parseHmToMinutes(fasting.eatingWindowStartHm) !== null
      ? String(fasting.eatingWindowStartHm).trim()
      : getDefaultEatingStartHm(fasting.protocolId);
  const enabled =
    fasting.protocolId !== "none" && fasting.notificationsEnabled !== false;
  const dailyScheduleEnabled = Boolean(
    fasting.dailyScheduleEnabled &&
      fasting.protocolId !== "none" &&
      fasting.protocolId !== "5_2" &&
      eatHours > 0
  );

  let activeEndIso: string | null = null;
  let plannedStartIso: string | null = null;
  if (enabled && !dailyScheduleEnabled) {
    const live = computeFastingLiveStatus(fasting, nowMs);
    if ((live.mode === "fasting" || live.mode === "eating_window") && live.endIso) {
      activeEndIso = live.endIso;
    } else if (live.mode === "scheduled" && live.startIso) {
      plannedStartIso = live.startIso;
    }
  }

  const challengeReminders: PushScheduledReminderSpec[] = challenges
    .filter(
      (ch) =>
        ch.active &&
        ch.celebrateNotifications !== false &&
        parseHmToMinutes(ch.reminderTime) !== null
    )
    .slice(0, 30)
    .map((ch) => ({
      id: ch.id,
      title: ch.title,
      targetValue: ch.targetValue,
      unit: ch.unit,
      reminderTime: ch.reminderTime.trim(),
      completedToday: Boolean(
        goalEvaluations?.[ch.id]?.reachedToday ||
          (Array.isArray(ch.completedDates) && ch.completedDates.includes(todayKey))
      ),
      category: "challenge" as const,
    }));

  const medicationReminders: PushScheduledReminderSpec[] = (
    Array.isArray(medications) ? medications : []
  )
    .filter(
      (med) =>
        med.active &&
        med.reminderEnabled !== false &&
        isMedicationDueOnDate(med, todayKey) &&
        parseHmToMinutes(med.reminderTime) !== null
    )
    .slice(0, 15)
    .map((med) => ({
      id: `med-${med.id}`,
      title: buildPrivacySafeMedicationPushTitle(med),
      targetValue: 1,
      unit: "prise",
      reminderTime: med.reminderTime.trim(),
      completedToday: isMedicationTakenOnDate(med, todayKey),
      category: "medication" as const,
    }));

  const coachReminders = buildSmartCoachPushReminders({
    todayBalance,
    anthro,
    profile,
    fasting,
    streak,
    todayKey,
  });

  const reminders: PushScheduledReminderSpec[] = [
    ...medicationReminders,
    ...coachReminders,
    ...challengeReminders,
  ].slice(0, 40);

  return {
    fasting: {
      enabled,
      protocolId: fasting.protocolId,
      protocolBadge:
        fasting.protocolId === "custom" ? `${fastHours}:${Math.max(0, 24 - fastHours)}` : spec.badge,
      dailyScheduleEnabled,
      eatingWindowStartHm,
      eatHours,
      fastHours,
      activeEndIso,
      plannedStartIso,
    },
    quietHours: {
      start: profile.quietHours?.start || "22:30",
      end: profile.quietHours?.end || "07:30",
    },
    reminders,
  };
}

export function evaluateDueScheduledNotifications(params: {
  nowMs: number;
  timezone: string;
  spec: PushScheduleSpec;
  firedKeys: string[];
}): DuePushNotification[] {
  const { nowMs, timezone, spec, firedKeys } = params;
  const firedSet = new Set(Array.isArray(firedKeys) ? firedKeys : []);
  const due: DuePushNotification[] = [];

  const clock = resolveLocalClockInTimezone(nowMs, timezone);

  // 1) Jeûne intermittent en cycle quotidien (ouverture & fermeture fenêtre repas)
  if (spec.fasting.enabled && spec.fasting.dailyScheduleEnabled) {
    const eatStartMin = parseHmToMinutes(spec.fasting.eatingWindowStartHm);
    if (
      eatStartMin !== null &&
      spec.fasting.eatHours > 0 &&
      spec.fasting.eatHours < 24
    ) {
      const eatDurationText = formatAllowedDurationFr(spec.fasting.eatHours);
      const closeMin = (eatStartMin + Math.round(spec.fasting.eatHours * 60)) % 1440;
      const openHm = formatMinutesAsHm(eatStartMin);
      const closeHm = formatMinutesAsHm(closeMin);

      const openCheck = checkForwardWindow(clock.dateKey, clock.minuteOfDay, eatStartMin, 12);
      const openKey = `fast-eat-open:${openCheck.eventDateKey}:${openHm}`;
      if (openCheck.matched && !firedSet.has(openKey)) {
        due.push({
          key: openKey,
          title: `🍽️ Fenêtre repas ouverte · ${spec.fasting.protocolBadge}`,
          body: `Vous êtes autorisé(e) à manger pendant ${eatDurationText} (jusqu'à ${closeHm}). Privilégiez protéines et fibres.`,
          tag: `fw-fast-open-${openCheck.eventDateKey}`,
          url: "/",
        });
      }

      const closeCheck = checkForwardWindow(clock.dateKey, clock.minuteOfDay, closeMin, 12);
      const closeKey = `fast-close:${closeCheck.eventDateKey}:${closeHm}`;
      if (closeCheck.matched && !firedSet.has(closeKey)) {
        due.push({
          key: closeKey,
          title: `⏳ Reprise du jeûne · ${spec.fasting.protocolBadge}`,
          body: `Votre fenêtre repas de ${eatDurationText} est terminée. Reprise du jeûne pour ${spec.fasting.fastHours} h — pensez à bien vous hydrater.`,
          tag: `fw-fast-close-${closeCheck.eventDateKey}`,
          url: "/",
        });
      }
    }
  }

  // 2) Jeûne ponctuel (sans cycle quotidien) : fin ou démarrage planifié
  if (spec.fasting.enabled && !spec.fasting.dailyScheduleEnabled) {
    if (spec.fasting.activeEndIso) {
      const endMs = Date.parse(spec.fasting.activeEndIso);
      const elapsedSinceEnd = nowMs - endMs;
      const endKey = `fast-once-end:${spec.fasting.activeEndIso}`;
      if (
        Number.isFinite(endMs) &&
        elapsedSinceEnd >= 0 &&
        elapsedSinceEnd <= 20 * 60_000 &&
        !firedSet.has(endKey)
      ) {
        due.push({
          key: endKey,
          title: `🎉 Objectif de jeûne atteint · ${spec.fasting.protocolBadge}`,
          body: `Félicitations ! Votre session de ${spec.fasting.fastHours} h est terminée. Vous pouvez ouvrir votre repas sereinement.`,
          tag: "fw-fast-once-end",
          url: "/",
        });
      }
    }

    if (spec.fasting.plannedStartIso) {
      const startMs = Date.parse(spec.fasting.plannedStartIso);
      const elapsedSinceStart = nowMs - startMs;
      const startKey = `fast-once-start:${spec.fasting.plannedStartIso}`;
      if (
        Number.isFinite(startMs) &&
        elapsedSinceStart >= 0 &&
        elapsedSinceStart <= 20 * 60_000 &&
        !firedSet.has(startKey)
      ) {
        due.push({
          key: startKey,
          title: `⏳ Début de votre jeûne planifié · ${spec.fasting.protocolBadge}`,
          body: `C'est l'heure de démarrer votre période de jeûne de ${spec.fasting.fastHours} h. Bonne séance !`,
          tag: "fw-fast-once-start",
          url: "/",
        });
      }
    }
  }

  // 3) Rappels quotidiens des objectifs / challenges personnalisés (hors quietHours et si pas déjà accompli)
  const inQuietHours = isMinuteInQuietHours(
    clock.minuteOfDay,
    spec.quietHours.start,
    spec.quietHours.end
  );
  if (!inQuietHours) {
    for (const rem of spec.reminders) {
      const remMin = parseHmToMinutes(rem.reminderTime);
      if (remMin === null) continue;
      const windowMin =
        rem.category?.startsWith("coach_") || rem.category === "streak" ? 18 : 12;
      const remCheck = checkForwardWindow(clock.dateKey, clock.minuteOfDay, remMin, windowMin);
      const isSameDay = !rem.dateKey || rem.dateKey === remCheck.eventDateKey;
      if (isSameDay && rem.completedToday) continue;

      const remHm = formatMinutesAsHm(remMin);
      const remKey = `rem:${rem.id}:${remCheck.eventDateKey}:${remHm}`;
      if (remCheck.matched && !firedSet.has(remKey)) {
        const isMedReminder = rem.id.startsWith("med-") || rem.category === "medication";
        const bodyText =
          (isSameDay ? rem.customBody : rem.fallbackBody) ||
          (isMedReminder
            ? "Ouvrez FolloWeight pour valider votre prise du jour (aide-mémoire 100 % local)."
            : `Cap du jour : ${rem.targetValue} ${rem.unit}. Ouvrez FolloWeight pour enregistrer votre progression !`.trim());

        due.push({
          key: remKey,
          title:
            rem.customTitle ||
            (isMedReminder ? `💊 ${rem.title}` : `🎯 Rappel objectif · ${rem.title}`),
          body: bodyText,
          tag: `fw-rem-${rem.id}-${remCheck.eventDateKey}`,
          url: "/",
        });
      }
    }
  }

  return due;
}
