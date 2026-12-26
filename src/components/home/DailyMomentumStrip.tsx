"use client";

import React from "react";
import { motion } from "framer-motion";
import { Activity, Droplets, Flame, Footprints, Utensils } from "lucide-react";
import { AnimatedNumber, SPRING_SNAPPY } from "@/components/ui/MotionPrimitives";
import type { DailyMomentumSummary, MomentumPillarId } from "@/lib/home-momentum";
import { triggerLightHaptic } from "@/lib/native-bridge";

interface DailyMomentumStripProps {
  summary: DailyMomentumSummary;
  reducedMotion?: boolean;
  onSelectPillar: (id: MomentumPillarId) => void;
}

const PILLAR_ICONS: Record<MomentumPillarId, React.ReactNode> = {
  hydration: <Droplets className="h-3.5 w-3.5 text-sky-400 shrink-0" />,
  steps: <Footprints className="h-3.5 w-3.5 text-emerald-400 shrink-0" />,
  meals: <Utensils className="h-3.5 w-3.5 text-amber-400 shrink-0" />,
  fasting: <Flame className="h-3.5 w-3.5 text-cyan-400 shrink-0" />,
};

export function DailyMomentumStrip({
  summary,
  reducedMotion = false,
  onSelectPillar,
}: DailyMomentumStripProps) {
  return (
    <section
      data-testid="daily-momentum-strip"
      aria-label="Rythme du jour"
      className="vp-card rounded-3xl p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30">
            <Activity className="h-4 w-4 text-emerald-300" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white leading-tight">
              Rythme du jour
            </p>
            <p className="text-[11px] text-slate-400 leading-tight truncate">
              4 piliers quotidiens · sans culpabilité
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${summary.toneClass}`}
          >
            {summary.labelFr}
          </span>
          <span className="font-display text-lg font-extrabold text-white tabular-nums">
            <AnimatedNumber value={summary.scorePct} suffix=" %" />
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {summary.pillars.map((pillar) => {
          const visibleRatio = Math.max(0.04, Math.min(1, pillar.ratio));
          return (
            <motion.button
              key={pillar.id}
              type="button"
              whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                triggerLightHaptic();
                onSelectPillar(pillar.id);
              }}
              className="rounded-2xl border border-slate-500/20 bg-slate-500/5 px-3 py-2 text-left transition hover:border-emerald-400/40 hover:bg-slate-500/10"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-200 min-w-0">
                  {PILLAR_ICONS[pillar.id]}
                  <span className="truncate">{pillar.labelFr}</span>
                </span>
                <span className="text-[11px] font-extrabold text-white tabular-nums shrink-0">
                  {pillar.valueLabelFr}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                <div
                  className={`vp-gpu-bar h-full w-full rounded-full ${pillar.colorClass}`}
                  style={{ transform: `scaleX(${visibleRatio})` }}
                />
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
