import type {
  MedicationCategory,
  MedicationFrequency,
  MedicationReminder,
  MedicationSlot,
} from "@/types/vitalpulse";
import { buildGoogleCalendarEventUrl } from "@/lib/local-activities-engine";

export const MEDICATION_SLOT_META: Record<
  MedicationSlot,
  { labelFr: string; shortFr: string; defaultTime: string }
> = {
  fasting: { labelFr: "À jeun", shortFr: "À jeun", defaultTime: "07:00" },
  morning: { labelFr: "Matin", shortFr: "Matin", defaultTime: "08:00" },
  noon: { labelFr: "Midi", shortFr: "Midi", defaultTime: "12:30" },
  evening: { labelFr: "Soir", shortFr: "Soir", defaultTime: "19:30" },
  bedtime: { labelFr: "Coucher", shortFr: "Coucher", defaultTime: "22:00" },
};

export const WEEKDAY_LABELS_FR = [
  "Dim",
  "Lun",
  "Mar",
  "Mer",
  "Jeu",
  "Ven",
  "Sam",
] as const;

export const WEEKDAY_FULL_FR = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
] as const;

export interface MedicationPresetTemplate {
  id: string;
  name: string;
  category: MedicationCategory;
  dosageNote: string;
  frequency: MedicationFrequency;
  weeklyDayOfWeek?: number;
  slot: MedicationSlot;
  reminderTime: string;
}

export const MEDICATION_QUICK_PRESETS: ReadonlyArray<MedicationPresetTemplate> = [
  {
    id: "preset-vitd",
    name: "Vitamine D3",
    category: "supplement",
    dosageNote: "1000–2000 UI avec repas",
    frequency: "daily",
    slot: "morning",
    reminderTime: "08:30",
  },
  {
    id: "preset-magnesium",
    name: "Magnésium bisglycinate",
    category: "supplement",
    dosageNote: "1 à 2 gélules",
    frequency: "daily",
    slot: "evening",
    reminderTime: "20:30",
  },
  {
    id: "preset-creatine",
    name: "Créatine monohydrate",
    category: "supplement",
    dosageNote: "3–5 g avec grand verre d'eau",
    frequency: "daily",
    slot: "noon",
    reminderTime: "12:30",
  },
  {
    id: "preset-omega3",
    name: "Oméga-3 EPA/DHA",
    category: "supplement",
    dosageNote: "2 capsules avec repas",
    frequency: "daily",
    slot: "noon",
    reminderTime: "12:30",
  },
  {
    id: "preset-med-morning",
    name: "Traitement quotidien (matin)",
    category: "medication",
    dosageNote: "Selon ordonnance · à jeun",
    frequency: "daily",
    slot: "fasting",
    reminderTime: "07:00",
  },
  {
    id: "preset-med-weekly",
    name: "Traitement hebdomadaire",
    category: "medication",
    dosageNote: "1× / semaine selon ordonnance",
    frequency: "weekly",
    weeklyDayOfWeek: 0,
    slot: "morning",
    reminderTime: "09:00",
  },
];

const VALID_CATEGORIES = new Set<MedicationCategory>(["medication", "supplement"]);
const VALID_SLOTS = new Set<MedicationSlot>([
  "fasting",
  "morning",
  "noon",
  "evening",
  "bedtime",
]);
const VALID_FREQUENCIES = new Set<MedicationFrequency>(["daily", "weekly"]);
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Vérifie strictement le format d'heure "HH:mm" (00:00 à 23:59).
 */
export function isValidHmTime(raw: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(String(raw || "").trim());
}

/**
 * Calcule le jour de la semaine local (0 = Dimanche .. 6 = Samedi) depuis une clé "YYYY-MM-DD"
 * sans décalage UTC.
 */
export function getWeekdayFromDateKey(dateKey: string): number {
  if (!DATE_KEY_PATTERN.test(String(dateKey || "").trim())) {
    return new Date().getDay();
  }
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0).getDay();
}

