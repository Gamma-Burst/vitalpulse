"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Home3DRegistryProvider, Tile3DSlot } from "@/components/home/HomeBento3DStage";
import { HomeMotionTile } from "@/components/home/HomeMotionTile";
import { TileProgressRing } from "@/components/home/TileProgressRing";
import { DailyMomentumStrip } from "@/components/home/DailyMomentumStrip";
import { computeDailyMomentumSummary } from "@/lib/home-momentum";
import { computeNextBestAction, computeWeightGoalProgress } from "@/lib/home-next-action";

const HeroWebGLAurora = dynamic(
  () => import("@/components/home/HeroWebGLAurora").then((m) => m.HeroWebGLAurora),
  { ssr: false }
);
import {
  AlertTriangle,
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Droplets,
  Flame,
  FlaskConical,
  Footprints,
  HeartPulse,
  Image as ImageIcon,
  Mic,
  PauseCircle,
  PenLine,
  Pill,
  Play,
  Plus,
  RefreshCw,
  Ruler,
  Scale,
  ScanBarcode,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Utensils,
  Watch,
} from "lucide-react";
import {
  AnthropometricReport,
  BloodPanelEntry,
  BodyMeasurementEntry,
  CustomChallenge,
  DailyEnergyBalance,
  DashboardWidgetId,
  FastingConfig,
  FastingProtocolId,
  MealEntry,
  MealType,
  MedicationReminder,
  ScaleDecoderInsight,
  SpecialMode,
  UserProfile,
  WearableSyncState,
  WeightTrendPoint,
  WorkoutSession,
} from "@/types/vitalpulse";
import type { GoalEvaluationSnapshot } from "@/lib/goals-celebration-engine";
import type { BodyLabSubTab } from "@/components/BodyLabView";
import { EnergyActivityChart } from "@/components/EnergyActivityChart";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { InfoTip } from "@/components/ui/InfoTip";
import { resolveFastingProtocolGlossaryId } from "@/data/glossary-terms";
import { HeroEnergyOrb, LiveTileIcon } from "@/components/ui/LiveMetricVisuals";
import { ImeSafeTextarea } from "@/components/ui/ImeSafeInput";
import { FoodAutocompleteBar } from "@/components/ui/FoodAutocompleteBar";
import {
  AnimatedNumber,
  CelebrationBurst,
  FloatingDeltaBadge,
  SPRING_GENTLE,
  SPRING_PILL,
  SPRING_SNAPPY,
} from "@/components/ui/MotionPrimitives";
import { formatDecimalFr } from "@/lib/decimal-utils";
import {
  computeFastingLiveStatus,
  FASTING_PROTOCOLS,
  formatAllowedDurationFr,
  formatClockHm,
  getActiveFastingOverrideForDate,
  getDefaultActiveMealSlot,
  getFastingMealSlotStatuses,
  getProtocolSpec,
} from "@/lib/fasting-engine";
import {
  buildWeeklyAdherenceStrip,
  clampRingProgress,
  computeWeeklyCalorieBank,
  evaluateSodiumCeilingStatus,
} from "@/lib/ui-progressive";
import { computeBmrDeficitBreakdown } from "@/lib/metabolic-engine";
import { analyzeMealDeterministically } from "@/data/ciqual-reference";
import { getTodayMindsetLesson } from "@/data/mindset-lessons";
import { triggerLightHaptic } from "@/lib/native-bridge";
import { computeDailyGoalHealthStatus } from "@/lib/fw-ai-engine";
import {
  computeDailyMedicationSummary,
  isMedicationTakenOnDate,
} from "@/lib/medication-reminders-engine";
import {
  formatLastSyncRelativeFr,
  isHealthConnectWearableLinked,
  supportsNativeHealthConnect,
} from "@/lib/wearables-bridge";

export type DashboardTabTarget =
  | "dashboard"
  | "scanner"
  | "fridge"
  | "activity"
  | "fasting"
  | "bodylab"
  | "profile"
  | "medical"
  | "fw_ai";

const SPECIAL_MODE_OPTIONS: ReadonlyArray<{
  id: SpecialMode;
  labelFr: string;
  badgeFr: string;
  hintFr: string;
  cls: string;
}> = [
  {
    id: "standard",
    labelFr: "Alimentation équilibrée",
    badgeFr: "Équilibré",
    hintFr: "Répartition équilibrée protéines, glucides et lipides au quotidien.",
    cls: "border-slate-500/30 bg-slate-500/10 text-slate-200",
  },
  {
    id: "ketogenic",
    labelFr: "Alimentation Cétogène (Keto)",
    badgeFr: "Cétogène (Keto)",
    hintFr: "Glucides très bas (~25–35 g/j), priorité aux lipides de qualité et protéines modérées.",
    cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  },
  {
    id: "rebalancing",
    labelFr: "Rééquilibrage alimentaire",
    badgeFr: "Rééquilibrage",
    hintFr: "Déficit doux, satiété élevée et zéro interdit strict.",
    cls: "border-sky-400/35 bg-sky-500/15 text-sky-300",
  },
  {
    id: "high_protein_athlete",
    labelFr: "Sport & Haute Protéine",
    badgeFr: "Sport & Performance",
    hintFr: "Apport protéique renforcé pour la récupération musculaire et la performance.",
    cls: "border-orange-400/35 bg-orange-500/15 text-orange-200",
  },
  {
    id: "glycemic_shield",
    labelFr: "Bouclier glycémique (IG bas)",
    badgeFr: "Bouclier glycémique",
    hintFr: "Priorité aux fibres et glucides à index glycémique modéré.",
    cls: "border-amber-400/35 bg-amber-500/15 text-amber-300",
  },
  {
    id: "cardio_low_sodium",
    labelFr: "Cardio · Pauvre en sodium",
    badgeFr: "Cardio <1500mg Na",
    hintFr: "Protection tensionnelle (< 1 500 mg de sodium/j) et apport en potassium.",
    cls: "border-rose-400/35 bg-rose-500/15 text-rose-300",
  },
  {
    id: "glp1_muscle_guard",
    labelFr: "Protection Musculaire GLP-1",
    badgeFr: "GLP-1 Protection",
    hintFr: "Priorité protéines + hydratation renforcée sous faible appétit.",
    cls: "border-violet-400/35 bg-violet-500/15 text-violet-300",
  },
];

const QUICK_FASTING_PROTOCOLS: FastingProtocolId[] = [
  "12_12",
  "14_10",
  "16_8",
  "18_6",
  "20_4",
  "omad_23_1",
  "5_2",
  "none",
];

export interface DashboardViewProps {
  profile: UserProfile;
  anthro: AnthropometricReport;
  todayBalance: DailyEnergyBalance;
  recentBalances: DailyEnergyBalance[];
  weightTrend: WeightTrendPoint[];
  scaleDecoder: ScaleDecoderInsight | null;
  mealsWithPhotos: MealEntry[];
  rangeDays: 7 | 14 | 30;
  onRangeChange: (days: 7 | 14 | 30) => void;
  onAddWater: (ml: number) => void;
  onQuickLogWeight: (weightKg: number, waistCm?: number) => void;
  onNavigateTab: (tab: DashboardTabTarget, subTab?: BodyLabSubTab) => void;
  onSelectMealToInspect: (mealId: string) => void;
  onSwitchToRealProfile: () => void;
  latestMeasurement?: BodyMeasurementEntry | null;
  latestBloodPanel?: BloodPanelEntry | null;
  photosCount?: number;
  fasting?: FastingConfig;
  enabledWidgets?: DashboardWidgetId[];
  wearable?: WearableSyncState;
  completedMindsetDates?: string[];
  onToggleWidget?: (id: DashboardWidgetId) => void;
  onOpenWearables?: () => void;
  onSyncHealthConnect?: () => Promise<void> | void;
  onOpenBarcode?: () => void;
  onToggleMindsetToday?: () => void;
  onNavigateFasting?: () => void;
  onSetWaterToday?: (ml: number) => void;
  onUpdateProfilePatch?: (patch: Partial<UserProfile>) => void;
  onUpdateFasting?: (next: FastingConfig, alsoSetDefaultProtocol?: FastingProtocolId) => void;
  onUpdateTodaySteps?: (steps: number) => void;
  onNotifySaved?: (messageFr: string) => void;
  challenges?: CustomChallenge[];
  goalEvaluations?: Record<string, GoalEvaluationSnapshot>;
  onOpenGoalsModal?: () => void;
  onToggleChallengeToday?: (id: string) => void;
  medications?: MedicationReminder[];
  onToggleMedicationToday?: (medId: string) => void;
  onSaveMeal?: (meal: MealEntry) => void;
  todayMeals?: MealEntry[];
  onDeleteMeal?: (mealId: string) => void;
  onOpenWrittenMeal?: () => void;
  onOpenPhotoMeal?: () => void;
  onOpenQuickWeight?: () => void;
  onOpenVoiceAutofill?: () => void;
  streakDays?: number;
  streakProtectedToday?: boolean;
  onOpenStreak?: () => void;
  todayWorkouts?: WorkoutSession[];
}

const BENTO_TILE_BASE =
  "vp-card group relative flex min-h-[200px] flex-col justify-between gap-3 rounded-3xl p-4 text-left";

const TILE_QUICK_TONES = {
  amber: "border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25",
  sky: "border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25",
  emerald: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
  cyan: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25",
  orange: "border-orange-400/35 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25",
  rose: "border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25",
} as const;

function TileQuickButton({
  label,
  tone,
  onClick,
  reducedMotion,
}: {
  label: string;
  tone: keyof typeof TILE_QUICK_TONES;
  onClick: () => void;
  reducedMotion: boolean;
}) {
  return (
    <motion.button
      type="button"
      whileTap={reducedMotion ? undefined : { scale: 0.95 }}
      transition={SPRING_SNAPPY}
      onClick={(e) => {
        e.stopPropagation();
        triggerLightHaptic();
        onClick();
      }}
      className={`relative z-10 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border px-2 text-xs font-bold transition ${TILE_QUICK_TONES[tone]}`}
    >
      {label}
    </motion.button>
  );
}

type WrittenEstimatePayload = Omit<
  MealEntry,
  "id" | "createdAt" | "dateKey" | "mealType" | "userNotes" | "plateDiameterCm" | "portionEatenPct" | "revisions"
>;

const MEAL_SLOT_ORDER: ReadonlyArray<{ key: MealType; shortLabel: string; label: string; placeholder: string }> = [
  {
    key: "breakfast",
    shortLabel: "Petit-déj",
    label: "Petit-déjeuner",
    placeholder: "Ex : deux œufs durs et des morceaux de bacon (ou 50g flocons d'avoine, skyr)",
  },
  {
    key: "lunch",
    shortLabel: "Déjeuner",
    label: "Déjeuner",
    placeholder: "Ex : 1 tartine demi gris et 4 tranches de salami à l'ail (ou 150g poulet, riz basmati)",
  },
  {
    key: "snack",
    shortLabel: "Collation",
    label: "Collation",
    placeholder: "Ex : 1 skyr, 1 pomme et 25 g d'amandes",
  },
  {
    key: "dinner",
    shortLabel: "Dîner",
    label: "Dîner",
    placeholder: "Ex : pavé de saumon 150 g, pommes de terre vapeur et haricots verts",
  },
];

const EMPTY_SLOT_TEXTS: Record<MealType, string> = {
  breakfast: "",
  lunch: "",
  snack: "",
  dinner: "",
};

const EMPTY_SLOT_ESTIMATES: Record<MealType, WrittenEstimatePayload | null> = {
  breakfast: null,
  lunch: null,
  snack: null,
  dinner: null,
};

const EMPTY_SLOT_OVERRIDES: Record<MealType, boolean> = {
  breakfast: false,
  lunch: false,
  snack: false,
  dinner: false,
};

type ActiveSheetKind =
  | null
  | "energy"
  | "health_connect"
  | "fasting"
  | "hydration"
  | "steps_watch"
  | "weight_ema"
  | "barcode_meals"
  | "body_blood"
  | "micronutrients"
  | "weekly_bank"
  | "mindset_coach"
  | "widgets_config"
  | "diet_mode"
  | "day_fasting";

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  health_connect: "Santé Connect · Ma montre",
  fasting: "Jeûne & OMAD",
  hydration: "Hydratation",
  steps_watch: "Pas & Montre",
  weight_ema: "Tendance du poids",
  barcode_meals: "Assiettes & Scan",
  body_blood: "Corps & Sang",
  micronutrients: "Micronutriments",
  weekly_bank: "Banque 7 jours",
  mindset_coach: "Leçon du jour",
};

const DEFAULT_FALLBACK_WIDGETS: DashboardWidgetId[] = [
  "weight_ema",
  "hydration",
  "fasting",
  "steps_watch",
];

