"""
Builds ALL 6 Batch 5 Hero Props & Prop Sets as crisp, manifold, 360°-ready Blender 5.3.1 GLBs
matching every detail of their reference sheets:
  - public/assets/models/PROP_WINDMILL_CRANK.glb  (Windmill_crank_on_wooden_frame_6e84b3ce.png)
  - public/assets/models/PROP_CHAPEL_MIRROR.glb   (Chapel_mirror_on_stone_pedestal_cfb3fb2f.png)
  - public/assets/models/PROP_PATH_LANTERN.glb    (Lantern_on_wooden_pole_e0d6bd87.png)
  - public/assets/models/STRUCT_FOOTBRIDGE.glb    (Boardwalk_and_footbridge_3D_asset_22a614e6.png)
  - public/assets/models/PROP_SET_DOCK.glb        (Dock_prop_set_objects_6ad04b82.png)
  - public/assets/models/PROP_SET_VILLAGE.glb     (Village_prop_set_3D_models_ce59eaf8.png)

Draw-call budgets:
  - PROP_WINDMILL_CRANK : <= 3 (uses 2: matte, metal)
  - PROP_CHAPEL_MIRROR  : <= 3 (uses 3: matte, metal, mirror)
  - PROP_PATH_LANTERN   : <= 3 (uses 3: matte, metal, emissive)
  - STRUCT_FOOTBRIDGE   : <= 3 (uses 2: matte, painted)
  - PROP_SET_DOCK       : <= 4 (uses 2: matte, painted)
  - PROP_SET_VILLAGE    : <= 7 (uses 3: matte, painted, metal)
"""

from __future__ import annotations

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"

# Palette tuned for PBR readability matching the reference sheets
WOOD_WARM = 0x9B6E46
WOOD_LIGHT = 0xB8895C
WOOD_DARK = 0x6E492D
WOOD_PLANK = [0xA97B50, 0x9B6E46, 0x8E623D, 0xB5875A]
WOOD_GREY = [0x8E6B4B, 0x806043, 0x9C7855, 0x76583C]
LEATHER = 0x6D452B
LEATHER_DARK = 0x52321E
ROPE = 0xC4A56E
ROPE_TEAL = 0x4E838A
NET_SAGE = 0x748668
CORK = 0x8F6746

IRON = 0x73848A
IRON_BLUE = 0x677D84
IRON_DARK = 0x505D63
BRASS = 0xDAA952
BRASS_BRIGHT = 0xEBC66F
BRASS_DARK = 0xA87C36

STONES = [0xABA598, 0x999488, 0xB8B1A3, 0x89857A]
MIRROR_GLASS = 0xB6CFD6
TERRACOTTA = [0xB86240, 0xA65436, 0xC5704C, 0x994B30]
AWNING_CREAM = 0xE5D4B3
AWNING_TAN = 0xBC8452
BREAD_CRUST = 0xC9883E
BREAD_LIGHT = 0xDFAA5B
WICKER = 0xA87A45
BUOY_ORANGE = 0xD46840
BUOY_CREAM = 0xE4D8BD
BUOY_TEAL = 0x4C9296
WELL_WATER = 0x3C6B78

GLOW_HEX = 0xFF9214
GLOW_BASE = 0xE5AE4E


def create_amber_emissive_material(name: str, glow_hex: int = GLOW_HEX, strength: float = 1.35) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.25
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Base Color"].default_value = bc.srgb_to_linear(GLOW_BASE)
    bsdf.inputs["Emission Color"].default_value = bc.srgb_to_linear(glow_hex)
    bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_builder(asset_name: str, seed: int, slots: list[tuple[str, bpy.types.Material]]) -> bc.CraftBuilder:
    cb = bc.CraftBuilder(asset_name, seed=seed)
    cb.materials.clear()
    cb.mat_slots.clear()
    for key, mat in slots:
        cb.add_mat(key, mat)
    return cb


def add_spoke_ribbon(
    cb: bc.CraftBuilder,
    pts: list[tuple[float, float, float]],
    half_w: float,
    half_d: float,
    hex_color: int,
    slot: str = "metal",
) -> None:
    """Twist-free rectangular swept spoke along the X-Z plane (constant normal = Y)."""
    tmp = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    n = len(pts)
    norm_y = Vector((0.0, 1.0, 0.0))
    for i, raw_p in enumerate(pts):
        p = Vector(raw_p)
        if i == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(pts[-2])).normalized()
        else:
            t = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        lat = t.cross(norm_y).normalized()
        rings.append([
            tmp.verts.new(p - lat * half_w - norm_y * half_d),
            tmp.verts.new(p + lat * half_w - norm_y * half_d),
            tmp.verts.new(p + lat * half_w + norm_y * half_d),
            tmp.verts.new(p - lat * half_w + norm_y * half_d),
        ])
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            tmp.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    tmp.faces.new(list(reversed(rings[0])))
    tmp.faces.new(rings[-1])
    cb._merge_tmp(tmp, hex_color, slot, jitter=0.03, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)


def add_spur_gear(
    cb: bc.CraftBuilder,
    center: tuple[float, float, float],
    pitch_r: float,
    thickness: float,
    teeth: int,
    spokes: int,
    hex_color: int,
    slot: str = "metal",
    rot_axis: str = "Y",
    hub_r: float = 0.055,
    rim_w: float = 0.042,
) -> None:
    """Clean manifold toothed spur gear oriented perpendicular to Y (face toward -Y/+Y)."""
    cx, cy, cz = center
    rot = (math.pi * 0.5, 0.0, 0.0) if rot_axis == "Y" else (0.0, math.pi * 0.5, 0.0)

    # Outer rim ring
    cb.torus(pitch_r - rim_w * 0.5, rim_w * 0.52, max(12, teeth), 4, center, hex_color, rot=rot, slot=slot, jitter=0.03)
    # Central hub
    cb.cyl(hub_r, hub_r, thickness * 1.45, 8, center, hex_color, rot=rot, slot=slot, jitter=0.03)

    # Radial spokes
    for i in range(spokes):
        a = (i / spokes) * math.pi * 2.0
        rmid = (hub_r + pitch_r - rim_w * 0.5) * 0.5
        slen = (pitch_r - rim_w * 0.4) - hub_r * 0.7
        if rot_axis == "Y":
            pos = (cx + math.cos(a) * rmid, cy, cz + math.sin(a) * rmid)
            cb.box((slen, thickness * 0.8, rim_w * 0.68), pos, hex_color, rot=(0.0, -a, 0.0), slot=slot, jitter=0.03)
        else:
            pos = (cx, cy + math.cos(a) * rmid, cz + math.sin(a) * rmid)
            cb.box((thickness * 0.8, slen, rim_w * 0.68), pos, hex_color, rot=(a, 0.0, 0.0), slot=slot, jitter=0.03)

    # Crisp radial teeth around perimeter
    tooth_h = max(0.026, (2.0 * math.pi * pitch_r / teeth) * 0.52)
    tooth_w = max(0.018, (2.0 * math.pi * pitch_r / teeth) * 0.46)
    for i in range(teeth):
        a = (i / teeth) * math.pi * 2.0
        tr = pitch_r + tooth_h * 0.42
        if rot_axis == "Y":
            pos = (cx + math.cos(a) * tr, cy, cz + math.sin(a) * tr)
            cb.box((tooth_h, thickness, tooth_w), pos, hex_color, rot=(0.0, -a, 0.0), slot=slot, jitter=0.02)
        else:
            pos = (cx, cy + math.cos(a) * tr, cz + math.sin(a) * tr)
            cb.box((thickness, tooth_h, tooth_w), pos, hex_color, rot=(a, 0.0, 0.0), slot=slot, jitter=0.02)


def add_rope_wrap(
    cb: bc.CraftBuilder,
    center: tuple[float, float, float],
    radius: float,
    turns: int,
    minor_r: float,
    hex_color: int,
    slot: str = "matte",
    pitch: float | None = None,
    segs: int = 12,
    tilt_x: float = 0.0,
    tilt_y: float = 0.0,
) -> None:
    cx, cy, cz = center
    step_z = pitch if pitch is not None else minor_r * 1.95
    z0 = cz - (turns - 1) * step_z * 0.5
    for i in range(turns):
        ang_x = tilt_x + (0.06 if i % 2 == 0 else -0.05)
        ang_y = tilt_y + (0.04 if i % 2 == 0 else -0.04)
        cb.torus(
            radius,
            minor_r,
            segs,
            4,
            (cx, cy, z0 + i * step_z),
            hex_color,
            rot=(ang_x, ang_y, i * 0.4),
            slot=slot,
            jitter=0.04,
        )


