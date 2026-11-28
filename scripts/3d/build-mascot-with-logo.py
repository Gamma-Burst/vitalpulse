"""
1. Optimise le logo 3D Tripo H3.1 sans fond -> vitalpulse/public/models/coach/fw-logo-3d.glb
2. Intègre le logo 3D Tripo directement sur le torse arrondi de la mascotte IA (zéro bloc/fond noir)
   avec matériau émissif pilotable `FW_ChestLogoMat` (rouge doux clignotant / vert émeraude)
   -> vitalpulse/public/models/coach/fw-mascot.glb

Usage :
  & "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 `
    --python "d:/node animaze/node_app/vitalpulse/scripts/3d/build-mascot-with-logo.py"
"""

import json
import math
from pathlib import Path
import bpy
from mathutils import Euler, Vector

ROOT_REPO = Path(r"d:\node animaze\node_app")
RAW_MASCOT_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-ai-mascot-v1/model.glb"
RAW_LOGO_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-logo-3d-v2/model.glb"

OUT_LOGO_GLB = ROOT_REPO / "vitalpulse/public/models/coach/fw-logo-3d.glb"
OUT_MASCOT_GLB = ROOT_REPO / "vitalpulse/public/models/coach/fw-mascot.glb"

QA_LOGO_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/logo"
QA_MASCOT_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/mascot"
QA_LOGO_DIR.mkdir(parents=True, exist_ok=True)
QA_MASCOT_DIR.mkdir(parents=True, exist_ok=True)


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


def boost_orm_roughness(min_roughness: float = 0.36):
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


def bbox_world(meshes):
    pts = [m.matrix_world @ Vector(v) for m in meshes for v in m.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def setup_qa_scene(res_x: int = 640, res_y: int = 640):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.07, 0.13, 1.0)
        bg.inputs[1].default_value = 1.0

    key_data = bpy.data.lights.new("QAKey", type="SUN")
    key_data.energy = 3.0
    key_obj = bpy.data.objects.new("QAKey", key_data)
    bpy.context.scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = Euler((math.radians(42), 0.0, math.radians(26)), "XYZ")

    fill_data = bpy.data.lights.new("QAFill", type="AREA")
    fill_data.energy = 110.0
    fill_obj = bpy.data.objects.new("QAFill", fill_data)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.location = (1.8, -2.2, 1.0)

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 50
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return scene, cam_obj


def decimate_object(obj, target_tris: int):
    obj.data.calc_loop_triangles()
    tris = len(obj.data.loop_triangles)
    if tris > target_tris:
        ratio = max(0.004, min(1.0, float(target_tris) / float(tris)))
        dec = obj.modifiers.new(name="WebDecimate", type="DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=dec.name)


def build_standalone_logo_glb():
    if not RAW_LOGO_GLB.exists():
        raise FileNotFoundError(f"Missing Tripo 3D logo GLB: {RAW_LOGO_GLB}")

    OUT_LOGO_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(RAW_LOGO_GLB))

    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.context.view_layer.update()
    x0, x1, y0, y1, z0, z1 = bbox_world(meshes)
    cx, cy, cz = 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)
    width = max(0.01, x1 - x0)
    scale_factor = 1.0 / width

    root = bpy.data.objects.new("FolloWeightLogo3DRoot", None)
    bpy.context.scene.collection.objects.link(root)
    for m in meshes:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
        m.location -= Vector((cx, cy, cz))
        m.parent = root
        decimate_object(m, 14000)

    root.scale = (scale_factor, scale_factor, scale_factor)
    bpy.context.view_layer.update()
    downscale_textures()
    boost_orm_roughness(0.32)

    scene, cam = setup_qa_scene(640, 400)
    loc = Vector((0.0, -1.65, 0.05))
    cam.location = loc
    cam.rotation_euler = (Vector((0.0, 0.0, 0.0)) - loc).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(QA_LOGO_DIR / "logo_front.png")
    bpy.ops.render.render(write_still=True)

    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for m in meshes:
        m.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_LOGO_GLB),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=False,
        export_image_format="JPEG",
        export_image_quality=86,
        export_yup=True,
    )

    total_tris = sum(len(m.data.loop_triangles) for m in meshes)
    return {
        "output": str(OUT_LOGO_GLB),
        "bytes": OUT_LOGO_GLB.stat().st_size,
        "triangles": total_tris,
    }


