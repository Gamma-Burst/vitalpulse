"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Camera,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Droplets,
  FlaskConical,
  HeartPulse,
  Image as ImageIcon,
  PenLine,
  Play,
  Plus,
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
  MealEntry,
  MealType,
  ScaleDecoderInsight,
  UserProfile,
  WearableSyncState,
  WeightTrendPoint,
} from "@/types/vitalpulse";
import type { GoalEvaluationSnapshot } from "@/lib/goals-celebration-engine";
import type { BodyLabSubTab } from "@/components/BodyLabView";
import { EnergyActivityChart } from "@/components/EnergyActivityChart";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { InfoTip } from "@/components/ui/InfoTip";
import { resolveFastingProtocolGlossaryId } from "@/data/glossary-terms";
import { HeroEnergyOrb, LiveTileIcon } from "@/components/ui/LiveMetricVisuals";
import {
  AnimatedNumber,
  CelebrationBurst,
  SPRING_GENTLE,
  SPRING_PILL,
  SPRING_SNAPPY,
} from "@/components/ui/MotionPrimitives";
import { formatDecimalFr } from "@/lib/decimal-utils";
import {
  computeFastingLiveStatus,
  formatAllowedDurationFr,
  formatClockHm,
  getDefaultActiveMealSlot,
  getFastingMealSlotStatuses,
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

export type HomeCategory = "all" | "weight" | "nutrition" | "sport" | "health";

const HOME_CATEGORIES: Array<{
  id: HomeCategory;
  labelFr: string;
  emoji: string;
}> = [
  { id: "all", labelFr: "Tout", emoji: "✨" },
  { id: "weight", labelFr: "Perdre du poids", emoji: "⚖️" },
  { id: "nutrition", labelFr: "Nutrition & Diète", emoji: "🥗" },
  { id: "sport", labelFr: "Sport & Sorties", emoji: "🏃" },
  { id: "health", labelFr: "Santé & Coach", emoji: "❤️" },
];

const CATEGORY_WIDGETS: Record<HomeCategory, DashboardWidgetId[] | null> = {
  all: null,
  weight: ["weight_ema", "fasting", "weekly_bank", "body_blood"],
  nutrition: ["barcode_meals", "hydration", "fasting", "micronutrients", "weekly_bank"],
  sport: ["steps_watch"],
  health: ["body_blood", "mindset_coach", "micronutrients", "hydration"],
};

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
  onOpenBarcode?: () => void;
  onToggleMindsetToday?: () => void;
  onNavigateFasting?: () => void;
  onSetWaterToday?: (ml: number) => void;
  onUpdateProfilePatch?: (patch: Partial<UserProfile>) => void;
  onUpdateTodaySteps?: (steps: number) => void;
  onNotifySaved?: (messageFr: string) => void;
  challenges?: CustomChallenge[];
  goalEvaluations?: Record<string, GoalEvaluationSnapshot>;
  onOpenGoalsModal?: () => void;
  onToggleChallengeToday?: (id: string) => void;
  onSaveMeal?: (meal: MealEntry) => void;
  todayMeals?: MealEntry[];
  onDeleteMeal?: (mealId: string) => void;
  onOpenWrittenMeal?: () => void;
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
  | "fasting"
  | "hydration"
  | "steps_watch"
  | "weight_ema"
  | "barcode_meals"
  | "body_blood"
  | "micronutrients"
  | "weekly_bank"
  | "mindset_coach"
  | "widgets_config";

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  fasting: "Jeûne & OMAD",
  hydration: "Hydratation",
  steps_watch: "Pas & Montre",
  weight_ema: "Poids lissé EMA",
  barcode_meals: "Assiettes & Scan",
  body_blood: "Corps & Sang",
  micronutrients: "Micronutriments",
  weekly_bank: "Banque 7 jours",
  mindset_coach: "Leçon du jour",
};