export function sanitizeMedicationReminder(raw: unknown): MedicationReminder | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<MedicationReminder>;
  const cleanName = String(obj.name ?? "").trim().slice(0, 80);
  if (!cleanName) return null;

  const category: MedicationCategory = VALID_CATEGORIES.has(obj.category as MedicationCategory)
    ? (obj.category as MedicationCategory)
    : "medication";
  const slot: MedicationSlot = VALID_SLOTS.has(obj.slot as MedicationSlot)
    ? (obj.slot as MedicationSlot)
    : "morning";
  const frequency: MedicationFrequency = VALID_FREQUENCIES.has(
    obj.frequency as MedicationFrequency
  )
    ? (obj.frequency as MedicationFrequency)
    : "daily";

  const rawDay = Number(obj.weeklyDayOfWeek);
  const weeklyDayOfWeek =
    frequency === "weekly"
      ? Number.isFinite(rawDay)
        ? Math.max(0, Math.min(6, Math.round(rawDay)))
        : 0
      : undefined;

  const trimmedTime = String(obj.reminderTime ?? "").trim();
  const reminderTime = isValidHmTime(trimmedTime)
    ? trimmedTime
    : MEDICATION_SLOT_META[slot].defaultTime;

  const rawDosage = String(obj.dosageNote ?? "").trim().slice(0, 100);
  const rawTaken = Array.isArray(obj.takenDates) ? obj.takenDates : [];
  const takenDates = Array.from(
    new Set(
      rawTaken
        .map((d) => String(d ?? "").trim())
        .filter((d) => DATE_KEY_PATTERN.test(d))
    )
  )
    .sort()
    .slice(-90);

  const id =
    String(obj.id ?? "").trim().slice(0, 64) ||
    `med-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const createdAt =
    typeof obj.createdAt === "string" && Number.isFinite(Date.parse(obj.createdAt))
      ? obj.createdAt
      : new Date().toISOString();

  return {
    id,
    name: cleanName,
    category,
    dosageNote: rawDosage || undefined,
    frequency,
    weeklyDayOfWeek,
    slot,
    reminderTime,
    reminderEnabled: obj.reminderEnabled !== false,
    active: obj.active !== false,
    takenDates,
    createdAt,
  };
}

export function sanitizeMedicationList(raw: unknown): MedicationReminder[] {
  if (!Array.isArray(raw)) return [];
  const result: MedicationReminder[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    const clean = sanitizeMedicationReminder(item);
    if (!clean || seenIds.has(clean.id)) continue;
    seenIds.add(clean.id);
    result.push(clean);
    if (result.length >= 30) break;
  }
  return result;
}

export function isMedicationDueOnDate(
  med: MedicationReminder,
  dateKey: string
): boolean {
  if (!med.active) return false;
  if (med.frequency === "daily") return true;
  return getWeekdayFromDateKey(dateKey) === (med.weeklyDayOfWeek ?? 0);
}

export function isMedicationTakenOnDate(
  med: MedicationReminder,
  dateKey: string
): boolean {
  return Array.isArray(med.takenDates) && med.takenDates.includes(dateKey);
}

export function toggleMedicationTakenOnDate(
  med: MedicationReminder,
  dateKey: string
): MedicationReminder {
  const existing = Array.isArray(med.takenDates) ? med.takenDates : [];
  const alreadyTaken = existing.includes(dateKey);
  const nextDates = alreadyTaken
    ? existing.filter((d) => d !== dateKey)
    : Array.from(new Set([...existing, dateKey])).sort().slice(-90);
  return {
    ...med,
    takenDates: nextDates,
  };
}

export interface DailyMedicationSummary {
  totalActiveCount: number;
  dueTodayCount: number;
  takenTodayCount: number;
  remainingTodayCount: number;
  allDoneToday: boolean;
  dueItems: MedicationReminder[];
}

export function computeDailyMedicationSummary(
  medications: MedicationReminder[],
  dateKey: string
): DailyMedicationSummary {
  const active = medications.filter((m) => m.active);
  const dueItems = active
    .filter((m) => isMedicationDueOnDate(m, dateKey))
    .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime));
  const takenTodayCount = dueItems.filter((m) =>
    isMedicationTakenOnDate(m, dateKey)
  ).length;
  const dueTodayCount = dueItems.length;
  const remainingTodayCount = Math.max(0, dueTodayCount - takenTodayCount);
  return {
    totalActiveCount: active.length,
    dueTodayCount,
    takenTodayCount,
    remainingTodayCount,
    allDoneToday: dueTodayCount > 0 && remainingTodayCount === 0,
    dueItems,
  };
}

/**
 * Titre neutre pour la synchronisation Push serveur :
 * ne contient JAMAIS le nom réel du médicament ni sa posologie (confidentialité RGPD Art. 9).
 */
export function buildPrivacySafeMedicationPushTitle(
  med: MedicationReminder
): string {
  const slotShort = MEDICATION_SLOT_META[med.slot]?.shortFr ?? "Jour";
  return med.category === "supplement"
    ? `Rappel complément · ${slotShort}`
    : `Rappel pilulier · ${slotShort}`;
}

/**
 * Construit un lien Google Agenda en 1 clic pour l'utilisateur (côté client uniquement).
 */
export function buildMedicationGoogleCalendarUrl(
  med: MedicationReminder,
  referenceDate: Date = new Date()
): string {
  const [hh, mm] = (isValidHmTime(med.reminderTime)
    ? med.reminderTime
    : MEDICATION_SLOT_META[med.slot].defaultTime
  )
    .split(":")
    .map(Number);

  const start = new Date(referenceDate);
  start.setSeconds(0, 0);
  start.setHours(hh, mm, 0, 0);

  if (med.frequency === "weekly") {
    const targetDay = med.weeklyDayOfWeek ?? 0;
    const currentDay = start.getDay();
    let deltaDays = (targetDay - currentDay + 7) % 7;
    if (deltaDays === 0 && start.getTime() <= referenceDate.getTime()) {
      deltaDays = 7;
    }
    start.setDate(start.getDate() + deltaDays);
  } else if (start.getTime() <= referenceDate.getTime()) {
    start.setDate(start.getDate() + 1);
  }

  const categoryLabel =
    med.category === "supplement" ? "Complément" : "Pilulier";
  const slotLabel = MEDICATION_SLOT_META[med.slot]?.labelFr ?? "Rappel";
  const detailsParts = [
    `Créneau FolloWeight : ${slotLabel} (${med.reminderTime})`,
    med.dosageNote ? `Repère personnel : ${med.dosageNote}` : null,
    med.frequency === "weekly"
      ? `Fréquence : chaque ${WEEKDAY_FULL_FR[med.weeklyDayOfWeek ?? 0]}`
      : "Fréquence : quotidienne",
    "Aide-mémoire personnel local FolloWeight — demandez toujours conseil à votre médecin ou pharmacien avant toute modification.",
  ].filter(Boolean);

  return buildGoogleCalendarEventUrl({
    title: `Rappel FolloWeight · ${categoryLabel} (${med.name})`,
    details: detailsParts.join("\n"),
    location: "FolloWeight Pilulier",
    durationMinutes: 15,
    startDateIso: start.toISOString(),
  });
}
