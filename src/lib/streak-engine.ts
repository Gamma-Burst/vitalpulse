import type {
  BodyMeasurementEntry,
  BrokenStreakSnapshot,
  CustomChallenge,
  DailyStepLog,
  FastingConfig,
  MealEntry,
  MedicationReminder,
  StreakDayVisualStatus,
  StreakState,
  StreakStatus,
  WaterLog,
  WeightEntry,
  WorkoutSession,
} from "@/types/vitalpulse";

export const STREAK_FREEZE_COST_GEMS = 120;
export const STREAK_FREEZE_MAX_STOCK = 2;
export const STREAK_REPAIR_COST_GEMS = 200;
export const STREAK_DAILY_GEM_REWARD = 15;
export const STREAK_REPAIR_REQUIRED_ACTIONS = 2;

export interface StreakMilestoneSpec {
  days: number;
  labelFr: string;
  bonusGems: number;
}

export const STREAK_MILESTONES: readonly StreakMilestoneSpec[] = [
  { days: 1, labelFr: "Étincelle", bonusGems: 0 },
  { days: 3, labelFr: "Flamme lancée", bonusGems: 50 },
  { days: 7, labelFr: "Semaine de feu", bonusGems: 100 },
  { days: 14, labelFr: "Habitude ancrée", bonusGems: 150 },
  { days: 30, labelFr: "Mois invincible", bonusGems: 300 },
  { days: 60, labelFr: "Maître régularité", bonusGems: 400 },
  { days: 100, labelFr: "Centurion", bonusGems: 500 },
  { days: 365, labelFr: "Légende", bonusGems: 1000 },
];

export interface StreakDayCalendarItem {
  dateKey: string;
  weekdayShortFr: string;
  dayNumber: number;
  visualStatus: StreakDayVisualStatus;
}

export interface StreakSnapshot {
  currentStreak: number;
  bestStreak: number;
  status: StreakStatus;
  gems: number;
  freezeInventory: number;
  isTodayProtected: boolean;
  isTodayFrozen: boolean;
  todayActionLabels: string[];
  last7Days: StreakDayCalendarItem[];
  currentMilestone: StreakMilestoneSpec;
  nextMilestone: StreakMilestoneSpec | null;
  progressToNextPct: number;
  brokenStreakSnapshot: BrokenStreakSnapshot | null;
  canFreeRepairToday: boolean;
  freeRepairActionsDone: number;
  freeRepairActionsRequired: number;
  autoFreezeAppliedYesterday: string | null;
}

export interface StreakActivityInput {
  meals: MealEntry[];
  waters: WaterLog[];
  steps: DailyStepLog[];
  workouts: WorkoutSession[];
  weights: WeightEntry[];
  measurements: BodyMeasurementEntry[];
  fasting: FastingConfig;
  medications?: MedicationReminder[];
  challenges: CustomChallenge[];
  completedMindsetDates: string[];
}

export interface StreakReconciliationResult {
  nextStreak: StreakState;
  hasChanges: boolean;
  snapshot: StreakSnapshot;
}

const WEEKDAY_SHORT_FR = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"] as const;

export function shiftUtcDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const [y, m, d] = parts;
  const ms = Date.UTC(y, m - 1, d + deltaDays);
  return new Date(ms).toISOString().slice(0, 10);
}

function diffDateKeysDays(olderKey: string, newerKey: string): number {
  const olderMs = Date.parse(`${olderKey}T00:00:00Z`);
  const newerMs = Date.parse(`${newerKey}T00:00:00Z`);
  if (!Number.isFinite(olderMs) || !Number.isFinite(newerMs)) return 9999;
  return Math.round((newerMs - olderMs) / 86_400_000);
}

