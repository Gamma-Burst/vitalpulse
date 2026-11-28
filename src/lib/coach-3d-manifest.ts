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
  hasVerifiedGlb: true,
  masterModelUrl: "/models/coach/coach-master.glb",
  stats: {
    triangles: 27_030,
    sizeMb: 1.22,
    clips: ["shoulder_rolls_breath", "chair_sit_to_stand", "wall_pushup"] as const,
    tripoTaskId: "991724d8-3ed3-450d-9d47-91558ae6eb5e",
    rigTaskId: "9d59a838-3a43-4be9-9605-1e5062a8c7ff",
  },
  characterSpec: {
    styleFr: "Coach sportif adulte Tripo HD, tenue émeraude & anthracite, normalisé Blender",
    heightMeters: 1.72,
    poseType: "Bipède Tripo v1 + 3 clips pilotes Blender 30 fps",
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
