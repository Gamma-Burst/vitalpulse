import { computeWorkoutNetCalories } from "@/lib/metabolic-engine";
import type { ExerciseCategory, WorkoutSession } from "@/types/vitalpulse";

export type LiveSportKind = "running" | "cycling" | "walking";

export interface LiveSportPreset {
  id: LiveSportKind;
  labelFr: string;
  shortLabelFr: string;
  emoji: string;
  met: number;
  category: ExerciseCategory;
  exerciseId: string;
  stepsPerKm: number;
  accentClasses: string;
}

export const LIVE_SPORT_PRESETS: Record<LiveSportKind, LiveSportPreset> = {
  running: {
    id: "running",
    labelFr: "Course à pied",
    shortLabelFr: "Course",
    emoji: "🏃",
    met: 9.8,
    category: "endurance_cardio",
    exerciseId: "live-gps-running",
    stepsPerKm: 1250,
    accentClasses: "border-emerald-400/45 bg-emerald-500/15 text-emerald-200",
  },
  cycling: {
    id: "cycling",
    labelFr: "Vélo / Cyclisme",
    shortLabelFr: "Vélo",
    emoji: "🚴",
    met: 7.5,
    category: "endurance_cardio",
    exerciseId: "live-gps-cycling",
    stepsPerKm: 0,
    accentClasses: "border-cyan-400/45 bg-cyan-500/15 text-cyan-200",
  },
  walking: {
    id: "walking",
    labelFr: "Marche active",
    shortLabelFr: "Marche",
    emoji: "🚶",
    met: 4.3,
    category: "digestive_walk",
    exerciseId: "live-gps-walking",
    stepsPerKm: 1350,
    accentClasses: "border-amber-400/45 bg-amber-500/15 text-amber-200",
  },
};

const EARTH_RADIUS_KM = 6371;

/**
 * Calcule la distance orthodromique en kilomètres entre deux coordonnées GPS (Haversine).
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.max(0, EARTH_RADIUS_KM * c);
}

/**
 * Filtre les dérives et sauts aberrants du GPS mobile avant d'additionner la distance.
 */
export function shouldAcceptGpsDelta(
  deltaKm: number,
  elapsedSec: number,
  accuracyMeters?: number | null
): boolean {
  if (!Number.isFinite(deltaKm) || deltaKm < 0.004) return false;
  if (
    typeof accuracyMeters === "number" &&
    Number.isFinite(accuracyMeters) &&
    accuracyMeters > 50
  ) {
    return false;
  }
  const dtHours = Math.max(1 / 3600, elapsedSec / 3600);
  const impliedSpeedKmh = deltaKm / dtHours;
  // Rejette les téléportations GPS (> 75 km/h pour sport d'endurance)
  if (impliedSpeedKmh > 75) return false;
  return true;
}

