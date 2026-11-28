import json
import sys
import bpy

model_path = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=model_path)

rigs = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

out = {
    "meshes": [],
    "rigs": [],
    "actions": [a.name for a in bpy.data.actions],
}

for m in meshes:
    m.data.calc_loop_triangles()
    out["meshes"].append({
        "name": m.name,
        "verts": len(m.data.vertices),
        "tris": len(m.data.loop_triangles),
        "mats": [s.material.name for s in m.material_slots if s.material],
    })

for rig in rigs:
    bones = []
    for b in rig.data.bones:
        hw = rig.matrix_world @ b.head_local
        tw = rig.matrix_world @ b.tail_local
        bones.append({
            "name": b.name,
            "parent": b.parent.name if b.parent else None,
            "head": [round(hw.x, 4), round(hw.y, 4), round(hw.z, 4)],
            "tail": [round(tw.x, 4), round(tw.y, 4), round(tw.z, 4)],
        })
    out["rigs"].append({"name": rig.name, "bones": bones})

print("=== RIG_INSPECT_JSON_START ===")
print(json.dumps(out, indent=2))
print("=== RIG_INSPECT_JSON_END ===")
