"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Minus, Plus, Ruler, Scale } from "lucide-react";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { triggerLightHaptic } from "@/lib/native-bridge";
import { parseDecimalInput } from "@/lib/decimal-utils";

export interface QuickWeightSheetProps {
  open: boolean;
  onClose: () => void;
  previousWeightKg?: number;
  previousDateLabel?: string;
  previousWaistCm?: number;
  todayDateKey: string;
  onSaveWeight: (payload: {
    weightKg: number;
    dateKey: string;
    timeHm: string;
    waistCm?: number;
  }) => void;
  onOpenTrends?: () => void;
}

function currentHm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function QuickWeightSheet({
  open,
  onClose,
  previousWeightKg,
  previousDateLabel,
  previousWaistCm,
  todayDateKey,
  onSaveWeight,
  onOpenTrends,
}: QuickWeightSheetProps) {
  // Champ volontairement vide par défaut : on ne re-sauvegarde jamais l'ancien poids par erreur
  const [weightDraft, setWeightDraft] = useState("");
  const [dateKey, setDateKey] = useState(todayDateKey);
  const [timeHm, setTimeHm] = useState(currentHm);
  const [showWaist, setShowWaist] = useState(false);
  const [waistDraft, setWaistDraft] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setWeightDraft("");
      setDateKey(todayDateKey);
      setTimeHm(currentHm());
      setShowWaist(false);
      setWaistDraft("");
      setErrorMsg(null);
    }
  }, [open, todayDateKey]);

  const parsedWeight = parseDecimalInput(weightDraft);
  const validWeight =
    parsedWeight !== undefined && parsedWeight >= 25 && parsedWeight <= 300
      ? Math.round(parsedWeight * 100) / 100
      : null;

  function stepWeight(delta: number) {
    const base = validWeight ?? previousWeightKg ?? 70;
    const next = Math.max(25, Math.min(300, +(base + delta).toFixed(1)));
    setWeightDraft(next.toFixed(1).replace(".", ","));
    setErrorMsg(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (validWeight === null) {
      setErrorMsg("Indiquez un poids valide entre 25 et 300 kg.");
      return;
    }
    let parsedWaist: number | undefined;
    if (showWaist && waistDraft.trim().length > 0) {
      const w = parseDecimalInput(waistDraft, 1);
      if (w === undefined || w < 40 || w > 220) {
        setErrorMsg("Tour de taille invalide (40 à 220 cm).");
        return;
      }
      parsedWaist = Math.round(w * 10) / 10;
    }

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    triggerLightHaptic();
    onSaveWeight({
      weightKg: validWeight,
      dateKey: dateKey || todayDateKey,
      timeHm: timeHm || currentHm(),
      waistCm: parsedWaist,
    });
    onClose();
  }

  const prevLabel =
    typeof previousWeightKg === "number" && Number.isFinite(previousWeightKg)
      ? `${previousWeightKg.toFixed(1).replace(".", ",")} kg`
      : null;

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Ajouter mon poids"
      subtitle="Saisie directe sans étape superflue"
      icon={<Scale className="h-5 w-5 text-emerald-400" />}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {prevLabel && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-500/20 bg-slate-500/10 px-3.5 py-2.5 text-xs">
            <span className="text-slate-300">
              Dernière mesure : <strong className="text-white tabular-nums">{prevLabel}</strong>
              {previousDateLabel ? ` · ${previousDateLabel}` : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                setWeightDraft(previousWeightKg!.toFixed(1).replace(".", ","));
                setErrorMsg(null);
              }}
              className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
            >
              Reprendre {prevLabel}
            </button>
          </div>
        )}

        <div>
          <label
            htmlFor="quick-weight-input"
            className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5"
          >
            Poids mesuré (kg)
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepWeight(-0.1)}
              aria-label="Retirer 0,1 kg"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-500/30 bg-slate-500/10 text-slate-200 hover:border-emerald-400/50"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              id="quick-weight-input"
              type="text"
              inputMode="decimal"
              autoFocus
              value={weightDraft}
              onChange={(e) => {
                setWeightDraft(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={prevLabel ? `Ex. ${prevLabel.replace(" kg", "")}` : "Ex. 74,2"}
              className="min-h-[48px] w-full rounded-2xl border border-slate-500/35 bg-slate-950/80 px-4 py-2.5 text-center text-xl font-extrabold text-white tabular-nums placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => stepWeight(0.1)}
              aria-label="Ajouter 0,1 kg"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-500/30 bg-slate-500/10 text-slate-200 hover:border-emerald-400/50"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="quick-weight-date" className="block text-[11px] font-semibold text-slate-400 mb-1">
              Date
            </label>
            <input
              id="quick-weight-date"
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-500/30 bg-slate-950/75 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label htmlFor="quick-weight-time" className="block text-[11px] font-semibold text-slate-400 mb-1">
              Heure
            </label>
            <input
              id="quick-weight-time"
              type="time"
              value={timeHm}
              onChange={(e) => setTimeHm(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-500/30 bg-slate-950/75 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowWaist((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-emerald-300"
          >
            <Ruler className="h-3.5 w-3.5" />
            {showWaist ? "Masquer le tour de taille" : "+ Ajouter le tour de taille (facultatif)"}
          </button>
          {showWaist && (
            <div className="mt-2">
              <input
                type="text"
                inputMode="decimal"
                value={waistDraft}
                onChange={(e) => setWaistDraft(e.target.value)}
                placeholder={
                  typeof previousWaistCm === "number"
                    ? `Tour de taille en cm (dernier : ${previousWaistCm} cm)`
                    : "Tour de taille en cm (ex. 84,5)"
                }
                aria-label="Tour de taille en centimètres"
                className="min-h-[44px] w-full rounded-xl border border-slate-500/30 bg-slate-950/75 px-3 py-2 text-xs text-white tabular-nums placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
          )}
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </p>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-emerald-400 active:scale-[0.99]"
          >
            <CheckCircle2 className="h-4 w-4" />
            Enregistrer mon poids
          </button>
          {onOpenTrends && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrends();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-500/25 bg-slate-500/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:border-emerald-400/40 hover:text-white"
            >
              Voir mes tendances et courbes
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </form>
    </DetailSheet>
  );
}
