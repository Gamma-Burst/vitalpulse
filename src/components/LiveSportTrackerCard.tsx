"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  AnimatedNumber,
  CelebrationBurst,
  SPRING_PILL,
  SPRING_SNAPPY,
} from "@/components/ui/MotionPrimitives";
import {
  buildFrenchVoiceAnnouncement,
  buildLiveWorkoutSession,
  computeLiveActivityMetrics,
  formatElapsedHms,
  haversineDistanceKm,
  LIVE_SPORT_PRESETS,
  LiveSportKind,
  playMilestoneBeep,
  shouldAcceptGpsDelta,
  speakFrenchVoiceCoach,
} from "@/lib/live-sport-tracker";
import { triggerLightHaptic } from "@/lib/native-bridge";
import type { WorkoutSession } from "@/types/vitalpulse";

interface LiveSportTrackerCardProps {
  dateKey: string;
  weightKg: number;
  bmrKcal: number;
  onLogWorkout: (session: WorkoutSession) => void;
}

export function LiveSportTrackerCard({
  dateKey,
  weightKg,
  bmrKcal,
  onLogWorkout,
}: LiveSportTrackerCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [sport, setSport] = useState<LiveSportKind>("running");
  const [status, setStatus] = useState<"idle" | "running" | "paused">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [milestoneBanner, setMilestoneBanner] = useState<string | null>(null);
  const [celebrationTick, setCelebrationTick] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const lastCoordRef = useRef<{ lat: number; lon: number; tsMs: number } | null>(null);
  const lastKmSpokenRef = useRef(0);
  const startedAtIsoRef = useRef<string | null>(null);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);

  const metrics = computeLiveActivityMetrics({
    sport,
    elapsedSec,
    distanceKm,
    weightKg,
    bmrKcal,
  });

  const stopGpsAndWakeLock = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (wakeLockRef.current?.release) {
      void wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopGpsAndWakeLock();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopGpsAndWakeLock]);

  useEffect(() => {
    if (status !== "running") return;
    const t = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Annonce vocale & bip automatique à chaque kilomètre franchi
  useEffect(() => {
    if (status === "idle") return;
    const currentKm = Math.floor(distanceKm + 1e-6);
    if (currentKm > lastKmSpokenRef.current && currentKm >= 1) {
      lastKmSpokenRef.current = currentKm;
      const msg = buildFrenchVoiceAnnouncement({
        sport,
        kind: "milestone",
        distanceKm,
        elapsedSec,
        netKcal: metrics.netKcal,
      });
      setMilestoneBanner(`🎯 Kilomètre ${currentKm} franchi · ${metrics.netKcal} kcal`);
      setCelebrationTick((t) => t + 1);
      if (voiceEnabled) {
        playMilestoneBeep();
        speakFrenchVoiceCoach(msg);
      }
    }
  }, [distanceKm, elapsedSec, metrics.netKcal, sport, status, voiceEnabled]);

  function startTrackingGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsNotice("GPS non détecté : utilisez +0,5 km ci-dessous (tapis / vélo d'intérieur).");
      return;
    }
    lastCoordRef.current = null;
    setGpsNotice("GPS actif : distance mesurée en continu.");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const now = pos.timestamp || Date.now();
        const prev = lastCoordRef.current;
        if (!prev) {
          lastCoordRef.current = { lat: latitude, lon: longitude, tsMs: now };
          return;
        }
        const deltaKm = haversineDistanceKm(prev.lat, prev.lon, latitude, longitude);
        const dtSec = Math.max(1, (now - prev.tsMs) / 1000);
        if (shouldAcceptGpsDelta(deltaKm, dtSec, accuracy)) {
          lastCoordRef.current = { lat: latitude, lon: longitude, tsMs: now };
          setDistanceKm((d) => +(d + deltaKm).toFixed(3));
        }
      },
      () => {
        setGpsNotice(
          "Signal GPS indisponible : chronomètre actif · vous pouvez ajouter la distance (+0,5 km)."
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  }

  function handleStartOrResume() {
    triggerLightHaptic();
    if (status === "idle") {
      setElapsedSec(0);
      setDistanceKm(0);
      lastKmSpokenRef.current = 0;
      setMilestoneBanner(null);
      startedAtIsoRef.current = new Date().toISOString();
      if (voiceEnabled) {
        playMilestoneBeep();
        speakFrenchVoiceCoach(
          `Activité ${LIVE_SPORT_PRESETS[sport].labelFr} démarrée. Bon entraînement !`
        );
      }
    }
    setStatus("running");
    startTrackingGps();
    if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
      const wl = (navigator as Navigator & {
        wakeLock?: { request: (type: string) => Promise<{ release?: () => Promise<void> }> };
      }).wakeLock;
      void wl?.request("screen").then((lock) => {
        wakeLockRef.current = lock;
      }).catch(() => undefined);
    }
  }

  function handlePause() {
    triggerLightHaptic();
    stopGpsAndWakeLock();
    setStatus("paused");
  }

  function handleFinishAndSave() {
    triggerLightHaptic();
    stopGpsAndWakeLock();
    const safeElapsed = Math.max(60, elapsedSec);
    const session = buildLiveWorkoutSession({
      sport,
      dateKey,
      elapsedSec: safeElapsed,
      distanceKm,
      weightKg,
      bmrKcal,
      startedAtIso: startedAtIsoRef.current ?? undefined,
    });
    onLogWorkout(session);
    if (voiceEnabled) {
      playMilestoneBeep();
      speakFrenchVoiceCoach(
        buildFrenchVoiceAnnouncement({
          sport,
          kind: "finish",
          distanceKm,
          elapsedSec: elapsedSec,
          netKcal: session.netCaloriesBurned,
        })
      );
    }
    setMilestoneBanner(
      `✓ Séance enregistrée : ${session.title} · +${session.netCaloriesBurned} kcal nets`
    );
    setCelebrationTick((t) => t + 1);
    setStatus("idle");
    setElapsedSec(0);
    setDistanceKm(0);
    lastKmSpokenRef.current = 0;
    startedAtIsoRef.current = null;
  }

  const preset = LIVE_SPORT_PRESETS[sport];

  return (
    <section className="vp-card-accent relative overflow-hidden rounded-3xl p-4 sm:p-5 space-y-4">
      <CelebrationBurst triggerKey={celebrationTick} variant="milestone" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              Tracker Direct GPS &amp; Audio
            </p>
            {status === "running" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                <motion.span
                  className="h-2 w-2 rounded-full bg-emerald-400"
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { scale: [1, 1.45, 1], opacity: [1, 0.4, 1] }
                  }
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
                EN DIRECT
              </span>
            )}
          </div>
          <h2 className="font-display text-lg font-extrabold text-white">
            Lancer une activité extérieure ou tapis
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            const next = !voiceEnabled;
            setVoiceEnabled(next);
            if (next) {
              playMilestoneBeep();
              speakFrenchVoiceCoach("Bip et coach vocal activés à chaque kilomètre.");
            }
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
            voiceEnabled
              ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
              : "border-slate-500/30 bg-slate-500/10 text-slate-300"
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          {voiceEnabled ? "Bip + Voix chaque km" : "Audio coupé"}
        </button>
      </div>

      {/* Sélecteur rapide Course / Vélo / Marche */}
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(LIVE_SPORT_PRESETS) as LiveSportKind[]).map((kind) => {
          const item = LIVE_SPORT_PRESETS[kind];
          const active = sport === kind;
          return (
            <button
              key={kind}
              type="button"
              disabled={status !== "idle"}
              onClick={() => {
                triggerLightHaptic();
                setSport(kind);
              }}
              className={`relative overflow-hidden rounded-2xl border px-3 py-2.5 text-center text-xs font-extrabold transition ${
                active
                  ? item.accentClasses
                  : "border-slate-500/25 bg-slate-500/10 text-slate-200 hover:border-emerald-400/45"
              } ${status !== "idle" && !active ? "opacity-50" : ""}`}
            >
              {active && (
                <motion.span
                  layoutId="live-sport-pill"
                  transition={SPRING_PILL}
                  className="pointer-events-none absolute inset-0 rounded-2xl border border-emerald-400/50 bg-emerald-500/10"
                />
              )}
              <span className="relative z-10 inline-flex items-center justify-center">
                <span className="text-base mr-1">{item.emoji}</span>
                <span className="hidden sm:inline">{item.labelFr}</span>
                <span className="sm:hidden">{item.shortLabelFr}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Compteurs live */}
      <div className="grid grid-cols-4 gap-2 rounded-2xl border border-slate-600/30 bg-slate-950/60 p-3 text-center">
        <div>
          <p className="text-[10px] text-slate-400">Durée</p>
          <p className="font-display text-base sm:text-xl font-extrabold text-white tabular-nums">
            {formatElapsedHms(elapsedSec)}
          </p>
        </div>
        <div>
          <p className="text-[10px] text-slate-400">Distance</p>
          <p className="font-display text-base sm:text-xl font-extrabold text-emerald-300 tabular-nums">
            {distanceKm.toFixed(2).replace(".", ",")} <span className="text-[11px]">km</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] text-slate-400">Brûlé net</p>
          <p className="font-display text-base sm:text-xl font-extrabold text-amber-300 tabular-nums">
            <AnimatedNumber value={metrics.netKcal} /> <span className="text-[11px]">kcal</span>
          </p>
        </div>
        <div>
          <p className="text-[10px] text-slate-400">
            {sport === "cycling" ? "Vitesse" : "Allure"}
          </p>
          <p className="font-display text-base sm:text-xl font-extrabold text-cyan-300 tabular-nums">
            {sport === "cycling" ? `${metrics.speedKmh} km/h` : metrics.paceMinPerKmLabel}
          </p>
        </div>
      </div>

      <AnimatePresence>
        {milestoneBanner && (
          <motion.div
            key={milestoneBanner}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={SPRING_SNAPPY}
            className="flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>{milestoneBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {gpsNotice && (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-300">
          <MapPin className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
          <span>{gpsNotice}</span>
        </p>
      )}

      {/* Contrôles */}
      <div className="flex flex-wrap items-center gap-2">
        {status !== "running" ? (
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={handleStartOrResume}
            className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 transition"
          >
            <Play className="h-4 w-4 fill-current" />
            {status === "paused"
              ? "Reprendre la séance"
              : `Démarrer (${preset.shortLabelFr})`}
          </motion.button>
        ) : (
          <motion.button
            type="button"
            whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
            transition={SPRING_SNAPPY}
            onClick={handlePause}
            className="flex-1 min-w-[150px] inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-4 py-3 text-sm font-extrabold text-amber-200 hover:bg-amber-500/25"
          >
            <Pause className="h-4 w-4" />
            Pause
          </motion.button>
        )}

        {status !== "idle" && (
          <>
            <motion.button
              type="button"
              whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                triggerLightHaptic();
                setDistanceKm((d) => +(d + 0.5).toFixed(2));
              }}
              title="Ajouter 0,5 km (pratique sur tapis ou vélo d'intérieur)"
              className="inline-flex items-center gap-1 rounded-2xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              0,5 km
            </motion.button>
            <motion.button
              type="button"
              whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
              transition={SPRING_SNAPPY}
              onClick={handleFinishAndSave}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-500 px-4 py-3 text-sm font-extrabold text-white hover:bg-rose-400"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Terminer &amp; Enregistrer
            </motion.button>
          </>
        )}
      </div>
    </section>
  );
}
