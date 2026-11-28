"""
Normalise le coach Homme Tripo et riggue + normalise le coach Femme Tripo dans Blender 5.2.2 LTS,
puis exporte deux GLB légers en pose A de référence (zéro keyframe embarquée, animation temps réel Three.js) :
  - vitalpulse/public/models/coach/coach-male.glb   (taille normalisée 1.72 m)
  - vitalpulse/public/models/coach/coach-female.glb (taille normalisée 1.66 m)

Génère aussi 3 rendus QA pour le coach Femme (face, 3/4, squat+curl déformé) dans vitalpulse/scripts/3d/qa/female/.

Usage :
  & "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 `
    --python "d:/node animaze/node_app/vitalpulse/scripts/3d/normalize-coach-avatars.py"
"""

import json
import math
from pathlib import Path
import bpy
from mathutils import Euler, Quaternion, Vector

ROOT_REPO = Path(r"d:\node animaze\node_app")
MALE_RIG_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-coach-v1-rig/model.glb"
FEMALE_RAW_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-coach-female-v1/model.glb"
MALE_OUT_GLB = ROOT_REPO / "vitalpulse/public/models/coach/coach-male.glb"
FEMALE_OUT_GLB = ROOT_REPO / "vitalpulse/public/models/coach/coach-female.glb"
QA_FEMALE_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/female"
QA_FEMALE_DIR.mkdir(parents=True, exist_ok=True)


def remove_icospheres():
    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)


def clear_actions_and_nla(arm_obj):
    if arm_obj.animation_data:
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)
        arm_obj.animation_data.action = None
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)


def boost_orm_roughness(min_roughness: float = 0.58):
    for img in bpy.data.images:
        if "ORM" not in img.name and "Metallic" not in img.name and "Roughness" not in img.name:
            continue
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        pixels = list(img.pixels[:])
        for i in range(1, len(pixels), 4):
            if pixels[i] < min_roughness:
                pixels[i] = min_roughness
        img.pixels[:] = pixels
        try:
            img.pack()
        except Exception:
            pass


def downscale_textures():
    for img in bpy.data.images:
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        target_max = 512 if ("ORM" in img.name or "Metallic" in img.name or "Roughness" in img.name) else 1024
        if img.size[0] > target_max or img.size[1] > target_max:
            w, h = img.size[0], img.size[1]
            scale = target_max / float(max(w, h))
            img.scale(max(1, int(round(w * scale))), max(1, int(round(h * scale))))
            try:
                img.pack()
            except Exception:
                pass


def bbox_world(meshes):
    pts = []
    for m in meshes:
        pts.extend([m.matrix_world @ Vector(v) for v in m.bound_box])
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return (
        min(xs), max(xs),
        min(ys), max(ys),
        min(zs), max(zs),
    )


def apply_all_transforms(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[-1]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def clear_all_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        pb.location = Vector((0.0, 0.0, 0.0))
        pb.scale = Vector((1.0, 1.0, 1.0))


def rot_bone_armature(arm_obj, bone_name: str, q_arm: Quaternion):
    pb = arm_obj.pose.bones.get(bone_name)
    if pb is None:
        return
    pb.rotation_mode = "QUATERNION"
    q_rest = pb.bone.matrix_local.to_3x3().to_quaternion()
    pb.rotation_quaternion = q_rest.inverted() @ q_arm @ q_rest


def q_axis(axis_xyz, deg: float) -> Quaternion:
    return Quaternion(Vector(axis_xyz).normalized(), math.radians(deg))


def measure_skin_coverage(mesh_obj) -> float:
    total = len(mesh_obj.data.vertices)
    if total == 0:
        return 0.0
    weighted = sum(1 for v in mesh_obj.data.vertices if len(v.groups) > 0)
    return weighted / float(total)


def setup_qa_scene():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 760
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.07, 0.13, 1.0)
        bg.inputs[1].default_value = 1.0

    key_data = bpy.data.lights.new("QAKey", type="SUN")
    key_data.energy = 3.2
    key_obj = bpy.data.objects.new("QAKey", key_data)
    bpy.context.scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = Euler((math.radians(48), 0.0, math.radians(32)), "XYZ")

    fill_data = bpy.data.lights.new("QAFill", type="AREA")
    fill_data.energy = 120.0
    fill_obj = bpy.data.objects.new("QAFill", fill_data)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.location = (2.2, -2.2, 1.6)

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 48
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def render_cam(scene, cam_obj, loc: Vector, out_png: Path):
    target = Vector((0.0, 0.0, 0.85))
    cam_obj.location = loc
    direction = (target - loc).normalized()
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)


