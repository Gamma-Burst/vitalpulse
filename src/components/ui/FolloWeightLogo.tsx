"use client";

import React from "react";

interface FolloWeightLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  compactMobileWordmark?: boolean;
  className?: string;
}

/**
 * Emblème officiel FolloWeight (followeight.com) — Nouveau logo FW transparent sans fond noir.
 */
export function FolloWeightLogo({
  size = 38,
  showWordmark = true,
  subtitle = "followeight.com",
  compactMobileWordmark = false,
  className = "",
}: FolloWeightLogoProps) {
  const emblemHeight = Math.max(24, Math.round(size * 0.92));
  const emblemWidth = Math.max(44, Math.round(emblemHeight * 1.834));

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <img
        src="/brand/fw-logo-new.png"
        alt="FolloWeight"
        width={emblemWidth}
        height={emblemHeight}
        style={{ width: `${emblemWidth}px`, height: `${emblemHeight}px` }}
        className="shrink-0 object-contain select-none drop-shadow-[0_1px_6px_rgba(16,185,129,0.28)]"
      />

      {showWordmark && (
        <div
          className={`leading-tight min-w-0 ${
            compactMobileWordmark ? "hidden min-[440px]:block" : ""
          }`}
        >
          <div className="font-display text-base font-extrabold tracking-tight text-[var(--vp-text)] truncate">
            Follo<span className="text-emerald-400">Weight</span>
          </div>
          {subtitle && (
            <span className="block text-[10px] font-medium text-emerald-300/80">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
