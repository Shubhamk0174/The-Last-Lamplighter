"""
Builds ALL 5 Batch 4 Great Lamps as crisp, manifold, 360°-ready Blender 5.3.1 GLBs
matching every detail of their reference sheets (with true warm amber emissive cores):
  - public/assets/models/LAMP_L1_VILLAGE.glb    (Village_great_lamp_asset_a21c57ac.png)
  - public/assets/models/LAMP_L2_ORCHARD.glb    (Iron_lamp_game_asset_design_95a0afbb.png)
  - public/assets/models/LAMP_L3_MARSH.glb      (Leaning_marsh_lamp_game_asset_e0f23398.png)
  - public/assets/models/LAMP_L4_CHAPEL.glb     (Chapel_lamp_game_asset_913cd977.png)
  - public/assets/models/LAMP_L5_LIGHTHOUSE.glb (Lighthouse_lamp_3D_game_asset_b9bbdf22.png)

Draw-call budget: <= 4 draw calls per lamp (matte, metal, emissive, glass).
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

# Warm, sunlit-readable palette matching reference sheets under PBR studio & dusk light.
STONES = [0xA49E92, 0x918D83, 0xB4AC9D, 0x807D74]
STONE_MOSS = 0x748262
IRON = 0x5D646E
IRON_LIGHT = 0x78808A
IRON_DARK = 0x454B53
BRASS = 0xD4A44D
BRASS_BRIGHT = 0xE6BF6A
COPPER = 0xA86948
MOSS = 0x628A42
LEAF_VINE = 0x6E8058
REED = 0x5D7E42
REED_BLADE = 0x76964E
CATTAIL = 0x6E4228
WAX = 0xE9DFC9
GLASS_CLEAR = 0xB8DCE2
GLOW_HEX = 0xFF9214
GLOW_BASE = 0xFFAE34


def create_amber_emissive_material(name: str, glow_hex: int = GLOW_HEX, strength: float = 1.35) -> bpy.types.Material:
    """Constant warm honey-amber emissive material so glTF exports proper warm emissiveFactor."""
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


def create_lamp_builder(asset_name: str, seed: int, glass_alpha: float = 0.34) -> bc.CraftBuilder:
    """CraftBuilder configured with exactly 4 slots: matte, metal, emissive, glass."""
    cb = bc.CraftBuilder(asset_name, seed=seed)
    cb.materials.clear()
    cb.mat_slots.clear()
    cb.add_mat("matte", bc.create_vertex_color_material(f"{asset_name}_Matte", 0.88, 0.02))
    # Balanced slate-metal PBR so forged iron stays readable instead of reflecting pitch-black.
    cb.add_mat("metal", bc.create_vertex_color_material(f"{asset_name}_Metal", 0.42, 0.38))
    cb.add_mat("emissive", create_amber_emissive_material(f"{asset_name}_Emissive", GLOW_HEX, 1.35))
    cb.add_mat("glass", bc.create_vertex_color_material(f"{asset_name}_Glass", 0.14, 0.18, alpha=glass_alpha))
    return cb


def add_leaf_blade(
    cb: bc.CraftBuilder,
    origin: tuple[float, float, float],
    direction: tuple[float, float, float],
    length: float,
    width: float,
    hex_color: int,
    slot: str = "matte",
    roll: float = 0.0,
) -> None:
    """Tapered diamond-teardrop curved botanical leaf (4 quads) — never a stiff rectangle."""
    d = Vector(direction).normalized()
    up_ref = Vector((0, 0, 1)) if abs(d.z) < 0.92 else Vector((1, 0, 0))
    right = d.cross(up_ref).normalized()
    up = right.cross(d).normalized()
    if abs(roll) > 1e-4:
        rm = Matrix.Rotation(roll, 3, d)
        right = rm @ right
        up = rm @ up

    o = Vector(origin)
    p_base = o
    p_mid_c = o + d * (length * 0.45) + up * (length * 0.08)
    p_mid_l = p_mid_c - right * (width * 0.52) - up * (width * 0.12)
    p_mid_r = p_mid_c + right * (width * 0.52) - up * (width * 0.12)
    p_tip = o + d * length - up * (length * 0.14)

    # Give thin double-sided diamond volume via slight thickness offset so backface culling never hides it.
    thick = max(0.008, width * 0.12)
    tmp = bmesh.new()
    v_b = tmp.verts.new(p_base)
    v_l = tmp.verts.new(p_mid_l)
    v_r = tmp.verts.new(p_mid_r)
    v_t = tmp.verts.new(p_tip)
    v_top = tmp.verts.new(p_mid_c + up * thick)
    v_bot = tmp.verts.new(p_mid_c - up * thick)

    tmp.faces.new((v_b, v_r, v_top))
    tmp.faces.new((v_b, v_top, v_l))
    tmp.faces.new((v_top, v_r, v_t))
    tmp.faces.new((v_top, v_t, v_l))
    tmp.faces.new((v_b, v_l, v_bot))
    tmp.faces.new((v_b, v_bot, v_r))
    tmp.faces.new((v_bot, v_l, v_t))
    tmp.faces.new((v_bot, v_t, v_r))

    cb._merge_tmp(tmp, hex_color, slot, jitter=0.06, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)


def add_apple_shape(
    cb: bc.CraftBuilder,
    center: tuple[float, float, float],
    radius: float,
    hex_color: int,
    slot: str = "metal",
    stem_dir: float = 1.0,
) -> None:
    """Smooth low-poly apple profile via lathe rings (indented top/bottom)."""
    tmp = bmesh.new()
    segs = 10
    profile = [
        (0.0, -0.78),
        (0.42, -0.88),
        (0.84, -0.52),
        (1.00, 0.02),
        (0.88, 0.56),
        (0.48, 0.86),
        (0.18, 0.72),
    ]
    rings: list[list[bmesh.types.BMVert]] = []
    cx, cy, cz = center
    for rr, zz in profile:
        if rr < 1e-4:
            rings.append([tmp.verts.new((cx, cy, cz + zz * radius))])
        else:
            ring: list[bmesh.types.BMVert] = []
            for i in range(segs):
                a = (i / segs) * math.pi * 2.0
                ring.append(tmp.verts.new((cx + math.cos(a) * rr * radius, cy + math.sin(a) * rr * radius, cz + zz * radius)))
            rings.append(ring)

    # Bottom pole fan
    bp = rings[0][0]
    for i in range(segs):
        ni = (i + 1) % segs
        tmp.faces.new((bp, rings[1][ni], rings[1][i]))
    # Side quads
    for k in range(1, len(rings) - 1):
        r0 = rings[k]
        r1 = rings[k + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            tmp.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    # Top recess cap
    tmp.faces.new(rings[-1])
    cb._merge_tmp(tmp, hex_color, slot, jitter=0.04, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=True)

    # Curved stem + tiny teardrop leaf
    stem_pts = [
        (cx, cy, cz + radius * 0.66),
        (cx + 0.015 * stem_dir, cy, cz + radius * 1.15),
        (cx + 0.045 * stem_dir, cy, cz + radius * 1.48),
    ]
    cb.tube(stem_pts, max(0.011, radius * 0.09), 5, IRON, slot="metal")
    add_leaf_blade(
        cb,
        (cx + 0.02 * stem_dir, cy, cz + radius * 1.05),
        (0.75 * stem_dir, 0.25, 0.65),
        radius * 1.15,
        radius * 0.56,
        hex_color,
        slot=slot,
        roll=0.25,
    )


def add_coursed_stone_plinth(cb: bc.CraftBuilder, w_bot: float, w_top: float, h: float, mossy: bool = False) -> None:
    """Slightly tapered 3-course ashlar stone pedestal matching L1/L4 reference sheets."""
    base_h = 0.20
    cap_h = 0.16
    body_h = h - base_h - cap_h
    # Stepped chamfered base
    cb.box((w_bot * 1.06, w_bot * 1.06, base_h), (0, 0, base_h * 0.5), STONES[3], bevel=0.035, ao_base_z=0, ao_height=0.24, ao_strength=0.22)
    # Tapered solid inner core so mortar crevices never leak light
    cb.cyl(w_top * 0.66, w_bot * 0.70, body_h + 0.04, 4, (0, 0, base_h + body_h * 0.5), STONES[3], rot=(0, 0, math.pi * 0.25))

    rows = 2
    row_h = body_h / rows
    for row in range(rows):
        t = (row + 0.5) / rows
        w = w_bot * (1.0 - t) + w_top * t
        rz = base_h + (row + 0.5) * row_h
        for side in range(4):
            ang = side * math.pi * 0.5
            ca, sa = math.cos(ang), math.sin(ang)
            offsets = (-0.21, 0.21) if row == 0 else (-0.24, 0.0, 0.24)
            bw = w * 0.43 if row == 0 else w * 0.29
            for j, off in enumerate(offsets):
                ox = ca * (w * 0.44) - sa * (off * w)
                oy = sa * (w * 0.44) + ca * (off * w)
                col = STONE_MOSS if (mossy and row == 0 and j == 0 and side in (0, 2)) else cb.rng.choice(STONES)
                cb.box((0.11, bw, row_h * 0.90), (ox, oy, rz), col, rot=(0, 0, ang))

    # Chamfered cornice capstone
    cb.box((w_top * 1.08, w_top * 1.08, cap_h), (0, 0, h - cap_h * 0.5), STONES[2], bevel=0.04)


def add_riveted_collar(cb: bc.CraftBuilder, z: float, r: float, h: float, color: int = IRON_LIGHT) -> None:
    cb.cyl(r, r, h, 8, (0, 0, z), color, slot="metal")
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        cb.sphere(0.022, (math.cos(a) * (r + 0.008), math.sin(a) * (r + 0.008), z), BRASS if i % 2 == 0 else IRON_LIGHT, subdiv=0, slot="metal")


def add_ogee_cap(
    cb: bc.CraftBuilder,
    z_base: float,
    r_base: float,
    height: float,
    color: int,
    tilt_rad: float = 0.0,
    x_off: float = 0.0,
    corner_spurs: bool = False,
) -> float:
    """Graceful 4-sided curved ogee roof cap with flared eaves matching all 4 lamp refs."""
    levels = [
        (r_base * 1.06, 0.00),
        (r_base * 1.24, 0.14),
        (r_base * 0.94, 0.36),
        (r_base * 0.62, 0.62),
        (r_base * 0.42, 0.78),
        (r_base * 0.20, 1.00),
    ]
    tmp = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    for rr, tt in levels:
        ring: list[bmesh.types.BMVert] = []
        for i in range(4):
            a = i * math.pi * 0.5 + math.pi * 0.25
            ring.append(tmp.verts.new((math.cos(a) * rr, math.sin(a) * rr, tt * height)))
        rings.append(ring)
    tmp.faces.new(list(reversed(rings[0])))
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(4):
            ni = (i + 1) % 4
            tmp.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    tmp.faces.new(rings[-1])
    mat = Matrix.Translation((x_off, 0, z_base)) @ Euler((0, tilt_rad, 0), "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
    cb._merge_tmp(tmp, color, "metal", jitter=0.04, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)

    if corner_spurs:
        for i in range(4):
            a = i * math.pi * 0.5 + math.pi * 0.25
            px = x_off + math.cos(a) * r_base * 1.02
            py = math.sin(a) * r_base * 1.02
            cb.cyl(0.008, 0.032, 0.11, 4, (px, py, z_base + height * 0.26), color, rot=(math.sin(a) * -0.45, math.cos(a) * 0.45, 0), slot="metal")

    return z_base + height


def add_lantern_cage(
    cb: bc.CraftBuilder,
    z_bot: float,
    h: float,
    r_bot: float,
    r_top: float,
    cap_color: int,
    frame_color: int = IRON,
    tilt_rad: float = 0.0,
    x_off: float = 0.0,
    bulb_style: str = "candle",
    corner_spurs: bool = False,
) -> float:
    """Classic tapered 4-sided lantern housing with wax candle/bulb + amber flame + ogee cap."""
    rot_m = Euler((0, tilt_rad, 0), "XYZ").to_matrix()

    def xf(lx: float, ly: float, lz: float) -> tuple[float, float, float]:
        v = rot_m @ Vector((lx, ly, lz))
        return (x_off + v.x, v.y, z_bot + v.z)

    # Molded iron bottom pan + rim
    cb.cyl(r_bot * 1.08, r_bot * 0.80, 0.11, 4, xf(0, 0, 0.03), frame_color, rot=(0, tilt_rad, math.pi * 0.25), slot="metal")
    cb.cyl(r_bot * 0.86, r_bot * 0.62, 0.09, 4, xf(0, 0, -0.04), IRON_DARK, rot=(0, tilt_rad, math.pi * 0.25), slot="metal")

    # Interior candle or filament bulb
    if bulb_style == "bulb":
        cb.cyl(0.055, 0.055, 0.10, 8, xf(0, 0, 0.13), BRASS, rot=(0, tilt_rad, 0), slot="metal")
        cb.sphere(0.105, xf(0, 0, h * 0.46), GLOW_BASE, scale=(0.95, 0.95, 1.32), subdiv=2, slot="emissive", smooth=True)
    else:
        # Wax candle seated in small brass cup + glowing teardrop flame
        cb.cyl(0.088, 0.072, 0.05, 8, xf(0, 0, 0.11), BRASS, rot=(0, tilt_rad, 0), slot="metal")
        cb.cyl(0.068, 0.072, h * 0.34, 8, xf(0, 0, 0.13 + h * 0.17), WAX, rot=(0, tilt_rad, 0), slot="matte", smooth=True)
        cb.sphere(0.068, xf(0, 0, 0.16 + h * 0.42), GLOW_BASE, scale=(0.82, 0.82, 1.68), subdiv=2, slot="emissive", smooth=True)

    # Translucent tapered glass panes
    cb.cyl(r_top * 0.96, r_bot * 0.96, h, 4, xf(0, 0, h * 0.5 + 0.04), GLASS_CLEAR, rot=(0, tilt_rad, math.pi * 0.25), slot="glass")

    # 4 corner iron mullions cleanly spanning pan -> upper cornice
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        p0 = xf(math.cos(a) * r_bot * 1.00, math.sin(a) * r_bot * 1.00, 0.04)
        p1 = xf(math.cos(a) * r_top * 1.02, math.sin(a) * r_top * 1.02, h + 0.06)
        cb.tube([p0, p1], 0.024, 5, frame_color, slot="metal")

    # Upper iron cornice rim
    cb.cyl(r_top * 1.12, r_top * 1.04, 0.08, 4, xf(0, 0, h + 0.06), frame_color, rot=(0, tilt_rad, math.pi * 0.25), slot="metal")

    # Flared ogee cap
    cap_top = add_ogee_cap(cb, z_bot + h + 0.08, r_top * 1.06, 0.40, cap_color, tilt_rad=tilt_rad, x_off=x_off, corner_spurs=corner_spurs)
    return cap_top


def add_scroll_arm(cb: bc.CraftBuilder, side: float, z: float, span: float, curl_tip: bool = False) -> None:
    """Ornate forged-iron bracket arm with S-scroll & lower spiral curl."""
    cb.box((span, 0.068, 0.072), (side * span * 0.5, 0, z), IRON, slot="metal", bevel=0.015)
    # Main sweeping brace curve
    pts = [
        (side * 0.11, 0, z - 0.42),
        (side * span * 0.22, 0, z - 0.18),
        (side * span * 0.46, 0, z - 0.04),
        (side * span * 0.78, 0, z - 0.02),
    ]
    cb.tube(pts, 0.026, 6, IRON, slot="metal")
    # Classic wrought-iron scroll volutes
    cb.torus(0.082, 0.02, 10, 5, (side * span * 0.34, 0, z - 0.28), IRON, rot=(math.pi * 0.5, 0, 0), arc=math.pi * 1.65, slot="metal")
    cb.torus(0.056, 0.017, 10, 5, (side * span * 0.62, 0, z - 0.11), IRON, rot=(math.pi * 0.5, 0, 0), arc=math.pi * 1.5, slot="metal")
    if curl_tip:
        tip_pts = [
            (side * span * 0.96, 0, z + 0.01),
            (side * (span + 0.08), 0, z + 0.07),
            (side * (span + 0.03), 0, z + 0.14),
        ]
        cb.tube(tip_pts, 0.024, 5, IRON, slot="metal")


def build_l1_village() -> None:
    bc.reset_scene()
    cb = create_lamp_builder("LAMP_L1_VILLAGE", seed=401)

    add_coursed_stone_plinth(cb, 0.96, 0.80, 0.84, mossy=True)
    cb.box((0.52, 0.52, 0.11), (0, 0, 0.89), IRON_DARK, slot="metal", bevel=0.02)

    # Tapered octagonal shaft + riveted mid collar
    cb.cyl(0.115, 0.175, 0.66, 8, (0, 0, 1.27), IRON, slot="metal")
    add_riveted_collar(cb, 1.58, 0.165, 0.16, IRON_LIGHT)
    cb.cyl(0.092, 0.122, 0.98, 8, (0, 0, 2.08), IRON, slot="metal")
    add_riveted_collar(cb, 2.50, 0.145, 0.18, IRON_LIGHT)

    # Twin ornate scroll cross-arms with curled outer hooks
    for sx in (-1.0, 1.0):
        add_scroll_arm(cb, sx, 2.52, 0.62, curl_tip=True)

    # Lantern cage + ogee brass cap + baluster finial (target ~3.7 m)
    cap_top = add_lantern_cage(cb, 2.60, 0.64, 0.25, 0.35, BRASS)
    cb.cyl(0.045, 0.068, 0.05, 8, (0, 0, cap_top + 0.02), BRASS, slot="metal")
    cb.sphere(0.072, (0, 0, cap_top + 0.10), BRASS_BRIGHT, scale=(1.0, 1.0, 1.18), subdiv=1, slot="metal", smooth=True)
    cb.cyl(0.012, 0.036, 0.11, 6, (0, 0, cap_top + 0.21), BRASS_BRIGHT, slot="metal")

    min_z = min(v.co.z for v in cb.bm.verts)
    lamp_obj = cb.to_object("LAMP_L1_VILLAGE", ground_to_zero=True)

    # Articulated hanging brass bell pivoted at the right-arm hook ring!
    bx, bz_arm = 0.46, 2.52
    bb = create_lamp_builder("Sway_Bell", seed=411)
    bb.materials = list(cb.materials)
    bb.mat_slots = dict(cb.mat_slots)
    bb.torus(0.044, 0.014, 10, 5, (bx, 0, bz_arm - 0.05), IRON, rot=(math.pi * 0.5, 0, 0), slot="metal")
    bb.torus(0.042, 0.014, 10, 5, (bx, 0, bz_arm - 0.11), BRASS, rot=(math.pi * 0.5, 0, math.pi * 0.5), slot="metal")
    bb.cyl(0.072, 0.098, 0.08, 12, (bx, 0, bz_arm - 0.17), BRASS, slot="metal", smooth=True)
    bb.cyl(0.098, 0.132, 0.16, 12, (bx, 0, bz_arm - 0.28), BRASS, slot="metal", smooth=True)
    bb.cyl(0.132, 0.195, 0.09, 12, (bx, 0, bz_arm - 0.39), BRASS_BRIGHT, slot="metal", smooth=True)
    bb.sphere(0.044, (bx, 0, bz_arm - 0.45), BRASS_BRIGHT, subdiv=1, slot="metal", smooth=True)
    bb.shift_all(-bx, 0.0, -(bz_arm - 0.02))
    bell_obj = bb.to_object("Sway_Bell", location=(bx, 0.0, bz_arm - 0.02 - min_z), parent=lamp_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        bell_obj,
        "IdleSway",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (30, (0.04, 0.10, 0.0)),
                (60, (-0.03, -0.10, 0.0)),
                (90, (0.03, 0.07, 0.0)),
                (121, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        lamp_obj,
        [lamp_obj, bell_obj],
        os.path.join(OUT_DIR, "LAMP_L1_VILLAGE.glb"),
        export_animations=True,
    )


def build_l2_orchard() -> None:
    bc.reset_scene()
    cb = create_lamp_builder("LAMP_L2_ORCHARD", seed=402)

    # Stepped mossy square stone base
    cb.box((0.88, 0.88, 0.17), (0, 0, 0.085), STONE_MOSS, bevel=0.035, ao_base_z=0, ao_height=0.22, ao_strength=0.22)
    cb.box((0.64, 0.64, 0.16), (0, 0, 0.25), STONES[0], bevel=0.03)

    # Fluted octagonal iron pedestal base with raised corner ribs
    cb.cyl(0.145, 0.225, 0.62, 8, (0, 0, 0.64), IRON, slot="metal")
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        cb.box((0.04, 0.06, 0.54), (math.cos(a) * 0.165, math.sin(a) * 0.165, 0.62), IRON_LIGHT, rot=(0, -0.11, a), slot="metal")
    cb.cyl(0.185, 0.185, 0.09, 8, (0, 0, 0.98), IRON_LIGHT, slot="metal")
    cb.cyl(0.078, 0.098, 1.48, 8, (0, 0, 1.76), IRON, slot="metal")
    add_riveted_collar(cb, 2.48, 0.135, 0.14, IRON_LIGHT)

    # Twin iron scroll cross-arms with pointed spear finials
    for sx in (-1.0, 1.0):
        add_scroll_arm(cb, sx, 2.48, 0.58, curl_tip=False)
        cb.cyl(0.012, 0.052, 0.16, 4, (sx * 0.65, 0, 2.48), IRON_LIGHT, rot=(0, sx * math.pi * 0.5, 0), slot="metal")

    # Graceful spiraling vine stem + 14 curved teardrop leaves following the spiral!
    vine_pts = []
    n_pts = 28
    for i in range(n_pts):
        t = i / (n_pts - 1)
        a = t * math.pi * 4.2 + 0.4
        r = 0.215 * (1.0 - t) ** 2 + 0.105 * (1.0 - (1.0 - t) ** 2)
        z = 0.56 + t * 1.80
        vine_pts.append((math.cos(a) * r, math.sin(a) * r, z))
    cb.tube(vine_pts, 0.018, 5, LEAF_VINE)
    for i in range(2, n_pts - 2, 2):
        vx, vy, vz = vine_pts[i]
        a = math.atan2(vy, vx)
        dir_xy = (math.cos(a + 0.35), math.sin(a + 0.35), 0.45 if i % 4 == 0 else -0.10)
        add_leaf_blade(cb, (vx, vy, vz), dir_xy, 0.18, 0.09, MOSS if i % 4 == 0 else LEAF_VINE, roll=0.25)

    # Lantern cage with bulb filament + flared ogee cap with corner spurs + sculpted apple finial!
    cap_top = add_lantern_cage(cb, 2.54, 0.62, 0.24, 0.34, IRON_LIGHT, bulb_style="bulb", corner_spurs=True)
    add_apple_shape(cb, (0, 0, cap_top + 0.125), 0.145, BRASS_BRIGHT, slot="metal", stem_dir=1.0)

    min_z = min(v.co.z for v in cb.bm.verts)
    lamp_obj = cb.to_object("LAMP_L2_ORCHARD", ground_to_zero=True)

    # Articulated hanging golden-bronze apple charm (-X left arm)
    ab = create_lamp_builder("Sway_AppleCharm", seed=412)
    ab.materials = list(cb.materials)
    ab.mat_slots = dict(cb.mat_slots)
    ab.torus(0.038, 0.012, 8, 4, (-0.44, 0, 2.42), IRON, rot=(math.pi * 0.5, 0, 0), slot="metal")
    ab.cyl(0.012, 0.012, 0.10, 5, (-0.44, 0, 2.34), IRON, slot="metal")
    add_apple_shape(ab, (-0.44, 0, 2.20), 0.105, BRASS, slot="metal", stem_dir=-1.0)
    ab.shift_all(0.44, 0.0, -2.45)
    charm_obj = ab.to_object("Sway_AppleCharm", location=(-0.44, 0.0, 2.45 - min_z), parent=lamp_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        charm_obj,
        "IdleSway",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (30, (0.05, 0.14, 0.0)),
                (60, (-0.04, -0.14, 0.0)),
                (90, (0.03, 0.08, 0.0)),
                (121, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        lamp_obj,
        [lamp_obj, charm_obj],
        os.path.join(OUT_DIR, "LAMP_L2_ORCHARD.glb"),
        export_animations=True,
    )


def build_l3_marsh() -> None:
    bc.reset_scene()
    cb = create_lamp_builder("LAMP_L3_MARSH", seed=403)

    # Craggy peaked mossy stone mound rising cleanly to an iron collar socket at z=0.72!
    cb.sphere(0.56, (0, 0, 0.28), STONES[3], scale=(1.22, 1.10, 0.68), subdiv=1)
    cb.sphere(0.42, (-0.04, 0.02, 0.48), STONE_MOSS, scale=(1.05, 0.96, 0.66), subdiv=1)
    for rx, ry, rz, rs in [
        (-0.46, 0.16, 0.18, 0.26), (0.48, -0.14, 0.16, 0.25),
        (0.24, 0.42, 0.15, 0.22), (-0.30, -0.38, 0.16, 0.24),
        (0.10, -0.32, 0.28, 0.22), (-0.24, 0.22, 0.32, 0.21),
    ]:
        cb.sphere(rs, (rx, ry, rz), cb.rng.choice(STONES), scale=(1.18, 0.98, 0.72), subdiv=0)
    # Tucked organic moss cushions draping over the boulder shoulders
    for mx, my, mz, mr in [(-0.18, -0.10, 0.60, 0.18), (0.18, 0.10, 0.56, 0.16), (0.04, -0.22, 0.50, 0.14)]:
        cb.sphere(mr, (mx, my, mz), MOSS, scale=(1.32, 1.12, 0.34), subdiv=1)

    # Iron base socket seated squarely into the boulder peak
    cb.cyl(0.115, 0.165, 0.18, 6, (0, 0, 0.72), IRON_DARK, slot="metal")

    # Crooked gently-leaning weathered iron shaft
    shaft_pts = [
        (0.00, 0.00, 0.74),
        (-0.04, 0.02, 1.24),
        (0.05, -0.02, 1.80),
        (0.13, 0.02, 2.38),
    ]
    cb.tube(shaft_pts, 0.062, 8, IRON, slot="metal")

    # Twisting marsh vine wrapping smoothly around the crooked post
    vine_pts = [
        (0.09, 0.06, 0.80), (-0.11, 0.04, 1.18), (0.00, -0.09, 1.56),
        (0.13, 0.06, 1.94), (0.07, -0.06, 2.28),
    ]
    cb.tube(vine_pts, 0.019, 5, MOSS)
    for px, py, pz, dx, dy in [
        (0.09, 0.06, 0.96, 0.7, 0.4), (-0.10, 0.02, 1.38, -0.8, 0.2),
        (0.11, 0.05, 1.82, 0.7, 0.4), (0.04, -0.07, 2.16, -0.4, -0.7),
    ]:
        add_leaf_blade(cb, (px, py, pz), (dx, dy, 0.42), 0.16, 0.08, MOSS, roll=0.2)

    # Organic curved cattail stalks & arching marsh reed blades!
    cattails = [
        (-0.34, 0.06, 1.48, -0.22, -0.10),
        (-0.22, -0.12, 1.12, -0.12, -0.08),
        (0.32, 0.12, 1.66, 0.26, 0.06),
        (0.28, -0.18, 1.24, 0.18, -0.12),
        (0.54, 0.00, 0.98, 0.30, 0.04),
        (-0.56, -0.04, 0.92, -0.32, 0.02),
    ]
    for cx, cy, top_z, bend_x, bend_y in cattails:
        p0 = (cx * 0.72, cy * 0.72, 0.28)
        p1 = (cx * 0.92 + bend_x * 0.35, cy * 0.9 + bend_y * 0.3, 0.28 + (top_z - 0.28) * 0.52)
        p2 = (cx + bend_x, cy + bend_y, top_z)
        cb.tube([p0, p1, p2], 0.015, 5, REED)
        # Seed head aligned along upper stalk tangent
        tx, ty, tz = p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]
        ang_y = math.atan2(tx, tz)
        ang_x = -math.atan2(ty, math.hypot(tx, tz))
        cb.cyl(0.042, 0.042, 0.22, 6, (p2[0] - tx * 0.06, p2[1] - ty * 0.06, p2[2] - tz * 0.06), CATTAIL, rot=(ang_x, ang_y, 0), smooth=True)
        add_leaf_blade(cb, (p0[0], p0[1], p0[2] + 0.12), (bend_x * 2.2, bend_y * 1.5, 0.85), 0.56, 0.065, REED_BLADE, roll=0.15)

    # Tightly fitted twin S-scroll neck brackets cradling the leaning lantern pan
    lx, lz = 0.13, 2.40
    for sx in (-1.0, 1.0):
        pts = [
            (lx - 0.01, 0, lz - 0.34),
            (lx + sx * 0.26, 0, lz - 0.22),
            (lx + sx * 0.29, 0, lz - 0.02),
            (lx + sx * 0.18, 0, lz + 0.05),
        ]
        cb.tube(pts, 0.024, 6, IRON, slot="metal")
        cb.torus(0.052, 0.015, 10, 5, (lx + sx * 0.18, 0, lz - 0.18), IRON, rot=(math.pi * 0.5, 0, 0), arc=math.pi * 1.5, slot="metal")
    # Small drooping moss tuft hanging from the right scroll
    add_leaf_blade(cb, (lx + 0.25, 0.0, lz - 0.08), (0.18, 0.0, -1.0), 0.18, 0.075, MOSS, roll=0.1)

    # Lantern cage tilted slightly right to echo the leaning silhouette
    cap_top = add_lantern_cage(cb, lz, 0.62, 0.24, 0.34, BRASS, tilt_rad=0.05, x_off=lx)
    # Prominent curved wrought-iron top hook ring
    cb.cyl(0.04, 0.06, 0.05, 8, (lx + 0.02, 0, cap_top + 0.02), BRASS, slot="metal")
    cb.torus(0.095, 0.022, 12, 5, (lx + 0.02, 0, cap_top + 0.14), IRON_LIGHT, rot=(math.pi * 0.5, 0, 0.3), arc=math.pi * 1.52, slot="metal")

    cb.finalize_and_export(os.path.join(OUT_DIR, "LAMP_L3_MARSH.glb"))


def build_l4_chapel() -> None:
    bc.reset_scene()
    cb = create_lamp_builder("LAMP_L4_CHAPEL", seed=404)

    add_coursed_stone_plinth(cb, 0.94, 0.80, 0.84, mossy=True)
    cb.box((0.50, 0.50, 0.10), (0, 0, 0.89), IRON_DARK, slot="metal", bevel=0.02)

    # 4 thick scrolled S-volute base buttresses framing the octagonal column foot
    for i in range(4):
        a = i * math.pi * 0.5
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (ca * 0.24, sa * 0.24, 0.92),
            (ca * 0.22, sa * 0.22, 1.12),
            (ca * 0.14, sa * 0.14, 1.28),
            (ca * 0.09, sa * 0.09, 1.44),
        ]
        cb.tube(pts, 0.030, 6, IRON, slot="metal")
        cb.torus(0.05, 0.015, 8, 4, (ca * 0.21, sa * 0.21, 1.06), IRON_LIGHT, rot=(math.pi * 0.5, 0, a), arc=math.pi * 1.4, slot="metal")

    # Tapered ringed iron column with riveted mid collar
    cb.cyl(0.092, 0.125, 1.62, 8, (0, 0, 1.72), IRON, slot="metal")
    add_riveted_collar(cb, 1.82, 0.142, 0.14, IRON_LIGHT)
    add_riveted_collar(cb, 2.50, 0.140, 0.18, IRON_LIGHT)

    # Wide sturdy riveted horizontal cross-bar with S-scroll brackets underneath
    for sx in (-1.0, 1.0):
        add_scroll_arm(cb, sx, 2.52, 0.52, curl_tip=False)
        cb.sphere(0.022, (sx * 0.44, -0.04, 2.52), BRASS, subdiv=0, slot="metal")
        cb.sphere(0.022, (sx * 0.44, 0.04, 2.52), BRASS, subdiv=0, slot="metal")

    # True pointed Gothic lancet outer arch frame (crisp spire point at peak, smooth curve!)
    for sx in (-1.0, 1.0):
        arch_pts: list[tuple[float, float, float]] = [(sx * 0.50, 0, 2.52), (sx * 0.50, 0, 3.12)]
        for i in range(1, 10):
            t = i / 9.0
            # Ogive pointed arch: stays wide near springline then sweeps crisply to a sharp peak at x=0
            x = sx * 0.50 * (1.0 - (t ** 1.65))
            z = 3.12 + 0.96 * (t ** 0.72)
            arch_pts.append((x, 0.0, z))
        cb.tube(arch_pts, 0.036, 5, IRON, slot="metal")

        # Inner lancet cusp rib meeting both vertical leg and medallion top cleanly
        cusp_pts: list[tuple[float, float, float]] = []
        for i in range(6):
            t = i / 5.0
            cusp_pts.append((sx * 0.49 * (1.0 - t * 0.78), 0.0, 3.28 + 0.49 * math.sin(t * math.pi * 0.5)))
        cb.tube(cusp_pts, 0.022, 4, IRON_LIGHT, slot="metal")

    # Solid recessed circular brass & pale stone medallion halo disc centered behind finial
    cb.cyl(0.185, 0.185, 0.055, 16, (0, 0.055, 3.68), BRASS, rot=(math.pi * 0.5, 0, 0), slot="metal")
    cb.cyl(0.125, 0.125, 0.068, 16, (0, 0.055, 3.68), STONES[2], rot=(math.pi * 0.5, 0, 0), slot="matte")

    # Tall tapered lantern cage + ogee brass cap & spire finial
    cap_top = add_lantern_cage(cb, 2.58, 0.64, 0.23, 0.32, BRASS)
    cb.cyl(0.038, 0.058, 0.06, 8, (0, 0, cap_top + 0.02), BRASS, slot="metal")
    cb.cyl(0.014, 0.040, 0.16, 6, (0, 0, cap_top + 0.12), BRASS_BRIGHT, slot="metal")

    cb.finalize_and_export(os.path.join(OUT_DIR, "LAMP_L4_CHAPEL.glb"))


def build_l5_lighthouse() -> None:
    bc.reset_scene()
    cb = create_lamp_builder("LAMP_L5_LIGHTHOUSE", seed=405, glass_alpha=0.38)

    # ── Coursed octagonal ashlar stone masonry pedestal ──────────────────────
    cb.cyl(0.84, 0.94, 0.20, 8, (0, 0, 0.10), STONES[3], ao_base_z=0, ao_height=0.22, ao_strength=0.22)
    # Recessed mortar core
    cb.cyl(0.69, 0.75, 0.74, 8, (0, 0, 0.56), STONES[3])
    # 3 staggered courses of beveled ashlar blocks across all 8 faces
    for row in range(3):
        t = (row + 0.5) / 3.0
        r_mid = 0.76 * (1.0 - t) + 0.70 * t
        rz = 0.20 + row * 0.235 + 0.115
        for side in range(8):
            ang = side * (math.pi / 4.0) + (math.pi / 8.0)
            ca, sa = math.cos(ang), math.sin(ang)
            sub_offs = (-0.16, 0.16) if row != 1 else (0.0,)
            bw = 0.26 if row != 1 else 0.44
            for off in sub_offs:
                ox = ca * r_mid - sa * off
                oy = sa * r_mid + ca * off
                cb.box((0.12, bw, 0.205), (ox, oy, rz), cb.rng.choice(STONES), rot=(0, 0, ang))
    # Overhanging chamfered cornice cap
    cb.cyl(0.84, 0.76, 0.16, 8, (0, 0, 0.98), STONES[2])

    # 4 heavy riveted iron corner straps
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        cb.box((0.10, 0.11, 0.86), (ca * 0.78, sa * 0.78, 0.58), IRON_LIGHT, rot=(0, 0, a + math.pi * 0.5), slot="metal")
        for rz in (0.28, 0.88):
            cb.sphere(0.022, (ca * 0.83, sa * 0.83, rz), BRASS, subdiv=0, slot="metal")

    # Recessed riveted iron access hatch on front (-Y)
    cb.box((0.36, 0.08, 0.46), (0, -0.77, 0.52), IRON, slot="metal", bevel=0.016)
    cb.box((0.28, 0.05, 0.36), (0, -0.80, 0.52), IRON_DARK, slot="metal")
    cb.box((0.05, 0.05, 0.13), (0.10, -0.83, 0.52), BRASS, slot="metal")

    # Copper feed pipes wrapping around right base to spoked brass valve wheel (+X)
    cb.tube([(0.72, -0.34, 0.14), (0.86, -0.22, 0.18), (0.86, -0.22, 0.50), (0.68, -0.18, 0.50)], 0.036, 6, COPPER, slot="metal")
    cb.tube([(0.82, 0.04, 0.58), (0.64, 0.04, 0.58)], 0.032, 6, COPPER, slot="metal")

    # ── Molded pedestal collar & 4 smooth S-curved cradle struts ──────────────
    cb.cyl(0.42, 0.52, 0.14, 12, (0, 0, 1.12), IRON_DARK, slot="metal")
    cb.cyl(0.36, 0.42, 0.24, 12, (0, 0, 1.28), BRASS, slot="metal")
    for sx in (-1.0, 1.0):
        # Smooth iron outer cradle arms rising right to the lens's lower-mid brass band
        pts = [
            (sx * 0.56, 0, 1.06),
            (sx * 0.72, 0, 1.24),
            (sx * 0.80, 0, 1.44),
            (sx * 0.79, 0, 1.68),
        ]
        cb.tube(pts, 0.042, 6, IRON, slot="metal")
        # Horizontal forged axle shaft bolting the brass trunnion gear solidly into the Fresnel band!
        cb.cyl(0.045, 0.045, 0.24, 8, (sx * 0.69, 0, 1.68), IRON_LIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
        # Geared brass trunnion pivot wheel
        cb.cyl(0.125, 0.125, 0.08, 12, (sx * 0.80, 0, 1.68), BRASS_BRIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
        cb.cyl(0.058, 0.058, 0.12, 8, (sx * 0.80, 0, 1.68), IRON_LIGHT, rot=(0, math.pi * 0.5, 0), slot="metal")
    # 4 vertical brass cradle ribs framing the waist
    for a in (0.45, math.pi - 0.45, math.pi + 0.45, -0.45):
        cb.tube([
            (math.cos(a) * 0.50, math.sin(a) * 0.50, 1.08),
            (math.cos(a) * 0.42, math.sin(a) * 0.42, 1.26),
            (math.cos(a) * 0.48, math.sin(a) * 0.48, 1.44),
        ], 0.032, 5, BRASS, slot="metal")

    # ── Elongated ovoid/beehive Fresnel glass lens & SURFACE-HUGGING bull's-eyes ─
    lz = 2.10
    rx_o, ry_o, rz_o = 0.72, 0.70, 0.82
    # Lower brass collar ring supporting glass lens
    cb.cyl(0.56, 0.40, 0.18, 14, (0, 0, 1.42), BRASS, slot="metal")
    # ── Slotted brass/iron cylindrical ventilator crown & finial ──────────────
    cb.cyl(0.36, 0.48, 0.14, 14, (0, 0, 2.86), BRASS, slot="metal")
    cb.cyl(0.28, 0.34, 0.22, 12, (0, 0, 3.04), IRON_DARK, slot="metal")
    for i in range(8):
        a = i * math.pi * 0.25
        cb.box((0.032, 0.038, 0.22), (math.cos(a) * 0.31, math.sin(a) * 0.31, 3.04), BRASS, rot=(0, 0, a), slot="metal")
    cb.cyl(0.34, 0.34, 0.06, 12, (0, 0, 3.16), BRASS, slot="metal")
    cb.cyl(0.08, 0.30, 0.18, 12, (0, 0, 3.27), IRON_LIGHT, slot="metal")
    cb.sphere(0.075, (0, 0, 3.40), BRASS_BRIGHT, scale=(1.0, 1.0, 1.15), subdiv=1, slot="metal", smooth=True)

    # Extract Fresnel lens + valve wheel cleanly into articulated children!
    min_z = min(v.co.z for v in cb.bm.verts)
    base_obj = cb.to_object("LAMP_L5_LIGHTHOUSE", ground_to_zero=True)

    vb = create_lamp_builder("Spin_ValveWheel", seed=415)
    vb.materials = list(cb.materials)
    vb.mat_slots = dict(cb.mat_slots)
    vb.torus(0.16, 0.022, 12, 5, (0, 0, 0), BRASS, rot=(0, math.pi * 0.5, 0), slot="metal")
    for s in range(3):
        vb.box((0.026, 0.30, 0.026), (0, 0, 0), BRASS, rot=(s * math.pi / 3.0, 0, 0), slot="metal")
    valve_obj = vb.to_object("Spin_ValveWheel", location=(0.90, 0.04, 0.58 - min_z), parent=base_obj)

    fb = create_lamp_builder("Spin_FresnelLens", seed=416)
    fb.materials = list(cb.materials)
    fb.mat_slots = dict(cb.mat_slots)
    fb.sphere(0.32, (0, 0, -0.04), GLOW_BASE, scale=(0.9, 0.9, 1.25), subdiv=2, slot="emissive", smooth=True)
    fb.sphere(1.0, (0, 0, 0), GLASS_CLEAR, scale=(rx_o, ry_o, rz_o), subdiv=2, slot="glass", smooth=True)
    for z_frac in (-0.52, -0.22, 0.0, 0.22, 0.52):
        rr = math.sqrt(max(0.05, 1.0 - z_frac * z_frac))
        fb.torus(rr * (rx_o + 0.015), 0.028 if abs(z_frac) > 0.01 else 0.036, 14, 4, (0, 0, z_frac * rz_o), BRASS, slot="metal")
    for rot_z in (0.0, math.pi * 0.5, math.pi * 0.25, math.pi * 0.75):
        mer_pts = []
        for i in range(11):
            phi = -math.pi * 0.40 + (i / 10.0) * math.pi * 0.80
            cr, sr = math.cos(phi), math.sin(phi)
            mer_pts.append((math.cos(rot_z) * cr * (rx_o + 0.018), math.sin(rot_z) * cr * (ry_o + 0.018), sr * (rz_o + 0.01)))
        fb.tube(mer_pts, 0.026 if rot_z in (0.0, math.pi * 0.5) else 0.018, 4, BRASS, slot="metal")
    for sy in (-1.0, 1.0):
        for ring_r, thick in ((0.44, 0.032), (0.31, 0.020), (0.18, 0.016)):
            y_surf = math.sqrt(max(0.05, 1.0 - (ring_r / rx_o) ** 2)) * (ry_o + 0.022)
            fb.torus(ring_r, thick, 14, 4, (0, sy * y_surf, 0), BRASS_BRIGHT, rot=(math.pi * 0.5, 0, 0), slot="metal")
    lens_obj = fb.to_object("Spin_FresnelLens", location=(0.0, 0.0, lz - min_z), parent=base_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        valve_obj,
        "Operate",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (181, (math.pi * 2.0, 0.0, 0.0))]},
        interpolation="LINEAR",
    )
    bc.add_nla_keyframes(
        lens_obj,
        "Operate",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (181, (0.0, 0.0, math.pi * 2.0))]},
        interpolation="LINEAR",
    )

    bc.export_assembly(
        base_obj,
        [base_obj, valve_obj, lens_obj],
        os.path.join(OUT_DIR, "LAMP_L5_LIGHTHOUSE.glb"),
        export_animations=True,
    )


if __name__ == "__main__":
    build_l1_village()
    build_l2_orchard()
    build_l3_marsh()
    build_l4_chapel()
    build_l5_lighthouse()