function isValidDateKey(val: unknown): val is string {
  return typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function uniqueSortedDateKeys(arr: unknown, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  const valid = arr
    .filter(isValidDateKey)
    .map((d) => d.trim());
  return Array.from(new Set(valid)).sort().slice(-maxLen);
}

function generateAnonymousMemberId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `fw_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `fw_${Date.now().toString(36)}_${rand}`;
}

export function createDefaultStreakState(overrides?: Partial<StreakState>): StreakState {
  return sanitizeStreakState({
    gems: 150,
    freezeInventory: 1,
    frozenDates: [],
    repairedDates: [],
    manualCheckInDates: [],
    rewardedDates: [],
    claimedMilestoneDays: [],
    bestStreak: 0,
    lastAutoFreezeNoticeDateKey: null,
    brokenStreakSnapshot: null,
    communityMemberId: generateAnonymousMemberId(),
    communityShared: false,
    cheeredMemberKeys: [],
    ...overrides,
  });
}

export function sanitizeStreakState(raw?: Partial<StreakState> | null): StreakState {
  const gemsRaw = Number(raw?.gems);
  const freezeRaw = Number(raw?.freezeInventory);
  const bestRaw = Number(raw?.bestStreak);

  const claimedMilestoneDays = Array.isArray(raw?.claimedMilestoneDays)
    ? Array.from(
        new Set(
          raw!.claimedMilestoneDays
            .map((n) => Math.round(Number(n)))
            .filter((n) => Number.isFinite(n) && n > 0 && n <= 3650)
        )
      ).sort((a, b) => a - b)
    : [];

  let brokenStreakSnapshot: BrokenStreakSnapshot | null = null;
  if (
    raw?.brokenStreakSnapshot &&
    typeof raw.brokenStreakSnapshot === "object" &&
    Number(raw.brokenStreakSnapshot.previousStreak) >= 2 &&
    isValidDateKey(raw.brokenStreakSnapshot.brokenAtDateKey) &&
    Array.isArray(raw.brokenStreakSnapshot.missedDateKeys)
  ) {
    const missedDateKeys = uniqueSortedDateKeys(raw.brokenStreakSnapshot.missedDateKeys, 2);
    if (missedDateKeys.length > 0) {
      brokenStreakSnapshot = {
        previousStreak: Math.max(2, Math.min(3650, Math.round(Number(raw.brokenStreakSnapshot.previousStreak)))),
        brokenAtDateKey: raw.brokenStreakSnapshot.brokenAtDateKey.trim(),
        missedDateKeys,
      };
    }
  }

  const cheeredMemberKeys = Array.isArray(raw?.cheeredMemberKeys)
    ? Array.from(
        new Set(
          raw!.cheeredMemberKeys.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        )
      ).slice(-120)
    : [];

  const communityMemberId =
    typeof raw?.communityMemberId === "string" &&
    /^[a-zA-Z0-9_-]{6,64}$/.test(raw.communityMemberId.trim())
      ? raw.communityMemberId.trim()
      : generateAnonymousMemberId();

  return {
    gems: Number.isFinite(gemsRaw) ? Math.max(0, Math.min(1_000_000, Math.round(gemsRaw))) : 150,
    freezeInventory: Number.isFinite(freezeRaw)
      ? Math.max(0, Math.min(STREAK_FREEZE_MAX_STOCK, Math.round(freezeRaw)))
      : 1,
    frozenDates: uniqueSortedDateKeys(raw?.frozenDates, 120),
    repairedDates: uniqueSortedDateKeys(raw?.repairedDates, 120),
    manualCheckInDates: uniqueSortedDateKeys(raw?.manualCheckInDates, 120),
    rewardedDates: uniqueSortedDateKeys(raw?.rewardedDates, 180),
    claimedMilestoneDays,
    bestStreak: Number.isFinite(bestRaw) ? Math.max(0, Math.min(3650, Math.round(bestRaw))) : 0,
    lastAutoFreezeNoticeDateKey: isValidDateKey(raw?.lastAutoFreezeNoticeDateKey)
      ? raw!.lastAutoFreezeNoticeDateKey!.trim()
      : null,
    brokenStreakSnapshot,
    communityMemberId,
    communityShared: Boolean(raw?.communityShared),
    communityDisplayName:
      typeof raw?.communityDisplayName === "string" && raw.communityDisplayName.trim()
        ? raw.communityDisplayName.trim().slice(0, 32)
        : undefined,
    communityAvatarEmoji:
      typeof raw?.communityAvatarEmoji === "string" && raw.communityAvatarEmoji.trim()
        ? raw.communityAvatarEmoji.trim().slice(0, 8)
        : undefined,
    communityMotto:
      typeof raw?.communityMotto === "string" && raw.communityMotto.trim()
        ? raw.communityMotto.trim().slice(0, 80)
        : undefined,
    cheeredMemberKeys,
  };
}

export function collectDailyActionsFromState(
  input: StreakActivityInput,
  todayKey: string,
  manualCheckInDates: string[] = []
): { activeDateSet: Set<string>; todayActionLabels: string[] } {
  const activeDateSet = new Set<string>();
  const todayActions = new Set<string>();

  for (const m of input.meals || []) {
    if (!isValidDateKey(m.dateKey)) continue;
    activeDateSet.add(m.dateKey);
    if (m.dateKey === todayKey) todayActions.add("Repas");
  }

  for (const w of input.waters || []) {
    if (!isValidDateKey(w.dateKey)) continue;
    if ((w.milliliters ?? 0) >= 250) {
      activeDateSet.add(w.dateKey);
      if (w.dateKey === todayKey) todayActions.add("Hydratation");
    }
  }

  for (const s of input.steps || []) {
    if (!isValidDateKey(s.dateKey)) continue;
    if ((s.steps ?? 0) >= 1000) {
      activeDateSet.add(s.dateKey);
      if (s.dateKey === todayKey) todayActions.add("Pas");
    }
  }

  for (const wo of input.workouts || []) {
    if (!isValidDateKey(wo.dateKey)) continue;
    activeDateSet.add(wo.dateKey);
    if (wo.dateKey === todayKey) todayActions.add("Sport");
  }

  for (const wt of input.weights || []) {
    if (!isValidDateKey(wt.dateKey)) continue;
    if (wt.note === "Mesure initiale de départ") continue;
    activeDateSet.add(wt.dateKey);
    if (wt.dateKey === todayKey) todayActions.add("Pesée");
  }

  for (const ms of input.measurements || []) {
    if (!isValidDateKey(ms.dateKey)) continue;
    if (ms.note === "Mesure initiale de départ") continue;
    activeDateSet.add(ms.dateKey);
    if (ms.dateKey === todayKey) todayActions.add("Mensuration");
  }

  for (const f of input.fasting?.history || []) {
    const endKey = typeof f.endIso === "string" ? f.endIso.slice(0, 10) : "";
    if (!isValidDateKey(endKey)) continue;
    activeDateSet.add(endKey);
    if (endKey === todayKey) todayActions.add("Jeûne");
  }

  for (const med of input.medications || []) {
    for (const d of med.takenDates || []) {
      if (!isValidDateKey(d)) continue;
      activeDateSet.add(d);
      if (d === todayKey) todayActions.add("Pilulier");
    }
  }

  for (const ch of input.challenges || []) {
    for (const d of ch.completedDates || []) {
      if (!isValidDateKey(d)) continue;
      activeDateSet.add(d);
      if (d === todayKey) todayActions.add("Objectif");
    }
  }

  for (const d of input.completedMindsetDates || []) {
    if (!isValidDateKey(d)) continue;
    activeDateSet.add(d);
    if (d === todayKey) todayActions.add("Mindset");
  }

  for (const d of manualCheckInDates || []) {
    if (!isValidDateKey(d)) continue;
    activeDateSet.add(d);
    if (d === todayKey) todayActions.add("Check-in");
  }

  return {
    activeDateSet,
    todayActionLabels: Array.from(todayActions),
  };
}

function resolveMilestonePair(currentStreak: number): {
  currentMilestone: StreakMilestoneSpec;
  nextMilestone: StreakMilestoneSpec | null;
  progressToNextPct: number;
} {
  if (currentStreak <= 0) {
    return {
      currentMilestone: { days: 0, labelFr: "Prête à démarrer", bonusGems: 0 },
      nextMilestone: STREAK_MILESTONES[0],
      progressToNextPct: 0,
    };
  }

  let currentMilestone = STREAK_MILESTONES[0];
  let nextMilestone: StreakMilestoneSpec | null = null;
  for (let i = 0; i < STREAK_MILESTONES.length; i++) {
    const m = STREAK_MILESTONES[i];
    if (currentStreak >= m.days) {
      currentMilestone = m;
    } else {
      nextMilestone = m;
      break;
    }
  }

  if (!nextMilestone) {
    return {
      currentMilestone,
      nextMilestone: null,
      progressToNextPct: 100,
    };
  }

  const span = Math.max(1, nextMilestone.days - currentMilestone.days);
  const gained = Math.max(0, currentStreak - currentMilestone.days);
  const progressToNextPct = Math.max(4, Math.min(99, Math.round((gained / span) * 100)));
  return { currentMilestone, nextMilestone, progressToNextPct };
}

function countChainAtOffset(
  todayKey: string,
  startOffset: number,
  activeSet: Set<string>,
  repairedSet: Set<string>,
  frozenSet: Set<string>
): number {
  let streak = 0;
  let cursor = startOffset;
  let steps = 0;
  while (steps < 3650) {
    const key = shiftUtcDateKey(todayKey, cursor);
    const isEarned = activeSet.has(key) || repairedSet.has(key);
    const isFrozen = frozenSet.has(key);
    if (!isEarned && !isFrozen) break;
    if (isEarned) {
      streak += 1;
    }
    cursor -= 1;
    steps += 1;
  }
  return streak;
}

export function reconcileStreakState(
  prevRaw: StreakState | undefined | null,
  activityInput: StreakActivityInput,
  todayKey: string
): StreakReconciliationResult {
  const prev = sanitizeStreakState(prevRaw);
  const next: StreakState = {
    ...prev,
    frozenDates: [...prev.frozenDates],
    repairedDates: [...prev.repairedDates],
    manualCheckInDates: [...prev.manualCheckInDates],
    rewardedDates: [...prev.rewardedDates],
    claimedMilestoneDays: [...prev.claimedMilestoneDays],
    cheeredMemberKeys: [...(prev.cheeredMemberKeys ?? [])],
    brokenStreakSnapshot: prev.brokenStreakSnapshot
      ? {
          ...prev.brokenStreakSnapshot,
          missedDateKeys: [...prev.brokenStreakSnapshot.missedDateKeys],
        }
      : null,
  };

  const { activeDateSet, todayActionLabels } = collectDailyActionsFromState(
    activityInput,
    todayKey,
    next.manualCheckInDates
  );

  let frozenSet = new Set(next.frozenDates);
  const repairedSet = new Set(next.repairedDates);
  const isProtected = (key: string) =>
    activeDateSet.has(key) || repairedSet.has(key) || frozenSet.has(key);

  const yesterdayKey = shiftUtcDateKey(todayKey, -1);
  const dayBeforeKey = shiftUtcDateKey(todayKey, -2);
  const threeDaysAgoKey = shiftUtcDateKey(todayKey, -3);

  let autoFreezeAppliedYesterday: string | null = null;

  // 1) Auto-Freeze Duolingo : si hier a été manqué mais avant-hier était protégé et qu'un Gel est en stock
  if (
    !frozenSet.has(todayKey) &&
    !isProtected(yesterdayKey) &&
    isProtected(dayBeforeKey) &&
    next.freezeInventory > 0
  ) {
    next.frozenDates = uniqueSortedDateKeys([...next.frozenDates, yesterdayKey], 120);
    frozenSet = new Set(next.frozenDates);
    next.freezeInventory = Math.max(0, next.freezeInventory - 1);
    next.lastAutoFreezeNoticeDateKey = yesterdayKey;
    autoFreezeAppliedYesterday = yesterdayKey;
  } else if (
    next.lastAutoFreezeNoticeDateKey === yesterdayKey &&
    frozenSet.has(yesterdayKey)
  ) {
    autoFreezeAppliedYesterday = yesterdayKey;
  }

  // 2) Détection de série brisée réparable (1 ou 2 jours manqués sans Gel)
  const isBrokenSnapshotStillRelevant = (snap: BrokenStreakSnapshot | null | undefined): boolean => {
    if (!snap) return false;
    const allResolved = snap.missedDateKeys.every((k) => isProtected(k));
    if (allResolved) return false;
    // La fenêtre de réparation reste ouverte jusqu'à 2 jours après le dernier jour manqué
    const oldestMissed = snap.missedDateKeys[0];
    return diffDateKeysDays(oldestMissed, todayKey) <= 2;
  };

  if (!isBrokenSnapshotStillRelevant(next.brokenStreakSnapshot)) {
    next.brokenStreakSnapshot = null;
  }

  if (!isProtected(yesterdayKey) && !next.brokenStreakSnapshot) {
    if (isProtected(dayBeforeKey)) {
      const priorStreak = countChainAtOffset(todayKey, -2, activeDateSet, repairedSet, frozenSet);
      if (priorStreak >= 2) {
        next.brokenStreakSnapshot = {
          previousStreak: priorStreak,
          brokenAtDateKey: todayKey,
          missedDateKeys: [yesterdayKey],
        };
      }
    } else if (isProtected(threeDaysAgoKey)) {
      const priorStreak = countChainAtOffset(todayKey, -3, activeDateSet, repairedSet, frozenSet);
      if (priorStreak >= 2) {
        next.brokenStreakSnapshot = {
          previousStreak: priorStreak,
          brokenAtDateKey: todayKey,
          missedDateKeys: [dayBeforeKey, yesterdayKey],
        };
      }
    }
  }

  // 3) Calcul de la série en cours (chaîne finissant aujourd'hui si protégé, sinon hier)
  const todayEarned = activeDateSet.has(todayKey) || repairedSet.has(todayKey);
  const todayFrozen = frozenSet.has(todayKey);
  const todayProtected = todayEarned || todayFrozen;

  const startOffset = todayProtected ? 0 : isProtected(yesterdayKey) ? -1 : null;
  const currentStreak =
    startOffset === null
      ? 0
      : countChainAtOffset(todayKey, startOffset, activeDateSet, repairedSet, frozenSet);

  // 4) Récompenses idempotentes : +15 gemmes dès la 1re action du jour + bonus paliers
  if (activeDateSet.has(todayKey) && !next.rewardedDates.includes(todayKey)) {
    next.rewardedDates = uniqueSortedDateKeys([...next.rewardedDates, todayKey], 180);
    next.gems += STREAK_DAILY_GEM_REWARD;
  }

  for (const milestone of STREAK_MILESTONES) {
    if (
      currentStreak >= milestone.days &&
      milestone.bonusGems > 0 &&
      !next.claimedMilestoneDays.includes(milestone.days)
    ) {
      next.claimedMilestoneDays = [...next.claimedMilestoneDays, milestone.days].sort(
        (a, b) => a - b
      );
      next.gems += milestone.bonusGems;
    }
  }

  next.bestStreak = Math.max(next.bestStreak, currentStreak);

  const status: StreakStatus = todayEarned
    ? "active_today"
    : todayFrozen
      ? "frozen_today"
      : currentStreak > 0
        ? "at_risk"
        : next.brokenStreakSnapshot
          ? "broken_repairable"
          : "inactive";

  const last7Days: StreakDayCalendarItem[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const key = shiftUtcDateKey(todayKey, offset);
    const dt = new Date(`${key}T12:00:00Z`);
    const weekdayShortFr = WEEKDAY_SHORT_FR[dt.getUTCDay()] ?? "J";
    const dayNumber = dt.getUTCDate();
    let visualStatus: StreakDayVisualStatus = "missed";
    if (repairedSet.has(key)) {
      visualStatus = "repaired";
    } else if (activeDateSet.has(key)) {
      visualStatus = "active";
    } else if (frozenSet.has(key)) {
      visualStatus = "frozen";
    } else if (key === todayKey) {
      visualStatus = "pending_today";
    }
    last7Days.push({
      dateKey: key,
      weekdayShortFr,
      dayNumber,
      visualStatus,
    });
  }

  const { currentMilestone, nextMilestone, progressToNextPct } =
    resolveMilestonePair(currentStreak);

  const freeRepairActionsDone = todayActionLabels.length;
  const canFreeRepairToday = Boolean(
    next.brokenStreakSnapshot && freeRepairActionsDone >= STREAK_REPAIR_REQUIRED_ACTIONS
  );

  const hasChanges = JSON.stringify(prev) !== JSON.stringify(next);

  return {
    nextStreak: next,
    hasChanges,
    snapshot: {
      currentStreak,
      bestStreak: next.bestStreak,
      status,
      gems: next.gems,
      freezeInventory: next.freezeInventory,
      isTodayProtected: todayProtected,
      isTodayFrozen: todayFrozen,
      todayActionLabels,
      last7Days,
      currentMilestone,
      nextMilestone,
      progressToNextPct,
      brokenStreakSnapshot: next.brokenStreakSnapshot ?? null,
      canFreeRepairToday,
      freeRepairActionsDone,
      freeRepairActionsRequired: STREAK_REPAIR_REQUIRED_ACTIONS,
      autoFreezeAppliedYesterday,
    },
  };
}

export function buyStreakFreeze(prevRaw: StreakState): {
  nextStreak: StreakState;
  ok: boolean;
  messageFr: string;
} {
  const prev = sanitizeStreakState(prevRaw);
  if (prev.freezeInventory >= STREAK_FREEZE_MAX_STOCK) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: `Stock maximum atteint (${STREAK_FREEZE_MAX_STOCK}/${STREAK_FREEZE_MAX_STOCK} Gels).`,
    };
  }
  if (prev.gems < STREAK_FREEZE_COST_GEMS) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: `Il vous manque ${STREAK_FREEZE_COST_GEMS - prev.gems} gemmes pour équiper un Gel de série.`,
    };
  }
  return {
    nextStreak: {
      ...prev,
      gems: prev.gems - STREAK_FREEZE_COST_GEMS,
      freezeInventory: prev.freezeInventory + 1,
    },
    ok: true,
    messageFr: "Gel de série équipé ❄️ ! Votre prochaine journée manquée sera protégée.",
  };
}

export function activateFreezeForToday(
  prevRaw: StreakState,
  todayKey: string
): {
  nextStreak: StreakState;
  ok: boolean;
  messageFr: string;
} {
  const prev = sanitizeStreakState(prevRaw);
  if (prev.frozenDates.includes(todayKey)) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: "La journée d'aujourd'hui est déjà protégée par un Gel ❄️.",
    };
  }
  if (prev.freezeInventory <= 0) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: "Aucun Gel en réserve. Équipez-en un avec 120 gemmes.",
    };
  }
  return {
    nextStreak: {
      ...prev,
      freezeInventory: prev.freezeInventory - 1,
      frozenDates: uniqueSortedDateKeys([...prev.frozenDates, todayKey], 120),
    },
    ok: true,
    messageFr: "Journée d'aujourd'hui gelée ❄️ — votre flamme reste intacte jusqu'à demain !",
  };
}

export function repairStreakWithGems(prevRaw: StreakState): {
  nextStreak: StreakState;
  ok: boolean;
  messageFr: string;
} {
  const prev = sanitizeStreakState(prevRaw);
  const snap = prev.brokenStreakSnapshot;
  if (!snap || snap.missedDateKeys.length === 0) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: "Aucune série brisée à réparer.",
    };
  }
  if (prev.gems < STREAK_REPAIR_COST_GEMS) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: `Il vous faut ${STREAK_REPAIR_COST_GEMS} gemmes (ou 2 actions aujourd'hui pour réparer gratuitement).`,
    };
  }
  return {
    nextStreak: {
      ...prev,
      gems: prev.gems - STREAK_REPAIR_COST_GEMS,
      repairedDates: uniqueSortedDateKeys([...prev.repairedDates, ...snap.missedDateKeys], 120),
      brokenStreakSnapshot: null,
    },
    ok: true,
    messageFr: `Série de ${snap.previousStreak} j restaurée ! 🔥`,
  };
}

