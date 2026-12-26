"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { resolveHeroAuroraPalette } from "@/lib/home-3d-manifest";

interface HeroWebGLAuroraProps {
  status: "on_track" | "attention" | "behind";
  reducedMotion?: boolean;
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uIntensity;

  void main() {
    vec2 uv = vUv;
    float wave1 = sin(uv.x * 3.4 + uTime * 0.55) * cos(uv.y * 2.6 - uTime * 0.42);
    float wave2 = sin((uv.x + uv.y) * 4.2 - uTime * 0.38);
    float blend = clamp(0.5 + 0.35 * wave1 + 0.22 * wave2, 0.0, 1.0);

    vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.85, blend));
    col = mix(col, uColorC, smoothstep(0.35, 1.0, 1.0 - uv.x + 0.25 * wave2) * 0.55);

    float distEdge = length(uv - vec2(0.82, 0.24));
    float orbGlow = exp(-distEdge * 2.4) * 0.85 + exp(-length(uv - vec2(0.18, 0.78)) * 2.8) * 0.55;
    float alpha = clamp(uIntensity * (0.35 + orbGlow), 0.0, 0.46);

    gl_FragColor = vec4(col, alpha);
  }
`;

export function HeroWebGLAurora({
  status,
  reducedMotion = false,
}: HeroWebGLAuroraProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallbackCss, setFallbackCss] = useState(false);

  const uniformsRef = useRef<{
    uTime: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
    uColorC: { value: THREE.Color };
    uIntensity: { value: number };
  } | null>(null);

  useEffect(() => {
    const isLight =
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "light";
    const pal = resolveHeroAuroraPalette(status, isLight);
    if (uniformsRef.current) {
      uniformsRef.current.uColorA.value.setRGB(...pal.colorA);
      uniformsRef.current.uColorB.value.setRGB(...pal.colorB);
      uniformsRef.current.uColorC.value.setRGB(...pal.colorC);
      uniformsRef.current.uIntensity.value = pal.intensity;
    }
  }, [status]);

  useEffect(() => {
    if (reducedMotion) {
      setFallbackCss(true);
      return;
    }
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      });
    } catch {
      setFallbackCss(true);
      return;
    }

    const isLight =
      document.documentElement.getAttribute("data-theme") === "light";
    const pal = resolveHeroAuroraPalette(status, isLight);

    const uniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(...pal.colorA) },
      uColorB: { value: new THREE.Color(...pal.colorB) },
      uColorC: { value: new THREE.Color(...pal.colorC) },
      uIntensity: { value: pal.intensity },
    };
    uniformsRef.current = uniforms;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(geo, mat);
    scene.add(quad);

    renderer.setPixelRatio(0.65);
    const syncSize = () => {
      const w = Math.max(120, host.clientWidth || 320);
      const h = Math.max(90, host.clientHeight || 160);
      renderer.setSize(w, h, false);
    };
    syncSize();
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.replaceChildren(renderer.domElement);

    const ro = new ResizeObserver(syncSize);
    ro.observe(host);

    let isVisible = true;
    const onContentVis = (ev: Event) => {
      const skipped = (ev as Event & { skipped?: boolean }).skipped;
      if (typeof skipped === "boolean") isVisible = !skipped;
    };
    host.addEventListener("contentvisibilityautostatechange", onContentVis);

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            isVisible = entry.isIntersecting;
          }
        },
        { rootMargin: "160px" }
      );
      io.observe(host);
    }

    const themeObs = new MutationObserver(() => {
      const lightNow =
        document.documentElement.getAttribute("data-theme") === "light";
      const nextPal = resolveHeroAuroraPalette(status, lightNow);
      uniforms.uColorA.value.setRGB(...nextPal.colorA);
      uniforms.uColorB.value.setRGB(...nextPal.colorB);
      uniforms.uColorC.value.setRGB(...nextPal.colorC);
      uniforms.uIntensity.value = nextPal.intensity;
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    let rafId = 0;
    let lastDraw = 0;
    const renderLoop = (now: number) => {
      rafId = window.requestAnimationFrame(renderLoop);
      if (document.hidden || !isVisible || now - lastDraw < 32) return; // ~30 fps économe
      lastDraw = now;
      uniforms.uTime.value = now * 0.001;
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      host.removeEventListener("contentvisibilityautostatechange", onContentVis);
      io?.disconnect();
      themeObs.disconnect();
      geo.dispose();
      mat.dispose();
      renderer.dispose();
      uniformsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  if (fallbackCss || reducedMotion) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-0 opacity-60 ${
          status === "on_track"
            ? "bg-[radial-gradient(circle_at_82%_20%,rgba(16,185,129,0.22),transparent_58%)]"
            : "bg-[radial-gradient(circle_at_82%_20%,rgba(251,113,133,0.18),transparent_58%)]"
        }`}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{ contentVisibility: "auto" }}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-3xl"
    />
  );
}
