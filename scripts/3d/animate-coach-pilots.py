"""
Crée les 3 animations pilotes en boucle fluide (30 fps) sur le squelette Tripo réel
dans Blender 5.2.2 LTS et exporte un GLB unique optimisé <= 5 Mo pour Three.js :
  - shoulder_rolls_breath (132 frames = 4.4s)
  - chair_sit_to_stand    (108 frames = 3.6s)
  - wall_pushup           ( 96 frames = 3.2s)

Usage :
  "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 \
    --python "d:/node animaze/node_app/vitalpulse/scripts/3d/animate-coach-pilots.py"
"""

import json
import math
import os
from pathlib import Path
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT_REPO = Path(r"d:\node animaze\node_app")
INPUT_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-coach-v1-rig/model.glb"
OUTPUT_GLB = ROOT_REPO / "vitalpulse/public/models/coach/coach-master.glb"
QA_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/pilots"
QA_DIR.mkdir(parents=True, exist_ok=True)

FPS = 30


def smooth01(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def ease_bell(t: float) -> float:
    return 0.5 - 0.5 * math.cos(2.0 * math.pi * max(0.0, min(1.0, t)))


def rot_bone_armature(arm_obj, bone_name: str, rot_quat_armature: Quaternion):
    """Applique une rotation définie dans l'espace local de l'Armature au PoseBone."""
    pbone = arm_obj.pose.bones.get(bone_name)
    if pbone is None:
        return
    pbone.rotation_mode = "QUATERNION"
    q_rest = pbone.bone.matrix_local.to_3x3().to_quaternion()
    pbone.rotation_quaternion = q_rest.inverted() @ rot_quat_armature @ q_rest


def set_root_height_offset(arm_obj, dz_armature: float, dx_armature: float = 0.0, dy_armature: float = 0.0):
    """Déplace le bassin (Hip) en gardant les coordonnées Armature (X=avant, Y=gauche, Z=haut)."""
    hip = arm_obj.pose.bones.get("Hip")
    if hip is None:
        return
    mat_rest = hip.bone.matrix_local.to_3x3()
    delta_world = Vector((dx_armature, dy_armature, dz_armature))
    hip.location = mat_rest.inverted() @ delta_world


def q_axis(axis_xyz, deg: float) -> Quaternion:
    return Quaternion(Vector(axis_xyz).normalized(), math.radians(deg))


def compose_quats(*quats: Quaternion) -> Quaternion:
    res = Quaternion((1.0, 0.0, 0.0, 0.0))
    for q in quats:
        res = q @ res
    return res


def clear_all_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        pb.location = Vector((0.0, 0.0, 0.0))
        pb.scale = Vector((1.0, 1.0, 1.0))


def ground_pose_feet_z0(arm_obj, mesh_obj):
    """Mesure le min Z de la géométrie évaluée dans l'espace racine et retourne le décalage vertical."""
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_mesh = mesh_obj.evaluated_get(deps)
    # Bounding box en espace Armature (avant rotation scène)
    inv_arm = arm_obj.matrix_world.inverted()
    zs = []
    for v in eval_mesh.bound_box:
        pt_local_arm = inv_arm @ (eval_mesh.matrix_world @ Vector(v))
        zs.append(pt_local_arm.z)
    return min(zs) if zs else 0.0


def pose_shoulder_rolls(arm_obj, phase01: float, rest_min_z: float):
    clear_all_pose(arm_obj)
    angle = phase01 * 2.0 * math.pi
    roll_y = math.sin(angle)           # avant/arrière (-1..+1)
    roll_z = -math.cos(angle) * 0.5 + 0.5  # élévation épaules (0..1)
    breath = 0.5 - 0.5 * math.cos(angle)

    # Respiration thoracique douce
    rot_bone_armature(arm_obj, "Spine01", q_axis((0, 1, 0), -2.5 * breath))
    rot_bone_armature(arm_obj, "Spine02", q_axis((0, 1, 0), -4.0 * breath))
    rot_bone_armature(arm_obj, "Head", q_axis((0, 1, 0), 2.5 * breath))

    # Clavicule hausse & recule en cercle bien lisible pour l'utilisateur
    clav_lift = -2.0 + 18.0 * roll_z
    clav_back = -10.0 * roll_y
    rot_bone_armature(arm_obj, "L_Clavicle", compose_quats(q_axis((1, 0, 0), clav_lift), q_axis((0, 0, 1), clav_back)))
    rot_bone_armature(arm_obj, "R_Clavicle", compose_quats(q_axis((1, 0, 0), -clav_lift), q_axis((0, 0, 1), -clav_back)))

    # Bras détendus le long du corps + rotation circulaire des épaules bien visible
    arm_pitch_fwd = 15.0 * roll_y
    arm_down = 77.0 - 6.0 * roll_z
    rot_bone_armature(
        arm_obj,
        "L_Upperarm",
        compose_quats(q_axis((1, 0, 0), -arm_down), q_axis((0, 0, 1), -arm_pitch_fwd)),
    )
    rot_bone_armature(
        arm_obj,
        "R_Upperarm",
        compose_quats(q_axis((1, 0, 0), arm_down), q_axis((0, 0, 1), arm_pitch_fwd)),
    )
    # Coude légèrement fléchi pour un port naturel
    rot_bone_armature(arm_obj, "L_Forearm", q_axis((0, 0, 1), -14.0))
    rot_bone_armature(arm_obj, "R_Forearm", q_axis((0, 0, 1), 14.0))
    set_root_height_offset(arm_obj, -rest_min_z)


def pose_chair_sit_to_stand(arm_obj, phase01: float, rest_min_z: float):
    clear_all_pose(arm_obj)
    # Descente contrôlée -> courte pause assise -> remontée tonique
    if phase01 < 0.42:
        t = smooth01(phase01 / 0.42)
    elif phase01 < 0.56:
        t = 1.0
    else:
        t = 1.0 - smooth01((phase01 - 0.56) / 0.44)

    # Flexion hanches & genoux en gardant les pieds ancrés au sol
    # Modèle articulé 1.0 unit ≈ ~0.88m en coordonnées natives Armature :
    # L_Thigh len ~ 0.24, L_Calf len ~ 0.25 -> descente max ≈ 0.22 en unité Armature
    thigh_fwd = 82.0 * t
    calf_back = 86.0 * t
    ankle_compensate = (thigh_fwd - calf_back) * 0.5 + 8.0 * t
    torso_lean = 18.0 * t

    # Bassin descend et recule légèrement vers la chaise
    # Approximation exacte de la cinématique verticale jambe : L1*(1 - cos(th)) + L2*(1 - cos(calf-th))
    drop_z = -0.205 * t
    back_x = -0.08 * t
    set_root_height_offset(arm_obj, drop_z - rest_min_z, dx_armature=back_x)
    rot_bone_armature(arm_obj, "Hip", q_axis((0, 1, 0), 8.0 * t))

    rot_bone_armature(arm_obj, "Waist", q_axis((0, 1, 0), torso_lean * 0.45))
    rot_bone_armature(arm_obj, "Spine01", q_axis((0, 1, 0), torso_lean * 0.35))
    rot_bone_armature(arm_obj, "Spine02", q_axis((0, 1, 0), torso_lean * 0.2))
    rot_bone_armature(arm_obj, "Head", q_axis((0, 1, 0), -torso_lean * 0.65))

    # Jambes (L/R symétriques : -Y fléchit vers l'avant, +Y fléchit le genou vers l'arrière)
    rot_bone_armature(arm_obj, "L_Thigh", q_axis((0, 1, 0), -thigh_fwd))
    rot_bone_armature(arm_obj, "R_Thigh", q_axis((0, 1, 0), -thigh_fwd))
    rot_bone_armature(arm_obj, "L_Calf", q_axis((0, 1, 0), calf_back))
    rot_bone_armature(arm_obj, "R_Calf", q_axis((0, 1, 0), calf_back))
    rot_bone_armature(arm_obj, "L_Foot", q_axis((0, 1, 0), -4.0 * t + ankle_compensate))
    rot_bone_armature(arm_obj, "R_Foot", q_axis((0, 1, 0), -4.0 * t + ankle_compensate))

    # Bras : le long du corps debout -> montent devant à l'horizontale pour l'équilibre assis
    down_deg = 74.0 * (1.0 - t) + 12.0 * t
    fwd_yaw = -78.0 * t
    rot_bone_armature(
        arm_obj,
        "L_Upperarm",
        compose_quats(q_axis((1, 0, 0), -down_deg), q_axis((0, 0, 1), fwd_yaw)),
    )
    rot_bone_armature(
        arm_obj,
        "R_Upperarm",
        compose_quats(q_axis((1, 0, 0), down_deg), q_axis((0, 0, 1), -fwd_yaw)),
    )
    rot_bone_armature(arm_obj, "L_Forearm", q_axis((0, 0, 1), -12.0 - 10.0 * t))
    rot_bone_armature(arm_obj, "R_Forearm", q_axis((0, 0, 1), 12.0 + 10.0 * t))


def pose_wall_pushup(arm_obj, phase01: float, rest_min_z: float):
    clear_all_pose(arm_obj)
    # 0 = bras tendus appui mur ; 0.5 = poitrine proche du mur (coudes fléchis) ; 1.0 = retour
    p = ease_bell(phase01)

    # Corps incliné vers l'avant (mur en +X) depuis les chevilles — rapprochement franc du mur à p=1
    body_lean = 17.0 + 17.0 * p
    set_root_height_offset(arm_obj, -0.02 - 0.045 * p - rest_min_z, dx_armature=0.10 * p)
    rot_bone_armature(arm_obj, "Hip", q_axis((0, 1, 0), body_lean))
    rot_bone_armature(arm_obj, "L_Foot", q_axis((0, 1, 0), -body_lean * 0.8))
    rot_bone_armature(arm_obj, "R_Foot", q_axis((0, 1, 0), -body_lean * 0.8))
    rot_bone_armature(arm_obj, "Head", q_axis((0, 1, 0), -body_lean * 0.45))

    # Bras tendus vers le mur (+X) puis coudes fléchis à 85° pour garder les mains fixes sur le mur
    elbow_bend = 10.0 + 84.0 * p
    arm_outward_flare = 78.0 - 52.0 * p
    rot_bone_armature(
        arm_obj,
        "L_Upperarm",
        compose_quats(q_axis((0, 0, 1), -arm_outward_flare), q_axis((0, 1, 0), -6.0)),
    )
    rot_bone_armature(
        arm_obj,
        "R_Upperarm",
        compose_quats(q_axis((0, 0, 1), arm_outward_flare), q_axis((0, 1, 0), -6.0)),
    )
    rot_bone_armature(arm_obj, "L_Forearm", q_axis((0, 0, 1), -elbow_bend))
    rot_bone_armature(arm_obj, "R_Forearm", q_axis((0, 0, 1), elbow_bend))
    rot_bone_armature(arm_obj, "L_Hand", q_axis((0, 1, 0), -65.0))
    rot_bone_armature(arm_obj, "R_Hand", q_axis((0, 1, 0), -65.0))


def build_action(arm_obj, mesh_obj, name: str, frame_count: int, pose_fn, rest_min_z: float):
    act = bpy.data.actions.new(name=name)
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act

    key_bones = [
        "Hip",
        "Waist",
        "Spine01",
        "Spine02",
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
    ]

    for bn in key_bones:
        pb = arm_obj.pose.bones.get(bn)
        if pb is not None:
            pb.rotation_mode = "QUATERNION"

    step = 3
    sample_frames = list(range(1, frame_count, step))
    if sample_frames[-1] != frame_count:
        sample_frames.append(frame_count)

    for f in sample_frames:
        t = (f - 1) / max(1, frame_count - 1)
        pose_fn(arm_obj, t, rest_min_z)
        for bn in key_bones:
            pb = arm_obj.pose.bones.get(bn)
            if pb is None:
                continue
            pb.keyframe_insert(data_path="rotation_quaternion", frame=f)
            if bn == "Hip":
                pb.keyframe_insert(data_path="location", frame=f)

    # Exporter chaque Action directement via glTF export_animation_mode='ACTIONS' (fiable sous Blender 5.2)
    act.use_fake_user = True
    arm_obj.animation_data.action = None
    return act


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(INPUT_GLB))

    # Supprimer l'Icosphere parasite ajoutée par l'auto-rig Tripo
    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    arm_obj = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh_obj = next(o for o in bpy.data.objects if o.type == "MESH")

    # Vérifier le min Z du mesh en pose neutre pour le poser proprement au sol
    clear_all_pose(arm_obj)
    rest_min_z = ground_pose_feet_z0(arm_obj, mesh_obj)

    # Normaliser la taille (1.72 m) et tourner le personnage (-90° Z) pour que +X Tripo devienne -Y Blender (= +Z face caméra Three.js)
    bpy.context.view_layer.update()
    pts = [mesh_obj.matrix_world @ Vector(v) for v in mesh_obj.bound_box]
    raw_h = max(0.01, max(p.z for p in pts) - min(p.z for p in pts))
    scale_factor = 1.72 / raw_h

    stage_root = bpy.data.objects.new("FolloWeightCoachRoot", None)
    bpy.context.scene.collection.objects.link(stage_root)
    arm_obj.parent = stage_root
    stage_root.scale = (scale_factor, scale_factor, scale_factor)
    stage_root.rotation_euler = Euler((0.0, 0.0, -math.pi / 2.0), "XYZ")

    # Réduire les textures > 1024px (1024 pour Albedo/Normal, 512 pour ORM) pour rester < 5 Mo
    for img in bpy.data.images:
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        target_max = 512 if "ORM" in img.name else 1024
        if img.size[0] > target_max or img.size[1] > target_max:
            img.scale(min(img.size[0], target_max), min(img.size[1], target_max))

    # Nettoyer d'éventuelles anciennes pistes NLA / actions
    if arm_obj.animation_data:
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)
        arm_obj.animation_data.action = None
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)

    # Rendu textile plus mat/naturel (réduire brillance plastique ORM sur le t-shirt)
    for img in bpy.data.images:
        if "ORM" in img.name and len(img.pixels) > 0:
            pixels = list(img.pixels)
            for i in range(1, len(pixels), 4):
                pixels[i] = max(0.58, min(1.0, pixels[i] * 1.35))
            img.pixels.foreach_set(pixels)
            img.update()

    for mat in bpy.data.materials:
        if mat.use_nodes and mat.node_tree:
            for node in mat.node_tree.nodes:
                if node.type == "BSDF_PRINCIPLED":
                    spec_in = node.inputs.get("Specular IOR Level")
                    if spec_in is not None:
                        spec_in.default_value = 0.25

    bpy.context.scene.render.fps = FPS

    clips = [
        ("shoulder_rolls_breath", 132, pose_shoulder_rolls),
        ("chair_sit_to_stand", 108, pose_chair_sit_to_stand),
        ("wall_pushup", 96, pose_wall_pushup),
    ]
    actions_by_name = {}
    for clip_name, frames, fn in clips:
        act = build_action(arm_obj, mesh_obj, clip_name, frames, fn, rest_min_z)
        actions_by_name[clip_name] = (act, frames)

    # Activer une action de base pour l'exporteur ACTIONS (qui exporte toutes les Actions du Rig)
    arm_obj.animation_data.action = actions_by_name["shoulder_rolls_breath"][0]

    OUTPUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT_GLB),
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_apply=False,
    )
    glb_bytes = OUTPUT_GLB.stat().st_size

    # Rendus visuels QA : assigner directement chaque Action et son Action Slot sur arm_obj
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 16
    scene.render.resolution_x = 420
    scene.render.resolution_y = 520
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.04, 0.07, 0.11, 1.0)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.65

    def add_light(name, loc, energy):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = 2.0
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = Vector(loc)
        lo.rotation_euler = (Vector((0, 0, 0.9)) - lo.location).to_track_quat("-Z", "Y").to_euler()

    add_light("Key", (1.8, -2.6, 2.6), 240)
    add_light("Fill", (-1.8, -2.0, 1.8), 110)
    add_light("Rim", (0.2, 2.2, 2.2), 180)

    cam_d = bpy.data.cameras.new("QACam")
    cam_d.lens = 42
    cam_o = bpy.data.objects.new("QACam", cam_d)
    scene.collection.objects.link(cam_o)
    scene.camera = cam_o

    cam_angles = {
        "shoulder_rolls_breath": (0.25, -2.95, 1.05),   # Face
        "chair_sit_to_stand": (1.85, -2.35, 1.0),       # 3/4
        "wall_pushup": (2.95, -0.35, 1.02),             # Profil
    }

    rendered = []
    for clip_name, (act, total_frames) in actions_by_name.items():
        arm_obj.animation_data.action = act
        if hasattr(arm_obj.animation_data, "action_slot") and getattr(act, "slots", None):
            if len(act.slots) > 0:
                arm_obj.animation_data.action_slot = act.slots[0]
        cx, cy, cz = cam_angles[clip_name]
        cam_o.location = Vector((cx, cy, cz))
        cam_o.rotation_euler = (Vector((0.0, 0.0, 0.9)) - cam_o.location).to_track_quat("-Z", "Y").to_euler()
        for step_idx, frac in enumerate([0.0, 0.25, 0.5, 0.75]):
            f = max(1, int(round(1 + frac * (total_frames - 1))))
            scene.frame_set(f)
            bpy.context.view_layer.update()
            out_png = QA_DIR / f"{clip_name}_{step_idx}.png"
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            rendered.append(str(out_png))

    summary = {
        "outputGlb": str(OUTPUT_GLB),
        "glbBytes": glb_bytes,
        "glbMb": round(glb_bytes / (1024 * 1024), 2),
        "triangles": len(mesh_obj.data.loop_triangles),
        "clips": {k: v[1] for k, v in actions_by_name.items()},
        "renderedCount": len(rendered),
    }
    (QA_DIR / "build-summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("=== COACH_GLB_BUILT ===", json.dumps(summary))


if __name__ == "__main__":
    main()
