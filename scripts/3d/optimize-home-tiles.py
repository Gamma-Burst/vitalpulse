"""Optimize and normalize the 6 Tripo Studio Home tile GLBs for fast Three.js Multi-View rendering
(centered at origin, normalized scale max_dim=1.55, <= 7500 tris, <= 512px textures, EEVEE QA previews).

Usage:
  & "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 `
    --python "d:/node animaze/node_app/vitalpulse/scripts/3d/optimize-home-tiles.py"
"""

import json
import math
import sys
from pathlib import Path
import bpy
from mathutils import Euler, Vector

ROOT_REPO = Path(r"d:\node animaze\node_app")
RAW_DIR = ROOT_REPO / "tools/tripo/runtime/home-tiles/raw"
OUT_DIR = ROOT_REPO / "vitalpulse/public/models/home"
QA_DIR = ROOT_REPO / "vitalpulse/scripts/3d/qa/home-tiles"

TILE_IDS = ["fasting", "hydration", "steps", "weight", "meals", "body", "fiber", "bank"]
MAX_TRIS_TARGET = 7000


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def downscale_and_pack_textures():
    for img in bpy.data.images:
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        is_data = any(k in img.name for k in ("ORM", "Metallic", "Roughness", "Normal"))
        target_max = 256 if is_data else 512
        w, h = img.size[0], img.size[1]
        if w > target_max or h > target_max:
            scale = target_max / float(max(w, h))
            img.scale(max(1, int(round(w * scale))), max(1, int(round(h * scale))))
        try:
            img.pack()
        except Exception:
            pass


def enhance_materials(min_roughness: float = 0.22):
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                if "Roughness" in node.inputs and not node.inputs["Roughness"].is_linked:
                    node.inputs["Roughness"].default_value = max(
                        min_roughness, float(node.inputs["Roughness"].default_value)
                    )


def decimate_mesh(obj, max_tris: int):
    bpy.context.view_layer.objects.active = obj
    mesh = obj.data
    tri_count = sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)
    if tri_count <= max_tris:
        return tri_count
    # Two-stage collapse when source mesh is ultra-dense (Tripo H3.5 ~5M tris)
    if tri_count > max_tris * 20:
        mod1 = obj.modifiers.new(name="HomeTilePreDecimate", type="DECIMATE")
        mod1.decimate_type = "COLLAPSE"
        mod1.ratio = 0.05
        bpy.ops.object.modifier_apply(modifier=mod1.name)
        tri_count = sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)
    if tri_count > max_tris:
        ratio = max(0.0005, min(0.95, float(max_tris) / float(tri_count)))
        mod2 = obj.modifiers.new(name="HomeTileDecimate", type="DECIMATE")
        mod2.decimate_type = "COLLAPSE"
        mod2.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod2.name)
    return sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)


def set_smooth_shading(meshes):
    for m in meshes:
        if m.type != "MESH" or not m.data:
            continue
        for poly in m.data.polygons:
            poly.use_smooth = True


def bbox_world(meshes):
    pts = [m.matrix_world @ Vector(v) for m in meshes for v in m.bound_box]
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def render_qa_preview(tile_id: str, out_png: Path, cam_loc=(0.65, -2.55, 0.45)):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 320
    scene.render.resolution_y = 320
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    for obj in list(scene.objects):
        if obj.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(obj, do_unlink=True)

    key_data = bpy.data.lights.new("QAKey", type="SUN")
    key_data.energy = 3.2
    key_obj = bpy.data.objects.new("QAKey", key_data)
    scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = Euler((math.radians(40), 0.0, math.radians(28)), "XYZ")

    fill_data = bpy.data.lights.new("QAFill", type="AREA")
    fill_data.energy = 95.0
    fill_obj = bpy.data.objects.new("QAFill", fill_data)
    scene.collection.objects.link(fill_obj)
    fill_obj.location = (cam_loc[0] * 1.4, cam_loc[1] * 0.85, 0.9)

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 48
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = cam_loc
    direction = Vector((0.0, 0.0, 0.0)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)


def process_tile(tile_id: str):
    raw_path = RAW_DIR / f"tile-{tile_id}.glb"
    if not raw_path.exists():
        raise FileNotFoundError(f"Missing raw GLB: {raw_path}")

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(raw_path))

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No meshes imported for {tile_id}")

    # Apply existing transforms before recentering
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Decimate proportionately across meshes
    total_before = sum(sum(max(1, len(p.vertices) - 2) for p in m.data.polygons) for m in meshes)
    total_after = 0
    for m in meshes:
        mesh_tris = sum(max(1, len(p.vertices) - 2) for p in m.data.polygons)
        share = max(600, int(round(MAX_TRIS_TARGET * (mesh_tris / max(1, total_before)))))
        total_after += decimate_mesh(m, share)

    set_smooth_shading(meshes)

    min_x, max_x, min_y, max_y, min_z, max_z = bbox_world(meshes)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    cz = (min_z + max_z) * 0.5
    max_dim = max(max_x - min_x, max_y - min_y, max_z - min_z, 1e-4)
    uniform_scale = 1.55 / max_dim

    for m in meshes:
        m.location.x = (m.location.x - cx) * uniform_scale
        m.location.y = (m.location.y - cy) * uniform_scale
        m.location.z = (m.location.z - cz) * uniform_scale
        m.scale = (
            m.scale.x * uniform_scale,
            m.scale.y * uniform_scale,
            m.scale.z * uniform_scale,
        )

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    downscale_and_pack_textures()
    enhance_materials(0.22)

    out_glb = OUT_DIR / f"tile-{tile_id}.glb"
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out_glb),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_image_format="JPEG",
        export_jpeg_quality=82,
    )

    qa_png = QA_DIR / f"tile-{tile_id}.png"
    qa_back_png = QA_DIR / f"tile-{tile_id}-back.png"
    QA_DIR.mkdir(parents=True, exist_ok=True)
    render_qa_preview(tile_id, qa_png, cam_loc=(0.65, -2.55, 0.45))
    render_qa_preview(tile_id, qa_back_png, cam_loc=(-0.75, 2.45, 0.45))

    return {
        "tileId": tile_id,
        "trisBefore": total_before,
        "trisAfter": total_after,
        "glbBytes": out_glb.stat().st_size,
        "outGlb": str(out_glb),
        "qaPng": str(qa_png),
        "qaBackPng": str(qa_back_png),
    }


def main():
    extra_args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    selected_ids = [t for t in TILE_IDS if not extra_args or t in extra_args]
    audit = []
    for tid in selected_ids:
        info = process_tile(tid)
        print(
            f"[HOME-3D] {tid}: {info['trisBefore']} -> {info['trisAfter']} tris | {info['glbBytes'] / 1024:.1f} KB"
        )
        audit.append(info)

    audit_path = QA_DIR / "audit.json"
    audit_path.write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(f"Saved audit to {audit_path}")


if __name__ == "__main__":
    main()
