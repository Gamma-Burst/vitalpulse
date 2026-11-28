"use client";

import React from "react";
import { Check, Moon, Palette, RotateCcw, Sun } from "lucide-react";
import { DetailSheet } from "@/components/ui/DetailSheet";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  computeAccentTokens,
  normalizeHexColor,
} from "@/lib/theme-accent";
import { triggerLightHaptic } from "@/lib/native-bridge";

export interface ThemeColorSheetProps {
  open: boolean;
  onClose: () => void;
  theme: "dark" | "light";
  onChangeTheme: (theme: "dark" | "light") => void;
  accentColor: string;
  onChangeAccentColor: (hex: string) => void;
}

export function ThemeColorSheet({
  open,
  onClose,
  theme,
  onChangeTheme,
  accentColor,
  onChangeAccentColor,
}: ThemeColorSheetProps) {
  const normalized = normalizeHexColor(accentColor);
  const preview = computeAccentTokens(normalized, theme);

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Apparence & Couleur du thème"
      subtitle="Choisissez votre mode d'affichage et la couleur principale de l'application"
      icon={<Palette className="h-5 w-5 text-emerald-400" />}
      size="md"
    >
      <div className="space-y-5">
        {/* Mode Sombre / Clair */}
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Ambiance d&apos;affichage
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                onChangeTheme("dark");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                theme === "dark"
                  ? "border-emerald-400 bg-emerald-500/20 text-white"
                  : "border-slate-500/25 bg-slate-500/10 text-slate-300 hover:border-slate-400/50"
              }`}
            >
              <Moon className="h-4 w-4" />
              Sombre
            </button>
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                onChangeTheme("light");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                theme === "light"
                  ? "border-emerald-400 bg-emerald-500/20 text-white"
                  : "border-slate-500/25 bg-slate-500/10 text-slate-300 hover:border-slate-400/50"
              }`}
            >
              <Sun className="h-4 w-4" />
              Clair
            </button>
          </div>
        </div>

        {/* Couleurs prédéfinies */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Couleur principale
            </p>
            {normalized !== DEFAULT_ACCENT_HEX && (
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onChangeAccentColor(DEFAULT_ACCENT_HEX);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-500/30 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Émeraude par défaut
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {ACCENT_PRESETS.map((preset) => {
              const selected = normalized === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    onChangeAccentColor(preset.hex);
                  }}
                  className={`flex min-h-[48px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-xs font-bold transition ${
                    selected
                      ? "border-emerald-400 bg-emerald-500/15 text-white"
                      : "border-slate-500/25 bg-slate-500/10 text-slate-300 hover:border-slate-400/50"
                  }`}
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/25 shadow-sm"
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                  </span>
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sélecteur libre */}
        <div className="rounded-2xl border border-slate-500/25 bg-slate-500/10 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-white">Couleur libre personnalisée</p>
              <p className="text-[11px] text-slate-400">
                Choisissez exactement la teinte qui vous plaît, le contraste s&apos;ajuste automatiquement.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-500/35 bg-slate-950/60 px-3 py-2 text-xs font-bold text-white">
              <input
                type="color"
                aria-label="Choisir une couleur de thème personnalisée"
                value={normalized}
                onChange={(e) => onChangeAccentColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="font-mono text-[11px] uppercase">{normalized}</span>
            </label>
          </div>

          {/* Aperçu direct */}
          <div
            className="rounded-2xl p-3 border flex items-center justify-between gap-3"
            style={{
              backgroundColor: preview.softBg,
              borderColor: preview.borderStrong,
            }}
          >
            <div>
              <p className="text-[11px] font-bold" style={{ color: preview.textHex }}>
                Aperçu du contraste
              </p>
              <p className="text-xs text-slate-300">
                Boutons, onglets actifs et indicateurs
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm"
              style={{
                backgroundColor: preview.solidHex,
                color: preview.contrastText,
              }}
            >
              Valider
            </button>
          </div>
        </div>
      </div>
    </DetailSheet>
  );
}
