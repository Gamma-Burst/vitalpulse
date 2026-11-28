import * as THREE from "three";
import type { EvaluatedPose, MovementArchetypeId } from "@/lib/exercise-biomechanics";
import type { MuscleGroupId } from "@/types/vitalpulse";

const DEG2RAD = Math.PI / 180;
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

const PRIMARY_IDLE_COLOR = new THREE.Color(0x10b981);
const PRIMARY_PEAK_COLOR = new THREE.Color(0xfb7185);
const SECONDARY_COLOR = new THREE.Color(0x38bdf8);

export type TripoBoneName =
  | "Hip"
  | "Waist"
  | "Spine01"
  | "Spine02"
  | "NeckTwist01"
  | "NeckTwist02"
  | "Head"
  | "L_Clavicle"
  | "R_Clavicle"
  | "L_Upperarm"
  | "R_Upperarm"
  | "L_Forearm"
  | "R_Forearm"
  | "L_Hand"
  | "R_Hand"
  | "L_Thigh"
  | "R_Thigh"
  | "L_Calf"
  | "R_Calf"
  | "L_Foot"
  | "R_Foot"
  | "L_ToeBase"
  | "R_ToeBase";

export interface TripoBoneEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  restSceneQuat: THREE.Quaternion;
}

export interface MuscleBeaconEntry {
  muscle: MuscleGroupId;
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
}

export interface TripoRigAnchors {
  palmL: THREE.Object3D;
  palmR: THREE.Object3D;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  toeL: THREE.Object3D;
  toeR: THREE.Object3D;
  kneeL: THREE.Object3D;
  kneeR: THREE.Object3D;
  hip: THREE.Object3D;
  chest: THREE.Object3D;
  head: THREE.Object3D;
  allContacts: THREE.Object3D[];
}

export interface TripoRigHandle {
  scene: THREE.Object3D;
  bones: Partial<Record<TripoBoneName, TripoBoneEntry>>;
  qToArmDownL: THREE.Quaternion;
  qToArmDownR: THREE.Quaternion;
  qToForearmDownL: THREE.Quaternion;
  qToForearmDownR: THREE.Quaternion;
  qToThighDownL: THREE.Quaternion;
  qToThighDownR: THREE.Quaternion;
  qToCalfDownL: THREE.Quaternion;
  qToCalfDownR: THREE.Quaternion;
  anchors: TripoRigAnchors;
  beacons: MuscleBeaconEntry[];
  dispose: () => void;
}

export function eulerDegToQuat(deg: [number, number, number]): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(deg[0] * DEG2RAD, deg[1] * DEG2RAD, deg[2] * DEG2RAD, "XYZ")
  );
}

/**
 * Calcule un quaternion sans roulis axial qui oriente le vecteur de repos d'un membre
 * (ex: bras en A-pose) exactement vers le bas canonique (0, -1, 0).
 */
export function computeLimbDownQuat(limbDirInScene: THREE.Vector3): THREE.Quaternion {
  const dir = limbDirInScene.clone();
  if (dir.lengthSq() < 1e-8) {
    return new THREE.Quaternion();
  }
  dir.normalize();
  const alphaZ = Math.atan2(dir.x, Math.abs(dir.y) > 1e-4 || dir.x !== 0 ? -dir.y : 1e-4);
  const qZ = new THREE.Quaternion().setFromAxisAngle(AXIS_Z, -alphaZ);
  const d1 = dir.clone().applyQuaternion(qZ);
  const pitchX = Math.atan2(d1.z, Math.max(1e-4, -d1.y));
  const qX = new THREE.Quaternion().setFromAxisAngle(AXIS_X, pitchX);
  return qX.multiply(qZ).normalize();
}

function getLimbVector(
  fromBone: TripoBoneEntry | undefined,
  toBone: TripoBoneEntry | undefined,
  fallback: THREE.Vector3
): THREE.Vector3 {
  if (!fromBone || !toBone) return fallback.clone().normalize();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  fromBone.bone.getWorldPosition(p1);
  toBone.bone.getWorldPosition(p2);
  const diff = p2.sub(p1);
  if (diff.lengthSq() < 1e-6) return fallback.clone().normalize();
  return diff.normalize();
}

