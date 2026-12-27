"""
Builds the two remaining handcrafted hero buildings to replace flat greybox boxes:
  - public/assets/models/BLD_ORCHARD_SHED.glb    (timber tool & cider shed w/ apple crates, ladder, hinged door, swaying lantern)
  - public/assets/models/BLD_KEEPER_COTTAGE.glb  (coastal lighthouse keeper's cottage matching BLD_LIGHTHOUSE w/ shutters, flower box, chimney, life buoy, hinged door, swaying lantern)

Follows project conventions: Blender +X right, -Y front (glTF +Z front), +Z up,
manifold flat-shaded vertex-colored PBR, grounded at Z=0, articulated Door_Front & Sway_DoorLantern.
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

STONES = [0x929086, 0xA39E91, 0x828179, 0xAEAA9C, 0x74756E]
SLATES = [0x4B6274, 0x5A7387, 0x3F5363, 0x657E92]
CEDAR_SHINGLES = [0x596B5E, 0x4C5E53, 0x687A6A, 0x725941]
CLAYS = [0xBA6542, 0xC8734A, 0xA45334]
PLASTER_CREAM = 0xEAE2D2
TIMBER = 0x7B5335
TIMBER_DARK = 0x563923
TIMBER_LIGHT = 0xA4764B
WOOD_WALL = [0x99704A, 0x8A623F, 0xA47A52, 0x7E5939]
TEAL = 0x567E86
SLATE_TEAL = 0x3F5D66
IRON = 0x3D434A
BRASS = 0xCFA14A
GLASS_WARM = 0xF0C978
GLASS_DARK = 0x455E6B
APPLE_RED = 0xD9443A
APPLE_DARK = 0xA82E28
MOSS = 0x688D48
ROPE = 0xC4A56E
BUOY_ORANGE = 0xD2603C
BUOY_CREAM = 0xECE4D0
GLOW = 0xFFA228


def _add_round_apple(cb: bc.CraftBuilder, pos: tuple[float, float, float], r: float = 0.085) -> None:
    cb.sphere(r, pos, cb.rng.choice([APPLE_RED, APPLE_DARK]), scale=(1.08, 1.08, 0.92), subdiv=1, slot="painted", jitter=0.05)


def _add_window_glow_material(cb: bc.CraftBuilder, prefix: str) -> None:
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


def build_orchard_shed() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_ORCHARD_SHED", seed=801)
    _add_window_glow_material(cb, "BLD_ORCHARD_SHED")

    w, d, wall_h = 3.8, 3.2, 2.25
    plinth_h = 0.42
    eave_z = plinth_h + wall_h
    peak_rise = 1.45

    # Rough stone plinth foundation + staggered corner blocks
    cb.box((w + 0.16, d + 0.16, plinth_h), (0, 0, plinth_h * 0.5), STONES[2], ao_base_z=0, ao_height=0.35, ao_strength=0.28)
    bc.add_stone_course_ring(cb, w, d, 0.0, plinth_h, STONES, skip_front_door_w=1.18)

    # Vertical plank board-and-batten timber walls (front doorway left clear!)
    cb.box((w, d, wall_h), (0, 0, plinth_h + wall_h * 0.5), TIMBER_DARK, ao_base_z=plinth_h, ao_height=0.8, ao_strength=0.18)
    dy = -d * 0.5
    plank_w = 0.34
    # Front wall planks (skip door x in [-0.55..0.55])
    n_fx = int(w / plank_w)
    for i in range(n_fx):
        px = -w * 0.5 + (i + 0.5) * (w / n_fx)
        if abs(px) < 0.54:
            continue
        cb.box((w / n_fx - 0.025, 0.06, wall_h - 0.04), (px, dy - 0.02, plinth_h + wall_h * 0.5), cb.rng.choice(WOOD_WALL), jitter=0.06)
    # Rear wall planks
    for i in range(n_fx):
        px = -w * 0.5 + (i + 0.5) * (w / n_fx)
        cb.box((w / n_fx - 0.025, 0.06, wall_h - 0.04), (px, d * 0.5 + 0.02, plinth_h + wall_h * 0.5), cb.rng.choice(WOOD_WALL), jitter=0.06)
    # Side wall planks
    n_sy = int(d / plank_w)
    for sx in (-1.0, 1.0):
        for i in range(n_sy):
            py = -d * 0.5 + (i + 0.5) * (d / n_sy)
            cb.box((0.06, d / n_sy - 0.025, wall_h - 0.04), (sx * (w * 0.5 + 0.02), py, plinth_h + wall_h * 0.5), cb.rng.choice(WOOD_WALL), jitter=0.06)

    # Gable triangles (front/back) + tiny louver vent under front peak
    gable = [(-w * 0.5, eave_z - 0.04), (w * 0.5, eave_z - 0.04), (0.0, eave_z + peak_rise)]
    for sy in (-1.0, 1.0):
        cb.prism_xz(gable, 0.22, sy * (d * 0.5 - 0.08), WOOD_WALL[0], jitter=0.04)
    # Front attic louvered vent
    cb.box((0.68, 0.14, 0.44), (0.0, dy - 0.05, eave_z + 0.62), TIMBER_DARK, bevel=0.02)
    for vz in (0.48, 0.62, 0.76):
        cb.box((0.54, 0.16, 0.05), (0.0, dy - 0.06, eave_z + vz), TIMBER_LIGHT, rot=(0.35, 0, 0))

    # Heavy corner posts, eaves beam & curved diagonal braces
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box((0.2, 0.2, wall_h + 0.1), (sx * (w * 0.5 + 0.03), sy * (d * 0.5 + 0.03), plinth_h + wall_h * 0.5), TIMBER_DARK, bevel=0.02)
        cb.box((0.18, d + 0.18, 0.18), (sx * (w * 0.5 + 0.04), 0, eave_z - 0.12), TIMBER_DARK, bevel=0.02)

    # Storybook sagging cedar-moss shingle gable roof
    bc.add_storybook_shingle_roof(
        cb, w, d, eave_z, peak_rise, overhang_x=0.52, overhang_y=0.45,
        shingle_colors=CEDAR_SHINGLES, trim_color=TIMBER_DARK, sag=0.14, rows=6, cols=7,
    )

    # Small tin stove pipe chimney on rear slope
    cb.cyl(0.11, 0.13, 1.05, 8, (1.05, 0.55, eave_z + 0.95), IRON, slot="metal")
    cb.cyl(0.20, 0.18, 0.10, 8, (1.05, 0.55, eave_z + 1.50), IRON, slot="metal")

    # Recessed front doorway frame, stone step & dark interior backing
    cb.box((1.06, 0.06, 1.88), (0.0, dy + 0.12, plinth_h + 0.94), 0x1D1915)
    cb.box((1.34, 0.22, 0.16), (0.0, dy - 0.06, plinth_h + 1.92), TIMBER_DARK, bevel=0.02)
    for sx in (-0.58, 0.58):
        cb.box((0.16, 0.22, 1.92), (sx, dy - 0.06, plinth_h + 0.96), TIMBER_DARK, bevel=0.02)
    cb.box((1.52, 0.54, 0.20), (0.0, dy - 0.26, 0.10), STONES[0], bevel=0.03)
    # Lantern wall bracket
    cb.box((0.32, 0.05, 0.05), (0.94, dy - 0.16, plinth_h + 1.66), IRON, slot="metal")

    # Side 4-pane window (-X wall) + leaning wooden orchard ladder (+X wall)
    bc.add_mullion_window(cb, 0.82, 0.78, (-w * 0.5 - 0.04, 0.0, plinth_h + 1.25), -math.pi * 0.5, TIMBER_DARK, GLASS_DARK, "window_glow")
    # Lean-to canopy overhang on +X side sheltering overflowing apple crates!
    lx_side = w * 0.5
    for py in (-0.95, 0.95):
        cb.box((0.10, 0.10, 1.72), (lx_side + 1.02, py, 0.86), TIMBER_DARK, bevel=0.015)
    cb.box((1.28, 2.35, 0.09), (lx_side + 0.56, 0.0, 1.88), CEDAR_SHINGLES[0], rot=(0, 0.26, 0), slot="painted")
    # 2 brimming wooden apple crates under lean-to
    for cy in (-0.42, 0.42):
        cb.box((0.68, 0.62, 0.46), (lx_side + 0.52, cy, 0.23), TIMBER_LIGHT, bevel=0.015)
        cb.box((0.60, 0.54, 0.06), (lx_side + 0.52, cy, 0.44), TIMBER_DARK)
        for ax, ay, az in [
            (-0.16, -0.12, 0.52), (0.04, -0.10, 0.53), (0.18, 0.06, 0.52),
            (-0.10, 0.12, 0.52), (0.08, 0.14, 0.51), (-0.02, 0.0, 0.60),
        ]:
            _add_round_apple(cb, (lx_side + 0.52 + ax, cy + ay, az), 0.085)

    # Wooden barrel beside front-left corner
    bx, by = -1.25, dy - 0.42
    cb.cyl(0.28, 0.23, 0.72, 10, (bx, by, 0.36), TIMBER_LIGHT)
    cb.cyl(0.295, 0.295, 0.04, 10, (bx, by, 0.16), IRON, slot="metal")
    cb.cyl(0.295, 0.295, 0.04, 10, (bx, by, 0.56), IRON, slot="metal")

    # Wooden orchard ladder leaning along rear-right wall
    for lx_off in (-0.22, 0.22):
        cb.box((0.06, 0.08, 2.35), (-0.65 + lx_off, d * 0.5 + 0.36, 1.12), TIMBER_LIGHT, rot=(0.24, 0, 0))
    for r_i in range(6):
        rz = 0.28 + r_i * 0.36
        ry = d * 0.5 + 0.62 - r_i * 0.088
        cb.cyl(0.028, 0.028, 0.46, 6, (-0.65, ry, rz), TIMBER, rot=(0, math.pi * 0.5, 0))

    min_z = min(v.co.z for v in cb.bm.verts)
    shed_obj = cb.to_object("BLD_ORCHARD_SHED", ground_to_zero=True)

    # Articulated hinged barn plank door with X-brace
    db = bc.CraftBuilder("Door_Front", seed=811)
    db.materials = list(cb.materials)
    db.mat_slots = dict(cb.mat_slots)
    db.box((1.02, 0.10, 1.84), (0.0, dy + 0.01, plinth_h + 0.92), TIMBER_LIGHT, bevel=0.015)
    for hz in (-0.42, 0.42):
        db.box((0.92, 0.04, 0.09), (0.0, dy - 0.05, plinth_h + 0.92 + hz), TIMBER_DARK)
    db.box((1.12, 0.04, 0.09), (0.0, dy - 0.05, plinth_h + 0.92), TIMBER_DARK, rot=(0, 0.78, 0))
    db.box((0.52, 0.04, 0.07), (-0.24, dy - 0.06, plinth_h + 1.34), IRON, slot="metal")
    db.torus(0.065, 0.015, 8, 5, (0.34, dy - 0.07, plinth_h + 0.88), IRON, rot=(math.pi * 0.5, 0, 0), slot="metal")
    db.shift_all(0.51, -(dy + 0.01), -(plinth_h + 0.92))
    door_obj = db.to_object("Door_Front", location=(-0.51, dy + 0.01, plinth_h + 0.92 - min_z), parent=shed_obj)

    # Swaying warm brass lantern beside door
    lb = bc.CraftBuilder("Sway_DoorLantern", seed=812)
    lb.materials = list(cb.materials)
    lb.mat_slots = dict(cb.mat_slots)
    lb.cyl(0.095, 0.07, 0.22, 6, (0.0, 0.0, -0.20), GLOW, slot="emissive")
    lb.cyl(0.14, 0.03, 0.10, 6, (0.0, 0.0, -0.06), IRON, slot="metal")
    lantern_obj = lb.to_object("Sway_DoorLantern", location=(1.04, dy - 0.22, plinth_h + 1.66 - min_z), parent=shed_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        lantern_obj,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (28, (0.08, 0.06, 0.0)), (62, (-0.08, -0.06, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        door_obj,
        "DoorOpen",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (35, (0.0, 0.0, -1.35)), (85, (0.0, 0.0, -1.35)), (120, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.export_assembly(shed_obj, [shed_obj, door_obj, lantern_obj], os.path.join(OUT_DIR, "BLD_ORCHARD_SHED.glb"), export_animations=True)


def build_keeper_cottage() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_KEEPER_COTTAGE", seed=802)
    _add_window_glow_material(cb, "BLD_KEEPER_COTTAGE")

    w, d, wall_h = 4.2, 4.6, 2.55
    plinth_h = 0.62
    eave_z = plinth_h + wall_h
    peak_rise = 2.05

    # Coastal rough granite plinth matching BLD_LIGHTHOUSE!
    cb.box((w + 0.18, d + 0.18, plinth_h), (0, 0, plinth_h * 0.5), STONES[2], ao_base_z=0, ao_height=0.4, ao_strength=0.28)
    bc.add_stone_course_ring(cb, w, d, 0.0, plinth_h, STONES, skip_front_door_w=1.22)

    # Cream coastal plaster body + gable walls
    cb.box((w, d, wall_h), (0, 0, plinth_h + wall_h * 0.5), PLASTER_CREAM, jitter=0.025, ao_base_z=plinth_h, ao_height=0.8, ao_strength=0.14)
    gable = [(-w * 0.5, eave_z - 0.04), (w * 0.5, eave_z - 0.04), (0.0, eave_z + peak_rise)]
    for sy in (-1.0, 1.0):
        cb.prism_xz(gable, 0.22, sy * (d * 0.5 - 0.08), PLASTER_CREAM, jitter=0.025)

    # Heavy corner timber posts + horizontal tie beams + teal maritime eaves trim!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box((0.24, 0.24, wall_h + 0.12), (sx * (w * 0.5 + 0.03), sy * (d * 0.5 + 0.03), plinth_h + wall_h * 0.5), TIMBER, bevel=0.025)
        cb.box((0.20, d + 0.22, 0.20), (sx * (w * 0.5 + 0.03), 0, eave_z - 0.14), SLATE_TEAL, slot="painted", bevel=0.02)
    for sy in (-1.0, 1.0):
        cb.box((w + 0.30, 0.22, 0.22), (0, sy * (d * 0.5 + 0.05), eave_z - 0.05), TIMBER, bevel=0.02)

    # Crisp sagging slate-blue coastal shingle roof!
    bc.add_storybook_shingle_roof(
        cb, w, d, eave_z, peak_rise, overhang_x=0.55, overhang_y=0.48,
        shingle_colors=SLATES, trim_color=SLATE_TEAL, sag=0.16, rows=6, cols=8,
    )

    # Tall stone chimney + terracotta chimney pot (left rear)
    cx, cy = -1.45, 0.72
    for ci in range(6):
        cw = 0.88 - ci * 0.02
        cb.box((cw, cw, 0.54), (cx, cy, 3.6 + ci * 0.46), cb.rng.choice(STONES), bevel=0.04)
    cb.box((0.98, 0.98, 0.20), (cx, cy, 6.26), STONES[1], bevel=0.03)
    cb.cyl(0.14, 0.18, 0.40, 8, (cx, cy, 6.56), CLAYS[0], slot="painted")

    # Recessed front doorway (-Y), stone steps & warm overhanging porch hood!
    dy = -d * 0.5
    dx = -0.82
    cb.box((1.08, 0.06, 1.92), (dx, dy + 0.12, plinth_h + 0.96), 0x1D2226)
    cb.box((1.30, 0.22, 0.16), (dx, dy - 0.06, plinth_h + 1.94), TIMBER, bevel=0.02)
    for sx in (dx - 0.58, dx + 0.58):
        cb.box((0.16, 0.22, 1.94), (sx, dy - 0.06, plinth_h + 0.97), TIMBER, bevel=0.02)
    # Teal sloped mini-porch awning over front door
    cb.box((1.65, 0.86, 0.10), (dx, dy - 0.36, plinth_h + 2.18), TEAL, rot=(0.38, 0, 0), slot="painted")
    for sx in (dx - 0.65, dx + 0.65):
        cb.box((0.09, 0.55, 0.10), (sx, dy - 0.25, plinth_h + 1.94), TIMBER, rot=(0.55, 0, 0))
    cb.box((1.52, 0.56, 0.22), (dx, dy - 0.28, 0.11), STONES[0], bevel=0.03)
    cb.box((1.30, 0.38, 0.22), (dx, dy - 0.18, 0.32), STONES[2], bevel=0.03)
    # Wall lantern bracket
    cb.box((0.32, 0.05, 0.05), (dx + 0.88, dy - 0.16, plinth_h + 1.72), IRON, slot="metal")

    # Warm glowing front 4-pane window with teal wooden shutters & flower box!
    wx = 0.86
    bc.add_mullion_window(cb, 0.94, 0.94, (wx, dy - 0.03, plinth_h + 1.32), 0.0, TIMBER, GLASS_WARM, "window_glow")
    for sx in (-1.0, 1.0):
        cb.box((0.32, 0.08, 0.92), (wx + sx * 0.64, dy - 0.04, plinth_h + 1.32), TEAL, slot="painted", bevel=0.015)
    cb.box((1.12, 0.28, 0.22), (wx, dy - 0.15, plinth_h + 0.72), TIMBER, bevel=0.02)
    for fi in range(5):
        fx = wx - 0.38 + fi * 0.19
        cb.sphere(0.09, (fx, dy - 0.16, plinth_h + 0.88), MOSS)
        cb.sphere(0.06, (fx, dy - 0.22, plinth_h + 0.95), [0xF0C954, 0xF0ECE0, 0xD97D87][fi % 3])

    # Round maritime gable attic porthole window
    cb.cyl(0.38, 0.38, 0.09, 14, (0, dy - 0.03, eave_z + 0.88), GLASS_WARM, rot=(math.pi * 0.5, 0, 0), slot="window_glow")
    cb.torus(0.40, 0.08, 14, 6, (0, dy - 0.06, eave_z + 0.88), BRASS, rot=(math.pi * 0.5, 0, 0), slot="metal")

    # Side & rear windows + maritime life-buoy mounted on +X side!
    bc.add_mullion_window(cb, 0.90, 0.92, (w * 0.5 + 0.03, -0.75, plinth_h + 1.32), math.pi * 0.5, TIMBER, GLASS_WARM, "window_glow")
    bc.add_mullion_window(cb, 0.90, 0.92, (-w * 0.5 - 0.03, 0.0, plinth_h + 1.32), -math.pi * 0.5, TIMBER, GLASS_DARK, "window_glow")
    bc.add_mullion_window(cb, 0.92, 0.90, (0.0, d * 0.5 + 0.03, plinth_h + 1.32), math.pi, TIMBER, GLASS_WARM, "window_glow")
    # Iconic coastal orange/cream life buoy ring on +X wall
    by_ring, bz_ring = 0.88, plinth_h + 1.25
    cb.torus(0.32, 0.075, 12, 6, (w * 0.5 + 0.09, by_ring, bz_ring), BUOY_ORANGE, rot=(0, math.pi * 0.5, 0), slot="painted")
    for a in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
        cb.box((0.16, 0.14, 0.14), (w * 0.5 + 0.09, by_ring + math.cos(a) * 0.32, bz_ring + math.sin(a) * 0.32), BUOY_CREAM, rot=(a, 0, 0), slot="painted")

    min_z = min(v.co.z for v in cb.bm.verts)
    cot_obj = cb.to_object("BLD_KEEPER_COTTAGE", ground_to_zero=True)

    # Articulated hinged teal front door with brass knob & porthole pane
    db = bc.CraftBuilder("Door_Front", seed=821)
    db.materials = list(cb.materials)
    db.mat_slots = dict(cb.mat_slots)
    db.box((1.00, 0.11, 1.88), (dx, dy + 0.01, plinth_h + 0.94), TEAL, slot="painted", bevel=0.015)
    db.cyl(0.20, 0.20, 0.14, 10, (dx, dy + 0.01, plinth_h + 1.38), GLASS_WARM, rot=(math.pi * 0.5, 0, 0), slot="window_glow")
    db.torus(0.21, 0.025, 10, 5, (dx, dy - 0.04, plinth_h + 1.38), BRASS, rot=(math.pi * 0.5, 0, 0), slot="metal")
    db.sphere(0.052, (dx + 0.34, dy - 0.08, plinth_h + 0.88), BRASS, slot="metal")
    db.shift_all(-(dx - 0.50), -(dy + 0.01), -(plinth_h + 0.94))
    door_obj = db.to_object("Door_Front", location=(dx - 0.50, dy + 0.01, plinth_h + 0.94 - min_z), parent=cot_obj)

    # Swaying maritime brass lantern
    lb = bc.CraftBuilder("Sway_DoorLantern", seed=822)
    lb.materials = list(cb.materials)
    lb.mat_slots = dict(cb.mat_slots)
    lb.cyl(0.095, 0.07, 0.22, 6, (0.0, 0.0, -0.20), GLOW, slot="emissive")
    lb.cyl(0.14, 0.03, 0.10, 6, (0.0, 0.0, -0.06), BRASS, slot="metal")
    lantern_obj = lb.to_object("Sway_DoorLantern", location=(dx + 0.96, dy - 0.22, plinth_h + 1.72 - min_z), parent=cot_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        lantern_obj,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (26, (0.08, 0.07, 0.0)), (58, (-0.08, -0.07, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        door_obj,
        "DoorOpen",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (35, (0.0, 0.0, -1.35)), (85, (0.0, 0.0, -1.35)), (120, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.export_assembly(cot_obj, [cot_obj, door_obj, lantern_obj], os.path.join(OUT_DIR, "BLD_KEEPER_COTTAGE.glb"), export_animations=True)


if __name__ == "__main__":
    build_orchard_shed()
    build_keeper_cottage()
