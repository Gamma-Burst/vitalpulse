"use client";

import React, { useState } from "react";
import {
  Bell,
  BellOff,
  CalendarPlus,
  CheckCircle2,
  Lock,
  PauseCircle,
  Pill,
  PlayCircle,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  MedicationCategory,
  MedicationFrequency,
  MedicationReminder,
  MedicationSlot,
} from "@/types/vitalpulse";
import {
  buildMedicationGoogleCalendarUrl,
  computeDailyMedicationSummary,
  isMedicationDueOnDate,
  isMedicationTakenOnDate,
  MEDICATION_QUICK_PRESETS,
  MEDICATION_SLOT_META,
  WEEKDAY_LABELS_FR,
} from "@/lib/medication-reminders-engine";
import { ImeSafeTextInput } from "@/components/ui/ImeSafeInput";

interface MedicationRemindersCardProps {
  medications: MedicationReminder[];
  todayDateKey: string;
  onSaveMedication: (med: MedicationReminder) => void;
  onToggleMedicationToday: (medId: string) => void;
  onToggleMedicationActive: (medId: string) => void;
  onDeleteMedication: (medId: string) => void;
  onEnablePush?: () => void;
}

const SLOT_ORDER: MedicationSlot[] = [
  "fasting",
  "morning",
  "noon",
  "evening",
  "bedtime",
];