def make_emissive_logo_material():
    mat = bpy.data.materials.new(name="FW_ChestLogoMat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        # Bright clean satin emerald albedo + low metallic so red & green swaps stay rich and vivid
        bsdf.inputs["Base Color"].default_value = (0.12, 0.90, 0.56, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.06
        bsdf.inputs["Roughness"].default_value = 0.28
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (0.06, 0.80, 0.48, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.9
    return mat


def smooth_old_ecg_bump(mascot_meshes, mascot_root):
    """Aplanit proprement l'ancien petit relief ECG du torse pour que le nouveau logo FW 3D ressorte net sans aucun fond noir."""
    inv_mat = mascot_root.matrix_world.inverted()
    mw = mascot_root.matrix_world
    for m in mascot_meshes:
        m_inv = m.matrix_world.inverted()
        for v in m.data.vertices:
            wp = m.matrix_world @ v.co
            # Local normalized robot belly patch where the old tiny ECG line protruded
            if abs(wp.x) < 0.145 and -0.225 < wp.z < -0.008 and wp.y < -0.265:
                # Smooth ellipsoidal belly surface target (no abrupt step, pure green skin)
                wx_n = wp.x / 0.145
                wz_n = (wp.z + 0.115) / 0.110
                r2 = wx_n * wx_n + wz_n * wz_n
                if r2 < 1.0:
                    blend = (1.0 - r2) ** 1.15
                    smooth_y = -0.312 + 2.25 * (wp.x * wp.x) + 1.05 * ((wp.z + 0.095) ** 2)
                    if wp.y < smooth_y:
                        wp.y = wp.y * (1.0 - blend) + smooth_y * blend
                        v.co = m_inv @ wp
        m.data.update()
    bpy.context.view_layer.update()


def erase_old_chest_ecg_texture(mascot_meshes):
    """Efface proprement les anciens pixels blancs de l'ECG sur la texture du torse (sans aucune plaque noire)."""
    import numpy as np

    for m in mascot_meshes:
        mesh = m.data
        uv_layer = mesh.uv_layers.active
        if not uv_layer or not m.material_slots:
            continue
        mw = m.matrix_world
        # Find Base Color & Normal images used by mascot materials
        target_images = []
        normal_images = []
        for slot in m.material_slots:
            mat = slot.material
            if not mat or not mat.use_nodes:
                continue
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image and node.image.size[0] > 0:
                    iname = node.image.name.lower()
                    if "orm" in iname or "metallic" in iname or "roughness" in iname:
                        continue
                    is_norm = "norm" in iname or any(
                        lk.to_node.type == "NORMAL_MAP"
                        for out in node.outputs
                        for lk in out.links
                    )
                    if is_norm:
                        if node.image not in normal_images:
                            normal_images.append(node.image)
                    elif node.image not in target_images:
                        target_images.append(node.image)

        if not target_images:
            continue

        # Gather clean green belly UVs outside the ECG zone and chest ECG UVs inside
        clean_uvs = []
        ecg_tri_uvs = []
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            c = mw @ tri.center
            if c.y > -0.23:
                continue
            tri_uv = [tuple(uv_layer.data[li].uv) for li in tri.loops]
            if 0.145 < abs(c.x) < 0.195 and -0.195 < c.z < -0.045:
                for u, v in tri_uv:
                    clean_uvs.append((u, v))
            elif abs(c.x) < 0.132 and -0.210 < c.z < -0.025 and c.y < -0.280:
                ecg_tri_uvs.append(tri_uv)

        if not clean_uvs or not ecg_tri_uvs:
            continue

        for img in target_images:
            w, h = img.size[0], img.size[1]
            arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
            sample_rgb = []
            for u, v in clean_uvs:
                px = int(max(0, min(w - 1, round((u % 1.0) * (w - 1)))))
                py = int(max(0, min(h - 1, round((v % 1.0) * (h - 1)))))
                sample_rgb.append(arr[py, px, :3])
            clean_med = np.median(np.array(sample_rgb, dtype=np.float32), axis=0)
            clean_lum = float(0.299 * clean_med[0] + 0.587 * clean_med[1] + 0.114 * clean_med[2])

            mask_paint = np.zeros((h, w), dtype=bool)
            for tri_uv in ecg_tri_uvs:
                us = [(u % 1.0) * (w - 1) for u, _ in tri_uv]
                vs = [(v % 1.0) * (h - 1) for _, v in tri_uv]
                x0 = max(0, int(math.floor(min(us))) - 2)
                x1 = min(w - 1, int(math.ceil(max(us))) + 2)
                y0 = max(0, int(math.floor(min(vs))) - 2)
                y1 = min(h - 1, int(math.ceil(max(vs))) + 2)
                mask_paint[y0 : y1 + 1, x0 : x1 + 1] = True

            lum_map = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            pale_ecg = mask_paint & ((lum_map > clean_lum + 0.045) | (arr[:, :, 0] > clean_med[0] + 0.055))
            arr[pale_ecg, :3] = clean_med
            img.pixels[:] = arr.ravel().tolist()
            try:
                img.pack()
            except Exception:
                pass

        for nimg in normal_images:
            nw, nh = nimg.size[0], nimg.size[1]
            narr = np.array(nimg.pixels[:], dtype=np.float32).reshape((nh, nw, 4))
            for tri_uv in ecg_tri_uvs:
                us = [(u % 1.0) * (nw - 1) for u, _ in tri_uv]
                vs = [(v % 1.0) * (nh - 1) for _, v in tri_uv]
                x0 = max(0, int(math.floor(min(us))) - 2)
                x1 = min(nw - 1, int(math.ceil(max(us))) + 2)
                y0 = max(0, int(math.floor(min(vs))) - 2)
                y1 = min(nh - 1, int(math.ceil(max(vs))) + 2)
                narr[y0 : y1 + 1, x0 : x1 + 1, :3] = (0.5, 0.5, 1.0)
            nimg.pixels[:] = narr.ravel().tolist()
            try:
                nimg.pack()
            except Exception:
                pass


def attach_curved_3d_logo_to_mascot(mascot_meshes, mascot_root):
    # Remove any helper objects temporarily while raycasting against the mascot body only
    before_names = set(bpy.data.objects.keys())
    bpy.ops.import_scene.gltf(filepath=str(RAW_LOGO_GLB))
    new_objs = [bpy.data.objects[name] for name in bpy.data.objects.keys() if name not in before_names]

    logo_meshes = []
    for obj in list(new_objs):
        if obj.name.startswith("Icosphere") or obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)
        else:
            logo_meshes.append(obj)

    if not logo_meshes:
        raise RuntimeError("No mesh found when importing RAW_LOGO_GLB")

    # Join if multiple logo sub-meshes
    bpy.ops.object.select_all(action="DESELECT")
    for m in logo_meshes:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
        m.select_set(True)
    bpy.context.view_layer.objects.active = logo_meshes[0]
    if len(logo_meshes) > 1:
        bpy.ops.object.join()
    logo_obj = bpy.context.view_layer.objects.active
    logo_obj.name = "FW_ChestLogo3D"
    logo_obj.data.name = "FW_ChestLogo3DMesh"

    # Decimate cleanly so the chest emblem is detailed yet lightweight (~7,000 tris)
    decimate_object(logo_obj, 7000)

    # Center logo mesh in local space and apply exact chest dimensions
    bpy.context.view_layer.update()
    lx0, lx1, ly0, ly1, lz0, lz1 = bbox_world([logo_obj])
    lcx, lcy, lcz = 0.5 * (lx0 + lx1), 0.5 * (ly0 + ly1), 0.5 * (lz0 + lz1)
    l_width = max(0.01, lx1 - lx0)
    l_depth = max(0.01, ly1 - ly0)

    target_width = 0.345   # 72% of lower belly screen span so it covers the old ECG cleanly & stays bold
    xy_scale = target_width / l_width
    target_relief = 0.022  # 2.2 cm sculpted relief depth protruding forward from smoothed belly
    y_scale = target_relief / l_depth

    chest_z = -0.115  # Right across the front green belly covering the old ECG area

    # Raycast front surface profile against mascot meshes
    deps = bpy.context.evaluated_depsgraph_get()
    mascot_set = set(mascot_meshes)

    def sample_chest_y(x_val: float, z_val: float) -> float:
        # Clamp query x slightly inside torso front curve so far swoosh wingtips follow cylindrical falloff smoothly
        qx = max(-0.165, min(0.165, x_val))
        qz = max(-0.22, min(-0.01, z_val))
        hit, loc, _norm, _idx, hit_obj, _mat = bpy.context.scene.ray_cast(
            deps,
            Vector((qx, -1.5, qz)),
            Vector((0.0, 1.0, 0.0)),
        )
        if hit and hit_obj in mascot_set:
            y_hit = loc.y
        else:
            y_hit = -0.330 + 2.35 * (qx * qx)
        # Smooth lateral wrap beyond raycast core
        extra_x = abs(x_val) - abs(qx)
        if extra_x > 0.0:
            y_hit += 1.55 * (extra_x * extra_x) + 0.32 * extra_x
        return y_hit

    # Transform vertices directly into normalized mascot coordinates so mesh conforms to curved chest
    mesh_data = logo_obj.data
    for v in mesh_data.vertices:
        vx = (v.co.x - lcx) * xy_scale
        vz = chest_z + (v.co.z - lcz) * xy_scale
        # y normalized [0..1] where 0 is front-most tip (-Y) and 1 is back-most face (+Y)
        depth_from_back = max(0.0, (ly1 - v.co.y) * y_scale)
        chest_y = sample_chest_y(vx, vz)
        # Anchor cleanly while keeping full 3D logo faces proud of smoothed belly
        v.co.x = vx
        v.co.y = chest_y - 0.001 - depth_from_back
        v.co.z = vz

    mesh_data.update()
    logo_obj.location = (0.0, 0.0, 0.0)
    logo_obj.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    logo_obj.scale = (1.0, 1.0, 1.0)

    # Clear existing Tripo dark/green materials on the chest emblem and assign clean FW_ChestLogoMat
    logo_obj.data.materials.clear()
    chest_mat = make_emissive_logo_material()
    logo_obj.data.materials.append(chest_mat)

    # Attach as sibling under a unified root (compensate for mascot_root scale since vertices are in final 1.05m space)
    inv_scale = 1.0 / max(1e-6, mascot_root.scale.x)
    logo_obj.parent = mascot_root
    logo_obj.scale = (inv_scale, inv_scale, inv_scale)
    bpy.context.view_layer.update()
    return logo_obj, chest_mat


def build_mascot_with_chest_logo():
    if not RAW_MASCOT_GLB.exists():
        raise FileNotFoundError(f"Missing raw mascot GLB: {RAW_MASCOT_GLB}")

    OUT_MASCOT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(RAW_MASCOT_GLB))

    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    mascot_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.context.view_layer.update()
    x0, x1, y0, y1, z0, z1 = bbox_world(mascot_meshes)
    cx, cy, cz = 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)
    raw_h = max(0.01, z1 - z0)
    scale_factor = 1.05 / raw_h

    mascot_root = bpy.data.objects.new("FolloWeightMascotRoot", None)
    bpy.context.scene.collection.objects.link(mascot_root)
    for m in mascot_meshes:
        mw = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mw
        m.location -= Vector((cx, cy, cz))
        m.parent = mascot_root

    mascot_root.scale = (scale_factor, scale_factor, scale_factor)
    mascot_root.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    bpy.context.view_layer.update()

    # Decimate mascot body cleanly to ~16,500 tris, smooth old ECG bump, erase painted ECG line, then attach Tripo 3D chest logo
    for m in mascot_meshes:
        decimate_object(m, 16500)
    smooth_old_ecg_bump(mascot_meshes, mascot_root)
    erase_old_chest_ecg_texture(mascot_meshes)

    logo_obj, chest_mat = attach_curved_3d_logo_to_mascot(mascot_meshes, mascot_root)
    downscale_textures()
    boost_orm_roughness(0.36)

    # Render QA views (Emerald green + Red alert test)
    scene, cam = setup_qa_scene(640, 640)
    views = {
        "v2_front": Vector((0.0, -2.25, 0.02)),
        "v2_three_quarter": Vector((1.35, -1.75, 0.22)),
    }
    target = Vector((0.0, 0.0, -0.02))
    for name, loc in views.items():
        cam.location = loc
        cam.rotation_euler = (target - loc).normalized().to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(QA_MASCOT_DIR / f"mascot_{name}.png")
        bpy.ops.render.render(write_still=True)

    # Render temporary Red-Blink QA preview (before reverting to default emerald in exported GLB)
    bsdf = chest_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.96, 0.14, 0.14, 1.0)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (0.95, 0.16, 0.16, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 2.15
    cam.location = views["v2_front"]
    cam.rotation_euler = (target - views["v2_front"]).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(QA_MASCOT_DIR / "mascot_v2_red_test.png")
    bpy.ops.render.render(write_still=True)

    # Revert material to clean vibrant-emerald state before exporting production GLB
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.12, 0.90, 0.56, 1.0)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (0.06, 0.80, 0.48, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.9

    bpy.ops.object.select_all(action="DESELECT")
    mascot_root.select_set(True)
    for m in mascot_meshes:
        m.select_set(True)
    logo_obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_MASCOT_GLB),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=False,
        export_image_format="JPEG",
        export_image_quality=86,
        export_yup=True,
    )

    total_tris = 0
    for m in mascot_meshes + [logo_obj]:
        m.data.calc_loop_triangles()
        total_tris += len(m.data.loop_triangles)

    return {
        "output": str(OUT_MASCOT_GLB),
        "bytes": OUT_MASCOT_GLB.stat().st_size,
        "triangles": total_tris,
    }


def main():
    import sys

    mascot_only = "--mascot-only" in sys.argv
    logo_stats = None if mascot_only else build_standalone_logo_glb()
    mascot_stats = build_mascot_with_chest_logo()
    print("=== BUILD_MASCOT_WITH_LOGO_DONE ===")
    print(json.dumps({"logo_3d": logo_stats, "mascot": mascot_stats}, indent=2))


if __name__ == "__main__":
    main()