def add_catenary_tube(
    cb: bc.CraftBuilder,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    sag: float,
    radius: float,
    steps: int,
    segs: int,
    hex_color: int,
    slot: str = "matte",
) -> None:
    pts: list[tuple[float, float, float]] = []
    for i in range(steps + 1):
        t = i / steps
        x = p0[0] + (p1[0] - p0[0]) * t
        y = p0[1] + (p1[1] - p0[1]) * t
        z = p0[2] + (p1[2] - p0[2]) * t - sag * 4.0 * t * (1.0 - t)
        pts.append((x, y, z))
    cb.tube(pts, radius, segs, hex_color, slot=slot, jitter=0.04)


def add_turned_handle(
    cb: bc.CraftBuilder,
    base: tuple[float, float, float],
    axis: str,
    length: float,
    hex_wood: int,
    hex_metal: int,
) -> None:
    """Ergonomic turned wooden grip handle with metal ferrule & end rivet."""
    bx, by, bz = base
    if axis == "X+":
        rot = (0.0, math.pi * 0.5, 0.0)
        cb.cyl(0.022, 0.022, 0.032, 8, (bx + 0.016, by, bz), hex_metal, rot=rot, slot="metal")
        cb.cyl(0.029, 0.021, length * 0.55, 8, (bx + 0.032 + length * 0.275, by, bz), hex_wood, rot=rot, slot="matte")
        cb.cyl(0.018, 0.029, length * 0.45, 8, (bx + 0.032 + length * 0.775, by, bz), hex_wood, rot=rot, slot="matte")
        cb.cyl(0.015, 0.015, 0.018, 8, (bx + 0.032 + length + 0.006, by, bz), hex_metal, rot=rot, slot="metal")
    elif axis == "Y-":
        rot = (math.pi * 0.5, 0.0, 0.0)
        cb.cyl(0.022, 0.022, 0.032, 8, (bx, by - 0.016, bz), hex_metal, rot=rot, slot="metal")
        cb.cyl(0.029, 0.021, length * 0.55, 8, (bx, by - 0.032 - length * 0.275, bz), hex_wood, rot=rot, slot="matte")
        cb.cyl(0.018, 0.029, length * 0.45, 8, (bx, by - 0.032 - length * 0.775, bz), hex_wood, rot=rot, slot="matte")
        cb.cyl(0.015, 0.015, 0.018, 8, (bx, by - 0.032 - length - 0.006, bz), hex_metal, rot=rot, slot="metal")


