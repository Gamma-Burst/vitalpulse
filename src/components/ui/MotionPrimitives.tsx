"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";

export const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.75,
};

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 360,
  damping: 28,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: "spring" as const,
  stiffness: 220,
  damping: 26,
  mass: 0.9,
};

export const SPRING_COUNTER = {
  stiffness: 120,
  damping: 22,
  mass: 0.8,
};

export interface FormatAnimatedNumberOptions {
  decimals?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
}

export function formatAnimatedNumber(
  value: number,
  opts?: FormatAnimatedNumberOptions
): string {
  const decimals =
    typeof opts?.decimals === "number" && Number.isFinite(opts.decimals) && opts.decimals >= 0
      ? Math.min(4, Math.floor(opts.decimals))
      : 0;
  const locale = opts?.locale ?? "fr-FR";
  const prefix = opts?.prefix ?? "";
  const suffix = opts?.suffix ?? "";

  if (!Number.isFinite(value)) {
    return `${prefix}0${suffix}`;
  }

  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;

  const formatted = normalized.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return `${prefix}${formatted}${suffix}`;
}

export interface BurstParticle {
  id: number;
  dx: number;
  dy: number;
  delay: number;
  size: number;
}

export function computeBurstParticles(
  count: number,
  radiusPx: number
): BurstParticle[] {
  const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
  if (safeCount <= 0) return [];
  const safeRadius = Number.isFinite(radiusPx) && radiusPx > 0 ? radiusPx : 28;

  const particles: BurstParticle[] = [];
  for (let i = 0; i < safeCount; i++) {
    const angle = (i * 2 * Math.PI) / safeCount;
    const radiusScale = i % 2 === 0 ? 1 : 0.78;
    const r = safeRadius * radiusScale;
    const dx = Math.round(Math.cos(angle) * r * 100) / 100;
    const dy = Math.round(Math.sin(angle) * r * 100) / 100;
    const delay = i % 2 === 0 ? 0 : 0.04;
    const size = i % 2 === 0 ? 6 : 4;
    particles.push({ id: i, dx, dy, delay, size });
  }
  return particles;
}

export interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  locale = "fr-FR",
  prefix = "",
  suffix = "",
  className = "",
}: AnimatedNumberProps) {
  const shouldReduceMotion = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const mv = useMotionValue(safeValue);
  const spring = useSpring(mv, SPRING_COUNTER);
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (shouldReduceMotion) {
      mv.jump(safeValue);
      if (spanRef.current) {
        spanRef.current.textContent = formatAnimatedNumber(safeValue, {
          decimals,
          locale,
          prefix,
          suffix,
        });
      }
      return;
    }
    mv.set(safeValue);
  }, [safeValue, shouldReduceMotion, mv, decimals, locale, prefix, suffix]);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const unsubscribe = spring.on("change", (latest) => {
      if (spanRef.current) {
        spanRef.current.textContent = formatAnimatedNumber(latest, {
          decimals,
          locale,
          prefix,
          suffix,
        });
      }
    });
    return () => unsubscribe();
  }, [spring, shouldReduceMotion, decimals, locale, prefix, suffix]);

  const initialText = formatAnimatedNumber(safeValue, {
    decimals,
    locale,
    prefix,
    suffix,
  });

  if (shouldReduceMotion) {
    return <span className={`tabular-nums ${className}`}>{initialText}</span>;
  }

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`}>
      {initialText}
    </span>
  );
}

export type CelebrationBurstVariant = "water" | "milestone" | "goal";

export interface CelebrationBurstProps {
  triggerKey: number;
  variant?: CelebrationBurstVariant;
  className?: string;
}

const VARIANT_COLORS: Record<
  CelebrationBurstVariant,
  { ring: string; dots: string[] }
> = {
  water: {
    ring: "border-sky-400/70",
    dots: ["bg-sky-400", "bg-cyan-300", "bg-white"],
  },
  milestone: {
    ring: "border-emerald-400/75",
    dots: ["bg-emerald-400", "bg-amber-300", "bg-cyan-300"],
  },
  goal: {
    ring: "border-amber-400/75",
    dots: ["bg-amber-400", "bg-emerald-400", "bg-yellow-300"],
  },
};

export function CelebrationBurst({
  triggerKey,
  variant = "milestone",
  className = "",
}: CelebrationBurstProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeBurstId, setActiveBurstId] = useState<number>(0);

  useEffect(() => {
    if (triggerKey <= 0 || shouldReduceMotion) {
      setActiveBurstId(0);
      return;
    }
    setActiveBurstId(triggerKey);
    const timer = window.setTimeout(() => {
      setActiveBurstId(0);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [triggerKey, shouldReduceMotion]);

  const particles = useMemo(() => computeBurstParticles(8, 38), []);
  const palette = VARIANT_COLORS[variant];

  if (triggerKey <= 0 || shouldReduceMotion) {
    return null;
  }

  return (
    <AnimatePresence>
      {activeBurstId > 0 && (
        <motion.div
          key={activeBurstId}
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden ${className}`}
        >
          <motion.span
            initial={{ scale: 0.35, opacity: 0.9 }}
            animate={{ scale: 2.1, opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute h-14 w-14 rounded-full border-2 ${palette.ring}`}
          />
          {particles.map((p, idx) => (
            <motion.span
              key={p.id}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
              animate={{
                x: p.dx,
                y: p.dy,
                scale: [0.4, 1.15, 0.2],
                opacity: [0, 1, 0],
              }}
              transition={{
                duration: 0.62,
                delay: p.delay,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ width: p.size, height: p.size }}
              className={`absolute rounded-full ${
                palette.dots[idx % palette.dots.length]
              }`}
            />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
