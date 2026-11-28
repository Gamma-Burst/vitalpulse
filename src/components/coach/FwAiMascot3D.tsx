"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import gsap from "gsap";
import { FolloWeightLogo } from "@/components/ui/FolloWeightLogo";

export type MascotMood = "idle" | "thinking" | "speaking" | "celebrating";

export interface FwAiMascot3DProps {
  mood: MascotMood;
  size?: "compact" | "hero";
  onTap?: () => void;
}

export function FwAiMascot3D({
  mood,
  size = "compact",
  onTap,
}: FwAiMascot3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef<MascotMood>(mood);
  moodRef.current = mood;

  const [loaded, setLoaded] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const spinFnRef = useRef<(() => void) | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const disposeGeos: THREE.BufferGeometry[] = [];
    const disposeMats: THREE.Material[] = [];

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposeGeos.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      disposeMats.push(m);
      return m;
    };

    const scene = new THREE.Scene();
    const width = Math.max(88, container.clientWidth || 104);
    const height = Math.max(88, container.clientHeight || 104);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 0.14, 2.32);
    camera.lookAt(0, 0.02, 0);

    // Éclairage studio doux + halo émeraude & cyan
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.5));

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(2.2, 3.0, 3.2);
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight(0x10b981, 2.6, 6);
    emeraldRim.position.set(-1.5, 0.7, -1.2);
    scene.add(emeraldRim);

    const skyRim = new THREE.PointLight(0x38bdf8, 2.0, 6);
    skyRim.position.set(1.5, 0.8, 0.9);
    scene.add(skyRim);

    // Anneau holographique flottant sous la mascotte
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0, -0.52, 0);
    scene.add(orbitGroup);

    const ringMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    const ringMesh = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.46, 0.014, 10, 48)),
      ringMat
    );
    ringMesh.rotation.x = Math.PI / 2;
    orbitGroup.add(ringMesh);

    const innerRingMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    const innerRingMesh = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.32, 0.01, 8, 40)),
      innerRingMat
    );
    innerRingMesh.rotation.x = Math.PI / 2;
    orbitGroup.add(innerRingMesh);

    // Racine animée de la mascotte Tripo
    const mascotRig = new THREE.Group();
    scene.add(mascotRig);

    const spinState = { y: 0 };
    spinFnRef.current = () => {
      gsap.killTweensOf(spinState);
      spinState.y = spinState.y % (Math.PI * 2);
      gsap.to(spinState, {
        y: spinState.y + Math.PI * 2,
        duration: 0.75,
        ease: "back.out(1.4)",
      });
    };

    let disposed = false;
    const loader = new GLTFLoader();
    loader.load(
      "/models/coach/fw-mascot.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const s = new THREE.Vector3();
        box.getSize(s);
        if (s.y > 0.01) {
          const normScale = 1.05 / s.y;
          model.scale.setScalar(normScale);
        }
        const scaledBox = new THREE.Box3().setFromObject(model);
        const c = new THREE.Vector3();
        scaledBox.getCenter(c);
        model.position.set(-c.x, -c.y + 0.04, -c.z);
        mascotRig.add(model);
        setLoaded(true);
      },
      undefined,
      () => {
        if (!disposed) setWebglFailed(true);
      }
    );

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(80, Math.round(entry.contentRect.width));
        const h = Math.max(80, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    let rafId = 0;
    const startMs = performance.now();
    const targetRingColor = new THREE.Color(0x10b981);

    const renderFrame = (now: number) => {
      if (disposed) return;
      const t = (now - startMs) / 1000;
      const m = moodRef.current;

      if (m === "thinking") {
        mascotRig.position.y = Math.sin(t * 5.2) * 0.04;
        mascotRig.rotation.x = 0.1 + Math.sin(t * 4.0) * 0.05;
        mascotRig.rotation.y = Math.sin(t * 2.8) * 0.24 + spinState.y + pointerRef.current.x * 0.22;
        mascotRig.rotation.z = Math.sin(t * 3.5) * 0.06;
        const pulse = 1 + Math.sin(t * 6.0) * 0.028;
        mascotRig.scale.setScalar(pulse);
        ringMesh.rotation.z += 0.055;
        innerRingMesh.rotation.z -= 0.04;
        targetRingColor.setHex(0x38bdf8);
        ringMat.color.lerp(targetRingColor, 0.14);
        ringMat.opacity = 0.78 + Math.sin(t * 6.0) * 0.18;
      } else if (m === "speaking" || m === "celebrating") {
        const fast = m === "celebrating" ? 6.5 : 4.5;
        mascotRig.position.y = Math.abs(Math.sin(t * fast)) * 0.055;
        mascotRig.rotation.x = Math.sin(t * fast * 1.3) * 0.09;
        mascotRig.rotation.y = Math.sin(t * 2.2) * 0.18 + spinState.y + pointerRef.current.x * 0.25;
        mascotRig.rotation.z = Math.cos(t * 3.1) * 0.05;
        mascotRig.scale.setScalar(1.03);
        ringMesh.rotation.z += 0.032;
        innerRingMesh.rotation.z -= 0.028;
        targetRingColor.setHex(m === "celebrating" ? 0xf59e0b : 0x10b981);
        ringMat.color.lerp(targetRingColor, 0.14);
        ringMat.opacity = 0.75;
      } else {
        mascotRig.position.y = Math.sin(t * 2.1) * 0.045;
        mascotRig.rotation.x = pointerRef.current.y * 0.12 + Math.sin(t * 1.4) * 0.03;
        mascotRig.rotation.y = Math.sin(t * 1.15) * 0.16 + spinState.y + pointerRef.current.x * 0.28;
        mascotRig.rotation.z = Math.sin(t * 1.5) * 0.035;
        mascotRig.scale.setScalar(1.0);
        ringMesh.rotation.z += 0.012;
        innerRingMesh.rotation.z -= 0.01;
        targetRingColor.setHex(0x10b981);
        ringMat.color.lerp(targetRingColor, 0.1);
        ringMat.opacity = 0.56;
      }

      renderer.render(scene, camera);

      if (
        typeof document === "undefined" ||
        document.visibilityState === "visible"
      ) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!disposed && !rafId) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        startLoop();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    startLoop();

    return () => {
      disposed = true;
      spinFnRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      gsap.killTweensOf(spinState);
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      for (const g of disposeGeos) g.dispose();
      for (const m of disposeMats) m.dispose();
      renderer.dispose();
    };
  }, []);

  const boxSizeClass =
    size === "hero" ? "h-28 w-28 sm:h-32 sm:w-32" : "h-20 w-20 sm:h-24 sm:w-24";

  if (webglFailed) {
    return (
      <button
        type="button"
        onClick={onTap}
        aria-label="Mascotte IA FolloWeight"
        className={`relative flex items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/10 ${boxSizeClass}`}
      >
        <FolloWeightLogo size={size === "hero" ? 54 : 42} showWordmark={false} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        spinFnRef.current?.();
        onTap?.();
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current.x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        pointerRef.current.y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      title="Touchez la mascotte IA FolloWeight"
      aria-label="Mascotte 3D Coach FW AI (touchez pour interagir)"
      className={`group relative shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-emerald-400/30 bg-gradient-to-b from-slate-900/90 via-slate-950 to-emerald-950/35 shadow-inner transition hover:border-emerald-400/60 focus:outline-none ${boxSizeClass}`}
    >
      <div ref={hostRef} className="h-full w-full" />
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-400" />
        </div>
      )}
      <span
        className={`pointer-events-none absolute bottom-1 right-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-tight backdrop-blur ${
          mood === "thinking"
            ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
            : mood === "speaking"
              ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/40"
              : "bg-slate-950/75 text-emerald-300/90 border border-slate-700/70"
        }`}
      >
        {mood === "thinking" ? "Analyse…" : mood === "speaking" ? "En ligne" : "3D IA"}
      </span>
    </button>
  );
}
