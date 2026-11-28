import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  applyEvaluatedPoseToTripoRig,
  computeLimbDownQuat,
  createTripoRigHandle,
} from "@/lib/tripo-skeleton-retarget";
import {
  evaluateMovementPose,
  MOVEMENT_ARCHETYPES,
  type MovementArchetypeId,
} from "@/lib/exercise-biomechanics";

function buildMockTripoSkeleton() {
  const root = new THREE.Group();
  const boneNames = [
    "Hip",
    "Waist",
    "Spine01",
    "Spine02",
    "NeckTwist01",
    "Head",
    "L_Clavicle",
    "R_Clavicle",
    "L_Upperarm",
    "R_Upperarm",
    "L_Forearm",
    "R_Forearm",
    "L_Hand",
    "R_Hand",
    "L_Thigh",
    "R_Thigh",
    "L_Calf",
    "R_Calf",
    "L_Foot",
    "R_Foot",
    "L_ToeBase",
    "R_ToeBase",
  ] as const;

  const map: Record<string, THREE.Bone> = {};
  for (const name of boneNames) {
    const b = new THREE.Bone();
    b.name = name;
    map[name] = b;
  }

  root.add(map.Hip);
  map.Hip.position.set(0, 0.92, 0);
  map.Hip.add(map.Waist);
  map.Waist.position.set(0, 0.12, 0);
  map.Waist.add(map.Spine01);
  map.Spine01.position.set(0, 0.14, 0);
  map.Spine01.add(map.Spine02);
  map.Spine02.position.set(0, 0.16, 0);
  map.Spine02.add(map.NeckTwist01, map.L_Clavicle, map.R_Clavicle);
  map.NeckTwist01.position.set(0, 0.18, 0);
  map.NeckTwist01.add(map.Head);
  map.Head.position.set(0, 0.1, 0);

  // Bras en pose A (~45°)
  map.L_Clavicle.position.set(0.08, 0.1, 0);
  map.L_Clavicle.add(map.L_Upperarm);
  map.L_Upperarm.position.set(0.11, 0, 0);
  map.L_Upperarm.add(map.L_Forearm);
  map.L_Forearm.position.set(0.18, -0.2, 0);
  map.L_Forearm.add(map.L_Hand);
  map.L_Hand.position.set(0.16, -0.18, 0);

  map.R_Clavicle.position.set(-0.08, 0.1, 0);
  map.R_Clavicle.add(map.R_Upperarm);
  map.R_Upperarm.position.set(-0.11, 0, 0);
  map.R_Upperarm.add(map.R_Forearm);
  map.R_Forearm.position.set(-0.18, -0.2, 0);
  map.R_Forearm.add(map.R_Hand);
  map.R_Hand.position.set(-0.16, -0.18, 0);

  // Jambes
  map.Hip.add(map.L_Thigh, map.R_Thigh);
  map.L_Thigh.position.set(0.1, -0.05, 0);
  map.L_Thigh.add(map.L_Calf);
  map.L_Calf.position.set(0.02, -0.4, 0);
  map.L_Calf.add(map.L_Foot);
  map.L_Foot.position.set(0, -0.4, 0);
  map.L_Foot.add(map.L_ToeBase);
  map.L_ToeBase.position.set(0, -0.03, 0.12);

  map.R_Thigh.position.set(-0.1, -0.05, 0);
  map.R_Thigh.add(map.R_Calf);
  map.R_Calf.position.set(-0.02, -0.4, 0);
  map.R_Calf.add(map.R_Foot);
  map.R_Foot.position.set(0, -0.4, 0);
  map.R_Foot.add(map.R_ToeBase);
  map.R_ToeBase.position.set(0, -0.03, 0.12);

  return root;
}

describe("tripo-skeleton-retarget", () => {
  it("oriente exactement un bras en pose A ou T vers (0, -1, 0) sans torsion", () => {
    const aPoseL = new THREE.Vector3(0.7, -0.71, 0.05);
    const qL = computeLimbDownQuat(aPoseL);
    const rotated = aPoseL.clone().normalize().applyQuaternion(qL);
    expect(rotated.x).toBeCloseTo(0, 4);
    expect(rotated.y).toBeCloseTo(-1, 4);
    expect(rotated.z).toBeCloseTo(0, 4);
  });

  it("applique les 49 archétypes biomécaniques sur le squelette Tripo sans NaN ni quaternion dégénéré", () => {
    const mockScene = buildMockTripoSkeleton();
    const rig = createTripoRigHandle(mockScene);
    expect(rig).not.toBeNull();
    if (!rig) return;

    const archetypeIds = Object.keys(MOVEMENT_ARCHETYPES) as MovementArchetypeId[];
    expect(archetypeIds.length).toBe(49);

    for (const id of archetypeIds) {
      for (const phase of [0, 0.25, 0.5, 0.75]) {
        const pose = evaluateMovementPose(id, phase);
        applyEvaluatedPoseToTripoRig(rig, pose, id, phase);
        for (const entry of Object.values(rig.bones)) {
          if (!entry) continue;
          const q = entry.bone.quaternion;
          expect(Number.isFinite(q.x)).toBe(true);
          expect(Number.isFinite(q.y)).toBe(true);
          expect(Number.isFinite(q.z)).toBe(true);
          expect(Number.isFinite(q.w)).toBe(true);
          expect(Math.abs(q.length() - 1)).toBeLessThan(1e-3);
        }
      }
    }

    rig.dispose();
  });
});
