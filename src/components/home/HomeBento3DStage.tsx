"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  HOME_TILE_3D_MANIFEST,
  type HomeTile3DKind,
} from "@/lib/home-3d-manifest";

interface SlotState {
  id: string;
  kind: HomeTile3DKind;
  el: HTMLElement;
  ratio: number;
  hovered: boolean;
  active: boolean;
  pulseTick: number;
  lastPulseTick: number;
  burstVel: number;
  onReady: () => void;
}

interface Home3DRegistryContextValue {
  registerSlot: (slot: SlotState) => () => void;
  updateSlot: (
    id: string,
    patch: Partial<Pick<SlotState, "ratio" | "hovered" | "active" | "pulseTick">>
  ) => void;
  stageActive: boolean;
}

const Home3DRegistryContext = createContext<Home3DRegistryContextValue | null>(null);

interface CachedSceneEntry {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
  rimLight: THREE.PointLight;
  rotY: number;
  phase: number;
  readyNotified: boolean;
}

const modelTemplatePromiseCache = new Map<string, Promise<THREE.Group>>();

function loadGlbTemplate(url: string): Promise<THREE.Group> {
  const cached = modelTemplatePromiseCache.get(url);
  if (cached) return cached;

  const loader = new GLTFLoader();
  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        modelTemplatePromiseCache.delete(url);
        reject(err);
      }
    );
  });
  modelTemplatePromiseCache.set(url, promise);
  return promise;
}

