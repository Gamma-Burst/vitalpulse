"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { computeTileTiltAngles } from "@/lib/home-3d-manifest";

interface HomeMotionTileProps {
  as?: "button" | "div";
  onClick?: () => void;
  className?: string;
  spotlightColor?: string;
  pulseKey?: number;
  reducedMotion?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  children: React.ReactNode;
}

export function HomeMotionTile({
  as = "button",
  onClick,
  className = "",
  spotlightColor = "rgba(52, 211, 153, 0.16)",
  pulseKey = 0,
  reducedMotion = false,
  onHoverChange,
  children,
}: HomeMotionTileProps) {
  const elRef = useRef<HTMLElement | null>(null);
  const rotXRef = useRef<((v: number) => void) | null>(null);
  const rotYRef = useRef<((v: number) => void) | null>(null);
  const prevPulseRef = useRef(pulseKey);

  useEffect(() => {
    const el = elRef.current;
    if (!el || reducedMotion) return;

    const ctx = gsap.context(() => {
      gsap.set(el, { transformPerspective: 780, transformStyle: "preserve-3d" });
      rotXRef.current = gsap.quickTo(el, "rotateX", {
        duration: 0.35,
        ease: "power3.out",
      });
      rotYRef.current = gsap.quickTo(el, "rotateY", {
        duration: 0.35,
        ease: "power3.out",
      });
    }, el);

    return () => {
      rotXRef.current = null;
      rotYRef.current = null;
      ctx.revert();
    };
  }, [reducedMotion]);

  useEffect(() => {
    const el = elRef.current;
    if (!el || reducedMotion || pulseKey === prevPulseRef.current) return;
    prevPulseRef.current = pulseKey;
    gsap.fromTo(
      el,
      { scale: 1 },
      {
        scale: 1.035,
        duration: 0.18,
        yoyo: true,
        repeat: 1,
        ease: "power2.out",
        clearProps: "scale",
      }
    );
  }, [pulseKey, reducedMotion]);

  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    const el = elRef.current;
    if (!el || reducedMotion) return;
    if (e.pointerType && e.pointerType !== "mouse") return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const relY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const { rotateX, rotateY, spotXPct, spotYPct } = computeTileTiltAngles(
      relX,
      relY,
      4.5
    );
    el.style.setProperty("--spot-x", `${spotXPct}%`);
    el.style.setProperty("--spot-y", `${spotYPct}%`);
    rotXRef.current?.(rotateX);
    rotYRef.current?.(rotateY);
  }

  function handlePointerEnter() {
    onHoverChange?.(true);
  }

  function handlePointerLeave() {
    onHoverChange?.(false);
    rotXRef.current?.(0);
    rotYRef.current?.(0);
  }

  const spotlightOverlay = !reducedMotion && (
    <span
      aria-hidden="true"
      style={{
        background: `radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 35%), ${spotlightColor}, transparent 72%)`,
      }}
      className="pointer-events-none absolute inset-0 rounded-3xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
    />
  );

  if (as === "div") {
    return (
      <div
        ref={elRef as React.RefObject<HTMLDivElement>}
        data-home-reveal="1"
        onPointerMove={handlePointerMove}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className={`group relative overflow-hidden ${
          reducedMotion ? "" : "transition-transform duration-150 active:scale-[0.985]"
        } ${className}`}
      >
        {spotlightOverlay}
        {children}
      </div>
    );
  }

  return (
    <button
      ref={elRef as React.RefObject<HTMLButtonElement>}
      type="button"
      data-home-reveal="1"
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      className={`group relative overflow-hidden ${
        reducedMotion ? "" : "transition-transform duration-150 active:scale-[0.985]"
      } ${className}`}
    >
      {spotlightOverlay}
      {children}
    </button>
  );
}
