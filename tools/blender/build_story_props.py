"""
Builds ALL 6 Phase 1 handcrafted story props & vessels as crisp, manifold,
360°-ready Blender 5.3 GLBs matching Sagar Deep's low-poly vertex-color aesthetic:
  - public/assets/models/PROP_CRANK_HANDLE.glb    (orchard apple crate + articulated forged crank handle)
  - public/assets/models/PROP_LAMP_POLE.glb       (Hari Dada's ash lamp pole + swaying brass ember cage)
  - public/assets/models/PROP_OIL_FLASK.glb       (coastal Indian brass surahi/kalash oil & hearth-ember flask)
  - public/assets/models/PROP_KEEPERS_LOGBOOK.glb (open leather-bound keeper's logbook on tilted oak stand)
  - public/assets/models/PROP_LOG_PAGE.glb        (curled parchment log page w/ twine & glowing moth wax seal)
  - public/assets/models/PROP_HARBOR_SHIP.glb     (coastal Indian wooden schooner / kotia vessel w/ mast lanterns)

Blender coordinate convention: +X right, -Y front (maps to glTF +Z front), +Z up.
"""

from __future__ import annotations

import math
import os
import sys

import bpy
from mathutils import Euler, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"

# Palette tuned for Sagar Deep night + golden sunrise readability
WOOD_WARM = 0x986B43
WOOD_LIGHT = 0xBC8E5F
WOOD_DARK = 0x5C3D24
WOOD_ASH = 0x8B633F
LEATHER = 0x6A3F25
LEATHER_DARK = 0x472918
TWINE = 0xC9AC74
PAPER_CREAM = 0xEDE0BF
PAPER_AGED = 0xD9C69D
INK_SEPIA = 0x4D3927
RIBBON_RED = 0x9E3532

IRON = 0x7A8C96
IRON_DARK = 0x4E5B63
BRASS = 0xD9A84F
BRASS_BRIGHT = 0xF0C972
BRASS_DARK = 0x9E732F
COPPER = 0xC26D44

APPLE_RED = 0xD94338
APPLE_DARK = 0xA42C25
LEAF_GREEN = 0x5E8744

HULL_TEAK = 0x96623B
HULL_DARK = 0x5E3B23
STRIPE_TEAL = 0x439299
STRIPE_OCHRE = 0xDE9142
SAIL_CREAM = 0xECE1C6
SAIL_WARM = 0xE2D1AD
PENNANT_SAFFRON = 0xDF7A32

GLOW_AMBER = 0xFF9F24
GLOW_BASE = 0xF2BD5C
GLOW_CYAN = 0x4BE0CF


def create_emissive_mat(name: str, base_hex: int, emit_hex: int, strength: float = 1.45) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = bc.srgb_to_linear(base_hex)
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Emission Color"].default_value = bc.srgb_to_linear(emit_hex)
    bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_cb(name: str, seed: int, slots: list[tuple[str, bpy.types.Material]]) -> bc.CraftBuilder:
    cb = bc.CraftBuilder(name, seed=seed)
    cb.materials.clear()
    cb.mat_slots.clear()
    for key, mat in slots:
        cb.add_mat(key, mat)
    return cb


def add_apple(cb: bc.CraftBuilder, pos: tuple[float, float, float], r: float = 0.072) -> None:
    px, py, pz = pos
    cb.cyl(r * 0.9, r * 0.62, r * 0.72, 7, (px, py, pz - r * 0.34), APPLE_DARK, slot="painted", jitter=0.04)
    cb.cyl(r * 0.76, r * 0.9, r * 0.76, 7, (px, py, pz + r * 0.32), APPLE_RED, slot="painted", jitter=0.04)
    cb.cyl(r * 0.10, r * 0.12, r * 0.48, 4, (px, py, pz + r * 0.80), WOOD_DARK, rot=(0.16, 0.12, 0.0), slot="matte")