export function formatElapsedHms(elapsedSec: number): string {
  const s = Math.max(0, Math.floor(elapsedSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface LiveActivityMetrics {
  netKcal: number;
  paceMinPerKmLabel: string;
  speedKmh: number;
  completedKm: number;
  estimatedStepsOverlap: number;
}

export function computeLiveActivityMetrics(params: {
  sport: LiveSportKind;
  elapsedSec: number;
  distanceKm: number;
  weightKg: number;
  bmrKcal: number;
}): LiveActivityMetrics {
  const preset = LIVE_SPORT_PRESETS[params.sport];
  const safeSec = Math.max(0, params.elapsedSec);
  const safeDist = Math.max(0, Number.isFinite(params.distanceKm) ? params.distanceKm : 0);
  const elapsedMin = safeSec / 60;

  const netKcal =
    safeSec >= 5
      ? computeWorkoutNetCalories(params.weightKg, params.bmrKcal, preset.met, Math.max(0.1, elapsedMin))
      : 0;

  const speedKmh =
    safeSec >= 5 && safeDist > 0.01 ? +((safeDist / safeSec) * 3600).toFixed(1) : 0;

  let paceMinPerKmLabel = "--'--\"";
  if (safeDist >= 0.05 && safeSec >= 5) {
    const secPerKm = Math.round(safeSec / safeDist);
    const pMin = Math.floor(secPerKm / 60);
    const pSec = secPerKm % 60;
    if (pMin <= 59) {
      paceMinPerKmLabel = `${pMin}'${String(pSec).padStart(2, "0")}"`;
    }
  }

  return {
    netKcal,
    paceMinPerKmLabel,
    speedKmh,
    completedKm: Math.floor(safeDist + 1e-6),
    estimatedStepsOverlap: Math.round(safeDist * preset.stepsPerKm),
  };
}

export function buildFrenchVoiceAnnouncement(params: {
  sport: LiveSportKind;
  kind: "milestone" | "finish";
  distanceKm: number;
  elapsedSec: number;
  netKcal: number;
}): string {
  const preset = LIVE_SPORT_PRESETS[params.sport];
  const safeSec = Math.max(0, Math.round(params.elapsedSec));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  const durationFr =
    mins > 0
      ? secs > 0
        ? `${mins} minute${mins > 1 ? "s" : ""} et ${secs} secondes`
        : `${mins} minute${mins > 1 ? "s" : ""}`
      : `${secs} secondes`;
  const kcal = Math.max(0, Math.round(params.netKcal));

  if (params.kind === "milestone") {
    const km = Math.max(1, Math.floor(params.distanceKm + 1e-6));
    return `${preset.labelFr} : kilomètre ${km} terminé en ${durationFr}. Vous avez déjà brûlé ${kcal} kilocalories.`;
  }

  const distLabel = params.distanceKm.toFixed(2).replace(".", ",");
  return `${preset.labelFr} terminée : ${distLabel} kilomètres en ${durationFr}, pour ${kcal} kilocalories brûlées. Bravo !`;
}

export function buildLiveWorkoutSession(params: {
  sport: LiveSportKind;
  dateKey: string;
  elapsedSec: number;
  distanceKm: number;
  weightKg: number;
  bmrKcal: number;
  startedAtIso?: string;
}): WorkoutSession {
  const preset = LIVE_SPORT_PRESETS[params.sport];
  const metrics = computeLiveActivityMetrics(params);
  const durationMinutes = Math.max(1, Math.round(params.elapsedSec / 60));
  const netCaloriesBurned = Math.max(
    1,
    computeWorkoutNetCalories(params.weightKg, params.bmrKcal, preset.met, durationMinutes)
  );
  const distStr = params.distanceKm >= 0.05 ? ` · ${params.distanceKm.toFixed(2).replace(".", ",")} km` : "";
  return {
    id: `wo-live-${Date.now()}`,
    dateKey: params.dateKey,
    exerciseId: preset.exerciseId,
    title: `${preset.labelFr} (Live${distStr})`,
    category: preset.category,
    durationMinutes,
    met: preset.met,
    netCaloriesBurned,
    estimatedStepsOverlap: metrics.estimatedStepsOverlap,
    rpe: params.sport === "running" ? 7 : params.sport === "cycling" ? 6 : 5,
    startedAt: params.startedAtIso || new Date().toISOString(),
    intensityLabel: "Soutenue",
  };
}

/**
 * Émet un double bip clair Web Audio API à chaque kilomètre ou démarrage (sans fichier externe).
 */
export function playMilestoneBeep(): void {
  if (typeof window === "undefined") return;
  try {
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext || win.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;

    const tones = [
      { start: 0, dur: 0.11, freq: 880 },
      { start: 0.14, dur: 0.16, freq: 1318.5 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(0.22, now + t.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Noop si audio bloqué par le navigateur
  }
}

/**
 * Annonce vocale française via SpeechSynthesis (utilisée à chaque kilomètre et à l'arrivée).
 */
export function speakFrenchVoiceCoach(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "fr-FR";
    utter.rate = 1.0;
    utter.pitch = 1.0;
    const voices = synth.getVoices?.() || [];
    const frVoice = voices.find((v) =>
      String(v.lang || "").toLowerCase().startsWith("fr")
    );
    if (frVoice) utter.voice = frVoice;
    synth.speak(utter);
  } catch {
    // Noop si synthèse vocale indisponible
  }
}
