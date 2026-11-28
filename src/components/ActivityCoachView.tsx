"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Eye,
  Flame,
  Footprints,
  HeartHandshake,
  History,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Star,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import {
  EXERCISES_COMPENDIUM,
  SPORT_DISCIPLINES_CATALOG,
} from "@/data/exercises-compendium";
import { computeAnthropometrics, computeWorkoutNetCalories } from "@/lib/metabolic-engine";
import { detectPlatformCapabilities } from "@/lib/native-bridge";
import { getExerciseVisualSpec, MUSCLE_LABELS_FR } from "@/lib/exercise-biomechanics";
import { ExerciseVisualStage } from "@/components/coach/ExerciseVisualStage";
import { MiniExerciseAvatar } from "@/components/coach/MiniExerciseAvatar";
import { LiveSportTrackerCard } from "@/components/LiveSportTrackerCard";
import { LocalActivitiesCard } from "@/components/LocalActivitiesCard";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { InfoTip } from "@/components/ui/InfoTip";
import {
  cancelSession,
  finishSessionToSummary,
  formatChronoMmSs,
  getElapsedSeconds,
  INITIAL_WORKOUT_SESSION_STATE,
  markSessionSaved,
  openPreviewSession,
  openReadySession,
  pauseSessionTimer,
  resumeSessionTimer,
  startSessionTimer,
  type WorkoutSessionMachineState,
} from "@/lib/workout-session-machine";
import {
  DailyEnergyBalance,
  ExerciseCategory,
  ExerciseDefinition,
  StepSource,
  UserProfile,
  WorkoutSession,
} from "@/types/vitalpulse";

interface ActivityCoachViewProps {
  profile: UserProfile;
  bmrKcal: number;
  todayBalance: DailyEnergyBalance;
  recentBalances: DailyEnergyBalance[];
  todayWorkouts: WorkoutSession[];
  allWorkouts?: WorkoutSession[];
  difficultDayDates: string[];
  onUpdateSteps: (steps: number, source: StepSource) => void;
  onLogWorkout: (session: WorkoutSession) => void;
  onDeleteWorkout?: (sessionId: string) => void;
  onUpdateWorkout?: (updated: WorkoutSession) => void;
  onActivateDifficultDay: (dateKey: string) => void;
  onUpdateStepGoal?: (goal: number) => void;
}

const FAVORITE_EXERCISES_STORAGE_KEY = "vitalpulse_favorite_exercises";

const CATEGORIES: { id: "all" | ExerciseCategory; label: string }[] = [
  { id: "all", label: `Toutes (${EXERCISES_COMPENDIUM.length})` },
  { id: "gym_hypertrophy", label: "Musculation" },
  { id: "endurance_cardio", label: "Cardio & Endurance" },
  { id: "team_racket_combat", label: "Sports & Combat" },
  { id: "sos_2min", label: "2 min express" },
  { id: "vilpa", label: "Pics actifs" },
  { id: "home_cardio_no_jump", label: "Maison sans sauts" },
  { id: "strength_tone", label: "Renforcement" },
  { id: "digestive_walk", label: "Marche" },
  { id: "desk_mobility", label: "Mobilité" },
];

const INTENSITY_PRESETS: Array<{
  label: "Modérée" | "Soutenue" | "Compétition";
  mult: number;
  defaultRpe: number;
}> = [
  { label: "Modérée", mult: 0.88, defaultRpe: 5 },
  { label: "Soutenue", mult: 1.0, defaultRpe: 7 },
  { label: "Compétition", mult: 1.15, defaultRpe: 9 },
];