# ─────────────────────────────────────────────────────────────────────────────
# 1. PROP_CRANK_HANDLE  (Slatted Apple Crate + Forged Crank Handle Pickup)
#    Target H: ~0.92 m, <= 2400 tris, 2 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def build_crank_handle() -> None:
    matte = bc.create_vertex_color_material("CrankPickup_Matte", 0.86, 0.02)
    painted = bc.create_vertex_color_material("CrankPickup_Painted", 0.56, 0.06)
    metal = bc.create_vertex_color_material("CrankPickup_Metal", 0.36, 0.58)
    cb = make_cb("PROP_CRANK_HANDLE", 901, [("matte", matte), ("painted", painted), ("metal", metal)])

    # Sturdy slatted wooden orchard apple crate (0.72 × 0.58 × 0.48 m, resting flush at Z = 0)
    cw, cd, ch = 0.72, 0.58, 0.48
    # Corner vertical posts
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box(
                (0.065, 0.065, ch),
                (sx * (cw * 0.5 - 0.0325), sy * (cd * 0.5 - 0.0325), ch * 0.5),
                WOOD_DARK,
                bevel=0.008,
                ao_base_z=0.0,
                ao_height=0.2,
                ao_strength=0.24,
            )
    # Recessed dark inner slat bottom + side floorboards
    cb.box((cw - 0.06, cd - 0.06, 0.045), (0.0, 0.0, 0.03), WOOD_DARK)
    # 3 crisp horizontal side slats on all 4 faces with realistic air gaps
    for sz in (0.10, 0.245, 0.39):
        for sy in (-1.0, 1.0):
            cb.box((cw, 0.032, 0.11), (0.0, sy * (cd * 0.5 - 0.016), sz), WOOD_WARM if sz < 0.3 else WOOD_LIGHT, bevel=0.005)
        for sx in (-1.0, 1.0):
            cb.box((0.032, cd - 0.02, 0.11), (sx * (cw * 0.5 - 0.016), 0.0, sz), WOOD_WARM, bevel=0.005)
    # Iron corner rivets on top rim
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            cb.box((0.088, 0.088, 0.035), (sx * (cw * 0.5 - 0.03), sy * (cd * 0.5 - 0.03), ch - 0.03), IRON_DARK, slot="metal")

    # Top lid plank half-open + burlap cloth fold + 4 bright orchard apples tucked in corner
    for py in (-0.17, 0.0, 0.17):
        cb.box((cw - 0.02, 0.155, 0.035), (0.0, py, ch - 0.015), WOOD_LIGHT if py < 0 else WOOD_WARM, bevel=0.004)
    # Folded twine-toned cloth cushion pad on right half where crank rests
    cb.box((0.40, 0.34, 0.048), (0.06, -0.02, ch + 0.018), TWINE, bevel=0.016, jitter=0.05)
    # Cozy orchard apples beside the folded cloth
    for ax, ay, az in [(-0.22, -0.14, ch + 0.058), (-0.23, 0.05, ch + 0.058), (-0.14, 0.17, ch + 0.054), (-0.28, -0.03, ch + 0.052)]:
        add_apple(cb, (ax, ay, az), 0.064)
    # Loose twine coil tucked on front-left rim
    cb.torus(0.055, 0.014, 10, 4, (0.24, -0.18, ch + 0.014), TWINE, jitter=0.04)

    min_z = min(v.co.z for v in cb.bm.verts)
    crate_obj = cb.to_object("PROP_CRANK_HANDLE", ground_to_zero=True)

    # Separate articulated `Pickup_Crank` child so game hides ONLY the handle after pickup!
    hb = make_cb("Pickup_Crank", 911, [("matte", matte), ("metal", metal)])
    cz = ch + 0.145
    # Heavy forged iron square drive socket matching PROP_WINDMILL_CRANK's shaft!
    hb.box((0.105, 0.115, 0.115), (-0.16, 0.0, cz), IRON_DARK, slot="metal", bevel=0.012)
    hb.box((0.068, 0.068, 0.068), (-0.16, -0.058, cz), 0x262D32, slot="metal")
    hb.cyl(0.056, 0.056, 0.036, 8, (-0.16, 0.064, cz), BRASS, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    # Solid flat-forged crank arm (zero awkward gap or slant!)
    hb.box((0.40, 0.044, 0.068), (0.04, 0.0, cz), IRON, slot="metal", bevel=0.010)
    hb.cyl(0.042, 0.042, 0.052, 8, (0.22, 0.0, cz), IRON_DARK, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    # Brass ferrule + turned ergonomic wooden grip extending along -Y (front)
    hb.cyl(0.034, 0.034, 0.042, 8, (0.22, -0.042, cz), BRASS_BRIGHT, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")
    hb.cyl(0.044, 0.032, 0.125, 10, (0.22, -0.12, cz), WOOD_WARM, rot=(math.pi * 0.5, 0.0, 0.0), slot="matte")
    hb.cyl(0.028, 0.044, 0.105, 10, (0.22, -0.23, cz), WOOD_LIGHT, rot=(math.pi * 0.5, 0.0, 0.0), slot="matte")
    for ty in (-0.125, -0.15, -0.175):
        hb.torus(0.044, 0.010, 10, 4, (0.22, ty, cz), TWINE, rot=(math.pi * 0.5, 0.0, 0.0), slot="matte")
    hb.cyl(0.024, 0.024, 0.022, 8, (0.22, -0.29, cz), BRASS_BRIGHT, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")

    hb.shift_all(0.0, 0.0, -cz)
    handle_obj = hb.to_object("Pickup_Crank", location=(0.04, 0.02, cz - min_z), parent=crate_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        handle_obj,
        "IdleFloat",
        {
            "location": [
                (1, (0.04, 0.02, cz - min_z)),
                (45, (0.04, 0.02, cz - min_z + 0.065)),
                (91, (0.04, 0.02, cz - min_z)),
            ],
            "rotation_euler": [
                (1, (0.0, -0.10, -0.18)),
                (45, (0.0, 0.10, 0.18)),
                (91, (0.0, -0.10, -0.18)),
            ],
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        crate_obj,
        [crate_obj, handle_obj],
        os.path.join(OUT_DIR, "PROP_CRANK_HANDLE.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 2. PROP_LAMP_POLE  (Hari Dada's Apprentice Lamp Pole Pickup)
#    Target H: ~1.88 m, <= 1600 tris, 3 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def build_lamp_pole() -> None:
    matte = bc.create_vertex_color_material("LampPole_Matte", 0.85, 0.02)
    metal = bc.create_vertex_color_material("LampPole_Metal", 0.34, 0.62)
    emissive = create_emissive_mat("LampPole_Emissive", GLOW_BASE, GLOW_AMBER, 1.55)
    cb = make_cb("PROP_LAMP_POLE", 902, [("matte", matte), ("metal", metal), ("emissive", emissive)])

    # Compact mossy stone resting pad? No — keep pole standalone & cleanly grounded at Z = 0
    # so leaning against PROP_WELL looks crisp in-world and in Studio!
    cb.cyl(0.036, 0.046, 0.10, 8, (0.0, 0.0, 0.05), BRASS_DARK, slot="metal")
    # Tapered octagonal ash shaft (Z = 0.08 .. 1.82)
    cb.cyl(0.028, 0.038, 1.72, 8, (0.0, 0.0, 0.96), WOOD_ASH, ao_base_z=0.0, ao_height=0.35, ao_strength=0.2)
    # Top finial cap
    cb.cyl(0.038, 0.032, 0.048, 8, (0.0, 0.0, 1.84), BRASS, slot="metal")
    cb.sphere(0.028, (0.0, 0.0, 1.88), BRASS_BRIGHT, subdiv=1, slot="metal")

    # Mid-shaft wrapped leather grip (Z = 0.72 .. 1.18) with riveted iron collars
    cb.cyl(0.038, 0.040, 0.44, 10, (0.0, 0.0, 0.95), LEATHER)
    for cz in (0.73, 1.17):
        cb.cyl(0.044, 0.044, 0.042, 10, (0.0, 0.0, cz), IRON_DARK, slot="metal")
        for i in range(4):
            a = i * math.pi * 0.5
            cb.sphere(0.008, (math.cos(a) * 0.045, math.sin(a) * 0.045, cz), BRASS_BRIGHT, subdiv=1, slot="metal")
    for sign in (-1.0, 1.0):
        pts = [
            (math.cos(sign * (s / 8.0) * math.pi * 2.0) * 0.042, math.sin(sign * (s / 8.0) * math.pi * 2.0) * 0.042, 0.76 + (s / 8.0) * 0.38)
            for s in range(9)
        ]
        cb.tube(pts, 0.009, 4, LEATHER_DARK)

    # Twin brass bracket collars + shepherd's-crook hook extending toward front (-Y)
    for cz in (1.50, 1.72):
        cb.cyl(0.040, 0.040, 0.052, 10, (0.0, 0.0, cz), BRASS, slot="metal")
    arm_pts = [
        (0.0, -0.02, 1.72),
        (0.0, -0.16, 1.73),
        (0.0, -0.30, 1.71),
        (0.0, -0.36, 1.65),
        (0.0, -0.38, 1.59),
        (0.0, -0.33, 1.63),
    ]
    cb.tube(arm_pts, 0.017, 6, BRASS_BRIGHT, slot="metal")
    scroll_pts = [(0.0, -0.02, 1.50), (0.0, -0.11, 1.52), (0.0, -0.16, 1.62), (0.0, -0.23, 1.71)]
    cb.tube(scroll_pts, 0.012, 5, BRASS, slot="metal")
    hy = -0.34
    cb.torus(0.028, 0.008, 8, 4, (0.0, hy, 1.58), BRASS, rot=(0.0, math.pi * 0.5, 0.0), slot="metal")

    min_z = min(v.co.z for v in cb.bm.verts)
    pole_obj = cb.to_object("PROP_LAMP_POLE", ground_to_zero=True)

    # Articulated swaying brass diya lantern cage pivoted cleanly at hook ring
    lb = make_cb("Sway_Lantern", 912, [("metal", metal), ("emissive", emissive)])
    lb.cyl(0.018, 0.036, 0.035, 6, (0.0, hy, 1.535), BRASS_BRIGHT, slot="metal")
    lb.cyl(0.036, 0.105, 0.068, 6, (0.0, hy, 1.485), BRASS, slot="metal")
    lb.cyl(0.112, 0.112, 0.022, 6, (0.0, hy, 1.445), BRASS_DARK, slot="metal")
    # Glowing ember core inside cage
    lb.cyl(0.078, 0.056, 0.165, 6, (0.0, hy, 1.35), GLOW_BASE, slot="emissive", jitter=0.0)
    # 4 vertical curved brass cage ribs
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0 + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        lb.tube([(ca * 0.098, hy + sa * 0.098, 1.44), (ca * 0.088, hy + sa * 0.088, 1.255)], 0.011, 4, BRASS_DARK, slot="metal")
    lb.cyl(0.098, 0.090, 0.032, 6, (0.0, hy, 1.248), BRASS, slot="metal")
    lb.sphere(0.022, (0.0, hy, 1.222), BRASS_BRIGHT, subdiv=1, slot="metal")
    lb.shift_all(0.0, -hy, -1.58)
    lantern_obj = lb.to_object("Sway_Lantern", location=(0.0, hy, 1.58 - min_z), parent=pole_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        lantern_obj,
        "IdleSway",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (30, (0.06, 0.08, 0.0)),
                (60, (-0.06, -0.08, 0.0)),
                (91, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        pole_obj,
        [pole_obj, lantern_obj],
        os.path.join(OUT_DIR, "PROP_LAMP_POLE.glb"),
        export_animations=True,
    )


# ─────────────────────────────────────────────────────────────────────────────
# 3. PROP_OIL_FLASK  (Coastal Indian Brass Kalash / Surahi Oil & Ember Flask)
#    Target H: ~0.48 m, <= 1200 tris, 2 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def build_oil_flask() -> None:
    metal = bc.create_vertex_color_material("OilFlask_Metal", 0.32, 0.68)
    emissive = create_emissive_mat("OilFlask_Emissive", GLOW_BASE, GLOW_AMBER, 1.35)
    cb = make_cb("PROP_OIL_FLASK", 903, [("metal", metal), ("emissive", emissive)])

    # Flared foot ring & rounded kalash belly
    cb.cyl(0.095, 0.125, 0.055, 12, (0.0, 0.0, 0.0275), BRASS_DARK, slot="metal")
    cb.cyl(0.155, 0.095, 0.10, 12, (0.0, 0.0, 0.105), BRASS, slot="metal")
    cb.cyl(0.165, 0.155, 0.065, 12, (0.0, 0.0, 0.187), COPPER, slot="metal")  # warm copper belly band
    cb.cyl(0.115, 0.165, 0.095, 12, (0.0, 0.0, 0.265), BRASS, slot="metal")
    # Decorative rivet beads along copper band
    for i in range(8):
        a = (i / 8.0) * math.pi * 2.0
        cb.sphere(0.012, (math.cos(a) * 0.164, math.sin(a) * 0.164, 0.187), BRASS_BRIGHT, subdiv=1, slot="metal")
    # Glowing amber level sight-glass jewel on front (-Y)
    cb.cyl(0.044, 0.044, 0.028, 8, (0.0, -0.158, 0.187), GLOW_BASE, rot=(math.pi * 0.5, 0.0, 0.0), slot="emissive", jitter=0.0)
    cb.torus(0.046, 0.010, 10, 4, (0.0, -0.164, 0.187), BRASS_BRIGHT, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal")

    # Slender neck + beaded collar + domed hinged cap
    cb.cyl(0.065, 0.105, 0.055, 10, (0.0, 0.0, 0.335), BRASS_DARK, slot="metal")
    cb.cyl(0.052, 0.058, 0.065, 10, (0.0, 0.0, 0.39), BRASS, slot="metal")
    cb.cyl(0.068, 0.060, 0.026, 10, (0.0, 0.0, 0.43), BRASS_BRIGHT, slot="metal")
    cb.sphere(0.028, (0.0, 0.0, 0.455), BRASS_BRIGHT, subdiv=1, slot="metal")

    # Graceful curved gooseneck pouring spout (+X side)
    spout_pts = [
        (0.11, 0.0, 0.24),
        (0.18, 0.0, 0.28),
        (0.22, 0.0, 0.36),
        (0.26, 0.0, 0.40),
    ]
    cb.tube(spout_pts, 0.022, 6, BRASS_BRIGHT, slot="metal")
    cb.cyl(0.028, 0.022, 0.028, 6, (0.27, 0.0, 0.408), COPPER, rot=(0.0, 0.9, 0.0), slot="metal")

    # Arched handle opposite spout (-X side)
    handle_pts = [
        (-0.075, 0.0, 0.37),
        (-0.165, 0.0, 0.36),
        (-0.21, 0.0, 0.27),
        (-0.19, 0.0, 0.17),
        (-0.13, 0.0, 0.13),
    ]
    cb.tube(handle_pts, 0.017, 6, BRASS_DARK, slot="metal")

    cb.finalize_and_export(os.path.join(OUT_DIR, "PROP_OIL_FLASK.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 4. PROP_KEEPERS_LOGBOOK  (Open Leather Maritime Journal on Tilted Oak Stand)
#    Target H: ~0.46 m, <= 1400 tris, 3 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def build_keepers_logbook() -> None:
    matte = bc.create_vertex_color_material("Logbook_Matte", 0.88, 0.02)
    metal = bc.create_vertex_color_material("Logbook_Metal", 0.36, 0.62)
    emissive = create_emissive_mat("Logbook_Seal", GLOW_CYAN, GLOW_CYAN, 1.1)
    cb = make_cb("PROP_KEEPERS_LOGBOOK", 904, [("matte", matte), ("metal", metal), ("emissive", emissive)])

    # Compact low tilted oak & brass reading stand (fits cleanly on Chapel altar!)
    cb.box((0.52, 0.36, 0.045), (0.0, 0.0, 0.0225), WOOD_DARK, bevel=0.008)
    for sx in (-0.18, 0.18):
        cb.box((0.055, 0.28, 0.14), (sx, 0.04, 0.095), WOOD_WARM, bevel=0.006)
    # Tilted wooden lectern cradle (angled gently toward front -Y viewer)
    tilt = 0.42
    cb.box((0.56, 0.42, 0.036), (0.0, 0.0, 0.19), WOOD_WARM, rot=(tilt, 0.0, 0.0), bevel=0.006)
    cb.box((0.56, 0.04, 0.065), (0.0, -0.19, 0.115), WOOD_DARK, rot=(tilt, 0.0, 0.0), bevel=0.006)

    # Open book positioned cleanly in lectern's tilted frame
    def add_book_box(size: tuple[float, float, float], lx: float, ly: float, lz: float, col: int, slot: str = "matte", rx: float = 0.0, ry: float = 0.0) -> None:
        m = Euler((tilt, 0.0, 0.0), "XYZ").to_matrix()
        wp = m @ Vector((lx, ly, lz)) + Vector((0.0, 0.0, 0.19))
        cb.box(size, (wp.x, wp.y, wp.z), col, rot=(tilt + rx, ry, 0.0), slot=slot, jitter=0.03)

    # Leather covers & spine
    add_book_box((0.50, 0.36, 0.024), 0.0, 0.0, 0.03, LEATHER_DARK)
    add_book_box((0.06, 0.37, 0.036), 0.0, 0.0, 0.028, LEATHER)
    # Brass corner clasps on leather cover
    for sx in (-0.23, 0.23):
        for sy in (-0.16, 0.16):
            add_book_box((0.055, 0.055, 0.032), sx, sy, 0.032, BRASS_BRIGHT, slot="metal")

    # Open cream parchment page stacks (angled gently toward spine gutter!)
    for side in (-1.0, 1.0):
        add_book_box((0.215, 0.32, 0.045), side * 0.115, 0.0, 0.064, PAPER_AGED, ry=side * -0.12)
        add_book_box((0.21, 0.31, 0.016), side * 0.114, 0.0, 0.092, PAPER_CREAM, ry=side * -0.12)
        # Subtle handwritten sepia ink lines across pages
        for li in range(5):
            ly_off = 0.10 - li * 0.045
            lw = 0.145 if li % 2 == 0 else 0.115
            add_book_box((lw, 0.010, 0.008), side * 0.114, ly_off, 0.102, INK_SEPIA, ry=side * -0.12)

    # Glowing tiny moth wax emblem sketched on right page corner
    m = Euler((tilt, 0.0, 0.0), "XYZ").to_matrix()
    em_p = m @ Vector((0.12, -0.09, 0.104)) + Vector((0.0, 0.0, 0.19))
    cb.cyl(0.036, 0.036, 0.012, 8, (em_p.x, em_p.y, em_p.z), GLOW_CYAN, rot=(tilt, -0.12, 0.0), slot="emissive", jitter=0.0)
    # Red ribbon bookmark draping out the bottom center
    add_book_box((0.024, 0.16, 0.012), 0.01, -0.18, 0.072, RIBBON_RED, rx=0.22)

    cb.finalize_and_export(os.path.join(OUT_DIR, "PROP_KEEPERS_LOGBOOK.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 5. PROP_LOG_PAGE  (Curled Marsh Torn Parchment Page w/ Moth Wax Seal)
#    Target H: ~0.26 m, <= 600 tris, 2 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def build_log_page() -> None:
    matte = bc.create_vertex_color_material("LogPage_Matte", 0.90, 0.02)
    emissive = create_emissive_mat("LogPage_Seal", GLOW_AMBER, GLOW_AMBER, 1.35)
    cb = make_cb("PROP_LOG_PAGE", 905, [("matte", matte), ("emissive", emissive)])

    # Flat slightly curved torn parchment resting on damp timber/stone
    cb.box((0.40, 0.30, 0.016), (0.0, 0.0, 0.014), PAPER_AGED, rot=(0.0, 0.0, 0.12), bevel=0.004)
    cb.box((0.36, 0.26, 0.012), (0.0, 0.0, 0.024), PAPER_CREAM, rot=(0.0, 0.0, 0.12))
    # Curled edge scrolls on left & right ends
    cb.cyl(0.034, 0.034, 0.30, 8, (-0.19, -0.02, 0.034), PAPER_CREAM, rot=(math.pi * 0.5, 0.0, 0.12))
    cb.cyl(0.028, 0.028, 0.30, 8, (0.19, 0.02, 0.028), PAPER_AGED, rot=(math.pi * 0.5, 0.0, 0.12))
    # Sepia ink lines
    for li in range(4):
        cb.box((0.24 - (li % 2) * 0.05, 0.012, 0.008), (-0.01, 0.075 - li * 0.048, 0.032), INK_SEPIA, rot=(0.0, 0.0, 0.12))
    # Glowing amber wax seal anchoring corner
    cb.cyl(0.042, 0.046, 0.020, 8, (0.11, -0.08, 0.036), GLOW_BASE, slot="emissive", jitter=0.0)
    # Loose twine strip draped beside scroll
    cb.tube([(-0.18, -0.14, 0.018), (-0.06, -0.17, 0.014), (0.08, -0.15, 0.016), (0.16, -0.19, 0.014)], 0.009, 4, TWINE)

    cb.finalize_and_export(os.path.join(OUT_DIR, "PROP_LOG_PAGE.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 6. PROP_HARBOR_SHIP  (Coastal Indian Schooner / Kotia Vessel w/ Mast Lanterns)
#    Target L: ~9.4 m, H: ~7.6 m, <= 2600 tris, 3 draw calls
# ─────────────────────────────────────────────────────────────────────────────
def _add_lofted_hull(cb: bc.CraftBuilder) -> None:
    """True continuous manifold curved coastal Indian kotia/schooner hull — zero boxy steps!"""
    import bmesh

    # Stations along Y: (y, half_beam_deck, half_beam_bilge, keel_z, deck_z, gunwale_z)
    stations = [
        (-4.65, 0.08, 0.04, 1.38, 2.38, 2.66),  # sharp upswept prow stem
        (-3.65, 0.72, 0.42, 0.34, 1.88, 2.22),
        (-2.35, 1.24, 0.84, 0.04, 1.56, 1.92),
        (-0.80, 1.46, 1.06, 0.00, 1.44, 1.80),
        (0.95,  1.44, 1.04, 0.00, 1.46, 1.82),
        (2.65,  1.22, 0.86, 0.08, 1.60, 1.96),
        (4.05,  0.88, 0.56, 0.42, 1.84, 2.20),  # rounded transom stern
    ]

    # Cross-section profile points from port gunwale -> keel -> starboard gunwale
    def ring_pts(st: tuple[float, float, float, float, float, float]) -> list[tuple[float, float, float]]:
        y, wd, wb, kz, dz, gz = st
        m1z = kz + (dz - kz) * 0.42
        m2z = kz + (dz - kz) * 0.78
        return [
            (-wd * 0.98, y, gz),        # 0 port gunwale
            (-wd, y, dz),               # 1 port deck edge
            (-wd * 0.95, y, m2z),       # 2 port upper sheer
            (-wb, y, m1z),              # 3 port bilge
            (0.0, y, kz),               # 4 keel center
            (wb, y, m1z),               # 5 stbd bilge
            (wd * 0.95, y, m2z),        # 6 stbd upper sheer
            (wd, y, dz),                # 7 stbd deck edge
            (wd * 0.98, y, gz),         # 8 stbd gunwale
            (wd * 0.88, y, gz),         # 9 stbd inner rail
            (wd * 0.86, y, dz + 0.02),  # 10 stbd deck inside
            (-wd * 0.86, y, dz + 0.02), # 11 port deck inside
            (-wd * 0.88, y, gz),        # 12 port inner rail
        ]

    tmp = bmesh.new()
    rings = [[tmp.verts.new(p) for p in ring_pts(st)] for st in stations]
    n_p = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n_p):
            jn = (j + 1) % n_p
            tmp.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    # Cap bow & stern cleanly
    tmp.faces.new(list(reversed(rings[0])))
    tmp.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)

    v_map = {v.index: cb.bm.verts.new(v.co) for v in tmp.verts}
    matte_idx = cb.mat_slots["matte"]
    painted_idx = cb.mat_slots["painted"]
    for f in tmp.faces:
        try:
            nf = cb.bm.faces.new([v_map[v.index] for v in f.verts])
        except ValueError:
            continue
        fc = f.calc_center_median()
        f.normal_update()
        # Paint continuous sleek bands by height & normal!
        if f.normal.z > 0.72 and abs(fc.x) < 1.32 and fc.z < 2.02:
            nf.material_index = matte_idx
            col = WOOD_LIGHT
        elif fc.z < 0.76:
            nf.material_index = matte_idx
            col = HULL_DARK
        elif fc.z < 1.12 and abs(fc.x) > 0.55:
            nf.material_index = painted_idx
            col = STRIPE_TEAL
        elif fc.z < 1.34 and abs(fc.x) > 0.65:
            nf.material_index = painted_idx
            col = STRIPE_OCHRE
        else:
            nf.material_index = matte_idx
            col = HULL_TEAK
        nf.smooth = False
        rgba = bc.tint_rgba(col, 1.0 + (cb.rng.random() - 0.5) * 0.08)
        for lp in nf.loops:
            lp[cb.col_layer] = rgba
    tmp.free()


def _add_billowing_sail(
    cb: bc.CraftBuilder,
    mast_y: float,
    top_z: float,
    bot_z: float,
    top_w: float,
    bot_w: float,
    belly: float,
) -> None:
    """Smooth curved billowing canvas sail with wooden yards & visible thickness."""
    import bmesh

    tmp = bmesh.new()
    cols = 6
    rows = 5
    thick = 0.055
    front_grid: list[list[bmesh.types.BMVert]] = []
    back_grid: list[list[bmesh.types.BMVert]] = []
    for r in range(rows + 1):
        v = r / rows
        z = top_z + (bot_z - top_z) * v
        w = top_w + (bot_w - top_w) * v
        billow_v = math.sin(v * math.pi)
        fr: list[bmesh.types.BMVert] = []
        bk: list[bmesh.types.BMVert] = []
        for c in range(cols + 1):
            u = (c / cols) * 2.0 - 1.0
            x = u * w * 0.5
            billow = (1.0 - u * u * 0.65) * billow_v * belly
            y = mast_y - 0.16 - billow
            fr.append(tmp.verts.new((x, y, z)))
            bk.append(tmp.verts.new((x, y + thick, z)))
        front_grid.append(fr)
        back_grid.append(bk)

    for r in range(rows):
        for c in range(cols):
            tmp.faces.new((front_grid[r][c], front_grid[r + 1][c], front_grid[r + 1][c + 1], front_grid[r][c + 1]))
            tmp.faces.new((back_grid[r][c], back_grid[r][c + 1], back_grid[r + 1][c + 1], back_grid[r + 1][c]))
    for c in range(cols):
        tmp.faces.new((front_grid[0][c], front_grid[0][c + 1], back_grid[0][c + 1], back_grid[0][c]))
        tmp.faces.new((front_grid[rows][c + 1], front_grid[rows][c], back_grid[rows][c], back_grid[rows][c + 1]))
    for r in range(rows):
        tmp.faces.new((front_grid[r + 1][0], front_grid[r][0], back_grid[r][0], back_grid[r + 1][0]))
        tmp.faces.new((front_grid[r][cols], front_grid[r + 1][cols], back_grid[r + 1][cols], back_grid[r][cols]))

    cb._merge_tmp(tmp, SAIL_CREAM, "painted", jitter=0.03, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)
    # Upper & lower spars/yards
    cb.cyl(0.068, 0.068, top_w + 0.65, 6, (0.0, mast_y - 0.13, top_z + 0.05), WOOD_WARM, rot=(0.0, math.pi * 0.5, 0.0))
    cb.cyl(0.058, 0.058, bot_w + 0.45, 6, (0.0, mast_y - 0.13, bot_z - 0.04), WOOD_WARM, rot=(0.0, math.pi * 0.5, 0.0))


def build_harbor_ship() -> None:
    matte = bc.create_vertex_color_material("HarborShip_Matte", 0.84, 0.02)
    painted = bc.create_vertex_color_material("HarborShip_Painted", 0.66, 0.05)
    emissive = create_emissive_mat("HarborShip_Lantern", GLOW_BASE, GLOW_AMBER, 1.85)
    cb = make_cb("PROP_HARBOR_SHIP", 906, [("matte", matte), ("painted", painted), ("emissive", emissive)])

    # Seamless lofted wooden kotia hull!
    _add_lofted_hull(cb)

    # Curved keel skeg beam & sweeping bowsprit
    cb.box((0.26, 7.6, 0.24), (0.0, -0.1, 0.09), HULL_DARK)
    cb.cyl(0.055, 0.125, 2.55, 8, (0.0, -5.25, 2.86), WOOD_DARK, rot=(math.pi * 0.36, 0.0, 0.0))
    # Aft stern rudder
    cb.box((0.14, 0.68, 1.15), (0.0, 4.30, 0.78), HULL_DARK, bevel=0.02)

    # Raised stern deckhouse cabin with pitched trim roof & glowing warm cabin windows
    cb.box((2.04, 1.88, 0.94), (0.0, 2.65, 2.12), HULL_TEAK, bevel=0.04)
    cb.box((2.26, 2.10, 0.14), (0.0, 2.65, 2.64), WOOD_DARK, bevel=0.03)
    for wx in (-0.58, 0.0, 0.58):
        cb.box((0.30, 0.08, 0.34), (wx, 1.70, 2.18), GLOW_BASE, slot="emissive", jitter=0.0)
    for sx in (-1.0, 1.0):
        cb.box((0.08, 0.34, 0.30), (sx * 1.03, 2.65, 2.18), GLOW_BASE, slot="emissive", jitter=0.0)

    # Wooden helm wheel atop cabin step
    cb.cyl(0.04, 0.04, 0.42, 6, (0.0, 1.50, 1.72), WOOD_DARK)
    cb.torus(0.28, 0.028, 12, 4, (0.0, 1.44, 1.94), WOOD_LIGHT, rot=(math.pi * 0.5, 0.0, 0.0))

    # Cargo crates & barrel tucked mid-deck
    cb.box((0.68, 0.64, 0.54), (-0.48, -0.45, 1.76), WOOD_WARM, bevel=0.02)
    cb.box((0.58, 0.54, 0.48), (0.48, -0.35, 1.74), WOOD_LIGHT, bevel=0.02)
    cb.cyl(0.27, 0.24, 0.62, 8, (0.50, 0.58, 1.79), WOOD_WARM)
    cb.torus(0.26, 0.045, 10, 4, (-0.55, 0.62, 1.54), TWINE)

    # Twin wooden masts + full billowing curved sails + saffron triangular pennants!
    cb.cyl(0.09, 0.16, 6.45, 8, (0.0, -0.25, 1.48 + 3.225), WOOD_DARK)
    _add_billowing_sail(cb, -0.25, top_z=6.25, bot_z=2.85, top_w=3.20, bot_w=3.65, belly=0.72)
    cb.prism_xz([(0.0, 7.72), (0.0, 7.26), (1.28, 7.49)], 0.04, -0.25, PENNANT_SAFFRON, slot="painted")

    cb.cyl(0.075, 0.125, 5.15, 8, (0.0, -2.45, 1.56 + 2.575), WOOD_DARK)
    _add_billowing_sail(cb, -2.45, top_z=5.32, bot_z=2.68, top_w=2.35, bot_w=2.65, belly=0.56)
    cb.prism_xz([(0.0, 6.52), (0.0, 6.14), (0.98, 6.33)], 0.04, -2.45, PENNANT_SAFFRON, slot="painted")

    # Warm glowing masthead & bow lanterns + rope rigging stays
    cb.cyl(0.18, 0.14, 0.34, 6, (0.0, -0.25, 7.98), GLOW_BASE, slot="emissive", jitter=0.0)
    cb.cyl(0.25, 0.25, 0.08, 6, (0.0, -0.25, 8.18), HULL_DARK)
    cb.cyl(0.16, 0.12, 0.30, 6, (0.0, -4.65, 2.98), GLOW_BASE, slot="emissive", jitter=0.0)
    cb.tube([(0.0, -6.15, 3.35), (0.0, -2.45, 6.45), (0.0, -0.25, 7.75), (0.0, 3.65, 2.75)], 0.024, 4, TWINE)
    for sx in (-1.0, 1.0):
        cb.tube([(sx * 1.38, -0.2, 1.80), (sx * 0.08, -0.25, 6.55)], 0.024, 4, TWINE)
        cb.tube([(sx * 1.16, -2.35, 1.88), (sx * 0.07, -2.45, 5.55)], 0.022, 4, TWINE)

    ship_obj = cb.to_object("PROP_HARBOR_SHIP", ground_to_zero=True)
    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        ship_obj,
        "IdleBob",
        {
            "rotation_euler": [
                (1, (0.0, -0.022, 0.0)),
                (45, (0.018, 0.022, 0.0)),
                (91, (-0.018, -0.022, 0.0)),
                (136, (0.0, -0.022, 0.0)),
            ],
            "location": [
                (1, (0.0, 0.0, 0.0)),
                (45, (0.0, 0.0, 0.14)),
                (91, (0.0, 0.0, -0.08)),
                (136, (0.0, 0.0, 0.0)),
            ],
        },
        interpolation="BEZIER",
    )
    bc.export_assembly(
        ship_obj,
        [ship_obj],
        os.path.join(OUT_DIR, "PROP_HARBOR_SHIP.glb"),
        export_animations=True,
    )


def main() -> None:
    builders = [
        build_crank_handle,
        build_lamp_pole,
        build_oil_flask,
        build_keepers_logbook,
        build_log_page,
        build_harbor_ship,
    ]
    for fn in builders:
        bc.reset_scene()
        fn()


if __name__ == "__main__":
    main()
