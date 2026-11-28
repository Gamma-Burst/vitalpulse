"""
Nettoyage, normalisation et export GLB pour le coach 3D FolloWeight dans Blender 5.2.2 LTS.
Usage :
  "C:/Users/chris/tools/blender-5.2.2-windows-x64/blender.exe" --background --python-exit-code 1 \
    --python vitalpulse/scripts/3d/build-coach-glb.py -- \
    --input path/to/tripo-rigged-coach.glb \
    --output vitalpulse/public/models/coach/coach-master.glb \
    --height 1.72
"""

import argparse
import os
import sys
import bpy
import mathutils


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Chemin du GLB exporté depuis Tripo")
    parser.add_argument("--output", required=True, help="Chemin du GLB final optimisé pour Three.js")
    parser.add_argument("--height", type=float, default=1.72, help="Hauteur cible en mètres (défaut 1.72)")
    parser.add_argument("--max-tex", type=int, default=1024, help="Taille max des textures en px (défaut 1024)")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def compute_bounds(objs):
    mins = mathutils.Vector((1e9, 1e9, 1e9))
    maxs = mathutils.Vector((-1e9, -1e9, -1e9))
    has_verts = False
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            world_pt = obj.matrix_world @ mathutils.Vector(corner)
            mins.x = min(mins.x, world_pt.x)
            mins.y = min(mins.y, world_pt.y)
            mins.z = min(mins.z, world_pt.z)
            maxs.x = max(maxs.x, world_pt.x)
            maxs.y = max(maxs.y, world_pt.y)
            maxs.z = max(maxs.z, world_pt.z)
            has_verts = True
    return (mins, maxs) if has_verts else (None, None)


def main():
    args = parse_args()
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=args.input)

    root_empty = bpy.data.objects.new("FolloWeightCoachRoot", None)
    bpy.context.collection.objects.link(root_empty)

    top_objects = [o for o in bpy.context.scene.objects if o.parent is None and o != root_empty]
    for obj in top_objects:
        obj.parent = root_empty

    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mins, maxs = compute_bounds(meshes)
    if mins is not None and maxs is not None:
        current_height = max(0.01, maxs.z - mins.z)
        scale_factor = args.height / current_height
        root_empty.scale = (scale_factor, scale_factor, scale_factor)
        bpy.context.view_layer.update()

        mins_after, maxs_after = compute_bounds(meshes)
        if mins_after is not None:
            cx = (mins_after.x + maxs_after.x) * 0.5
            cy = (mins_after.y + maxs_after.y) * 0.5
            root_empty.location = (-cx, -cy, -mins_after.z)
            bpy.context.view_layer.update()

    # Cap des textures à 1024px pour garantir < 5 Mo sur mobile WebGL
    for img in bpy.data.images:
        if img.size[0] > args.max_tex or img.size[1] > args.max_tex:
            img.scale(min(img.size[0], args.max_tex), min(img.size[1], args.max_tex))

    total_tris = sum(len(m.data.polygons) for m in meshes)
    print(f"[FolloWeight 3D] Meshes={len(meshes)} Tris={total_tris} Actions={len(bpy.data.actions)}")

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format="GLB",
        export_animations=True,
        export_skins=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=False,
    )
    print(f"[FolloWeight 3D] Export OK -> {args.output}")


if __name__ == "__main__":
    main()
