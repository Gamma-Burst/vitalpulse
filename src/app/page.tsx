"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { SPRING_PILL, SPRING_SNAPPY } from "@/components/ui/MotionPrimitives";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  ChefHat,
  Clock,
  Crown,
  Download,
  Flame,
  Footprints,
  HelpCircle,
  LayoutDashboard,
  Moon,
  Palette,
  Plus,
  Ruler,
  ScanBarcode,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  UserCheck,
  Utensils,
  Watch,
} from "lucide-react";
import {
  computeAnthropometrics,
  computeDailyEnergyBalance,
  computeWeightTrendAndScaleDecoder,
} from "@/lib/metabolic-engine";
import { roundToDecimals } from "@/lib/decimal-utils";
import {
  buildFreshUserState,
  deleteBodyPhotoDataUrl,
  formatDateKey,
  getRecentDateKeys,
  loadVitalPulseState,
  sanitizeUserProfile,
  saveVitalPulseState,
  VitalPulseState,
} from "@/lib/storage-db";
import { buildDemoSeedState } from "@/data/demo-seed";
import {
  computeFastingLiveStatus,
  formatAllowedDurationFr,
  formatClockHm,
  getDefaultEatingStartHm,
  getProtocolSpec,
} from "@/lib/fasting-engine";
import {
  getNotificationPermissionState,
  requestFastingNotificationPermission,
  scheduleServiceWorkerFastingAlert,
  sendFastingTransitionAlert,
  sendGoalCelebrationNotification,
  syncPushScheduleEverywhere,
  triggerLightHaptic,
} from "@/lib/native-bridge";
import {
  buildPushScheduleSpecFromState,
  evaluateDueScheduledNotifications,
  PushScheduleSpec,
} from "@/lib/push-schedule-engine";
import {
  GoalCelebrationEvent,
  reconcileGoalsAndCelebrations,
} from "@/lib/goals-celebration-engine";
import { GoalsManagerModal } from "@/components/GoalsManagerModal";
import { DashboardView, DashboardTabTarget } from "@/components/DashboardView";
import { MealScannerView } from "@/components/MealScannerView";
import { FridgeChefView } from "@/components/FridgeChefView";
import { ActivityCoachView } from "@/components/ActivityCoachView";
import { BodyLabSubTab, BodyLabView } from "@/components/BodyLabView";
import { ProfileChallengesView } from "@/components/ProfileChallengesView";
import { MedicalHubView } from "@/components/MedicalHubView";
import { FastingView } from "@/components/FastingView";
import { computeDailyGoalHealthStatus } from "@/lib/fw-ai-engine";
import { toggleMedicationTakenOnDate } from "@/lib/medication-reminders-engine";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { BarcodeScannerModal } from "@/components/BarcodeScannerModal";
import { WearablesSyncSheet } from "@/components/WearablesSyncSheet";
import { QuickActionSheet } from "@/components/ui/QuickActionSheet";
import { QuickWeightSheet } from "@/components/ui/QuickWeightSheet";
import { ThemeColorSheet } from "@/components/ui/ThemeColorSheet";
import {
  ACCENT_STORAGE_KEY,
  applyAccentColorToDocument,
  DEFAULT_ACCENT_HEX,
  normalizeHexColor,
} from "@/lib/theme-accent";
import { FolloWeightLogo } from "@/components/ui/FolloWeightLogo";
import { FwAiCoachView } from "@/components/FwAiCoachView";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { VoiceAutofillSheet } from "@/components/VoiceAutofillSheet";
import { StreakSheet } from "@/components/StreakSheet";
import { AccountMenuSheet } from "@/components/ui/AccountMenuSheet";
import { createDefaultStreakState, reconcileStreakState } from "@/lib/streak-engine";
import {
  buildMealEntryFromVoiceAction,
  buildWorkoutSessionFromVoiceAction,
  type VoiceAutofillAction,
} from "@/lib/voice-autofill-engine";
import {
  activatePlanTier,
  isFwPlusActive,
  recordFwAiMessageUsage,
  recordVisionScanUsage,
  recordVoiceAutofillUsage,
  recordWebSearchUsage,
  startSevenDayFreeTrial,
  verifyWebCheckoutSession,
} from "@/lib/billing-bridge";
import { GlossaryPortalHost, openGlossaryCatalog } from "@/components/ui/InfoTip";
import {
  parseAppleWatchSyncParams,
  ParsedWearableSnapshot,
  supportsNativeHealthConnect,
  syncHealthConnectToday,
} from "@/lib/wearables-bridge";
import {
  blurActiveEditableElement,
  getViewportScrollY,
  scrollViewportToPosition,
  scrollViewportToTop,
} from "@/lib/scroll-utils";
import {
  BloodPanelEntry,
  BodyMeasurementEntry,
  BodyPhotoMeta,
  CustomChallenge,
  DashboardWidgetId,
  FastingConfig,
  FastingProtocolId,
  FridgeScanSession,
  MealEntry,
  StepSource,
  SubscriptionTier,
  UserProfile,
  WearableEcosystem,
  WorkoutSession,
} from "@/types/vitalpulse";

type TabId = DashboardTabTarget;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const TABS: {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "dashboard", label: "Accueil", shortLabel: "Accueil", icon: LayoutDashboard },
  { id: "scanner", label: "Nutrition", shortLabel: "Nutrition", icon: Utensils },
  { id: "fridge", label: "Frigo & Recettes", shortLabel: "Frigo", icon: ChefHat },
  { id: "fasting", label: "Jeûne (optionnel)", shortLabel: "Jeûne", icon: Clock },
  { id: "activity", label: "Activité", shortLabel: "Activité", icon: Footprints },
  { id: "bodylab", label: "Progrès", shortLabel: "Progrès", icon: TrendingUp },
  { id: "fw_ai", label: "Coach IA", shortLabel: "Coach IA", icon: Sparkles },
  { id: "profile", label: "Profil & Réglages", shortLabel: "Profil", icon: UserCheck },
  { id: "medical", label: "Repères Santé", shortLabel: "Santé", icon: BookOpen },
];

const DESKTOP_PRIMARY_TABS: {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: (activeTab: TabId) => boolean;
}[] = [
  {
    id: "dashboard",
    label: "Accueil",
    icon: LayoutDashboard,
    isActive: (t) => t === "dashboard",
  },
  {
    id: "scanner",
    label: "Nutrition",
    icon: Utensils,
    isActive: (t) => t === "scanner" || t === "fridge" || t === "fasting",
  },
  {
    id: "activity",
    label: "Activité",
    icon: Footprints,
    isActive: (t) => t === "activity",
  },
  {
    id: "bodylab",
    label: "Progrès",
    icon: TrendingUp,
    isActive: (t) => t === "bodylab",
  },
];

const DESKTOP_SECONDARY_TABS: {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "profile", label: "Profil & réglages", icon: UserCheck },
  { id: "medical", label: "Repères santé", icon: BookOpen },
];

function mergeHealthConnectState(
  prev: VitalPulseState,
  todayKey: string,
  snap: ParsedWearableSnapshot | null
): VitalPulseState {
  const nextStepsList =
    snap?.steps !== undefined
      ? (() => {
          const existing = prev.steps.find((s) => s.dateKey === todayKey);
          const mergedSteps = Math.max(existing?.steps ?? 0, snap.steps);
          if (existing) {
            return prev.steps.map((s) =>
              s.dateKey === todayKey
                ? {
                    ...s,
                    steps: mergedSteps,
                    source: "health_connect" as StepSource,
                    updatedAt: new Date().toISOString(),
                  }
                : s
            );
          }
          return [
            ...prev.steps,
            {
              dateKey: todayKey,
              steps: mergedSteps,
              source: "health_connect" as StepSource,
              updatedAt: new Date().toISOString(),
            },
          ];
        })()
      : prev.steps;

  const safeKg =
    snap?.weightKg !== undefined ? roundToDecimals(snap.weightKg, 2) : undefined;
  const nextProfile =
    safeKg !== undefined
      ? sanitizeUserProfile({ ...prev.profile, weightKg: safeKg })
      : prev.profile;

  const nextEnabledWidgets = prev.enabledWidgets.includes("health_connect")
    ? prev.enabledWidgets
    : ["health_connect" as DashboardWidgetId, ...prev.enabledWidgets];

  return {
    ...prev,
    profile: nextProfile,
    steps: nextStepsList,
    enabledWidgets: nextEnabledWidgets,
    wearable: {
      ...prev.wearable,
      healthConnectLinked: true,
      deviceName: snap?.sourceLabel ?? prev.wearable.deviceName ?? "Health Connect · Auto",
      lastSyncAt: new Date().toISOString(),
      lastHeartRateBpm: snap?.heartRateBpm ?? prev.wearable.lastHeartRateBpm,
      syncedStepsToday: snap?.steps ?? prev.wearable.syncedStepsToday,
      syncedActiveKcalToday:
        snap?.activeKcal ?? prev.wearable.syncedActiveKcalToday,
      syncedDistanceKmToday:
        snap?.distanceKm ?? prev.wearable.syncedDistanceKmToday,
      syncedWeightKgToday: safeKg ?? prev.wearable.syncedWeightKgToday,
    },
  };
}