export function MedicationRemindersCard({
  medications,
  todayDateKey,
  onSaveMedication,
  onToggleMedicationToday,
  onToggleMedicationActive,
  onDeleteMedication,
  onEnablePush,
}: MedicationRemindersCardProps) {
  const [formOpen, setFormOpen] = useState(medications.length === 0);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<MedicationCategory>("medication");
  const [dosageNote, setDosageNote] = useState("");
  const [frequency, setFrequency] = useState<MedicationFrequency>("daily");
  const [weeklyDayOfWeek, setWeeklyDayOfWeek] = useState<number>(0);
  const [slot, setSlot] = useState<MedicationSlot>("morning");
  const [reminderTime, setReminderTime] = useState<string>(
    MEDICATION_SLOT_META.morning.defaultTime
  );
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [feedbackFr, setFeedbackFr] = useState<string | null>(null);

  const summary = computeDailyMedicationSummary(medications, todayDateKey);

  function showSavedFeedback(msg: string) {
    setFeedbackFr(msg);
    window.setTimeout(() => {
      setFeedbackFr((cur) => (cur === msg ? null : cur));
    }, 3000);
  }

  function handleSelectSlot(nextSlot: MedicationSlot) {
    setSlot(nextSlot);
    setReminderTime(MEDICATION_SLOT_META[nextSlot].defaultTime);
  }

  function handleQuickPreset(presetId: string) {
    const preset = MEDICATION_QUICK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const med: MedicationReminder = {
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: preset.name,
      category: preset.category,
      dosageNote: preset.dosageNote,
      frequency: preset.frequency,
      weeklyDayOfWeek: preset.weeklyDayOfWeek,
      slot: preset.slot,
      reminderTime: preset.reminderTime,
      reminderEnabled: true,
      active: true,
      takenDates: [],
      createdAt: new Date().toISOString(),
    };
    onSaveMedication(med);
    showSavedFeedback(`« ${preset.name} » ajouté au pilulier local.`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const newMed: MedicationReminder = {
      id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 80),
      category,
      dosageNote: dosageNote.trim().slice(0, 100) || undefined,
      frequency,
      weeklyDayOfWeek: frequency === "weekly" ? weeklyDayOfWeek : undefined,
      slot,
      reminderTime: reminderTime || MEDICATION_SLOT_META[slot].defaultTime,
      reminderEnabled,
      active: true,
      takenDates: [],
      createdAt: new Date().toISOString(),
    };
    onSaveMedication(newMed);
    setName("");
    setDosageNote("");
    setFormOpen(false);
    showSavedFeedback(`« ${newMed.name} » enregistré 100 % en local.`);
  }

  const orderedMeds = [...medications].sort((a, b) => {
    const aDue = isMedicationDueOnDate(a, todayDateKey) ? 0 : 1;
    const bDue = isMedicationDueOnDate(b, todayDateKey) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    if (a.active !== b.active) return a.active ? -1 : 1;
    return a.reminderTime.localeCompare(b.reminderTime);
  });

  return (
    <section
      id="pilulier-rappels"
      className="vp-card p-4 sm:p-6 space-y-4 border-cyan-500/25"
    >
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Pill className="w-5 h-5 text-cyan-300 shrink-0" />
              <span>Pilulier &amp; Rappels (Traitements &amp; Compléments)</span>
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
              <Lock className="w-3 h-3" />
              100 % local sur cet appareil
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Organisez vos médicaments ou compléments avec rappels Push discrets et ajout Google Agenda en 1 clic.
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          {summary.dueTodayCount > 0 && (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-extrabold tabular-nums ${
                summary.allDoneToday
                  ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200"
                  : "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
              }`}
            >
              {summary.takenTodayCount}/{summary.dueTodayCount} prises validées aujourd&apos;hui
            </span>
          )}
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 transition"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            {formOpen ? "Fermer" : "Ajouter un rappel"}
          </button>
        </div>
      </div>

      {/* Bandeau confidentialité & garde-fou clinique */}
      <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Aide-mémoire personnel local :</strong> vos noms de traitements restent uniquement dans votre navigateur (jamais envoyés sur un cloud médical ni dans le texte des notifications serveur). Ne modifiez ni n&apos;interrompez jamais un traitement prescrit sans l&apos;avis de votre médecin ou pharmacien.
        </p>
      </div>

      {feedbackFr && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200">
          {feedbackFr}
        </div>
      )}

      {/* Modèles rapides 1 clic */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Ajout rapide en 1 clic
        </p>
        <div className="flex flex-wrap gap-1.5">
          {MEDICATION_QUICK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleQuickPreset(preset.id)}
              className="rounded-full border border-slate-700 bg-slate-900/80 hover:border-cyan-400/50 hover:bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition"
            >
              + {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Formulaire d'ajout personnalisé */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-700/80 bg-slate-950/60 p-3.5 sm:p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-slate-300 font-semibold block">
                Nom du médicament ou complément *
              </span>
              <ImeSafeTextInput
                value={name}
                onValueChange={setName}
                maxLength={80}
                required
                placeholder="Ex : Lévothyrox, Magnésium, Vitamine D3..."
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white placeholder:text-slate-500"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-slate-300 font-semibold block">
                Repère libre / dosage (optionnel)
              </span>
              <ImeSafeTextInput
                value={dosageNote}
                onValueChange={setDosageNote}
                maxLength={100}
                placeholder="Ex : 50 µg · à jeun, 1 gélule, stylo hebdo..."
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white placeholder:text-slate-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Catégorie */}
            <div className="space-y-1">
              <span className="text-slate-300 font-semibold block">Catégorie</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory("medication")}
                  className={`rounded-xl border px-2.5 py-2 font-bold transition ${
                    category === "medication"
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  Médicament
                </button>
                <button
                  type="button"
                  onClick={() => setCategory("supplement")}
                  className={`rounded-xl border px-2.5 py-2 font-bold transition ${
                    category === "supplement"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  Complément
                </button>
              </div>
            </div>

            {/* Fréquence */}
            <div className="space-y-1">
              <span className="text-slate-300 font-semibold block">Fréquence</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFrequency("daily")}
                  className={`rounded-xl border px-2.5 py-2 font-bold transition ${
                    frequency === "daily"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  Quotidien
                </button>
                <button
                  type="button"
                  onClick={() => setFrequency("weekly")}
                  className={`rounded-xl border px-2.5 py-2 font-bold transition ${
                    frequency === "weekly"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  1× / semaine
                </button>
              </div>
            </div>

            {/* Heure */}
            <label className="space-y-1 block">
              <span className="text-slate-300 font-semibold block">Heure du rappel</span>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white tabular-nums"
              />
            </label>
          </div>

          {/* Sélecteur de jour si hebdomadaire */}
          {frequency === "weekly" && (
            <div className="space-y-1">
              <span className="text-slate-300 font-semibold block">
                Jour hebdomadaire prévu
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS_FR.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setWeeklyDayOfWeek(idx)}
                    className={`rounded-lg border px-2.5 py-1.5 font-bold transition ${
                      weeklyDayOfWeek === idx
                        ? "border-cyan-400 bg-cyan-500/25 text-cyan-200"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Créneau de prise */}
          <div className="space-y-1">
            <span className="text-slate-300 font-semibold block">Moment de la journée</span>
            <div className="flex flex-wrap gap-1.5">
              {SLOT_ORDER.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSelectSlot(s)}
                  className={`rounded-full border px-3 py-1 font-semibold transition ${
                    slot === s
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  {MEDICATION_SLOT_META[s].labelFr} ({MEDICATION_SLOT_META[s].defaultTime})
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 accent-cyan-400"
              />
              <span>Rappel Push discret (sans nom de médicament envoyé au serveur)</span>
            </label>

            <button
              type="submit"
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 font-bold text-slate-950 transition"
            >
              + Enregistrer dans mon pilulier
            </button>
          </div>
        </form>
      )}

      {/* Liste des traitements et compléments enregistrés */}
      {orderedMeds.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-4 text-xs text-slate-400">
          Aucun traitement ni complément enregistré pour l&apos;instant. Utilisez un modèle rapide ci-dessus ou ajoutez votre premier rappel personnalisé.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {orderedMeds.map((med) => {
            const dueToday = isMedicationDueOnDate(med, todayDateKey);
            const takenToday = isMedicationTakenOnDate(med, todayDateKey);
            const slotMeta = MEDICATION_SLOT_META[med.slot];
            const frequencyText =
              med.frequency === "weekly"
                ? `Chaque ${WEEKDAY_LABELS_FR[med.weeklyDayOfWeek ?? 0]}`
                : "Quotidien";
            const calendarUrl = buildMedicationGoogleCalendarUrl(med);

            return (
              <div
                key={med.id}
                className={`rounded-xl border p-3.5 text-xs space-y-2.5 transition ${
                  !med.active
                    ? "border-slate-800 bg-slate-950/40 opacity-70"
                    : takenToday
                      ? "border-emerald-400/40 bg-emerald-500/10"
                      : "border-slate-700/80 bg-slate-900/75"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          med.category === "supplement"
                            ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                            : "bg-cyan-500/20 text-cyan-200 border border-cyan-400/30"
                        }`}
                      >
                        {med.category === "supplement" ? "Complément" : "Médicament"}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {frequencyText} · {slotMeta.shortFr} {med.reminderTime}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[10px] text-slate-400"
                        title={
                          med.reminderEnabled
                            ? "Rappel Push discret activé"
                            : "Rappel Push désactivé"
                        }
                      >
                        {med.reminderEnabled ? (
                          <Bell className="w-3 h-3 text-cyan-300" />
                        ) : (
                          <BellOff className="w-3 h-3 text-slate-500" />
                        )}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-white truncate">
                      {med.name}
                    </h4>
                    {med.dosageNote && (
                      <p className="text-[11px] text-slate-300">{med.dosageNote}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleMedicationActive(med.id)}
                      aria-label={
                        med.active
                          ? `Mettre en pause ${med.name}`
                          : `Réactiver ${med.name}`
                      }
                      title={med.active ? "Mettre en pause" : "Réactiver"}
                      className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
                    >
                      {med.active ? (
                        <PauseCircle className="w-3.5 h-3.5" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-300" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMedication(med.id)}
                      aria-label={`Supprimer ${med.name}`}
                      title="Supprimer"
                      className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <a
                    href={calendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950/70 hover:border-cyan-400/50 px-2.5 py-1.5 font-semibold text-slate-200 transition"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-cyan-300" />
                    Agenda
                  </a>

                  {dueToday ? (
                    <button
                      type="button"
                      onClick={() => onToggleMedicationToday(med.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold transition ${
                        takenToday
                          ? "bg-emerald-500 text-slate-950"
                          : "bg-slate-800 text-slate-100 hover:bg-slate-700"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {takenToday ? "Pris ✓" : "Marquer pris"}
                    </button>
                  ) : (
                    <span className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      {med.active
                        ? `Prévu ${WEEKDAY_LABELS_FR[med.weeklyDayOfWeek ?? 0]}`
                        : "En pause"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {onEnablePush && medications.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/45 px-3 py-2 text-[11px] text-slate-300">
          <span>
            Astuce : activez les notifications Push sur cet appareil pour recevoir vos rappels horaires automatiquement.
          </span>
          <button
            type="button"
            onClick={onEnablePush}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 font-bold text-sky-200 hover:bg-sky-500/25"
          >
            <Bell className="w-3 h-3" />
            Activer Push
          </button>
        </div>
      )}
    </section>
  );
}
