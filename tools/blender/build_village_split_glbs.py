"""
Exports each individual piece of Batch 5's PROP_SET_VILLAGE as its own origin-centered,
grounded GLB in `public/assets/models/` so Hollowmere Island can place & GPU-instance
fences, wells, crates, barrels, benches, signposts, and bread stalls directly from the
exact approved Blender builders (zero geometry duplication!).
"""

from __future__ import annotations

import math
import os
import sys
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc
import build_batch5_glbs as b5

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"


def _export_single(name: str, seed: int, fn, needs_painted: bool = False, needs_metal: bool = False) -> None:
    bc.reset_scene()
    slots = [("matte", bc.create_vertex_color_material(f"{name}_Matte", 0.88, 0.02))]
    if needs_painted:
        slots.append(("painted", bc.create_vertex_color_material(f"{name}_Painted", 0.72, 0.04)))
    if needs_metal:
        slots.append(("metal", bc.create_vertex_color_material(f"{name}_Metal", 0.40, 0.45)))
    cb = b5.make_builder(name, seed=seed, slots=slots)
    fn(cb, 0.0, 0.0)
    cb.finalize_and_export(os.path.join(OUT_DIR, f"{name}.glb"), ground_to_zero=True)


def _export_well_articulated() -> None:
    """Exports PROP_WELL.glb with spinning windlass axle/crank, stretching rope, and bucket."""
    bc.reset_scene()
    matte_mat = bc.create_vertex_color_material("PROP_WELL_Matte", 0.88, 0.02)
    painted_mat = bc.create_vertex_color_material("PROP_WELL_Painted", 0.72, 0.04)
    metal_mat = bc.create_vertex_color_material("PROP_WELL_Metal", 0.40, 0.45)

    cb = b5.make_builder("PROP_WELL", seed=515, slots=[("matte", matte_mat), ("painted", painted_mat), ("metal", metal_mat)])
    # Static stone rim, water disk, posts, braces, pitched terracotta roof (no axle/rope/bucket)
    cb.cyl(0.68, 0.70, 0.86, 12, (0.0, 0.0, 0.43), b5.STONES[1], ao_base_z=0.0, ao_height=0.35, ao_strength=0.22)
    for i in range(10):
        a = (i / 10.0) * math.pi * 2.0
        cb.box((0.28, 0.44, 0.16), (math.cos(a) * 0.60, math.sin(a) * 0.60, 0.86), b5.STONES[i % len(b5.STONES)], rot=(0, 0, a), bevel=0.02)
    cb.cyl(0.50, 0.50, 0.04, 10, (0.0, 0.0, 0.78), b5.WELL_WATER, slot="painted")
    for sx in (-1.0, 1.0):
        px = sx * 0.66
        cb.box((0.125, 0.125, 1.38), (px, 0.0, 1.48), b5.WOOD_WARM, bevel=0.01)
        cb.box((0.085, 0.085, 0.52), (px - sx * 0.18, 0.0, 1.88), b5.WOOD_DARK, rot=(0, -sx * 0.72, 0))
    cb.box((1.62, 0.11, 0.11), (0.0, 0.0, 2.74), b5.WOOD_DARK)
    for sy in (-1.0, 1.0):
        cb.box((1.78, 0.96, 0.10), (0.0, sy * 0.36, 2.40), b5.TERRACOTTA[0], rot=(-sy * 0.68, 0, 0), slot="painted")
        for r in range(3):
            ry = sy * (0.18 + r * 0.25)
            rz = 2.66 - r * 0.20
            cb.box((1.84, 0.24, 0.055), (0.0, ry, rz), b5.TERRACOTTA[r % len(b5.TERRACOTTA)], rot=(-sy * 0.68, 0, 0), slot="painted")

    min_z = min(v.co.z for v in cb.bm.verts)
    well_obj = cb.to_object("PROP_WELL", ground_to_zero=True)

    # Spinning windlass drum + rope wrap + side iron crank
    wb = b5.make_builder("Spin_Windlass", seed=541, slots=[("matte", matte_mat), ("metal", metal_mat)])
    wb.cyl(0.085, 0.085, 1.24, 8, (0.0, 0.0, 1.48), b5.WOOD_WARM, rot=(0, math.pi * 0.5, 0))
    b5.add_rope_wrap(wb, (0.0, 0.0, 1.48), 0.095, 4, 0.020, b5.ROPE, segs=8, tilt_y=math.pi * 0.5)
    wb.box((0.03, 0.05, 0.28), (0.76, 0.0, 1.38), b5.IRON, slot="metal")
    wb.cyl(0.026, 0.026, 0.18, 6, (0.85, 0.0, 1.26), b5.IRON_DARK, rot=(0, math.pi * 0.5, 0), slot="metal")
    wb.shift_all(0.0, 0.0, -1.48)
    windlass_obj = wb.to_object("Spin_Windlass", location=(0.0, 0.0, 1.48 - min_z), parent=well_obj)

    # Vertical rope anchored at windlass bottom (scales Z cleanly as bucket lowers/lifts!)
    rb = b5.make_builder("Anim_BucketRope", seed=542, slots=[("matte", matte_mat)])
    rb.tube([(0.0, 0.0, 0.0), (0.0, 0.0, -0.32)], 0.014, 4, b5.ROPE)
    rope_obj = rb.to_object("Anim_BucketRope", location=(0.12, -0.05, 1.42 - min_z), parent=well_obj)

    # Wooden bucket + iron hoop hanging from rope end
    bb = b5.make_builder("Anim_Bucket", seed=543, slots=[("matte", matte_mat), ("metal", metal_mat)])
    bb.cyl(0.16, 0.125, 0.26, 9, (0.0, 0.0, -0.10), b5.WOOD_LIGHT)
    bb.cyl(0.155, 0.155, 0.028, 9, (0.0, 0.0, -0.01), b5.IRON_BLUE, slot="metal")
    bb.torus(0.145, 0.011, 10, 4, (0.0, 0.0, 0.02), b5.IRON, rot=(math.pi * 0.5, 0.0, 0.0), arc=math.pi, slot="metal")
    bucket_obj = bb.to_object("Anim_Bucket", location=(0.12, -0.05, 1.10 - min_z), parent=well_obj)

    # Bake DrawWater clip (5 s @ 30 fps = 150 frames): lower gently toward water & raise back up.
    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        windlass_obj,
        "DrawWater",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (75, (math.pi * 2.0, 0.0, 0.0)), (151, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        rope_obj,
        "DrawWater",
        {"scale": [(1, (1.0, 1.0, 1.0)), (75, (1.0, 1.0, 1.85)), (151, (1.0, 1.0, 1.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        bucket_obj,
        "DrawWater",
        {
            "location": [
                (1, (0.12, -0.05, 1.10 - min_z)),
                (75, (0.12, -0.05, 0.83 - min_z)),
                (151, (0.12, -0.05, 1.10 - min_z)),
            ],
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (38, (0.05, 0.0, 0.03)),
                (75, (0.0, 0.0, -0.04)),
                (112, (-0.04, 0.0, 0.02)),
                (151, (0.0, 0.0, 0.0)),
            ],
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        well_obj,
        [well_obj, windlass_obj, rope_obj, bucket_obj],
        os.path.join(OUT_DIR, "PROP_WELL.glb"),
        export_animations=True,
    )


def main() -> None:
    _export_single("PROP_FENCE", 511, b5.build_village_fence)
    _export_single("PROP_CRATE", 512, b5.build_village_crate, needs_metal=True)
    _export_single("PROP_BARREL", 513, b5.build_village_barrel, needs_metal=True)
    _export_single("PROP_BENCH", 514, b5.build_village_bench)
    _export_well_articulated()
    _export_single("PROP_SIGNPOST", 516, b5.build_village_signpost)
    _export_single("PROP_BREAD_STALL", 517, b5.build_village_bread_stall, needs_painted=True)


if __name__ == "__main__":
    main()