function applySceneDelta(
  entry: TripoBoneEntry | undefined,
  qDeltaScene: THREE.Quaternion
): void {
  if (!entry) return;
  const qLocalDelta = entry.restSceneQuat
    .clone()
    .invert()
    .multiply(qDeltaScene)
    .multiply(entry.restSceneQuat);
  entry.bone.quaternion.copy(entry.restLocalQuat).multiply(qLocalDelta).normalize();
}

function makeAnchor(
  parent: THREE.Object3D | undefined,
  fallbackParent: THREE.Object3D,
  worldYOffset = 0
): THREE.Object3D {
  const node = new THREE.Object3D();
  if (parent) {
    parent.add(node);
  } else {
    fallbackParent.add(node);
    node.position.y = worldYOffset;
  }
  return node;
}

export function createTripoRigHandle(loadedScene: THREE.Object3D): TripoRigHandle | null {
  const prevPos = loadedScene.position.clone();
  const prevQuat = loadedScene.quaternion.clone();
  const prevScale = loadedScene.scale.clone();

  loadedScene.position.set(0, 0, 0);
  loadedScene.quaternion.identity();
  loadedScene.scale.set(1, 1, 1);
  loadedScene.updateMatrixWorld(true);

  const wantedNames: TripoBoneName[] = [
    "Hip",
    "Waist",
    "Spine01",
    "Spine02",
    "NeckTwist01",
    "NeckTwist02",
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
  ];
  const wantedSet = new Set<string>(wantedNames);
  const bones: Partial<Record<TripoBoneName, TripoBoneEntry>> = {};

  loadedScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone && wantedSet.has(obj.name)) {
      const bone = obj as THREE.Bone;
      const restSceneQuat = new THREE.Quaternion();
      bone.getWorldQuaternion(restSceneQuat);
      bones[obj.name as TripoBoneName] = {
        bone,
        restLocalQuat: bone.quaternion.clone(),
        restSceneQuat,
      };
    }
  });

  if (!bones.Hip || !bones.L_Upperarm || !bones.R_Upperarm || !bones.L_Thigh || !bones.R_Thigh) {
    loadedScene.position.copy(prevPos);
    loadedScene.quaternion.copy(prevQuat);
    loadedScene.scale.copy(prevScale);
    loadedScene.updateMatrixWorld(true);
    return null;
  }

  const qToArmDownL = computeLimbDownQuat(
    getLimbVector(bones.L_Upperarm, bones.L_Forearm, new THREE.Vector3(0.7, -0.71, 0))
  );
  const qToArmDownR = computeLimbDownQuat(
    getLimbVector(bones.R_Upperarm, bones.R_Forearm, new THREE.Vector3(-0.7, -0.71, 0))
  );
  const qToForearmDownL = computeLimbDownQuat(
    getLimbVector(bones.L_Forearm, bones.L_Hand, new THREE.Vector3(0.7, -0.71, 0))
  );
  const qToForearmDownR = computeLimbDownQuat(
    getLimbVector(bones.R_Forearm, bones.R_Hand, new THREE.Vector3(-0.7, -0.71, 0))
  );
  const qToThighDownL = computeLimbDownQuat(
    getLimbVector(bones.L_Thigh, bones.L_Calf, new THREE.Vector3(0.08, -1, 0))
  );
  const qToThighDownR = computeLimbDownQuat(
    getLimbVector(bones.R_Thigh, bones.R_Calf, new THREE.Vector3(-0.08, -1, 0))
  );
  const qToCalfDownL = computeLimbDownQuat(
    getLimbVector(bones.L_Calf, bones.L_Foot, new THREE.Vector3(0.04, -1, 0))
  );
  const qToCalfDownR = computeLimbDownQuat(
    getLimbVector(bones.R_Calf, bones.R_Foot, new THREE.Vector3(-0.04, -1, 0))
  );

  const anchors: TripoRigAnchors = {
    palmL: makeAnchor(bones.L_Hand?.bone, loadedScene, 0.85),
    palmR: makeAnchor(bones.R_Hand?.bone, loadedScene, 0.85),
    footL: makeAnchor(bones.L_Foot?.bone, loadedScene, 0.04),
    footR: makeAnchor(bones.R_Foot?.bone, loadedScene, 0.04),
    toeL: makeAnchor(bones.L_ToeBase?.bone ?? bones.L_Foot?.bone, loadedScene, 0.01),
    toeR: makeAnchor(bones.R_ToeBase?.bone ?? bones.R_Foot?.bone, loadedScene, 0.01),
    kneeL: makeAnchor(bones.L_Calf?.bone, loadedScene, 0.48),
    kneeR: makeAnchor(bones.R_Calf?.bone, loadedScene, 0.48),
    hip: makeAnchor(bones.Hip?.bone, loadedScene, 0.92),
    chest: makeAnchor(bones.Spine02?.bone, loadedScene, 1.28),
    head: makeAnchor(bones.Head?.bone, loadedScene, 1.56),
    allContacts: [],
  };
  anchors.allContacts = [
    anchors.footL,
    anchors.footR,
    anchors.toeL,
    anchors.toeR,
    anchors.kneeL,
    anchors.kneeR,
    anchors.palmL,
    anchors.palmR,
    anchors.hip,
  ];

  // Halos holographiques discrets sur les groupes musculaires sollicités
  const beaconGeo = new THREE.SphereGeometry(0.11, 16, 16);
  const beacons: MuscleBeaconEntry[] = [];
  const registerBeacon = (
    muscle: MuscleGroupId,
    parentBone: TripoBoneEntry | undefined,
    localOffset: [number, number, number],
    scale = 1
  ) => {
    if (!parentBone) return;
    const mat = new THREE.MeshBasicMaterial({
      color: PRIMARY_IDLE_COLOR,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(beaconGeo, mat);
    mesh.position.set(localOffset[0], localOffset[1], localOffset[2]);
    mesh.scale.setScalar(scale);
    mesh.visible = false;
    parentBone.bone.add(mesh);
    beacons.push({ muscle, mesh, material: mat });
  };

  registerBeacon("chest", bones.Spine02, [0, 0.04, 0.07], 1.25);
  registerBeacon("upper_back", bones.Spine02, [0, 0.06, -0.07], 1.15);
  registerBeacon("lats", bones.Spine01, [0, 0.04, -0.06], 1.2);
  registerBeacon("neck_traps", bones.NeckTwist01, [0, 0.04, -0.03], 0.9);
  registerBeacon("shoulders", bones.L_Upperarm, [0, 0, 0], 0.95);
  registerBeacon("shoulders", bones.R_Upperarm, [0, 0, 0], 0.95);
  registerBeacon("biceps", bones.L_Forearm, [0, -0.05, 0.02], 0.75);
  registerBeacon("biceps", bones.R_Forearm, [0, -0.05, 0.02], 0.75);
  registerBeacon("triceps", bones.L_Upperarm, [0.05, 0.03, -0.02], 0.75);
  registerBeacon("triceps", bones.R_Upperarm, [-0.05, 0.03, -0.02], 0.75);
  registerBeacon("forearms", bones.L_Hand, [0, 0, 0], 0.65);
  registerBeacon("forearms", bones.R_Hand, [0, 0, 0], 0.65);
  registerBeacon("abs_core", bones.Waist, [0, 0.03, 0.06], 1.2);
  registerBeacon("obliques", bones.Waist, [0.06, 0.02, 0.02], 0.95);
  registerBeacon("lower_back", bones.Waist, [0, 0.03, -0.06], 1.0);
  registerBeacon("glutes", bones.Hip, [0, -0.02, -0.08], 1.25);
  registerBeacon("hip_flexors", bones.Hip, [0, 0.0, 0.07], 1.0);
  registerBeacon("quads", bones.L_Thigh, [0, 0.08, 0.04], 1.05);
  registerBeacon("quads", bones.R_Thigh, [0, 0.08, 0.04], 1.05);
  registerBeacon("hamstrings", bones.L_Thigh, [0, 0.08, -0.05], 1.0);
  registerBeacon("hamstrings", bones.R_Thigh, [0, 0.08, -0.05], 1.0);
  registerBeacon("calves", bones.L_Calf, [0, 0.06, -0.03], 0.85);
  registerBeacon("calves", bones.R_Calf, [0, 0.06, -0.03], 0.85);
  registerBeacon("cardio_heart", bones.Spine02, [0.03, 0.05, 0.08], 0.9);

  // Restaurer la transformation d'origine
  loadedScene.position.copy(prevPos);
  loadedScene.quaternion.copy(prevQuat);
  loadedScene.scale.copy(prevScale);
  loadedScene.updateMatrixWorld(true);

  return {
    scene: loadedScene,
    bones,
    qToArmDownL,
    qToArmDownR,
    qToForearmDownL,
    qToForearmDownR,
    qToThighDownL,
    qToThighDownR,
    qToCalfDownL,
    qToCalfDownR,
    anchors,
    beacons,
    dispose: () => {
      beaconGeo.dispose();
      for (const b of beacons) {
        b.mesh.removeFromParent();
        b.material.dispose();
      }
      for (const c of Object.values(anchors)) {
        if (Array.isArray(c)) continue;
        c.removeFromParent();
      }
    },
  };
}

/**
 * Applique n'importe quelle pose biomécanique FolloWeight au squelette Tripo réel
 * (couvre 100 % des 49 archétypes pour les avatars Homme et Femme).
 */
export function applyEvaluatedPoseToTripoRig(
  rig: TripoRigHandle,
  pose: EvaluatedPose,
  archetype: MovementArchetypeId,
  phase01: number
): void {
  const j = pose.joints;
  const breathWave = Math.sin(phase01 * Math.PI * 2);

  // 1. Bassin + Colonne + Tête
  applySceneDelta(rig.bones.Hip, eulerDegToQuat(j.hips));
  applySceneDelta(
    rig.bones.Waist,
    eulerDegToQuat([j.spine[0] * 0.45, j.spine[1] * 0.45, j.spine[2] * 0.45])
  );
  applySceneDelta(
    rig.bones.Spine01,
    eulerDegToQuat([j.spine[0] * 0.55, j.spine[1] * 0.55, j.spine[2] * 0.55])
  );
  applySceneDelta(
    rig.bones.Spine02,
    eulerDegToQuat([j.chest[0] - 1.6 * breathWave, j.chest[1], j.chest[2]])
  );
  applySceneDelta(
    rig.bones.NeckTwist01,
    eulerDegToQuat([j.neck[0] * 0.35, j.neck[1] * 0.35, j.neck[2] * 0.35])
  );
  applySceneDelta(
    rig.bones.Head,
    eulerDegToQuat([j.neck[0] * 0.65, j.neck[1] * 0.65, j.neck[2] * 0.65])
  );

  // 2. Ceinture scapulaire (Clavicules dynamiques : cercles d'épaules expressifs + élévation au-dessus de la tête)
  if (archetype === "shoulder_rolls_breath") {
    const rollAngle = phase01 * Math.PI * 2;
    const shrugLift = (-Math.cos(rollAngle) * 0.5 + 0.5) * 16; // hausse 0..16°
    const shrugYaw = Math.sin(rollAngle) * 10; // roule avant/arrière
    applySceneDelta(rig.bones.L_Clavicle, eulerDegToQuat([0, shrugYaw, shrugLift]));
    applySceneDelta(rig.bones.R_Clavicle, eulerDegToQuat([0, -shrugYaw, -shrugLift]));
  } else {
    const overheadL = Math.max(0, Math.min(1, (-j.shoulderL[0] - 55) / 85));
    const overheadR = Math.max(0, Math.min(1, (-j.shoulderR[0] - 55) / 85));
    const abductL = Math.max(0, Math.min(1, (j.shoulderL[2] - 40) / 85));
    const abductR = Math.max(0, Math.min(1, (-j.shoulderR[2] - 40) / 85));
    applySceneDelta(
      rig.bones.L_Clavicle,
      eulerDegToQuat([0, 0, Math.max(overheadL, abductL) * 16])
    );
    applySceneDelta(
      rig.bones.R_Clavicle,
      eulerDegToQuat([0, 0, -Math.max(overheadR, abductR) * 16])
    );
  }

  // 3. Bras : passage A-pose -> (0, -1, 0) puis pose canonique + écartement naturel le long du corps
  const clearOutL =
    Math.abs(j.shoulderL[0]) < 28 && Math.abs(j.shoulderL[2]) < 14 ? 6 : 0;
  const clearOutR =
    Math.abs(j.shoulderR[0]) < 28 && Math.abs(j.shoulderR[2]) < 14 ? -6 : 0;
  const shoulderPoseL = eulerDegToQuat([
    j.shoulderL[0],
    j.shoulderL[1],
    j.shoulderL[2] + clearOutL,
  ]);
  const shoulderPoseR = eulerDegToQuat([
    j.shoulderR[0],
    j.shoulderR[1],
    j.shoulderR[2] + clearOutR,
  ]);

  applySceneDelta(rig.bones.L_Upperarm, shoulderPoseL.clone().multiply(rig.qToArmDownL));
  applySceneDelta(rig.bones.R_Upperarm, shoulderPoseR.clone().multiply(rig.qToArmDownR));

  const qInvArmDownL = rig.qToArmDownL.clone().invert();
  const qInvArmDownR = rig.qToArmDownR.clone().invert();
  applySceneDelta(
    rig.bones.L_Forearm,
    qInvArmDownL.clone().multiply(eulerDegToQuat(j.elbowL)).multiply(rig.qToForearmDownL)
  );
  applySceneDelta(
    rig.bones.R_Forearm,
    qInvArmDownR.clone().multiply(eulerDegToQuat(j.elbowR)).multiply(rig.qToForearmDownR)
  );

  // Poignets à plat sur sol ou mur pour planches & pompes
  const palmFlatMode =
    pose.groundMode === "prone_plank" ||
    pose.groundMode === "all_fours" ||
    archetype === "wall_pushup";
  const wristExtDeg: [number, number, number] = palmFlatMode ? [55, 0, 0] : [0, 0, 0];
  const qInvForearmL = rig.qToForearmDownL.clone().invert();
  const qInvForearmR = rig.qToForearmDownR.clone().invert();
  applySceneDelta(
    rig.bones.L_Hand,
    qInvForearmL.clone().multiply(eulerDegToQuat(wristExtDeg)).multiply(rig.qToForearmDownL)
  );
  applySceneDelta(
    rig.bones.R_Hand,
    qInvForearmR.clone().multiply(eulerDegToQuat(wristExtDeg)).multiply(rig.qToForearmDownR)
  );

  // 4. Jambes : cuisses -> genoux -> chevilles
  applySceneDelta(
    rig.bones.L_Thigh,
    eulerDegToQuat(j.hipL).multiply(rig.qToThighDownL)
  );
  applySceneDelta(
    rig.bones.R_Thigh,
    eulerDegToQuat(j.hipR).multiply(rig.qToThighDownR)
  );

  const qInvThighL = rig.qToThighDownL.clone().invert();
  const qInvThighR = rig.qToThighDownR.clone().invert();
  applySceneDelta(
    rig.bones.L_Calf,
    qInvThighL.clone().multiply(eulerDegToQuat(j.kneeL)).multiply(rig.qToCalfDownL)
  );
  applySceneDelta(
    rig.bones.R_Calf,
    qInvThighR.clone().multiply(eulerDegToQuat(j.kneeR)).multiply(rig.qToCalfDownR)
  );

  const qInvCalfL = rig.qToCalfDownL.clone().invert();
  const qInvCalfR = rig.qToCalfDownR.clone().invert();
  applySceneDelta(
    rig.bones.L_Foot,
    qInvCalfL.clone().multiply(eulerDegToQuat(j.ankleL)).multiply(rig.qToCalfDownL)
  );
  applySceneDelta(
    rig.bones.R_Foot,
    qInvCalfR.clone().multiply(eulerDegToQuat(j.ankleR)).multiply(rig.qToCalfDownR)
  );
}

/**
 * Met à jour les halos musculaires lumineux attachés aux os Tripo selon la phase d'effort.
 */
export function updateTripoMuscleBeacons(
  rig: TripoRigHandle,
  primaryMuscles: MuscleGroupId[],
  secondaryMuscles: MuscleGroupId[],
  contraction01: number
): void {
  for (const entry of rig.beacons) {
    const isPrimary = primaryMuscles.includes(entry.muscle);
    const isSecondary = !isPrimary && secondaryMuscles.includes(entry.muscle);
    if (!isPrimary && !isSecondary) {
      entry.mesh.visible = false;
      continue;
    }
    entry.mesh.visible = true;
    if (isPrimary) {
      entry.material.color.copy(PRIMARY_IDLE_COLOR).lerp(PRIMARY_PEAK_COLOR, contraction01);
      entry.material.opacity = 0.22 + contraction01 * 0.28;
    } else {
      entry.material.color.copy(SECONDARY_COLOR);
      entry.material.opacity = 0.14 + contraction01 * 0.12;
    }
  }
}
