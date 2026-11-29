"use client";

import React, { useEffect, useRef, useState } from "react";
import { CelebrationBurst } from "@/components/ui/MotionPrimitives";
import { triggerLightHaptic } from "@/lib/native-bridge";

interface TileProgressRingProps {
  /** 0..1, ou null pour ne pas afficher d'anneau */
  ratio: number | null;
  color: string;
  size?: number;
  reducedMotion?: boolean;
  label?: string;
  children: React.ReactNode;
}

/**
 * Anneau de progression autour de l'icône 3D d'une tuile + petite célébration
 * quand l'objectif est atteint pendant la session (passage sous 100 % → 100 %).
 */
export function TileProgressRing({
  ratio,
  color,
  size = 64,
  reducedMotion = false,
  label,
  children,
}: TileProgressRingProps) {
  const prevRef = useRef<number | null>(ratio);
  const [burstTick, setBurstTick] = useState(0);

  useEffect(() => {
    if (ratio === null) {
      prevRef.current = null;
      return;
    }
    const prev = prevRef.current;
    if (prev !== null && prev < 1 && ratio >= 1) {
      setBurstTick((t) => t + 1);
      triggerLightHaptic();
    }
    prevRef.current = ratio;
  }, [ratio]);

  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeRatio = ratio === null ? 0 : Math.max(0, Math.min(1, ratio));
  const visibleRatio = ratio === null ? 0 : Math.max(0.03, safeRatio);
  const pct = Math.round(safeRatio * 100);

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role={ratio === null ? undefined : "img"}
      aria-label={ratio === null ? undefined : `${label ?? "Progression"} : ${pct} %`}
    >
      {ratio !== null && (
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="absolute inset-0 -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - visibleRatio)}
            style={{
              transition: reducedMotion ? "none" : "stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)",
              filter: safeRatio >= 1 ? `drop-shadow(0 0 4px ${color})` : undefined,
            }}
          />
        </svg>
      )}
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      <div className="pointer-events-none absolute -inset-6" aria-hidden="true">
        <CelebrationBurst triggerKey={burstTick} variant="goal" />
      </div>
    </div>
  );
}