def normalize_and_export(stage_root, arm_obj, meshes, target_height_m: float, out_path: Path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    stage_root.select_set(True)
    arm_obj.select_set(True)
    for m in meshes:
        m.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_skins=True,
        export_animations=False,
        export_image_format="JPEG",
        export_image_quality=86,
        export_yup=True,
    )

    total_tris = 0
    for m in meshes:
        m.data.calc_loop_triangles()
        total_tris += len(m.data.loop_triangles)

    return {
        "output": str(out_path),
        "bytes": out_path.stat().st_size,
        "triangles": total_tris,
        "bones": len(arm_obj.data.bones),
    }


def process_male() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(MALE_RIG_GLB))
    remove_icospheres()
    arm_obj = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    clear_actions_and_nla(arm_obj)
    clear_all_pose(arm_obj)

    bpy.context.view_layer.update()
    _, _, _, _, min_z, max_z = bbox_world(meshes)
    raw_h = max(0.01, max_z - min_z)
    scale_factor = 1.72 / raw_h

    stage_root = bpy.data.objects.new("FolloWeightCoachRoot", None)
    bpy.context.scene.collection.objects.link(stage_root)
    arm_obj.parent = stage_root
    for m in meshes:
        if m.parent != arm_obj and m.parent != stage_root:
            m.parent = stage_root

    stage_root.scale = (scale_factor, scale_factor, scale_factor)
    stage_root.rotation_euler = Euler((0.0, 0.0, -math.pi / 2.0), "XYZ")
    stage_root.location = Vector((0.0, 0.0, -min_z * scale_factor))
    bpy.context.view_layer.update()

    downscale_textures()
    boost_orm_roughness(0.58)

    res = normalize_and_export(stage_root, arm_obj, meshes, 1.72, MALE_OUT_GLB)
    res["id"] = "male"
    return res


