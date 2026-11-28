"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  ExternalLink,
  Flag,
  Globe,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AnthropometricReport,
  BloodPanelEntry,
  BodyMeasurementEntry,
  CustomChallenge,
  DailyEnergyBalance,
  FastingConfig,
  FwAiMessage,
  MealEntry,
  SubscriptionState,
  UserProfile,
  WearableSyncState,
  WeightTrendPoint,
  WorkoutSession,
} from "@/types/vitalpulse";
import {
  canSendFwAiMessage,
  canUseLiveWebSearch,
} from "@/lib/billing-bridge";
import { computeFastingLiveStatus } from "@/lib/fasting-engine";
import { SPORT_DISCIPLINES_CATALOG } from "@/data/exercises-compendium";
import { ImeSafeTextInput } from "@/components/ui/ImeSafeInput";
import {
  buildPersonalizedFwAiBriefing,
  computeDailyGoalHealthStatus,
  parseSimpleMarkdownBlocks,
  shouldEnableLiveWebSearch,
  type FwAiContextPayload,
} from "@/lib/fw-ai-engine";
import { resolveEffectiveAge } from "@/lib/metabolic-engine";
import type { MascotMood } from "@/components/coach/FwAiMascot3D";

const FwAiMascot3D = dynamic(
  () => import("@/components/coach/FwAiMascot3D").then((m) => m.FwAiMascot3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-24 w-24 items-center justify-center rounded-2xl border border-emerald-400/25 bg-slate-900/80">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-400" />
      </div>
    ),
  }
);

interface FwAiCoachViewProps {
  profile: UserProfile;
  anthro: AnthropometricReport;
  todayBalance: DailyEnergyBalance;
  fasting: FastingConfig;
  weightTrend: WeightTrendPoint[];
  latestBloodPanel: BloodPanelEntry | null;
  todayMeals?: MealEntry[];
  todayWorkouts?: WorkoutSession[];
  allWorkouts?: WorkoutSession[];
  recentBalances?: DailyEnergyBalance[];
  wearable?: WearableSyncState;
  challenges?: CustomChallenge[];
  latestMeasurement?: BodyMeasurementEntry | null;
  messages: FwAiMessage[];
  subscription: SubscriptionState;
  todayKey: string;
  onAppendMessages: (
    userMsg: FwAiMessage,
    assistantMsg: FwAiMessage,
    incrementQuota: boolean,
    webSearchUsed?: boolean
  ) => void;
  onClearConversation: () => void;
  onOpenSubscriptionModal: (reason?: string) => void;
  onOpenVoiceAutofill?: () => void;
}

const FREE_LIMIT_LABEL = 5;

function FormattedCoachText({ content }: { content: string }) {
  const blocks = useMemo(() => parseSimpleMarkdownBlocks(content), [content]);
  if (blocks.length === 0) {
    return <p className="whitespace-pre-line">{content}</p>;
  }
  return (
    <div className="space-y-1.5">
      {blocks.map((block, idx) => {
        const rendered = block.segments.map((seg, sIdx) =>
          seg.type === "bold" ? (
            <strong key={sIdx} className="font-bold text-white">
              {seg.text}
            </strong>
          ) : (
            <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
          )
        );
        if (block.type === "bullet") {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span>{rendered}</span>
            </div>
          );
        }
        return <p key={idx}>{rendered}</p>;
      })}
    </div>
  );
}