export default function VitalPulseApp() {
  const [state, setState] = useState<VitalPulseState | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [scannerEntryMode, setScannerEntryMode] = useState<"photo" | "text">("photo");
  const [bodyLabSubTab, setBodyLabSubTab] = useState<BodyLabSubTab>("measurements");
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const [highlightedMealId, setHighlightedMealId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [accentColor, setAccentColor] = useState<string>(DEFAULT_ACCENT_HEX);
  const [themeColorOpen, setThemeColorOpen] = useState(false);
  const [quickWeightOpen, setQuickWeightOpen] = useState(false);
  const [showOnboardingOverride, setShowOnboardingOverride] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [wearablesOpen, setWearablesOpen] = useState(false);
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [goalCelebrationBanner, setGoalCelebrationBanner] =
    useState<GoalCelebrationEvent | null>(null);
  const dispatchedGoalAlertKeysRef = useRef<Set<string>>(new Set());
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [subscriptionReasonFr, setSubscriptionReasonFr] = useState<string | null>(null);
  const [voiceAutofillOpen, setVoiceAutofillOpen] = useState(false);
  const [streakSheetOpen, setStreakSheetOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const savedNoticeTimerRef = useRef<number | null>(null);
  const tabScrollPositionsRef = useRef<Partial<Record<TabId, number>>>({});
  const skipNextRestoreRef = useRef(false);

  const navigateToTab = useCallback(
    (nextTab: TabId, options?: { scrollToTop?: boolean }) => {
      blurActiveEditableElement();
      if (nextTab === activeTab) {
        tabScrollPositionsRef.current[activeTab] = 0;
        scrollViewportToTop({ smooth: true });
        return;
      }
      tabScrollPositionsRef.current[activeTab] = options?.scrollToTop ? 0 : getViewportScrollY();
      if (options?.scrollToTop) {
        skipNextRestoreRef.current = true;
      }
      setActiveTab(nextTab);
    },
    [activeTab]
  );

  const notifySavedAndScrollHome = useCallback((messageFr: string) => {
    blurActiveEditableElement();
    setSavedNotice(messageFr);
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(null);
      savedNoticeTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadVitalPulseState().then((loaded) => {
      if (!mounted) return;
      if (typeof window !== "undefined") {
        const awSnap = parseAppleWatchSyncParams(
          window.location.search,
          window.location.hash
        );
        if (awSnap) {
          const curDayKey = formatDateKey();
          let nextSteps = loaded.steps;
          if (awSnap.steps !== undefined) {
            const exists = loaded.steps.some((s) => s.dateKey === curDayKey);
            nextSteps = exists
              ? loaded.steps.map((s) =>
                  s.dateKey === curDayKey
                    ? {
                        ...s,
                        steps: awSnap.steps!,
                        source: "health_connect",
                        updatedAt: new Date().toISOString(),
                      }
                    : s
                )
              : [
                  ...loaded.steps,
                  {
                    dateKey: curDayKey,
                    steps: awSnap.steps,
                    source: "health_connect",
                    updatedAt: new Date().toISOString(),
                  },
                ];
          }
          const updated: VitalPulseState = {
            ...loaded,
            steps: nextSteps,
            profile:
              awSnap.weightKg !== undefined
                ? { ...loaded.profile, weightKg: awSnap.weightKg }
                : loaded.profile,
            wearable: {
              ...loaded.wearable,
              ecosystem: "apple_watch",
              deviceName: awSnap.sourceLabel,
              lastSyncAt: new Date().toISOString(),
              lastHeartRateBpm:
                awSnap.heartRateBpm ?? loaded.wearable.lastHeartRateBpm,
              syncedStepsToday:
                awSnap.steps ?? loaded.wearable.syncedStepsToday,
              syncedActiveKcalToday:
                awSnap.activeKcal ?? loaded.wearable.syncedActiveKcalToday,
              syncedExerciseMinutesToday:
                awSnap.exerciseMinutes ??
                loaded.wearable.syncedExerciseMinutesToday,
            },
          };
          void saveVitalPulseState(updated);
          setState(updated);

          try {
            const cleanedUrl = new URL(window.location.href);
            for (const k of [
              "aw_sync",
              "steps",
              "pas",
              "kcal",
              "activeKcal",
              "bpm",
              "hr",
              "weight",
              "poids",
              "ex",
              "exercise",
              "source",
            ]) {
              cleanedUrl.searchParams.delete(k);
            }
            if (cleanedUrl.hash.includes("aw_sync=")) {
              cleanedUrl.hash = "";
            }
            window.history.replaceState(
              null,
              "",
              `${cleanedUrl.pathname}${cleanedUrl.search}${cleanedUrl.hash}`
            );
          } catch {
            // ignore URL rewrite errors
          }

          const msgParts: string[] = [];
          if (awSnap.steps !== undefined) msgParts.push(`${awSnap.steps} pas`);
          if (awSnap.activeKcal !== undefined) msgParts.push(`${awSnap.activeKcal} kcal`);
          if (awSnap.heartRateBpm !== undefined) msgParts.push(`${awSnap.heartRateBpm} BPM`);
          if (awSnap.weightKg !== undefined) msgParts.push(`${awSnap.weightKg} kg`);
          notifySavedAndScrollHome(
            `Apple Watch synchronisée (${msgParts.join(" · ") || "données du jour"}) !`
          );
          return;
        }

        try {
          const urlObj = new URL(window.location.href);
          const tabParam = urlObj.searchParams.get("tab") as TabId | null;
          if (tabParam && TABS.some((t) => t.id === tabParam)) {
            setActiveTab(tabParam);
          }
          const sessionId = urlObj.searchParams.get("billing_session_id");
          if (sessionId && sessionId.startsWith("cs_")) {
            setState(loaded);
            void verifyWebCheckoutSession(sessionId).then((verified) => {
              if (!mounted) return;
              if (verified.ok && verified.tier) {
                commitState((prev) => ({
                  ...prev,
                  subscription: {
                    ...prev.subscription,
                    tier: verified.tier!,
                    source: "web_followeight",
                    trialEndsAtIso: verified.trialEndsAtIso ?? null,
                    renewsAtIso: verified.renewsAtIso ?? null,
                    licenseToken:
                      verified.licenseToken ?? prev.subscription.licenseToken,
                    customerEmail:
                      verified.customerEmail ?? prev.subscription.customerEmail,
                    stripeCustomerId:
                      verified.stripeCustomerId ??
                      prev.subscription.stripeCustomerId,
                  },
                }));
                notifySavedAndScrollHome(
                  "Abonnement FolloWeight Plus (FW+) activé et synchronisé !"
                );
              }
            });
            urlObj.searchParams.delete("billing_session_id");
            urlObj.searchParams.delete("billing_cancel");
            window.history.replaceState(
              null,
              "",
              `${urlObj.pathname}${urlObj.search}${urlObj.hash}`
            );
            return;
          }
        } catch {
          // ignore URL parsing errors
        }
      }
      setState(loaded);
    });

    if (typeof window !== "undefined") {
      try {
        const savedTheme = window.localStorage.getItem("vitalpulse_theme");
        if (savedTheme === "light" || savedTheme === "dark") {
          setTheme(savedTheme);
        }
        const savedAccent = window.localStorage.getItem(ACCENT_STORAGE_KEY);
        if (savedAccent) {
          setAccentColor(normalizeHexColor(savedAccent));
        }
      } catch {
        // ignore storage errors
      }
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/sw.js").catch(() => {});
      }
      const onBeforeInstall = (e: Event) => {
        e.preventDefault();
        setInstallPrompt(e as BeforeInstallPromptEvent);
      };
      window.addEventListener("beforeinstallprompt", onBeforeInstall);
      return () => {
        mounted = false;
        window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      };
    }
    return () => {
      mounted = false;
    };
  }, [notifySavedAndScrollHome]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
    let metaColorScheme = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!metaColorScheme) {
      metaColorScheme = document.createElement("meta");
      metaColorScheme.name = "color-scheme";
      document.head.appendChild(metaColorScheme);
    }
    metaColorScheme.content = theme === "light" ? "light" : "dark";
    applyAccentColorToDocument(accentColor, theme);
    try {
      window.localStorage.setItem("vitalpulse_theme", theme);
      window.localStorage.setItem(ACCENT_STORAGE_KEY, normalizeHexColor(accentColor));
    } catch {
      // ignore storage errors
    }
  }, [theme, accentColor]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "vitalpulse_theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (skipNextRestoreRef.current) {
      skipNextRestoreRef.current = false;
      scrollViewportToTop({ smooth: false });
      return;
    }
    const savedTop = tabScrollPositionsRef.current[activeTab] ?? 0;
    scrollViewportToPosition(savedTop, { smooth: false });
  }, [activeTab]);

  const commitState = useCallback((updater: (prev: VitalPulseState) => VitalPulseState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      void saveVitalPulseState(next);
      return next;
    });
  }, []);

  const todayKey = formatDateKey();

  const anthro = useMemo(() => {
    if (!state) return null;
    return computeAnthropometrics(state.profile);
  }, [state]);

  const recentBalances = useMemo(() => {
    if (!state) return [];
    const keys = getRecentDateKeys(rangeDays);
    return keys.map((dateKey) =>
      computeDailyEnergyBalance({
        dateKey,
        profile: state.profile,
        meals: state.meals,
        stepLog: state.steps.find((s) => s.dateKey === dateKey),
        workouts: state.workouts,
        waterLog: state.waters.find((w) => w.dateKey === dateKey),
      })
    );
  }, [state, rangeDays]);

  const todayBalance = useMemo(() => {
    if (!state) return null;
    return computeDailyEnergyBalance({
      dateKey: todayKey,
      profile: state.profile,
      meals: state.meals,
      stepLog: state.steps.find((s) => s.dateKey === todayKey),
      workouts: state.workouts,
      waterLog: state.waters.find((w) => w.dateKey === todayKey),
    });
  }, [state, todayKey]);

  const { trend: weightTrend, decoder: scaleDecoder } = useMemo(() => {
    if (!state) return { trend: [], decoder: null };
    return computeWeightTrendAndScaleDecoder(state.weights, recentBalances);
  }, [state, recentBalances]);

  const latestMeasurement = useMemo(() => {
    if (!state || state.measurements.length === 0) return null;
    return state.measurements.toSorted((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  }, [state]);

  const latestBloodPanel = useMemo(() => {
    if (!state || state.bloodPanels.length === 0) return null;
    return state.bloodPanels.toSorted((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  }, [state]);

  const [fastingBannerAlert, setFastingBannerAlert] = useState<{
    key: string;
    title: string;
    body: string;
  } | null>(null);

  const fastingCfg = state?.fasting;

  useEffect(() => {
    if (!fastingCfg || fastingCfg.protocolId === "none") return;
    if (fastingCfg.notificationsEnabled === false) return;

    const checkTransition = () => {
      const live = computeFastingLiveStatus(fastingCfg, Date.now());
      const payload = live.notificationPayload;

      if (live.endIso) {
        const endMs = Date.parse(live.endIso);
        const delayMs = endMs - Date.now();
        if (Number.isFinite(delayMs) && delayMs > 2000 && delayMs <= 24 * 3600 * 1000) {
          const isFastNow = live.mode === "fasting";
          const eatDuration = formatAllowedDurationFr(live.eatWindowHours);
          scheduleServiceWorkerFastingAlert({
            delayMs,
            key: `auto-end:${fastingCfg.protocolId}:${live.endIso}`,
            title: isFastNow
              ? `Fenêtre repas ouverte · ${live.protocol.badge}`
              : `Reprise du jeûne · ${live.protocol.badge}`,
            body: isFastNow
              ? `Vous êtes autorisé à manger pendant ${eatDuration} (jusqu'à ${formatClockHm(
                  endMs + live.eatWindowHours * 3600 * 1000
                )}).`
              : `Votre fenêtre repas de ${eatDuration} est terminée. Reprise du jeûne maintenant.`,
          });
        }
      }

      if (!payload || payload.key === fastingCfg.lastNotifiedTransitionKey) return;

      setFastingBannerAlert(payload);
      void sendFastingTransitionAlert(payload);

      setState((prev) => {
        if (!prev || prev.fasting.lastNotifiedTransitionKey === payload.key) return prev;
        const next = {
          ...prev,
          fasting: {
            ...prev.fasting,
            lastNotifiedTransitionKey: payload.key,
          },
        };
        void saveVitalPulseState(next);
        return next;
      });
    };

    checkTransition();
    const timer = window.setInterval(checkTransition, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") checkTransition();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fastingCfg]);

  const goalReconciliation = useMemo(() => {
    if (!state || !todayBalance) return null;
    return reconcileGoalsAndCelebrations(state.challenges, {
      profile: state.profile,
      todayKey,
      todayBalance,
      meals: state.meals,
      workouts: state.workouts,
      weights: state.weights,
      measurements: state.measurements,
      fasting: state.fasting,
    });
  }, [state, todayBalance, todayKey]);

  useEffect(() => {
    if (!goalReconciliation || !goalReconciliation.hasStateChanges) return;

    const freshEvents = goalReconciliation.newlyUnlockedEvents.filter(
      (ev) => !dispatchedGoalAlertKeysRef.current.has(ev.key)
    );
    for (const ev of freshEvents) {
      dispatchedGoalAlertKeysRef.current.add(ev.key);
      void sendGoalCelebrationNotification({
        key: ev.key,
        title: ev.titleFr,
        body: ev.bodyFr,
      });
    }
    if (freshEvents.length > 0) {
      setGoalCelebrationBanner(freshEvents[freshEvents.length - 1]);
    }

    setState((prev) => {
      if (!prev) return prev;
      const updatesById = new Map(
        goalReconciliation.updatedChallenges.map((c) => [c.id, c])
      );
      const nextChallenges = prev.challenges.map((c) => updatesById.get(c.id) ?? c);
      const changed = nextChallenges.some((c, i) => c !== prev.challenges[i]);
      if (!changed) return prev;
      const next = { ...prev, challenges: nextChallenges };
      void saveVitalPulseState(next);
      return next;
    });
  }, [goalReconciliation]);

  const streakReconciliation = useMemo(() => {
    if (!state) return null;
    return reconcileStreakState(
      state.streak,
      {
        meals: state.meals,
        waters: state.waters,
        steps: state.steps,
        workouts: state.workouts,
        weights: state.weights,
        measurements: state.measurements,
        fasting: state.fasting,
        medications: state.medications ?? [],
        challenges: state.challenges,
        completedMindsetDates: state.completedMindsetDates,
      },
      todayKey
    );
  }, [state, todayKey]);

  useEffect(() => {
    if (!streakReconciliation || !streakReconciliation.hasChanges) return;
    const nextStreak = streakReconciliation.nextStreak;
    setState((prev) => {
      if (!prev) return prev;
      if (prev.streak && JSON.stringify(prev.streak) === JSON.stringify(nextStreak)) {
        return prev;
      }
      const next = { ...prev, streak: nextStreak };
      void saveVitalPulseState(next);
      return next;
    });
  }, [streakReconciliation]);

  const pushScheduleSpec: PushScheduleSpec | null = useMemo(() => {
    if (!state) return null;
    return buildPushScheduleSpecFromState({
      fasting: state.fasting,
      profile: state.profile,
      challenges: state.challenges,
      medications: state.medications ?? [],
      goalEvaluations: goalReconciliation?.evaluationsById,
      streak: streakReconciliation
        ? {
            currentStreak: streakReconciliation.snapshot.currentStreak,
            completedToday: streakReconciliation.snapshot.isTodayProtected,
          }
        : undefined,
      todayBalance,
      anthro,
      todayKey,
    });
  }, [state, goalReconciliation?.evaluationsById, streakReconciliation, todayBalance, anthro, todayKey]);

  const lastSyncedSpecJsonRef = useRef<string>("");
  useEffect(() => {
    if (!pushScheduleSpec) return;
    const serialized = JSON.stringify(pushScheduleSpec);
    if (serialized === lastSyncedSpecJsonRef.current) return;
    const timer = window.setTimeout(() => {
      lastSyncedSpecJsonRef.current = serialized;
      void syncPushScheduleEverywhere(pushScheduleSpec, { promptPermission: false });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [pushScheduleSpec]);

  // Rattrapage Coach Push local (quand l'app est ouverte ou revient au premier plan)
  useEffect(() => {
    if (!pushScheduleSpec || typeof window === "undefined") return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    const runLocalCoachCatchup = async () => {
      try {
        const storageKey = "fw_local_coach_fired_v1";
        let firedKeys: string[] = [];
        try {
          const parsed = JSON.parse(localStorage.getItem(storageKey) || "[]");
          if (Array.isArray(parsed)) firedKeys = parsed.filter((k) => typeof k === "string");
        } catch {
          firedKeys = [];
        }

        const timezone =
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Brussels";
        const dueList = evaluateDueScheduledNotifications({
          nowMs: Date.now(),
          timezone,
          spec: pushScheduleSpec,
          firedKeys,
        }).filter((d) => d.key.startsWith("rem:coach-") || d.key.startsWith("rem:streak-daily-guard:"));

        if (dueList.length === 0) return;

        const nextFired = [...firedKeys];
        for (const item of dueList) {
          await sendFastingTransitionAlert({
            key: item.key,
            title: item.title,
            body: item.body,
          });
          nextFired.push(item.key);
        }
        try {
          localStorage.setItem(storageKey, JSON.stringify(nextFired.slice(-60)));
        } catch {
          // noop
        }
      } catch {
        // Silencieux : ne jamais bloquer l'app
      }
    };

    void runLocalCoachCatchup();
    const timer = window.setInterval(() => {
      void runLocalCoachCatchup();
    }, 5 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void runLocalCoachCatchup();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pushScheduleSpec]);

  const lastHcSyncMsRef = useRef<number>(0);
  const stateLoaded = Boolean(state);
  useEffect(() => {
    if (!stateLoaded || !supportsNativeHealthConnect()) return;

    const runSilentHcSync = async () => {
      const now = Date.now();
      if (now - lastHcSyncMsRef.current < 5 * 60_000) return;
      lastHcSyncMsRef.current = now;
      try {
        const res = await syncHealthConnectToday({ requestPermissions: false });
        const snap = res.snapshot;
        if (!res.authorized || !snap) return;
        commitState((prev) => mergeHealthConnectState(prev, todayKey, snap));
      } catch {
        // Silencieux : ne jamais bloquer l'app si Health Connect indisponible
      }
    };

    void runSilentHcSync();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void runSilentHcSync();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [commitState, stateLoaded, todayKey]);

  const handleQuickHealthConnectSync = useCallback(async () => {
    try {
      const res = await syncHealthConnectToday({ requestPermissions: true });
      if (!res.available || !res.authorized) {
        if (res.messageFr) notifySavedAndScrollHome(res.messageFr);
        return;
      }
      commitState((prev) => mergeHealthConnectState(prev, todayKey, res.snapshot));
      if (res.messageFr) {
        notifySavedAndScrollHome(res.messageFr);
      }
    } catch {
      notifySavedAndScrollHome("Impossible de synchroniser Health Connect.");
    }
  }, [commitState, notifySavedAndScrollHome, todayKey]);

  if (!state || !anthro || !todayBalance) {
    return (
      <div className="min-h-screen bg-[var(--vp-bg)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-300">
          <Activity className="w-8 h-8 text-emerald-400 animate-pulse" />
          <p className="text-sm font-medium">Chargement de FolloWeight...</p>
        </div>
        <section className="sr-only" aria-label="Présentation FolloWeight">
          <h1>
            FolloWeight — Coach Nutrition, Sport, Jeûne Intermittent et Métabolisme IA sans publicité
          </h1>
          <p>
            FolloWeight (followeight.com) aide à piloter votre alimentation, votre poids lissé EMA,
            votre jeûne intermittent OMAD ou 16:8 et vos entraînements sportifs à partir de repères
            scientifiques ANSES Ciqual, EFSA, OMS et PubMed, sans aucune publicité tierce.
          </p>
          <h2>Analyse photo de repas, frigo et code-barres EAN</h2>
          <p>
            Estimez calories, protéines, glucides, lipides, fibres, sodium et degré de
            transformation NOVA (1 à 4) depuis une photo, une recette frigo ou un code-barres
            OpenFoodFacts avec détection de magasin en FolloWeight Plus.
          </p>
          <h2>Bilan corporel IMC, BRI, TDEE et objectifs personnalisés</h2>
          <p>
            Suivez votre dépense énergétique réelle, vos mensurations, vos bilans sanguins et vos
            objectifs personnels (pas, hydratation, poids cible, séances hebdomadaires) avec
            notifications de félicitations dès que chaque palier est atteint.
          </p>
          <nav aria-label="Liens légaux FolloWeight">
            <a href="/privacy">Politique de confidentialité</a>
            <a href="/terms">Conditions d&apos;utilisation et tarifs</a>
            <a href="/delete-account">Supprimer mes données</a>
          </nav>
        </section>
      </div>
    );
  }

  const mealsWithPhotos = [...state.meals]
    .filter((m) => Boolean(m.photoDataUrl))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const todayWorkouts = state.workouts.filter((w) => w.dateKey === todayKey);

  function updateProfilePatch(patch: Partial<UserProfile>) {
    commitState((prev) => {
      const nextProfile = sanitizeUserProfile({ ...prev.profile, ...patch });
      const goalChanged = nextProfile.dailyStepGoal !== prev.profile.dailyStepGoal;
      const nextChallenges = goalChanged
        ? prev.challenges.map((c) =>
            c.id === "chal-steps-8000" || c.id === "chal-steps-8500"
              ? {
                  ...c,
                  title: `Cap des ${nextProfile.dailyStepGoal} pas / jour`,
                  targetValue: nextProfile.dailyStepGoal,
                }
              : c
          )
        : prev.challenges;
      return {
        ...prev,
        profile: nextProfile,
        challenges: nextChallenges,
      };
    });
  }

  function updateTodaySteps(steps: number, source: StepSource = "manual") {
    const safeSteps = Math.max(0, Math.min(100000, Math.round(steps)));
    commitState((prev) => {
      const exists = prev.steps.some((s) => s.dateKey === todayKey);
      const nextSteps = exists
        ? prev.steps.map((s) =>
            s.dateKey === todayKey
              ? { ...s, steps: safeSteps, source, updatedAt: new Date().toISOString() }
              : s
          )
        : [
            ...prev.steps,
            { dateKey: todayKey, steps: safeSteps, source, updatedAt: new Date().toISOString() },
          ];
      return { ...prev, steps: nextSteps };
    });
  }

  function setWaterTodayMl(ml: number) {
    const clamped = Math.max(0, Math.min(10000, Math.round(ml)));
    commitState((prev) => {
      const exists = prev.waters.find((w) => w.dateKey === todayKey);
      const nextWaters = exists
        ? prev.waters.map((w) =>
            w.dateKey === todayKey ? { ...w, milliliters: clamped } : w
          )
        : [...prev.waters, { dateKey: todayKey, milliliters: clamped }];
      return { ...prev, waters: nextWaters };
    });
  }

  function addWaterMl(ml: number) {
    commitState((prev) => {
      const exists = prev.waters.find((w) => w.dateKey === todayKey);
      const nextWaters = exists
        ? prev.waters.map((w) =>
            w.dateKey === todayKey
              ? { ...w, milliliters: Math.max(0, Math.min(10000, w.milliliters + ml)) }
              : w
          )
        : [
            ...prev.waters,
            { dateKey: todayKey, milliliters: Math.max(0, Math.min(10000, ml)) },
          ];
      return { ...prev, waters: nextWaters };
    });
  }

  function toggleChallengeToday(id: string) {
    commitState((prev) => ({
      ...prev,
      challenges: prev.challenges.map((c) => {
        if (c.id !== id) return c;
        const exists = c.completedDates.includes(todayKey);
        return {
          ...c,
          completedDates: exists
            ? c.completedDates.filter((d) => d !== todayKey)
            : [...c.completedDates, todayKey],
        };
      }),
    }));
  }

  function toggleChallengeNotification(id: string) {
    commitState((prev) => ({
      ...prev,
      challenges: prev.challenges.map((c) =>
        c.id === id
          ? {
              ...c,
              celebrateNotifications: c.celebrateNotifications === false,
            }
          : c
      ),
    }));
  }

  function handleSaveMedication(med: import("@/types/vitalpulse").MedicationReminder) {
    commitState((prev) => {
      const current = prev.medications ?? [];
      const exists = current.some((m) => m.id === med.id);
      return {
        ...prev,
        medications: exists
          ? current.map((m) => (m.id === med.id ? med : m))
          : [med, ...current].slice(0, 30),
      };
    });
  }

  function handleToggleMedicationToday(medId: string) {
    commitState((prev) => ({
      ...prev,
      medications: (prev.medications ?? []).map((m) =>
        m.id === medId ? toggleMedicationTakenOnDate(m, todayKey) : m
      ),
    }));
  }

  function handleToggleMedicationActive(medId: string) {
    commitState((prev) => ({
      ...prev,
      medications: (prev.medications ?? []).map((m) =>
        m.id === medId ? { ...m, active: !m.active } : m
      ),
    }));
  }

  function handleDeleteMedication(medId: string) {
    commitState((prev) => ({
      ...prev,
      medications: (prev.medications ?? []).filter((m) => m.id !== medId),
    }));
  }

  function handleApplyVoiceAutofillActions(actions: VoiceAutofillAction[]) {
    if (actions.length === 0) return;
    commitState((prev) => {
      let nextMeals = prev.meals;
      let nextWaters = prev.waters;
      let nextWeights = prev.weights;
      let nextMeasurements = prev.measurements;
      let nextProfile = prev.profile;
      let nextSteps = prev.steps;
      let nextWorkouts = prev.workouts;
      let nextMeds = prev.medications ?? [];
      let nextFasting = prev.fasting;

      for (const act of actions) {
        if (act.kind === "meal") {
          nextMeals = [buildMealEntryFromVoiceAction(act, todayKey), ...nextMeals];
        } else if (act.kind === "water") {
          const cur = nextWaters.find((w) => w.dateKey === todayKey)?.milliliters ?? 0;
          const updatedMl =
            act.mode === "set"
              ? Math.max(0, Math.min(10000, act.milliliters))
              : Math.max(0, Math.min(10000, cur + act.milliliters));
          const exists = nextWaters.some((w) => w.dateKey === todayKey);
          nextWaters = exists
            ? nextWaters.map((w) =>
                w.dateKey === todayKey ? { ...w, milliliters: updatedMl } : w
              )
            : [...nextWaters, { dateKey: todayKey, milliliters: updatedMl }];
        } else if (act.kind === "weight") {
          const safeKg = roundToDecimals(act.weightKg, 2);
          const safeWaist =
            act.waistCm !== undefined ? roundToDecimals(act.waistCm, 1) : undefined;
          const nowIso = new Date().toISOString();
          nextProfile = sanitizeUserProfile({
            ...nextProfile,
            weightKg: safeKg,
            waistCm: safeWaist ?? nextProfile.waistCm,
          });
          nextWeights = [
            ...nextWeights,
            {
              id: `wt-voice-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              dateKey: todayKey,
              timestamp: nowIso,
              weightKg: safeKg,
              waistCm: safeWaist,
              note: "Ajout vocal IA",
            },
          ];
          nextMeasurements = [
            ...nextMeasurements,
            {
              id: `bm-voice-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              dateKey: todayKey,
              createdAt: nowIso,
              weightKg: safeKg,
              waistCm: safeWaist,
              note: "Ajout vocal IA",
            },
          ];
        } else if (act.kind === "steps") {
          const curSteps = nextSteps.find((s) => s.dateKey === todayKey)?.steps ?? 0;
          const updatedSteps =
            act.mode === "add"
              ? Math.max(0, Math.min(100000, curSteps + act.steps))
              : Math.max(0, Math.min(100000, act.steps));
          const exists = nextSteps.some((s) => s.dateKey === todayKey);
          nextSteps = exists
            ? nextSteps.map((s) =>
                s.dateKey === todayKey
                  ? {
                      ...s,
                      steps: updatedSteps,
                      source: "manual",
                      updatedAt: new Date().toISOString(),
                    }
                  : s
              )
            : [
                ...nextSteps,
                {
                  dateKey: todayKey,
                  steps: updatedSteps,
                  source: "manual",
                  updatedAt: new Date().toISOString(),
                },
              ];
        } else if (act.kind === "workout") {
          nextWorkouts = [
            buildWorkoutSessionFromVoiceAction(act, todayKey),
            ...nextWorkouts,
          ];
        } else if (act.kind === "medication_toggle") {
          if (act.matchedMedicationId) {
            nextMeds = nextMeds.map((m) => {
              if (m.id !== act.matchedMedicationId) return m;
              if (m.takenDates.includes(todayKey)) return m;
              return toggleMedicationTakenOnDate(m, todayKey);
            });
          } else {
            const cleanHint = act.nameHint.trim();
            if (cleanHint) {
              const newMed: import("@/types/vitalpulse").MedicationReminder = {
                id: `med-voice-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: cleanHint.charAt(0).toUpperCase() + cleanHint.slice(1),
                category: act.category ?? "supplement",
                frequency: "daily",
                slot: "morning",
                reminderTime: "08:00",
                reminderEnabled: true,
                active: true,
                takenDates: [todayKey],
                createdAt: new Date().toISOString(),
              };
              nextMeds = [newMed, ...nextMeds].slice(0, 30);
            }
          }
        } else if (act.kind === "fasting") {
          if (act.action === "start_fast") {
            nextFasting = {
              ...nextFasting,
              activeStartIso: new Date().toISOString(),
              plannedStartIso: null,
              dayOverride: null,
            };
          } else if (act.action === "end_fast") {
            nextFasting = {
              ...nextFasting,
              activeStartIso: null,
              eatingWindowStartIso: new Date().toISOString(),
            };
          } else if (act.action === "day_off") {
            nextFasting = {
              ...nextFasting,
              activeStartIso: null,
              dayOverride: { dateKey: todayKey, mode: "day_off" },
            };
          }
        }
      }

      return {
        ...prev,
        profile: nextProfile,
        meals: nextMeals,
        waters: nextWaters,
        weights: nextWeights,
        measurements: nextMeasurements,
        steps: nextSteps,
        workouts: nextWorkouts,
        medications: nextMeds,
        fasting: nextFasting,
      };
    });

    notifySavedAndScrollHome(
      `Journal Vocal enregistré : ${actions.length} élément${actions.length > 1 ? "s" : ""} mis à jour !`
    );
  }

  function handleOnboardingCompleteFresh(payload: {
    profile: UserProfile;
    fastingProtocol: FastingProtocolId;
    eatingWindowStartHm: string;
    fastingNotifications: boolean;
    enabledWidgets: DashboardWidgetId[];
    wearableEcosystem: WearableEcosystem;
  }) {
    const spec = getProtocolSpec(payload.fastingProtocol);
    const fresh = buildFreshUserState(
      {
        ...payload.profile,
        onboardingCompleted: true,
        preferredFasting: payload.fastingProtocol,
      },
      {
        enabledWidgets: payload.enabledWidgets,
        wearable: { ecosystem: payload.wearableEcosystem },
      }
    );
    const initialFasting = {
      protocolId: payload.fastingProtocol,
      fastHours: spec.fastHours,
      eatHours: spec.eatHours,
      eatingWindowStartHm:
        payload.eatingWindowStartHm || getDefaultEatingStartHm(payload.fastingProtocol),
      dailyScheduleEnabled:
        payload.fastingProtocol !== "none" && payload.fastingProtocol !== "5_2",
      notificationsEnabled: payload.fastingNotifications,
      activeStartIso: null,
      plannedStartIso: null,
      eatingWindowStartIso: null,
      lastNotifiedTransitionKey: null as string | null,
      history: [],
      safetyAck: true,
    };
    const initialLive = computeFastingLiveStatus(initialFasting, Date.now());
    initialFasting.lastNotifiedTransitionKey = initialLive.notificationPayload?.key ?? null;
    fresh.fasting = initialFasting;
    setState(fresh);
    void saveVitalPulseState(fresh);
    setShowOnboardingOverride(false);
    setActiveTab("dashboard");
    notifySavedAndScrollHome("Profil configuré — bienvenue dans votre espace FolloWeight !");
    scrollViewportToTop({ smooth: false });
  }

  function handleOnboardingSkipDemo() {
    commitState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        onboardingCompleted: true,
      },
    }));
    setShowOnboardingOverride(false);
    setActiveTab("dashboard");
    scrollViewportToTop({ smooth: false });
  }

  const showOnboardingWizard =
    !state.profile.onboardingCompleted || showOnboardingOverride;

  const isNutritionTab =
    activeTab === "scanner" || activeTab === "fridge" || activeTab === "fasting";

  const dailyGoalHealth = computeDailyGoalHealthStatus({
    intakeKcal: todayBalance.intakeKcal,
    targetIntakeKcal: todayBalance.targetIntakeKcal,
    proteinG: todayBalance.macros.proteinG,
    targetProteinG: anthro.targets.proteinG,
    waterMl: todayBalance.waterMl,
    targetWaterMl: anthro.targets.waterMl,
    rawSteps: todayBalance.rawSteps,
    dailyStepGoal: state.profile.dailyStepGoal,
    workoutMinutes: todayBalance.workoutMinutes,
  });

  const streakSnapshot =
    streakReconciliation?.snapshot ??
    reconcileStreakState(
      state.streak ?? createDefaultStreakState(),
      {
        meals: state.meals,
        waters: state.waters,
        steps: state.steps,
        workouts: state.workouts,
        weights: state.weights,
        measurements: state.measurements,
        fasting: state.fasting,
        medications: state.medications ?? [],
        challenges: state.challenges,
        completedMindsetDates: state.completedMindsetDates,
      },
      todayKey
    ).snapshot;

  const isStreakLitToday = streakSnapshot.status === "active_today";
  const isStreakFrozenToday = streakSnapshot.status === "frozen_today";
  const isStreakAtRisk = streakSnapshot.status === "at_risk";

  return (
    <MotionConfig reducedMotion="user">
      <div className="vp-scroll-progress-bar" aria-hidden="true" />
      <div className="min-h-screen max-w-[100vw] overflow-x-clip bg-[var(--vp-bg)] text-[var(--vp-text)] vp-main-pb lg:flex">
        {showOnboardingWizard && (
          <OnboardingWizard
            initialProfile={state.profile}
            initialWidgets={state.enabledWidgets}
            initialWearable={state.wearable}
            onCompleteFresh={handleOnboardingCompleteFresh}
            onSkipDemo={handleOnboardingSkipDemo}
          />
        )}

        {/* Sidebar Desktop */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-500/15 bg-[var(--vp-surface)] p-4 justify-between sticky top-0 h-screen">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 px-1">
              <FolloWeightLogo size={42} subtitle="Web & Android" />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    setThemeColorOpen(true);
                  }}
                  aria-label="Personnaliser la couleur du thème"
                  title="Couleur du thème"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-500/25 bg-slate-500/10 text-emerald-300 hover:border-emerald-400/40"
                >
                  <Palette className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    setTheme((t) => (t === "dark" ? "light" : "dark"));
                  }}
                  aria-label="Changer thème clair ou sombre"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-500/25 bg-slate-500/10 text-slate-300 hover:border-emerald-400/40"
                >
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="streak-sidebar-pill"
              onClick={() => {
                triggerLightHaptic();
                setStreakSheetOpen(true);
              }}
              aria-label={`Ma série quotidienne : ${streakSnapshot.currentStreak} jours`}
              className={`w-full flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                isStreakFrozenToday
                  ? "border-sky-400/45 bg-sky-500/15 text-sky-100 hover:bg-sky-500/20"
                  : isStreakLitToday
                    ? "border-orange-400/50 bg-gradient-to-r from-orange-500/20 to-amber-500/15 text-orange-100 hover:border-orange-300"
                    : isStreakAtRisk
                      ? "border-amber-400/55 bg-amber-500/15 text-amber-100 hover:border-amber-300"
                      : "border-slate-500/25 bg-slate-500/10 text-slate-200 hover:border-orange-400/45"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                    isStreakFrozenToday
                      ? "border-sky-400/40 bg-sky-500/25 text-sky-300"
                      : streakSnapshot.currentStreak > 0
                        ? "border-orange-400/45 bg-orange-500/25 text-orange-300"
                        : "border-slate-500/30 bg-slate-800/70 text-slate-400"
                  }`}
                >
                  <Flame className="h-5 w-5 fill-current" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-black tracking-tight leading-tight flex items-center gap-1.5">
                    <span>{streakSnapshot.currentStreak} j</span>
                    <span className="text-[10px] font-bold uppercase tracking-wide opacity-85">
                      Série
                    </span>
                  </div>
                  <div className="text-[11px] font-medium truncate opacity-85">
                    {isStreakLitToday
                      ? "Flamme allumée 🔥"
                      : isStreakFrozenToday
                        ? "Gel actif ❄️"
                        : isStreakAtRisk
                          ? "À valider avant minuit"
                          : streakSnapshot.status === "broken_repairable"
                            ? "Réparation dispo"
                            : "1 action = +1 j"}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right text-[10px] font-bold leading-tight">
                <div className="text-sky-300">❄️ {streakSnapshot.freezeInventory}</div>
                <div className="text-cyan-300">💎 {streakSnapshot.gems}</div>
              </div>
            </button>

            <nav className="space-y-1">
              {DESKTOP_PRIMARY_TABS.map((t) => {
                const Icon = t.icon;
                const active = t.isActive(activeTab);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      navigateToTab(t.id);
                    }}
                    className={`relative overflow-hidden w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? "text-slate-950 font-semibold"
                        : "text-slate-300 hover:bg-slate-500/10"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-xl bg-emerald-500"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4 shrink-0" />
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  navigateToTab("fw_ai");
                }}
                aria-label="Ouvrir Coach IA 3D"
                className={`mt-2 w-full flex items-center justify-between gap-2.5 rounded-2xl border-2 px-3.5 py-3 text-left transition shadow-md ${
                  activeTab === "fw_ai"
                    ? "border-emerald-400 bg-emerald-500 text-slate-950 shadow-emerald-500/25"
                    : "border-emerald-500/50 bg-gradient-to-r from-emerald-500/18 via-emerald-500/10 to-cyan-500/15 text-[var(--vp-text)] hover:border-emerald-400 hover:from-emerald-500/25"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${
                      activeTab === "fw_ai"
                        ? "bg-slate-950 text-emerald-400"
                        : "bg-emerald-500 text-slate-950 shadow-emerald-500/35"
                    }`}
                  >
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold tracking-tight leading-tight">
                      Coach IA
                    </div>
                    <div
                      className={`text-[11px] font-semibold truncate ${
                        activeTab === "fw_ai" ? "text-slate-900/80" : "text-emerald-400"
                      }`}
                    >
                      Mascotte 3D · Gemini
                    </div>
                  </div>
                </div>
                <span
                  title={dailyGoalHealth.reasonFr}
                  aria-label={dailyGoalHealth.status === "on_track" ? "En bonne voie" : "À surveiller"}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    dailyGoalHealth.status === "on_track"
                      ? "bg-emerald-400 text-slate-950 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                      : "bg-rose-500 text-white shadow-[0_0_8px_rgba(244,63,94,0.6)]"
                  }`}
                >
                  {dailyGoalHealth.status === "on_track" ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                </span>
              </button>

              <div className="pt-2 mt-2 border-t border-slate-500/15 space-y-1">
                {DESKTOP_SECONDARY_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        triggerLightHaptic();
                        navigateToTab(t.id);
                      }}
                      className={`relative overflow-hidden w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                        active
                          ? "text-emerald-300 font-bold"
                          : "text-slate-400 hover:bg-slate-500/10 hover:text-slate-200"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="desktop-secondary-nav-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-xl bg-emerald-500/20 border border-emerald-400/35"
                        />
                      )}
                      <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>

            <div className="space-y-2 pt-2 border-t border-slate-500/15">
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setQuickActionsOpen(true);
                }}
                className="vp-shimmer-btn w-full flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Action rapide
              </button>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    setGoalsModalOpen(true);
                  }}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-500/20 bg-slate-500/10 px-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400/45"
                >
                  <Trophy className="h-4 w-4 text-amber-300" />
                  Objectifs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    setWearablesOpen(true);
                  }}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-500/20 bg-slate-500/10 px-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/45"
                >
                  <Watch className="h-4 w-4 text-cyan-300" />
                  Montre
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    openGlossaryCatalog();
                  }}
                  className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-500/20 bg-slate-500/10 px-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-300/45"
                >
                  <HelpCircle className="h-4 w-4 text-cyan-300" />
                  Lexique
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setSubscriptionReasonFr(null);
                  setSubscriptionOpen(true);
                }}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/10"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                {isFwPlusActive(state.subscription) ? "FW+ Actif" : "Découvrir FolloWeight Plus"}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-500/10 border border-slate-500/20 p-3 text-xs space-y-2">
            <div className="flex justify-between text-slate-300">
              <span className="font-semibold">{state.profile.name}</span>
              <strong className="text-emerald-300">{state.profile.weightKg} kg</strong>
            </div>
            <div className="text-[11px] text-slate-400">
              Cible : {anthro.targetIntakeKcal} kcal/j · {state.profile.dailyStepGoal} pas
            </div>
            {installPrompt && (
              <button
                type="button"
                onClick={() => void installPrompt.prompt()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Installer l&apos;app
              </button>
            )}
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          {/* Topbar Mobile Épurée */}
          <header
            data-home-clip="top"
            className="lg:hidden sticky top-0 z-30 vp-mobile-header bg-[var(--vp-surface-glass)] backdrop-blur-md border-b border-slate-500/15 px-3 pb-2 flex items-center justify-between gap-2"
          >
            <FolloWeightLogo size={28} showWordmark={true} subtitle="" compactMobileWordmark />

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="streak-header-pill"
                onClick={() => {
                  triggerLightHaptic();
                  setStreakSheetOpen(true);
                }}
                aria-label={`Ma série quotidienne : ${streakSnapshot.currentStreak} jours`}
                title={`Série : ${streakSnapshot.currentStreak} j · ${streakSnapshot.freezeInventory} Gel(s)`}
                className={`inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-2xl border px-2.5 text-sm font-black tracking-tight transition ${
                  isStreakFrozenToday
                    ? "border-sky-400/55 bg-sky-500/20 text-sky-200"
                    : isStreakLitToday
                      ? "border-orange-400/60 bg-orange-500/20 text-orange-200 shadow-sm shadow-orange-500/20"
                      : isStreakAtRisk
                        ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                        : "border-slate-500/30 bg-slate-500/15 text-slate-300"
                }`}
              >
                <Flame
                  className={`h-4 w-4 shrink-0 ${
                    isStreakFrozenToday
                      ? "text-sky-300"
                      : streakSnapshot.currentStreak > 0
                        ? "text-orange-400 fill-current"
                        : "text-slate-400"
                  }`}
                />
                <span className="tabular-nums">{streakSnapshot.currentStreak}</span>
                {isStreakAtRisk && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300 animate-pulse" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  navigateToTab("fw_ai");
                }}
                aria-label={`Ouvrir Coach IA · ${
                  dailyGoalHealth.status === "on_track" ? "En bonne voie" : "À surveiller"
                }`}
                className={`inline-flex h-11 items-center gap-1.5 rounded-2xl border-2 px-3 text-xs font-extrabold tracking-tight transition shadow-sm ${
                  activeTab === "fw_ai"
                    ? "border-emerald-300 bg-emerald-500 text-slate-950 shadow-emerald-500/30"
                    : "border-emerald-500/60 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 text-[var(--vp-text)] hover:border-emerald-400"
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Coach IA</span>
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                    dailyGoalHealth.status === "on_track"
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-rose-500 text-white"
                  }`}
                >
                  {dailyGoalHealth.status === "on_track" ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-2.5 w-2.5" />
                  )}
                </span>
              </button>

              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void installPrompt.prompt()}
                  className="inline-flex h-11 items-center gap-1 px-2.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  App
                </button>
              )}

              <button
                type="button"
                data-testid="header-account-menu"
                onClick={() => {
                  triggerLightHaptic();
                  setAccountMenuOpen(true);
                }}
                aria-label="Mon compte, montre, lexique et thème"
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border ${
                  activeTab === "profile"
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                    : "border-slate-500/25 bg-slate-500/10 text-slate-200"
                }`}
              >
                <UserCheck className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Sous-navigation Nutrition unifiée (Photo · Écrit · Frigo · Jeûne · Code-barres) */}
          {isNutritionTab && (
            <div className="px-4 pt-3">
              <div className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-500/20 bg-slate-500/10 p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setScannerEntryMode("photo");
                    setActiveTab("scanner");
                  }}
                  className={`relative overflow-hidden rounded-xl py-2 px-1 transition ${
                    activeTab === "scanner" && scannerEntryMode === "photo"
                      ? "text-slate-950"
                      : "text-emerald-300"
                  }`}
                >
                  {activeTab === "scanner" && scannerEntryMode === "photo" && (
                    <motion.span
                      layoutId="plate-subnav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-xl bg-emerald-500"
                    />
                  )}
                  <span className="relative z-10">Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScannerEntryMode("text");
                    setActiveTab("scanner");
                  }}
                  className={`relative overflow-hidden rounded-xl py-2 px-1 transition ${
                    activeTab === "scanner" && scannerEntryMode === "text"
                      ? "text-slate-950"
                      : "text-slate-300"
                  }`}
                >
                  {activeTab === "scanner" && scannerEntryMode === "text" && (
                    <motion.span
                      layoutId="plate-subnav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-xl bg-emerald-500"
                    />
                  )}
                  <span className="relative z-10">Écrit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("fridge")}
                  className={`relative overflow-hidden rounded-xl py-2 px-1 transition ${
                    activeTab === "fridge"
                      ? "text-slate-950"
                      : "text-slate-300"
                  }`}
                >
                  {activeTab === "fridge" && (
                    <motion.span
                      layoutId="plate-subnav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-xl bg-emerald-500"
                    />
                  )}
                  <span className="relative z-10">Frigo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("fasting")}
                  className={`relative overflow-hidden rounded-xl py-2 px-1 transition ${
                    activeTab === "fasting"
                      ? "text-slate-950"
                      : "text-slate-300"
                  }`}
                >
                  {activeTab === "fasting" && (
                    <motion.span
                      layoutId="plate-subnav-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-xl bg-emerald-500"
                    />
                  )}
                  <span className="relative z-10">Jeûne</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBarcodeOpen(true)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl py-2 px-1 text-amber-300 hover:bg-amber-500/15"
                >
                  <ScanBarcode className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Scan</span>
                </button>
              </div>
            </div>
          )}

          <main
            className={`mx-auto p-4 sm:p-6 ${
              activeTab === "dashboard" ? "max-w-6xl min-[1440px]:max-w-[1480px]" : "max-w-6xl"
            }`}
          >
            <AnimatePresence>
              {savedNotice && (
                <motion.div
                  key="saved-notice"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: -18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  className="fixed top-3 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:min-w-[340px] sm:max-w-lg z-50 flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/60 bg-slate-950/95 backdrop-blur-md px-4 py-3 text-xs font-semibold text-emerald-100 shadow-2xl"
                >
                  <span>✓ {savedNotice}</span>
                  <button
                    type="button"
                    onClick={() => setSavedNotice(null)}
                    className="rounded-lg border border-emerald-400/35 px-2 py-0.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/20"
                  >
                    OK
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            {goalCelebrationBanner && (
              <div
                role="status"
                aria-live="polite"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/55 bg-gradient-to-r from-emerald-500/20 via-amber-500/15 to-emerald-500/20 px-4 py-3.5 text-xs shadow-lg"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/40">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-200">
                      {goalCelebrationBanner.badgeFr}
                    </span>
                    <p className="mt-1 font-extrabold text-white text-sm">
                      {goalCelebrationBanner.titleFr}
                    </p>
                    <p className="mt-0.5 text-slate-100 leading-relaxed">
                      {goalCelebrationBanner.bodyFr}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {getNotificationPermissionState() === "default" && (
                    <button
                      type="button"
                      onClick={() => void requestFastingNotificationPermission()}
                      className="rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      Activer notifs 🔔
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setGoalsModalOpen(true);
                      setGoalCelebrationBanner(null);
                    }}
                    className="rounded-xl bg-amber-400 px-3 py-1.5 font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    Mes objectifs
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoalCelebrationBanner(null)}
                    className="rounded-xl border border-white/20 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-white/10"
                  >
                    Merci !
                  </button>
                </div>
              </div>
            )}
            {fastingBannerAlert && activeTab !== "dashboard" && (
              <div
                role="status"
                aria-live="polite"
                className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    navigateToTab("fasting");
                    setFastingBannerAlert(null);
                  }}
                  className="min-w-0 flex-1 truncate text-left font-bold text-emerald-200 hover:underline"
                >
                  {fastingBannerAlert.title}
                </button>
                <button
                  type="button"
                  aria-label="Fermer l'alerte jeûne"
                  onClick={() => setFastingBannerAlert(null)}
                  className="shrink-0 rounded-lg px-2 py-0.5 text-slate-300 hover:bg-white/10"
                >
                  ×
                </button>
              </div>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === "dashboard" && (
              <DashboardView
                profile={state.profile}
                anthro={anthro}
                todayBalance={todayBalance}
                recentBalances={recentBalances}
                weightTrend={weightTrend}
                scaleDecoder={scaleDecoder}
                mealsWithPhotos={mealsWithPhotos}
                rangeDays={rangeDays}
                onRangeChange={setRangeDays}
                onAddWater={addWaterMl}
                onQuickLogWeight={(weightKg, waistCm) => {
                  const safeKg = roundToDecimals(weightKg, 2);
                  const safeWaist =
                    waistCm !== undefined ? roundToDecimals(waistCm, 2) : undefined;
                  commitState((prev) => ({
                    ...prev,
                    profile: {
                      ...prev.profile,
                      weightKg: safeKg,
                      waistCm: safeWaist ?? prev.profile.waistCm,
                    },
                    weights: [
                      ...prev.weights,
                      {
                        id: `wt-${Date.now()}`,
                        dateKey: todayKey,
                        timestamp: new Date().toISOString(),
                        weightKg: safeKg,
                        waistCm: safeWaist,
                      },
                    ],
                  }));
                  scrollViewportToTop({ smooth: true });
                }}
                onNavigateTab={(tab, subTab) => {
                  if (subTab) setBodyLabSubTab(subTab);
                  navigateToTab(tab);
                }}
                onSelectMealToInspect={(mealId) => {
                  setHighlightedMealId(mealId);
                  navigateToTab("scanner");
                }}
                onSwitchToRealProfile={() => setShowOnboardingOverride(true)}
                latestMeasurement={latestMeasurement}
                latestBloodPanel={latestBloodPanel}
                photosCount={state.bodyPhotoMetas.length}
                fasting={state.fasting}
                enabledWidgets={state.enabledWidgets}
                wearable={state.wearable}
                completedMindsetDates={state.completedMindsetDates}
                onToggleWidget={(id) =>
                  commitState((prev) => {
                    const exists = prev.enabledWidgets.includes(id);
                    if (exists && prev.enabledWidgets.length <= 2) return prev;
                    const next = exists
                      ? prev.enabledWidgets.filter((w) => w !== id)
                      : [...prev.enabledWidgets, id];
                    return { ...prev, enabledWidgets: next };
                  })
                }
                onOpenWearables={() => setWearablesOpen(true)}
                onSyncHealthConnect={handleQuickHealthConnectSync}
                onOpenBarcode={() => setBarcodeOpen(true)}
                onToggleMindsetToday={() =>
                  commitState((prev) => {
                    const exists = prev.completedMindsetDates.includes(todayKey);
                    return {
                      ...prev,
                      completedMindsetDates: exists
                        ? prev.completedMindsetDates
                        : [...prev.completedMindsetDates, todayKey],
                    };
                  })
                }
                onNavigateFasting={() => navigateToTab("fasting")}
                onSetWaterToday={setWaterTodayMl}
                onUpdateProfilePatch={updateProfilePatch}
                onUpdateFasting={(nextFasting, alsoSetDefaultProtocol) => {
                  commitState((prev) => ({
                    ...prev,
                    fasting: nextFasting,
                    profile: alsoSetDefaultProtocol
                      ? sanitizeUserProfile({
                          ...prev.profile,
                          preferredFasting: alsoSetDefaultProtocol,
                        })
                      : prev.profile,
                  }));
                }}
                onUpdateTodaySteps={(steps: number) => updateTodaySteps(steps, "manual")}
                onNotifySaved={notifySavedAndScrollHome}
                challenges={state.challenges}
                goalEvaluations={goalReconciliation?.evaluationsById}
                onOpenGoalsModal={() => setGoalsModalOpen(true)}
                onToggleChallengeToday={toggleChallengeToday}
                medications={state.medications ?? []}
                onToggleMedicationToday={handleToggleMedicationToday}
                onSaveMeal={(meal: MealEntry) =>
                  commitState((prev) => ({ ...prev, meals: [meal, ...prev.meals] }))
                }
                todayMeals={state.meals.filter((m) => m.dateKey === todayKey)}
                onDeleteMeal={(mealId: string) =>
                  commitState((prev) => ({
                    ...prev,
                    meals: prev.meals.filter((m) => m.id !== mealId),
                  }))
                }
                onOpenWrittenMeal={() => {
                  setScannerEntryMode("text");
                  navigateToTab("scanner");
                }}
                onOpenPhotoMeal={() => {
                  setScannerEntryMode("photo");
                  navigateToTab("scanner");
                }}
                onOpenQuickWeight={() => setQuickWeightOpen(true)}
                onOpenVoiceAutofill={() => setVoiceAutofillOpen(true)}
                streakDays={streakSnapshot.currentStreak}
                streakProtectedToday={streakSnapshot.isTodayProtected}
                onOpenStreak={() => setStreakSheetOpen(true)}
                todayWorkouts={todayWorkouts}
              />
            )}

            {activeTab === "scanner" && (
              <MealScannerView
                meals={state.meals}
                todayDateKey={todayKey}
                specialMode={state.profile.specialMode}
                primaryGoal={state.profile.primaryGoal}
                fasting={state.fasting}
                preferredFasting={state.profile.preferredFasting}
                highlightedMealId={highlightedMealId}
                entryMode={scannerEntryMode}
                isDemoProfile={Boolean(state.profile.isDemoProfile)}
                bmrKcal={anthro.bmrKcal}
                todayIntakeKcal={todayBalance.intakeKcal}
                totalExpenditureKcal={todayBalance.totalExpenditureKcal}
                subscription={state.subscription}
                onRecordVisionScan={() =>
                  commitState((prev) => ({
                    ...prev,
                    subscription: recordVisionScanUsage(prev.subscription, todayKey),
                  }))
                }
                onOpenSubscriptionModal={(reason) => {
                  setSubscriptionReasonFr(reason ?? null);
                  setSubscriptionOpen(true);
                }}
                onOpenBarcode={() => setBarcodeOpen(true)}
                onSaveMeal={(meal: MealEntry) => {
                  commitState((prev) => ({ ...prev, meals: [meal, ...prev.meals] }));
                  scrollViewportToTop({ smooth: true });
                }}
                onUpdateMeal={(updated: MealEntry) =>
                  commitState((prev) => ({
                    ...prev,
                    meals: prev.meals.map((m) => (m.id === updated.id ? updated : m)),
                  }))
                }
                onDeleteMeal={(mealId: string) =>
                  commitState((prev) => ({
                    ...prev,
                    meals: prev.meals.filter((m) => m.id !== mealId),
                  }))
                }
              />
            )}

            {activeTab === "fridge" && (
              <FridgeChefView
                remainingKcal={Math.max(250, todayBalance.remainingToTargetKcal)}
                rawRemainingKcal={todayBalance.remainingToTargetKcal}
                remainingProteinG={Math.max(20, anthro.targets.proteinG - todayBalance.macros.proteinG)}
                remainingFiberG={Math.max(5, anthro.targets.fiberG - todayBalance.macros.fiberG)}
                specialMode={state.profile.specialMode}
                primaryGoal={state.profile.primaryGoal}
                todayDateKey={todayKey}
                historyScans={state.fridgeScans}
                subscription={state.subscription}
                onRecordVisionScan={() =>
                  commitState((prev) => ({
                    ...prev,
                    subscription: recordVisionScanUsage(prev.subscription, todayKey),
                  }))
                }
                onOpenSubscriptionModal={(reason) => {
                  setSubscriptionReasonFr(reason ?? null);
                  setSubscriptionOpen(true);
                }}
                onSaveFridgeScan={(scan: FridgeScanSession) =>
                  commitState((prev) => ({
                    ...prev,
                    fridgeScans: [scan, ...prev.fridgeScans.slice(0, 9)],
                  }))
                }
                onLogRecipeAsMeal={(meal: MealEntry) => {
                  commitState((prev) => ({ ...prev, meals: [meal, ...prev.meals] }));
                  scrollViewportToTop({ smooth: true });
                }}
              />
            )}

            {activeTab === "fasting" && (
              <FastingView
                fasting={state.fasting}
                profile={state.profile}
                bmi={anthro.bmi}
                pushScheduleSpec={pushScheduleSpec}
                onUpdateFasting={(nextFasting: FastingConfig) =>
                  commitState((prev) => ({ ...prev, fasting: nextFasting }))
                }
              />
            )}

            {activeTab === "activity" && (
              <ActivityCoachView
                profile={state.profile}
                bmrKcal={anthro.bmrKcal}
                todayBalance={todayBalance}
                recentBalances={recentBalances}
                todayWorkouts={todayWorkouts}
                allWorkouts={state.workouts}
                difficultDayDates={state.difficultDayDates}
                onUpdateSteps={updateTodaySteps}
                onUpdateStepGoal={(goal: number) => updateProfilePatch({ dailyStepGoal: goal })}
                onLogWorkout={(session: WorkoutSession) =>
                  commitState((prev) => ({
                    ...prev,
                    workouts: [session, ...prev.workouts],
                  }))
                }
                onDeleteWorkout={(sessionId: string) =>
                  commitState((prev) => ({
                    ...prev,
                    workouts: prev.workouts.filter((w) => w.id !== sessionId),
                  }))
                }
                onUpdateWorkout={(updated: WorkoutSession) =>
                  commitState((prev) => ({
                    ...prev,
                    workouts: prev.workouts.map((w) =>
                      w.id === updated.id ? updated : w
                    ),
                  }))
                }
                onActivateDifficultDay={(dateKey: string) =>
                  commitState((prev) => ({
                    ...prev,
                    difficultDayDates: prev.difficultDayDates.includes(dateKey)
                      ? prev.difficultDayDates
                      : [...prev.difficultDayDates, dateKey],
                  }))
                }
              />
            )}

            {activeTab === "profile" && (
              <ProfileChallengesView
                profile={state.profile}
                anthro={anthro}
                todayBalance={todayBalance}
                challenges={state.challenges}
                goalEvaluations={goalReconciliation?.evaluationsById}
                pushScheduleSpec={pushScheduleSpec}
                streakSnapshot={streakReconciliation?.snapshot ?? null}
                fasting={state.fasting}
                onOpenGoalsModal={() => setGoalsModalOpen(true)}
                theme={theme}
                onChangeTheme={setTheme}
                onOpenThemeColor={() => setThemeColorOpen(true)}
                onReopenOnboarding={() => setShowOnboardingOverride(true)}
                onSaveProfile={(nextProfile: UserProfile) => updateProfilePatch(nextProfile)}
                onSavedReturnHome={(msg: string) => {
                  setActiveTab("dashboard");
                  notifySavedAndScrollHome(msg);
                }}
                medications={state.medications ?? []}
                onSaveMedication={handleSaveMedication}
                onToggleMedicationToday={handleToggleMedicationToday}
                onToggleMedicationActive={handleToggleMedicationActive}
                onDeleteMedication={handleDeleteMedication}
                onAddChallenge={(c: CustomChallenge) =>
                  commitState((prev) => ({ ...prev, challenges: [c, ...prev.challenges] }))
                }
                onToggleChallengeToday={toggleChallengeToday}
                onDeleteChallenge={(id: string) =>
                  commitState((prev) => ({
                    ...prev,
                    challenges: prev.challenges.filter((c) => c.id !== id),
                  }))
                }
                onStartFreshWithProfile={(nextProfile: UserProfile) => {
                  const fresh = buildFreshUserState({
                    ...nextProfile,
                    onboardingCompleted: true,
                  });
                  setState(fresh);
                  void saveVitalPulseState(fresh);
                  setActiveTab("dashboard");
                  scrollViewportToTop({ smooth: false });
                }}
                onResetDemo={() => {
                  const demo = buildDemoSeedState();
                  demo.profile.onboardingCompleted = true;
                  setState(demo);
                  void saveVitalPulseState(demo);
                  scrollViewportToTop({ smooth: false });
                }}
              />
            )}

            {activeTab === "bodylab" && (
              <BodyLabView
                profile={state.profile}
                todayDateKey={todayKey}
                weights={state.weights}
                measurements={state.measurements}
                bloodPanels={state.bloodPanels}
                bodyPhotoMetas={state.bodyPhotoMetas}
                initialSubTab={bodyLabSubTab}
                onSaveMeasurement={(entry: BodyMeasurementEntry) => {
                  commitState((prev) => {
                    const filtered = prev.measurements.filter((m) => m.id !== entry.id);
                    const nextMeasurements = [...filtered, entry].sort((a, b) =>
                      a.dateKey.localeCompare(b.dateKey)
                    );
                    const latest = nextMeasurements[nextMeasurements.length - 1];
                    const nextWeights =
                      typeof entry.weightKg === "number"
                        ? [
                            ...prev.weights,
                            {
                              id: `wt-m-${entry.id}`,
                              dateKey: entry.dateKey,
                              timestamp: entry.createdAt,
                              weightKg: entry.weightKg,
                              waistCm: entry.waistCm,
                            },
                          ]
                        : prev.weights;
                    return {
                      ...prev,
                      profile: {
                        ...prev.profile,
                        weightKg: latest?.weightKg ?? prev.profile.weightKg,
                        waistCm: latest?.waistCm ?? prev.profile.waistCm,
                      },
                      measurements: nextMeasurements,
                      weights: nextWeights,
                    };
                  });
                  scrollViewportToTop({ smooth: true });
                }}
                onDeleteMeasurement={(id: string) =>
                  commitState((prev) => ({
                    ...prev,
                    measurements: prev.measurements.filter((m) => m.id !== id),
                  }))
                }
                onSaveBloodPanel={(panel: BloodPanelEntry) => {
                  commitState((prev) => {
                    const filtered = prev.bloodPanels.filter((b) => b.id !== panel.id);
                    return {
                      ...prev,
                      bloodPanels: [...filtered, panel].sort((a, b) =>
                        a.dateKey.localeCompare(b.dateKey)
                      ),
                    };
                  });
                  scrollViewportToTop({ smooth: true });
                }}
                onDeleteBloodPanel={(id: string) =>
                  commitState((prev) => ({
                    ...prev,
                    bloodPanels: prev.bloodPanels.filter((b) => b.id !== id),
                  }))
                }
                onSaveBodyPhotoMeta={(meta: BodyPhotoMeta) =>
                  commitState((prev) => ({
                    ...prev,
                    bodyPhotoMetas: [
                      ...prev.bodyPhotoMetas.filter((p) => p.id !== meta.id),
                      meta,
                    ].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
                  }))
                }
                onDeleteBodyPhotoMeta={(id: string) => {
                  void deleteBodyPhotoDataUrl(id);
                  commitState((prev) => ({
                    ...prev,
                    bodyPhotoMetas: prev.bodyPhotoMetas.filter((p) => p.id !== id),
                  }));
                }}
              />
            )}

            {activeTab === "medical" && <MedicalHubView />}

            {activeTab === "fw_ai" && (
              <FwAiCoachView
                profile={state.profile}
                anthro={anthro}
                todayBalance={todayBalance}
                fasting={state.fasting}
                weightTrend={weightTrend}
                latestBloodPanel={latestBloodPanel}
                todayMeals={state.meals.filter((m) => m.dateKey === todayKey)}
                todayWorkouts={state.workouts.filter((w) => w.dateKey === todayKey)}
                allWorkouts={state.workouts}
                recentBalances={recentBalances}
                wearable={state.wearable}
                challenges={state.challenges}
                latestMeasurement={latestMeasurement}
                messages={state.fwAiMessages}
                subscription={state.subscription}
                todayKey={todayKey}
                onAppendMessages={(
                  userMsg,
                  assistantMsg,
                  incrementQuota,
                  webSearchUsed
                ) =>
                  commitState((prev) => {
                    let nextSub = incrementQuota
                      ? recordFwAiMessageUsage(prev.subscription, todayKey)
                      : prev.subscription;
                    if (webSearchUsed) {
                      nextSub = recordWebSearchUsage(nextSub, todayKey);
                    }
                    return {
                      ...prev,
                      fwAiMessages: [...prev.fwAiMessages, userMsg, assistantMsg].slice(-60),
                      subscription: nextSub,
                    };
                  })
                }
                onClearConversation={() =>
                  commitState((prev) => ({
                    ...prev,
                    fwAiMessages: prev.fwAiMessages.slice(0, 1),
                  }))
                }
                onOpenSubscriptionModal={(reason) => {
                  setSubscriptionReasonFr(reason ?? null);
                  setSubscriptionOpen(true);
                }}
                onOpenVoiceAutofill={() => setVoiceAutofillOpen(true)}
              />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Dock flottant 5 slots Mobile (Accueil · Nutrition · ＋ · Activité · Progrès) */}
        <nav
          aria-label="Navigation principale"
          data-home-clip="bottom"
          className="vp-glass-dock vp-safe-pb lg:hidden fixed bottom-2 inset-x-3 z-40 rounded-3xl grid grid-cols-5 items-center px-1.5 py-1.5"
        >
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              navigateToTab("dashboard");
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-semibold min-h-[48px] ${
              activeTab === "dashboard" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {activeTab === "dashboard" && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={SPRING_PILL}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15"
              />
            )}
            <LayoutDashboard className="relative z-10 w-4 h-4" />
            <span className="relative z-10">Accueil</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              navigateToTab("scanner");
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-semibold min-h-[48px] ${
              isNutritionTab ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {isNutritionTab && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={SPRING_PILL}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15"
              />
            )}
            <Utensils className="relative z-10 w-4 h-4" />
            <span className="relative z-10">Nutrition</span>
          </button>

          <motion.button
            type="button"
            aria-label="Ajouter"
            whileTap={{ scale: 0.9 }}
            transition={SPRING_SNAPPY}
            onClick={() => {
              triggerLightHaptic();
              setQuickActionsOpen(true);
            }}
            className="mx-auto -mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/35 ring-4 ring-[var(--vp-bg)]"
          >
            <Plus className="h-6 w-6 stroke-[2.6]" />
          </motion.button>

          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              navigateToTab("activity");
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-semibold min-h-[48px] ${
              activeTab === "activity" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {activeTab === "activity" && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={SPRING_PILL}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15"
              />
            )}
            <Footprints className="relative z-10 w-4 h-4" />
            <span className="relative z-10">Activité</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              navigateToTab("bodylab");
            }}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-semibold min-h-[48px] ${
              activeTab === "bodylab" ? "text-emerald-400" : "text-slate-400"
            }`}
          >
            {activeTab === "bodylab" && (
              <motion.span
                layoutId="mobile-dock-pill"
                transition={SPRING_PILL}
                className="absolute inset-x-1 inset-y-0.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/15"
              />
            )}
            <TrendingUp className="relative z-10 w-4 h-4" />
            <span className="relative z-10">Progrès</span>
          </button>
        </nav>

        {/* Modales globales v3 */}
        <QuickActionSheet
          open={quickActionsOpen}
          onClose={() => setQuickActionsOpen(false)}
          onLogWeight={() => setQuickWeightOpen(true)}
          onScanMeal={() => {
            setScannerEntryMode("photo");
            navigateToTab("scanner");
          }}
          onWriteMeal={() => {
            setScannerEntryMode("text");
            navigateToTab("scanner");
          }}
          onScanBarcode={() => setBarcodeOpen(true)}
          onOpenFridge={() => navigateToTab("fridge")}
          onOpenFasting={() => navigateToTab("fasting")}
          onAddWater250={() => addWaterMl(250)}
          onOpenWearables={() => setWearablesOpen(true)}
          onOpenGoals={() => setGoalsModalOpen(true)}
          onOpenFwAi={() => navigateToTab("fw_ai")}
          onOpenActivity={() => navigateToTab("activity")}
          onOpenMedical={() => navigateToTab("medical")}
          onOpenGlossary={() => openGlossaryCatalog()}
          onOpenTheme={() => setThemeColorOpen(true)}
          onOpenVoiceAutofill={() => setVoiceAutofillOpen(true)}
          onOpenStreak={() => setStreakSheetOpen(true)}
          streakDays={streakSnapshot.currentStreak}
          waterTodayMl={todayBalance.waterMl}
        />

        <QuickWeightSheet
          open={quickWeightOpen}
          onClose={() => setQuickWeightOpen(false)}
          previousWeightKg={state.profile.weightKg}
          previousDateLabel={
            weightTrend.length > 0 ? weightTrend[weightTrend.length - 1].dateKey : undefined
          }
          previousWaistCm={state.profile.waistCm}
          todayDateKey={todayKey}
          onSaveWeight={({ weightKg, dateKey, timeHm, waistCm }) => {
            const safeKg = roundToDecimals(weightKg, 2);
            const safeWaist =
              waistCm !== undefined ? roundToDecimals(waistCm, 1) : undefined;
            const isoTs = `${dateKey}T${timeHm}:00`;
            commitState((prev) => {
              const nextWeights = [
                ...prev.weights,
                {
                  id: `wt-${Date.now()}`,
                  dateKey,
                  timestamp: isoTs,
                  weightKg: safeKg,
                  waistCm: safeWaist,
                },
              ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
              const latest = nextWeights[nextWeights.length - 1];
              return {
                ...prev,
                profile: {
                  ...prev.profile,
                  weightKg: latest ? latest.weightKg : safeKg,
                  waistCm: safeWaist ?? prev.profile.waistCm,
                },
                weights: nextWeights,
              };
            });
            notifySavedAndScrollHome(
              safeWaist !== undefined
                ? `Pesée enregistrée : ${safeKg.toFixed(1).replace(".", ",")} kg · Taille ${safeWaist.toFixed(1).replace(".", ",")} cm.`
                : `Pesée enregistrée : ${safeKg.toFixed(1).replace(".", ",")} kg.`
            );
          }}
          onOpenTrends={() => navigateToTab("bodylab")}
        />

        <ThemeColorSheet
          open={themeColorOpen}
          onClose={() => setThemeColorOpen(false)}
          theme={theme}
          onChangeTheme={setTheme}
          accentColor={accentColor}
          onChangeAccentColor={(hex) => setAccentColor(normalizeHexColor(hex))}
        />

        <GoalsManagerModal
          open={goalsModalOpen}
          onClose={() => setGoalsModalOpen(false)}
          profile={state.profile}
          anthro={anthro}
          challenges={state.challenges}
          evaluationsById={goalReconciliation?.evaluationsById ?? {}}
          onAddGoal={(goal) =>
            commitState((prev) => ({ ...prev, challenges: [goal, ...prev.challenges] }))
          }
          onToggleGoalToday={toggleChallengeToday}
          onToggleGoalNotification={toggleChallengeNotification}
          onDeleteGoal={(id) =>
            commitState((prev) => ({
              ...prev,
              challenges: prev.challenges.filter((c) => c.id !== id),
            }))
          }
          onPreviewCelebration={(ev) => setGoalCelebrationBanner(ev)}
        />

        <BarcodeScannerModal
          open={barcodeOpen}
          onClose={() => setBarcodeOpen(false)}
          dateKey={todayKey}
          subscription={state.subscription}
          onOpenSubscriptionModal={(reason) => {
            setSubscriptionReasonFr(reason ?? null);
            setSubscriptionOpen(true);
          }}
          onAddMeal={(meal) =>
            commitState((prev) => ({ ...prev, meals: [meal, ...prev.meals] }))
          }
        />

        <WearablesSyncSheet
          open={wearablesOpen}
          onClose={() => setWearablesOpen(false)}
          wearable={state.wearable}
          onApplySync={(patch) =>
            commitState((prev) => {
              let nextSteps = prev.steps;
              if (
                typeof patch.stepsToday === "number" &&
                Number.isFinite(patch.stepsToday) &&
                patch.stepsToday >= 0
              ) {
                const safeSteps = Math.max(0, Math.min(100000, Math.round(patch.stepsToday)));
                const exists = prev.steps.some((s) => s.dateKey === todayKey);
                nextSteps = exists
                  ? prev.steps.map((s) =>
                      s.dateKey === todayKey
                        ? {
                            ...s,
                            steps: safeSteps,
                            source: "health_connect",
                            updatedAt: new Date().toISOString(),
                          }
                        : s
                    )
                  : [
                      ...prev.steps,
                      {
                        dateKey: todayKey,
                        steps: safeSteps,
                        source: "health_connect",
                        updatedAt: new Date().toISOString(),
                      },
                    ];
              }
              const validWeight =
                typeof patch.weightKg === "number" &&
                Number.isFinite(patch.weightKg) &&
                patch.weightKg >= 30 &&
                patch.weightKg <= 250
                  ? +patch.weightKg.toFixed(2)
                  : undefined;
              const nextEnabledWidgets =
                patch.wearable.healthConnectLinked &&
                !prev.enabledWidgets.includes("health_connect")
                  ? ["health_connect" as DashboardWidgetId, ...prev.enabledWidgets]
                  : prev.enabledWidgets;
              return {
                ...prev,
                wearable: patch.wearable,
                steps: nextSteps,
                enabledWidgets: nextEnabledWidgets,
                profile:
                  validWeight !== undefined
                    ? { ...prev.profile, weightKg: validWeight }
                    : prev.profile,
              };
            })
          }
        />

        <SubscriptionModal
          open={subscriptionOpen}
          onClose={() => setSubscriptionOpen(false)}
          subscription={state.subscription}
          todayKey={todayKey}
          triggerReasonFr={subscriptionReasonFr}
          onActivateTrial={() =>
            commitState((prev) => ({
              ...prev,
              subscription: startSevenDayFreeTrial(prev.subscription, todayKey),
            }))
          }
          onSelectPlanPreview={(tier: SubscriptionTier) =>
            commitState((prev) => ({
              ...prev,
              subscription: activatePlanTier(prev.subscription, tier, todayKey),
            }))
          }
          onUpdateSubscription={(nextSub) =>
            commitState((prev) => ({
              ...prev,
              subscription: nextSub,
            }))
          }
        />

        <VoiceAutofillSheet
          open={voiceAutofillOpen}
          onClose={() => setVoiceAutofillOpen(false)}
          profile={state.profile}
          isMinor={anthro.minorSafetyLock}
          medications={state.medications ?? []}
          subscription={state.subscription}
          todayKey={todayKey}
          onApplyActions={(actions) => handleApplyVoiceAutofillActions(actions)}
          onRecordVoiceUsage={() =>
            commitState((prev) => ({
              ...prev,
              subscription: recordVoiceAutofillUsage(prev.subscription, todayKey),
            }))
          }
          onOpenSubscriptionModal={(reason) => {
            setVoiceAutofillOpen(false);
            setSubscriptionReasonFr(reason ?? null);
            setSubscriptionOpen(true);
          }}
        />

        <StreakSheet
          open={streakSheetOpen}
          onClose={() => setStreakSheetOpen(false)}
          profile={state.profile}
          todayKey={todayKey}
          streak={state.streak ?? createDefaultStreakState()}
          snapshot={streakSnapshot}
          onUpdateStreak={(nextStreak) =>
            commitState((prev) => ({
              ...prev,
              streak: nextStreak,
            }))
          }
          onNotify={notifySavedAndScrollHome}
        />

        <AccountMenuSheet
          open={accountMenuOpen}
          onClose={() => setAccountMenuOpen(false)}
          profileName={state.profile.name}
          theme={theme}
          fwPlusActive={isFwPlusActive(state.subscription)}
          onOpenProfile={() => navigateToTab("profile")}
          onOpenWearables={() => setWearablesOpen(true)}
          onOpenGoals={() => setGoalsModalOpen(true)}
          onOpenGlossary={() => openGlossaryCatalog()}
          onOpenThemeColor={() => setThemeColorOpen(true)}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          onOpenSubscription={() => {
            setSubscriptionReasonFr(null);
            setSubscriptionOpen(true);
          }}
        />

        <GlossaryPortalHost />
      </div>
    </MotionConfig>
  );
}
