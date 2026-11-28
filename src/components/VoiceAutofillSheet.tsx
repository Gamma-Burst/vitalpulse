"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Crown,
  Droplets,
  Dumbbell,
  Footprints,
  Lock,
  Mic,
  MicOff,
  Pill,
  Scale,
  Sparkles,
  Utensils,
} from "lucide-react";
import type {
  MedicationReminder,
  SubscriptionState,
  UserProfile,
} from "@/types/vitalpulse";
import {
  canUseVoiceAutofill,
  FREE_DISCOVERY_VOICE_AUTOFILLS,
} from "@/lib/billing-bridge";
import {
  matchMedicationActionsLocally,
  type VoiceAutofillAction,
  type VoiceAutofillResult,
} from "@/lib/voice-autofill-engine";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { formatDecimalFr } from "@/lib/decimal-utils";

interface VoiceAutofillSheetProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  isMinor: boolean;
  medications: MedicationReminder[];
  subscription: SubscriptionState;
  todayKey: string;
  onApplyActions: (actions: VoiceAutofillAction[], transcript: string) => void;
  onRecordVoiceUsage: () => void;
  onOpenSubscriptionModal: (reason?: string) => void;
}

const EXAMPLE_PROMPTS = [
  "Ce matin j'ai mangé 2 œufs et une tartine, bu 500 ml d'eau et je pèse 81,8 kg",
  "J'ai fait 45 minutes de boxe thaï, 6500 pas et bu 750 ml d'eau",
  "Déjeuner : poulet grillé 150 g, riz basmati et brocoli, plus mon magnésium",
] as const;

const MEAL_TYPE_FR: Record<string, string> = {
  breakfast: "Petit-déj",
  lunch: "Déjeuner",
  snack: "Collation",
  dinner: "Dîner",
};