export function FwAiCoachView({
  profile,
  anthro,
  todayBalance,
  fasting,
  weightTrend,
  latestBloodPanel,
  todayMeals = [],
  todayWorkouts = [],
  allWorkouts = [],
  recentBalances = [],
  wearable,
  challenges = [],
  latestMeasurement,
  messages,
  subscription,
  todayKey,
  onAppendMessages,
  onClearConversation,
  onOpenSubscriptionModal,
  onOpenVoiceAutofill,
}: FwAiCoachViewProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingWebSearch, setPendingWebSearch] = useState(false);
  const [justSpoke, setJustSpoke] = useState(false);
  const [mascotNotice, setMascotNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [voiceSupported] = useState(() => {
    if (typeof window === "undefined") return false;
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  });

  const listBottomRef = useRef<HTMLDivElement | null>(null);
  const spokeTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spokeTimerRef.current) window.clearTimeout(spokeTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const quota = useMemo(
    () => canSendFwAiMessage(subscription, todayKey),
    [subscription, todayKey]
  );
  const webQuota = useMemo(
    () => canUseLiveWebSearch(subscription, todayKey),
    [subscription, todayKey]
  );

  const fastingLive = useMemo(() => computeFastingLiveStatus(fasting), [fasting]);

  const contextPayload: FwAiContextPayload = useMemo(() => {
    const latestTrend = weightTrend[weightTrend.length - 1];
    const weekAgoTrend = weightTrend[Math.max(0, weightTrend.length - 7)];

    const balances7d = recentBalances.slice(-7);
    const nDays = Math.max(1, balances7d.length);
    const workouts7d = allWorkouts.filter((w) => {
      const diffDays =
        (Date.now() - Date.parse(w.dateKey)) / (1000 * 60 * 60 * 24);
      return Number.isFinite(diffDays) && diffDays >= -1 && diffDays <= 7;
    });

    const latestWaist = latestMeasurement?.waistCm ?? profile.waistCm;

    return {
      profile: {
        name: profile.name,
        age: resolveEffectiveAge(profile),
        birthDate: profile.birthDate,
        sex: profile.sex,
        weightKg: profile.weightKg,
        targetWeightKg: profile.targetWeightKg,
        primaryGoal: profile.primaryGoal,
        specialMode: profile.specialMode,
        athleticLevel: profile.athleticLevel,
        favoriteSports: profile.favoriteSports,
        favoriteSportsLabels: (profile.favoriteSports || []).map(
          (id) => SPORT_DISCIPLINES_CATALOG.find((s) => s.id === id)?.label ?? id
        ),
        trainingSessionsPerWeek: profile.trainingSessionsPerWeek,
        trainingSessionsPerDay: profile.trainingSessionsPerDay,
        trainingAvgMinutes: profile.trainingAvgMinutes,
        city: profile.city,
        pregnant: profile.pregnant,
      },
      anthro: {
        bmi: anthro.bmi,
        wthr: anthro.wthr,
        targetIntakeKcal: anthro.targetIntakeKcal,
        clinicalFloorKcal: anthro.clinicalFloorKcal,
        estimatedMaintenanceKcal: anthro.estimatedMaintenanceKcal,
        perMealProteinBolusG: anthro.perMealProteinBolusG,
        minorSafetyLock: anthro.minorSafetyLock,
        targets: anthro.targets,
      },
      todayBalance: {
        intakeKcal: todayBalance.intakeKcal,
        targetIntakeKcal: todayBalance.targetIntakeKcal,
        sportRefuelKcal: todayBalance.sportRefuelKcal,
        remainingToTargetKcal: todayBalance.remainingToTargetKcal,
        activeCaloriesKcal:
          todayBalance.netWorkoutsKcal + todayBalance.netStepsKcal,
        workoutMinutes: todayBalance.workoutMinutes,
        rawSteps: todayBalance.rawSteps,
        waterMl: todayBalance.waterMl,
        macros: {
          proteinG: todayBalance.macros.proteinG,
          carbsG: todayBalance.macros.carbsG,
          fatG: todayBalance.macros.fatG,
          fiberG: todayBalance.macros.fiberG,
          sodiumMg: todayBalance.macros.sodiumMg,
        },
      },
      fasting: {
        protocolId: fasting.protocolId,
        mode: fastingLive.mode,
        eatWindowHours: fastingLive.eatWindowHours,
        countdownHms: fastingLive.countdownHms,
      },
      weightTrend: latestTrend
        ? {
            currentRawKg: latestTrend.rawWeightKg,
            currentEmaKg: latestTrend.emaWeightKg,
            delta7dKg: weekAgoTrend
              ? +(latestTrend.emaWeightKg - weekAgoTrend.emaWeightKg).toFixed(2)
              : 0,
          }
        : undefined,
      latestBloodPanel: latestBloodPanel
        ? {
            overallScore: latestBloodPanel.analysis.overallScore,
            renalProteinGuardTriggered:
              latestBloodPanel.analysis.renalProteinGuardTriggered,
            criticalFlags: latestBloodPanel.analysis.criticalFlags,
          }
        : undefined,
      todayMeals: todayMeals.slice(-8).map((m) => ({
        title: m.dishTitle,
        mealType: m.mealType,
        kcal: m.caloriesCentral,
        proteinG: Math.round(m.macros.proteinG),
        novaGroup: m.novaGroup,
      })),
      todayWorkouts: todayWorkouts.slice(-5).map((w) => ({
        title: w.title,
        minutes: w.durationMinutes,
        kcal: w.netCaloriesBurned,
        rpe: w.rpe,
      })),
      weeklySummary:
        balances7d.length > 0
          ? {
              avgKcal7d: Math.round(
                balances7d.reduce((acc, b) => acc + b.intakeKcal, 0) / nDays
              ),
              avgProtein7d: Math.round(
                balances7d.reduce((acc, b) => acc + b.macros.proteinG, 0) / nDays
              ),
              avgSteps7d: Math.round(
                balances7d.reduce((acc, b) => acc + b.rawSteps, 0) / nDays
              ),
              workoutsCount7d: workouts7d.length,
              workoutMinutes7d: Math.round(
                workouts7d.reduce((acc, w) => acc + w.durationMinutes, 0)
              ),
              avgWaterMl7d: Math.round(
                balances7d.reduce((acc, b) => acc + b.waterMl, 0) / nDays
              ),
            }
          : undefined,
      wearable:
        wearable && wearable.ecosystem !== "none"
          ? {
              ecosystem: wearable.ecosystem,
              deviceName: wearable.deviceName,
              heartRateBpm: wearable.lastHeartRateBpm,
              syncedDistanceKm: wearable.syncedDistanceKmToday,
              healthConnectLinked: wearable.healthConnectLinked,
            }
          : undefined,
      bodyMetrics: {
        waistCm: latestWaist,
        bmiCategoryFr: anthro.bmiCategoryFr,
        bmrKcal: anthro.bmrKcal,
      },
      activeChallenges: challenges
        .filter((c) => c.active)
        .slice(0, 4)
        .map((c) => ({
          title: c.title,
          progressPct: Math.min(
            100,
            Math.round((c.completedDates.length / Math.max(1, c.durationDays)) * 100)
          ),
        })),
    };
  }, [
    profile,
    anthro,
    todayBalance,
    fasting.protocolId,
    fastingLive,
    weightTrend,
    latestBloodPanel,
    todayMeals,
    todayWorkouts,
    allWorkouts,
    recentBalances,
    wearable,
    challenges,
    latestMeasurement,
  ]);

  const briefing = useMemo(
    () => buildPersonalizedFwAiBriefing(contextPayload),
    [contextPayload]
  );

  const mascotMood: MascotMood = useMemo(() => {
    if (loading) return "thinking";
    if (justSpoke) return "speaking";
    const protDone =
      todayBalance.macros.proteinG >= Math.max(1, anthro.targets.proteinG);
    const stepsDone =
      todayBalance.rawSteps >= Math.max(1, profile.dailyStepGoal || 8000);
    if (protDone || stepsDone || todayBalance.workoutMinutes >= 30) {
      return "celebrating";
    }
    return "idle";
  }, [loading, justSpoke, todayBalance, anthro.targets.proteinG, profile.dailyStepGoal]);

  const goalHealth = useMemo(
    () =>
      computeDailyGoalHealthStatus({
        intakeKcal: todayBalance.intakeKcal,
        targetIntakeKcal: todayBalance.targetIntakeKcal,
        proteinG: todayBalance.macros.proteinG,
        targetProteinG: anthro.targets.proteinG,
        waterMl: todayBalance.waterMl,
        targetWaterMl: anthro.targets.waterMl,
        rawSteps: todayBalance.rawSteps,
        dailyStepGoal: profile.dailyStepGoal,
        workoutMinutes: todayBalance.workoutMinutes,
      }),
    [
      todayBalance.intakeKcal,
      todayBalance.targetIntakeKcal,
      todayBalance.macros.proteinG,
      anthro.targets.proteinG,
      todayBalance.waterMl,
      anthro.targets.waterMl,
      todayBalance.rawSteps,
      profile.dailyStepGoal,
      todayBalance.workoutMinutes,
    ]
  );

  const hasUserMessages = messages.some((m) => m.role === "user");

  function handleMascotTap() {
    const remainingKcal = Math.max(0, todayBalance.remainingToTargetKcal);
    const remProt = Math.max(
      0,
      Math.round(anthro.targets.proteinG - todayBalance.macros.proteinG)
    );
    setMascotNotice(
      `Données chargées en direct : ${remainingKcal} kcal restantes et ${remProt} g de protéines à compléter aujourd'hui.`
    );
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setMascotNotice(null), 3500);
  }

  function startVoiceDictation() {
    if (typeof window === "undefined" || listeningVoice) return;
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const recog = new Ctor();
      recog.lang = "fr-FR";
      recog.interimResults = false;
      setListeningVoice(true);
      recog.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recog.onerror = () => setListeningVoice(false);
      recog.onend = () => setListeningVoice(false);
      recog.start();
    } catch {
      setListeningVoice(false);
    }
  }

  async function sendQuestion(rawText: string) {
    const question = rawText.trim();
    if (!question || loading) return;

    if (!quota.allowed) {
      onOpenSubscriptionModal(
        quota.isPlus
          ? "Limite de sécurité personnelle quotidienne atteinte pour aujourd'hui."
          : `Vos ${FREE_LIMIT_LABEL} questions gratuites FW AI d'aujourd'hui ont été utilisées (remise à zéro à minuit). La saisie code EAN, le jeûne et vos courbes restent illimités !`
      );
      return;
    }

    setErrorMsg(null);
    setPendingWebSearch(webQuota.allowed && shouldEnableLiveWebSearch(question));
    setLoading(true);
    setInput("");

    const userMsg: FwAiMessage = {
      id: `fw-u-${Date.now()}`,
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/fw-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context: contextPayload,
          licenseToken: subscription.licenseToken,
          allowWebSearch: webQuota.allowed,
          history: messages.slice(-12).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      if (!res.ok) {
        throw new Error(
          "FW AI n'a pas pu répondre (votre question gratuite n'a pas été décomptée)."
        );
      }
      const data = await res.json();
      const usedWeb = Boolean(data.webSearchUsed);
      const assistantMsg: FwAiMessage = {
        id: `fw-a-${Date.now()}`,
        role: "assistant",
        content: String(data.replyFr || "Réponse indisponible."),
        createdAt: new Date().toISOString(),
        provider: data.provider || "clinical-deterministic",
        quickActions: Array.isArray(data.quickActions) ? data.quickActions : [],
        webSearchUsed: usedWeb,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
      onAppendMessages(userMsg, assistantMsg, !data.safetyGuardTriggered, usedWeb);
      setJustSpoke(true);
      if (spokeTimerRef.current) window.clearTimeout(spokeTimerRef.current);
      spokeTimerRef.current = window.setTimeout(() => setJustSpoke(false), 4500);
      setTimeout(() => listBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Erreur réseau : votre question n'a pas été décomptée."
      );
    } finally {
      setLoading(false);
      setPendingWebSearch(false);
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Carte Héros : Mascotte IA 3D interactive + Statut temps réel */}
      <div className="vp-card-accent p-3.5 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FwAiMascot3D
              mood={mascotMood}
              goalStatus={goalHealth.status}
              size={hasUserMessages ? "compact" : "hero"}
              onTap={handleMascotTap}
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  Coach FW AI
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  <Globe className="h-3 w-3 shrink-0" />
                  Gemini · Web &amp; Données Live
                </span>
                <span
                  title={goalHealth.reasonFr}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    goalHealth.status === "on_track"
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-400/45 bg-rose-500/15 text-rose-200"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      goalHealth.status === "on_track"
                        ? "bg-emerald-400"
                        : "bg-rose-400 animate-pulse"
                    }`}
                  />
                  {goalHealth.pillLabelFr} ({goalHealth.metCount}/{goalHealth.totalCount})
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-snug">
                Compagnon Santé &amp; Sport déjà synchronisé sur vos repas, votre montre, votre poids et vos séances.
              </p>

              {/* Boutons quota / clear sur ligne compacte */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onOpenSubscriptionModal()}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    quota.isPlus
                      ? "border-amber-400/40 bg-amber-500/15 text-amber-200"
                      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  }`}
                >
                  {quota.isPlus ? (
                    <>
                      <Crown className="h-3 w-3" />
                      FW+ · 80/j
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      {quota.remainingToday}/{quota.limitToday} gratuites · FW+
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClearConversation}
                  title="Nouvelle conversation"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  Nouveau
                </button>
                {onOpenVoiceAutofill && (
                  <button
                    type="button"
                    onClick={onOpenVoiceAutofill}
                    className="inline-flex items-center gap-1 rounded-full border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Mic className="h-3 w-3" />
                    Remplir par la voix (FW+)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bandeau de métriques live cliquables */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2.5">
          {briefing.statusPills.map((pill) => (
            <button
              key={pill.label}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(pill.prompt)}
              className="rounded-full border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/60 hover:text-emerald-200 transition disabled:opacity-50"
            >
              {pill.label}
            </button>
          ))}
        </div>

        {mascotNotice && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
            {mascotNotice}
          </div>
        )}
      </div>

      {/* Puces rapides contextuelles */}
      <div className="flex flex-wrap gap-1.5">
        {briefing.suggestedPrompts.map((p) => (
          <button
            key={p}
            type="button"
            disabled={loading}
            onClick={() => void sendQuestion(p)}
            className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Fil de discussion */}
      <div className="vp-card p-3.5 sm:p-5 space-y-3 max-h-[54vh] overflow-y-auto">
        {!hasUserMessages && (
          <div className="flex flex-col items-start">
            <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl border border-emerald-400/30 bg-slate-900/95 px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed text-slate-100">
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Briefing en direct de votre mascotte
              </div>
              <FormattedCoachText content={briefing.greetingFr} />
            </div>
          </div>
        )}

        {messages.map((m) => {
          const isUser = m.role === "user";
          const reported = reportedIds.includes(m.id);
          const isCopied = copiedId === m.id;
          return (
            <div
              key={m.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                  isUser
                    ? "bg-emerald-500 text-slate-950 font-semibold"
                    : "border border-slate-700/80 bg-slate-900/90 text-slate-100"
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-line">{m.content}</p>
                ) : (
                  <FormattedCoachText content={m.content} />
                )}

                {!isUser &&
                  (m.webSearchUsed ||
                    (m.sources?.length ?? 0) > 0 ||
                    m.provider === "gemini-fw-ai" ||
                    m.provider === "openai-fw-ai") && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {m.webSearchUsed || (m.sources?.length ?? 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          🌐 Recherche Web temps réel
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          ⚡ IA Cloud FolloWeight
                        </span>
                      )}
                      {m.sources && m.sources.length > 0 && (
                        <>
                          {m.sources.map((s) => (
                            <a
                              key={s.url}
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={s.title}
                              className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300 hover:border-sky-400 transition max-w-full"
                            >
                              <span className="truncate max-w-[180px]">{s.domain}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          ))}
                        </>
                      )}
                    </div>
                  )}

                {!isUser && (
                  <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(m.quickActions || []).map((qa) => (
                        <button
                          key={qa}
                          type="button"
                          disabled={loading}
                          onClick={() => void sendQuestion(qa)}
                          className="rounded-lg border border-slate-700 bg-slate-950/70 px-2 py-1 text-[10px] text-emerald-300 hover:border-emerald-400"
                        >
                          {qa}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(m.content);
                          setCopiedId(m.id);
                          window.setTimeout(() => setCopiedId(null), 2000);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-emerald-300"
                      >
                        {isCopied ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {isCopied ? "Copié" : "Copier"}
                      </button>

                      <button
                        type="button"
                        disabled={reported}
                        onClick={() => {
                          setReportedIds((prev) =>
                            prev.includes(m.id) ? prev : [...prev, m.id]
                          );
                          setReportNotice(
                            "Signalement transmis à l'équipe FolloWeight — merci."
                          );
                          void fetch("/api/ai-reports", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              messageId: m.id,
                              excerpt: m.content.slice(0, 500),
                              reason: "user_flag_in_chat",
                              provider: m.provider,
                            }),
                          }).catch(() => {});
                        }}
                        className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-amber-300 disabled:text-amber-300"
                      >
                        <Flag className="h-3 w-3" />
                        {reported ? "Signalé" : "Signaler"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start">
            <div className="rounded-2xl border border-sky-400/35 bg-slate-900/90 px-3.5 py-2.5 text-xs text-emerald-300 animate-pulse">
              {pendingWebSearch
                ? "Recherche Web Google & analyse de vos métriques…"
                : "Votre mascotte IA analyse vos données santé & sport…"}
            </div>
          </div>
        )}

        <div ref={listBottomRef} />
      </div>

      {reportNotice && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-2.5 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span>{reportNotice}</span>
          <button
            type="button"
            onClick={() => setReportNotice(null)}
            className="text-[11px] underline"
          >
            Fermer
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Formulaire envoi */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="flex items-center gap-2"
      >
        <ImeSafeTextInput
          type="text"
          value={input}
          onValueChange={setInput}
          placeholder="Posez votre question santé, repas ou entraînement…"
          className="flex-1 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
        />
        {voiceSupported && (
          <button
            type="button"
            onClick={startVoiceDictation}
            title="Dicter une question"
            aria-label="Dicter une question vocale"
            className={`inline-flex items-center justify-center rounded-2xl border p-3 transition ${
              listeningVoice
                ? "border-rose-400 bg-rose-500/20 text-rose-200 animate-pulse"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400"
            }`}
          >
            {listeningVoice ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-3 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Envoyer</span>
        </button>
      </form>

      {/* Mention légale discrète */}
      <div className="rounded-xl border border-slate-800/70 bg-slate-950/60 px-3 py-1.5 text-[10px] text-slate-400 flex items-center gap-2">
        <ShieldAlert className="h-3.5 w-3.5 text-sky-400 shrink-0" />
        <span>
          Coach éducatif propulsé par Google Gemini (+ Web sélectif). Aucun diagnostic médical ; calculs corporels déterministes sur votre appareil.
        </span>
      </div>
    </div>
  );
}