# ─────────────────────────────────────────────────────────────────────────────
# 1. PROP_WINDMILL_CRANK  (Target H: 1.4 m, <= 3000 tris, <= 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def build_windmill_crank() -> None:
    cb = make_builder(
        "PROP_WINDMILL_CRANK",
        seed=501,
        slots=[
            ("matte", bc.create_vertex_color_material("WMCrank_Matte", 0.86, 0.02)),
            ("metal", bc.create_vertex_color_material("WMCrank_Metal", 0.40, 0.42)),
        ],
    )

    # Parallel A-frame trestle legs at X = ±0.34, runner skids along Y
    leg_x = 0.34
    for sx in (-1.0, 1.0):
        px = sx * leg_x
        # Runner skid along Y resting at Z = 0
        cb.box((0.12, 0.84, 0.095), (px, 0.0, 0.0475), WOOD_WARM)
        # Raised end foot blocks on skid
        for sy in (-1.0, 1.0):
            cb.box((0.125, 0.14, 0.115), (px, sy * 0.36, 0.0575), WOOD_DARK)
        # Main vertical upright post
        cb.box((0.115, 0.12, 0.92), (px, 0.0, 0.54), WOOD_WARM, ao_base_z=0.0, ao_height=0.35, ao_strength=0.22)
        # Front & back angled A-frame diagonal braces
        for sy in (-1.0, 1.0):
            cb.box((0.088, 0.085, 0.52), (px, sy * 0.185, 0.28), WOOD_LIGHT, rot=(sy * 0.62, 0.0, 0.0))
            cb.cyl(0.016, 0.016, 0.13, 6, (px, sy * 0.28, 0.16), WOOD_DARK, rot=(0.0, math.pi * 0.5, 0.0))

        # Iron vertical bearing strap plates clamped to front & back of upper post
        for sy in (-1.0, 1.0):
            cb.box((0.08, 0.022, 0.23), (px, sy * 0.068, 0.82), IRON, slot="metal")
            for rz in (0.74, 0.88):
                cb.cyl(0.011, 0.011, 0.016, 5, (px, sy * 0.081, rz), IRON_DARK, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")

        # Side bearing pillow block protruding out the X side
        cb.cyl(0.048, 0.052, 0.045, 8, (px + sx * 0.065, 0.0, 0.86), IRON, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")

    # Lower horizontal stretcher beam connecting skids
    cb.box((0.68, 0.075, 0.075), (0.0, -0.22, 0.085), WOOD_DARK)
    cb.box((0.68, 0.075, 0.075), (0.0, 0.22, 0.085), WOOD_DARK)

    # Mid horizontal tie-beam joining both uprights with protruding tenon ends & wooden pegs
    cb.box((0.92, 0.095, 0.105), (0.0, 0.0, 0.34), WOOD_WARM)
    for sx in (-1.0, 1.0):
        cb.box((0.03, 0.04, 0.085), (sx * 0.425, 0.0, 0.34), WOOD_DARK)
        cb.cyl(0.016, 0.016, 0.15, 6, (sx * 0.34, 0.0, 0.34), WOOD_DARK, rot=(math.pi * 0.5, 0.0, 0.0))

    # Upper wooden cross-member carrying front flywheel & rear gear shaft bearings
    cb.box((0.76, 0.095, 0.105), (0.0, 0.0, 0.72), WOOD_WARM)

    # Main horizontal iron axle running along X across uprights & out right (+X) to detachable crank socket
    cb.cyl(0.028, 0.028, 0.96, 8, (0.01, 0.0, 0.86), IRON_BLUE, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")
    # Clearly visible empty square iron shaft boss protruding at X = +0.50 (matches PROP_CRANK_HANDLE socket!)
    cb.box((0.11, 0.068, 0.068), (0.485, 0.0, 0.86), IRON_DARK, slot="metal", bevel=0.005)
    cb.cyl(0.044, 0.044, 0.026, 8, (0.425, 0.0, 0.86), BRASS_DARK, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")
    cb.cyl(0.014, 0.014, 0.082, 6, (0.505, 0.0, 0.86), BRASS, slot="metal")
    # Center iron bearing hub linking the X axle to the Y flywheel/gear shaft
    cb.box((0.15, 0.48, 0.14), (0.0, 0.0, 0.86), IRON_DARK, slot="metal")
    # Lower rear iron bearing cross-bar carrying the lower meshed gear
    cb.box((0.72, 0.055, 0.065), (0.0, 0.10, 0.51), IRON_DARK, slot="metal")
    cb.cyl(0.028, 0.028, 0.24, 8, (0.0, 0.16, 0.51), IRON, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")

    min_z = min(v.co.z for v in cb.bm.verts)
    base_obj = cb.to_object("PROP_WINDMILL_CRANK", ground_to_zero=True)

    metal_mat = cb.materials[cb.mat_slots["metal"]]
    matte_mat = cb.materials[cb.mat_slots["matte"]]

    # 1. Right-side hand crank arm + turned wooden handle (rotates on Blender X -> glTF X)
    hc = make_builder("Spin_HandCrank", seed=521, slots=[("matte", matte_mat), ("metal", metal_mat)])
    hc.box((0.036, 0.06, 0.24), (0.50, 0.0, 0.75), IRON, slot="metal")
    hc.cyl(0.036, 0.036, 0.045, 8, (0.50, 0.0, 0.86), IRON_BLUE, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")
    hc.cyl(0.026, 0.026, 0.045, 8, (0.50, 0.0, 0.64), IRON_DARK, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")
    add_turned_handle(hc, (0.51, 0.0, 0.64), "X+", 0.17, WOOD_WARM, IRON)
    hc.shift_all(-0.50, 0.0, -0.86)
    crank_obj = hc.to_object("Spin_HandCrank", location=(0.50, 0.0, 0.86 - min_z), parent=base_obj)

    # 2. Large spoked S-curved iron flywheel on FRONT (-Y = -0.22, rotates on Blender Y -> glTF Z)
    wheel_r = 0.46
    wheel_y = -0.22
    wheel_z = 0.88
    fw = make_builder("Spin_Flywheel", seed=522, slots=[("matte", matte_mat), ("metal", metal_mat)])
    fw.cyl(0.035, 0.035, 0.14, 8, (0.0, -0.17, wheel_z), IRON_BLUE, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    fw.torus(wheel_r, 0.046, 20, 5, (0.0, wheel_y, wheel_z), IRON_BLUE, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    fw.cyl(0.095, 0.095, 0.09, 10, (0.0, wheel_y, wheel_z), IRON_BLUE, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    fw.cyl(0.056, 0.056, 0.12, 6, (0.0, wheel_y - 0.01, wheel_z), IRON_DARK, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    for i in range(6):
        base_a = (i / 6) * math.pi * 2.0 + 0.18
        pts: list[tuple[float, float, float]] = []
        for s in range(6):
            t = s / 5.0
            r = 0.08 + (wheel_r - 0.10) * t
            swirl = 0.24 * math.sin(t * math.pi * 1.15)
            ang = base_a + swirl
            pts.append((math.cos(ang) * r, wheel_y, wheel_z + math.sin(ang) * r))
        add_spoke_ribbon(fw, pts, 0.022, 0.022, IRON_BLUE, slot="metal")
    ha = math.radians(142)
    hx = math.cos(ha) * (wheel_r - 0.01)
    hz = wheel_z + math.sin(ha) * (wheel_r - 0.01)
    fw.cyl(0.036, 0.036, 0.075, 8, (hx, wheel_y - 0.02, hz), IRON_DARK, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    add_turned_handle(fw, (hx, wheel_y - 0.04, hz), "Y-", 0.19, WOOD_LIGHT, IRON)
    fw.shift_all(0.0, -wheel_y, -wheel_z)
    flywheel_obj = fw.to_object("Spin_Flywheel", location=(0.0, wheel_y, wheel_z - min_z), parent=base_obj)

    # 3. Two EXACT-meshed rear spur gears (center dist = 0.86 - 0.51 = 0.35 m = 0.165 + 0.185!)
    gu = make_builder("Gear_Upper", seed=523, slots=[("metal", metal_mat)])
    add_spur_gear(
        gu,
        center=(0.0, 0.0, 0.0),
        pitch_r=0.165,
        thickness=0.048,
        teeth=14,
        spokes=5,
        hex_color=IRON_DARK,
        slot="metal",
        rot_axis="Y",
        hub_r=0.048,
        rim_w=0.034,
    )
    upper_gear_obj = gu.to_object("Gear_Upper", location=(0.0, 0.20, 0.86 - min_z), parent=base_obj)

    gl = make_builder("Gear_Lower", seed=524, slots=[("metal", metal_mat)])
    add_spur_gear(
        gl,
        center=(0.0, 0.0, 0.0),
        pitch_r=0.185,
        thickness=0.048,
        teeth=16,
        spokes=5,
        hex_color=IRON,
        slot="metal",
        rot_axis="Y",
        hub_r=0.052,
        rim_w=0.036,
    )
    lower_gear_obj = gl.to_object("Gear_Lower", location=(0.0, 0.20, 0.51 - min_z), parent=base_obj)
    phase_offset = math.pi / 16.0

    # Bake seamless CrankTurn clip (16 s @ 30 fps = 480 frames -> 8 turns upper : -7 turns lower exact!)
    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        crank_obj,
        "CrankTurn",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (481, (math.pi * 16.0, 0.0, 0.0))]},
        interpolation="LINEAR",
    )
    bc.add_nla_keyframes(
        flywheel_obj,
        "CrankTurn",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (481, (0.0, math.pi * 16.0, 0.0))]},
        interpolation="LINEAR",
    )
    bc.add_nla_keyframes(
        upper_gear_obj,
        "CrankTurn",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (481, (0.0, math.pi * 16.0, 0.0))]},
        interpolation="LINEAR",
    )
    bc.add_nla_keyframes(
        lower_gear_obj,
        "CrankTurn",
        {"rotation_euler": [(1, (0.0, phase_offset, 0.0)), (481, (0.0, phase_offset - math.pi * 14.0, 0.0))]},
        interpolation="LINEAR",
    )

    bc.export_assembly(
        base_obj,
        [base_obj, crank_obj, flywheel_obj, upper_gear_obj, lower_gear_obj],
        os.path.join(OUT_DIR, "PROP_WINDMILL_CRANK.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 2. PROP_CHAPEL_MIRROR  (Target H: 1.9 m, <= 3000 tris, <= 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def build_chapel_mirror() -> None:
    mirror_mat = bc.create_vertex_color_material("CMirror_Glass", roughness=0.10, metallic=0.72)
    cb = make_builder(
        "PROP_CHAPEL_MIRROR",
        seed=502,
        slots=[
            ("matte", bc.create_vertex_color_material("CMirror_Matte", 0.88, 0.02)),
            ("metal", bc.create_vertex_color_material("CMirror_Metal", 0.38, 0.42)),
            ("mirror", mirror_mat),
        ],
    )

    # Octagonal Gothic stone pedestal (Z = 0.00 .. 0.84)
    cb.cyl(0.32, 0.34, 0.10, 8, (0, 0, 0.05), STONES[1], ao_base_z=0.0, ao_height=0.22, ao_strength=0.25)
    cb.cyl(0.28, 0.315, 0.055, 8, (0, 0, 0.127), STONES[2])
    cb.cyl(0.245, 0.255, 0.53, 8, (0, 0, 0.42), STONES[0], ao_base_z=0.15, ao_height=0.24, ao_strength=0.18)
    cb.cyl(0.30, 0.26, 0.06, 8, (0, 0, 0.715), STONES[3])
    cb.cyl(0.31, 0.305, 0.09, 8, (0, 0, 0.79), STONES[2])

    # Gothic pointed-arch recessed traceried frames on all 8 octagonal faces (crisp, zero bevel waste)
    for i in range(8):
        ang = (i + 0.5) * (math.pi * 2.0 / 8.0)
        ca, sa = math.cos(ang), math.sin(ang)
        r_face = 0.236
        for side in (-1.0, 1.0):
            tx, ty = -sa * side * 0.068, ca * side * 0.068
            cb.box((0.024, 0.024, 0.41), (ca * r_face + tx, sa * r_face + ty, 0.415), STONES[2], rot=(0, 0, ang))
        cb.box((0.026, 0.155, 0.030), (ca * r_face, sa * r_face, 0.21), STONES[1], rot=(0, 0, ang))
        cb.box((0.026, 0.16, 0.028), (ca * r_face, sa * r_face, 0.63), STONES[2], rot=(0, 0, ang))
        # Crisp pointed Gothic ogive arch ribs (3 steps, 4 segs)
        for side in (-1.0, 1.0):
            pts: list[tuple[float, float, float]] = [
                (ca * (r_face + 0.004) - sa * (side * 0.068), sa * (r_face + 0.004) + ca * (side * 0.068), 0.48),
                (ca * (r_face + 0.004) - sa * (side * 0.044), sa * (r_face + 0.004) + ca * (side * 0.044), 0.555),
                (ca * (r_face + 0.004), sa * (r_face + 0.004), 0.61),
            ]
            cb.tube(pts, 0.011, 4, STONES[3], slot="matte")

    min_z = min(v.co.z for v in cb.bm.verts)
    pedestal_obj = cb.to_object("PROP_CHAPEL_MIRROR", ground_to_zero=True)
    metal_mat = cb.materials[cb.mat_slots["metal"]]

    # 1. Turntable + brass pillow blocks + U-shaped gimbal yoke (yaws on Blender Z -> glTF Y)
    yt = make_builder("Pivot_Turntable", seed=531, slots=[("metal", metal_mat)])
    yt.cyl(0.18, 0.21, 0.038, 12, (0, 0, 0.854), BRASS_DARK, slot="metal")
    yt.cyl(0.14, 0.175, 0.042, 12, (0, 0, 0.894), BRASS, slot="metal")
    yt.cyl(0.115, 0.125, 0.036, 10, (0, 0, 0.933), BRASS_BRIGHT, slot="metal")

    for sx in (-1.0, 1.0):
        yt.box((0.040, 0.095, 0.12), (sx * 0.088, 0.0, 1.00), BRASS, slot="metal")
        yt.cyl(0.044, 0.044, 0.040, 8, (sx * 0.088, 0.0, 1.02), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    yt.cyl(0.048, 0.048, 0.165, 8, (0, 0, 1.02), BRASS_DARK, rot=(0, math.pi * 0.5, 0), slot="metal")
    yt.cyl(0.064, 0.064, 0.034, 10, (0, 0, 1.02), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    yt.cyl(0.040, 0.048, 0.06, 8, (0, 0, 1.08), BRASS, slot="metal")

    mz = 1.50
    yoke_r = 0.435
    yoke_pts: list[tuple[float, float, float]] = []
    for i in range(13):
        a = math.pi + (i / 12.0) * math.pi
        yoke_pts.append((math.cos(a) * yoke_r, 0.0, mz + math.sin(a) * yoke_r))
    yt.tube(yoke_pts, 0.021, 5, BRASS, slot="metal")
    for sx in (-1.0, 1.0):
        yt.cyl(0.040, 0.040, 0.075, 8, (sx * yoke_r, 0.0, mz), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    yt.shift_all(0.0, 0.0, -0.835)
    yoke_obj = yt.to_object("Pivot_Turntable", location=(0.0, 0.0, 0.835 - min_z), parent=pedestal_obj)

    # 2. Side hand crank child of turntable (spins on Blender X -> glTF X)
    mc = make_builder("Spin_HandCrank", seed=532, slots=[("matte", cb.materials[cb.mat_slots["matte"]]), ("metal", metal_mat)])
    mc.cyl(0.020, 0.020, 0.21, 6, (0.195, 0.0, 1.02), BRASS, rot=(0, math.pi * 0.5, 0), slot="metal")
    mc.box((0.026, 0.044, 0.145), (0.30, 0.0, 0.958), BRASS, slot="metal")
    mc.cyl(0.024, 0.024, 0.034, 6, (0.30, 0.0, 1.02), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    add_turned_handle(mc, (0.305, 0.0, 0.892), "X+", 0.15, BRASS_DARK, BRASS_BRIGHT)
    mc.shift_all(-0.30, 0.0, -1.02)
    m_crank_obj = mc.to_object("Spin_HandCrank", location=(0.30, 0.0, 1.02 - 0.835), parent=yoke_obj)

    # 3. Mirror bezel + silver reflective glass disc child of turntable (tilts on Blender X -> glTF X)
    md = make_builder("Pivot_MirrorDisc", seed=533, slots=[("metal", metal_mat), ("mirror", mirror_mat)])
    for sx in (-1.0, 1.0):
        md.cyl(0.024, 0.024, 0.095, 6, (sx * (yoke_r + 0.048), 0.0, mz), BRASS_DARK, rot=(0, math.pi * 0.5, 0), slot="metal")
        md.cyl(0.038, 0.030, 0.034, 8, (sx * (yoke_r + 0.088), 0.0, mz), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    frame_r = 0.362
    md.torus(frame_r, 0.048, 20, 6, (0, 0, mz), BRASS, rot=(math.pi * 0.5, 0, 0), slot="metal")
    md.torus(0.312, 0.015, 16, 4, (0, -0.028, mz), BRASS_DARK, rot=(math.pi * 0.5, 0, 0), slot="metal")
    md.torus(0.312, 0.015, 16, 4, (0, 0.028, mz), BRASS_DARK, rot=(math.pi * 0.5, 0, 0), slot="metal")
    for i in range(8):
        if i % 2 == 0:
            continue
        a = (i / 8.0) * math.pi * 2.0
        for sy in (-1.0, 1.0):
            md.cyl(0.013, 0.013, 0.014, 6, (math.cos(a) * frame_r, sy * 0.045, mz + math.sin(a) * frame_r), BRASS_BRIGHT, rot=(math.pi * 0.5, 0, 0), slot="metal")
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0
        cx = math.cos(a) * 0.340
        cz = mz + math.sin(a) * 0.340
        md.box((0.064, 0.106, 0.064), (cx, 0.0, cz), BRASS_BRIGHT, rot=(0, math.pi * 0.25 - a, 0), slot="metal")
    md.cyl(0.320, 0.320, 0.056, 18, (0, 0, mz), MIRROR_GLASS, rot=(math.pi * 0.5, 0, 0), slot="mirror", jitter=0.01, smooth=True)
    for sy in (-1.0, 1.0):
        md.cyl(0.285, 0.312, 0.014, 16, (0, sy * 0.032, mz), MIRROR_GLASS, rot=(math.pi * 0.5 if sy < 0 else -math.pi * 0.5, 0, 0), slot="mirror", jitter=0.01, smooth=True)
    md.shift_all(0.0, 0.0, -mz)
    mirror_obj = md.to_object("Pivot_MirrorDisc", location=(0.0, 0.0, mz - 0.835), parent=yoke_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        yoke_obj,
        "AimPreview",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (60, (0.0, 0.0, 0.65)),
                (120, (0.0, 0.0, -0.65)),
                (181, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        mirror_obj,
        "AimPreview",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (45, (0.28, 0.0, 0.0)),
                (135, (-0.28, 0.0, 0.0)),
                (181, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        m_crank_obj,
        "AimPreview",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (181, (math.pi * 4.0, 0.0, 0.0))]},
        interpolation="LINEAR",
    )

    bc.export_assembly(
        pedestal_obj,
        [pedestal_obj, yoke_obj, m_crank_obj, mirror_obj],
        os.path.join(OUT_DIR, "PROP_CHAPEL_MIRROR.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 3. PROP_PATH_LANTERN  (Target H: 2.8 m, <= 1800 tris, <= 3 draw calls, Lit!)
# ─────────────────────────────────────────────────────────────────────────────
def build_path_lantern() -> None:
    cb = make_builder(
        "PROP_PATH_LANTERN",
        seed=503,
        slots=[
            ("matte", bc.create_vertex_color_material("PLant_Matte", 0.86, 0.02)),
            ("metal", bc.create_vertex_color_material("PLant_Metal", 0.36, 0.56)),
            ("emissive", create_amber_emissive_material("PLant_Emissive", GLOW_HEX, 1.35)),
        ],
    )

    # Tapered octagonal wooden pole (Z = 0.00 .. 2.74)
    cb.cyl(0.056, 0.072, 2.68, 8, (0, 0, 1.38), 0x8A5D3B, ao_base_z=0.0, ao_height=0.5, ao_strength=0.22)

    # Bottom brass ferrule cap + top stepped finial cap
    cb.cyl(0.078, 0.082, 0.14, 8, (0, 0, 0.07), BRASS, slot="metal")
    cb.cyl(0.068, 0.072, 0.06, 10, (0, 0, 2.72), BRASS, slot="metal")
    cb.cyl(0.078, 0.070, 0.055, 10, (0, 0, 2.775), BRASS_BRIGHT, slot="metal")

    # Mid-pole wrapped leather grip (Z = 1.15 .. 1.85) with top & bottom riveted collars
    cb.cyl(0.072, 0.074, 0.66, 10, (0, 0, 1.50), 0x7B4E31)
    for cz in (1.16, 1.84):
        cb.cyl(0.082, 0.082, 0.065, 10, (0, 0, cz), LEATHER_DARK)
        # 4 brass rivets around each collar
        for i in range(4):
            a = (i / 4.0) * math.pi * 2.0 + math.pi * 0.25
            cb.sphere(0.012, (math.cos(a) * 0.082, math.sin(a) * 0.082, cz), BRASS_BRIGHT, subdiv=1, slot="metal")

    # Criss-crossing helical leather wrap straps around grip
    for sign in (-1.0, 1.0):
        for start_i in range(2):
            pts: list[tuple[float, float, float]] = []
            a0 = start_i * math.pi
            for s in range(11):
                t = s / 10.0
                ang = a0 + sign * t * math.pi * 1.65
                zz = 1.20 + t * 0.60
                pts.append((math.cos(ang) * 0.077, math.sin(ang) * 0.077, zz))
            cb.tube(pts, 0.015, 5, LEATHER_DARK if sign > 0 else LEATHER)

    # Two riveted brass bracket collar bands near top of pole
    for cz in (2.28, 2.58):
        cb.cyl(0.074, 0.074, 0.078, 10, (0, 0, cz), BRASS, slot="metal")
        for i in range(4):
            a = (i / 4.0) * math.pi * 2.0
            cb.sphere(0.011, (math.cos(a) * 0.075, math.sin(a) * 0.075, cz), BRASS_BRIGHT, subdiv=1, slot="metal")

    # Scrolled brass shepherd's-hook bracket extending toward FRONT (-Y)
    arm_pts = [
        (0.0, -0.04, 2.58),
        (0.0, -0.22, 2.58),
        (0.0, -0.40, 2.56),
        (0.0, -0.47, 2.49),
        (0.0, -0.52, 2.44),
        (0.0, -0.56, 2.49),
        (0.0, -0.54, 2.55),
    ]
    cb.tube(arm_pts, 0.024, 6, BRASS_BRIGHT, slot="metal")

    # Graceful S-scroll brace sweeping from lower collar (Z=2.28) up into arm underside
    scroll_pts = [
        (0.0, -0.04, 2.28),
        (0.0, -0.14, 2.29),
        (0.0, -0.20, 2.38),
        (0.0, -0.22, 2.48),
        (0.0, -0.32, 2.56),
    ]
    cb.tube(scroll_pts, 0.018, 6, BRASS, slot="metal")
    # Small decorative scroll curl at lower elbow
    cb.torus(0.042, 0.013, 10, 5, (0.0, -0.14, 2.26), BRASS_DARK, rot=(0, math.pi * 0.5, 0), arc=math.pi * 1.45, slot="metal")

    # Hanging ring from hook tip (lantern body split cleanly below as Sway_Lantern child!)
    hy = -0.50
    cb.torus(0.042, 0.012, 10, 5, (0.0, hy, 2.415), BRASS, rot=(0, math.pi * 0.5, 0), slot="metal")

    min_z = min(v.co.z for v in cb.bm.verts)
    pole_obj = cb.to_object("PROP_PATH_LANTERN", ground_to_zero=True)

    # Articulated swaying brass lantern pivoted directly at hook ring (0, -0.50, 2.415)
    lb = make_builder(
        "Sway_Lantern",
        seed=553,
        slots=[
            ("metal", cb.materials[cb.mat_slots["metal"]]),
            ("emissive", cb.materials[cb.mat_slots["emissive"]]),
        ],
    )
    lb.cyl(0.024, 0.048, 0.045, 4, (0, hy, 2.36), BRASS_BRIGHT, rot=(0, 0, math.pi * 0.25), slot="metal")
    lb.cyl(0.048, 0.135, 0.085, 4, (0, hy, 2.30), BRASS, rot=(0, 0, math.pi * 0.25), slot="metal")
    lb.cyl(0.145, 0.145, 0.028, 4, (0, hy, 2.25), BRASS_DARK, rot=(0, 0, math.pi * 0.25), slot="metal")
    lb.cyl(0.105, 0.078, 0.22, 4, (0, hy, 2.13), GLOW_BASE, rot=(0, 0, math.pi * 0.25), slot="emissive", jitter=0.0)
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0 + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        p_top = (ca * 0.125, hy + sa * 0.125, 2.24)
        p_bot = (ca * 0.095, hy + sa * 0.095, 2.00)
        lb.tube([p_top, p_bot], 0.015, 5, BRASS_DARK, slot="metal")
    lb.cyl(0.115, 0.125, 0.035, 4, (0, hy, 1.995), BRASS, rot=(0, 0, math.pi * 0.25), slot="metal")
    lb.cyl(0.125, 0.102, 0.032, 4, (0, hy, 1.965), BRASS_DARK, rot=(0, 0, math.pi * 0.25), slot="metal")
    lb.shift_all(0.0, -hy, -2.415)
    lantern_obj = lb.to_object("Sway_Lantern", location=(0.0, hy, 2.415 - min_z), parent=pole_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        lantern_obj,
        "IdleSway",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (30, (0.07, 0.09, 0.0)),
                (60, (-0.07, -0.09, 0.0)),
                (90, (0.05, 0.05, 0.0)),
                (121, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        pole_obj,
        [pole_obj, lantern_obj],
        os.path.join(OUT_DIR, "PROP_PATH_LANTERN.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 4. STRUCT_FOOTBRIDGE  (Target H: 1.8 m, <= 3500 tris, <= 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def build_footbridge() -> None:
    cb = make_builder(
        "STRUCT_FOOTBRIDGE",
        seed=504,
        slots=[
            ("matte", bc.create_vertex_color_material("FBridge_Matte", 0.88, 0.02)),
            ("painted", bc.create_vertex_color_material("FBridge_Accent", 0.84, 0.02)),
        ],
    )

    bridge_w = 2.06
    post_x = 1.02
    span_half = 2.55

    def arch_z(y: float) -> float:
        t = y / span_half
        return 0.42 + 0.44 * max(0.0, 1.0 - t * t)

    # 3 pairs of sturdy round timber pilings (outer shorter, center taller ~1.80 m)
    posts = [
        (-2.05, 1.48),
        (0.0, 1.79),
        (2.05, 1.48),
    ]
    for py, top_z in posts:
        for sx in (-1.0, 1.0):
            px = sx * post_x
            cb.cyl(0.118, 0.132, top_z, 8, (px, py, top_z * 0.5), WOOD_WARM, ao_base_z=0.0, ao_height=0.45, ao_strength=0.25)
            # Subtle flat chamfer cap
            cb.cyl(0.108, 0.118, 0.04, 8, (px, py, top_z + 0.015), WOOD_LIGHT)
            # Hemp rope wrapping near post top (for railing lashings)
            add_rope_wrap(cb, (px, py, top_z - 0.17), 0.132, 2, 0.028, ROPE, slot="painted", segs=8)
            # Teal-blue X-lashing rope around stringer joint height!
            jz = arch_z(py) - 0.06
            cb.torus(0.140, 0.026, 8, 4, (px, py, jz), ROPE_TEAL, rot=(0.38, 0.28, 0.0), slot="painted")
            cb.torus(0.140, 0.026, 8, 4, (px, py, jz), ROPE_TEAL, rot=(-0.38, -0.28, 0.0), slot="painted")

    # 2 heavy curved longitudinal stringer beams under the deck
    for sx in (-1.0, 1.0):
        bx = sx * 0.80
        segs = 8
        for i in range(segs):
            y0 = -span_half + (2.0 * span_half * i) / segs
            y1 = -span_half + (2.0 * span_half * (i + 1)) / segs
            z0, z1 = arch_z(y0) - 0.11, arch_z(y1) - 0.11
            ym = (y0 + y1) * 0.5
            zm = (z0 + z1) * 0.5
            slen = math.hypot(y1 - y0, z1 - z0) + 0.05
            ang = math.atan2(z1 - z0, y1 - y0)
            cb.box((0.16, slen, 0.18), (bx, ym, zm), WOOD_DARK, rot=(ang, 0, 0))

    # Diagonal knee braces framing underside arch from posts into stringers
    brace_specs = [
        (-2.05, -1.25),
        (0.0, -0.78),
        (0.0, 0.78),
        (2.05, 1.25),
    ]
    for sx in (-1.0, 1.0):
        bx = sx * 0.88
        for py_base, py_top in brace_specs:
            p0 = (bx, py_base, 0.18)
            p1 = (bx, py_top, arch_z(py_top) - 0.16)
            cb.tube([p0, p1], 0.072, 5, WOOD_DARK)

    # Cross-beams tying left/right pilings under the ends
    for py in (-2.05, 0.0, 2.05):
        cb.box((bridge_w + 0.10, 0.14, 0.13), (0.0, py, arch_z(py) - 0.22), WOOD_DARK)

    # 14 weathered staggered transverse deck planks curving smoothly across the arch!
    plank_count = 14
    for i in range(plank_count):
        f = (i + 0.5) / plank_count
        py = -span_half + f * (2.0 * span_half)
        pz = arch_z(py) + 0.04
        slope = -2.0 * 0.44 * (py / (span_half * span_half))
        ang_x = math.atan(slope) + cb.rng.uniform(-0.015, 0.015)
        pw = bridge_w + cb.rng.uniform(-0.08, 0.12)
        pd = 0.295 + cb.rng.uniform(-0.025, 0.022)
        cb.box(
            (pw, pd, 0.085),
            (cb.rng.uniform(-0.04, 0.04), py, pz + cb.rng.uniform(-0.008, 0.012)),
            cb.rng.choice(WOOD_PLANK),
            rot=(ang_x, cb.rng.uniform(-0.012, 0.012), cb.rng.uniform(-0.022, 0.022)),
            jitter=0.06,
        )

    # 4 sagging catenary rope railings between posts on both sides
    for sx in (-1.0, 1.0):
        rx = sx * post_x
        add_catenary_tube(cb, (rx, -2.05, 1.32), (rx, 0.0, 1.62), 0.24, 0.030, 6, 4, ROPE, slot="painted")
        add_catenary_tube(cb, (rx, 0.0, 1.62), (rx, 2.05, 1.32), 0.24, 0.030, 6, 4, ROPE, slot="painted")

    cb.finalize_and_export(os.path.join(OUT_DIR, "STRUCT_FOOTBRIDGE.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 5. PROP_SET_DOCK  (Target H: 1.2 m, <= 3000 tris, <= 4 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def add_buoy_float(
    cb: bc.CraftBuilder,
    pos: tuple[float, float, float],
    rot: tuple[float, float, float],
    radius: float,
    length: float,
) -> None:
    """Chunky striped wooden fishing float buoy: terracotta-orange / cream / teal-blue."""
    mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()

    def local_cyl(r_t: float, r_b: float, h: float, zc: float, col: int, slot: str = "painted") -> None:
        p = mat @ Vector((0, 0, zc))
        r = Euler(rot, "XYZ")
        cb.cyl(r_t, r_b, h, 8, (p.x, p.y, p.z), col, rot=(r.x, r.y, r.z), slot=slot, jitter=0.03)

    # 4 banded segments forming oval buoy body
    local_cyl(radius * 0.58, radius * 0.92, length * 0.22, length * 0.34, BUOY_ORANGE)
    local_cyl(radius * 0.92, radius * 0.98, length * 0.22, length * 0.12, BUOY_CREAM)
    local_cyl(radius * 0.98, radius * 0.88, length * 0.22, -length * 0.10, BUOY_TEAL)
    local_cyl(radius * 0.88, radius * 0.50, length * 0.22, -length * 0.32, BUOY_ORANGE)
    # Top & bottom wooden rope plugs
    local_cyl(radius * 0.28, radius * 0.45, 0.045, length * 0.45, WOOD_DARK, slot="matte")
    local_cyl(radius * 0.40, radius * 0.25, 0.04, -length * 0.44, WOOD_DARK, slot="matte")
    # Small bottom rope loop
    lp = mat @ Vector((0, 0, -length * 0.52))
    r = Euler(rot, "XYZ")
    cb.torus(0.035, 0.011, 8, 4, (lp.x, lp.y, lp.z), ROPE, rot=(r.x + math.pi * 0.5, r.y, r.z), slot="matte")


def build_dock_prop_set() -> None:
    cb = make_builder(
        "PROP_SET_DOCK",
        seed=505,
        slots=[
            ("matte", bc.create_vertex_color_material("DockSet_Matte", 0.88, 0.02)),
            ("painted", bc.create_vertex_color_material("DockSet_Painted", 0.72, 0.04)),
        ],
    )

    # Weathered 4-plank base dock pad (Z = 0.00 .. 0.09)
    for i in range(4):
        py = -0.30 + i * 0.205
        cb.box(
            (1.68 + cb.rng.uniform(-0.04, 0.04), 0.19, 0.072),
            (cb.rng.uniform(-0.02, 0.02), py, 0.055),
            cb.rng.choice(WOOD_GREY),
            jitter=0.06,
        )
    # Subtle sleeper cleats underneath so deck planks sit grounded cleanly at Z=0
    for sx in (-0.60, 0.60):
        cb.box((0.12, 0.76, 0.032), (sx, 0.0, 0.016), WOOD_DARK)

    # Heavy mooring bollard post on left side (X = -0.46, H = 1.20 m)
    bx, by = -0.46, 0.02
    cb.cyl(0.132, 0.145, 1.09, 10, (bx, by, 0.635), WOOD_WARM, ao_base_z=0.08, ao_height=0.35, ao_strength=0.22)
    cb.cyl(0.118, 0.132, 0.032, 10, (bx, by, 1.19), WOOD_LIGHT)

    # Bottom coiled mooring rope around bollard base + loose trailing rope end over front deck
    add_rope_wrap(cb, (bx, by, 0.155), 0.165, 2, 0.029, ROPE, slot="matte", segs=10)
    tail_pts = [
        (bx - 0.15, by - 0.05, 0.12),
        (bx - 0.22, by - 0.20, 0.115),
        (bx - 0.12, by - 0.34, 0.115),
        (bx + 0.02, by - 0.42, 0.105),
        (bx + 0.05, by - 0.50, 0.055),
    ]
    cb.tube(tail_pts, 0.022, 4, ROPE)

    # Upper coiled hitch rope around bollard top (hanging buoys split below as swaying children!)
    add_rope_wrap(cb, (bx, by, 0.88), 0.155, 2, 0.029, ROPE, slot="matte", segs=10)

    # Third striped buoy resting tilted against the wicker basket on the planks
    add_buoy_float(cb, (0.04, -0.16, 0.22), (0.15, -0.62, 0.35), 0.092, 0.32)

    # Woven wicker basket on right side (X = +0.44, H ≈ 0.44 m)
    kx, ky = 0.44, 0.02
    cb.cyl(0.275, 0.215, 0.40, 10, (kx, ky, 0.29), WICKER, ao_base_z=0.09, ao_height=0.22, ao_strength=0.25)
    cb.cyl(0.255, 0.22, 0.04, 10, (kx, ky, 0.475), WOOD_DARK)
    for r_i in range(5):
        t = r_i / 4.0
        rr = 0.224 + t * 0.058
        zz = 0.14 + t * 0.29
        cb.torus(rr, 0.020, 10, 4, (kx, ky, zz), WICKER if r_i % 2 == 0 else WOOD_WARM, slot="matte")
    cb.torus(0.285, 0.028, 12, 4, (kx, ky, 0.48), WOOD_LIGHT, slot="matte")
    for sx in (-1.0, 1.0):
        h_pts: list[tuple[float, float, float]] = []
        for s in range(5):
            a = (s / 4.0) * math.pi
            h_pts.append((kx + sx * (0.275 + math.sin(a) * 0.02), ky + math.cos(a) * 0.10, 0.49 + math.sin(a) * 0.115))
        cb.tube(h_pts, 0.020, 4, WOOD_DARK)

    # Draped diamond-mesh fishing net sweeping from bollard (Z=0.88) to basket lip (Z=0.49)
    def net_pt(u: float, v: float) -> tuple[float, float, float]:
        px = (bx + 0.12) * (1.0 - u) + (kx - 0.10) * u
        py = (by - 0.08 + v * 0.18) * (1.0 - u) + (ky - 0.26 + v * 0.30) * u
        pz_lin = 0.86 * (1.0 - u) + 0.48 * u
        sag = 0.16 * 4.0 * u * (1.0 - u) + 0.08 * math.sin(v * math.pi)
        return (px, py, max(0.20, pz_lin - sag))

    grid_n = 4
    for i in range(grid_n):
        u0 = i / (grid_n - 1)
        strand_v = [net_pt(u0, j / (grid_n - 1)) for j in range(grid_n)]
        cb.tube(strand_v, 0.009, 3, NET_SAGE, slot="painted")
        strand_u = [net_pt(j / (grid_n - 1), u0) for j in range(grid_n)]
        cb.tube(strand_u, 0.009, 3, NET_SAGE, slot="painted")

    # Hanging front net drape spilling gently over the front wicker basket rim
    drape_pts = [net_pt(1.0, v / 3.0) for v in range(4)]
    cb.tube(drape_pts, 0.011, 3, NET_SAGE, slot="painted")
    for dx in (-0.14, 0.02):
        cb.tube([(kx + dx, ky - 0.28, 0.48), (kx + dx + 0.05, ky - 0.30, 0.34), (kx + dx + 0.12, ky - 0.26, 0.47)], 0.009, 3, NET_SAGE, slot="painted")

    # Chunky cork floats spaced along front edge of fishing net
    for fu in (0.18, 0.46, 0.74):
        fp = net_pt(fu, 0.0)
        cb.cyl(0.032, 0.032, 0.055, 6, fp, CORK, rot=(0.2, 0.95, 0.1), slot="matte")

    min_z = min(v.co.z for v in cb.bm.verts)
    dock_obj = cb.to_object("PROP_SET_DOCK", ground_to_zero=True)
    d_slots = [("matte", cb.materials[cb.mat_slots["matte"]]), ("painted", cb.materials[cb.mat_slots["painted"]])]

    # Swaying left hanging buoy pivoted at bollard knot
    bl = make_builder("Sway_BuoyLeft", seed=555, slots=d_slots)
    add_buoy_float(bl, (bx - 0.22, by - 0.08, 0.52), (0.12, 0.18, 0.25), 0.095, 0.34)
    bl.tube([(bx - 0.13, by - 0.04, 0.84), (bx - 0.20, by - 0.07, 0.69)], 0.015, 4, ROPE)
    bl.shift_all(-(bx - 0.13), -(by - 0.04), -0.84)
    buoy_l = bl.to_object("Sway_BuoyLeft", location=(bx - 0.13, by - 0.04, 0.84 - min_z), parent=dock_obj)

    # Swaying front hanging buoy pivoted at bollard knot
    bf = make_builder("Sway_BuoyFront", seed=556, slots=d_slots)
    add_buoy_float(bf, (bx + 0.02, by - 0.21, 0.62), (0.18, -0.06, -0.15), 0.085, 0.30)
    bf.tube([(bx - 0.02, by - 0.14, 0.85), (bx + 0.01, by - 0.19, 0.76)], 0.014, 4, ROPE)
    bf.shift_all(-(bx - 0.02), -(by - 0.14), -0.85)
    buoy_f = bf.to_object("Sway_BuoyFront", location=(bx - 0.02, by - 0.14, 0.85 - min_z), parent=dock_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        buoy_l,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (30, (0.08, 0.08, 0.0)), (60, (-0.08, -0.08, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        buoy_f,
        "IdleSway",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (25, (-0.07, 0.06, 0.0)), (65, (0.07, -0.06, 0.0)), (91, (0.0, 0.0, 0.0))]},
        interpolation="BEZIER",
    )

    bc.export_assembly(
        dock_obj,
        [dock_obj, buoy_l, buoy_f],
        os.path.join(OUT_DIR, "PROP_SET_DOCK.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 6. PROP_SET_VILLAGE  (7 pcs, Target H: 2.8 m, <= 5000 tris, <= 7 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def build_village_fence(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    # 3 chamfered posts + 3 horizontal rails + diagonal cross braces + rope lashings
    for px_off in (-1.05, 0.0, 1.05):
        cb.box((0.14, 0.14, 1.15), (ox + px_off, oy, 0.575), WOOD_WARM, bevel=0.012, ao_base_z=0.0, ao_height=0.3, ao_strength=0.22)
    for rz in (0.28, 0.62, 0.96):
        cb.box((2.46, 0.065, 0.115), (ox, oy, rz), WOOD_LIGHT, bevel=0.008)
    # Diagonal braces across both bays
    cb.box((1.16, 0.055, 0.095), (ox - 0.525, oy - 0.02, 0.62), WOOD_WARM, rot=(0, -0.58, 0), bevel=0.006)
    cb.box((1.16, 0.055, 0.095), (ox + 0.525, oy - 0.02, 0.62), WOOD_WARM, rot=(0, 0.58, 0), bevel=0.006)
    # Hemp rope X-lashings at key intersections
    for px_off in (-1.05, 0.0, 1.05):
        for rz in (0.28, 0.96):
            cb.box((0.18, 0.17, 0.045), (ox + px_off, oy, rz), ROPE, rot=(0, 0.55, 0), slot="matte")


def build_village_crate(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    s = 0.74
    # Recessed inner box body
    cb.box((s - 0.08, s - 0.08, s - 0.08), (ox, oy, s * 0.5), WOOD_DARK)
    # Perimeter frame battens on all 4 vertical faces + top/bottom + diagonal brace
    for face_i in range(4):
        ang = face_i * math.pi * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        r = s * 0.5 - 0.028
        for sz in (-1.0, 1.0):
            cb.box((0.055, s, 0.09), (ox + ca * r, oy + sa * r, s * 0.5 + sz * (s * 0.5 - 0.045)), WOOD_WARM, rot=(0, 0, ang))
        for sl in (-1.0, 1.0):
            tx, ty = -sa * sl * (s * 0.5 - 0.045), ca * sl * (s * 0.5 - 0.045)
            cb.box((0.055, 0.09, s), (ox + ca * r + tx, oy + sa * r + ty, s * 0.5), WOOD_WARM, rot=(0, 0, ang))
        cb.box((0.048, s * 1.10, 0.085), (ox + ca * r, oy + sa * r, s * 0.5), WOOD_LIGHT, rot=(0.785, 0, ang))
    # Top planks
    for tp in (-0.22, 0.0, 0.22):
        cb.box((s - 0.04, 0.20, 0.05), (ox, oy + tp, s - 0.025), WOOD_WARM)
    # 8 bolted slate-iron corner brackets
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            for sz in (-1.0, 1.0):
                cb.box(
                    (0.11, 0.11, 0.11),
                    (ox + sx * (s * 0.5 - 0.03), oy + sy * (s * 0.5 - 0.03), s * 0.5 + sz * (s * 0.5 - 0.03)),
                    IRON,
                    slot="metal",
                )


def build_village_barrel(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    # Bulging multi-segment barrel profile
    cb.cyl(0.32, 0.26, 0.22, 12, (ox, oy, 0.11), WOOD_WARM, ao_base_z=0.0, ao_height=0.22, ao_strength=0.22)
    cb.cyl(0.34, 0.32, 0.22, 12, (ox, oy, 0.33), WOOD_LIGHT)
    cb.cyl(0.32, 0.34, 0.22, 12, (ox, oy, 0.55), WOOD_WARM)
    cb.cyl(0.26, 0.32, 0.22, 12, (ox, oy, 0.77), WOOD_WARM)
    # Recessed top lid rim
    cb.cyl(0.23, 0.23, 0.03, 12, (ox, oy, 0.875), WOOD_DARK)
    # 4 iron hoop bands
    for hz, hr in ((0.09, 0.295), (0.29, 0.342), (0.59, 0.342), (0.79, 0.295)):
        cb.cyl(hr, hr, 0.045, 12, (ox, oy, hz), IRON_BLUE, slot="metal")
    # Wooden front bung plug
    cb.cyl(0.036, 0.036, 0.05, 7, (ox, oy - 0.34, 0.44), WOOD_DARK, rot=(math.pi * 0.5, 0, 0))


def build_village_bench(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    # Splayed left & right bench legs
    for sx in (-1.0, 1.0):
        lx = ox + sx * 0.60
        cb.box((0.085, 0.10, 0.46), (lx, oy - 0.16, 0.22), WOOD_DARK, rot=(-0.18, 0, 0))
        cb.box((0.085, 0.10, 0.88), (lx, oy + 0.16, 0.43), WOOD_DARK, rot=(0.14, 0, 0))
        cb.box((0.08, 0.40, 0.075), (lx, oy, 0.38), WOOD_DARK)
    # Cross stretcher
    cb.box((1.22, 0.065, 0.065), (ox, oy, 0.18), WOOD_DARK)
    # 3 seat planks
    for sy_off in (-0.15, -0.02, 0.11):
        cb.box((1.54, 0.115, 0.055), (ox, oy + sy_off, 0.435), WOOD_WARM, bevel=0.006)
    # 2 angled backrest planks
    for bz, by_off in ((0.64, 0.20), (0.81, 0.225)):
        cb.box((1.54, 0.052, 0.135), (ox, oy + by_off, bz), WOOD_LIGHT, rot=(0.14, 0, 0), bevel=0.006)


def build_village_well(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    # Circular ashlar stone well wall (Z = 0..0.88)
    cb.cyl(0.68, 0.70, 0.86, 12, (ox, oy, 0.43), STONES[1], ao_base_z=0.0, ao_height=0.35, ao_strength=0.22)
    # Individual chunky protruding rim stones
    for i in range(10):
        a = (i / 10.0) * math.pi * 2.0
        cb.box(
            (0.28, 0.44, 0.16),
            (ox + math.cos(a) * 0.60, oy + math.sin(a) * 0.60, 0.86),
            STONES[i % len(STONES)],
            rot=(0, 0, a),
            bevel=0.02,
        )
    # Water disk recessed inside well
    cb.cyl(0.50, 0.50, 0.04, 10, (ox, oy, 0.78), WELL_WATER, slot="painted")

    # Timber support posts + diagonal braces carrying gable shingle roof (peak Z ≈ 2.80 m!)
    for sx in (-1.0, 1.0):
        px = ox + sx * 0.66
        cb.box((0.125, 0.125, 1.38), (px, oy, 1.48), WOOD_WARM, bevel=0.01)
        cb.box((0.085, 0.085, 0.52), (px - sx * 0.18, oy, 1.88), WOOD_DARK, rot=(0, -sx * 0.72, 0))
    # Horizontal roof ridge plate & tie beam
    cb.box((1.62, 0.11, 0.11), (ox, oy, 2.74), WOOD_DARK)

    # Pitched gable terracotta shingle roof (2 solid slopes + overlapping plank courses)
    for sy in (-1.0, 1.0):
        cb.box((1.78, 0.96, 0.10), (ox, oy + sy * 0.36, 2.40), TERRACOTTA[0], rot=(-sy * 0.68, 0, 0), slot="painted")
        for r in range(3):
            ry = oy + sy * (0.18 + r * 0.25)
            rz = 2.66 - r * 0.20
            cb.box((1.84, 0.24, 0.055), (ox, ry, rz), TERRACOTTA[r % len(TERRACOTTA)], rot=(-sy * 0.68, 0, 0), slot="painted")

    # Windlass axle + wrapped rope + iron side crank + hanging wooden bucket!
    cb.cyl(0.085, 0.085, 1.24, 8, (ox, oy, 1.48), WOOD_WARM, rot=(0, math.pi * 0.5, 0))
    add_rope_wrap(cb, (ox, oy, 1.48), 0.095, 4, 0.020, ROPE, segs=8, tilt_y=math.pi * 0.5)
    # Right-side iron crank arm & handle
    cb.box((0.03, 0.05, 0.28), (ox + 0.76, oy, 1.38), IRON, slot="metal")
    cb.cyl(0.026, 0.026, 0.18, 6, (ox + 0.85, oy, 1.26), IRON_DARK, rot=(0, math.pi * 0.5, 0), slot="metal")
    # Hanging bucket rope + wooden bucket
    cb.tube([(ox + 0.12, oy - 0.05, 1.42), (ox + 0.12, oy - 0.05, 1.12)], 0.014, 4, ROPE)
    cb.cyl(0.16, 0.125, 0.26, 9, (ox + 0.12, oy - 0.05, 1.00), WOOD_LIGHT)
    cb.cyl(0.155, 0.155, 0.028, 9, (ox + 0.12, oy - 0.05, 1.09), IRON_BLUE, slot="metal")


def build_village_signpost(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    cb.box((0.145, 0.145, 1.72), (ox, oy, 0.86), WOOD_WARM, bevel=0.014, ao_base_z=0.0, ao_height=0.3, ao_strength=0.22)
    # Right-pointing plank arrow (Z = 1.46)
    cb.box((0.76, 0.055, 0.21), (ox + 0.24, oy - 0.09, 1.46), WOOD_LIGHT, bevel=0.008)
    cb.prism_xz([(ox + 0.61, 1.355), (ox + 0.78, 1.46), (ox + 0.61, 1.565)], 0.055, oy - 0.09, WOOD_LIGHT)
    # Left-pointing plank arrow (Z = 1.18)
    cb.box((0.72, 0.055, 0.20), (ox - 0.22, oy - 0.09, 1.18), WOOD_WARM, bevel=0.008)
    cb.prism_xz([(ox - 0.57, 1.08), (ox - 0.74, 1.18), (ox - 0.57, 1.28)], 0.055, oy - 0.09, WOOD_WARM)


def build_village_bread_stall(cb: bc.CraftBuilder, ox: float, oy: float) -> None:
    w, d = 1.96, 1.08
    # Counter base box with front lip
    cb.box((w, d, 0.74), (ox, oy, 0.37), WOOD_WARM, ao_base_z=0.0, ao_height=0.25, ao_strength=0.22)
    cb.box((w + 0.10, d + 0.10, 0.085), (ox, oy, 0.76), WOOD_LIGHT, bevel=0.01)
    # 4 corner canopy posts (front/back match awning underside cleanly)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            ph = 1.84 if sy < 0 else 2.20
            cb.box((0.105, 0.105, ph), (ox + sx * (w * 0.5 - 0.06), oy + sy * (d * 0.5 - 0.06), ph * 0.5), WOOD_DARK)
    # Slanted rear wooden shelves stocked with golden bread loaves!
    for sz, sy_off in ((1.02, 0.28), (1.36, 0.32)):
        cb.box((w - 0.18, 0.36, 0.055), (ox, oy + sy_off, sz), WOOD_LIGHT)
        for lx in (-0.64, -0.34, -0.02, 0.30, 0.62):
            cb.sphere(0.115, (ox + lx, oy + sy_off - 0.04, sz + 0.095), cb.rng.choice([BREAD_CRUST, BREAD_LIGHT]), scale=(1.25, 0.85, 0.65), subdiv=1, slot="painted")

    # 2 bread baskets sitting on front counter
    for bx_off in (-0.52, 0.42):
        cb.cyl(0.22, 0.17, 0.18, 8, (ox + bx_off, oy - 0.20, 0.89), WICKER)
        for j in range(3):
            cb.sphere(0.085, (ox + bx_off + (j - 1) * 0.08, oy - 0.20, 1.00), BREAD_LIGHT if j == 1 else BREAD_CRUST, scale=(1.1, 0.85, 0.7), subdiv=1, slot="painted")

    # Striped cream/tan fabric awning resting flush on front & back posts
    stripes = 7
    sw = (w + 0.24) / stripes
    for i in range(stripes):
        sx = ox - (w + 0.24) * 0.5 + (i + 0.5) * sw
        col = AWNING_CREAM if i % 2 == 0 else AWNING_TAN
        cb.box((sw + 0.01, 1.52, 0.065), (sx, oy - 0.08, 2.02), col, rot=(0.35, 0, 0), slot="painted")
        # Front scalloped valance flap hanging cleanly from awning front lip
        cb.box((sw + 0.01, 0.055, 0.20), (sx, oy - 0.77, 1.70), col, slot="painted")


def build_village_prop_set() -> None:
    cb = make_builder(
        "PROP_SET_VILLAGE",
        seed=506,
        slots=[
            ("matte", bc.create_vertex_color_material("VilSet_Matte", 0.88, 0.02)),
            ("painted", bc.create_vertex_color_material("VilSet_Painted", 0.72, 0.04)),
            ("metal", bc.create_vertex_color_material("VilSet_Metal", 0.40, 0.45)),
        ],
    )

    # Clean non-overlapping staggered lineup so all 7 pieces read clearly in FRONT (+Z)
    build_village_crate(cb, -4.45, -1.05)
    build_village_barrel(cb, -3.15, -1.05)
    build_village_fence(cb, -3.10, 1.15)
    build_village_bench(cb, -1.45, -1.05)
    build_village_well(cb, 0.45, 1.10)
    build_village_signpost(cb, 1.95, -1.05)
    build_village_bread_stall(cb, 3.80, 1.05)

    cb.finalize_and_export(os.path.join(OUT_DIR, "PROP_SET_VILLAGE.glb"), ground_to_zero=True)


def main() -> None:
    builders = [
        build_windmill_crank,
        build_chapel_mirror,
        build_path_lantern,
        build_footbridge,
        build_dock_prop_set,
        build_village_prop_set,
    ]
    for fn in builders:
        bc.reset_scene()
        fn()


if __name__ == "__main__":
    main()
