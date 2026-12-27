"""
Builds ALL 4 Batch 2 assets as clean, manifold, 360°-flawless Blender 5.3.1 GLBs
matching every structural detail of their reference turnaround sheets:
  - public/assets/models/BLD_COTTAGE.glb  (3D_cottage_game_asset_46a45411.png)
  - public/assets/models/BLD_BAKERY.glb   (Bakery_cottage_game_asset_1046da15.png)
  - public/assets/models/STRUCT_PIER.glb  (Weathered_plank_pier_on_posts_e95b02dd.png)
  - public/assets/models/PROP_ROWBOAT.glb (Small_wooden_rowboat_with_oars_3b1b6cfa.png)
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

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"

STONES = [0x8A897F, 0x9C988C, 0x7A7B73, 0xA8A192, 0x6E706A]
SLATES = [0x4B6274, 0x5A7387, 0x3F5363, 0x657E92]
CLAYS = [0xBA6542, 0xC8734A, 0xA45334, 0xD28258]
PLASTER = 0xE5DCC5
PLASTER_WARM = 0xE7D6B8
TIMBER = 0x7B5335
TIMBER_DARK = 0x563923
TIMBER_LIGHT = 0xA4764B
WOOD_WEATHERED = 0x8C6E4D
WOOD_DARK = 0x6B5035
IRON = 0x3B4047
BRASS = 0xC99B48
GLASS = 0x485E6B
ROPE = 0xBCA071
MOSS = 0x617B47
GLOW = 0xFF9F28


def add_window_glow_material(cb: bc.CraftBuilder, prefix: str) -> None:
    mat = bpy.data.materials.new(name=f"{prefix}_WindowGlow")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = bc.srgb_to_linear(0x3B4F5E)
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Metallic"].default_value = 0.12
    bsdf.inputs["Emission Color"].default_value = bc.srgb_to_linear(0xFFB347)
    bsdf.inputs["Emission Strength"].default_value = 0.08
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    cb.add_mat("window_glow", mat)


def build_cottage() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_COTTAGE", seed=201)
    add_window_glow_material(cb, "BLD_COTTAGE")

    w, d, wall_h = 5.0, 5.4, 2.8
    plinth_h = 0.72
    eave_z = plinth_h + wall_h

    # Solid inner foundation core + staggered real stone plinth blocks.
    cb.box((w + 0.16, d + 0.16, plinth_h), (0, 0, plinth_h * 0.5), STONES[2], ao_base_z=0, ao_height=0.4, ao_strength=0.28)
    bc.add_stone_course_ring(cb, w, d, 0.0, plinth_h, STONES, skip_front_door_w=1.35)

    # Cream plaster body + triangular gable end walls.
    cb.box((w, d, wall_h), (0, 0, plinth_h + wall_h * 0.5), PLASTER, jitter=0.03, ao_base_z=plinth_h, ao_height=0.9, ao_strength=0.14)
    # Recessed weathered stone blocks peeking through plaster (kept clear of window frames).
    plaster_stones = [
        (-1.45, -d * 0.5 - 0.01, 2.75), (1.72, -d * 0.5 - 0.01, 2.68), (-0.9, -d * 0.5 - 0.01, 3.05),
        (w * 0.5 + 0.01, -1.55, 1.55), (w * 0.5 + 0.01, 1.55, 2.35),
        (-w * 0.5 - 0.01, 1.15, 1.6), (0.95, d * 0.5 + 0.01, 2.4), (-1.45, d * 0.5 + 0.01, 1.45),
    ]
    for sx, sy, sz in plaster_stones:
        is_x = abs(sy) > d * 0.49
        size = (0.55, 0.09, 0.28) if is_x else (0.09, 0.55, 0.28)
        cb.box(size, (sx, sy, sz), cb.rng.choice([0xCBC0AA, 0xB8AD98]), bevel=0.02, jitter=0.04)

    peak_rise = 2.85
    gable_profile = [(-w * 0.5, eave_z - 0.05), (w * 0.5, eave_z - 0.05), (0.0, eave_z + peak_rise)]
    for sy in (-1.0, 1.0):
        cb.prism_xz(gable_profile, 0.22, sy * (d * 0.5 - 0.1), PLASTER, jitter=0.03)

    # Heavy corner timber posts + horizontal eaves/tie beams + curved storybook knee braces!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box((0.28, 0.28, wall_h + 0.12), (sx * (w * 0.5 + 0.03), sy * (d * 0.5 + 0.03), plinth_h + wall_h * 0.5), TIMBER, bevel=0.03)
        # Side eaves beam tucked below outer roof slope.
        cb.box((0.2, d + 0.18, 0.22), (sx * (w * 0.5 + 0.02), 0, eave_z - 0.52), TIMBER, bevel=0.02)
        # Side diagonal curved braces
        for sy in (-1.0, 1.0):
            bc.add_curved_brace(
                cb,
                (sx * (w * 0.5 + 0.08), sy * (d * 0.5 - 0.1), eave_z - 0.85),
                (sx * (w * 0.5 + 0.08), sy * (d * 0.5 - 0.45), eave_z - 0.28),
                (sx * (w * 0.5 + 0.08), sy * (d * 0.5 - 0.95), eave_z - 0.1),
                0.08,
                TIMBER,
            )

    for sy in (-1.0, 1.0):
        cb.box((w + 0.36, 0.24, 0.26), (0, sy * (d * 0.5 + 0.06), eave_z - 0.05), TIMBER, bevel=0.025)
        # Sweeping front/back gable curved arch braces framing the attic window!
        for sx in (-1.0, 1.0):
            bc.add_curved_brace(
                cb,
                (sx * (w * 0.5 - 0.05), sy * (d * 0.5 + 0.06), eave_z - 0.05),
                (sx * 1.15, sy * (d * 0.5 + 0.06), eave_z + 0.38),
                (sx * 0.58, sy * (d * 0.5 + 0.06), eave_z + 1.25),
                0.085,
                TIMBER,
            )
            bc.add_curved_brace(
                cb,
                (sx * (w * 0.5), sy * (d * 0.5 + 0.05), eave_z - 0.82),
                (sx * (w * 0.5 - 0.22), sy * (d * 0.5 + 0.05), eave_z - 0.26),
                (sx * (w * 0.5 - 0.72), sy * (d * 0.5 + 0.05), eave_z - 0.08),
                0.075,
                TIMBER,
            )

    # Iconic gently sagging storybook slate-blue shingle roof!
    bc.add_storybook_shingle_roof(
        cb, w, d, eave_z, peak_rise, overhang_x=0.62, overhang_y=0.55,
        shingle_colors=SLATES, trim_color=TIMBER_DARK, sag=0.22, rows=7, cols=9,
    )

    # Front round timber gable attic window (-Y front!)
    rw_y = -d * 0.5 - 0.06
    cb.cyl(0.46, 0.46, 0.1, 16, (0, rw_y + 0.04, eave_z + 1.18), GLASS, rot=(math.pi * 0.5, 0, 0), slot="window_glow")
    cb.torus(0.48, 0.09, 16, 8, (0, rw_y - 0.02, eave_z + 1.18), TIMBER, rot=(math.pi * 0.5, 0, 0))
    cb.box((0.08, 0.12, 0.94), (0, rw_y - 0.02, eave_z + 1.18), TIMBER, bevel=0.015)
    cb.box((0.94, 0.12, 0.08), (0, rw_y - 0.02, eave_z + 1.18), TIMBER, bevel=0.015)

    # Recessed wooden plank front door moved to articulated Door_Front child below!
    dy = -d * 0.5
    # Two-stepped stone landing
    cb.box((1.65, 0.65, 0.22), (0, dy - 0.34, 0.11), STONES[0], bevel=0.03)
    cb.box((1.42, 0.44, 0.24), (0, dy - 0.22, 0.34), STONES[1], bevel=0.03)
    # Dark interior doorway backing set cleanly behind door planks + heavy door frame
    cb.box((1.18, 0.06, 1.94), (0, dy + 0.14, 1.40), 0x1D2226)
    cb.box((1.42, 0.22, 0.18), (0, dy - 0.06, 2.38), TIMBER, bevel=0.02)
    for sx in (-0.66, 0.66):
        cb.box((0.18, 0.22, 1.98), (sx, dy - 0.06, 1.44), TIMBER, bevel=0.02)

    # Framed 4-pane mullioned windows (2 front, 1 each side, 1 back) using night-lit window_glow slot.
    bc.add_mullion_window(cb, 0.88, 0.96, (-1.62, dy - 0.02, 1.65), 0.0, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.88, 0.96, (1.62, dy - 0.02, 1.65), 0.0, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.92, 0.96, (w * 0.5 + 0.02, 0.0, 1.7), math.pi * 0.5, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.92, 0.96, (-w * 0.5 - 0.02, 0.0, 1.7), -math.pi * 0.5, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.96, 0.98, (0.0, d * 0.5 + 0.02, 1.7), math.pi, TIMBER, GLASS, "window_glow")

    # Tall cobblestone chimney rising on left slope (-X, +Y).
    cx, cy = -1.78, 0.85
    for ci in range(7):
        t = ci / 6.0
        cw = 1.05 - t * 0.16
        cb.box((cw, cw, 0.62), (cx, cy, 4.1 + ci * 0.52), cb.rng.choice(STONES), bevel=0.05, jitter=0.06)
    cb.box((1.16, 1.16, 0.28), (cx, cy, 7.62), STONES[1], bevel=0.04)
    cb.box((0.96, 0.96, 0.22), (cx, cy, 7.82), STONES[4], bevel=0.03)

    import bpy
    min_z = min(v.co.z for v in cb.bm.verts)
    cot_obj = cb.to_object("BLD_COTTAGE", ground_to_zero=True)

    db = bc.CraftBuilder("Door_Front", seed=211)
    db.materials = list(cb.materials)
    db.mat_slots = dict(cb.mat_slots)
    for pi in range(5):
        px = -0.46 + pi * 0.23
        db.box((0.215, 0.12, 1.88), (px, dy + 0.02, 1.4), TIMBER_LIGHT if pi % 2 == 0 else TIMBER, bevel=0.012)
    for hz in (1.92, 0.96):
        db.box((0.68, 0.05, 0.09), (-0.22, dy - 0.06, hz), IRON, slot="metal", bevel=0.01)
    db.torus(0.085, 0.02, 10, 6, (0.34, dy - 0.08, 1.38), IRON, rot=(math.pi * 0.5, 0, 0), slot="metal")
    db.shift_all(0.57, -(dy + 0.02), -1.40)
    door_obj = db.to_object("Door_Front", location=(-0.57, dy + 0.02, 1.40 - min_z), parent=cot_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        door_obj,
        "DoorOpen",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (35, (0.0, 0.0, -1.45)), (85, (0.0, 0.0, -1.45)), (120, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.export_assembly(cot_obj, [cot_obj, door_obj], os.path.join(OUT_DIR, "BLD_COTTAGE.glb"), export_animations=True)


def build_bakery() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_BAKERY", seed=202)
    add_window_glow_material(cb, "BLD_BAKERY")

    w, d, wall_h = 5.4, 5.4, 2.95
    plinth_h = 0.68
    eave_z = plinth_h + wall_h

    # Stone foundation plinth + individual rounded blocks
    cb.box((w + 0.16, d + 0.16, plinth_h), (0, 0, plinth_h * 0.5), STONES[2], ao_base_z=0, ao_height=0.4, ao_strength=0.28)
    bc.add_stone_course_ring(cb, w, d, 0.0, plinth_h, STONES, skip_front_door_w=1.2)

    # Warm cream plaster walls + gable triangles
    cb.box((w, d, wall_h), (0, 0, plinth_h + wall_h * 0.5), PLASTER_WARM, jitter=0.03, ao_base_z=plinth_h, ao_height=0.9, ao_strength=0.14)
    peak_rise = 2.95
    gable_profile = [(-w * 0.5, eave_z - 0.05), (w * 0.5, eave_z - 0.05), (0.0, eave_z + peak_rise)]
    for sy in (-1.0, 1.0):
        cb.prism_xz(gable_profile, 0.22, sy * (d * 0.5 - 0.1), PLASTER_WARM, jitter=0.03)

    # Heavy corner timbers & gable framing + curved knee braces
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box((0.28, 0.28, wall_h + 0.12), (sx * (w * 0.5 + 0.03), sy * (d * 0.5 + 0.03), plinth_h + wall_h * 0.5), TIMBER, bevel=0.03)
        cb.box((0.2, d + 0.18, 0.22), (sx * (w * 0.5 + 0.02), 0, eave_z - 0.52), TIMBER, bevel=0.02)
    for sy in (-1.0, 1.0):
        cb.box((w + 0.36, 0.24, 0.26), (0, sy * (d * 0.5 + 0.06), eave_z - 0.05), TIMBER, bevel=0.025)
        for sx in (-1.0, 1.0):
            bc.add_curved_brace(
                cb,
                (sx * (w * 0.5 - 0.15), sy * (d * 0.5 + 0.06), eave_z - 0.02),
                (sx * 1.12, sy * (d * 0.5 + 0.06), eave_z + 0.42),
                (sx * 0.58, sy * (d * 0.5 + 0.06), eave_z + 1.4),
                0.08,
                TIMBER,
            )

    # Storybook sagging terracotta tile roof
    bc.add_storybook_shingle_roof(
        cb, w, d, eave_z, peak_rise, overhang_x=0.62, overhang_y=0.55,
        shingle_colors=CLAYS, trim_color=TIMBER_DARK, sag=0.2, rows=7, cols=9,
    )

    # Left stone chimney with twin terracotta pots
    cx, cy = -1.85, 0.85
    for ci in range(6):
        cw = 1.02 - ci * 0.03
        cb.box((cw, cw, 0.62), (cx, cy, 4.3 + ci * 0.52), cb.rng.choice(STONES), bevel=0.05)
    cb.box((1.12, 1.12, 0.24), (cx, cy, 7.38), STONES[0], bevel=0.04)
    for px in (-0.22, 0.22):
        cb.cyl(0.11, 0.14, 0.42, 8, (cx + px, cy, 7.7), CLAYS[0], slot="painted")

    # Striped curved storefront awning across front (-Y)
    dy = -d * 0.5
    awning_colors = [0xCA644B, 0xF1E8D5, 0x569693]
    stripes = 10
    aw_w = w - 0.35
    sw = aw_w / stripes
    for i in range(stripes):
        sx = -aw_w * 0.5 + sw * (i + 0.5)
        col = awning_colors[i % 3]
        cb.box((sw + 0.01, 1.25, 0.12), (sx, dy - 0.58, 2.75), col, rot=(0.45, 0, 0), slot="painted", bevel=0.02)
        # Scalloped valance flap hanging down
        cb.box((sw - 0.02, 0.08, 0.22), (sx, dy - 1.14, 2.38), col, slot="painted", bevel=0.02)

    # Wide bread display window (-X side of front) with wooden shelves & golden loaves!
    wx = -0.95
    cb.box((2.65, 0.12, 1.55), (wx, dy + 0.04, 1.58), 0x3E2C1E, jitter=0.02)
    cb.box((2.78, 0.2, 0.14), (wx, dy - 0.06, 2.36), TIMBER, bevel=0.02)
    cb.box((2.78, 0.26, 0.16), (wx, dy - 0.09, 0.8), TIMBER, bevel=0.02)
    for sx in (wx - 1.34, wx + 1.34):
        cb.box((0.14, 0.18, 1.62), (sx, dy - 0.05, 1.58), TIMBER, bevel=0.02)
    # 3 shelves of bread loaves & round boules
    for sh_z in (1.02, 1.48, 1.92):
        cb.box((2.58, 0.24, 0.06), (wx, dy - 0.03, sh_z - 0.08), TIMBER_LIGHT)
        for li in range(4):
            lx = wx - 0.9 + li * 0.6
            cb.sphere(0.18, (lx, dy - 0.04, sh_z + 0.05), 0xD99749 if (li + int(sh_z * 2)) % 2 == 0 else 0xC47C38, scale=(1.25, 0.8, 0.72), subdiv=1, jitter=0.06)

    # Warm paneled wooden front door + upper window + hanging door lantern moved to articulated children!
    dx = 1.48
    cb.box((1.06, 0.06, 1.94), (dx, dy + 0.14, 1.28), 0x1D2226)
    cb.box((1.28, 0.18, 0.14), (dx, dy - 0.05, 2.28), TIMBER, bevel=0.02)
    for sx in (dx - 0.56, dx + 0.56):
        cb.box((0.15, 0.18, 1.96), (sx, dy - 0.05, 1.3), TIMBER, bevel=0.02)
    cb.box((1.36, 0.52, 0.2), (dx, dy - 0.25, 0.1), STONES[0], bevel=0.03)
    # Lantern wall bracket arm (lantern body itself swings from tip!)
    cb.box((0.36, 0.06, 0.06), (2.28, dy - 0.18, 2.15), IRON, slot="metal")

    # Upper gable 4-pane window + wooden flower box with colorful blossoms!
    bc.add_mullion_window(cb, 0.92, 0.92, (0, dy - 0.02, eave_z + 1.15), 0.0, TIMBER, GLASS, "window_glow")
    cb.box((1.22, 0.34, 0.28), (0, dy - 0.18, eave_z + 0.58), TIMBER, bevel=0.02)
    for fi in range(6):
        fx = -0.45 + fi * 0.18
        cb.sphere(0.11, (fx, dy - 0.2, eave_z + 0.78), MOSS, scale=(1.1, 0.85, 0.75), jitter=0.08)
        fcol = [0xF0C954, 0xF0ECE0, 0xD97D87][fi % 3]
        cb.sphere(0.075, (fx, dy - 0.28, eave_z + 0.86), fcol)

    # Left-side wrought-iron bracket (hanging wooden sign swings cleanly below!)
    cb.box((0.88, 0.07, 0.07), (-w * 0.5 - 0.42, dy + 0.35, 2.82), IRON, slot="metal")
    bc.add_curved_brace(
        cb,
        (-w * 0.5 - 0.02, dy + 0.35, 2.45),
        (-w * 0.5 - 0.25, dy + 0.35, 2.75),
        (-w * 0.5 - 0.55, dy + 0.35, 2.82),
        0.028,
        IRON,
    )

    # Side & rear windows
    bc.add_mullion_window(cb, 0.92, 0.96, (w * 0.5 + 0.02, -1.1, 1.72), math.pi * 0.5, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.92, 0.96, (-w * 0.5 - 0.02, 0.6, 1.72), -math.pi * 0.5, TIMBER, GLASS, "window_glow")
    bc.add_mullion_window(cb, 0.95, 0.95, (0.0, d * 0.5 + 0.02, 1.72), math.pi, TIMBER, GLASS, "window_glow")

    # Attached domed brick bread oven annex (+X right side) with radiating arch bricks & firewood!
    ox, oy = w * 0.5 + 1.05, 0.85
    cb.box((2.15, 2.35, 1.2), (ox, oy, 0.6), STONES[0], bevel=0.05)
    # Dark recessed lower log alcove stuffed with firewood logs
    cb.box((0.88, 1.05, 0.68), (ox + 0.72, oy, 0.42), 0x261C18)
    for r in range(3):
        for li in range(3 - r):
            lz = 0.2 + r * 0.16
            ly = oy - 0.24 + li * 0.2 + r * 0.1
            cb.cyl(0.085, 0.085, 0.78, 6, (ox + 0.85, ly, lz), TIMBER_LIGHT if (r + li) % 2 == 0 else TIMBER, rot=(0, math.pi * 0.5, 0))
    # Stone hearth ledge
    cb.box((2.28, 2.5, 0.22), (ox, oy, 1.28), STONES[1], bevel=0.04)
    # Domed brick oven shell built from staggered rounded brick sphere + radiating front arch!
    cb.sphere(1.06, (ox - 0.05, oy, 1.48), CLAYS[2], scale=(1.02, 1.05, 1.18), subdiv=2, slot="painted", jitter=0.07)
    cb.box((0.68, 0.82, 0.62), (ox + 0.84, oy, 1.75), 0x1F1815)  # firebox opening
    for bi in range(7):
        a = -math.pi * 0.45 + (bi / 6.0) * math.pi * 0.9
        cb.box((0.28, 0.24, 0.22), (ox + 0.9, oy + math.sin(a) * 0.52, 1.72 + math.cos(a) * 0.52), cb.rng.choice(CLAYS), rot=(a, 0, 0), slot="painted", bevel=0.03)
    # Stone chimney flue rising out of oven dome
    for ci in range(4):
        cb.box((0.68, 0.68, 0.52), (ox - 0.05, oy, 2.72 + ci * 0.46), cb.rng.choice(STONES), bevel=0.04)
    cb.box((0.86, 0.86, 0.2), (ox - 0.05, oy, 4.58), STONES[1], bevel=0.03)

    # Stacked firewood rack right beside oven against +X wall
    for rx in (-0.36, 0.36):
        cb.box((0.09, 0.09, 0.98), (w * 0.5 + 0.52 + rx, oy - 1.55, 0.49), TIMBER_DARK, bevel=0.015)
    for row in range(3):
        for li in range(4):
            cb.cyl(0.09, 0.09, 0.72, 6, (w * 0.5 + 0.28 + li * 0.2, oy - 1.55, 0.16 + row * 0.17), TIMBER_LIGHT if (row + li) % 2 == 0 else TIMBER, rot=(math.pi * 0.5, 0, 0))

    import bpy
    min_z = min(v.co.z for v in cb.bm.verts)
    bakery_obj = cb.to_object("BLD_BAKERY", ground_to_zero=True)

    # Articulated swinging wooden bakery sign pivoted on horizontal bracket bar.
    sb = bc.CraftBuilder("Sway_HangingSign", seed=212)
    sb.materials = list(cb.materials)
    sb.mat_slots = dict(cb.mat_slots)
    sb.box((0.68, 0.09, 0.54), (0.0, 0.0, -0.44), TIMBER_LIGHT, bevel=0.025)
    sb.cyl(0.02, 0.02, 0.18, 6, (-0.22, 0.0, -0.09), IRON, slot="metal")
    sb.cyl(0.02, 0.02, 0.18, 6, (0.22, 0.0, -0.09), IRON, slot="metal")
    sign_obj = sb.to_object("Sway_HangingSign", location=(-w * 0.5 - 0.52, dy + 0.35, 2.82 - min_z), parent=bakery_obj)

    # Articulated swaying front door lantern pivoted under bracket.
    lb = bc.CraftBuilder("Sway_DoorLantern", seed=213)
    lb.materials = list(cb.materials)
    lb.mat_slots = dict(cb.mat_slots)
    lb.cyl(0.11, 0.08, 0.24, 6, (0.0, 0.0, -0.23), GLOW, slot="emissive")
    lb.cyl(0.16, 0.03, 0.12, 6, (0.0, 0.0, -0.07), IRON, slot="metal")
    lantern_obj = lb.to_object("Sway_DoorLantern", location=(2.34, dy - 0.28, 2.15 - min_z), parent=bakery_obj)

    # Articulated hinged front bakery door.
    db = bc.CraftBuilder("Door_Front", seed=214)
    db.materials = list(cb.materials)
    db.mat_slots = dict(cb.mat_slots)
    db.box((1.02, 0.1, 1.9), (dx, dy + 0.02, 1.28), TIMBER_LIGHT, bevel=0.015)
    db.box((0.6, 0.08, 0.62), (dx, dy - 0.03, 1.72), GLASS, slot="painted")
    db.box((0.06, 0.11, 0.62), (dx, dy - 0.04, 1.72), TIMBER)
    db.box((0.6, 0.11, 0.06), (dx, dy - 0.04, 1.72), TIMBER)
    db.shift_all(-(dx - 0.51), -(dy + 0.02), -1.28)
    door_obj = db.to_object("Door_Front", location=(dx - 0.51, dy + 0.02, 1.28 - min_z), parent=bakery_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        sign_obj,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (30, (0.12, 0.0, 0.0)), (60, (-0.12, 0.0, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        lantern_obj,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (24, (0.08, 0.06, 0.0)), (66, (-0.08, -0.06, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        door_obj,
        "DoorOpen",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (35, (0.0, 0.0, -1.45)), (85, (0.0, 0.0, -1.45)), (120, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.export_assembly(
        bakery_obj,
        [bakery_obj, sign_obj, lantern_obj, door_obj],
        os.path.join(OUT_DIR, "BLD_BAKERY.glb"),
        export_animations=True,
    )


def build_pier() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("STRUCT_PIER", seed=203)

    width, depth = 2.95, 5.8
    deck_z = 1.48

    # 6 heavy tapered timber pilings with mossy waterline bases & beveled tops.
    piling_ys = [-2.45, 0.0, 2.45]
    for yi, py in enumerate(piling_ys):
        for sx in (-1.0, 1.0):
            px = sx * (width * 0.5 - 0.24)
            post_h = 2.38 if yi in (0, 2) else 1.88
            # Mossy waterline lower sleeve
            cb.cyl(0.215, 0.24, 0.52, 10, (px, py, 0.26), MOSS, jitter=0.07, ao_base_z=0.0, ao_height=0.45, ao_strength=0.25)
            # Main weathered timber piling
            cb.cyl(0.185, 0.22, post_h, 10, (px, py, post_h * 0.5 + 0.05), WOOD_DARK, jitter=0.06)
            # Cap bevel ring
            cb.cyl(0.16, 0.19, 0.08, 10, (px, py, post_h + 0.09), WOOD_WEATHERED)

    # Longitudinal stringers + transverse bearer beams + diagonal sway bracing.
    for sx in (-1.0, 0.0, 1.0):
        cb.box((0.2, depth - 0.2, 0.24), (sx * 0.96, 0, deck_z - 0.16), WOOD_DARK, bevel=0.02)
    for py in piling_ys:
        cb.box((width + 0.06, 0.22, 0.24), (0, py, deck_z - 0.34), WOOD_DARK, bevel=0.02)
    # Lower horizontal rails & diagonal end sway brace matching front turnaround!
    for sx in (-1.0, 1.0):
        cb.box((0.12, depth - 0.6, 0.16), (sx * (width * 0.5 - 0.24), 0, 0.65), WOOD_DARK, bevel=0.015)
    cb.box((width - 0.35, 0.12, 0.16), (0, -2.45, 0.85), WOOD_DARK, rot=(0, 0.28, 0), bevel=0.015)
    cb.box((width - 0.35, 0.12, 0.16), (0, 2.45, 0.85), WOOD_DARK, rot=(0, -0.28, 0), bevel=0.015)

    # 16 individual weathered deck planks with slight organic width/height/color variation!
    plank_count = 16
    step = depth / plank_count
    plank_colors = [WOOD_WEATHERED, 0x997955, 0x7D6143, 0x8F7250]
    for i in range(plank_count):
        py = -depth * 0.5 + (i + 0.5) * step
        pw = width + cb.rng.uniform(-0.1, 0.12)
        pz = deck_z + cb.rng.uniform(-0.012, 0.015)
        cb.box((pw, step - 0.055, 0.11), (cb.rng.uniform(-0.03, 0.03), py, pz), cb.rng.choice(plank_colors), rot=(cb.rng.uniform(-0.01, 0.01), cb.rng.uniform(-0.01, 0.01), cb.rng.uniform(-0.012, 0.012)), bevel=0.018, jitter=0.06)

    # Stacked coiled mooring rope wraps around both front corner pilings!
    for sx in (-1.0, 1.0):
        px = sx * (width * 0.5 - 0.24)
        for ri in range(4):
            cb.torus(0.225, 0.044, 8, 5, (px, -2.45, 1.92 + ri * 0.075), ROPE, jitter=0.05)
        # Iron mooring eye-bolt & dangling forged iron ring on outer side of front piling
        cb.box((0.1, 0.08, 0.08), (px + sx * 0.22, -2.45, 1.48), IRON, slot="metal")
        cb.torus(0.145, 0.032, 9, 5, (px + sx * 0.26, -2.45, 1.34), IRON, rot=(0, math.pi * 0.5, 0), slot="metal")

    # Rear right corner coiled rope + drooping catenary mooring line!
    for ri in range(3):
        cb.torus(0.225, 0.042, 8, 5, (width * 0.5 - 0.24, 2.45, 1.95 + ri * 0.075), ROPE)
    cb.tube(
        [
            (width * 0.5 - 0.24, -2.28, 1.95),
            (width * 0.5 - 0.28, -1.65, 1.36),
            (width * 0.5 - 0.26, -1.1, 1.56),
            (width * 0.5 - 0.22, -0.5, 1.55),
        ],
        0.032,
        5,
        ROPE,
    )

    # Flat coiled rope pile resting cleanly on front-left deck!
    for ring_r in (0.12, 0.2, 0.28, 0.36):
        cb.torus(ring_r, 0.036, 9, 5, (-0.52, -1.45, deck_z + 0.088), ROPE, jitter=0.05)

    # Forged iron T-cleat bolted neatly on front-right deck!
    cb.box((0.28, 0.22, 0.06), (0.82, -1.55, deck_z + 0.08), IRON, slot="metal", bevel=0.01)
    cb.box((0.12, 0.14, 0.16), (0.82, -1.55, deck_z + 0.18), IRON, slot="metal")
    cb.box((0.46, 0.14, 0.08), (0.82, -1.55, deck_z + 0.27), IRON, slot="metal", bevel=0.02)

    # Vertical wooden side ladder rising beside mid-back left piling!
    lx = -width * 0.5 - 0.08
    for ly in (0.55, 1.25):
        cb.box((0.1, 0.1, 2.15), (lx, ly, 1.075), WOOD_DARK, bevel=0.015)
    for lz in (0.45, 0.85, 1.25, 1.65, 2.02):
        cb.cyl(0.038, 0.038, 0.72, 6, (lx, 0.9, lz), WOOD_WEATHERED, rot=(math.pi * 0.5, 0, 0))

    cb.finalize_and_export(os.path.join(OUT_DIR, "STRUCT_PIER.glb"))


def build_rowboat() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("PROP_ROWBOAT", seed=204)

    hull_blue = 0x39607E
    hull_blue_dark = 0x2A4760
    oak = 0xA47448
    oak_dark = 0x765031

    # Parametric clinker wooden hull ribs (stations along Y from bow -1.95 to stern +1.85).
    stations = [
        (-1.95, 0.03, 0.42, 0.86),
        (-1.55, 0.34, 0.14, 0.72),
        (-0.95, 0.64, 0.05, 0.63),
        (-0.2, 0.78, 0.04, 0.59),
        (0.65, 0.74, 0.04, 0.61),
        (1.38, 0.6, 0.06, 0.67),
        (1.82, 0.42, 0.12, 0.74),
    ]
    n_prof = 7  # cross-section steps from keel up to gunwale

    bm = cb.bm
    col_layer = cb.col_layer
    mat_painted = cb.mat_slots["painted"]
    mat_matte = cb.mat_slots["matte"]

    def ring_pts(y: float, half_w: float, z_bot: float, z_top: float, side: float, thick: float = 0.0) -> list[tuple[float, float, float]]:
        pts: list[tuple[float, float, float]] = []
        for k in range(n_prof):
            t = k / (n_prof - 1)
            w = max(0.0, half_w - thick) * (math.sin(t * math.pi * 0.5) ** 0.72)
            z = z_bot + (z_top - z_bot) * (t ** 1.28)
            pts.append((side * w, y, z))
        return pts

    # Build thick double-sided curved outer & inner hull walls!
    for side in (-1.0, 1.0):
        outer_rings = [[bm.verts.new(p) for p in ring_pts(y, hw, zb, zt, side, 0.0)] for y, hw, zb, zt in stations]
        inner_rings = [[bm.verts.new(p) for p in ring_pts(y, hw, zb + 0.06, zt - 0.02, side, 0.065)] for y, hw, zb, zt in stations]

        for s in range(len(stations) - 1):
            for k in range(n_prof - 1):
                # Alternating subtle plank-strake blue shading for clinker look!
                col = hull_blue if k % 2 == 0 else hull_blue_dark
                if side > 0:
                    fo = bm.faces.new((outer_rings[s][k], outer_rings[s + 1][k], outer_rings[s + 1][k + 1], outer_rings[s][k + 1]))
                    fi = bm.faces.new((inner_rings[s][k + 1], inner_rings[s + 1][k + 1], inner_rings[s + 1][k], inner_rings[s][k]))
                else:
                    fo = bm.faces.new((outer_rings[s][k + 1], outer_rings[s + 1][k + 1], outer_rings[s + 1][k], outer_rings[s][k]))
                    fi = bm.faces.new((inner_rings[s][k], inner_rings[s + 1][k], inner_rings[s + 1][k + 1], inner_rings[s][k + 1]))
                fo.material_index = mat_painted
                fi.material_index = mat_matte
                for lp in fo.loops:
                    lp[col_layer] = bc.tint_rgba(col, 0.94 + k * 0.025)
                for lp in fi.loops:
                    lp[col_layer] = bc.tint_rgba(oak_dark, 0.92 + k * 0.02)

        # Heavy oak gunwale cap connecting outer & inner top edges
        gun_pts = [ring_pts(y, hw, zb, zt, side, 0.025)[-1] for y, hw, zb, zt in stations]
        cb.tube(gun_pts, 0.055, 6, oak)

    # Flat angled transom stern (+Y = 1.82)
    t_y, t_hw, t_zb, t_zt = stations[-1]
    stern_pts = [
        (-t_hw, t_zt), (t_hw, t_zt), (t_hw * 0.72, t_zb + 0.14), (0.0, t_zb), (-t_hw * 0.72, t_zb + 0.14),
    ]
    cb.prism_xz(stern_pts, 0.1, t_y, hull_blue_dark, slot="painted")
    cb.box((t_hw * 2.0 + 0.08, 0.13, 0.1), (0, t_y, t_zt + 0.02), oak, bevel=0.02)

    # Curved oak keel beam running from stern forward up the bow stempost!
    keel_pts = [
        (0, 1.86, 0.12), (0, 1.35, 0.03), (0, 0.4, 0.02), (0, -0.95, 0.03),
        (0, -1.55, 0.14), (0, -1.86, 0.42), (0, -1.98, 0.9),
    ]
    cb.tube(keel_pts, 0.068, 6, oak_dark)

    # Inner wooden sole floorboards
    for fi in range(5):
        fx = -0.34 + fi * 0.17
        cb.box((0.15, 2.55, 0.05), (fx, 0.1, 0.14), oak if fi % 2 == 0 else oak_dark, bevel=0.008)

    # 3 planked thwart bench seats (bow triangle, midship, stern)
    cb.box((0.92, 0.34, 0.07), (0, -1.15, 0.46), oak, bevel=0.015)
    cb.box((1.38, 0.38, 0.07), (0, -0.05, 0.44), oak, bevel=0.015)
    cb.box((1.05, 0.46, 0.07), (0, 1.4, 0.48), oak, bevel=0.015)

    # Twin forged-iron U-shaped oarlocks (oars + bow lantern split below as articulated children!)
    for side in (-1.0, 1.0):
        ox, oy, oz = side * 0.77, 0.18, 0.62
        cb.cyl(0.035, 0.035, 0.12, 6, (ox, oy, oz + 0.02), IRON, slot="metal")
        cb.torus(0.068, 0.018, 8, 5, (ox, oy, oz + 0.1), IRON, rot=(0, math.pi * 0.5, 0), arc=math.pi * 1.15, slot="metal")

    # Coiled mooring rope on the bow deck
    for rr in (0.1, 0.16, 0.22):
        cb.torus(rr, 0.028, 12, 5, (0.0, -1.32, 0.52), ROPE)

    # Bow lantern post + cross-arm + forged hanging ring
    cb.box((0.12, 0.12, 1.08), (0, -1.78, 0.98), oak_dark, bevel=0.02)
    cb.box((0.1, 0.44, 0.1), (0, -1.94, 1.44), oak_dark, bevel=0.015)
    cb.torus(0.045, 0.01, 8, 5, (0, -2.08, 1.37), IRON, rot=(0, math.pi * 0.5, 0), slot="metal")

    import bpy
    min_z = min(v.co.z for v in cb.bm.verts)
    hull_obj = cb.to_object("PROP_ROWBOAT", ground_to_zero=True)

    # Articulated oars pivoted squarely inside each iron oarlock
    oars = []
    for side, nm in ((-1.0, "Anim_OarLeft"), (1.0, "Anim_OarRight")):
        ox, oy, oz = side * 0.77, 0.18, 0.73
        ob = bc.CraftBuilder(nm, seed=221 if side < 0 else 222)
        ob.materials = list(cb.materials)
        ob.mat_slots = dict(cb.mat_slots)
        p_grip = (side * 0.16, -0.82, 0.48)
        p_lock = (ox, oy, oz)
        p_tip = (side * 0.88, 1.24, 0.78)
        ob.tube([p_grip, p_lock, p_tip], 0.028, 7, oak_dark)
        ob.box((0.18, 0.62, 0.035), (side * 0.86, 1.18, 0.76), oak, rot=(0.2, 0.1, side * -0.35), bevel=0.012)
        ob.shift_all(-ox, -oy, -oz)
        oars.append(ob.to_object(nm, location=(ox, oy, oz - min_z), parent=hull_obj))

    # Articulated hanging bow lantern pivoted at cross-arm ring
    lb = bc.CraftBuilder("Sway_BowLantern", seed=223)
    lb.materials = list(cb.materials)
    lb.mat_slots = dict(cb.mat_slots)
    lb.cyl(0.115, 0.085, 0.26, 6, (0, 0, -0.22), GLOW, slot="emissive")
    lb.cyl(0.025, 0.165, 0.12, 6, (0, 0, -0.06), IRON, slot="metal")
    lb.cyl(0.105, 0.125, 0.045, 6, (0, 0, -0.36), IRON, slot="metal")
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        lb.box((0.016, 0.016, 0.27), (math.cos(a) * 0.105, math.sin(a) * 0.105, -0.22), IRON, slot="metal")
    bow_lantern = lb.to_object("Sway_BowLantern", location=(0.0, -2.08, 1.37 - min_z), parent=hull_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        bow_lantern,
        "IdleBob",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (30, (0.09, 0.05, 0.0)), (60, (-0.09, -0.05, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        hull_obj,
        "IdleBob",
        {
            "rotation_euler": [(1, (0.0, 0.0, 0.0)), (45, (0.025, 0.02, 0.0)), (91, (0.0, 0.0, 0.0))],
            "location": [(1, (0.0, 0.0, 0.0)), (45, (0.0, 0.0, 0.045)), (91, (0.0, 0.0, 0.0))],
        },
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        oars[0],
        "Row",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (25, (0.18, 0.0, 0.42)), (50, (-0.12, 0.0, -0.35)), (75, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        oars[1],
        "Row",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (25, (0.18, 0.0, -0.42)), (50, (-0.12, 0.0, 0.35)), (75, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.export_assembly(
        hull_obj,
        [hull_obj, oars[0], oars[1], bow_lantern],
        os.path.join(OUT_DIR, "PROP_ROWBOAT.glb"),
        export_animations=True,
    )


if __name__ == "__main__":
    build_cottage()
    build_bakery()
    build_pier()
    build_rowboat()