def process_female() -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Importer le squelette & mesh de référence Homme riggé
    bpy.ops.import_scene.gltf(filepath=str(MALE_RIG_GLB))
    remove_icospheres()
    male_arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    male_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    clear_actions_and_nla(male_arm)
    clear_all_pose(male_arm)
    existing_objs = set(bpy.data.objects)

    # 2. Importer le mesh Femme généré par Tripo H3.1
    bpy.ops.import_scene.gltf(filepath=str(FEMALE_RAW_GLB))
    female_meshes = [o for o in bpy.data.objects if o not in existing_objs and o.type == "MESH"]
    if not female_meshes:
        raise RuntimeError("No female mesh imported from FEMALE_RAW_GLB")
    female_mesh = female_meshes[0]

    # Déparenter puis appliquer les transforms monde des 2 modèles avant recalage
    for m in male_meshes:
        mat_w = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mat_w
    for m in female_meshes:
        mat_w = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mat_w

    apply_all_transforms([male_arm] + male_meshes + female_meshes)
    bpy.context.view_layer.update()

    # 3. Aligner le squelette & mesh Homme sur la boîte englobante exacte du modèle Femme
    mx0, mx1, my0, my1, mz0, mz1 = bbox_world(male_meshes)
    fx0, fx1, fy0, fy1, fz0, fz1 = bbox_world(female_meshes)

    m_cx = 0.5 * (mx0 + mx1)
    m_cy = 0.5 * (my0 + my1)
    f_cx = 0.5 * (fx0 + fx1)
    f_cy = 0.5 * (fy0 + fy1)

    sx = max(0.2, (fx1 - fx0) / max(0.01, mx1 - mx0))
    sy = max(0.2, (fy1 - fy0) / max(0.01, my1 - my0))
    sz = max(0.2, (fz1 - fz0) / max(0.01, mz1 - mz0))

    # Recentrer le mesh Femme sur l'origine XY avec pieds à z=0
    female_mesh.location = Vector((-f_cx, -f_cy, -fz0))
    male_arm.location = Vector((-m_cx * sx, -m_cy * sy, -mz0 * sz))
    male_arm.scale = Vector((sx, sy, sz))
    for m in male_meshes:
        m.location = Vector((-m_cx * sx, -m_cy * sy, -mz0 * sz))
        m.scale = Vector((sx, sy, sz))

    apply_all_transforms([male_arm] + male_meshes + female_meshes)
    bpy.context.view_layer.update()

    # Nettoyer modificateurs existants sur female_mesh
    for mod in list(female_mesh.modifiers):
        female_mesh.modifiers.remove(mod)
    female_mesh.vertex_groups.clear()

    # 4. Tenter d'abord ARMATURE_AUTO (Heat Weighting), sinon fallback DATA_TRANSFER depuis MaleRefMesh
    skin_method = "ARMATURE_AUTO"
    try:
        bpy.ops.object.select_all(action="DESELECT")
        female_mesh.select_set(True)
        male_arm.select_set(True)
        bpy.context.view_layer.objects.active = male_arm
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
        coverage = measure_skin_coverage(female_mesh)
    except Exception:
        coverage = 0.0

    if coverage < 0.95:
        skin_method = f"DATA_TRANSFER (auto_cov={coverage:.2f})"
        female_mesh.parent = None
        for mod in list(female_mesh.modifiers):
            female_mesh.modifiers.remove(mod)
        female_mesh.vertex_groups.clear()

        ref_mesh = male_meshes[0]
        dt_mod = female_mesh.modifiers.new(name="TripoWeightTransfer", type="DATA_TRANSFER")
        dt_mod.object = ref_mesh
        dt_mod.use_vert_data = True
        dt_mod.data_types_verts = {"VGROUP_WEIGHTS"}
        dt_mod.vert_mapping = "POLYINTERP_NEAREST"
        dt_mod.layers_vgroup_select_src = "ALL"
        dt_mod.layers_vgroup_select_dst = "NAME"

        bpy.ops.object.select_all(action="DESELECT")
        female_mesh.select_set(True)
        bpy.context.view_layer.objects.active = female_mesh
        bpy.ops.object.datalayout_transfer(modifier=dt_mod.name)
        bpy.ops.object.modifier_apply(modifier=dt_mod.name)

        # Parenter proprement au squelette sans écraser les groupes transférés
        female_mesh.parent = male_arm
        arm_mod = female_mesh.modifiers.new(name="Armature", type="ARMATURE")
        arm_mod.object = male_arm
        coverage = measure_skin_coverage(female_mesh)

    # Limiter à 4 influences glTF max et normaliser
    bpy.ops.object.select_all(action="DESELECT")
    female_mesh.select_set(True)
    bpy.context.view_layer.objects.active = female_mesh
    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    try:
        bpy.ops.object.vertex_group_limit_total(limit=4)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")

    # Supprimer les meshes Homme de référence
    for m in male_meshes:
        bpy.data.objects.remove(m, do_unlink=True)

    # 5. Normaliser taille 1.66 m, orientation -90° Z (+X -> -Y = +Z glTF), pieds à Z=0
    bpy.context.view_layer.update()
    _, _, _, _, min_z, max_z = bbox_world([female_mesh])
    raw_h = max(0.01, max_z - min_z)
    scale_factor = 1.66 / raw_h

    stage_root = bpy.data.objects.new("FolloWeightCoachRoot", None)
    bpy.context.scene.collection.objects.link(stage_root)
    male_arm.parent = stage_root
    stage_root.scale = (scale_factor, scale_factor, scale_factor)
    stage_root.rotation_euler = Euler((0.0, 0.0, -math.pi / 2.0), "XYZ")
    stage_root.location = Vector((0.0, 0.0, -min_z * scale_factor))
    bpy.context.view_layer.update()

    downscale_textures()
    boost_orm_roughness(0.58)

    # 6. Rendus QA (face, 3/4, puis test flexion squat + curl pour vérifier la déformation)
    scene, cam_obj = setup_qa_scene()
    render_cam(scene, cam_obj, Vector((0.0, -3.0, 0.92)), QA_FEMALE_DIR / "female_front.png")
    render_cam(scene, cam_obj, Vector((1.65, -2.4, 1.05)), QA_FEMALE_DIR / "female_three_quarter.png")

    # Pose test squat + curl (vérifie la propreté des coudes/genoux/épaules avant export pose A)
    rot_bone_armature(male_arm, "L_Upperarm", q_axis((1, 0, 0), -72))
    rot_bone_armature(male_arm, "R_Upperarm", q_axis((1, 0, 0), 72))
    rot_bone_armature(male_arm, "L_Forearm", q_axis((0, 0, 1), -85))
    rot_bone_armature(male_arm, "R_Forearm", q_axis((0, 0, 1), 85))
    rot_bone_armature(male_arm, "L_Thigh", q_axis((0, 1, 0), -58))
    rot_bone_armature(male_arm, "R_Thigh", q_axis((0, 1, 0), -58))
    rot_bone_armature(male_arm, "L_Calf", q_axis((0, 1, 0), 65))
    rot_bone_armature(male_arm, "R_Calf", q_axis((0, 1, 0), 65))
    bpy.context.view_layer.update()
    render_cam(scene, cam_obj, Vector((1.7, -2.35, 1.0)), QA_FEMALE_DIR / "female_squat_curl_qa.png")

    # Revenir proprement en pose A de référence avant export
    clear_all_pose(male_arm)
    bpy.context.view_layer.update()

    res = normalize_and_export(stage_root, male_arm, [female_mesh], 1.66, FEMALE_OUT_GLB)
    res["id"] = "female"
    res["skin_method"] = skin_method
    res["weight_coverage"] = round(coverage, 4)
    return res


def main():
    summary = [process_male(), process_female()]
    print("=== NORMALIZE_COACH_AVATARS_DONE ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
