import { CameraViewPreset } from "@/types/vitalpulse";

export interface Coach3DClipEntry {
  moveId: string;
  labelFr: string;
  clipName: string;
  glbClipUrl?: string;
  defaultCamera: CameraViewPreset;
  pilot: boolean;
}

export const COACH_3D_BUDGET = {
  maxTriangles: 40_000,
  maxMaterials: 3,
  maxTextureSizePx: 1024,
  maxInitialGlbMb: 5,
  targetFpsMobile: 60,
} as const;

export const COACH_3D_MANIFEST = {
  // Passez `hasVerifiedGlb` à `true` une fois `public/models/coach/coach-master.glb` généré et contrôlé visuellement.
  hasVerifiedGlb: false,
  masterModelUrl: "/models/coach/coach-master.glb",
  characterSpec: {
    styleFr: "Coach sportif adulte neutre, tenue émeraude & anthracite, silhouette lisible",
    heightMeters: 1.72,
    poseType: "A-pose symétrique avec articulations libres",
  },
  pilots: [
    {
      moveId: "shoulder_rolls_breath",
      labelFr: "Cercles d'épaules + respiration",
      clipName: "shoulder_rolls_breath",
      defaultCamera: "front",
      pilot: true,
    },
    {
      moveId: "chair_sit_to_stand",
      labelFr: "Lever de chaise",
      clipName: "chair_sit_to_stand",
      defaultCamera: "three_quarter",
      pilot: true,
    },
    {
      moveId: "wall_pushup",
      labelFr: "Pompe au mur",
      clipName: "wall_pushup",
      defaultCamera: "side_profile",
      pilot: true,
    },
  ] satisfies Coach3DClipEntry[],
} as const;

export function getPilotClipEntry(moveId: string): Coach3DClipEntry | undefined {
  return COACH_3D_MANIFEST.pilots.find((p) => p.moveId === moveId);
}