export function DashboardView({
  profile,
  anthro,
  todayBalance,
  recentBalances,
  weightTrend,
  scaleDecoder,
  mealsWithPhotos,
  rangeDays,
  onRangeChange,
  onAddWater,
  onQuickLogWeight,
  onNavigateTab,
  onSelectMealToInspect,
  onSwitchToRealProfile,
  latestMeasurement = null,
  latestBloodPanel = null,
  photosCount = 0,
  fasting,
  enabledWidgets = DEFAULT_FALLBACK_WIDGETS,
  wearable,
  completedMindsetDates = [],
  onToggleWidget,
  onOpenWearables,
  onSyncHealthConnect,
  onOpenBarcode,
  onToggleMindsetToday,
  onNavigateFasting,
  onSetWaterToday,
  onUpdateProfilePatch,
  onUpdateFasting,
  onUpdateTodaySteps,
  onNotifySaved,
  challenges = [],
  goalEvaluations = {},
  onOpenGoalsModal,
  onToggleChallengeToday,
  medications = [],
  onToggleMedicationToday,
  onSaveMeal,
  todayMeals = [],
  onDeleteMeal,
  onOpenWrittenMeal,
  onOpenPhotoMeal,
  onOpenQuickWeight,
  onOpenVoiceAutofill,
  streakDays = 0,
  streakProtectedToday = false,
  onOpenStreak,
  todayWorkouts = [],
}: DashboardViewProps) {
  const shouldReduceMotion = useReducedMotion();
  const [sheet, setSheet] = useState<ActiveSheetKind>(null);
  const [assietteModalTab, setAssietteModalTab] = useState<"text" | "photo" | "barcode">("text");
  const [writtenDraftsBySlot, setWrittenDraftsBySlot] = useState<Record<MealType, string>>(EMPTY_SLOT_TEXTS);
  const [writtenEstimatesBySlot, setWrittenEstimatesBySlot] = useState<
    Record<MealType, WrittenEstimatePayload | null>
  >(EMPTY_SLOT_ESTIMATES);
  const [writtenEstimateSourceBySlot, setWrittenEstimateSourceBySlot] =
    useState<Record<MealType, string>>(EMPTY_SLOT_TEXTS);
  const [overrideFastedSlots, setOverrideFastedSlots] =
    useState<Record<MealType, boolean>>(EMPTY_SLOT_OVERRIDES);
  const [writtenMealType, setWrittenMealType] = useState<MealType>(() =>
    getDefaultActiveMealSlot(fasting, profile.preferredFasting)
  );
  const [writtenLoadingSlot, setWrittenLoadingSlot] = useState<MealType | null>(null);
  const [writtenError, setWrittenError] = useState<string | null>(null);
  const [writtenSavedBanner, setWrittenSavedBanner] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [waterGoalDraft, setWaterGoalDraft] = useState<string>(
    String(profile.dailyWaterGoalMl ?? anthro.targets.waterMl)
  );
  const [stepGoalDraft, setStepGoalDraft] = useState<string>(String(profile.dailyStepGoal));
  const [todayStepsDraft, setTodayStepsDraft] = useState<string>(String(todayBalance.rawSteps));
  const [calorieGoalDraft, setCalorieGoalDraft] = useState<string>(
    String(profile.dailyCalorieGoalOverride ?? anthro.targetIntakeKcal)
  );
  const [sheetFeedback, setSheetFeedback] = useState<string | null>(null);
  const [waterSplashTick, setWaterSplashTick] = useState(0);
  const [dayFastingScope, setDayFastingScope] = useState<"today" | "default">("today");
  const [hcRefreshing, setHcRefreshing] = useState(false);
  const [hoveredTileId, setHoveredTileId] = useState<string | null>(null);
  const homeRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = homeRootRef.current;
    if (!root || shouldReduceMotion) return;
    const targets = root.querySelectorAll("[data-home-reveal]");
    if (!targets.length) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        targets,
        { opacity: 0, y: 14, scale: 0.975 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.48,
          stagger: 0.045,
          ease: "power3.out",
          clearProps: "transform,opacity",
        }
      );
    }, root);
    return () => ctx.revert();
  }, [shouldReduceMotion]);

  async function handleRefreshHealthConnect() {
    triggerLightHaptic();
    if (onSyncHealthConnect && supportsNativeHealthConnect()) {
      setHcRefreshing(true);
      try {
        await onSyncHealthConnect();
      } finally {
        setHcRefreshing(false);
      }
      return;
    }
    setSheet(null);
    onOpenWearables?.();
  }

  useEffect(() => {
    if (sheet !== "hydration") {
      setWaterGoalDraft(String(profile.dailyWaterGoalMl ?? anthro.targets.waterMl));
    }
  }, [profile.dailyWaterGoalMl, anthro.targets.waterMl, sheet]);

  useEffect(() => {
    if (sheet !== "steps_watch") {
      setStepGoalDraft(String(profile.dailyStepGoal));
    }
  }, [profile.dailyStepGoal, sheet]);

  useEffect(() => {
    if (sheet !== "steps_watch") {
      setTodayStepsDraft(String(todayBalance.rawSteps));
    }
  }, [todayBalance.rawSteps, sheet]);

  useEffect(() => {
    if (sheet !== "energy") {
      setCalorieGoalDraft(String(profile.dailyCalorieGoalOverride ?? anthro.targetIntakeKcal));
    }
  }, [profile.dailyCalorieGoalOverride, anthro.targetIntakeKcal, sheet]);

  const fastingSlotStatuses = useMemo(
    () => getFastingMealSlotStatuses(fasting, profile.preferredFasting),
    [fasting, profile.preferredFasting]
  );

  const todayMealsBySlot = useMemo(() => {
    const grouped: Record<MealType, MealEntry[]> = {
      breakfast: [],
      lunch: [],
      snack: [],
      dinner: [],
    };
    for (const m of todayMeals) {
      if (grouped[m.mealType]) {
        grouped[m.mealType].push(m);
      }
    }
    return grouped;
  }, [todayMeals]);

  useEffect(() => {
    if (!sheet) {
      setSheetFeedback(null);
      setWrittenError(null);
      setWrittenSavedBanner(null);
    } else if (sheet === "barcode_meals") {
      setAssietteModalTab("text");
    }
  }, [sheet]);

  async function computeWrittenEstimateForSlot(
    slot: MealType,
    customText?: string
  ): Promise<WrittenEstimatePayload | null> {
    const notes = (customText ?? writtenDraftsBySlot[slot]).trim();
    if (!notes) {
      setWrittenError("Écrivez ce que vous avez mangé sur ce créneau (ex : 1 tartine demi gris et 4 tranches de salami à l'ail).");
      return null;
    }
    setWrittenLoadingSlot(slot);
    setWrittenError(null);
    setWrittenSavedBanner(null);
    const payload = {
      entryMode: "text",
      userNotes: notes,
      mealType: slot,
      plateDiameterCm: 26,
      portionEatenPct: 100,
      specialMode: profile.specialMode,
      primaryGoal: profile.primaryGoal,
      allowVisionAi: false,
    };
    let result: WrittenEstimatePayload;
    try {
      const res = await fetch("/api/analyze-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      result = (await res.json()) as WrittenEstimatePayload;
    } catch {
      result = analyzeMealDeterministically({
        userNotes: notes,
        mealType: slot,
        plateDiameterCm: 26,
        portionEatenPct: 100,
      });
    } finally {
      setWrittenLoadingSlot(null);
    }
    setWrittenEstimatesBySlot((prev) => ({ ...prev, [slot]: result }));
    setWrittenEstimateSourceBySlot((prev) => ({ ...prev, [slot]: notes }));
    return result;
  }

  async function saveWrittenMealForSlot(slot: MealType, customText?: string) {
    const notes = (customText ?? writtenDraftsBySlot[slot]).trim();
    if (!notes) {
      setWrittenError("Écrivez ce que vous avez mangé avant d'enregistrer.");
      return;
    }
    const existingEst =
      writtenEstimateSourceBySlot[slot] === notes ? writtenEstimatesBySlot[slot] : null;
    const est = existingEst ?? (await computeWrittenEstimateForSlot(slot, notes));
    if (!est) return;

    onSaveMeal?.({
      id: `meal-txt-${Date.now()}`,
      createdAt: new Date().toISOString(),
      dateKey: todayBalance.dateKey,
      mealType: slot,
      userNotes: notes,
      plateDiameterCm: 26,
      portionEatenPct: 100,
      ...est,
      revisions: [],
    });

    const slotLabel =
      MEAL_SLOT_ORDER.find((s) => s.key === slot)?.label ?? slot;
    setWrittenDraftsBySlot((prev) => ({ ...prev, [slot]: "" }));
    setWrittenEstimatesBySlot((prev) => ({ ...prev, [slot]: null }));
    setWrittenEstimateSourceBySlot((prev) => ({ ...prev, [slot]: "" }));
    setWrittenError(null);
    triggerLightHaptic();
    setWrittenSavedBanner(
      `Enregistré dans ${slotLabel} : ${est.dishTitle} (~${est.caloriesCentral} kcal). Cliquez sur un autre repas ou sur Terminé.`
    );
  }

  function finishSaveAndReturnHome(messageFr: string) {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSheetFeedback(messageFr);
    setSheet(null);
    onNotifySaved?.(messageFr);
  }

  useEffect(() => {
    if (!fasting || fasting.protocolId === "none") return;
    // Mettre en pause le ticker 1 Hz pendant la saisie dans un DetailSheet pour protéger la composition IME/accents
    if (sheet !== null && sheet !== "fasting") return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [fasting, sheet]);

  const weeklyStrip = useMemo(
    () => buildWeeklyAdherenceStrip(recentBalances),
    [recentBalances]
  );

  const weeklyBank = useMemo(
    () => computeWeeklyCalorieBank(recentBalances),
    [recentBalances]
  );

  const fastingLive = useMemo(
    () => (fasting ? computeFastingLiveStatus(fasting, nowMs) : null),
    [fasting, nowMs]
  );

  const dietBadge = useMemo(() => {
    const matched = SPECIAL_MODE_OPTIONS.find((opt) => opt.id === profile.specialMode);
    if (matched && profile.specialMode !== "standard") {
      return { label: matched.badgeFr, cls: matched.cls };
    }
    if (profile.primaryGoal === "athletic_performance") {
      return { label: "Sport & Performance", cls: "border-orange-400/35 bg-orange-500/15 text-orange-200" };
    }
    if (profile.primaryGoal === "muscle_gain") {
      return { label: "Prise de masse propre", cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200" };
    }
    if (profile.primaryGoal === "rebalancing") {
      return { label: "Rééquilibrage", cls: "border-sky-400/35 bg-sky-500/15 text-sky-300" };
    }
    return {
      label: "Équilibré",
      cls: "border-slate-500/30 bg-slate-500/10 text-slate-200",
    };
  }, [profile.primaryGoal, profile.specialMode]);

  const activeDayOverride = useMemo(
    () => getActiveFastingOverrideForDate(fasting, todayBalance.dateKey),
    [fasting, todayBalance.dateKey]
  );

  const isDayOffToday = activeDayOverride?.mode === "day_off";

  const dayFastingBadge = useMemo(() => {
    if (isDayOffToday) {
      return {
        label: "Journée Off",
        cls: "border-amber-400/45 bg-amber-500/15 text-amber-200",
      };
    }
    if (activeDayOverride?.mode === "protocol" && activeDayOverride.protocolId) {
      if (activeDayOverride.protocolId === "none") {
        return {
          label: "Pause auj.",
          cls: "border-amber-400/40 bg-amber-500/15 text-amber-200",
        };
      }
      return {
        label: `Jeûne ${getProtocolSpec(activeDayOverride.protocolId).badge} · auj.`,
        cls: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
      };
    }
    const baseProto = fasting?.protocolId ?? profile.preferredFasting ?? "none";
    if (baseProto === "none") {
      return {
        label: "Sans jeûne",
        cls: "border-slate-500/30 bg-slate-500/10 text-slate-300",
      };
    }
    return {
      label: `Jeûne ${getProtocolSpec(baseProto).badge}`,
      cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    };
  }, [activeDayOverride, fasting?.protocolId, isDayOffToday, profile.preferredFasting]);

  const todayLesson = useMemo(
    () => getTodayMindsetLesson(todayBalance.dateKey),
    [todayBalance.dateKey]
  );
  const lessonDoneToday = completedMindsetDates.includes(todayBalance.dateKey);

  const sodiumStatus = evaluateSodiumCeilingStatus(
    todayBalance.macros.sodiumMg,
    anthro.targets.sodiumMaxMg
  );

  const activeBurnedKcal = todayBalance.netStepsKcal + todayBalance.netWorkoutsKcal;
  const bmrBreakdown = useMemo(
    () =>
      computeBmrDeficitBreakdown({
        bmrKcal: anthro.bmrKcal,
        totalExpenditureKcal: todayBalance.totalExpenditureKcal,
        intakeKcal: todayBalance.intakeKcal,
      }),
    [anthro.bmrKcal, todayBalance.intakeKcal, todayBalance.totalExpenditureKcal]
  );
  const visibleWidgets =
    enabledWidgets.length > 0 ? enabledWidgets : DEFAULT_FALLBACK_WIDGETS;
  const displayedWidgets = visibleWidgets;
  const hasHealthConnectTile = displayedWidgets.includes("health_connect");
  const standardTiles = displayedWidgets.filter(
    (id) => id !== "health_connect" && !(id === "steps_watch" && hasHealthConnectTile)
  );
  const oddTrailingTileId = (() => {
    const gridTiles = standardTiles.filter((id) => id !== "mindset_coach");
    return gridTiles.length % 2 === 1 ? gridTiles[gridTiles.length - 1] : null;
  })();
  const homePriority: "weight" | "nutrition" | "activity" =
    profile.homePriority ??
    (profile.primaryGoal === "athletic_performance" || profile.primaryGoal === "muscle_gain"
      ? "activity"
      : "weight");

  const latestWeightPoint =
    weightTrend.length > 0 ? weightTrend[weightTrend.length - 1] : null;
  const previousWeightDeltaKg =
    weightTrend.length >= 2 && latestWeightPoint
      ? +(latestWeightPoint.emaWeightKg - weightTrend[Math.max(0, weightTrend.length - 7)].emaWeightKg).toFixed(2)
      : null;

  const showFastingBanner = Boolean(
    isDayOffToday ||
      (fasting &&
        fasting.protocolId !== "none" &&
        fastingLive &&
        fastingLive.mode !== "idle")
  );
  const showGoalsBlock = Boolean(onOpenGoalsModal) || challenges.length > 0;

  const hasSafetyFlags =
    Boolean(latestBloodPanel?.analysis.criticalFlags?.length) ||
    Boolean(latestBloodPanel?.analysis.renalProteinGuardTriggered) ||
    anthro.safetyFloorApplied;

  const avgStats = useMemo(() => {
    const calDays = recentBalances.filter((b) => b.intakeKcal > 0);
    const stepDays = recentBalances.filter((b) => b.rawSteps > 0);
    const splitAvg = (
      arr: DailyEnergyBalance[],
      fn: (b: DailyEnergyBalance) => number
    ) => {
      if (arr.length === 0) return { prev: null as number | null, curr: null as number | null };
      if (arr.length === 1) {
        return { prev: null as number | null, curr: Math.round(fn(arr[0])) };
      }
      const half = Math.floor(arr.length / 2);
      const prevPeriod = arr.slice(0, half);
      const currPeriod = arr.slice(half);
      const avg = (list: DailyEnergyBalance[]) =>
        Math.round(list.reduce((s, b) => s + fn(b), 0) / list.length);
      return { prev: avg(prevPeriod), curr: avg(currPeriod) };
    };
    const cal = splitAvg(calDays, (b) => b.intakeKcal);
    const steps = splitAvg(stepDays, (b) => b.rawSteps);
    return {
      avgCalPrev: cal.prev,
      avgCalCurr: cal.curr,
      avgStepsPrev: steps.prev,
      avgStepsCurr: steps.curr,
    };
  }, [recentBalances]);

  function openSheet(next: ActiveSheetKind) {
    triggerLightHaptic();
    setSheetFeedback(null);
    if (next === "hydration") {
      setWaterGoalDraft(String(profile.dailyWaterGoalMl ?? anthro.targets.waterMl));
    } else if (next === "steps_watch") {
      setStepGoalDraft(String(profile.dailyStepGoal));
      setTodayStepsDraft(String(todayBalance.rawSteps));
    } else if (next === "energy") {
      setCalorieGoalDraft(String(profile.dailyCalorieGoalOverride ?? anthro.targetIntakeKcal));
    } else if (next === "barcode_meals") {
      setWrittenError(null);
      setWrittenSavedBanner(null);
      setAssietteModalTab("text");
      const curStatus = fastingSlotStatuses[writtenMealType];
      const hasActivityInCurrent =
        writtenDraftsBySlot[writtenMealType].trim().length > 0 ||
        todayMealsBySlot[writtenMealType].length > 0 ||
        overrideFastedSlots[writtenMealType];
      if (curStatus.isFastedSlot && !hasActivityInCurrent) {
        setWrittenMealType(getDefaultActiveMealSlot(fasting, profile.preferredFasting));
      }
    }
    setSheet(next);
  }

  const dailyGoalHealth = computeDailyGoalHealthStatus({
    intakeKcal: todayBalance.intakeKcal,
    targetIntakeKcal: todayBalance.targetIntakeKcal,
    proteinG: todayBalance.macros.proteinG,
    targetProteinG: anthro.targets.proteinG,
    waterMl: todayBalance.waterMl,
    targetWaterMl: anthro.targets.waterMl,
    rawSteps: todayBalance.rawSteps,
    dailyStepGoal: profile.dailyStepGoal,
    workoutMinutes: todayBalance.workoutMinutes,
  });

  const hasFastingTile = standardTiles.includes("fasting");
  const fastingRingRatio = isDayOffToday
    ? null
    : fastingLive && (fastingLive.mode === "fasting" || fastingLive.mode === "eating_window")
      ? fastingLive.progress
      : 0;
  const waterRatio = clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl);
  const stepsRatio = clampRingProgress(todayBalance.rawSteps, profile.dailyStepGoal);
  const weightRatio = computeWeightGoalProgress(
    weightTrend.length > 0 ? weightTrend[0].rawWeightKg : profile.weightKg,
    profile.weightKg,
    profile.targetWeightKg
  );
  const fiberRatio = clampRingProgress(todayBalance.macros.fiberG, anthro.targets.fiberG);
  const mealsRatio =
    todayBalance.mealsCount === 0
      ? 0
      : clampRingProgress(todayBalance.intakeKcal, todayBalance.targetIntakeKcal);

  const nextAction = computeNextBestAction({
    hour: new Date(nowMs).getHours(),
    mealsCount: todayBalance.mealsCount,
    waterMl: todayBalance.waterMl,
    waterTargetMl: anthro.targets.waterMl,
    steps: todayBalance.rawSteps,
    stepGoal: profile.dailyStepGoal,
    weighedToday: latestWeightPoint?.dateKey === todayBalance.dateKey,
    homePriority,
    isFastingNow: !isDayOffToday && fastingLive?.mode === "fasting",
    streakDays,
    streakProtectedToday,
    coachOnTrack: dailyGoalHealth.status === "on_track",
  });

  const momentumSummary = computeDailyMomentumSummary({
    waterMl: todayBalance.waterMl,
    waterTargetMl: anthro.targets.waterMl,
    rawSteps: todayBalance.rawSteps,
    stepGoal: profile.dailyStepGoal,
    mealsCount: todayBalance.mealsCount,
    proteinG: todayBalance.macros.proteinG,
    proteinTargetG: anthro.targets.proteinG,
    fastingActive: !isDayOffToday && Boolean(fasting && fasting.protocolId !== "none"),
    fastingProgress: fastingLive?.progress ?? 0,
    streakProtectedToday,
  });

  function runNextAction() {
    triggerLightHaptic();
    switch (nextAction.kind) {
      case "weight":
        if (onOpenQuickWeight) onOpenQuickWeight();
        else openSheet("weight_ema");
        break;
      case "meal":
        openSheet("barcode_meals");
        break;
      case "water":
        setWaterSplashTick((t) => t + 1);
        onAddWater(250);
        break;
      case "walk":
        onNavigateTab("activity");
        break;
      default:
        onNavigateTab("fw_ai");
    }
  }

  const todayTimeline = [
    ...todayMeals.map((m) => ({
      id: `meal-${m.id}`,
      kind: "meal" as const,
      sortKey: m.createdAt,
      timeHm: formatClockHm(Date.parse(m.createdAt)),
      titleFr: m.dishTitle || "Repas",
      detailFr: `${m.caloriesCentral} kcal · ${Math.round(m.macros.proteinG)} g protéines`,
    })),
    ...todayWorkouts.map((w) => ({
      id: `wo-${w.id}`,
      kind: "workout" as const,
      sortKey: w.startedAt,
      timeHm: formatClockHm(Date.parse(w.startedAt)),
      titleFr: w.title,
      detailFr: `${w.durationMinutes} min · ${w.netCaloriesBurned} kcal`,
    })),
  ]
    .filter((item) => Number.isFinite(Date.parse(item.sortKey)))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .slice(-8);

  return (
    <Home3DRegistryProvider
      paused={sheet !== null}
      reducedMotion={Boolean(shouldReduceMotion)}
    >
    <div
      ref={homeRootRef}
      className="min-[1440px]:grid min-[1440px]:grid-cols-[minmax(0,1fr)_340px] min-[1440px]:items-start min-[1440px]:gap-6"
    >
      <div className="min-w-0 space-y-4">
      {/* Bannière Mode Démo discrète */}
      {profile.isDemoProfile && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              <strong>Mode Démo actif</strong> · Exemples biologiques et repas préchargés.
            </span>
          </div>
          <button
            type="button"
            onClick={onSwitchToRealProfile}
            className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-amber-300"
          >
            Créer mon vrai profil
          </button>
        </div>
      )}

      {/* Alerte clinique permanente si biomarqueur critique / KDIGO / plancher calorique */}
      {hasSafetyFlags && (
        <div className="rounded-2xl border border-rose-400/45 bg-rose-500/15 px-4 py-3 text-xs text-rose-100">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {latestBloodPanel?.analysis.criticalFlags?.map((flag, i) => (
                  <p key={i} className="font-bold">
                    {flag}
                  </p>
                ))}
                {latestBloodPanel?.analysis.renalProteinGuardTriggered && (
                  <p className="font-semibold">
                    Garde rénale KDIGO active : vérifiez votre apport protéique avec votre médecin avant de viser une cible élevée.
                  </p>
                )}
                {anthro.safetyFloorApplied && (
                  <p>
                    Plancher calorique clinique actif ({anthro.targetIntakeKcal} kcal/j minimum pour préserver votre métabolisme).
                  </p>
                )}
              </div>
            </div>
            {latestBloodPanel && (
              <button
                type="button"
                onClick={() => onNavigateTab("bodylab", "blood")}
                className="rounded-full border border-rose-300/40 px-3 py-1 text-[11px] font-bold text-rose-100 hover:bg-rose-500/20"
              >
                Voir bilan sanguin →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bandeau supérieur minimal + pastilles cliquables Mode & Jeûne du jour */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="truncate text-sm font-medium text-slate-400">
            Bonjour <strong className="text-[var(--vp-text)]">{profile.name}</strong>
          </p>

          <div className="flex max-w-full flex-wrap items-center gap-2">
            {onOpenVoiceAutofill && (
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onOpenVoiceAutofill();
                }}
                aria-label="Ouvrir le Journal Vocal IA"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border-2 border-cyan-400/55 bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-[var(--vp-text)] shadow-sm transition hover:border-cyan-300 active:scale-[0.98]"
              >
                <Mic className="h-4 w-4 shrink-0 text-cyan-300" />
                <span className="whitespace-nowrap">Vocal IA</span>
                <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black text-amber-200">
                  FW+
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab("fw_ai")}
              aria-label="Ouvrir Coach FW AI"
              title={dailyGoalHealth.reasonFr}
              className="hidden min-h-[44px] items-center gap-2.5 rounded-2xl border-2 border-emerald-400/65 bg-gradient-to-r from-emerald-500/25 via-emerald-500/15 to-cyan-500/20 px-4 py-2 text-sm font-extrabold tracking-tight text-[var(--vp-text)] shadow-md shadow-emerald-500/15 transition hover:border-emerald-300 hover:from-emerald-500/35 active:scale-[0.98] lg:inline-flex"
            >
              <img
                src="/brand/fw-logo-new.png"
                alt=""
                className="h-6 w-auto shrink-0 object-contain drop-shadow-[0_1px_5px_rgba(16,185,129,0.35)]"
              />
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-300" />
              <span className="whitespace-nowrap">Coach FW AI</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  dailyGoalHealth.status === "on_track"
                    ? "bg-emerald-500/20 text-emerald-200"
                    : "bg-rose-500/20 text-rose-200"
                }`}
              >
                {dailyGoalHealth.status === "on_track" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">
                  {dailyGoalHealth.status === "on_track" ? "En bonne voie" : "À surveiller"}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => openSheet("widgets_config")}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-500/25 bg-slate-500/10 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-emerald-400/40"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
              Widgets ({visibleWidgets.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openSheet("diet_mode")}
              aria-label={`Changer le mode d'alimentation (${dietBadge.label})`}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold transition hover:brightness-110 active:scale-[0.98] ${dietBadge.cls}`}
            >
              <span>{dietBadge.label}</span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </button>

            <button
              type="button"
              onClick={() => {
                setDayFastingScope("today");
                openSheet("day_fasting");
              }}
              aria-label={`Changer le jeûne ou passer en journée off (${dayFastingBadge.label})`}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold transition hover:brightness-110 active:scale-[0.98] ${dayFastingBadge.cls}`}
            >
              {isDayOffToday && <PauseCircle className="h-3 w-3 shrink-0" />}
              <span>{dayFastingBadge.label}</span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </button>
          </div>

          {onUpdateProfilePatch && (
            <div
              role="group"
              aria-label="Priorité de l'accueil"
              className="inline-flex rounded-full border border-slate-500/25 bg-slate-500/10 p-0.5 text-[11px] font-bold"
            >
              {(
                [
                  { id: "weight", label: "Poids" },
                  { id: "nutrition", label: "Nutrition" },
                  { id: "activity", label: "Activité" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    onUpdateProfilePatch({ homePriority: opt.id });
                  }}
                  className={`relative rounded-full px-2.5 py-1 transition ${
                    homePriority === opt.id
                      ? "text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {homePriority === opt.id && (
                    <motion.span
                      layoutId="home-priority-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-emerald-500"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* #0 PROCHAINE ÉTAPE : 1 seule action recommandée (coach qui guide) */}
      <section
        data-home-reveal="1"
        data-testid="home-next-action"
        className={`vp-card relative overflow-hidden rounded-3xl p-4 sm:p-5 ${
          nextAction.allGood ? "border-emerald-400/40" : "border-orange-400/30"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            onOpenStreak?.();
          }}
          className="flex max-w-full items-center gap-1.5 text-left text-xs font-semibold text-slate-200 hover:text-white"
        >
          <Flame
            className={`h-4 w-4 shrink-0 ${
              streakProtectedToday ? "fill-current text-orange-400" : "text-orange-300"
            }`}
          />
          <span className="truncate">{nextAction.introFr}</span>
        </button>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              {nextAction.allGood ? "Bravo" : "Prochaine étape"}
            </p>
            <p className="mt-0.5 font-display text-xl font-extrabold leading-tight text-white sm:text-2xl">
              {nextAction.titleFr}
            </p>
            <p className="mt-1 text-sm text-slate-300">{nextAction.detailFr}</p>
            {nextAction.rewardFr && (
              <span className="mt-2 inline-flex items-center rounded-full border border-orange-400/40 bg-orange-500/15 px-2.5 py-0.5 text-xs font-bold text-orange-200">
                {nextAction.rewardFr}
              </span>
            )}
          </div>
          <motion.button
            type="button"
            data-testid="home-next-action-cta"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
            transition={SPRING_SNAPPY}
            onClick={runNextAction}
            className="vp-shimmer-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/25 hover:bg-emerald-400 sm:w-auto"
          >
            {nextAction.kind === "water" ? (
              <Droplets className="h-4 w-4" />
            ) : nextAction.kind === "meal" ? (
              <Utensils className="h-4 w-4" />
            ) : nextAction.kind === "weight" ? (
              <Scale className="h-4 w-4" />
            ) : nextAction.kind === "walk" ? (
              <Footprints className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {nextAction.ctaFr}
          </motion.button>
        </div>
      </section>

      {/* #0.5 RYTHME DU JOUR (Score bienveillant 4 piliers) */}
      <DailyMomentumStrip
        summary={momentumSummary}
        reducedMotion={Boolean(shouldReduceMotion)}
        onSelectPillar={(pillarId) => {
          if (pillarId === "hydration") openSheet("hydration");
          else if (pillarId === "steps") openSheet("steps_watch");
          else if (pillarId === "meals") openSheet("energy");
          else if (onNavigateFasting) onNavigateFasting();
          else onNavigateTab("fasting");
        }}
      />

      {/* #1 HERO ADAPTATIF SELON PRIORITÉ CHOISIE (Poids / Nutrition / Activité) */}
      <AnimatePresence mode="wait" initial={false}>
      {homePriority === "weight" && (
        <motion.section
          key="hero-weight"
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="vp-card-accent relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-4"
        >
          <HeroWebGLAurora
            status={dailyGoalHealth.status}
            reducedMotion={Boolean(shouldReduceMotion)}
          />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Suivi du poids · Priorité
              </p>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-display text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                  {formatDecimalFr(profile.weightKg)} kg
                </span>
                {previousWeightDeltaKg !== null && (
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                      previousWeightDeltaKg <= 0
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                        : "border-amber-400/35 bg-amber-500/15 text-amber-200"
                    }`}
                  >
                    Tendance 7j : {previousWeightDeltaKg > 0 ? "+" : ""}
                    {formatDecimalFr(previousWeightDeltaKg)} kg
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Objectif : <strong className="text-white">{formatDecimalFr(profile.targetWeightKg)} kg</strong>
                {latestWeightPoint?.dateKey ? ` · Dernière mesure (${latestWeightPoint.dateKey})` : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                if (onOpenQuickWeight) onOpenQuickWeight();
                else openSheet("weight_ema");
              }}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md hover:bg-emerald-400"
            >
              <Scale className="h-4 w-4" />
              Ajouter mon poids
            </button>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => openSheet("energy")}
              className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3 text-left hover:border-emerald-400/40"
            >
              <p className="text-[11px] text-slate-400">Nutrition du jour</p>
              <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                {todayBalance.mealsCount === 0
                  ? "Ajoute ton 1er repas →"
                  : `${todayBalance.intakeKcal} / ${todayBalance.targetIntakeKcal} kcal`}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("activity")}
              className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3 text-left hover:border-emerald-400/40"
            >
              <p className="text-[11px] text-slate-400">Activité du jour</p>
              <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                {todayBalance.rawSteps.toLocaleString("fr-FR")} pas · {todayBalance.workoutMinutes} min
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("bodylab")}
              className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3 text-left hover:border-emerald-400/40 flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] text-slate-400">Tendances &amp; bilans</p>
                <p className="mt-0.5 text-xs font-bold text-emerald-300">Courbe &amp; progrès →</p>
              </div>
              <ChevronRight className="h-4 w-4 text-emerald-300 shrink-0" />
            </button>
          </div>
        </motion.section>
      )}

      {homePriority === "activity" && (
        <motion.section
          key="hero-activity"
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="vp-card-accent relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-4"
        >
          <HeroWebGLAurora
            status={dailyGoalHealth.status}
            reducedMotion={Boolean(shouldReduceMotion)}
          />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Activité &amp; Mouvement · Priorité
              </p>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="font-display text-3xl font-extrabold text-white tabular-nums">
                  {todayBalance.rawSteps.toLocaleString("fr-FR")} pas
                </span>
                <span className="text-xs font-bold text-emerald-300 tabular-nums">
                  {todayBalance.workoutMinutes} min séance
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Objectif quotidien : {profile.dailyStepGoal.toLocaleString("fr-FR")} pas · Dépense active estimée +{activeBurnedKcal} kcal
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab("activity")}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md hover:bg-emerald-400"
            >
              <Play className="h-4 w-4 fill-current" />
              Lancer une séance
            </button>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => (onOpenQuickWeight ? onOpenQuickWeight() : openSheet("weight_ema"))}
              className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3 text-left hover:border-emerald-400/40"
            >
              <p className="text-[11px] text-slate-400">Dernier poids</p>
              <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                {formatDecimalFr(profile.weightKg)} kg
              </p>
            </button>
            <button
              type="button"
              onClick={() => openSheet("energy")}
              className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3 text-left hover:border-emerald-400/40"
            >
              <p className="text-[11px] text-slate-400">Nutrition</p>
              <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                {todayBalance.mealsCount === 0
                  ? "Ajoute ton 1er repas →"
                  : `${todayBalance.intakeKcal} kcal`}
              </p>
            </button>
          </div>
        </motion.section>
      )}

      {homePriority === "nutrition" && (
      <motion.section
        key="hero-nutrition"
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        <button
          type="button"
          onClick={() => openSheet("energy")}
          className="vp-card-accent group relative overflow-hidden w-full rounded-3xl p-4 sm:p-5 text-left transition hover:border-emerald-400/50 active:scale-[0.995]"
        >
          <HeroWebGLAurora
            status={dailyGoalHealth.status}
            reducedMotion={Boolean(shouldReduceMotion)}
          />
          <div className="relative z-10 flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
            <HeroEnergyOrb
              consumedKcal={todayBalance.intakeKcal}
              targetKcal={todayBalance.targetIntakeKcal}
              burnedKcal={activeBurnedKcal}
              size={162}
            />

            <div className="w-full flex-1 space-y-3.5">
              <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
                <div>
                  <p className="text-[11px] text-slate-400">Mangé</p>
                  <p className="font-display text-base sm:text-lg font-extrabold text-white tabular-nums">
                    {todayBalance.mealsCount === 0 ? (
                      <span className="text-xs font-bold text-slate-300">À venir</span>
                    ) : (
                      <>
                        <AnimatedNumber value={todayBalance.intakeKcal} />{" "}
                        <span className="text-[10px] font-normal text-slate-400">kcal</span>
                      </>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Dépense estimée</p>
                  <p className="font-display text-base sm:text-lg font-extrabold text-emerald-300 tabular-nums">
                    <AnimatedNumber value={todayBalance.totalExpenditureKcal} />{" "}
                    <span className="text-[10px] font-normal text-slate-400">kcal/j</span>
                  </p>
                  <p className="text-[9px] text-slate-400 leading-none">
                    jour complet
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Objectif</p>
                  <p className="font-display text-base sm:text-lg font-extrabold text-cyan-300 tabular-nums">
                    {todayBalance.targetIntakeKcal}{" "}
                    <span className="text-[10px] font-normal text-slate-400">kcal</span>
                  </p>
                </div>
              </div>

              {/* 3 Barres Macro GPU scaleX */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    label: "Protéines",
                    val: todayBalance.macros.proteinG,
                    target: anthro.targets.proteinG,
                    color: "bg-emerald-400",
                  },
                  {
                    label: "Glucides",
                    val: todayBalance.macros.carbsG,
                    target: anthro.targets.carbsG,
                    color: "bg-cyan-400",
                  },
                  {
                    label: "Lipides",
                    val: todayBalance.macros.fatG,
                    target: anthro.targets.fatG,
                    color: "bg-amber-400",
                  },
                ].map((macro) => {
                  const pct = clampRingProgress(macro.val, macro.target);
                  return (
                    <div key={macro.label}>
                      <div className="flex justify-between text-[11px] tabular-nums">
                        <span className="text-slate-400">{macro.label}</span>
                        <span className="font-bold text-white">{Math.round(macro.val)} g</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                        <div
                          className={`vp-gpu-bar h-full w-full rounded-full ${macro.color}`}
                          style={{ transform: `scaleX(${Math.max(0.04, pct)})` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span>
                    {todayBalance.mealsCount === 0
                      ? "Ton 1er repas t'attend"
                      : `${todayBalance.mealsCount} repas`}
                  </span>
                  {todayBalance.sportRefuelKcal > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/35 bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-200">
                      +{todayBalance.sportRefuelKcal} sport
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300 group-hover:translate-x-0.5 transition">
                  Détails &amp; courbes
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </div>
        </button>
      </motion.section>
      )}
      </AnimatePresence>

      {/* #3 BANDEAU JEÛNE COMPACT (1 ligne · Journée Off ou chrono en direct) */}
      {showFastingBanner && !hasFastingTile && isDayOffToday && (
        <button
          type="button"
          onClick={() => {
            setDayFastingScope("today");
            openSheet("day_fasting");
          }}
          className="w-full flex items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-left transition hover:border-amber-400/70"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
              OFF
            </span>
            <span className="truncate text-xs font-bold text-white">
              Journée Off · Pause aujourd&apos;hui · Reprise auto demain
            </span>
          </div>
          <span className="shrink-0 text-[11px] font-bold text-amber-300">Changer →</span>
        </button>
      )}
      {showFastingBanner && !hasFastingTile && !isDayOffToday && fasting && fasting.protocolId !== "none" && fastingLive && (
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            if (onNavigateFasting) onNavigateFasting();
            else onNavigateTab("fasting");
          }}
          className={`w-full flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition ${
            fastingLive.mode === "eating_window"
              ? "border-emerald-400/45 bg-emerald-500/12"
              : fastingLive.mode === "fasting"
                ? "border-amber-400/40 bg-amber-500/10"
                : "border-cyan-400/35 bg-cyan-500/10"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                fastingLive.mode === "eating_window"
                  ? "bg-emerald-400/20 text-emerald-200"
                  : fastingLive.mode === "fasting"
                    ? "bg-amber-400/20 text-amber-200"
                    : "bg-cyan-400/20 text-cyan-200"
              }`}
            >
              {fastingLive.protocol.badge}
            </span>
            <span className="truncate text-xs font-bold text-white tabular-nums">
              {fastingLive.mode === "eating_window"
                ? `Repas ouvert · ${fastingLive.countdownHms}`
                : fastingLive.mode === "fasting"
                  ? `Jeûne · ${fastingLive.countdownHms}`
                  : fastingLive.mode === "scheduled"
                    ? `Jeûne dans ${fastingLive.countdownHms}`
                    : "Minuteur prêt"}
            </span>
          </div>
          <span className="shrink-0 text-[11px] font-bold text-emerald-300">Chrono →</span>
        </button>
      )}

      {/* #4 OBJECTIFS COMPACTS EN 1 LIGNE (Divulgation progressive via Détails →) */}
      {showGoalsBlock && (() => {
        const activeGoals = challenges.filter((c) => c.active);
        const reachedTodayCount = activeGoals.filter(
          (c) => goalEvaluations[c.id]?.reachedToday
        ).length;
        const avgPct =
          activeGoals.length > 0
            ? Math.round(
                activeGoals.reduce(
                  (sum, g) => sum + (goalEvaluations[g.id]?.progressPct ?? 0),
                  0
                ) / activeGoals.length
              )
            : 0;

        return (
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              onOpenGoalsModal?.();
            }}
            className="vp-card w-full flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs hover:border-emerald-400/45 transition"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
              <span className="font-extrabold text-white shrink-0">Objectifs</span>
              {activeGoals.length > 0 ? (
                <>
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums shrink-0">
                    {reachedTodayCount}/{activeGoals.length}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-500/20 max-w-[120px]">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.max(6, Math.min(100, avgPct))}%` }}
                    />
                  </div>
                </>
              ) : (
                <span className="truncate text-slate-400">Définir un cap quotidien</span>
              )}
            </div>
            <span className="shrink-0 font-bold text-emerald-300">
              {activeGoals.length > 0 ? "Détails →" : "+ Ajouter"}
            </span>
          </button>
        );
      })()}

      {/* #4b PILULIER DU JOUR COMPACT (uniquement si traitements/compléments dus aujourd'hui) */}
      {(() => {
        const medSummary = computeDailyMedicationSummary(
          medications,
          todayBalance.dateKey
        );
        if (medSummary.dueItems.length === 0) return null;

        return (
          <div className="vp-card w-full flex flex-col gap-2 rounded-2xl border-cyan-500/25 px-3.5 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Pill className="h-4 w-4 shrink-0 text-cyan-300" />
                <span className="font-extrabold text-white shrink-0">
                  Pilulier du jour
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums shrink-0 ${
                    medSummary.allDoneToday
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                      : "border-cyan-400/35 bg-cyan-500/15 text-cyan-200"
                  }`}
                >
                  {medSummary.takenTodayCount}/{medSummary.dueTodayCount} prises
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onNavigateTab("profile");
                }}
                className="shrink-0 font-bold text-cyan-300 hover:text-cyan-200"
              >
                Gérer →
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {medSummary.dueItems.slice(0, 6).map((med) => {
                const taken = isMedicationTakenOnDate(med, todayBalance.dateKey);
                return (
                  <button
                    key={med.id}
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      onToggleMedicationToday?.(med.id);
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                      taken
                        ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200"
                        : "border-slate-600/60 bg-slate-900/70 text-slate-200 hover:border-cyan-400/50"
                    }`}
                  >
                    <Check className={`h-3 w-3 ${taken ? "opacity-100" : "opacity-45"}`} />
                    <span className="truncate max-w-[145px]">{med.name}</span>
                    <span className="text-[10px] opacity-75 tabular-nums">
                      {med.reminderTime}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* GRILLE BENTO DES WIDGETS LEAN (Pas de doublon Santé Connect / Pas, zéro trou orphelin) */}
      <motion.div
        key="bento-lean"
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_GENTLE}
        className="grid grid-cols-2 gap-3 lg:grid-cols-3"
      >
        {displayedWidgets.includes("health_connect") && (() => {
          const hcLinked = isHealthConnectWearableLinked(wearable);
          const syncRel = formatLastSyncRelativeFr(wearable?.lastSyncAt, nowMs);
          const stepsPct = Math.round(
            clampRingProgress(todayBalance.rawSteps, profile.dailyStepGoal) * 100
          );
          const hasMeasuredDist = wearable?.syncedDistanceKmToday !== undefined;
          const distKm = hasMeasuredDist
            ? wearable!.syncedDistanceKmToday!
            : todayBalance.stepDistanceKm;

          return (
            <HomeMotionTile
              as="div"
              spotlightColor="rgba(16, 185, 129, 0.16)"
              reducedMotion={Boolean(shouldReduceMotion)}
              className="vp-card col-span-2 lg:col-span-3 flex flex-col gap-3 rounded-3xl p-4 border-emerald-400/35 hover:border-emerald-400/60 transition"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openSheet("health_connect")}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <LiveTileIcon
                    kind="health_connect"
                    ratio={clampRingProgress(todayBalance.rawSteps, profile.dailyStepGoal)}
                    size={48}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-extrabold text-white">
                        Santé Connect · Ma montre
                      </p>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          hcLinked
                            ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                            : "border-amber-400/35 bg-amber-500/15 text-amber-200"
                        }`}
                      >
                        {hcLinked ? `Connecté · ${syncRel}` : "À lier"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {wearable?.deviceName || "Synchronisation automatique Android"}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={hcRefreshing}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRefreshHealthConnect();
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${hcRefreshing ? "animate-spin" : ""}`} />
                  {hcRefreshing ? "Sync..." : hcLinked ? "Sync" : "Lier"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => openSheet("health_connect")}
                className="grid grid-cols-2 gap-2 text-left sm:grid-cols-4"
              >
                <div className="rounded-2xl bg-slate-500/10 px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-400">Pas du jour</p>
                  <p className="font-display text-sm font-extrabold text-white tabular-nums">
                    <AnimatedNumber value={todayBalance.rawSteps} />
                  </p>
                  <p className="text-[10px] font-bold text-emerald-300 tabular-nums">
                    {stepsPct} % objectif
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-400">Kcal actives</p>
                  <p className="font-display text-sm font-extrabold text-amber-300 tabular-nums">
                    {wearable?.syncedActiveKcalToday !== undefined
                      ? `+${wearable.syncedActiveKcalToday} kcal`
                      : "—"}
                  </p>
                  <p className="text-[10px] text-slate-400">Dépense montre</p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-400">Distance</p>
                  <p className="font-display text-sm font-extrabold text-cyan-300 tabular-nums">
                    {formatDecimalFr(distKm)} km
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {hasMeasuredDist ? "Mesurée montre" : "Estimée"}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 px-3 py-2">
                  <p className="text-[10px] font-semibold text-slate-400">Cardio</p>
                  <p className="font-display text-sm font-extrabold text-rose-300 tabular-nums">
                    {wearable?.lastHeartRateBpm
                      ? `${wearable.lastHeartRateBpm} BPM`
                      : "—"}
                  </p>
                  <p className="text-[10px] text-slate-400">Dernier relevé</p>
                </div>
              </button>
            </HomeMotionTile>
          );
        })()}

        {standardTiles.includes("fasting") && (
          <HomeMotionTile
            as="div"
            spotlightColor={
              fastingLive?.mode === "eating_window"
                ? "rgba(16, 185, 129, 0.18)"
                : "rgba(251, 191, 36, 0.18)"
            }
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "fasting" : null)}
            className={`${BENTO_TILE_BASE} ${
              oddTrailingTileId === "fasting" ? "col-span-2 lg:col-span-1" : ""
            } ${
              fastingLive?.mode === "eating_window"
                ? "border-emerald-400/50 hover:border-emerald-400/75"
                : "hover:border-amber-400/45"
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("fasting")}
              aria-label="Voir le détail du jeûne"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={fastingRingRatio}
                  color={fastingLive?.mode === "eating_window" ? "#34d399" : "#fbbf24"}
                  label="Jeûne"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="fasting"
                    size={50}
                    ratio={fastingLive?.progress ?? 0.25}
                    hovered={hoveredTileId === "fasting"}
                    active={fastingLive?.mode === "eating_window"}
                    fallback={
                      <LiveTileIcon
                        kind="fasting"
                        ratio={fastingLive?.progress ?? 0.25}
                        active={fastingLive?.mode === "fasting" || fastingLive?.mode === "eating_window"}
                      />
                    }
                  />
                </TileProgressRing>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                    isDayOffToday
                      ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                      : fastingLive?.mode === "eating_window"
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                        : "border-amber-400/30 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {isDayOffToday ? "OFF" : fastingLive?.protocol.badge || "16:8"}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">
                  {fastingLive?.mode === "eating_window" ? "Repas ouvert" : "Jeûne"}
                </p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {isDayOffToday
                    ? "Journée Off"
                    : fastingLive?.mode === "fasting" || fastingLive?.mode === "eating_window"
                      ? fastingLive.countdownHms
                      : fastingLive?.mode === "scheduled"
                        ? "Planifié"
                        : "Prêt"}
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {isDayOffToday
                    ? "Pause aujourd'hui, reprise demain"
                    : fastingLive?.mode === "fasting"
                      ? "Pense à bien t'hydrater 💧"
                      : fastingLive?.mode === "eating_window"
                        ? "Fenêtre repas en cours"
                        : fastingLive?.mode === "scheduled"
                          ? `Début dans ${fastingLive.countdownHms}`
                          : "Lance ton chrono quand tu veux"}
                </p>
              </div>
            </button>
            <TileQuickButton
              label={isDayOffToday ? "Changer le jeûne" : "Ouvrir le chrono"}
              tone="amber"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => {
                if (isDayOffToday) {
                  setDayFastingScope("today");
                  openSheet("day_fasting");
                  return;
                }
                if (onNavigateFasting) onNavigateFasting();
                else onNavigateTab("fasting");
              }}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("hydration") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(56, 189, 248, 0.20)"
            pulseKey={waterSplashTick}
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "hydration" : null)}
            className={`${BENTO_TILE_BASE} hover:border-sky-400/45 ${
              oddTrailingTileId === "hydration" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <CelebrationBurst triggerKey={waterSplashTick} variant="water" />
            <FloatingDeltaBadge triggerKey={waterSplashTick} label="+250 mL" tone="sky" />
            <button
              type="button"
              onClick={() => openSheet("hydration")}
              aria-label="Voir le détail de l'hydratation"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={waterRatio}
                  color="#38bdf8"
                  label="Hydratation"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="hydration"
                    size={50}
                    ratio={waterRatio}
                    hovered={hoveredTileId === "hydration"}
                    pulseTick={waterSplashTick}
                    fallback={
                      <LiveTileIcon
                        kind="hydration"
                        ratio={waterRatio}
                        splashTrigger={waterSplashTick}
                      />
                    }
                  />
                </TileProgressRing>
                <span className="text-xs font-bold text-sky-300 tabular-nums">
                  {Math.round(waterRatio * 100)} %
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Hydratation</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  <AnimatedNumber value={todayBalance.waterMl} suffix=" mL" />
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {todayBalance.waterMl <= 0
                    ? "Ton 1er verre t'attend"
                    : waterRatio >= 1
                      ? "Objectif atteint 🎉"
                      : `Encore ${Math.max(0, anthro.targets.waterMl - todayBalance.waterMl).toLocaleString("fr-FR")} mL`}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+250 mL"
              tone="sky"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => {
                setWaterSplashTick((t) => t + 1);
                onAddWater(250);
              }}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("steps_watch") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(52, 211, 153, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "steps" : null)}
            className={`${BENTO_TILE_BASE} hover:border-emerald-400/45 ${
              oddTrailingTileId === "steps_watch" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("steps_watch")}
              aria-label="Voir le détail des pas"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={stepsRatio}
                  color="#34d399"
                  label="Pas"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="steps"
                    size={50}
                    ratio={stepsRatio}
                    hovered={hoveredTileId === "steps"}
                    fallback={<LiveTileIcon kind="steps_watch" ratio={stepsRatio} />}
                  />
                </TileProgressRing>
                {wearable?.lastHeartRateBpm ? (
                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300 tabular-nums">
                    {wearable.lastHeartRateBpm} BPM
                  </span>
                ) : (
                  <span className="text-xs font-bold text-emerald-300 tabular-nums">
                    {Math.round(stepsRatio * 100)} %
                  </span>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Pas</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  <AnimatedNumber value={todayBalance.rawSteps} />
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {todayBalance.rawSteps <= 0
                    ? "Chaque pas compte"
                    : stepsRatio >= 1
                      ? "Objectif atteint 🎉"
                      : `Encore ${Math.max(0, profile.dailyStepGoal - todayBalance.rawSteps).toLocaleString("fr-FR")} pas`}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+ Séance"
              tone="emerald"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => onNavigateTab("activity")}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("weight_ema") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(34, 211, 238, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "weight" : null)}
            className={`${BENTO_TILE_BASE} hover:border-cyan-400/45 ${
              oddTrailingTileId === "weight_ema" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("weight_ema")}
              aria-label="Voir le détail du poids"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={weightRatio}
                  color="#22d3ee"
                  label="Progression vers le poids cible"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="weight"
                    size={50}
                    hovered={hoveredTileId === "weight"}
                    fallback={<LiveTileIcon kind="weight_ema" />}
                  />
                </TileProgressRing>
                <span className="text-xs font-bold text-cyan-300 tabular-nums">
                  Cible {formatDecimalFr(profile.targetWeightKg)}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Poids</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {formatDecimalFr(profile.weightKg)} kg
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {Math.abs(profile.weightKg - profile.targetWeightKg) < 0.05
                    ? "Cible atteinte 🎉"
                    : `Encore ${formatDecimalFr(Math.abs(profile.weightKg - profile.targetWeightKg))} kg`}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+ Pesée"
              tone="cyan"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => {
                if (onOpenQuickWeight) onOpenQuickWeight();
                else openSheet("weight_ema");
              }}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("barcode_meals") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(245, 158, 11, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "meals" : null)}
            className={`${BENTO_TILE_BASE} hover:border-amber-400/45 ${
              oddTrailingTileId === "barcode_meals" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("barcode_meals")}
              aria-label="Voir les repas du jour"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={mealsRatio}
                  color="#f59e0b"
                  label="Calories du jour"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="meals"
                    size={50}
                    hovered={hoveredTileId === "meals"}
                    fallback={<LiveTileIcon kind="barcode_meals" />}
                  />
                </TileProgressRing>
                <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[11px] font-bold text-slate-300 tabular-nums">
                  {mealsWithPhotos.length} photos
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Repas</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {todayBalance.mealsCount} repas
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {todayBalance.mealsCount === 0
                    ? "Ton 1er repas t'attend"
                    : `${todayBalance.intakeKcal} / ${todayBalance.targetIntakeKcal} kcal`}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+ Repas"
              tone="orange"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => openSheet("barcode_meals")}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("body_blood") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(251, 113, 133, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "body" : null)}
            className={`${BENTO_TILE_BASE} hover:border-rose-400/45 ${
              oddTrailingTileId === "body_blood" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("body_blood")}
              aria-label="Voir le détail corps et bilans"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={null}
                  color="#fb7185"
                  label="Corps"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="body"
                    size={50}
                    hovered={hoveredTileId === "body"}
                    fallback={<LiveTileIcon kind="body_blood" />}
                  />
                </TileProgressRing>
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300 tabular-nums">
                  {latestBloodPanel ? `${latestBloodPanel.analysis.overallScore}/100` : `${photosCount} photos`}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">
                  {latestMeasurement?.waistCm ? "Tour de taille" : "Corps"}
                </p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {latestMeasurement?.waistCm
                    ? `${formatDecimalFr(latestMeasurement.waistCm)} cm`
                    : `IMC ${anthro.bmi}`}
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {latestMeasurement?.dateKey
                    ? `Dernière mesure : ${latestMeasurement.dateKey}`
                    : "Ajoute tes mensurations"}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+ Mesures"
              tone="rose"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => onNavigateTab("bodylab", "measurements")}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("micronutrients") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(167, 139, 250, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "fiber" : null)}
            className={`${BENTO_TILE_BASE} hover:border-violet-400/45 ${
              oddTrailingTileId === "micronutrients" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("micronutrients")}
              aria-label="Voir le détail fibres et micronutriments"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={fiberRatio}
                  color="#a78bfa"
                  label="Fibres du jour"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="fiber"
                    size={50}
                    ratio={fiberRatio}
                    hovered={hoveredTileId === "fiber"}
                    fallback={<LiveTileIcon kind="micronutrients" ratio={fiberRatio} />}
                  />
                </TileProgressRing>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    sodiumStatus === "exceeded"
                      ? "bg-rose-500/20 text-rose-300"
                      : sodiumStatus === "near_limit"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {sodiumStatus === "exceeded"
                    ? "Sel élevé"
                    : sodiumStatus === "near_limit"
                      ? "Sel proche"
                      : "Sel OK"}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Fibres &amp; micro</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {Math.round(todayBalance.macros.fiberG)} / {anthro.targets.fiberG} g
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {todayBalance.macros.fiberG <= 0
                    ? "Légumes, fruits et céréales complètes"
                    : fiberRatio >= 1
                      ? "Objectif fibres atteint 🎉"
                      : `Encore ${Math.max(0, Math.round(anthro.targets.fiberG - todayBalance.macros.fiberG))} g de fibres`}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="+ Repas"
              tone="emerald"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => openSheet("barcode_meals")}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("weekly_bank") && (
          <HomeMotionTile
            as="div"
            spotlightColor="rgba(52, 211, 153, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            onHoverChange={(h) => setHoveredTileId(h ? "bank" : null)}
            className={`${BENTO_TILE_BASE} hover:border-emerald-400/45 ${
              oddTrailingTileId === "weekly_bank" ? "col-span-2 lg:col-span-1" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => openSheet("weekly_bank")}
              aria-label="Voir la marge calorique des 7 derniers jours"
              className="flex flex-1 flex-col items-start justify-between gap-3 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <TileProgressRing
                  ratio={null}
                  color="#34d399"
                  label="Marge 7 jours"
                  reducedMotion={Boolean(shouldReduceMotion)}
                >
                  <Tile3DSlot
                    kind="bank"
                    size={50}
                    hovered={hoveredTileId === "bank"}
                    fallback={<LiveTileIcon kind="weekly_bank" />}
                  />
                </TileProgressRing>
                <span className="text-[11px] font-bold text-slate-300">7 j</span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300">Marge 7 jours</p>
                <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {weeklyBank.pleasureMarginKcal >= 0 ? "+" : ""}
                  {weeklyBank.pleasureMarginKcal} kcal
                </p>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-xs text-slate-400 lg:min-h-0">
                  {weeklyBank.pleasureMarginKcal > 0
                    ? "Marge plaisir disponible cette semaine"
                    : weeklyBank.pleasureMarginKcal < 0
                      ? "Petit dépassement, rien de grave"
                      : "Se remplit au fil de tes repas"}
                </p>
              </div>
            </button>
            <TileQuickButton
              label="Voir ma semaine"
              tone="emerald"
              reducedMotion={Boolean(shouldReduceMotion)}
              onClick={() => openSheet("weekly_bank")}
            />
          </HomeMotionTile>
        )}

        {standardTiles.includes("mindset_coach") && (
          <HomeMotionTile
            as="button"
            onClick={() => openSheet("mindset_coach")}
            spotlightColor="rgba(251, 191, 36, 0.18)"
            reducedMotion={Boolean(shouldReduceMotion)}
            className="vp-card group relative col-span-2 flex items-center gap-4 rounded-3xl p-4 text-left hover:border-amber-400/45 lg:col-span-3"
          >
            <LiveTileIcon kind="mindset_coach" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-amber-300">Déclic du jour</p>
              <p className="truncate text-base font-bold text-white">{todayLesson.titleFr}</p>
            </div>
            <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300">
              {lessonDoneToday ? "Lu ✓" : `${todayLesson.durationLabel} · Lire →`}
            </span>
          </HomeMotionTile>
        )}
      </motion.div>
      </div>

      {/* RAIL DROIT ≥ 1440 px : Série, Coach IA & fil « Aujourd'hui » */}
      <aside
        data-testid="home-right-rail"
        className="hidden min-[1440px]:sticky min-[1440px]:top-6 min-[1440px]:flex min-[1440px]:flex-col min-[1440px]:gap-4"
      >
        {onOpenStreak && (
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              onOpenStreak();
            }}
            className="vp-card flex items-center gap-3 rounded-3xl border-orange-400/35 p-4 text-left transition hover:border-orange-300/60"
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${
                streakProtectedToday
                  ? "border-orange-400/50 bg-orange-500/20 text-orange-300"
                  : "border-slate-500/30 bg-slate-800/70 text-orange-300"
              }`}
            >
              <Flame className={`h-6 w-6 ${streakProtectedToday ? "fill-current" : ""}`} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-300">Ma série</p>
              <p className="font-display text-2xl font-extrabold leading-tight text-white tabular-nums">
                {streakDays} {streakDays <= 1 ? "jour" : "jours"}
              </p>
              <p className="text-xs text-slate-400">
                {streakProtectedToday ? "Flamme du jour allumée 🔥" : "1 action avant minuit"}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateTab("fw_ai")}
          className="vp-card flex flex-col gap-3 rounded-3xl border-emerald-400/35 p-4 text-left transition hover:border-emerald-300/60"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white">Coach IA</p>
              <p
                className={`flex items-center gap-1 text-xs font-bold ${
                  dailyGoalHealth.status === "on_track" ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {dailyGoalHealth.status === "on_track" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {dailyGoalHealth.status === "on_track" ? "En bonne voie" : "À surveiller"}
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-slate-300">{dailyGoalHealth.reasonFr}</p>
          <span className="text-xs font-bold text-emerald-300">Poser une question →</span>
        </button>

        <div className="vp-card rounded-3xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold text-white">Aujourd&apos;hui</p>
            <span className="text-xs text-slate-400 tabular-nums">
              {todayTimeline.length} {todayTimeline.length <= 1 ? "entrée" : "entrées"}
            </span>
          </div>
          {todayTimeline.length === 0 ? (
            <p className="mt-3 text-sm text-slate-400">
              Rien encore aujourd&apos;hui — ton premier geste apparaîtra ici.
            </p>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {todayTimeline.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5">
                  <span className="mt-0.5 w-11 shrink-0 text-xs font-bold text-slate-400 tabular-nums">
                    {item.timeHm}
                  </span>
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      item.kind === "meal"
                        ? "bg-amber-400"
                        : item.kind === "workout"
                          ? "bg-emerald-400"
                          : "bg-cyan-400"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.titleFr}</p>
                    <p className="text-xs text-slate-400">{item.detailFr}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {todayBalance.waterMl > 0 && (
            <p className="mt-3 border-t border-slate-500/15 pt-2.5 text-xs text-sky-300">
              💧 {todayBalance.waterMl.toLocaleString("fr-FR")} mL bus aujourd&apos;hui
            </p>
          )}
        </div>
      </aside>


      {/* SHEET 1 : Énergie & Graphique complet */}
      <DetailSheet
        open={sheet === "energy"}
        onClose={() => setSheet(null)}
        title="Bilan énergétique & tendances"
        subtitle="Mifflin-St Jeor (1990) · EFSA (2013) / Henry (2005) · ANSES (2016) · OMS · NIH NIDDK"
        size="xl"
      >
        <div className="space-y-5">
          {/* Ruban régularité 7 derniers jours & IMC */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-500/20 bg-slate-500/10 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-300">
              IMC <strong className="text-white">{anthro.bmi}</strong> <InfoTip term="bmi" /> · Régularité 7j
            </span>
            <div className="flex items-center gap-1.5" aria-label="Régularité 7 derniers jours">
              {weeklyStrip.map((day) => {
                const dotClass =
                  day.state === "optimal"
                    ? "bg-emerald-400 text-slate-950"
                    : day.state === "gentle"
                      ? "bg-amber-400/80 text-slate-950"
                      : day.state === "logged"
                        ? "bg-cyan-400/80 text-slate-950"
                        : "bg-slate-500/20 text-slate-400";
                return (
                  <span
                    key={day.dateKey}
                    title={`${day.dateKey}`}
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-extrabold ${dotClass}`}
                  >
                    {day.dayLetter}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Bloc synthétique Métabolisme de Base & Déficit Scientifique */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl border border-violet-400/25 bg-violet-500/10 p-3.5 text-xs">
            <div>
              <span className="text-[11px] text-slate-300 block">
                Métabolisme de base (MB) <InfoTip term="bmr" />
              </span>
              <strong className="text-base font-extrabold text-violet-200 tabular-nums">
                {anthro.bmrKcal.toLocaleString("fr-FR")} kcal/j
              </strong>
              <span className="block text-[10px] text-slate-400">
                EFSA / Henry : {anthro.bmrHenryKcal ?? anthro.bmrKcal} kcal/j
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-300 block">
                Besoins énergétiques estimés <InfoTip term="tdee" />
              </span>
              <strong className="text-base font-extrabold text-emerald-300 tabular-nums">
                {todayBalance.totalExpenditureKcal.toLocaleString("fr-FR")} kcal/j
              </strong>
              <span className="block text-[10px] text-slate-400">
                {bmrBreakdown.bmrSharePct}% MB + {bmrBreakdown.activityAboveBmrKcal} act./TEF
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-300 block">Écart vs MB seul</span>
              <strong
                className={`text-base font-extrabold tabular-nums ${
                  bmrBreakdown.balanceVsBmrKcal >= 0 ? "text-cyan-300" : "text-amber-300"
                }`}
              >
                {bmrBreakdown.balanceVsBmrKcal >= 0
                  ? `+${bmrBreakdown.balanceVsBmrKcal}`
                  : bmrBreakdown.balanceVsBmrKcal}{" "}
                kcal
              </strong>
              <span className="block text-[10px] text-slate-400">
                Mangé ({todayBalance.intakeKcal}) − MB ({anthro.bmrKcal})
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-300 block">Déficit réel du jour</span>
              <strong
                className={`text-base font-extrabold tabular-nums ${
                  todayBalance.netBalanceKcal <= 0 ? "text-emerald-300" : "text-amber-300"
                }`}
              >
                {todayBalance.netBalanceKcal > 0
                  ? `+${todayBalance.netBalanceKcal}`
                  : todayBalance.netBalanceKcal}{" "}
                kcal
              </strong>
              <span className="block text-[10px] text-slate-400">
                PAL observé {bmrBreakdown.palObserved.toFixed(2)} (cible NIH -300 à -600)
              </span>
            </div>
          </div>

          <EnergyActivityChart
            balances={recentBalances}
            weightTrend={weightTrend}
            scaleDecoder={scaleDecoder}
            currentWeightKg={profile.weightKg}
            currentWaistCm={profile.waistCm}
            rangeDays={rangeDays}
            onRangeChange={onRangeChange}
            onQuickLogWeight={(kg, waistCm) => {
              onQuickLogWeight(kg, waistCm);
              finishSaveAndReturnHome(
                waistCm
                  ? `Pesée enregistrée : ${kg.toFixed(1)} kg · Taille ${waistCm.toFixed(1)} cm.`
                  : `Pesée enregistrée : ${kg.toFixed(1)} kg.`
              );
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-4 text-xs">
              <p className="font-bold text-white">Moyenne apports sur {rangeDays} j</p>
              <p className="mt-1 font-display text-xl font-extrabold text-emerald-300 tabular-nums">
                {avgStats.avgCalCurr !== null ? `${avgStats.avgCalCurr} kcal/j` : "—"}
              </p>
              <p className="mt-0.5 text-slate-400">
                Période précédente :{" "}
                {avgStats.avgCalPrev !== null
                  ? `${avgStats.avgCalPrev} kcal/j`
                  : "en attente de données (< 2 j)"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-4 text-xs">
              <p className="font-bold text-white">Moyenne pas sur {rangeDays} j</p>
              <p className="mt-1 font-display text-xl font-extrabold text-cyan-300 tabular-nums">
                {avgStats.avgStepsCurr !== null
                  ? `${avgStats.avgStepsCurr.toLocaleString("fr-FR")} pas/j`
                  : "—"}
              </p>
              <p className="mt-0.5 text-slate-400">
                Période précédente :{" "}
                {avgStats.avgStepsPrev !== null
                  ? `${avgStats.avgStepsPrev.toLocaleString("fr-FR")} pas/j`
                  : "en attente de données (< 2 j)"}
              </p>
            </div>
          </div>

          {onUpdateProfilePatch && (
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-white">Cible calorique quotidienne</p>
                  <p className="text-[11px] text-slate-400">
                    Calcul automatique : {anthro.autoTargetIntakeKcal} kcal/j · Plancher clinique :{" "}
                    {anthro.clinicalFloorKcal} kcal/j
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfilePatch({ dailyCalorieGoalOverride: undefined });
                    setCalorieGoalDraft(String(anthro.autoTargetIntakeKcal));
                    finishSaveAndReturnHome(
                      `Cible calorique remise en mode Auto (${anthro.autoTargetIntakeKcal} kcal/j).`
                    );
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                    profile.dailyCalorieGoalOverride === undefined
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-600 text-slate-300 hover:border-emerald-400"
                  }`}
                >
                  Auto ({anthro.autoTargetIntakeKcal} kcal)
                </button>
              </div>
              {anthro.minorSafetyLock ? (
                <p className="text-[11px] text-amber-300">
                  Mode sécurité mineur activé : l&apos;objectif calorique reste calculé automatiquement pour protéger la croissance.
                </p>
              ) : (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number(calorieGoalDraft);
                    const minAllowed = Math.max(1200, anthro.clinicalFloorKcal);
                    const clamped = Math.max(
                      minAllowed,
                      Math.min(
                        4500,
                        Math.round(
                          Number.isFinite(parsed) && parsed > 0
                            ? parsed
                            : anthro.autoTargetIntakeKcal
                        )
                      )
                    );
                    onUpdateProfilePatch({ dailyCalorieGoalOverride: clamped });
                    setCalorieGoalDraft(String(clamped));
                    finishSaveAndReturnHome(`Cible calorique enregistrée : ${clamped} kcal/j.`);
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Cible calorique personnalisée en kcal"
                    value={calorieGoalDraft}
                    onChange={(e) => setCalorieGoalDraft(e.target.value.replace(/[^\d]/g, ""))}
                    className="w-28 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 font-bold text-white tabular-nums"
                  />
                  <span className="text-slate-400">
                    kcal/j (min {Math.max(1200, anthro.clinicalFloorKcal)})
                  </span>
                  <button
                    type="submit"
                    className="ml-auto rounded-xl bg-emerald-500 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    Appliquer
                  </button>
                </form>
              )}
              {sheetFeedback && (
                <p className="text-[11px] font-semibold text-emerald-300">{sheetFeedback}</p>
              )}
            </div>
          )}
        </div>
      </DetailSheet>

      {/* SHEET 2 : Jeûne aperçu */}
      <DetailSheet
        open={sheet === "fasting"}
        onClose={() => setSheet(null)}
        title="Jeûne intermittent & OMAD"
        subtitle={fastingLive?.protocol.title || "Protocole 16:8"}
        size="md"
      >
        <div className="space-y-4">
          <div
            className={`rounded-2xl border p-4 ${
              fastingLive?.mode === "eating_window"
                ? "border-emerald-400/40 bg-emerald-500/12"
                : "border-amber-400/30 bg-amber-500/10"
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                fastingLive?.mode === "eating_window" ? "text-emerald-300" : "text-amber-300"
              }`}
            >
              {fastingLive?.headlineFr || "Prêt"}
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-white tabular-nums">
              {fastingLive?.countdownHms || "16:00:00"}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              {fastingLive?.mode === "eating_window"
                ? `Vous êtes autorisé à manger pendant ${formatAllowedDurationFr(
                    fastingLive.eatWindowHours
                  )} (reprise du jeûne à ${
                    fastingLive.endIso ? formatClockHm(fastingLive.endIso) : "--:--"
                  }).`
                : fastingLive?.mode === "fasting"
                  ? `Prochain repas à ${
                      fastingLive.endIso ? formatClockHm(fastingLive.endIso) : "--:--"
                    } pendant ${formatAllowedDurationFr(fastingLive.eatWindowHours)}. ${
                      fastingLive.currentPhase.physiologicalSummaryFr
                    }`
                  : fastingLive?.currentPhase.physiologicalSummaryFr}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSheet(null);
              if (onNavigateFasting) onNavigateFasting();
              else onNavigateTab("fasting");
            }}
            className="w-full rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            Ouvrir le minuteur &amp; les 6 phases →
          </button>
        </div>
      </DetailSheet>

      {/* SHEET 3 : Hydratation */}
      <DetailSheet
        open={sheet === "hydration"}
        onClose={() => setSheet(null)}
        title="Hydratation quotidienne"
        subtitle="Boissons EFSA ajustées (1 500–3 500 mL/j) ou cible personnalisée"
        icon={<Droplets className="h-5 w-5 text-sky-300" />}
        size="md"
      >
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4 space-y-3">
            <CelebrationBurst triggerKey={waterSplashTick} variant="water" />
            <div className="flex items-center gap-4">
              <LiveTileIcon
                kind="hydration"
                size={58}
                ratio={clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl)}
                splashTrigger={waterSplashTick}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1 text-xs font-semibold text-sky-200">
                    <span>Bu aujourd&apos;hui</span>
                    <InfoTip term="hydration_efsa" />
                  </p>
                  <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-xs font-extrabold text-sky-300 tabular-nums">
                    {Math.round(
                      clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl) * 100
                    )}{" "}
                    %
                  </span>
                </div>
                <p className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                  <AnimatedNumber value={todayBalance.waterMl} suffix=" mL" />{" "}
                  <span className="text-sm font-semibold text-slate-400">
                    / {anthro.targets.waterMl} mL
                  </span>
                </p>
              </div>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-500/20">
              <div
                className="vp-gpu-bar h-full w-full rounded-full bg-sky-400"
                style={{
                  transform: `scaleX(${Math.max(
                    0.02,
                    clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl)
                  )})`,
                }}
              />
            </div>

            <p className="text-[11px] text-sky-200">
              {profile.dailyWaterGoalMl
                ? `Cible personnalisée (${profile.dailyWaterGoalMl} mL · Auto EFSA : ${anthro.autoWaterMl} mL)`
                : `Objectif EFSA ajusté : ${anthro.autoWaterMl} mL/j hors eau des aliments.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[250, 500, 750].map((ml) => (
              <motion.button
                key={ml}
                type="button"
                whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
                transition={SPRING_SNAPPY}
                onClick={() => {
                  triggerLightHaptic();
                  setWaterSplashTick((t) => t + 1);
                  onAddWater(ml);
                }}
                className="rounded-2xl border border-sky-400/35 bg-sky-500/15 py-3.5 text-sm sm:text-base font-extrabold text-sky-200 hover:bg-sky-500/25 tabular-nums"
              >
                +{ml} mL
              </motion.button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={todayBalance.waterMl <= 0}
              onClick={() => {
                triggerLightHaptic();
                if (onSetWaterToday) {
                  onSetWaterToday(Math.max(0, todayBalance.waterMl - 250));
                } else {
                  onAddWater(-250);
                }
              }}
              className="rounded-2xl border border-slate-600/50 bg-slate-800/60 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700/60 disabled:opacity-40"
            >
              -250 mL (Corriger)
            </button>
            <button
              type="button"
              disabled={todayBalance.waterMl <= 0}
              onClick={() => {
                triggerLightHaptic();
                if (onSetWaterToday) {
                  onSetWaterToday(0);
                } else {
                  onAddWater(-todayBalance.waterMl);
                }
              }}
              className="rounded-2xl border border-rose-400/30 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
            >
              Réinitialiser (0 mL)
            </button>
          </div>

          {onUpdateProfilePatch && (
            <div className="space-y-2.5 rounded-2xl border border-slate-500/25 bg-slate-500/10 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-white">
                  Modifier l&apos;objectif eau / jour
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfilePatch({ dailyWaterGoalMl: undefined });
                    setWaterGoalDraft(String(anthro.autoWaterMl));
                    finishSaveAndReturnHome(`Mode Auto EFSA activé (${anthro.autoWaterMl} mL/j).`);
                  }}
                  className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                    profile.dailyWaterGoalMl === undefined
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-slate-600 text-slate-300 hover:border-sky-400"
                  }`}
                >
                  Auto ({anthro.autoWaterMl} mL)
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[1500, 2000, 2500, 3000].map((ml) => (
                  <button
                    key={ml}
                    type="button"
                    onClick={() => {
                      onUpdateProfilePatch({ dailyWaterGoalMl: ml });
                      setWaterGoalDraft(String(ml));
                      finishSaveAndReturnHome(`Objectif eau mis à jour : ${ml} mL/j.`);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                      anthro.targets.waterMl === ml
                        ? "border-sky-400 bg-sky-500/25 text-sky-100"
                        : "border-slate-700 bg-slate-900/60 text-slate-300 hover:border-sky-400/50"
                    }`}
                  >
                    {ml} mL
                  </button>
                ))}
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(waterGoalDraft);
                  const clamped = Math.max(
                    1000,
                    Math.min(4500, Math.round(Number.isFinite(parsed) && parsed > 0 ? parsed : anthro.autoWaterMl))
                  );
                  onUpdateProfilePatch({ dailyWaterGoalMl: clamped });
                  setWaterGoalDraft(String(clamped));
                  finishSaveAndReturnHome(`Objectif eau enregistré : ${clamped} mL/j.`);
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Objectif quotidien eau en millilitres"
                  value={waterGoalDraft}
                  onChange={(e) => setWaterGoalDraft(e.target.value.replace(/[^\d]/g, ""))}
                  className="w-28 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-xs font-bold text-white tabular-nums"
                />
                <span className="text-slate-400">mL/j (1 000–4 500)</span>
                <button
                  type="submit"
                  className="ml-auto rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
                >
                  Appliquer
                </button>
              </form>
              {Number(waterGoalDraft) > 3500 && (
                <p className="text-[11px] text-amber-300">
                  Au-delà de 3 500 mL/j hors effort prolongé ou forte chaleur, attention au risque de dilution du sodium (hyponatrémie).
                </p>
              )}
              {sheetFeedback && (
                <p className="text-[11px] font-semibold text-emerald-300">{sheetFeedback}</p>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              finishSaveAndReturnHome(
                `Hydratation enregistrée : ${todayBalance.waterMl} / ${anthro.targets.waterMl} mL.`
              )
            }
            className="w-full rounded-2xl border border-slate-600/60 bg-slate-800/80 py-2.5 text-xs font-bold text-slate-100 hover:bg-slate-700/80"
          >
            Valider &amp; Retour à l&apos;accueil
          </button>
        </div>
      </DetailSheet>

      {/* SHEET 4 : Pas & Montre */}
      <DetailSheet
        open={sheet === "steps_watch"}
        onClose={() => setSheet(null)}
        title="Activité, Pas & Montre connectée"
        subtitle="Podomètre, objectif quotidien & synchronisation wearable"
        icon={<Watch className="h-5 w-5 text-emerald-300" />}
        size="md"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-slate-500/10 p-3.5">
              <p className="text-slate-400">Pas aujourd&apos;hui</p>
              <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                {todayBalance.rawSteps.toLocaleString("fr-FR")}
              </p>
              <p className="text-emerald-300">
                Objectif {profile.dailyStepGoal.toLocaleString("fr-FR")} · {todayBalance.stepDistanceKm} km
              </p>
            </div>
            <div className="rounded-2xl bg-slate-500/10 p-3.5">
              <p className="text-slate-400">Dépense mouvement</p>
              <p className="font-display text-2xl font-extrabold text-emerald-300 tabular-nums">
                +{activeBurnedKcal} kcal
              </p>
              <p className="text-slate-400">{todayBalance.workoutMinutes} min de séance</p>
            </div>
          </div>

          {onUpdateTodaySteps && (
            <div className="space-y-2 rounded-2xl border border-slate-500/25 bg-slate-500/10 p-3.5">
              <span className="block font-bold text-white">Ajuster mes pas d&apos;aujourd&apos;hui</span>
              <div className="flex flex-wrap items-center gap-2">
                {[500, 1000, 2500].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => {
                      const next = Math.min(100000, todayBalance.rawSteps + inc);
                      onUpdateTodaySteps(next);
                      setTodayStepsDraft(String(next));
                      setSheetFeedback(`Pas du jour : ${next.toLocaleString("fr-FR")}.`);
                    }}
                    className="rounded-xl border border-slate-600 bg-slate-900/70 px-2.5 py-1.5 font-bold text-slate-200 hover:border-emerald-400 tabular-nums"
                  >
                    +{inc}
                  </button>
                ))}
                <form
                  className="ml-auto flex items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = Math.max(0, Math.min(100000, Math.round(Number(todayStepsDraft) || 0)));
                    onUpdateTodaySteps(val);
                    setTodayStepsDraft(String(val));
                    finishSaveAndReturnHome(`Pas du jour enregistrés : ${val.toLocaleString("fr-FR")}.`);
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Nombre exact de pas aujourd'hui"
                    value={todayStepsDraft}
                    onChange={(e) => setTodayStepsDraft(e.target.value.replace(/[^\d]/g, ""))}
                    className="w-24 rounded-xl border border-slate-600 bg-slate-950 px-2.5 py-1.5 text-white tabular-nums"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    OK
                  </button>
                </form>
              </div>
            </div>
          )}

          {onUpdateProfilePatch && (
            <div className="space-y-2 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-3.5">
              <span className="block font-bold text-white">
                Modifier mon objectif quotidien de pas (1 500–30 000)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[5000, 7500, 8000, 10000, 12000].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => {
                      onUpdateProfilePatch({ dailyStepGoal: goal });
                      setStepGoalDraft(String(goal));
                      finishSaveAndReturnHome(`Objectif pas défini sur ${goal.toLocaleString("fr-FR")} pas/j.`);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                      profile.dailyStepGoal === goal
                        ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                        : "border-slate-700 bg-slate-900/60 text-slate-300 hover:border-emerald-400/50"
                    }`}
                  >
                    {goal.toLocaleString("fr-FR")}
                  </button>
                ))}
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(stepGoalDraft);
                  const clamped = Math.max(
                    1500,
                    Math.min(30000, Math.round(Number.isFinite(parsed) && parsed > 0 ? parsed : profile.dailyStepGoal))
                  );
                  onUpdateProfilePatch({ dailyStepGoal: clamped });
                  setStepGoalDraft(String(clamped));
                  finishSaveAndReturnHome(`Objectif pas mis à jour : ${clamped.toLocaleString("fr-FR")} pas/j.`);
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Objectif quotidien de pas"
                  value={stepGoalDraft}
                  onChange={(e) => setStepGoalDraft(e.target.value.replace(/[^\d]/g, ""))}
                  className="w-28 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 font-bold text-white tabular-nums"
                />
                <span className="text-slate-400">pas / jour</span>
                <button
                  type="submit"
                  className="ml-auto rounded-xl bg-emerald-500 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  Appliquer
                </button>
              </form>
              {sheetFeedback && (
                <p className="text-[11px] font-semibold text-emerald-300">{sheetFeedback}</p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              finishSaveAndReturnHome(
                `Activité enregistrée : ${todayBalance.rawSteps.toLocaleString("fr-FR")} pas · Objectif ${profile.dailyStepGoal.toLocaleString("fr-FR")} pas/j.`
              )
            }
            className="w-full rounded-2xl border border-slate-600/60 bg-slate-800/80 py-2.5 text-xs font-bold text-slate-100 hover:bg-slate-700/80"
          >
            Valider &amp; Retour à l&apos;accueil
          </button>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {onOpenWearables && (
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  onOpenWearables();
                }}
                className="rounded-2xl bg-cyan-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
              >
                Connecter / Importer ma montre
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSheet(null);
                onNavigateTab("activity");
              }}
              className="rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Ouvrir coach exercices →
            </button>
          </div>
        </div>
      </DetailSheet>

      {/* SHEET 5 : Tendance du poids */}
      <DetailSheet
        open={sheet === "weight_ema"}
        onClose={() => setSheet(null)}
        title="Tendance estimée du poids"
        subtitle="Variations eau, glycogène et estimation de fond"
        size="xl"
      >
        <EnergyActivityChart
          balances={recentBalances}
          weightTrend={weightTrend}
          scaleDecoder={scaleDecoder}
          currentWeightKg={profile.weightKg}
          currentWaistCm={profile.waistCm}
          rangeDays={rangeDays}
          onRangeChange={onRangeChange}
          onQuickLogWeight={(kg, waistCm) => {
            onQuickLogWeight(kg, waistCm);
            finishSaveAndReturnHome(
              waistCm
                ? `Pesée enregistrée : ${formatDecimalFr(kg)} kg · Taille ${formatDecimalFr(waistCm)} cm.`
                : `Pesée enregistrée : ${formatDecimalFr(kg)} kg.`
            );
          }}
        />
      </DetailSheet>

      {/* SHEET 6 : Ajouter un repas (Spacieux, Lisible, Auto-complétion en direct) */}
      <DetailSheet
        open={sheet === "barcode_meals"}
        onClose={() => setSheet(null)}
        title="Ajouter un repas"
        subtitle="Écrivez, photographiez ou scannez un code-barres"
        size="lg"
      >
        <div className="space-y-4">
          {/* 3 onglets spacieux : Écrire | Photo | Code-barres */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-500/25 bg-slate-900/70 p-1.5">
            <button
              type="button"
              onClick={() => setAssietteModalTab("text")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-extrabold transition ${
                assietteModalTab === "text"
                  ? "bg-emerald-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <PenLine className="h-4 w-4" />
              <span className="truncate">Écrire</span>
            </button>
            <button
              type="button"
              onClick={() => setAssietteModalTab("photo")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-extrabold transition ${
                assietteModalTab === "photo"
                  ? "bg-cyan-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Camera className="h-4 w-4" />
              <span className="truncate">Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setAssietteModalTab("barcode")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-extrabold transition ${
                assietteModalTab === "barcode"
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <ScanBarcode className="h-4 w-4" />
              <span className="truncate">Code-barres</span>
            </button>
          </div>

          {assietteModalTab === "text" && (() => {
            const activeSlotSpec =
              MEAL_SLOT_ORDER.find((s) => s.key === writtenMealType) ?? MEAL_SLOT_ORDER[1];
            const activeFastingStatus = fastingSlotStatuses[writtenMealType];
            const activeSlotMeals = todayMealsBySlot[writtenMealType];
            const activeSlotDraft = writtenDraftsBySlot[writtenMealType];
            const activeSlotEstimate = writtenEstimatesBySlot[writtenMealType];
            const isSlotBlockedByFast =
              activeFastingStatus.isFastedSlot &&
              activeSlotMeals.length === 0 &&
              !overrideFastedSlots[writtenMealType];
            const fastedSlotsList = MEAL_SLOT_ORDER.filter(
              (s) => fastingSlotStatuses[s.key].isFastedSlot
            );
            const isBusy = writtenLoadingSlot === writtenMealType;

            return (
              <div className="space-y-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-4">
                {fastedSlotsList.length > 0 && (
                  <div className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-xs text-violet-100">
                    Jeûne <strong>{fastedSlotsList[0] ? fastingSlotStatuses[fastedSlotsList[0].key].protocolBadge : ""}</strong>{" "}
                    · <strong>{fastedSlotsList.map((s) => s.shortLabel).join(", ")}</strong> à{" "}
                    <strong>0 kcal</strong>
                  </div>
                )}

                {/* Sélecteur 2x2 mobile / 4 colonnes desktop : spacieux & lisible */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MEAL_SLOT_ORDER.map((slot) => {
                    const slotStatus = fastingSlotStatuses[slot.key];
                    const slotSavedMeals = todayMealsBySlot[slot.key];
                    const slotKcal = slotSavedMeals.reduce(
                      (sum, m) => sum + Math.round(m.caloriesCentral),
                      0
                    );
                    const slotHasDraft = writtenDraftsBySlot[slot.key].trim().length > 0;
                    const slotIsFasted =
                      slotStatus.isFastedSlot &&
                      slotSavedMeals.length === 0 &&
                      !overrideFastedSlots[slot.key];
                    const isSelected = writtenMealType === slot.key;

                    const subLabel =
                      slotSavedMeals.length > 0
                        ? `${slotKcal} kcal`
                        : slotIsFasted
                          ? "Jeûne (0)"
                          : slotHasDraft
                            ? "En cours…"
                            : "Libre";

                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => {
                          setWrittenMealType(slot.key);
                          setWrittenError(null);
                        }}
                        className={`flex flex-col items-center justify-center rounded-2xl py-2.5 px-3 text-center transition ${
                          isSelected
                            ? "bg-emerald-500 text-slate-950 shadow-sm"
                            : slotIsFasted
                              ? "border border-violet-400/35 bg-violet-500/10 text-violet-200 hover:border-violet-400"
                              : slotSavedMeals.length > 0
                                ? "border border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400"
                                : "border border-slate-600/50 bg-slate-900/60 text-slate-200 hover:border-slate-500"
                        }`}
                      >
                        <span className="text-sm font-extrabold leading-tight">
                          {slot.shortLabel}
                        </span>
                        <span
                          className={`text-xs font-semibold leading-tight mt-0.5 tabular-nums ${
                            isSelected
                              ? "text-slate-900"
                              : slotIsFasted
                                ? "text-violet-300"
                                : slotSavedMeals.length > 0
                                  ? "text-emerald-300"
                                  : slotHasDraft
                                    ? "text-amber-300"
                                    : "text-slate-400"
                          }`}
                        >
                          {subLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {writtenSavedBanner && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-100">
                    <span className="font-semibold flex-1 min-w-[180px]">{writtenSavedBanner}</span>
                    <button
                      type="button"
                      onClick={() => finishSaveAndReturnHome(writtenSavedBanner)}
                      className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      Terminé
                    </button>
                  </div>
                )}

                {activeSlotMeals.length > 0 && (
                  <div className="space-y-2 rounded-2xl border border-emerald-400/30 bg-slate-950/75 p-3">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                      <span>{activeSlotSpec.label}</span>
                      <span className="tabular-nums">
                        {activeSlotMeals.reduce((s, m) => s + Math.round(m.caloriesCentral), 0)} kcal
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {activeSlotMeals.map((meal) => (
                        <div
                          key={meal.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-white">
                              {meal.userNotes?.trim() || meal.dishTitle}
                            </p>
                            <p className="text-xs text-slate-400 tabular-nums">
                              {meal.caloriesCentral} kcal · P {meal.macros.proteinG}g · G {meal.macros.carbsG}g · L {meal.macros.fatG}g
                            </p>
                          </div>
                          {onDeleteMeal && (
                            <button
                              type="button"
                              aria-label={`Supprimer ${meal.dishTitle}`}
                              onClick={() => onDeleteMeal(meal.id)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isSlotBlockedByFast ? (
                  <div className="space-y-3 rounded-2xl border border-violet-400/35 bg-slate-950/85 p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-extrabold text-white">
                        {activeSlotSpec.label} : Jeûne (0 kcal)
                      </p>
                      <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-xs font-extrabold text-violet-200">
                        {activeFastingStatus.pillBadgeFr ?? "Jeûne actif"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {activeFastingStatus.reasonFr}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setOverrideFastedSlots((prev) => ({
                          ...prev,
                          [writtenMealType]: true,
                        }))
                      }
                      className="rounded-xl border border-slate-600/70 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-400"
                    >
                      J&apos;ai quand même mangé sur ce créneau
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-emerald-300">
                          Qu&apos;avez-vous mangé ({activeSlotSpec.shortLabel}) ?
                        </span>
                        {activeSlotDraft.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setWrittenDraftsBySlot((prev) => ({ ...prev, [writtenMealType]: "" }));
                              setWrittenEstimatesBySlot((prev) => ({ ...prev, [writtenMealType]: null }));
                              setWrittenEstimateSourceBySlot((prev) => ({ ...prev, [writtenMealType]: "" }));
                              setWrittenError(null);
                            }}
                            className="text-slate-400 hover:text-rose-300 font-semibold"
                          >
                            Effacer
                          </button>
                        )}
                      </div>
                      <ImeSafeTextarea
                        rows={3}
                        value={activeSlotDraft}
                        onValueChange={(nextText) => {
                          setWrittenDraftsBySlot((prev) => ({
                            ...prev,
                            [writtenMealType]: nextText,
                          }));
                          if (writtenEstimateSourceBySlot[writtenMealType] !== nextText.trim()) {
                            setWrittenEstimatesBySlot((prev) => ({
                              ...prev,
                              [writtenMealType]: null,
                            }));
                          }
                        }}
                        placeholder="Ex : café au lait, 2 tartines, poulet..."
                        className="w-full rounded-2xl border border-slate-600/70 bg-slate-950 p-3.5 text-base leading-relaxed text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                      <FoodAutocompleteBar
                        draft={activeSlotDraft}
                        mealType={writtenMealType}
                        onPickText={(nextText) => {
                          setWrittenDraftsBySlot((prev) => ({
                            ...prev,
                            [writtenMealType]: nextText,
                          }));
                          if (writtenEstimateSourceBySlot[writtenMealType] !== nextText.trim()) {
                            setWrittenEstimatesBySlot((prev) => ({
                              ...prev,
                              [writtenMealType]: null,
                            }));
                          }
                        }}
                      />
                    </div>

                    <div className="space-y-2">
                      {onSaveMeal && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void saveWrittenMealForSlot(writtenMealType)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          {isBusy ? "Enregistrement..." : `Enregistrer (${activeSlotSpec.shortLabel})`}
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void computeWrittenEstimateForSlot(writtenMealType)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2.5 text-xs sm:text-sm font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60"
                        >
                          <Sparkles className="h-4 w-4" />
                          {isBusy ? "Calcul..." : "Voir les calories"}
                        </button>
                        {onOpenWrittenMeal && (
                          <button
                            type="button"
                            onClick={() => {
                              setSheet(null);
                              onOpenWrittenMeal();
                            }}
                            className="inline-flex items-center justify-center rounded-2xl border border-slate-600/70 px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-200 hover:border-cyan-400"
                          >
                            Vue complète →
                          </button>
                        )}
                      </div>
                    </div>

                    {writtenError && (
                      <p className="text-xs font-semibold text-rose-300">{writtenError}</p>
                    )}

                    {activeSlotEstimate && (() => {
                      const projectedIntake =
                        todayBalance.intakeKcal + activeSlotEstimate.caloriesCentral;
                      const projectedBreakdown = computeBmrDeficitBreakdown({
                        bmrKcal: anthro.bmrKcal,
                        totalExpenditureKcal: todayBalance.totalExpenditureKcal,
                        intakeKcal: projectedIntake,
                      });
                      return (
                        <div className="space-y-3 rounded-2xl border border-emerald-400/35 bg-slate-950/90 p-3.5 text-xs">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-white text-sm">
                                {activeSlotEstimate.dishTitle}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {activeSlotEstimate.items
                                  .map((i) => `${i.name} (${i.grams} g · ${i.kcal} kcal)`)
                                  .join(" · ")}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Calories estimées ({activeSlotEstimate.analysisProvider === "openai-text" ? "Estimation IA" : "Ciqual ANSES"})
                              </p>
                              <p className="font-display text-xl font-extrabold text-emerald-300 tabular-nums">
                                ~{activeSlotEstimate.caloriesCentral} kcal
                              </p>
                              <p className="text-[10px] text-slate-400 tabular-nums">
                                Fourchette {activeSlotEstimate.caloriesMin}–{activeSlotEstimate.caloriesMax} kcal
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-900/90 p-2 tabular-nums">
                            <div>
                              <span className="text-[10px] text-slate-400 block">Protéines</span>
                              <strong className="text-emerald-300">
                                {activeSlotEstimate.macros.proteinG} g
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Glucides</span>
                              <strong className="text-cyan-300">
                                {activeSlotEstimate.macros.carbsG} g
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Lipides</span>
                              <strong className="text-amber-300">
                                {activeSlotEstimate.macros.fatG} g
                              </strong>
                            </div>
                          </div>

                          {/* Impact Métabolisme de Base & Déficit */}
                          <div className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-2.5 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="font-bold text-violet-200">
                                Impact Métabolisme de base ({anthro.bmrKcal} kcal) &amp; Déficit
                              </span>
                              <span className="font-extrabold text-cyan-300 tabular-nums">
                                Déficit jour :{" "}
                                {projectedBreakdown.netDeficitTotalKcal > 0
                                  ? `+${projectedBreakdown.netDeficitTotalKcal}`
                                  : projectedBreakdown.netDeficitTotalKcal}{" "}
                                kcal
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300">
                              Total journée avec ce repas :{" "}
                              <strong className="text-white">{projectedIntake} kcal</strong> · Écart vs MB seul :{" "}
                              <strong className="text-violet-200">
                                {projectedBreakdown.balanceVsBmrKcal >= 0 ? "+" : ""}
                                {projectedBreakdown.balanceVsBmrKcal} kcal
                              </strong>{" "}
                              · {projectedBreakdown.zoneLabelFr}
                            </p>
                          </div>

                          {onSaveMeal && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void saveWrittenMealForSlot(writtenMealType)}
                              className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                            >
                              Enregistrer dans {activeSlotSpec.label} ({activeSlotEstimate.caloriesCentral} kcal)
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            );
          })()}

          {assietteModalTab === "photo" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  onNavigateTab("scanner");
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-cyan-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-cyan-400"
              >
                <Camera className="h-4 w-4" />
                Ouvrir l&apos;appareil photo / analyser une assiette
              </button>
            </div>
          )}

          {assietteModalTab === "barcode" && (
            <div className="space-y-3 rounded-2xl border border-amber-400/25 bg-amber-500/5 p-3.5 text-xs">
              <p className="text-slate-200">
                La recherche manuelle par code EAN est <strong>100 % gratuite</strong>. Le scan instantané par caméra et la détection d&apos;enseigne sont inclus dans FolloWeight Plus.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSheet(null);
                  if (onOpenBarcode) onOpenBarcode();
                  else onNavigateTab("scanner");
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
              >
                <ScanBarcode className="h-4 w-4" />
                Saisir ou scanner un code-barres EAN
              </button>
            </div>
          )}

          {mealsWithPhotos.length === 0 ? (
            <p className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-3.5 text-xs text-slate-300">
              Aucune photo de plat enregistrée pour le moment — vos repas par écrit sont comptés dans votre bilan ci-dessus.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {mealsWithPhotos.slice(0, 6).map((meal) => (
                <button
                  key={meal.id}
                  type="button"
                  onClick={() => {
                    setSheet(null);
                    onSelectMealToInspect(meal.id);
                  }}
                  className="flex items-center gap-3 rounded-2xl border border-slate-500/20 bg-slate-500/10 p-2.5 text-left hover:border-emerald-400/50"
                >
                  <img
                    src={meal.photoDataUrl}
                    alt={meal.dishTitle}
                    className="h-16 w-16 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{meal.dishTitle}</p>
                    <p className="text-[11px] font-bold text-emerald-300 tabular-nums">
                      {meal.caloriesCentral} kcal · {meal.macros.proteinG}g prot
                    </p>
                    <p className="text-[10px] text-slate-400">{meal.dateKey}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </DetailSheet>

      {/* SHEET 7 : Corps & Sang */}
      <DetailSheet
        open={sheet === "body_blood"}
        onClose={() => setSheet(null)}
        title="Silhouette, Mensurations & Bilan Sanguin"
        subtitle="Accédez à vos 3 laboratoires spécialisés"
        size="md"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setSheet(null);
              onNavigateTab("bodylab", "measurements");
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-left"
          >
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <Ruler className="h-4 w-4 text-emerald-300" />
                Mensurations &amp; Courbe Base 100
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {latestMeasurement?.waistCm
                  ? `Dernier tour de taille : ${formatDecimalFr(latestMeasurement.waistCm)} cm`
                  : "Enregistrer vos mensurations (cm)"}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSheet(null);
              onNavigateTab("bodylab", "blood");
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4 text-left"
          >
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <FlaskConical className="h-4 w-4 text-sky-300" />
                Analyse de Bilan Sanguin (FR/SI)
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                {latestBloodPanel
                  ? `Score ${latestBloodPanel.analysis.overallScore}/100 · ${latestBloodPanel.analysis.evaluatedMarkers.length} marqueurs`
                  : "Photo d'ordonnance ou saisie biomarqueurs"}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSheet(null);
              onNavigateTab("bodylab", "photos");
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4 text-left"
          >
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-white">
                <ImageIcon className="h-4 w-4 text-violet-300" />
                Photos Avant / Après ({photosCount})
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                Stockage local chiffré sans serveur · floutage visage optionnel
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        </div>
      </DetailSheet>

      {/* SHEET 8 : Micronutriments (Cronometer) */}
      <DetailSheet
        open={sheet === "micronutrients"}
        onClose={() => setSheet(null)}
        title="Micronutriments & Plafond Sodium"
        subtitle="Vitamines, minéraux, fibres (ANSES) et plafond sel (OMS)"
        size="md"
      >
        <div className="space-y-3 text-xs">
          {[
            { label: "Fibres", val: todayBalance.macros.fiberG, target: anthro.targets.fiberG, unit: "g", color: "bg-emerald-400" },
            { label: "Sodium (plafond max)", val: todayBalance.macros.sodiumMg, target: anthro.targets.sodiumMaxMg, unit: "mg", color: sodiumStatus === "exceeded" ? "bg-rose-400" : "bg-amber-400" },
            { label: "Fer", val: todayBalance.micronutrients.ironMg, target: profile.sex === "female" ? 16 : 11, unit: "mg", color: "bg-rose-400" },
            { label: "Magnésium", val: todayBalance.micronutrients.magnesiumMg, target: 380, unit: "mg", color: "bg-violet-400" },
            { label: "Calcium", val: todayBalance.micronutrients.calciumMg, target: 950, unit: "mg", color: "bg-cyan-400" },
            { label: "Potassium", val: todayBalance.micronutrients.potassiumMg, target: 3500, unit: "mg", color: "bg-teal-400" },
            { label: "Vitamine C", val: todayBalance.micronutrients.vitCMg, target: 110, unit: "mg", color: "bg-amber-300" },
            { label: "Vitamine D", val: todayBalance.micronutrients.vitDUg, target: 15, unit: "µg", color: "bg-yellow-300" },
          ].map((m) => {
            const pct = clampRingProgress(m.val, m.target);
            return (
              <div key={m.label} className="rounded-xl bg-slate-500/10 p-3">
                <div className="flex justify-between font-bold tabular-nums">
                  <span className="text-white">
                    {m.label}
                    {m.label.startsWith("Sodium") && <InfoTip term="sodium_oms" />}
                  </span>
                  <span className="text-slate-300">
                    {Number(m.val.toFixed(1))} / {m.target} {m.unit}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-500/20">
                  <div
                    className={`vp-gpu-bar h-full w-full rounded-full ${m.color}`}
                    style={{ transform: `scaleX(${Math.max(0.03, pct)})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </DetailSheet>

      {/* SHEET 9 : Banque 7 jours (Le Secret du Poids) */}
      <DetailSheet
        open={sheet === "weekly_bank"}
        onClose={() => setSheet(null)}
        title="Banque calorique sur 7 jours"
        subtitle="Lisser les repas festifs sans jamais culpabiliser"
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-center">
            <p className="text-xs text-slate-300">
              Marge hebdomadaire actuelle <InfoTip term="weekly_bank" />
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-emerald-300 tabular-nums">
              {weeklyBank.pleasureMarginKcal >= 0 ? "+" : ""}
              {weeklyBank.pleasureMarginKcal} kcal
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              {weeklyBank.guidanceFr}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-500/10 p-3">
              <p className="text-slate-400">Consommé (7 j)</p>
              <p className="font-bold text-white tabular-nums">
                {weeklyBank.weeklyIntakeKcal.toLocaleString("fr-FR")} kcal
              </p>
            </div>
            <div className="rounded-xl bg-slate-500/10 p-3">
              <p className="text-slate-400">Budget cible (7 j)</p>
              <p className="font-bold text-white tabular-nums">
                {weeklyBank.weeklyTargetKcal.toLocaleString("fr-FR")} kcal
              </p>
            </div>
          </div>
        </div>
      </DetailSheet>

      {/* SHEET 10 : Leçon Mindset du jour */}
      <DetailSheet
        open={sheet === "mindset_coach"}
        onClose={() => setSheet(null)}
        title={todayLesson.titleFr}
        subtitle={`${todayLesson.tagFr} · Lecture ${todayLesson.durationLabel}`}
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm leading-relaxed text-slate-100">
            {todayLesson.insightFr}
          </div>
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-xs">
            <p className="font-bold text-emerald-300">Action concrète aujourd&apos;hui</p>
            <p className="mt-1 text-slate-200">{todayLesson.actionFr}</p>
            <p className="mt-2 text-[10px] text-slate-400">Réf. : {todayLesson.scienceRef}</p>
          </div>
          {onToggleMindsetToday && (
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                onToggleMindsetToday();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              <Check className="h-4 w-4" />
              {lessonDoneToday ? "Marquée comme lue ✓" : "Valider la leçon du jour"}
            </button>
          )}
        </div>
      </DetailSheet>

      {/* SHEET 11 : Personnaliser Widgets */}
      <DetailSheet
        open={sheet === "widgets_config"}
        onClose={() => setSheet(null)}
        title="Personnaliser vos widgets"
        subtitle="Affichez uniquement les indicateurs essentiels sur l'accueil"
        size="md"
      >
        <div className="space-y-2">
          {(Object.keys(WIDGET_LABELS) as DashboardWidgetId[]).map((id) => {
            const active = visibleWidgets.includes(id);
            return (
              <button
                key={id}
                type="button"
                disabled={!onToggleWidget}
                onClick={() => {
                  triggerLightHaptic();
                  onToggleWidget?.(id);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-xs font-bold transition ${
                  active
                    ? "border-emerald-400 bg-emerald-500/15 text-white"
                    : "border-slate-500/20 bg-slate-500/5 text-slate-400"
                }`}
              >
                <span>{WIDGET_LABELS[id]}</span>
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                    active
                      ? "border-emerald-400 bg-emerald-500 text-slate-950"
                      : "border-slate-500/40"
                  }`}
                >
                  {active ? <Check className="h-3 w-3" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </DetailSheet>

      {/* SHEET 12 : Changer le mode d'alimentation (Cétogène, Équilibré, Rééquilibrage, etc.) */}
      <DetailSheet
        open={sheet === "diet_mode"}
        onClose={() => setSheet(null)}
        title="Mode d'alimentation"
        subtitle="Adapte automatiquement vos macros et conseils IA"
        size="md"
      >
        <div className="space-y-2.5">
          {SPECIAL_MODE_OPTIONS.map((opt) => {
            const active = profile.specialMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onUpdateProfilePatch?.({ specialMode: opt.id });
                  finishSaveAndReturnHome(`Alimentation : ${opt.badgeFr} activé`);
                }}
                className={`w-full rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? "border-emerald-400 bg-emerald-500/15"
                    : "border-slate-500/25 bg-slate-500/5 hover:border-slate-400/50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">{opt.labelFr}</span>
                  {active && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{opt.hintFr}</p>
              </button>
            );
          })}
        </div>
      </DetailSheet>

      {/* SHEET 13 : Adapter le jeûne aujourd'hui (Journée Off / OMAD / 16:8 / etc.) */}
      <DetailSheet
        open={sheet === "day_fasting"}
        onClose={() => setSheet(null)}
        title="Mon jeûne & ma journée"
        subtitle="Passez en Journée Off ou changez de rythme en 1 clic"
        size="md"
      >
        {profile.age < 18 || Boolean(profile.pregnant) ? (
          <div className="space-y-3">
            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
              <p className="font-bold">Garde-fou santé actif</p>
              <p className="mt-1 text-slate-300">
                Le jeûne intermittent est désactivé avant 18 ans ou pendant une grossesse afin de préserver la croissance et vos apports nutritionnels.
              </p>
            </div>
            <button
              type="button"
              onClick={() => finishSaveAndReturnHome("Alimentation libre sans jeûne maintenue.")}
              className="w-full rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Compris
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-500/20 bg-slate-500/10 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setDayFastingScope("today");
                }}
                className={`rounded-xl px-3 py-2 font-bold transition ${
                  dayFastingScope === "today"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Aujourd&apos;hui seulement
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setDayFastingScope("default");
                }}
                className={`rounded-xl px-3 py-2 font-bold transition ${
                  dayFastingScope === "default"
                    ? "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                Par défaut (tous les jours)
              </button>
            </div>

            {dayFastingScope === "today" && (
              <p className="text-[11px] text-slate-400">
                Votre protocole habituel (<strong>{fasting && fasting.protocolId !== "none" ? getProtocolSpec(fasting.protocolId).badge : "Sans jeûne"}</strong>) reste enregistré et reprendra automatiquement demain matin.
              </p>
            )}

            {isDayOffToday ? (
              <button
                type="button"
                onClick={() => {
                  if (!fasting || !onUpdateFasting) return;
                  triggerLightHaptic();
                  onUpdateFasting({ ...fasting, dayOverride: null });
                  const label =
                    fasting.protocolId !== "none"
                      ? getProtocolSpec(fasting.protocolId).badge
                      : "Sans jeûne";
                  finishSaveAndReturnHome(`Protocole habituel (${label}) repris pour aujourd'hui.`);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" />
                Reprendre mon protocole habituel (
                {fasting && fasting.protocolId !== "none"
                  ? getProtocolSpec(fasting.protocolId).badge
                  : "Sans jeûne"}
                )
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!fasting || !onUpdateFasting) return;
                  triggerLightHaptic();
                  onUpdateFasting({
                    ...fasting,
                    dayOverride: {
                      dateKey: todayBalance.dateKey,
                      mode: "day_off",
                    },
                  });
                  finishSaveAndReturnHome(
                    "Journée Off activée pour aujourd'hui — tous les repas sont ouverts."
                  );
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                <PauseCircle className="h-4 w-4" />
                Passer en Journée Off (pause aujourd&apos;hui)
              </button>
            )}

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {dayFastingScope === "today"
                  ? "Ou choisir un autre jeûne pour aujourd'hui"
                  : "Choisir votre protocole quotidien"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_FASTING_PROTOCOLS.map((protoId) => {
                  const isNone = protoId === "none";
                  const spec = isNone ? null : getProtocolSpec(protoId);
                  const title = isNone ? "Sans jeûne" : spec!.title;
                  const subtitle = isNone
                    ? "Alimentation sans fenêtre horaire"
                    : spec!.subtitle;
                  const currentTodayProto = isDayOffToday
                    ? null
                    : activeDayOverride?.mode === "protocol" && activeDayOverride.protocolId
                      ? activeDayOverride.protocolId
                      : fasting?.protocolId ?? "none";
                  const active =
                    dayFastingScope === "today"
                      ? currentTodayProto === protoId
                      : fasting?.protocolId === protoId && !activeDayOverride;

                  return (
                    <button
                      key={protoId}
                      type="button"
                      onClick={() => {
                        if (!fasting || !onUpdateFasting) return;
                        triggerLightHaptic();
                        if (dayFastingScope === "today") {
                          const matchesDefault = fasting.protocolId === protoId;
                          onUpdateFasting({
                            ...fasting,
                            dayOverride: matchesDefault
                              ? null
                              : {
                                  dateKey: todayBalance.dateKey,
                                  mode: "protocol",
                                  protocolId: protoId,
                                },
                          });
                          finishSaveAndReturnHome(
                            matchesDefault
                              ? `Retour sur ${isNone ? "Sans jeûne" : spec!.badge} aujourd'hui.`
                              : `${isNone ? "Sans jeûne" : spec!.badge} appliqué pour aujourd'hui.`
                          );
                        } else {
                          const hours = isNone
                            ? { fastHours: 0, eatHours: 24 }
                            : { fastHours: spec!.fastHours, eatHours: spec!.eatHours };
                          onUpdateFasting(
                            {
                              ...fasting,
                              protocolId: protoId,
                              fastHours: hours.fastHours,
                              eatHours: hours.eatHours,
                              activeStartIso: isNone ? null : fasting.activeStartIso,
                              plannedStartIso: isNone ? null : fasting.plannedStartIso,
                              eatingWindowStartIso: isNone ? null : fasting.eatingWindowStartIso,
                              dayOverride: null,
                            },
                            protoId
                          );
                          finishSaveAndReturnHome(
                            `Protocole quotidien mis à jour : ${isNone ? "Sans jeûne" : spec!.title}.`
                          );
                        }
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-emerald-400 bg-emerald-500/15"
                          : "border-slate-500/20 bg-slate-500/5 hover:border-slate-400/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-white">{title}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-400">{subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {onNavigateFasting && (
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setSheet(null);
                  onNavigateFasting();
                }}
                className="w-full rounded-2xl border border-slate-500/25 bg-slate-500/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-emerald-400/50"
              >
                Ouvrir le minuteur &amp; réglages horaires complets →
              </button>
            )}
          </div>
        )}
      </DetailSheet>

      {/* SHEET 14 : Santé Connect · Ma montre */}
      <DetailSheet
        open={sheet === "health_connect"}
        onClose={() => setSheet(null)}
        title="Santé Connect · Ma montre"
        subtitle="Synchronisation automatique Android (Huawei, Samsung, Garmin, Fitbit, Zepp…)"
        icon={<HeartPulse className="h-5 w-5 text-emerald-300" />}
        size="md"
      >
        {(() => {
          const hcLinked = isHealthConnectWearableLinked(wearable);
          const syncRel = formatLastSyncRelativeFr(wearable?.lastSyncAt, nowMs);
          const hasMeasuredDist = wearable?.syncedDistanceKmToday !== undefined;
          const distKm = hasMeasuredDist
            ? wearable!.syncedDistanceKmToday!
            : todayBalance.stepDistanceKm;

          return (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5">
                <div>
                  <p className="font-bold text-white">
                    {hcLinked ? "Google Health Connect lié" : "Health Connect prêt à lier"}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Dernière synchro : {syncRel}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    hcLinked
                      ? "bg-emerald-500 text-slate-950"
                      : "bg-amber-400/20 text-amber-200 border border-amber-400/35"
                  }`}
                >
                  {hcLinked ? "Actif" : "À lier"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-slate-500/10 p-3">
                  <p className="text-slate-400">Pas aujourd&apos;hui</p>
                  <p className="font-display text-xl font-extrabold text-white tabular-nums">
                    {todayBalance.rawSteps.toLocaleString("fr-FR")}
                  </p>
                  <p className="text-[11px] text-emerald-300">
                    Objectif {profile.dailyStepGoal.toLocaleString("fr-FR")}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 p-3">
                  <p className="text-slate-400">Calories actives</p>
                  <p className="font-display text-xl font-extrabold text-amber-300 tabular-nums">
                    {wearable?.syncedActiveKcalToday !== undefined
                      ? `+${wearable.syncedActiveKcalToday} kcal`
                      : "—"}
                  </p>
                  <p className="text-[11px] text-slate-400">Énergie montre</p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 p-3">
                  <p className="text-slate-400">Distance</p>
                  <p className="font-display text-xl font-extrabold text-cyan-300 tabular-nums">
                    {formatDecimalFr(distKm)} km
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {hasMeasuredDist ? "Mesurée Health Connect" : "Estimée depuis les pas"}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-500/10 p-3">
                  <p className="text-slate-400">Cardio / Pesée</p>
                  <p className="font-display text-xl font-extrabold text-rose-300 tabular-nums">
                    {wearable?.lastHeartRateBpm ? `${wearable.lastHeartRateBpm} BPM` : "—"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {wearable?.syncedWeightKgToday !== undefined
                      ? `Pesée : ${formatDecimalFr(wearable.syncedWeightKgToday)} kg`
                      : "Dernier relevé"}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-3.5 space-y-1.5">
                <p className="font-extrabold text-cyan-200">
                  Montre Huawei / Honor (HMS Core) ?
                </p>
                <p className="leading-relaxed text-slate-300">
                  Les montres Huawei utilisent Huawei Santé (HMS) et ne synchronisent pas directement vers Google Health Connect. Pour une synchro auto immédiate aujourd&apos;hui, utilisez l&apos;app passerelle <strong>Health Sync</strong> (Google Play) entre Huawei Santé et Santé Connect — ou la <strong>Capture IA</strong> dans Montres &amp; Capteurs.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={hcRefreshing}
                  onClick={() => void handleRefreshHealthConnect()}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${hcRefreshing ? "animate-spin" : ""}`} />
                  {hcRefreshing ? "Synchronisation..." : "Synchroniser maintenant"}
                </button>
                {onOpenWearables && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheet(null);
                      onOpenWearables();
                    }}
                    className="rounded-2xl border border-slate-500/35 bg-slate-500/10 px-4 py-3 text-xs font-bold text-slate-100 hover:border-cyan-400/50"
                  >
                    Configurer dans Montres &amp; Capteurs
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </DetailSheet>
    </div>
    </Home3DRegistryProvider>
  );
}