export function repairStreakWithDailyChallenge(
  prevRaw: StreakState,
  todayActionsCount: number
): {
  nextStreak: StreakState;
  ok: boolean;
  messageFr: string;
} {
  const prev = sanitizeStreakState(prevRaw);
  const snap = prev.brokenStreakSnapshot;
  if (!snap || snap.missedDateKeys.length === 0) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: "Aucune série brisée à réparer.",
    };
  }
  if (todayActionsCount < STREAK_REPAIR_REQUIRED_ACTIONS) {
    return {
      nextStreak: prev,
      ok: false,
      messageFr: `Validez encore ${STREAK_REPAIR_REQUIRED_ACTIONS - todayActionsCount} action(s) aujourd'hui (repas, eau, pas ou sport) pour débloquer la réparation gratuite.`,
    };
  }
  return {
    nextStreak: {
      ...prev,
      repairedDates: uniqueSortedDateKeys([...prev.repairedDates, ...snap.missedDateKeys], 120),
      brokenStreakSnapshot: null,
    },
    ok: true,
    messageFr: `Défi réussi ! Série de ${snap.previousStreak} j restaurée gratuitement 🔥`,
  };
}

export function recordManualStreakCheckIn(
  prevRaw: StreakState,
  todayKey: string
): StreakState {
  const prev = sanitizeStreakState(prevRaw);
  if (prev.manualCheckInDates.includes(todayKey)) return prev;
  return {
    ...prev,
    manualCheckInDates: uniqueSortedDateKeys([...prev.manualCheckInDates, todayKey], 120),
  };
}

export function formatCountdownToMidnightFr(nowMs = Date.now()): string {
  const now = new Date(nowMs);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffMin = Math.max(1, Math.floor((midnight.getTime() - now.getTime()) / 60_000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}