export function ActivityCoachView({
  profile,
  bmrKcal,
  todayBalance,
  recentBalances,
  todayWorkouts,
  allWorkouts,
  difficultDayDates,
  onUpdateSteps,
  onLogWorkout,
  onDeleteWorkout,
  onUpdateWorkout,
  onActivateDifficultDay,
  onUpdateStepGoal,
}: ActivityCoachViewProps) {
  const [category, setCategory] = useState<"all" | ExerciseCategory>("all");
  const [manualStepsInput, setManualStepsInput] = useState(String(todayBalance.rawSteps));
  const [stepGoalDraft, setStepGoalDraft] = useState(String(profile.dailyStepGoal));
  const [showGoalEditor, setShowGoalEditor] = useState(false);
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [pedometerLive, setPedometerLive] = useState(false);
  const [showSecondaryTools, setShowSecondaryTools] = useState(false);
  const [caps, setCaps] = useState(() => detectPlatformCapabilities());

  // Favoris exercices locaux
  const [favoriteExerciseIds, setFavoriteExerciseIds] = useState<string[]>([]);
  const [onlyFavoriteExercises, setOnlyFavoriteExercises] = useState(false);

  // Machine à états stricte : preview vs séance active vs récapitulatif
  const [sessionMachine, setSessionMachine] = useState<WorkoutSessionMachineState>(
    INITIAL_WORKOUT_SESSION_STATE
  );
  const [chronoNowMs, setChronoNowMs] = useState<number>(() => Date.now());
  const [selectedMoveIndex, setSelectedMoveIndex] = useState(0);
  const [playerSheetOpen, setPlayerSheetOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  // Saisie/récapitulatif de fin de séance ou saisie manuelle passée
  const [customMinutes, setCustomMinutes] = useState(10);
  const [minutesDraft, setMinutesDraft] = useState("10");
  const [rpe, setRpe] = useState(6);
  const [intensityLabel, setIntensityLabel] = useState<"Modérée" | "Soutenue" | "Compétition">(
    "Soutenue"
  );
  const [setsDraft, setSetsDraft] = useState("14");
  const [repsDraft, setRepsDraft] = useState("10");
  const [loadDraft, setLoadDraft] = useState("40");

  // Édition rapide dans l'historique + annulation suppression
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [editingDurationDraft, setEditingDurationDraft] = useState<string>("10");
  const [deletedUndoItem, setDeletedUndoItem] = useState<WorkoutSession | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setCaps(detectPlatformCapabilities());
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(FAVORITE_EXERCISES_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setFavoriteExerciseIds(parsed.filter((x): x is string => typeof x === "string"));
          }
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (!showGoalEditor) {
      setStepGoalDraft(String(profile.dailyStepGoal));
    }
  }, [profile.dailyStepGoal, showGoalEditor]);

  useEffect(() => {
    if (!showManualSteps) {
      setManualStepsInput(String(todayBalance.rawSteps));
    }
  }, [todayBalance.rawSteps, showManualSteps]);

  // Podomètre navigateur par accéléromètre (DeviceMotionEvent)
  useEffect(() => {
    if (!pedometerLive || typeof window === "undefined") return;
    let lastPeakAt = 0;
    let currentSteps = todayBalance.rawSteps;

    const handler = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const now = Date.now();
      if (mag > 12.2 && now - lastPeakAt > 360) {
        lastPeakAt = now;
        currentSteps += 1;
        onUpdateSteps(currentSteps, "web_motion_sensor");
      }
    };

    window.addEventListener("devicemotion", handler);
    return () => window.removeEventListener("devicemotion", handler);
  }, [pedometerLive, todayBalance.rawSteps, onUpdateSteps]);

  // Ticker d'affichage uniquement quand la séance est réellement démarrée ("running")
  // strictement indépendant du ralenti 0,5x de l'animation 3D
  useEffect(() => {
    if (sessionMachine.phase !== "running") return;
    setChronoNowMs(Date.now());
    const id = window.setInterval(() => {
      setChronoNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [sessionMachine.phase]);

  const activeExercise = useMemo(
    () =>
      sessionMachine.exerciseId
        ? EXERCISES_COMPENDIUM.find((e) => e.id === sessionMachine.exerciseId) ?? null
        : null,
    [sessionMachine.exerciseId]
  );

  const elapsedSeconds = useMemo(
    () => getElapsedSeconds(sessionMachine, chronoNowMs),
    [sessionMachine, chronoNowMs]
  );

  const activeDaysLast7 = recentBalances
    .slice(-7)
    .filter(
      (b) =>
        b.workoutMinutes > 0 ||
        b.rawSteps >= Math.max(5000, Math.round(profile.dailyStepGoal * 0.75)) ||
        difficultDayDates.includes(b.dateKey)
    ).length;

  const isDifficultToday = difficultDayDates.includes(todayBalance.dateKey);
  const stepPct = Math.min(
    100,
    Math.round((todayBalance.rawSteps / Math.max(1000, profile.dailyStepGoal)) * 100)
  );

  const anthro = useMemo(() => computeAnthropometrics(profile), [profile]);
  const weeklyWorkoutMinutes = useMemo(
    () => recentBalances.slice(-7).reduce((acc, b) => acc + b.workoutMinutes, 0),
    [recentBalances]
  );
  const showAthleticBanner =
    profile.primaryGoal === "muscle_gain" ||
    profile.primaryGoal === "athletic_performance" ||
    profile.specialMode === "high_protein_athlete" ||
    profile.athleticLevel === "intermediate" ||
    profile.athleticLevel === "athlete" ||
    (profile.favoriteSports?.length ?? 0) > 0;

  const favoriteSportIds = useMemo(
    () => profile.favoriteSports ?? [],
    [profile.favoriteSports]
  );

  const workoutHistory = useMemo(() => {
    const source = allWorkouts ?? todayWorkouts;
    return [...source].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }, [allWorkouts, todayWorkouts]);

  function toggleFavoriteExercise(exerciseId: string) {
    setFavoriteExerciseIds((prev) => {
      const next = prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [exerciseId, ...prev];
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(FAVORITE_EXERCISES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  }

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EXERCISES_COMPENDIUM.filter((e) => {
      if (category !== "all" && e.category !== category) return false;
      if (onlyFavoriteExercises) {
        const isStarred = favoriteExerciseIds.includes(e.id);
        const matchesSport = Boolean(e.sportTag && favoriteSportIds.includes(e.sportTag));
        if (!isStarred && !matchesSport) return false;
      }
      if (q) {
        const spec = getExerciseVisualSpec(e);
        const musclesFr = spec.movements
          .flatMap((m) => [...m.primaryMuscles, ...m.secondaryMuscles])
          .map((m) => MUSCLE_LABELS_FR[m] ?? m)
          .join(" ");
        const moveLabels = spec.movements.map((m) => m.labelFr).join(" ");
        const hay =
          `${e.title} ${e.targetMuscles} ${e.equipment} ${e.difficulty} ${e.instructions.join(" ")} ${moveLabels} ${musclesFr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const aFav = favoriteExerciseIds.includes(a.id) ? 1 : 0;
      const bFav = favoriteExerciseIds.includes(b.id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [category, onlyFavoriteExercises, favoriteExerciseIds, favoriteSportIds, searchQuery]);

  const currentIntensityMult =
    INTENSITY_PRESETS.find((p) => p.label === intensityLabel)?.mult ?? 1.0;

  function openExerciseSheet(
    ex: ExerciseDefinition,
    mode: "preview" | "ready",
    moveIdx?: number
  ) {
    const spec = getExerciseVisualSpec(ex);
    const q = searchQuery.trim().toLowerCase();
    const matchingIdx = q
      ? spec.movements.findIndex((m) => m.labelFr.toLowerCase().includes(q))
      : -1;
    const resolvedIdx =
      typeof moveIdx === "number"
        ? Math.max(0, Math.min(spec.movements.length - 1, moveIdx))
        : matchingIdx >= 0
          ? matchingIdx
          : 0;

    setSelectedMoveIndex(resolvedIdx);
    setCustomMinutes(ex.defaultMinutes);
    setMinutesDraft(String(ex.defaultMinutes));
    setIntensityLabel(ex.difficulty === "Intense" ? "Compétition" : "Soutenue");
    setRpe(
      ex.difficulty === "Très facile"
        ? 4
        : ex.difficulty === "Modéré"
          ? 6
          : ex.difficulty === "Tonique"
            ? 7
            : 8
    );
    setSetsDraft("14");
    setRepsDraft("10");
    setLoadDraft("40");
    setConfirmCancelOpen(false);
    setSessionMachine(
      mode === "preview" ? openPreviewSession(ex.id) : openReadySession(ex.id)
    );
    setPlayerSheetOpen(true);
  }

  function handleCloseOrCancelSheet() {
    if (sessionMachine.phase === "running" || sessionMachine.phase === "paused") {
      if (elapsedSeconds >= 15 && !confirmCancelOpen) {
        setConfirmCancelOpen(true);
        return;
      }
    }
    setConfirmCancelOpen(false);
    setSessionMachine(cancelSession());
    setPlayerSheetOpen(false);
  }

  function handleCompleteToSummary() {
    const now = Date.now();
    const next = finishSessionToSummary(sessionMachine, now);
    const elapsedMins = Math.max(1, Math.round(getElapsedSeconds(next, now) / 60));
    const suggestedMins =
      sessionMachine.phase === "running" || sessionMachine.phase === "paused"
        ? elapsedMins
        : activeExercise?.defaultMinutes ?? 10;
    setCustomMinutes(suggestedMins);
    setMinutesDraft(String(suggestedMins));
    setSessionMachine(next);
    setConfirmCancelOpen(false);
  }

  function persistWorkoutFromMachine(
    ex: ExerciseDefinition,
    mins: number,
    options?: { useIntensity?: boolean; includeTonnage?: boolean; bypassMachine?: boolean }
  ) {
    const sessionId = `wo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!options?.bypassMachine) {
      const guarded = markSessionSaved(sessionMachine, sessionId);
      if (!guarded.shouldPersist) return;
      setSessionMachine(guarded.state);
    }

    const safeMins = Math.max(1, Math.min(240, Math.round(mins || ex.defaultMinutes)));
    const mult = options?.useIntensity ? currentIntensityMult : 1.0;
    const effectiveMet = +(ex.met * mult).toFixed(2);
    const netKcal = computeWorkoutNetCalories(profile.weightKg, bmrKcal, effectiveMet, safeMins);
    const overlapSteps = Math.round(ex.stepsPerMinuteOverlap * safeMins);
    const parsedSets = options?.includeTonnage ? Math.round(Number(setsDraft)) : NaN;
    const parsedReps = options?.includeTonnage ? Math.round(Number(repsDraft)) : NaN;
    const parsedLoad = options?.includeTonnage ? Number(loadDraft) : NaN;

    const session: WorkoutSession = {
      id: sessionId,
      dateKey: todayBalance.dateKey,
      exerciseId: ex.id,
      title: ex.title,
      category: ex.category,
      durationMinutes: safeMins,
      met: effectiveMet,
      netCaloriesBurned: netKcal,
      estimatedStepsOverlap: overlapSteps,
      rpe,
      startedAt: new Date().toISOString(),
      ...(options?.useIntensity ? { intensityLabel } : {}),
      ...(options?.includeTonnage && Number.isFinite(parsedSets) && parsedSets > 0
        ? { setsCount: Math.min(60, parsedSets) }
        : {}),
      ...(options?.includeTonnage && Number.isFinite(parsedReps) && parsedReps > 0
        ? { repsPerSet: Math.min(100, parsedReps) }
        : {}),
      ...(options?.includeTonnage && Number.isFinite(parsedLoad) && parsedLoad >= 0
        ? { loadKg: Math.min(400, +parsedLoad.toFixed(1)) }
        : {}),
    };

    onLogWorkout(session);
    setPlayerSheetOpen(false);
    setSessionMachine(INITIAL_WORKOUT_SESSION_STATE);
    setToast(
      `Séance « ${ex.title} » (${safeMins} min) enregistrée : +${netKcal} kcal estimées.`
    );
    window.setTimeout(() => setToast(null), 4500);
  }

  function handleDeleteWithUndo(w: WorkoutSession) {
    if (!onDeleteWorkout) return;
    onDeleteWorkout(w.id);
    setDeletedUndoItem(w);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setDeletedUndoItem(null);
    }, 6000);
  }

  function handleSaveEditedWorkout(w: WorkoutSession) {
    if (!onUpdateWorkout) return;
    const nextMins = Math.max(1, Math.min(240, Math.round(Number(editingDurationDraft) || w.durationMinutes)));
    const nextKcal = computeWorkoutNetCalories(profile.weightKg, bmrKcal, w.met, nextMins);
    const ratio = w.durationMinutes > 0 ? nextMins / w.durationMinutes : 1;
    onUpdateWorkout({
      ...w,
      durationMinutes: nextMins,
      netCaloriesBurned: nextKcal,
      estimatedStepsOverlap: Math.round(w.estimatedStepsOverlap * ratio),
    });
    setEditingWorkoutId(null);
    setToast(`Durée mise à jour : ${nextMins} min (+${nextKcal} kcal estimées).`);
    window.setTimeout(() => setToast(null), 3500);
  }

  const isActiveRunningOrPaused =
    sessionMachine.phase === "running" || sessionMachine.phase === "paused";

  return (
    <div className="space-y-4">
      {toast && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/20 border border-emerald-400/40 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-300 hover:text-white px-2"
          >
            OK
          </button>
        </div>
      )}

      {deletedUndoItem && (
        <div
          role="status"
          className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-3 text-xs text-amber-100 flex items-center justify-between gap-2"
        >
          <span>Séance « {deletedUndoItem.title} » supprimée de l&apos;historique.</span>
          <button
            type="button"
            onClick={() => {
              onLogWorkout(deletedUndoItem);
              setDeletedUndoItem(null);
            }}
            className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950"
          >
            Annuler
          </button>
        </div>
      )}

      {/* Bannière persistante UNIQUEMENT si une séance réelle est démarrée ou en pause */}
      {activeExercise && isActiveRunningOrPaused && !playerSheetOpen && (
        <div className="vp-card-accent flex items-center justify-between gap-3 rounded-2xl p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <Timer
              className={`h-4 w-4 text-emerald-400 shrink-0 ${
                sessionMachine.phase === "running" ? "animate-pulse" : ""
              }`}
            />
            <div>
              <p className="font-bold text-white">
                {activeExercise.title} ·{" "}
                {sessionMachine.phase === "paused" ? "En pause" : "Séance en cours"}
              </p>
              <p className="text-emerald-300 tabular-nums font-bold">
                Chrono réel : {formatChronoMmSs(elapsedSeconds)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlayerSheetOpen(true)}
              className="min-h-[40px] rounded-xl bg-emerald-500 px-3 py-2 font-bold text-slate-950"
            >
              Reprendre
            </button>
          </div>
        </div>
      )}

      {/* 1. Historique des séances enregistrées (modifiable / supprimable) */}
      {workoutHistory.length > 0 && (
        <div className="vp-card rounded-3xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-400" />
              Séances enregistrées ({todayBalance.workoutMinutes} min aujourd&apos;hui)
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              +{todayBalance.netWorkoutsKcal} kcal estimées
            </span>
          </div>

          <div className="space-y-2">
            {workoutHistory.slice(0, 6).map((w) => {
              const isEditing = editingWorkoutId === w.id;
              return (
                <div
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-500/20 bg-slate-500/10 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-white truncate">{w.title}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {w.dateKey} · {w.durationMinutes} min · +{w.netCaloriesBurned} kcal
                    </p>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Nouvelle durée en minutes"
                        value={editingDurationDraft}
                        onChange={(e) => setEditingDurationDraft(e.target.value.replace(/[^\d]/g, ""))}
                        className="w-16 rounded-lg border border-slate-600 bg-slate-950 px-2 py-1 text-right text-xs font-bold text-white tabular-nums"
                      />
                      <span className="text-[11px] text-slate-400">min</span>
                      <button
                        type="button"
                        onClick={() => handleSaveEditedWorkout(w)}
                        className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingWorkoutId(null)}
                        className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] text-slate-300"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {onUpdateWorkout && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWorkoutId(w.id);
                            setEditingDurationDraft(String(w.durationMinutes));
                          }}
                          aria-label={`Modifier ${w.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-500/25 bg-slate-900/70 text-slate-300 hover:border-emerald-400/50 hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {onDeleteWorkout && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWithUndo(w)}
                          aria-label={`Supprimer ${w.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Catalogue compact en premier : Recherche, Favoris, Filtres & Fiches */}
      <div className="vp-card rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-emerald-400" />
              Activités &amp; Coach 3D ({filteredExercises.length})
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Dépense estimée selon votre poids ({profile.weightKg} kg), hors métabolisme de repos{" "}
              <InfoTip term="met" />.
            </p>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un exercice ou sport..."
                aria-label="Rechercher un exercice ou sport"
                className="min-h-[42px] pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none w-full sm:w-56"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyFavoriteExercises((v) => !v)}
              className={`inline-flex min-h-[42px] items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                onlyFavoriteExercises
                  ? "border-amber-400 bg-amber-500/20 text-amber-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50"
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${onlyFavoriteExercises ? "fill-amber-300 text-amber-300" : "text-amber-300"}`} />
              Favoris
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                category === c.id
                  ? "bg-emerald-500 text-slate-950 font-bold"
                  : "bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredExercises.map((ex) => {
            const estKcal = computeWorkoutNetCalories(
              profile.weightKg,
              bmrKcal,
              ex.met,
              ex.defaultMinutes
            );
            const visualSpec = getExerciseVisualSpec(ex);
            const isStarred = favoriteExerciseIds.includes(ex.id);
            const diffBadgeClass =
              ex.difficulty === "Intense"
                ? "bg-rose-500/20 text-rose-200 border border-rose-400/35"
                : ex.difficulty === "Tonique"
                  ? "bg-amber-500/15 text-amber-200"
                  : "bg-slate-800 text-emerald-300";

            return (
              <div
                key={ex.id}
                className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2.5 hover:border-emerald-400/40 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
                    <span className={`px-2 py-0.5 rounded-full font-medium ${diffBadgeClass}`}>
                      {ex.difficulty} · {ex.defaultMinutes} min
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-amber-300 font-bold tabular-nums">
                        ~+{estKcal} kcal
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteExercise(ex.id)}
                        aria-label={isStarred ? `Retirer ${ex.title} des favoris` : `Mettre ${ex.title} en favori`}
                        className="p-1 rounded-lg hover:bg-slate-800"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isStarred ? "fill-amber-400 text-amber-400" : "text-slate-500"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => openExerciseSheet(ex, "preview")}
                      aria-label={`Aperçu 3D pour ${ex.title}`}
                      className="shrink-0 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-emerald-400/50 p-1 transition cursor-pointer"
                    >
                      <MiniExerciseAvatar exerciseId={ex.id} size={64} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-white leading-snug">{ex.title}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {ex.equipment} · {ex.targetMuscles}
                      </p>
                      {visualSpec.movements.length > 1 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {visualSpec.movements.slice(0, 3).map((mv, idx) => (
                            <button
                              key={`${ex.id}-mv-${idx}`}
                              type="button"
                              onClick={() => openExerciseSheet(ex, "preview", idx)}
                              className="px-2 py-0.5 rounded-md bg-slate-800/90 hover:bg-emerald-500/20 border border-slate-700 text-[10px] text-slate-200 transition"
                            >
                              {mv.labelFr}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Séparation claire : Aperçu 3D (aucun chrono) vs Séance (démarrer) */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => openExerciseSheet(ex, "preview")}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                  >
                    <Eye className="w-3.5 h-3.5 text-sky-400" />
                    Aperçu 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => openExerciseSheet(ex, "ready")}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 border border-emerald-400/35 text-xs font-bold transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Séance
                  </button>
                </div>
              </div>
            );
          })}
          {filteredExercises.length === 0 && (
            <div className="col-span-full rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
              Aucune activité trouvée avec ces filtres — effacez la recherche ou affichez toutes les catégories.
            </div>
          )}
        </div>
      </div>

      {/* 2b. Autour de moi : Google Maps, Marches ADEPS & clubs selon vos pas restants */}
      <LocalActivitiesCard
        defaultCity={profile.city}
        remainingSteps={Math.max(0, profile.dailyStepGoal - todayBalance.rawSteps)}
        dailyStepGoal={profile.dailyStepGoal}
        favoriteSportsLabels={favoriteSportIds.map(
          (id) => SPORT_DISCIPLINES_CATALOG.find((x) => x.id === id)?.label ?? id
        )}
      />

      {/* 3. Outils complémentaires repliés (Podomètre, Suivi direct, Série souple) */}
      <div className="vp-card rounded-3xl p-4">
        <button
          type="button"
          onClick={() => setShowSecondaryTools((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <Footprints className="h-5 w-5 text-sky-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-white">
                Pas du jour ({todayBalance.rawSteps.toLocaleString("fr-FR")}), suivi direct &amp; série souple
              </p>
              <p className="text-[11px] text-slate-400">
                {activeDaysLast7}/7 jours actifs · objectif {profile.dailyStepGoal.toLocaleString("fr-FR")} pas/j
              </p>
            </div>
          </div>
          {showSecondaryTools ? (
            <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showSecondaryTools && (
          <div className="mt-4 space-y-4 border-t border-slate-800/80 pt-4">
            <LiveSportTrackerCard
              dateKey={todayBalance.dateKey}
              weightKg={profile.weightKg}
              bmrKcal={bmrKcal}
              onLogWorkout={onLogWorkout}
            />

            {showAthleticBanner && (
              <div className="vp-card-accent p-4 border-amber-400/35 space-y-3 rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-300" />
                    <h3 className="text-sm font-bold text-white">
                      Repères sportifs &amp; récupération
                    </h3>
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200 font-semibold">
                    Volume 7j : {weeklyWorkoutMinutes} min
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl bg-slate-900/75 border border-slate-700/60 p-3">
                    <p className="text-[11px] text-slate-400">Protéines estimées / repas</p>
                    <p className="font-bold text-emerald-300 mt-0.5 tabular-nums">
                      4 × {anthro.perMealProteinBolusG} g / repas
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/75 border border-slate-700/60 p-3">
                    <p className="text-[11px] text-slate-400">Ravitaillement sport</p>
                    <p className="font-bold text-sky-300 mt-0.5 tabular-nums">
                      {anthro.workoutRefuelEligible
                        ? `+${todayBalance.sportRefuelKcal} kcal recréditées`
                        : `${todayBalance.targetIntakeKcal} kcal cibles`}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/75 border border-slate-700/60 p-3">
                    <p className="text-[11px] text-slate-400">Sports choisis</p>
                    <p className="font-bold text-white mt-0.5 truncate">
                      {favoriteSportIds.length > 0
                        ? favoriteSportIds
                            .slice(0, 3)
                            .map((id) => SPORT_DISCIPLINES_CATALOG.find((x) => x.id === id)?.label ?? id)
                            .join(" · ")
                        : "Tous sports"}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Podomètre & Ajustement pas */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Footprints className="w-4 h-4 text-sky-400" />
                    Podomètre &amp; pas quotidiens
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {caps.isCapacitorNative
                      ? "Synchronisation Santé Connect disponible sur Android."
                      : "Capteur de marche navigateur ou saisie manuelle."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPedometerLive((v) => !v)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    pedometerLive
                      ? "bg-rose-500 text-white"
                      : "bg-sky-500 hover:bg-sky-400 text-slate-950"
                  }`}
                >
                  {pedometerLive ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {pedometerLive ? "Stop capteur" : "Capteur marche"}
                </button>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-xl font-bold text-white tabular-nums">
                  {todayBalance.rawSteps.toLocaleString("fr-FR")}{" "}
                  <span className="text-xs font-normal text-slate-400">
                    / {profile.dailyStepGoal.toLocaleString("fr-FR")} pas ({stepPct}%)
                  </span>
                </span>
                {onUpdateStepGoal && (
                  <button
                    type="button"
                    onClick={() => setShowGoalEditor((v) => !v)}
                    className="rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300"
                  >
                    {showGoalEditor ? "Fermer" : "Modifier l'objectif"}
                  </button>
                )}
              </div>

              {showGoalEditor && onUpdateStepGoal && (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number(stepGoalDraft.replace(/\s+/g, ""));
                    const clamped = Math.max(
                      1500,
                      Math.min(30000, Math.round(Number.isFinite(parsed) && parsed > 0 ? parsed : profile.dailyStepGoal))
                    );
                    onUpdateStepGoal(clamped);
                    setShowGoalEditor(false);
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={stepGoalDraft}
                    onChange={(e) => setStepGoalDraft(e.target.value.replace(/[^\d]/g, ""))}
                    className="w-28 rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs"
                  >
                    Enregistrer
                  </button>
                </form>
              )}

              <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                <div
                  className="vp-gpu-bar h-full w-full bg-gradient-to-r from-sky-400 to-emerald-400"
                  style={{ transform: `scaleX(${Math.max(0.02, stepPct / 100)})` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[500, 1000, 2500].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() =>
                      onUpdateSteps(Math.min(100000, todayBalance.rawSteps + inc), "manual")
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-sky-400 text-xs text-white tabular-nums"
                  >
                    <Plus className="w-3 h-3" /> {inc} pas
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowManualSteps((v) => !v)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-700 text-xs text-slate-300"
                >
                  Saisir un total
                </button>
              </div>

              {showManualSteps && (
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const val = Math.max(0, Math.min(100000, Math.round(Number(manualStepsInput) || 0)));
                    onUpdateSteps(val, "manual");
                    setShowManualSteps(false);
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={manualStepsInput}
                    onChange={(e) => setManualStepsInput(e.target.value.replace(/[^\d]/g, ""))}
                    className="w-28 rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs"
                  >
                    Valider
                  </button>
                </form>
              )}
            </div>

            {/* Journée difficile (2 min sans culpabilité) */}
            <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <HeartHandshake className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">
                    Journée chargée ? Mode doux 2 minutes
                  </p>
                  <p className="text-[11px] text-slate-300">
                    Gardez le rythme sans pression, un mouvement bref suffit.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onActivateDifficultDay(todayBalance.dateKey);
                  openExerciseSheet(EXERCISES_COMPENDIUM[0], "ready");
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                  isDifficultToday
                    ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300"
                    : "bg-violet-500 text-slate-950"
                }`}
              >
                {isDifficultToday ? "Relancer 2 min" : "Ouvrir le mode doux"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lecteur 3D & Séance (états séparés : Aperçu / Prêt / En cours / Pause / Récapitulatif) */}
      <DetailSheet
        open={Boolean(activeExercise) && playerSheetOpen}
        onClose={handleCloseOrCancelSheet}
        title={activeExercise?.title || "Coach d'activité"}
        subtitle={
          sessionMachine.phase === "preview"
            ? "Mode aperçu 3D : observez le geste avant de démarrer (rien n'est enregistré)"
            : sessionMachine.phase === "running"
              ? "Séance en cours — chrono réel actif"
              : sessionMachine.phase === "paused"
                ? "Séance en pause"
                : sessionMachine.phase === "summary"
                  ? "Récapitulatif — vérifiez avant d'enregistrer"
                  : "Prêt à démarrer"
        }
        size="lg"
      >
        {activeExercise && (
          <div className="space-y-4">
            <ExerciseVisualStage
              key={`${activeExercise.id}-${selectedMoveIndex}`}
              exercise={activeExercise}
              initialMoveIndex={selectedMoveIndex}
              profileSex={profile.sex}
            />

            {/* Barre d'état & chrono indépendant du ralenti 3D */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                  {sessionMachine.phase === "preview"
                    ? "Aperçu uniquement"
                    : sessionMachine.phase === "ready"
                      ? "Prêt"
                      : sessionMachine.phase === "running"
                        ? "En cours"
                        : sessionMachine.phase === "paused"
                          ? "En pause"
                          : "Récapitulatif"}
                </span>
                <p className="text-xs text-slate-300 mt-1">
                  {activeExercise.antiDemotivationTip}
                </p>
              </div>

              {(sessionMachine.phase === "running" ||
                sessionMachine.phase === "paused" ||
                sessionMachine.phase === "summary") && (
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    Temps écoulé
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-300 tabular-nums">
                    {formatChronoMmSs(elapsedSeconds)}
                  </p>
                </div>
              )}
            </div>

            {confirmCancelOpen && (
              <div className="rounded-2xl border border-amber-400/45 bg-amber-500/15 p-3.5 text-xs space-y-2">
                <p className="font-bold text-amber-100">
                  Abandonner cette séance sans l&apos;enregistrer ?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancelOpen(false);
                      setSessionMachine(cancelSession());
                      setPlayerSheetOpen(false);
                    }}
                    className="rounded-xl bg-rose-500 px-3 py-1.5 font-bold text-white"
                  >
                    Oui, abandonner (rien enregistrer)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(false)}
                    className="rounded-xl bg-slate-800 px-3 py-1.5 font-semibold text-slate-200"
                  >
                    Continuer la séance
                  </button>
                </div>
              </div>
            )}

            {/* Contrôles selon la phase */}
            {(sessionMachine.phase === "preview" || sessionMachine.phase === "ready") && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 text-xs space-y-2">
                  <strong className="text-white block">Déroulé conseillé :</strong>
                  <ul className="list-disc pl-4 space-y-1 text-slate-300">
                    {activeExercise.instructions.map((ins, idx) => (
                      <li key={idx}>{ins}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-3">
                  <div className="text-xs text-slate-300 space-y-1">
                    <p className="font-bold text-white">Prêt pour la pratique ?</p>
                    <p>
                      Le chrono réel ne démarre qu&apos;au clic sur{" "}
                      <strong>Démarrer la séance</strong>. Fermer cet aperçu n&apos;enregistre rien.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSessionMachine((prev) => startSessionTimer(prev, Date.now()))
                      }
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Démarrer la séance
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCompleteToSummary}
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-400/50"
                      >
                        Saisir une séance passée
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSessionMachine(cancelSession());
                          setPlayerSheetOpen(false);
                        }}
                        className="min-h-[42px] rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                      >
                        Fermer
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {(sessionMachine.phase === "running" || sessionMachine.phase === "paused") && (
              <div className="flex flex-wrap gap-2">
                {sessionMachine.phase === "running" ? (
                  <button
                    type="button"
                    onClick={() =>
                      setSessionMachine((prev) => pauseSessionTimer(prev, Date.now()))
                    }
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-extrabold text-amber-200"
                  >
                    <Pause className="h-4 w-4" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setSessionMachine((prev) => resumeSessionTimer(prev, Date.now()))
                    }
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-sky-500 px-4 py-2.5 text-xs font-extrabold text-slate-950"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reprendre
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCompleteToSummary}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Terminer
                </button>
                <button
                  type="button"
                  onClick={handleCloseOrCancelSheet}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-300"
                >
                  <X className="h-4 w-4" />
                  Abandonner
                </button>
              </div>
            )}

            {sessionMachine.phase === "summary" && (
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 text-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-slate-300">
                    Durée à enregistrer :{" "}
                    <strong className="text-white">{customMinutes} min</strong>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Durée en minutes"
                    value={minutesDraft}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^\d]/g, "");
                      setMinutesDraft(clean);
                      const n = Number(clean);
                      if (Number.isFinite(n) && n >= 1 && n <= 240) {
                        setCustomMinutes(Math.round(n));
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(1, Math.min(240, Math.round(Number(minutesDraft) || customMinutes)));
                      setCustomMinutes(n);
                      setMinutesDraft(String(n));
                    }}
                    className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right text-xs font-bold text-white tabular-nums"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={180}
                  value={Math.min(180, customMinutes)}
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    setCustomMinutes(m);
                    setMinutesDraft(String(m));
                  }}
                  className="w-full accent-emerald-400"
                />

                <div>
                  <span className="text-slate-300 block mb-1.5">Intensité ressentie</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {INTENSITY_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setIntensityLabel(preset.label);
                          setRpe(preset.defaultRpe);
                        }}
                        className={`rounded-xl border px-2 py-1.5 text-[11px] font-bold transition ${
                          intensityLabel === preset.label
                            ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                            : "border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-slate-300 block mb-1">
                    Effort ressenti <InfoTip term="rpe" /> :{" "}
                    <strong className="text-white">{rpe} / 10</strong> ·{" "}
                    <span className="text-emerald-300 tabular-nums">
                      ~+
                      {computeWorkoutNetCalories(
                        profile.weightKg,
                        bmrKcal,
                        +(activeExercise.met * currentIntensityMult).toFixed(2),
                        customMinutes
                      )}{" "}
                      kcal estimées
                    </span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={rpe}
                    onChange={(e) => setRpe(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                {activeExercise.category === "gym_hypertrophy" && (
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-amber-400/25 bg-amber-500/5 p-2.5">
                    <div>
                      <label className="text-[10px] text-slate-400 block">Séries</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={setsDraft}
                        onChange={(e) => setSetsDraft(e.target.value.replace(/[^\d]/g, ""))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block">Reps</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={repsDraft}
                        onChange={(e) => setRepsDraft(e.target.value.replace(/[^\d]/g, ""))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block">Charge (kg)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={loadDraft}
                        onChange={(e) =>
                          setLoadDraft(e.target.value.replace(",", ".").replace(/[^0-9.]/g, ""))
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white tabular-nums"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      persistWorkoutFromMachine(activeExercise, customMinutes, {
                        useIntensity: true,
                        includeTonnage: activeExercise.category === "gym_hypertrophy",
                      })
                    }
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    <Flame className="w-4 h-4" />
                    Enregistrer la séance
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionMachine(cancelSession());
                      setPlayerSheetOpen(false);
                    }}
                    className="min-h-[48px] rounded-2xl bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    Ne pas enregistrer
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </DetailSheet>
    </div>
  );
}