interface BrowserSpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognitionLike;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function VoiceAutofillSheet({
  open,
  onClose,
  profile,
  isMinor,
  medications,
  subscription,
  todayKey,
  onApplyActions,
  onRecordVoiceUsage,
  onOpenSubscriptionModal,
}: VoiceAutofillSheetProps) {
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorFr, setErrorFr] = useState<string | null>(null);
  const [result, setResult] = useState<VoiceAutofillResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const recognitionRef = useRef<BrowserSpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const voiceQuota = useMemo(
    () => canUseVoiceAutofill(subscription, todayKey),
    [subscription, todayKey]
  );

  const hasSpeechApi = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const hasMediaRecorder = useMemo(
    () =>
      typeof window !== "undefined" &&
      typeof MediaRecorder !== "undefined" &&
      Boolean(navigator?.mediaDevices?.getUserMedia),
    []
  );

  useEffect(() => {
    if (!open) {
      stopAllCapture();
      setErrorFr(null);
      setResult(null);
      setSelectedIds({});
    }
  }, [open]);

  function stopAllCapture() {
    try {
      recognitionRef.current?.stop();
    } catch {
      // noop
    }
    recognitionRef.current = null;
    setListening(false);

    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // noop
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setRecordingAudio(false);
  }

  async function analyzePayload(payload: { transcript?: string; audioDataUrl?: string }) {
    if (!voiceQuota.allowed) {
      onOpenSubscriptionModal(
        `Vos ${FREE_DISCOVERY_VOICE_AUTOFILLS} essais gratuits du Journal Vocal IA sont utilisés. Passez à FolloWeight Plus (FW+) pour dicter sans limite !`
      );
      return;
    }

    setErrorFr(null);
    setAnalyzing(true);
    try {
      const res = await fetch("/api/voice-autofill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: payload.transcript,
          audioDataUrl: payload.audioDataUrl,
          weightKg: profile.weightKg,
          isMinor,
          isPregnant: Boolean(profile.pregnant),
        }),
      });
      const json = (await res.json()) as VoiceAutofillResult & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Erreur lors de l'analyse vocale.");
      }

      const matchedActions = matchMedicationActionsLocally(
        json.actions ?? [],
        medications
      );
      const nextResult: VoiceAutofillResult = {
        ...json,
        actions: matchedActions,
      };
      if (json.transcript && !transcript.trim()) {
        setTranscript(json.transcript);
      }
      setResult(nextResult);
      const nextSel: Record<string, boolean> = {};
      for (const act of matchedActions) {
        nextSel[act.id] = true;
      }
      setSelectedIds(nextSel);
    } catch (err) {
      setErrorFr(
        err instanceof Error ? err.message : "Impossible d'analyser votre dictée."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function startAudioFallbackRecording() {
    if (!hasMediaRecorder) {
      setErrorFr(
        "Micro indisponible dans ce navigateur : écrivez votre phrase ci-dessous ou utilisez un exemple rapide."
      );
      return;
    }
    setErrorFr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setRecordingAudio(false);
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, {
          type: recorder.mimeType || "audio/webm",
        });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : "";
          if (dataUrl) {
            void analyzePayload({ audioDataUrl: dataUrl });
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
      audioTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current?.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, 28000);
    } catch {
      setErrorFr("Accès au microphone refusé ou bloqué par votre navigateur.");
    }
  }

  function handleMicToggle() {
    if (!voiceQuota.allowed) {
      onOpenSubscriptionModal(
        `Vos ${FREE_DISCOVERY_VOICE_AUTOFILLS} essais gratuits du Journal Vocal IA sont utilisés. Passez à FolloWeight Plus (FW+) !`
      );
      return;
    }

    if (listening || recordingAudio) {
      stopAllCapture();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startAudioFallbackRecording();
      return;
    }

    setErrorFr(null);
    const recognition = new Ctor();
    recognition.lang = "fr-FR";
    recognition.interimResults = true;
    recognition.continuous = true;
    const basePrefix = transcript.trim();

    recognition.onresult = (ev) => {
      let spoken = "";
      for (let i = 0; i < ev.results.length; i += 1) {
        const piece = ev.results[i]?.[0]?.transcript ?? "";
        spoken += (spoken ? " " : "") + piece.trim();
      }
      const joined = basePrefix ? `${basePrefix} ${spoken.trim()}` : spoken.trim();
      setTranscript(joined);
    };
    recognition.onerror = () => {
      setListening(false);
      recognitionRef.current = null;
      if (hasMediaRecorder) {
        void startAudioFallbackRecording();
      } else {
        setErrorFr(
          "La dictée navigateur n'a pas pu capter le micro. Vous pouvez taper votre phrase ci-dessous."
        );
      }
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      void startAudioFallbackRecording();
    }
  }

  const chosenActions = useMemo(() => {
    if (!result) return [];
    return result.actions.filter((a) => selectedIds[a.id]);
  }, [result, selectedIds]);

  function handleConfirmAll() {
    if (!result || chosenActions.length === 0) return;
    onApplyActions(chosenActions, result.transcript || transcript);
    onRecordVoiceUsage();
    onClose();
  }

  function renderActionBadge(action: VoiceAutofillAction) {
    if (action.kind === "meal") {
      return {
        icon: Utensils,
        color: "text-emerald-300 bg-emerald-500/15 border-emerald-400/30",
        label: `Repas · ${MEAL_TYPE_FR[action.mealType] ?? "Repas"}`,
        detail: `${action.dishTitle} · ~${action.estimatedKcal} kcal (${Math.round(action.proteinG)}g P / ${Math.round(action.carbsG)}g G / ${Math.round(action.fatG)}g L)`,
      };
    }
    if (action.kind === "water") {
      return {
        icon: Droplets,
        color: "text-sky-300 bg-sky-500/15 border-sky-400/30",
        label: "Hydratation",
        detail:
          action.mode === "set"
            ? `Définir l'eau du jour à ${action.milliliters} mL`
            : `+${action.milliliters} mL ajoutés aujourd'hui`,
      };
    }
    if (action.kind === "weight") {
      return {
        icon: Scale,
        color: "text-emerald-300 bg-emerald-500/15 border-emerald-400/30",
        label: "Poids & mensuration",
        detail: `${formatDecimalFr(action.weightKg)} kg${
          action.waistCm !== undefined
            ? ` · Tour de taille ${formatDecimalFr(action.waistCm)} cm`
            : ""
        }`,
      };
    }
    if (action.kind === "steps") {
      return {
        icon: Footprints,
        color: "text-cyan-300 bg-cyan-500/15 border-cyan-400/30",
        label: "Pas du jour",
        detail:
          action.mode === "add"
            ? `+${action.steps.toLocaleString("fr-FR")} pas ajoutés`
            : `Mettre à jour à ${action.steps.toLocaleString("fr-FR")} pas`,
      };
    }
    if (action.kind === "workout") {
      return {
        icon: Dumbbell,
        color: "text-amber-300 bg-amber-500/15 border-amber-400/30",
        label: "Séance de sport",
        detail: `${action.title} · ${action.durationMinutes} min (~${action.estimatedKcal} kcal)`,
      };
    }
    if (action.kind === "medication_toggle") {
      return {
        icon: Pill,
        color: "text-cyan-300 bg-cyan-500/15 border-cyan-400/30",
        label: "Pilulier local (sur cet appareil)",
        detail: action.matchedMedicationName
          ? `Valider la prise du jour : ${action.matchedMedicationName}`
          : `Ajouter au pilulier local & marquer pris : ${action.nameHint}`,
      };
    }
    return {
      icon: Clock,
      color: "text-amber-300 bg-amber-500/15 border-amber-400/30",
      label: "Jeûne intermittent",
      detail:
        action.action === "start_fast"
          ? "Démarrer le minuteur de jeûne maintenant"
          : action.action === "end_fast"
            ? "Terminer le jeûne et ouvrir la fenêtre repas"
            : "Activer la Journée Off (pause aujourd'hui)",
    };
  }

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Journal Vocal IA (FW+)"
      subtitle="Parlez naturellement : l'IA détecte et pré-remplit repas, eau, poids, sport, pas & pilulier en 1 clic"
      size="lg"
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {/* Bandeau statut abonnement & essais découverte */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 ${
            voiceQuota.isPlus
              ? "border-emerald-400/35 bg-emerald-500/10"
              : voiceQuota.remaining > 0
                ? "border-cyan-400/35 bg-cyan-500/10"
                : "border-amber-400/45 bg-amber-500/15"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {voiceQuota.isPlus ? (
              <Crown className="h-4 w-4 shrink-0 text-amber-300" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0 text-cyan-300" />
            )}
            <span className="font-bold text-white">
              {voiceQuota.isPlus
                ? `FolloWeight Plus (FW+) · Remplissage Vocal IA actif (${voiceQuota.remaining}/80 restants aujourd'hui)`
                : voiceQuota.remaining > 0
                  ? `Pack découverte : ${voiceQuota.remaining} / ${FREE_DISCOVERY_VOICE_AUTOFILLS} essais vocaux gratuits restants`
                  : `Les ${FREE_DISCOVERY_VOICE_AUTOFILLS} essais découverte vocaux sont utilisés`}
            </span>
          </div>
          {!voiceQuota.isPlus && (
            <button
              type="button"
              onClick={() =>
                onOpenSubscriptionModal(
                  "Débloquez le Journal Vocal Auto-Rempli IA illimité (inclus dans les 80 actions IA/j) avec FolloWeight Plus (FW+)."
                )
              }
              className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition"
            >
              <Crown className="h-3.5 w-3.5" />
              Passer à FW+
            </button>
          )}
        </div>

        {!voiceQuota.allowed ? (
          <div className="rounded-2xl border border-amber-400/35 bg-slate-950/70 p-4 space-y-3 text-xs">
            <p className="text-slate-200 leading-relaxed">
              Vous avez utilisé vos <strong>{FREE_DISCOVERY_VOICE_AUTOFILLS} essais gratuits</strong> du Journal Vocal Auto-Rempli IA. Passez à <strong>FolloWeight Plus (FW+)</strong> (essai gratuit 7 jours sans engagement) pour continuer à dicter vos repas, pesées, séances, litres d&apos;eau et prises de pilulier en 5 secondes.
            </p>
            <button
              type="button"
              onClick={() =>
                onOpenSubscriptionModal(
                  "Essai gratuit 7 jours : débloquez le Journal Vocal IA + scans photo illimités (80/j) avec FolloWeight Plus."
                )
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 font-extrabold text-slate-950"
            >
              <Crown className="h-4 w-4" />
              Débloquer avec FolloWeight Plus (FW+)
            </button>
          </div>
        ) : !result ? (
          <>
            {/* Étape 1 : Micro & dictée */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={analyzing}
                className={`inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-3 text-xs sm:text-sm font-extrabold transition ${
                  listening || recordingAudio
                    ? "border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse"
                    : "border-emerald-400 bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                }`}
              >
                {listening || recordingAudio ? (
                  <>
                    <MicOff className="h-4 w-4" />
                    {recordingAudio ? "Arrêter l'enregistrement audio" : "Arrêter la dictée"}
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    Parler maintenant
                  </>
                )}
              </button>

              {hasSpeechApi && hasMediaRecorder && !listening && (
                <button
                  type="button"
                  onClick={() => {
                    if (recordingAudio) stopAllCapture();
                    else void startAudioFallbackRecording();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    recordingAudio
                      ? "border-rose-400 bg-rose-500/20 text-rose-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400"
                  }`}
                >
                  <Mic className="h-3.5 w-3.5 text-cyan-300" />
                  Audio direct (Safari / mobile)
                </button>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-300 block">
                Ce que vous dites (modifiable avant analyse)
              </span>
              <textarea
                rows={3}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Ex : Ce matin j'ai mangé 2 œufs et une tartine, bu 500 ml d'eau, je pèse 81,8 kg et j'ai fait 45 min de boxe thaï..."
                className="w-full rounded-2xl border border-slate-700 bg-slate-950 p-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </label>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Exemples rapides en 1 clic
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setTranscript(sample)}
                    className="rounded-xl border border-slate-700/80 bg-slate-900/80 hover:border-emerald-400/50 px-2.5 py-1.5 text-left text-[11px] text-slate-200 transition"
                  >
                    « {sample} »
                  </button>
                ))}
              </div>
            </div>

            {errorFr && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-100 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorFr}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Lock className="h-3.5 w-3.5 text-emerald-300" />
                Aucun audio conservé · Périmètre FolloWeight strict
              </span>
              <button
                type="button"
                disabled={analyzing || !transcript.trim()}
                onClick={() => void analyzePayload({ transcript: transcript.trim() })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4" />
                {analyzing ? "Analyse IA en cours…" : "Analyser & Pré-remplir"}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Étape 2 : Carte récapitulative à valider en 1 clic */}
            <div className="rounded-2xl border border-emerald-400/30 bg-slate-950/75 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300">
                  {result.summaryFr}
                </span>
                <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                  {result.provider === "gemini-voice-autofill"
                    ? "Gemini 2.5 Flash"
                    : "Analyse locale rapide"}
                </span>
              </div>
              {result.transcript && (
                <p className="text-xs italic text-slate-400">
                  « {result.transcript} »
                </p>
              )}
            </div>

            {result.warningsFr && result.warningsFr.length > 0 && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-100 space-y-1">
                {result.warningsFr.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            {result.actions.length === 0 ? (
              <div className="rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-xs text-slate-300">
                Aucune action détectée. Revenez modifier votre phrase pour préciser un aliment, une quantité d&apos;eau, un poids, une séance ou un complément.
              </div>
            ) : (
              <div className="space-y-2">
                {result.actions.map((action) => {
                  const badge = renderActionBadge(action);
                  const Icon = badge.icon;
                  const checked = Boolean(selectedIds[action.id]);
                  return (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() =>
                        setSelectedIds((prev) => ({
                          ...prev,
                          [action.id]: !prev[action.id],
                        }))
                      }
                      className={`w-full flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                        checked
                          ? "border-emerald-400/50 bg-emerald-500/10"
                          : "border-slate-800 bg-slate-950/50 opacity-60"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${badge.color}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-extrabold text-white">
                            {badge.label}
                          </div>
                          <p className="text-xs text-slate-300 leading-snug">
                            {badge.detail}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                          checked
                            ? "border-emerald-400 bg-emerald-500 text-slate-950"
                            : "border-slate-700 bg-slate-900 text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setSelectedIds({});
                }}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:border-slate-500"
              >
                ← Modifier la phrase
              </button>

              {result.actions.length > 0 && (
                <button
                  type="button"
                  disabled={chosenActions.length === 0}
                  onClick={handleConfirmAll}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 disabled:opacity-45"
                >
                  <Check className="h-4 w-4" />
                  Tout enregistrer ({chosenActions.length})
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </DetailSheet>
  );
}
