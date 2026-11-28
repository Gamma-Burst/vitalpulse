"use client";

import React, { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Flame,
  Footprints,
  HelpCircle,
  Mic,
  Palette,
  Refrigerator,
  Scale,
  ScanBarcode,
  Sparkles,
  Trophy,
  Utensils,
  Watch,
} from "lucide-react";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { triggerLightHaptic } from "@/lib/native-bridge";

export interface QuickActionSheetProps {
  open: boolean;
  onClose: () => void;
  onLogWeight?: () => void;
  onScanMeal: () => void;
  onWriteMeal?: () => void;
  onScanBarcode: () => void;
  onOpenFridge: () => void;
  onOpenFasting: () => void;
  onAddWater250: () => void;
  onOpenWearables: () => void;
  onOpenGoals?: () => void;
  onOpenFwAi?: () => void;
  onOpenActivity?: () => void;
  onOpenMedical?: () => void;
  onOpenGlossary?: () => void;
  onOpenTheme?: () => void;
  onOpenVoiceAutofill?: () => void;
  onOpenStreak?: () => void;
  streakDays?: number;
  waterTodayMl: number;
}

export function QuickActionSheet({
  open,
  onClose,
  onLogWeight,
  onScanMeal,
  onWriteMeal,
  onScanBarcode,
  onOpenFridge,
  onOpenFasting,
  onAddWater250,
  onOpenWearables,
  onOpenGoals,
  onOpenFwAi,
  onOpenActivity,
  onOpenMedical,
  onOpenGlossary,
  onOpenTheme,
  onOpenVoiceAutofill,
  onOpenStreak,
  streakDays,
  waterTodayMl,
}: QuickActionSheetProps) {
  const [showMoreTools, setShowMoreTools] = useState(false);

  const primaryActions = [
    ...(onLogWeight
      ? [
          {
            id: "weight",
            title: "Poids",
            subtitle: "Saisie directe en 5 s",
            icon: Scale,
            color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
            run: () => {
              onClose();
              onLogWeight();
            },
          },
        ]
      : []),
    {
      id: "meal",
      title: "Repas",
      subtitle: "Photo, écrit ou code-barres",
      icon: Utensils,
      color: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
      run: () => {
        onClose();
        if (onWriteMeal) onWriteMeal();
        else onScanMeal();
      },
    },
    {
      id: "water",
      title: "Eau (+250 mL)",
      subtitle: `Aujourd'hui : ${waterTodayMl} mL`,
      icon: Droplets,
      color: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      run: () => {
        onAddWater250();
        onClose();
      },
    },
    {
      id: "activity",
      title: "Activité",
      subtitle: "Séances & coach 3D",
      icon: Footprints,
      color: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      run: () => {
        onClose();
        onOpenActivity?.();
      },
    },
  ];

  const secondaryTools = [
    {
      id: "photo_meal",
      title: "Photo du plat",
      icon: Utensils,
      run: () => {
        onClose();
        onScanMeal();
      },
    },
    {
      id: "barcode",
      title: "Code-barres",
      icon: ScanBarcode,
      run: () => {
        onClose();
        onScanBarcode();
      },
    },
    {
      id: "fridge",
      title: "Recettes frigo",
      icon: Refrigerator,
      run: () => {
        onClose();
        onOpenFridge();
      },
    },
    {
      id: "fasting",
      title: "Jeûne (optionnel)",
      icon: Clock,
      run: () => {
        onClose();
        onOpenFasting();
      },
    },
    {
      id: "watch",
      title: "Montre & capteurs",
      icon: Watch,
      run: () => {
        onClose();
        onOpenWearables();
      },
    },
    ...(onOpenGoals
      ? [
          {
            id: "goals",
            title: "Objectifs",
            icon: Trophy,
            run: () => {
              onClose();
              onOpenGoals();
            },
          },
        ]
      : []),
    ...(onOpenTheme
      ? [
          {
            id: "theme",
            title: "Couleur & thème",
            icon: Palette,
            run: () => {
              onClose();
              onOpenTheme();
            },
          },
        ]
      : []),
    ...(onOpenFwAi
      ? [
          {
            id: "fw_ai",
            title: "Coach IA",
            icon: Sparkles,
            run: () => {
              onClose();
              onOpenFwAi();
            },
          },
        ]
      : []),
    ...(onOpenVoiceAutofill
      ? [
          {
            id: "voice_autofill",
            title: "Vocal IA (FW+)",
            icon: Mic,
            run: () => {
              onClose();
              onOpenVoiceAutofill();
            },
          },
        ]
      : []),
    ...(onOpenStreak
      ? [
          {
            id: "streak",
            title:
              typeof streakDays === "number" && streakDays > 0
                ? `Série (${streakDays} j 🔥)`
                : "Série & Partage",
            icon: Flame,
            run: () => {
              onClose();
              onOpenStreak();
            },
          },
        ]
      : []),
    ...(onOpenMedical
      ? [
          {
            id: "medical",
            title: "Repères santé",
            icon: BookOpen,
            run: () => {
              onClose();
              onOpenMedical();
            },
          },
        ]
      : []),
    ...(onOpenGlossary
      ? [
          {
            id: "glossary",
            title: "Lexique clair",
            icon: HelpCircle,
            run: () => {
              onClose();
              onOpenGlossary();
            },
          },
        ]
      : []),
  ];

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Ajouter"
      subtitle="Les 4 actions essentielles du quotidien"
      size="md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {primaryActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  item.run();
                }}
                className="flex min-h-[92px] flex-col items-start justify-between gap-2 rounded-2xl border border-slate-500/25 bg-slate-500/10 p-4 text-left transition hover:border-emerald-400/45 hover:bg-emerald-500/10 active:scale-[0.98]"
              >
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border ${item.color}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-white">{item.title}</p>
                  <p className="text-[11px] text-slate-400">{item.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-slate-500/20 pt-3">
          <button
            type="button"
            onClick={() => setShowMoreTools((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-500/20 bg-slate-500/5 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:border-slate-400/40 hover:text-white"
          >
            <span>Plus d&apos;outils (frigo, code-barres, montre, couleur…)</span>
            {showMoreTools ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
          </button>

          {showMoreTools && (
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {secondaryTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      tool.run();
                    }}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-500/20 bg-slate-500/10 px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:border-emerald-400/40"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-emerald-300" />
                    <span className="truncate">{tool.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DetailSheet>
  );
}
