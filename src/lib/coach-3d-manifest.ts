import { CameraViewPreset, Sex } from "@/types/vitalpulse";

export type CoachAvatarGender = "male" | "female";

export const COACH_AVATAR_STORAGE_KEY = "vitalpulse_coach_avatar_gender";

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
  coverage: "all_exercises" as const,
  archetypesCount: 49,
  masterModelUrl: "/models/coach/coach-male.glb",
  maleModelUrl: "/models/coach/coach-male.glb",
  femaleModelUrl: "/models/coach/coach-female.glb",
  avatars: {
    male: {
      url: "/models/coach/coach-male.glb",
      labelFr: "Coach Homme",
      heightMeters: 1.72,
      triangles: 27_030,
      tripoTaskId: "991724d8-3ed3-450d-9d47-91558ae6eb5e",
      rigTaskId: "9d59a838-3a43-4be9-9605-1e5062a8c7ff",
    },
    female: {
      url: "/models/coach/coach-female.glb",
      labelFr: "Coach Femme",
      heightMeters: 1.66,
      triangles: 27_364,
      tripoTaskId: "87fcbbf6-b503-40c0-a568-a4000876e6f1",
      rigTaskId: "blender-5.2-tripo-armature-transfer",
    },
  },
  characterSpec: {
    styleFr:
      "Coachs sportifs adultes Tripo HD (Homme & Femme), tenue émeraude & anthracite, animés en temps réel sur 100 % des exercices",
    heightMeters: 1.72,
    poseType: "Bipède Tripo V3 + Retargeting biomécanique temps réel (49 archétypes)",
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
};

export function resolveCoachAvatarGender(
  profileSex?: Sex | string,
  storedOverride?: string | null
): CoachAvatarGender {
  if (storedOverride === "male" || storedOverride === "female") {
    return storedOverride;
  }
  return profileSex === "female" ? "female" : "male";
}

export function getPilotClipEntry(moveId: string): Coach3DClipEntry | undefined {
  return COACH_3D_MANIFEST.pilots.find((p) => p.moveId === moveId);
}
