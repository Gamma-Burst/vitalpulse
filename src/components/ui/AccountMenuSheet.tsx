"use client";

import React from "react";
import {
  ChevronRight,
  Crown,
  HelpCircle,
  Moon,
  Palette,
  Sun,
  Trophy,
  UserCheck,
  Watch,
} from "lucide-react";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { triggerLightHaptic } from "@/lib/native-bridge";

export interface AccountMenuSheetProps {
  open: boolean;
  onClose: () => void;
  profileName: string;
  theme: "dark" | "light";
  fwPlusActive: boolean;
  onOpenProfile: () => void;
  onOpenWearables: () => void;
  onOpenGoals: () => void;
  onOpenGlossary: () => void;
  onOpenThemeColor: () => void;
  onToggleTheme: () => void;
  onOpenSubscription: () => void;
}

export function AccountMenuSheet({
  open,
  onClose,
  profileName,
  theme,
  fwPlusActive,
  onOpenProfile,
  onOpenWearables,
  onOpenGoals,
  onOpenGlossary,
  onOpenThemeColor,
  onToggleTheme,
  onOpenSubscription,
}: AccountMenuSheetProps) {
  const rows: Array<{
    id: string;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
    iconCls: string;
    closeFirst: boolean;
    run: () => void;
  }> = [
    {
      id: "profile",
      label: "Profil & réglages",
      hint: "Objectifs, pilulier, notifications",
      icon: UserCheck,
      iconCls: "text-emerald-300 bg-emerald-500/15",
      closeFirst: true,
      run: onOpenProfile,
    },
    {
      id: "goals",
      label: "Mes objectifs",
      hint: "Caps quotidiens et défis",
      icon: Trophy,
      iconCls: "text-amber-300 bg-amber-500/15",
      closeFirst: true,
      run: onOpenGoals,
    },
    {
      id: "wearables",
      label: "Montre & capteurs",
      hint: "Santé Connect, Apple, Garmin…",
      icon: Watch,
      iconCls: "text-cyan-300 bg-cyan-500/15",
      closeFirst: true,
      run: onOpenWearables,
    },
    {
      id: "glossary",
      label: "Lexique santé",
      hint: "Tous les termes expliqués simplement",
      icon: HelpCircle,
      iconCls: "text-cyan-200 bg-cyan-500/15",
      closeFirst: true,
      run: onOpenGlossary,
    },
    {
      id: "theme-color",
      label: "Couleur du thème",
      hint: "Personnaliser l'accent de l'app",
      icon: Palette,
      iconCls: "text-emerald-300 bg-emerald-500/15",
      closeFirst: true,
      run: onOpenThemeColor,
    },
    {
      id: "theme-mode",
      label: theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre",
      hint: "Apparence de l'application",
      icon: theme === "dark" ? Sun : Moon,
      iconCls: "text-amber-300 bg-amber-500/15",
      closeFirst: false,
      run: onToggleTheme,
    },
    {
      id: "fw-plus",
      label: fwPlusActive ? "FolloWeight Plus actif" : "Découvrir FolloWeight Plus",
      hint: "Scans illimités, vocal IA, coach avancé",
      icon: Crown,
      iconCls: "text-amber-300 bg-amber-500/15",
      closeFirst: true,
      run: onOpenSubscription,
    },
  ];

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Mon espace"
      subtitle={profileName}
      size="md"
    >
      <ul className="space-y-1.5" data-testid="account-menu-list">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  if (row.closeFirst) onClose();
                  row.run();
                }}
                className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-slate-500/20 bg-slate-500/10 px-3.5 py-2.5 text-left transition hover:border-emerald-400/40"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${row.iconCls}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-white">{row.label}</span>
                  <span className="block truncate text-xs text-slate-400">{row.hint}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              </button>
            </li>
          );
        })}
      </ul>
    </DetailSheet>
  );
}