function disposeGroupResources(group: THREE.Object3D) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export function Home3DRegistryProvider({
  children,
  paused = false,
  reducedMotion = false,
}: {
  children: React.ReactNode;
  paused?: boolean;
  reducedMotion?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const slotsRef = useRef<Map<string, SlotState>>(new Map());
  const sceneEntriesRef = useRef<Map<string, CachedSceneEntry>>(new Map());
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const [webglReady, setWebglReady] = useState(true);
  const [slotListTick, setSlotListTick] = useState(0);

  const registerSlot = useCallback((slot: SlotState) => {
    slotsRef.current.set(slot.id, slot);
    setSlotListTick((t) => t + 1);
    return () => {
      slotsRef.current.delete(slot.id);
      const entry = sceneEntriesRef.current.get(slot.id);
      if (entry) {
        disposeGroupResources(entry.pivot);
        sceneEntriesRef.current.delete(slot.id);
      }
      setSlotListTick((t) => t + 1);
    };
  }, []);

  const updateSlot = useCallback(
    (
      id: string,
      patch: Partial<Pick<SlotState, "ratio" | "hovered" | "active" | "pulseTick">>
    ) => {
      const existing = slotsRef.current.get(id);
      if (!existing) return;
      if (
        typeof patch.pulseTick === "number" &&
        patch.pulseTick > existing.lastPulseTick
      ) {
        existing.burstVel = Math.min(10, existing.burstVel + 6.5);
        existing.lastPulseTick = patch.pulseTick;
      }
      Object.assign(existing, patch);
    },
    []
  );

  // Sync loaded GLB scenes whenever slot registrations change
  useEffect(() => {
    if (!webglReady || reducedMotion) return;
    let cancelled = false;

    for (const [id, slot] of slotsRef.current.entries()) {
      if (sceneEntriesRef.current.has(id)) continue;
      const spec = HOME_TILE_3D_MANIFEST[slot.kind];
      if (!spec) continue;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
      camera.position.set(0, 0.24, 2.58);
      camera.lookAt(0, 0, 0);

      scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x0f172a, 1.55));
      const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.3);
      keyLight.position.set(2.2, 2.8, 3.0);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(
        new THREE.Color(spec.accentHex),
        2.6,
        7
      );
      rimLight.position.set(-1.6, 0.7, 1.8);
      scene.add(rimLight);

      const fillLight = new THREE.PointLight(
        new THREE.Color(spec.secondaryHex),
        1.4,
        6
      );
      fillLight.position.set(1.5, -0.9, 1.6);
      scene.add(fillLight);

      const pivot = new THREE.Group();
      scene.add(pivot);

      const entry: CachedSceneEntry = {
        scene,
        camera,
        pivot,
        rimLight,
        rotY: spec.initialRotY,
        phase: (sceneEntriesRef.current.size * 1.15) % (Math.PI * 2),
        readyNotified: false,
      };
      sceneEntriesRef.current.set(id, entry);

      void loadGlbTemplate(spec.modelUrl)
        .then((template) => {
          if (cancelled || !slotsRef.current.has(id)) return;
          const clone = template.clone(true);
          clone.scale.setScalar(spec.baseScale);
          pivot.add(clone);
          if (!entry.readyNotified) {
            entry.readyNotified = true;
            slotsRef.current.get(id)?.onReady();
          }
        })
        .catch(() => {
          // Garde le fallback SVG LiveTileIcon intact sans erreur utilisateur
        });
    }

    return () => {
      cancelled = true;
    };
  }, [slotListTick, webglReady, reducedMotion]);

  // Boucle unique Multi-View WebGL (setViewport + setScissor) sur 1 seul contexte GPU
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglReady(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setScissorTest(true);

    let lastW = 0;
    let lastH = 0;
    const syncSize = () => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      if (vw !== lastW || vh !== lastH) {
        lastW = vw;
        lastH = vh;
        renderer.setSize(vw, vh, false);
      }
    };
    syncSize();
    window.addEventListener("resize", syncSize, { passive: true });

    let rafId = 0;
    let prevTime = performance.now();

    const renderFrame = (now: number) => {
      rafId = window.requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      if (document.hidden || pausedRef.current || reducedMotionRef.current) {
        renderer.setScissorTest(false);
        renderer.clear();
        renderer.setScissorTest(true);
        return;
      }

      syncSize();
      const vw = lastW;
      const vh = lastH;
      const isMobile = vw < 1024;
      const minVisibleTop = isMobile ? 56 : 0;
      const maxVisibleBottom = isMobile ? vh - 76 : vh;

      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);

      const t = now * 0.001;

      for (const [id, slot] of slotsRef.current.entries()) {
        const entry = sceneEntriesRef.current.get(id);
        if (!entry || entry.pivot.children.length === 0) continue;

        const rect = slot.el.getBoundingClientRect();
        if (
          rect.width <= 4 ||
          rect.height <= 4 ||
          rect.bottom <= minVisibleTop ||
          rect.top >= maxVisibleBottom ||
          rect.right <= 0 ||
          rect.left >= vw
        ) {
          continue;
        }

        const spec = HOME_TILE_3D_MANIFEST[slot.kind];
        const hoverMult = slot.hovered ? 2.15 : 1.0;
        const speedBoost = slot.kind === "steps" ? 1 + slot.ratio * 0.9 : 1;
        slot.burstVel = Math.max(0, slot.burstVel - dt * 5.2);

        entry.rotY +=
          dt * (spec.spinSpeed * hoverMult * speedBoost + slot.burstVel);
        const bobY =
          Math.sin(t * 2.2 + entry.phase) * spec.floatAmp +
          Math.min(0.14, slot.burstVel * 0.018);

        entry.pivot.rotation.y = entry.rotY;
        entry.pivot.rotation.x =
          spec.initialRotX + Math.sin(t * 1.4 + entry.phase) * 0.08;
        entry.pivot.position.y = bobY;

        if (slot.kind === "fasting") {
          entry.rimLight.color.set(slot.active ? "#10b981" : "#fbbf24");
        } else if (slot.kind === "hydration") {
          entry.rimLight.intensity = 2.4 + Math.min(1.8, slot.burstVel * 0.3);
        }

        const x = Math.round(rect.left);
        const y = Math.round(vh - rect.bottom);
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);

        const clippedTop = Math.max(y, vh - maxVisibleBottom);
        const clippedBottom = Math.min(y + h, vh - minVisibleTop);
        const scissorH = Math.max(0, clippedBottom - clippedTop);
        if (scissorH <= 2) continue;

        entry.camera.aspect = w / h;
        entry.camera.updateProjectionMatrix();

        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, clippedTop, w, scissorH);
        renderer.render(entry.scene, entry.camera);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncSize);
      for (const entry of sceneEntriesRef.current.values()) {
        disposeGroupResources(entry.pivot);
      }
      sceneEntriesRef.current.clear();
      renderer.dispose();
    };
  }, [reducedMotion]);

  const ctxValue = useMemo<Home3DRegistryContextValue>(
    () => ({
      registerSlot,
      updateSlot,
      stageActive: webglReady && !reducedMotion,
    }),
    [registerSlot, updateSlot, webglReady, reducedMotion]
  );

  return (
    <Home3DRegistryContext.Provider value={ctxValue}>
      {children}
      {webglReady && !reducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[15] transition-opacity duration-150 ${
            paused ? "opacity-0" : "opacity-100"
          }`}
        />
      )}
    </Home3DRegistryContext.Provider>
  );
}

export function Tile3DSlot({
  kind,
  size = 50,
  ratio = 0.5,
  hovered = false,
  active = false,
  pulseTick = 0,
  fallback,
}: {
  kind: HomeTile3DKind;
  size?: number;
  ratio?: number;
  hovered?: boolean;
  active?: boolean;
  pulseTick?: number;
  fallback: React.ReactNode;
}) {
  const ctx = useContext(Home3DRegistryContext);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const idRef = useRef(
    `slot-${kind}-${Math.random().toString(36).slice(2, 8)}`
  );
  const [glbReady, setGlbReady] = useState(false);

  useEffect(() => {
    if (!ctx || !ctx.stageActive || !slotRef.current) return;
    const unregister = ctx.registerSlot({
      id: idRef.current,
      kind,
      el: slotRef.current,
      ratio,
      hovered,
      active,
      pulseTick,
      lastPulseTick: pulseTick,
      burstVel: 0,
      onReady: () => setGlbReady(true),
    });
    return unregister;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, ctx?.stageActive, kind]);

  useEffect(() => {
    ctx?.updateSlot(idRef.current, { ratio, hovered, active, pulseTick });
  }, [ctx, ratio, hovered, active, pulseTick]);

  return (
    <div
      ref={slotRef}
      style={{ width: size, height: size }}
      className="relative flex shrink-0 items-center justify-center"
    >
      <div
        className={`transition-opacity duration-300 ${
          glbReady && ctx?.stageActive ? "opacity-0" : "opacity-100"
        }`}
      >
        {fallback}
      </div>
    </div>
  );
}
