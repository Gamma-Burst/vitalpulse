"""
Normalise, centre, oriente face caméra et optimise la mascotte IA FolloWeight (Tripo H3.1)
dans Blender 5.2.2 LTS -> vitalpulse/public/models/coach/fw-mascot.glb

Usage :
  & "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 `
    --python "d:/node animaze/node_app/vitalpulse/scripts/3d/normalize-mascot.py"
"""

import json
import math
from pathlib import Path
import bpy
from mathutils import Euler, Vector

ROOT_REPO = Path(r"d:\node animaze\node_app")
RAW_GLB = ROOT_REPO / "tools/tripo/runtime/followeight-ai-mascot-v1/model.glb"
OUT_GLB = ROOT_REPO / "vitalpulse/public/models/coach/fw-mascot.glb"
QA_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/mascot"
QA_DIR.mkdir(parents=True, exist_ok=True)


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
    pts = []
    for m in meshes:
        pts.extend([m.matrix_world @ Vector(v) for v in m.bound_box])
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def render_qa_views():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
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
    key_obj.rotation_euler = Euler((math.radians(45), 0.0, math.radians(28)), "XYZ")

    fill_data = bpy.data.lights.new("QAFill", type="AREA")
    fill_data.energy = 110.0
    fill_obj = bpy.data.objects.new("QAFill", fill_data)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.location = (2.0, -2.2, 1.2)

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 50
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    views = {
        "front": Vector((0.0, -2.35, 0.05)),
        "three_quarter": Vector((1.45, -1.85, 0.25)),
        "back": Vector((0.0, 2.35, 0.05)),
    }
    target = Vector((0.0, 0.0, 0.0))
    for name, loc in views.items():
        cam_obj.location = loc
        direction = (target - loc).normalized()
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(QA_DIR / f"mascot_{name}.png")
        bpy.ops.render.render(write_still=True)


def main():
    if not RAW_GLB.exists():
        raise FileNotFoundError(f"Missing raw mascot GLB: {RAW_GLB}")

    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(RAW_GLB))

    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No mesh found in mascot GLB")

    bpy.context.view_layer.update()
    x0, x1, y0, y1, z0, z1 = bbox_world(meshes)
    cx = 0.5 * (x0 + x1)
    cy = 0.5 * (y0 + y1)
    cz = 0.5 * (z0 + z1)
    raw_h = max(0.01, z1 - z0)
    scale_factor = 1.05 / raw_h

    # Tripo Studio exporte déjà face caméra (-Y Blender = +Z Three.js/glTF) : garder 0° sur Z
    stage_root = bpy.data.objects.new("FolloWeightMascotRoot", None)
    bpy.context.scene.collection.objects.link(stage_root)
    for m in meshes:
        mat_w = m.matrix_world.copy()
        m.parent = None
        m.matrix_world = mat_w
        m.location -= Vector((cx, cy, cz))
        m.parent = stage_root

    stage_root.scale = (scale_factor, scale_factor, scale_factor)
    stage_root.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    bpy.context.view_layer.update()

    # Décimation propre si le maillage Ultra dépasse 22 000 triangles (cible web/mobile fluide <= 1.5 Mo)
    for m in meshes:
        m.data.calc_loop_triangles()
        tris = len(m.data.loop_triangles)
        if tris > 22000:
            ratio = max(0.008, min(1.0, 22000.0 / float(tris)))
            dec = m.modifiers.new(name="MobileDecimate", type="DECIMATE")
            dec.decimate_type = "COLLAPSE"
            dec.ratio = ratio
            bpy.context.view_layer.objects.active = m
            bpy.ops.object.modifier_apply(modifier=dec.name)

    downscale_textures()
    boost_orm_roughness(0.36)
    render_qa_views()

    bpy.ops.object.select_all(action="DESELECT")
    stage_root.select_set(True)
    for m in meshes:
        m.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=False,
        export_image_format="JPEG",
        export_image_quality=86,
        export_yup=True,
    )

    total_tris = 0
    for m in meshes:
        m.data.calc_loop_triangles()
        total_tris += len(m.data.loop_triangles)

    print("=== NORMALIZE_MASCOT_DONE ===")
    print(
        json.dumps(
            {
                "output": str(OUT_GLB),
                "bytes": OUT_GLB.stat().st_size,
                "triangles": total_tris,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