const DEFAULT_FALLBACK_WIDGETS: DashboardWidgetId[] = [
  "fasting",
  "hydration",
  "steps_watch",
  "weight_ema",
  "barcode_meals",
  "body_blood",
  "micronutrients",
  "weekly_bank",
  "mindset_coach",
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
  onOpenBarcode,
  onToggleMindsetToday,
  onNavigateFasting,
  onSetWaterToday,
  onUpdateProfilePatch,
  onUpdateTodaySteps,
  onNotifySaved,
  challenges = [],
  goalEvaluations = {},
  onOpenGoalsModal,
  onToggleChallengeToday,
  onSaveMeal,
  todayMeals = [],
  onDeleteMeal,
  onOpenWrittenMeal,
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
  const [homeCategory, setHomeCategory] = useState<HomeCategory>("all");
  const [showScienceBar, setShowScienceBar] = useState(false);
  const [waterSplashTick, setWaterSplashTick] = useState(0);

  useEffect(() => {
    try {
      const saved = window.sessionStorage?.getItem("fw_home_category") as HomeCategory | null;
      if (saved && ["all", "weight", "nutrition", "sport", "health"].includes(saved)) {
        setHomeCategory(saved);
      }
    } catch {
      // noop
    }
  }, []);

  function selectHomeCategory(cat: HomeCategory) {
    triggerLightHaptic();
    setHomeCategory(cat);
    try {
      window.sessionStorage?.setItem("fw_home_category", cat);
    } catch {
      // noop
    }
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
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [fasting]);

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
    if (profile.specialMode === "ketogenic") {
      return { label: "Cétogène (Keto)", cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300" };
    }
    if (profile.specialMode === "high_protein_athlete" || profile.primaryGoal === "athletic_performance") {
      return { label: "Sport & Performance", cls: "border-orange-400/35 bg-orange-500/15 text-orange-200" };
    }
    if (profile.primaryGoal === "muscle_gain") {
      return { label: "Prise de masse propre", cls: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200" };
    }
    if (profile.specialMode === "rebalancing" || profile.primaryGoal === "rebalancing") {
      return { label: "Rééquilibrage", cls: "border-sky-400/35 bg-sky-500/15 text-sky-300" };
    }
    if (profile.specialMode === "glp1_muscle_guard") {
      return { label: "GLP-1 Protection", cls: "border-violet-400/35 bg-violet-500/15 text-violet-300" };
    }
    if (profile.specialMode === "glycemic_shield") {
      return { label: "Bouclier glycémique", cls: "border-amber-400/35 bg-amber-500/15 text-amber-300" };
    }
    if (profile.specialMode === "cardio_low_sodium") {
      return { label: "Cardio <1500mg Na", cls: "border-rose-400/35 bg-rose-500/15 text-rose-300" };
    }
    return null;
  }, [profile.primaryGoal, profile.specialMode]);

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
  const heroGaugeMaxKcal = Math.max(
    todayBalance.totalExpenditureKcal,
    todayBalance.intakeKcal,
    anthro.bmrKcal + 400,
    1800
  );
  const bmrWidthPct = Math.min(100, Math.round((anthro.bmrKcal / heroGaugeMaxKcal) * 100));
  const totalExpWidthPct = Math.min(
    100,
    Math.round((todayBalance.totalExpenditureKcal / heroGaugeMaxKcal) * 100)
  );
  const actWidthPct = Math.max(0, totalExpWidthPct - bmrWidthPct);
  const intakeWidthPct = Math.min(
    100,
    Math.round((todayBalance.intakeKcal / heroGaugeMaxKcal) * 100)
  );
  const visibleWidgets =
    enabledWidgets.length > 0 ? enabledWidgets : DEFAULT_FALLBACK_WIDGETS;
  const catAllow = CATEGORY_WIDGETS[homeCategory];
  const catFiltered = catAllow
    ? catAllow.filter((id) => visibleWidgets.includes(id))
    : visibleWidgets;
  const displayedWidgets =
    catAllow && catFiltered.length === 0 ? catAllow : catFiltered;
  const showEnergyHero =
    homeCategory === "all" || homeCategory === "weight" || homeCategory === "nutrition";
  const showQuickMealBar =
    homeCategory === "all" || homeCategory === "nutrition";
  const showSportLauncher =
    homeCategory === "all" || homeCategory === "sport";
  const showFastingBanner =
    homeCategory === "all" || homeCategory === "weight" || homeCategory === "nutrition";
  const showGoalsBlock =
    (homeCategory === "all" || homeCategory === "weight" || homeCategory === "sport") &&
    (Boolean(onOpenGoalsModal) || challenges.length > 0);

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

  return (
    <div className="space-y-4">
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

      {/* Bandeau supérieur épuré : Salutation + Ruban 7 jours + Config Widgets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-slate-400">
              Bonjour <strong className="text-white">{profile.name}</strong> · IMC {anthro.bmi}
              <InfoTip term="bmi" />
            </p>
            {dietBadge && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${dietBadge.cls}`}
              >
                {dietBadge.label}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5" aria-label="Régularité 7 derniers jours">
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab("fw_ai")}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            FW AI
          </button>
          <button
            type="button"
            onClick={() => openSheet("widgets_config")}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-500/25 bg-slate-500/10 px-3.5 py-1.5 text-xs font-bold text-slate-200 hover:border-emerald-400/40"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
            Widgets ({visibleWidgets.length})
          </button>
        </div>
      </div>

      {/* Catégories Accueil rapides (Perdre du poids · Nutrition · Sport · Santé) */}
      <div
        role="tablist"
        aria-label="Catégories de l'accueil"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {HOME_CATEGORIES.map((cat) => {
          const active = homeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectHomeCategory(cat.id)}
              className={`relative overflow-hidden shrink-0 inline-flex items-center rounded-2xl border px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? "border-emerald-400 text-slate-950"
                  : "border-slate-500/25 bg-slate-500/10 text-slate-200 hover:border-emerald-400/45"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="home-category-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-2xl bg-emerald-500 shadow-sm"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <span>{cat.emoji}</span>
                <span>{cat.labelFr}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Bandeau temps réel Jeûne / Fenêtre repas autorisée */}
      {showFastingBanner && fasting && fasting.protocolId !== "none" && fastingLive && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-3xl border px-4 py-3 transition-all ${
            fastingLive.mode === "eating_window"
              ? "border-emerald-400/45 bg-emerald-500/12 shadow-[0_0_24px_rgba(16,185,129,0.16)]"
              : fastingLive.mode === "fasting"
                ? "border-amber-400/40 bg-amber-500/10"
                : "border-cyan-400/35 bg-cyan-500/10"
          }`}
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                  fastingLive.mode === "eating_window"
                    ? "bg-emerald-400/20 text-emerald-200"
                    : fastingLive.mode === "fasting"
                      ? "bg-amber-400/20 text-amber-200"
                      : "bg-cyan-400/20 text-cyan-200"
                }`}
              >
                {fastingLive.mode === "eating_window"
                  ? `Autorisé à manger · ${fastingLive.protocol.badge}`
                  : fastingLive.mode === "fasting"
                    ? `En période de jeûne · ${fastingLive.protocol.badge}`
                    : fastingLive.mode === "scheduled"
                      ? `Jeûne planifié · ${fastingLive.protocol.badge}`
                      : `${fastingLive.protocol.badge} prêt`}
              </span>
              <InfoTip term={resolveFastingProtocolGlossaryId(fasting.protocolId)} />
              {fasting.dailyScheduleEnabled && fasting.eatingWindowStartHm && (
                <span className="text-[11px] font-medium text-slate-300">
                  Cycle quotidien · repas à {fasting.eatingWindowStartHm}
                </span>
              )}
            </div>
            <p className="text-sm font-extrabold text-white">
              {fastingLive.mode === "eating_window"
                ? `Vous êtes autorisé à manger pendant ${formatAllowedDurationFr(
                    fastingLive.eatWindowHours
                  )} · reste ${fastingLive.countdownHms}`
                : fastingLive.mode === "fasting"
                  ? `${fastingLive.currentPhase.titleFr} (${fastingLive.currentPhase.shortBadge}) · encore ${fastingLive.countdownHms}`
                  : fastingLive.mode === "scheduled"
                    ? `${fastingLive.headlineFr} · début dans ${fastingLive.countdownHms}`
                    : "Activez le cycle automatique ou démarrez votre minuteur"}
            </p>
            <p className="text-[11px] text-slate-300">
              {fastingLive.mode === "eating_window"
                ? `Fin de fenêtre repas / reprise du jeûne à ${
                    fastingLive.endIso ? formatClockHm(fastingLive.endIso) : "--:--"
                  }`
                : fastingLive.mode === "fasting"
                  ? `Vous serez autorisé à manger à ${
                      fastingLive.endIso ? formatClockHm(fastingLive.endIso) : "--:--"
                    } pendant ${formatAllowedDurationFr(fastingLive.eatWindowHours)}`
                  : fastingLive.currentPhase.physiologicalSummaryFr}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onNavigateFasting) onNavigateFasting();
              else onNavigateTab("fasting");
            }}
            className="shrink-0 rounded-2xl border border-white/15 bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-white hover:border-emerald-400/50 hover:text-emerald-200"
          >
            Minuteur &amp; cycle →
          </button>
        </div>
      )}

      {/* HERO ENERGIE LEAN : 1 Orbe + 3 chiffres + 3 barres macro -> clic = DetailSheet complet */}
      {showEnergyHero && (
      <motion.section
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <button
          type="button"
          onClick={() => openSheet("energy")}
          className="vp-card-accent group w-full rounded-3xl p-4 sm:p-6 text-left transition hover:border-emerald-400/50 active:scale-[0.995]"
        >
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between">
            <HeroEnergyOrb
              consumedKcal={todayBalance.intakeKcal}
              targetKcal={todayBalance.targetIntakeKcal}
              burnedKcal={activeBurnedKcal}
              size={156}
            />

            <div className="w-full flex-1 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center sm:text-left">
                <div>
                  <p className="text-[11px] text-slate-400">Mangé</p>
                  <p className="font-display text-lg font-extrabold text-white tabular-nums">
                    <AnimatedNumber value={todayBalance.intakeKcal} />{" "}
                    <span className="text-[11px] font-normal text-slate-400">kcal</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">
                    Brûlé au repos <InfoTip term="bmr" />
                  </p>
                  <p className="font-display text-lg font-extrabold text-violet-300 tabular-nums">
                    {anthro.bmrKcal.toLocaleString("fr-FR")}{" "}
                    <span className="text-[11px] font-normal text-slate-400">kcal</span>
                  </p>
                  <p className="text-[10px] text-slate-400 tabular-nums">
                    {bmrBreakdown.bmrSharePct}% au repos (MB)
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Brûlé aujourd&apos;hui</p>
                  <p className="font-display text-lg font-extrabold text-emerald-300 tabular-nums">
                    <AnimatedNumber value={todayBalance.totalExpenditureKcal} />{" "}
                    <span className="text-[11px] font-normal text-slate-400">kcal</span>
                  </p>
                  <p className="text-[10px] text-emerald-300/80 tabular-nums">
                    dont +{activeBurnedKcal} act. · PAL {bmrBreakdown.palObserved.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">
                    Écart du jour <InfoTip term="net_balance" />
                  </p>
                  <p
                    className={`font-display text-lg font-extrabold tabular-nums ${
                      todayBalance.netBalanceKcal <= 0 ? "text-cyan-300" : "text-amber-300"
                    }`}
                  >
                    {todayBalance.netBalanceKcal > 0
                      ? `+${todayBalance.netBalanceKcal}`
                      : todayBalance.netBalanceKcal}{" "}
                    <span className="text-[11px] font-normal text-slate-400">kcal</span>
                  </p>
                  <p className="text-[10px] text-slate-400 tabular-nums">
                    {todayBalance.intakeKcal > 0
                      ? `vs repos : ${bmrBreakdown.balanceVsBmrKcal >= 0 ? "+" : ""}${bmrBreakdown.balanceVsBmrKcal} kcal`
                      : `Repos seul : −${anthro.bmrKcal} kcal`}
                  </p>
                </div>
              </div>

              {/* Barre scientifique repliable : allège l'écran d'accueil sans perdre le détail */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-2xl border border-violet-400/25 bg-slate-950/65 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-violet-100">
                    {bmrBreakdown.zoneLabelFr}
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => setShowScienceBar((v) => !v)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setShowScienceBar((v) => !v);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold text-violet-100 cursor-pointer hover:bg-violet-500/25"
                  >
                    {showScienceBar ? "Masquer détail scientifique" : "Détail scientifique (MB · EFSA · ANSES)"}
                    {showScienceBar ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </span>
                </div>

                <AnimatePresence initial={false}>
                  {showScienceBar && (
                    <motion.div
                      key="science-bar-body"
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={SPRING_GENTLE}
                      className="overflow-hidden space-y-2"
                    >
                      <div className="text-[10px] text-slate-400">
                        Mifflin-St Jeor · EFSA 2013 (Henry {anthro.bmrHenryKcal ?? anthro.bmrKcal} kcal) · ANSES · NIH
                      </div>
                      <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-800/90">
                        <div
                          className="absolute inset-y-0 left-0 bg-violet-500/85"
                          style={{ width: `${bmrWidthPct}%` }}
                        />
                        <div
                          className="absolute inset-y-0 bg-emerald-500/85"
                          style={{ left: `${bmrWidthPct}%`, width: `${actWidthPct}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-0.5 bg-white/90"
                          style={{ left: `${bmrWidthPct}%` }}
                          title={`Métabolisme de base : ${anthro.bmrKcal} kcal`}
                        />
                      </div>
                      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800/75">
                        <div
                          className={`absolute inset-y-0 left-0 rounded-full ${
                            todayBalance.intakeKcal === 0
                              ? "bg-slate-600"
                              : todayBalance.intakeKcal < anthro.bmrKcal
                                ? "bg-amber-400"
                                : todayBalance.netBalanceKcal <= 0
                                  ? "bg-cyan-400"
                                  : "bg-rose-400"
                          }`}
                          style={{ width: `${Math.max(todayBalance.intakeKcal > 0 ? 2 : 0, intakeWidthPct)}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-0.5 bg-violet-300"
                          style={{ left: `${bmrWidthPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
                        <span>
                          <span className="inline-block h-2 w-2 rounded-xs bg-violet-400 mr-1" />
                          MB repos {anthro.bmrKcal} +{" "}
                          <span className="inline-block h-2 w-2 rounded-xs bg-emerald-400 mx-1" />
                          Activité/TEF {bmrBreakdown.activityAboveBmrKcal} ={" "}
                          <strong className="text-white">{todayBalance.totalExpenditureKcal} kcal</strong>
                        </span>
                        <span>
                          <span className="inline-block h-2 w-2 rounded-xs bg-cyan-400 mr-1" />
                          {bmrBreakdown.scientificNoteFr}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>
                    {todayBalance.mealsCount} repas · Cible {todayBalance.targetIntakeKcal} kcal/j
                  </span>
                  {todayBalance.sportRefuelKcal > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/35 bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-200">
                      +{todayBalance.sportRefuelKcal} kcal ravitaillement sport{" "}
                      <InfoTip term="athletic_refuel" />
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300 group-hover:translate-x-0.5 transition">
                  Courbes &amp; détails
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          </div>
        </button>
      </motion.section>
      )}

      {/* Lanceur Direct Activité Sportive (Course · Vélo · Marche · Bip & Coach vocal chaque km) */}
      {showSportLauncher && (
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            onNavigateTab("activity");
          }}
          className="vp-card w-full flex flex-wrap items-center justify-between gap-3 rounded-3xl border-emerald-400/40 bg-emerald-500/10 px-4 py-3.5 text-left hover:border-emerald-400/75 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-md">
              <Play className="h-4 w-4 fill-current" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white">
                Lancer une sortie sport (Course · Vélo · Marche)
              </p>
              <p className="text-[11px] text-emerald-200/90 truncate">
                Chrono GPS, calories nettes en direct + bip &amp; coach vocal à chaque kilomètre
              </p>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 rounded-2xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950">
            Démarrer
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </button>
      )}

      {/* Accès directs Santé & Coach quand catégorie Santé sélectionnée */}
      {homeCategory === "health" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab("fw_ai")}
            className="vp-card flex items-center justify-between rounded-2xl border-emerald-400/35 p-3.5 text-left hover:border-emerald-400/65"
          >
            <div>
              <p className="text-xs font-extrabold text-white">Coach FW AI</p>
              <p className="text-[11px] text-slate-400">Questions nutrition &amp; bilans</p>
            </div>
            <Sparkles className="h-4 w-4 text-emerald-300" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("bodylab", "blood")}
            className="vp-card flex items-center justify-between rounded-2xl border-rose-400/35 p-3.5 text-left hover:border-rose-400/65"
          >
            <div>
              <p className="text-xs font-extrabold text-white">Analyse Bilan Sanguin</p>
              <p className="text-[11px] text-slate-400">Glycémie, lipides, foie &amp; rein</p>
            </div>
            <HeartPulse className="h-4 w-4 text-rose-300" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("medical")}
            className="vp-card flex items-center justify-between rounded-2xl border-cyan-400/35 p-3.5 text-left hover:border-cyan-400/65"
          >
            <div>
              <p className="text-xs font-extrabold text-white">Veille Scientifique</p>
              <p className="text-[11px] text-slate-400">Études PubMed, OMS &amp; ANSES</p>
            </div>
            <FlaskConical className="h-4 w-4 text-cyan-300" />
          </button>
        </div>
      )}

      {/* Raccourcis rapides Écrit (Gratuit) / Photo / Code-barres / Frigo */}
      {showQuickMealBar && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            openSheet("barcode_meals");
          }}
          className="vp-card flex items-center justify-center gap-2 rounded-2xl border-emerald-400/30 px-3 py-2.5 text-xs font-bold text-white hover:border-emerald-400/60"
        >
          <PenLine className="h-4 w-4 text-emerald-300" />
          <span className="truncate">Repas écrit</span>
          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
            GRATUIT
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            onNavigateTab("scanner");
          }}
          className="vp-card flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold text-white hover:border-emerald-400/40"
        >
          <Camera className="h-4 w-4 text-emerald-400" />
          <span className="truncate">Photo Plat</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            if (onOpenBarcode) onOpenBarcode();
            else onNavigateTab("scanner");
          }}
          className="vp-card flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold text-white hover:border-amber-400/40"
        >
          <ScanBarcode className="h-4 w-4 text-amber-300" />
          <span className="truncate">Code-barres</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            onNavigateTab("fridge");
          }}
          className="vp-card flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-xs font-bold text-white hover:border-cyan-400/40"
        >
          <ChefHat className="h-4 w-4 text-cyan-300" />
          <span className="truncate">Photo Frigo</span>
        </button>
      </div>
      )}

      {/* MES OBJECTIFS PERSONNELS & FÉLICITATIONS (1 clic depuis l'Accueil) */}
      {showGoalsBlock && (() => {
        const activeGoals = challenges.filter((c) => c.active);
        const reachedTodayCount = activeGoals.filter(
          (c) => goalEvaluations[c.id]?.reachedToday
        ).length;
        const topGoals = activeGoals.slice(0, 3);

        return (
          <section className="vp-card rounded-3xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-300" />
                <h2 className="text-sm font-extrabold text-white">
                  Mes Objectifs
                </h2>
                {activeGoals.length > 0 && (
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                    {reachedTodayCount}/{activeGoals.length} atteints
                  </span>
                )}
              </div>
              {onOpenGoalsModal && (
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    onOpenGoalsModal();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter / Gérer
                </button>
              )}
            </div>

            {topGoals.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-500/20 bg-slate-500/5 px-3 py-2.5 text-xs text-slate-300">
                <span>
                  Définissez vos propres objectifs (pas, eau, poids cible, habitude perso) pour recevoir des encouragements !
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {topGoals.map((goal) => {
                  const snap = goalEvaluations[goal.id];
                  const reached = snap?.reachedToday ?? false;
                  const pct = snap?.progressPct ?? (reached ? 100 : 0);
                  const isManual =
                    goal.metric === "custom" || goal.metric === "no_nova4";

                  return (
                    <div
                      key={goal.id}
                      className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 text-xs ${
                        reached
                          ? "border-emerald-400/45 bg-emerald-500/10"
                          : "border-slate-500/20 bg-slate-500/5"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">
                            {goal.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400 tabular-nums">
                            {snap?.currentLabelFr ?? `${goal.targetValue} ${goal.unit}`}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-extrabold tabular-nums ${
                            reached ? "text-emerald-300" : "text-amber-300"
                          }`}
                        >
                          {pct} %
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            reached ? "bg-emerald-400" : "bg-amber-400"
                          }`}
                          style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {snap && snap.streakDays > 0
                            ? `🔥 Série ${snap.streakDays} j`
                            : `${goal.completedDates.length}/${goal.durationDays} j`}
                        </span>
                        {isManual && onToggleChallengeToday ? (
                          <button
                            type="button"
                            onClick={() => {
                              triggerLightHaptic();
                              onToggleChallengeToday(goal.id);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                              reached
                                ? "bg-emerald-500 text-slate-950"
                                : "border border-slate-500/35 bg-slate-500/15 text-slate-200 hover:border-emerald-400"
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            {reached ? "Atteint" : "Valider"}
                          </button>
                        ) : (
                          onOpenGoalsModal && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerLightHaptic();
                                onOpenGoalsModal();
                              }}
                              className="text-[10px] font-bold text-emerald-300 hover:underline"
                            >
                              {reached ? "Validé ✓" : "Détails"}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}

      {/* GRILLE BENTO DES WIDGETS PERSONNALISABLES (Lean : 1 icône animée + 1 chiffre clé) */}
      <motion.div
        key={`bento-${homeCategory}`}
        initial={shouldReduceMotion ? undefined : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_GENTLE}
        className="grid grid-cols-2 gap-3 lg:grid-cols-3"
      >
        {displayedWidgets.includes("fasting") && (
          <button
            type="button"
            onClick={() => openSheet("fasting")}
            className={`vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left ${
              fastingLive?.mode === "eating_window"
                ? "border-emerald-400/50 hover:border-emerald-400/75"
                : "hover:border-amber-400/45"
            }`}
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon
                kind="fasting"
                ratio={fastingLive?.progress ?? 0.25}
                active={fastingLive?.mode === "fasting" || fastingLive?.mode === "eating_window"}
              />
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  fastingLive?.mode === "eating_window"
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-400/30 bg-amber-500/15 text-amber-300"
                }`}
              >
                {fastingLive?.protocol.badge || "16:8"}
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">
                {fastingLive?.mode === "eating_window"
                  ? "Fenêtre repas ouverte"
                  : fastingLive?.mode === "fasting"
                    ? "Jeûne en cours"
                    : `Jeûne ${fastingLive?.protocol.badge || "16:8"}`}
                <InfoTip term={resolveFastingProtocolGlossaryId(fasting?.protocolId)} />
              </p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {fastingLive?.mode === "fasting" || fastingLive?.mode === "eating_window"
                  ? fastingLive.countdownHms
                  : fastingLive?.mode === "scheduled"
                    ? "Planifié"
                    : "Prêt"}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {fastingLive?.mode === "eating_window"
                  ? `Autorisé ${formatAllowedDurationFr(fastingLive.eatWindowHours)}`
                  : fastingLive?.mode === "fasting"
                    ? `${fastingLive.currentPhase.titleFr} · repas ${
                        fastingLive.endIso ? formatClockHm(fastingLive.endIso) : ""
                      }`
                    : "Chrono & 6 phases"}
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("hydration") && (
          <div className="vp-card relative overflow-hidden flex flex-col justify-between gap-2 rounded-3xl p-4">
            <CelebrationBurst triggerKey={waterSplashTick} variant="water" />
            <button
              type="button"
              onClick={() => openSheet("hydration")}
              className="flex flex-col items-start gap-2.5 text-left"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <LiveTileIcon
                  kind="hydration"
                  ratio={clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl)}
                  splashTrigger={waterSplashTick}
                />
                <span className="text-[11px] font-bold text-sky-300 tabular-nums">
                  {Math.round(
                    clampRingProgress(todayBalance.waterMl, anthro.targets.waterMl) * 100
                  )}{" "}
                  %
                </span>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <span>Hydratation</span>
                  <InfoTip term="hydration_efsa" />
                </p>
                <p className="font-display text-lg font-extrabold text-white tabular-nums">
                  <AnimatedNumber value={todayBalance.waterMl} suffix=" mL" />
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Cible {anthro.targets.waterMl} mL
                </p>
              </div>
            </button>
            <motion.button
              type="button"
              whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                triggerLightHaptic();
                setWaterSplashTick((t) => t + 1);
                onAddWater(250);
              }}
              className="w-full rounded-xl bg-sky-500/15 py-1.5 text-xs font-bold text-sky-300 border border-sky-400/30 hover:bg-sky-500/25"
            >
              +250 mL
            </motion.button>
          </div>
        )}

        {displayedWidgets.includes("steps_watch") && (
          <button
            type="button"
            onClick={() => openSheet("steps_watch")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-emerald-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon
                kind="steps_watch"
                ratio={clampRingProgress(todayBalance.rawSteps, profile.dailyStepGoal)}
              />
              {wearable?.lastHeartRateBpm ? (
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300 tabular-nums">
                  {wearable.lastHeartRateBpm} BPM
                </span>
              ) : (
                <Watch className="h-4 w-4 text-slate-400" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">Pas &amp; Montre</p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                <AnimatedNumber value={todayBalance.rawSteps} />
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Objectif {profile.dailyStepGoal.toLocaleString("fr-FR")} ·{" "}
                {todayBalance.stepDistanceKm} km
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("weight_ema") && (
          <button
            type="button"
            onClick={() => openSheet("weight_ema")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-cyan-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon kind="weight_ema" />
              <span className="text-[11px] font-bold text-cyan-300 tabular-nums">
                Cible {formatDecimalFr(profile.targetWeightKg)} kg
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">
                Tendance poids <InfoTip term="weight_ema" />
              </p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {formatDecimalFr(profile.weightKg)} kg
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {scaleDecoder?.triggered ? scaleDecoder.headlineFr : "Courbe lissée sans yo-yo"}
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("barcode_meals") && (
          <button
            type="button"
            onClick={() => openSheet("barcode_meals")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-amber-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon kind="barcode_meals" />
              <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold text-slate-300 tabular-nums">
                {mealsWithPhotos.length} photos
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">Mes Repas &amp; Scan</p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {todayBalance.mealsCount} repas
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Écrit (gratuit), photo &amp; code-barres
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("body_blood") && (
          <button
            type="button"
            onClick={() => openSheet("body_blood")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-rose-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon kind="body_blood" />
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300 tabular-nums">
                {latestBloodPanel ? `${latestBloodPanel.analysis.overallScore}/100` : `${photosCount} photos`}
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">Corps &amp; Sang</p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {latestMeasurement?.waistCm
                  ? `${formatDecimalFr(latestMeasurement.waistCm)} cm`
                  : `IMC ${anthro.bmi}`}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Mensurations, bilan &amp; évolution
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("micronutrients") && (
          <button
            type="button"
            onClick={() => openSheet("micronutrients")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-violet-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon
                kind="micronutrients"
                ratio={clampRingProgress(
                  todayBalance.macros.fiberG,
                  anthro.targets.fiberG
                )}
              />
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
              <p className="text-[11px] font-semibold text-slate-400">
                Micronutriments <InfoTip term="sodium_oms" />
              </p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {Math.round(todayBalance.macros.fiberG)} / {anthro.targets.fiberG} g
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Fibres, Fer, Mg, Vit D &amp; Sodium
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("weekly_bank") && (
          <button
            type="button"
            onClick={() => openSheet("weekly_bank")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-emerald-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon kind="weekly_bank" />
              <span className="text-[10px] font-bold text-slate-400">7 jours</span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">
                Marge plaisir 7j <InfoTip term="weekly_bank" />
              </p>
              <p className="font-display text-lg font-extrabold text-white tabular-nums">
                {weeklyBank.pleasureMarginKcal >= 0 ? "+" : ""}
                {weeklyBank.pleasureMarginKcal} kcal
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Équilibre &amp; écarts sur la semaine
              </p>
            </div>
          </button>
        )}

        {displayedWidgets.includes("mindset_coach") && (
          <button
            type="button"
            onClick={() => openSheet("mindset_coach")}
            className="vp-card flex flex-col justify-between gap-2.5 rounded-3xl p-4 text-left hover:border-amber-400/45"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <LiveTileIcon kind="mindset_coach" />
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                {lessonDoneToday ? "Lu ✓" : todayLesson.durationLabel}
              </span>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-400">Déclic du jour</p>
              <p className="line-clamp-2 text-xs font-bold leading-snug text-white">
                {todayLesson.titleFr}
              </p>
            </div>
          </button>
        )}
      </motion.div>

      {/* SHEET 1 : Énergie & Graphique complet */}
      <DetailSheet
        open={sheet === "energy"}
        onClose={() => setSheet(null)}
        title="Bilan énergétique & tendances"
        subtitle="Mifflin-St Jeor (1990) · EFSA (2013) / Henry (2005) · ANSES (2016) · OMS · NIH NIDDK"
        size="xl"
      >
        <div className="space-y-5">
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
              <span className="text-[11px] text-slate-300 block">Dépense totale (DET)</span>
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
          <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4 text-center">
            <p className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-sky-200">
              <span>Objectif du jour</span>
              <InfoTip term="hydration_efsa" />
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold text-white tabular-nums">
              {todayBalance.waterMl} / {anthro.targets.waterMl} mL
            </p>
            <p className="mt-1 text-xs text-sky-200">
              {profile.dailyWaterGoalMl
                ? `Cible personnalisée (${profile.dailyWaterGoalMl} mL · Auto EFSA : ${anthro.autoWaterMl} mL)`
                : `Calcul Auto EFSA ajusté : ${anthro.autoWaterMl} mL/j hors eau des aliments.`}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[250, 500, 750].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onAddWater(ml);
                }}
                className="rounded-2xl border border-sky-400/35 bg-sky-500/15 py-3 text-sm font-bold text-sky-200 hover:bg-sky-500/25"
              >
                +{ml} mL
              </button>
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

      {/* SHEET 5 : Poids EMA */}
      <DetailSheet
        open={sheet === "weight_ema"}
        onClose={() => setSheet(null)}
        title="Courbe de poids lissée EMA"
        subtitle="Décodeur eau / glycogène / graisse réelle"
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

      {/* SHEET 6 : Assiettes, Saisie écrite gratuite, Photos & Code-barres */}
      <DetailSheet
        open={sheet === "barcode_meals"}
        onClose={() => setSheet(null)}
        title="Assiettes & Scan — Photo, Écrit (Gratuit) ou Code-barres"
        subtitle="Estimez vos repas par écrit gratuitement avec impact immédiat sur votre métabolisme de base et déficit"
        size="lg"
      >
        <div className="space-y-4">
          {/* 3 onglets clairs : Par écrit (Gratuit) | Photographier | Code-barres EAN */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-500/25 bg-slate-900/70 p-1.5">
            <button
              type="button"
              onClick={() => setAssietteModalTab("text")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                assietteModalTab === "text"
                  ? "bg-emerald-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              <span className="truncate">Par écrit (Gratuit)</span>
            </button>
            <button
              type="button"
              onClick={() => setAssietteModalTab("photo")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                assietteModalTab === "photo"
                  ? "bg-cyan-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="truncate">Photo du plat</span>
            </button>
            <button
              type="button"
              onClick={() => setAssietteModalTab("barcode")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-extrabold transition ${
                assietteModalTab === "barcode"
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <ScanBarcode className="h-3.5 w-3.5" />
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
              <div className="space-y-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    Saisie indépendante par repas (chaque repas garde son contenu)
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                    100 % GRATUIT · ILLIMITÉ · ANSES CIQUAL
                  </span>
                </div>

                {fastedSlotsList.length > 0 && (
                  <div className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100 flex flex-wrap items-center justify-between gap-1.5">
                    <span>
                      Jeûne <strong>{fastedSlotsList[0] ? fastingSlotStatuses[fastedSlotsList[0].key].protocolBadge : ""}</strong> actif
                      {fastedSlotsList[0] && fastingSlotStatuses[fastedSlotsList[0].key].eatingWindowLabel
                        ? ` (${fastingSlotStatuses[fastedSlotsList[0].key].eatingWindowLabel})`
                        : ""}{" "}
                      · <strong>{fastedSlotsList.map((s) => s.label).join(", ")}</strong> automatiquement à{" "}
                      <strong>Néant (0 kcal)</strong>
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-1.5">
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
                          ? "Néant (0)"
                          : slotHasDraft
                            ? "Brouillon…"
                            : "À saisir";

                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => {
                          setWrittenMealType(slot.key);
                          setWrittenError(null);
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl py-1.5 px-1 text-center transition ${
                          isSelected
                            ? "bg-emerald-500 text-slate-950 shadow-sm"
                            : slotIsFasted
                              ? "border border-violet-400/35 bg-violet-500/10 text-violet-200 hover:border-violet-400"
                              : slotSavedMeals.length > 0
                                ? "border border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400"
                                : "border border-slate-600/50 bg-slate-900/60 text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        <span className="text-[11px] font-extrabold leading-tight">
                          {slot.shortLabel}
                        </span>
                        <span
                          className={`text-[9px] font-bold leading-tight mt-0.5 tabular-nums ${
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
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-100">
                    <span className="font-semibold flex-1 min-w-[180px]">{writtenSavedBanner}</span>
                    <button
                      type="button"
                      onClick={() => finishSaveAndReturnHome(writtenSavedBanner)}
                      className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      Terminé
                    </button>
                  </div>
                )}

                {activeSlotMeals.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-emerald-400/30 bg-slate-950/75 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
                      <span>Enregistré aujourd&apos;hui dans {activeSlotSpec.label}</span>
                      <span className="tabular-nums">
                        {activeSlotMeals.reduce((s, m) => s + Math.round(m.caloriesCentral), 0)} kcal
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {activeSlotMeals.map((meal) => (
                        <div
                          key={meal.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-white">
                              {meal.userNotes?.trim() || meal.dishTitle}
                            </p>
                            <p className="text-[10px] text-slate-400 tabular-nums">
                              {meal.caloriesCentral} kcal · P {meal.macros.proteinG}g · G {meal.macros.carbsG}g · L {meal.macros.fatG}g
                            </p>
                          </div>
                          {onDeleteMeal && (
                            <button
                              type="button"
                              aria-label={`Supprimer ${meal.dishTitle}`}
                              onClick={() => onDeleteMeal(meal.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {isSlotBlockedByFast ? (
                  <div className="space-y-2.5 rounded-2xl border border-violet-400/35 bg-slate-950/85 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-extrabold text-white text-sm">
                        {activeSlotSpec.label} : Néant (0 kcal)
                      </p>
                      <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-200">
                        {activeFastingStatus.pillBadgeFr ?? "Jeûne actif"}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      {activeFastingStatus.reasonFr} Vous n&apos;avez rien à enregistrer ici : vos autres repas restent complètement séparés.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setOverrideFastedSlots((prev) => ({
                          ...prev,
                          [writtenMealType]: true,
                        }))
                      }
                      className="rounded-xl border border-slate-600/70 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-emerald-400"
                    >
                      J&apos;ai quand même mangé sur ce créneau
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-emerald-300">
                          Repas pour : {activeSlotSpec.label}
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
                            Effacer ce repas
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={activeSlotDraft}
                        onChange={(e) => {
                          const nextText = e.target.value;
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
                        placeholder={activeSlotSpec.placeholder}
                        className="w-full rounded-xl border border-slate-600/70 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {onSaveMeal && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void saveWrittenMealForSlot(writtenMealType)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isBusy ? "Enregistrement..." : `Enregistrer (${activeSlotSpec.shortLabel})`}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void computeWrittenEstimateForSlot(writtenMealType)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-60"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {isBusy ? "Calcul..." : "Estimer avant (Gratuit)"}
                      </button>
                      {onOpenWrittenMeal && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet(null);
                            onOpenWrittenMeal();
                          }}
                          className="ml-auto rounded-xl border border-slate-600/70 px-3 py-2 text-[11px] font-bold text-slate-200 hover:border-cyan-400"
                        >
                          Vue complète →
                        </button>
                      )}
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
                              <p className="font-display text-xl font-extrabold text-emerald-300 tabular-nums">
                                {activeSlotEstimate.caloriesCentral} kcal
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

      {/* SHEET 10 : Leçon Mindset du jour (Noom) */}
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
    </div>
  );
}
