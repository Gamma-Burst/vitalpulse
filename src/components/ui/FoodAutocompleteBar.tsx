"use client";

import React, { useMemo } from "react";
import { Plus, Search } from "lucide-react";
import {
  applyFoodSuggestionToDraft,
  getQuickMealStarters,
  searchCiqualSuggestions,
  type CiqualFoodSuggestion,
} from "@/data/ciqual-reference";
import { triggerLightHaptic } from "@/lib/native-bridge";
import type { MealType } from "@/types/vitalpulse";

export interface FoodAutocompleteBarProps {
  draft: string;
  mealType: MealType;
  onPickText: (nextDraft: string) => void;
}

export function FoodAutocompleteBar({
  draft,
  mealType,
  onPickText,
}: FoodAutocompleteBarProps) {
  const matches = useMemo(() => searchCiqualSuggestions(draft, 5), [draft]);
  const starters = useMemo(() => getQuickMealStarters(mealType), [mealType]);

  function handleSelectMatch(suggestion: CiqualFoodSuggestion) {
    triggerLightHaptic();
    onPickText(applyFoodSuggestionToDraft(draft, suggestion));
  }

  function handleSelectStarter(suggestion: CiqualFoodSuggestion) {
    triggerLightHaptic();
    const trimmed = draft.trimEnd();
    if (!trimmed) {
      onPickText(`${suggestion.insertText}, `);
      return;
    }
    const separator = /[,;+\n]$/.test(trimmed) ? " " : ", ";
    onPickText(`${trimmed}${separator}${suggestion.insertText}, `);
  }

  if (matches.length > 0) {
    return (
      <div className="rounded-2xl border border-emerald-400/35 bg-slate-950/80 p-2.5 space-y-1.5">
        <div className="flex items-center gap-1.5 px-1 text-xs font-bold text-emerald-300">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span>Suggestions trouvées — touchez pour ajouter</span>
        </div>
        <div className="space-y-1.5">
          {matches.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelectMatch(s)}
              className="min-h-[44px] w-full flex items-center justify-between gap-2 rounded-xl border border-slate-500/20 bg-slate-500/10 px-3 py-2 text-left transition hover:border-emerald-400/60"
            >
              <span className="truncate text-sm font-bold text-white">
                {s.shortLabel}
              </span>
              <span className="shrink-0 inline-flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                  {s.defaultServingG} g · ~{s.servingKcal} kcal
                </span>
                <Plus className="h-4 w-4 text-emerald-300 shrink-0" />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-slate-400">Ajouts rapides</p>
      <div className="flex flex-wrap gap-1.5">
        {starters.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => handleSelectStarter(s)}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-slate-500/25 bg-slate-500/10 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-emerald-400/50"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
            <span>{s.shortLabel}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
