"""
Builds ALL 5 Batch 6 Nature, Trees & Foliage assets as crisp, manifold, instancing-ready
Blender 5.3.1 GLBs matching every silhouette detail of their reference sheets:
  - public/assets/models/NAT_TREE_APPLE.glb    (Apple_tree_with_red_apples_05f3d464.png)
  - public/assets/models/NAT_TREE_PINE.glb     (Pine_tree_game_asset_ef3478db.png)
  - public/assets/models/NAT_TREE_MARSH.glb    (Dead_marsh_tree_asset_1f0d3674.png)
  - public/assets/models/NAT_ROCK_SET.glb      (Rocks_in_three_sizes_92cd4538.png)
  - public/assets/models/NAT_FOLIAGE_MARSH.glb (Grass_tufts_and_plants_asset_20c6586e.png)

Draw-call budgets (ultra-low for GPU instancing!):
  - NAT_TREE_APPLE    : 2 / 3 calls, <= 3000 tris, H ~5.0 m
  - NAT_TREE_PINE     : 1 / 2 calls, <= 2500 tris, H ~7.5 m
  - NAT_TREE_MARSH    : 1 / 3 calls, <= 3000 tris, H ~6.2 m
  - NAT_ROCK_SET      : 1 / 3 calls, <= 2000 tris, H ~2.2 m
  - NAT_FOLIAGE_MARSH : 1 / 4 calls, <= 1500 tris, H ~1.4 m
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

# Palette tuned for stylized low-poly PBR readability matching the reference sheets
BARK_WARM = 0x9C724E
BARK_DARK = 0x704E32
BARK_DEAD = 0xA89C8D
BARK_DEAD_DARK = 0x82786D
SOIL = 0x997B59
MOSS_TOP = 0x9AB652
MOSS_DARK = 0x769440
MOSS_HANG = 0x94AA86
GRASS_BRIGHT = 0x97B356
GRASS_MID = 0x72964B

LEAF_TOP = 0xA8C060
LEAF_MID = 0x7B9E50
LEAF_DEEP = 0x54753C
APPLE_RED = 0xDE483E
APPLE_DARK = 0xA82E28

PINE_TIP = 0x79A98D
PINE_MID = 0x5A8874
PINE_DEEP = 0x3D6356

FUNGI_TOP = 0xD4B990
FUNGI_UNDER = 0x9E8262

ROCK_LIGHT = 0xC4BFB3
ROCK_MID = 0xA5A095
ROCK_DARK = 0x848078

CATTAIL_HEAD = 0x8A5032
REED_GREEN = 0x5F8745
REED_LIGHT = 0x82A653
FLOWER_WHITE = 0xF0EDE4
FLOWER_YELLOW = 0xE6B83A
FLOWER_CENTER = 0xD69128


def make_builder(asset_name: str, seed: int, slots: list[tuple[str, bpy.types.Material]]) -> bc.CraftBuilder:
    cb = bc.CraftBuilder(asset_name, seed=seed)
    cb.materials.clear()
    cb.mat_slots.clear()
    for key, mat in slots:
        cb.add_mat(key, mat)
    return cb


def add_tapered_branch(
    cb: bc.CraftBuilder,
    pts: list[tuple[float, float, float]],
    radii: list[float],
    segs: int,
    hex_color: int,
    slot: str = "matte",
    jitter: float = 0.06,
    cap_tip: bool = True,
    ao_base_z: float | None = None,
    ao_height: float = 0.0,
    ao_strength: float = 0.0,
) -> None:
    """Organic gnarled tapered tube with twist-free parallel-transport frame."""
    vecs = [Vector(p) for p in pts]
    n = len(vecs)
    if n < 2:
        return
    tmp = bmesh.new()
    rings: list[list[bmesh.types.BMVert]] = []
    prev_t: Vector | None = None
    side = Vector((1, 0, 0))
    norm = Vector((0, 1, 0))

    for i, p in enumerate(vecs):
        if i == 0:
            t = (vecs[1] - vecs[0]).normalized()
        elif i == n - 1:
            t = (vecs[-1] - vecs[-2]).normalized()
        else:
            t = (vecs[i + 1] - vecs[i - 1]).normalized()

        if prev_t is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.85 else Vector((1, 0, 0))
            side = t.cross(ref).normalized()
            norm = side.cross(t).normalized()
        else:
            q = prev_t.rotation_difference(t)
            side = (q @ side).normalized()
            norm = side.cross(t).normalized()
        prev_t = t

        r_base = radii[min(i, len(radii) - 1)]
        ring: list[bmesh.types.BMVert] = []
        for j in range(segs):
            a = (j / segs) * math.pi * 2.0
            # Subtle organic bark fluting on lower trunk rings
            flute = 1.0 + (0.08 * math.sin(a * 3.0 + i * 0.9) if r_base > 0.14 else 0.0)
            rr = r_base * flute
            off = side * (math.cos(a) * rr) + norm * (math.sin(a) * rr)
            ring.append(tmp.verts.new(p + off))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            tmp.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    tmp.faces.new(list(reversed(rings[0])))
    if cap_tip:
        tmp.faces.new(rings[-1])
    cb._merge_tmp(tmp, hex_color, slot, jitter=jitter, ao_base_z=ao_base_z, ao_height=ao_height, ao_strength=ao_strength, smooth=False)


def add_leaf_blade(
    cb: bc.CraftBuilder,
    origin: tuple[float, float, float],
    direction: tuple[float, float, float],
    length: float,
    width: float,
    hex_color: int,
    slot: str = "matte",
    bend: float = 0.16,
    roll: float = 0.0,
) -> None:
    """Thin double-sided diamond-teardrop botanical blade (8 tris, reads from every angle)."""
    d = Vector(direction).normalized()
    up_ref = Vector((0, 0, 1)) if abs(d.z) < 0.92 else Vector((1, 0, 0))
    right = d.cross(up_ref).normalized()
    up = right.cross(d).normalized()
    if abs(roll) > 1e-4:
        rm = Matrix.Rotation(roll, 3, d)
        right = rm @ right
        up = rm @ up

    o = Vector(origin)
    mid = o + d * (length * 0.45) + up * (length * bend * 0.4)
    tip = o + d * length - up * (length * bend)
    thick = max(0.008, width * 0.09)

    tmp = bmesh.new()
    vb = tmp.verts.new(o)
    vl = tmp.verts.new(mid - right * (width * 0.5))
    vr = tmp.verts.new(mid + right * (width * 0.5))
    vt = tmp.verts.new(tip)
    vc_u = tmp.verts.new(mid + up * thick)
    vc_d = tmp.verts.new(mid - up * thick)
    for tri in (
        (vb, vr, vc_u),
        (vb, vc_u, vl),
        (vc_u, vr, vt),
        (vc_u, vt, vl),
        (vb, vl, vc_d),
        (vb, vc_d, vr),
        (vc_d, vl, vt),
        (vc_d, vt, vr),
    ):
        tmp.faces.new(tri)
    cb._merge_tmp(tmp, hex_color, slot, jitter=0.06, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)


def add_faceted_canopy_lobe(
    cb: bc.CraftBuilder,
    center: tuple[float, float, float],
    radius: float,
    scale: tuple[float, float, float],
    u_segs: int,
    v_rings: int,
) -> None:
    """Organic faceted low-poly foliage puff with per-face sunlit top-to-bottom vertex gradient."""
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=u_segs, v_segments=v_rings, radius=radius)
    rng = cb.rng
    for v in tmp.verts:
        n = v.co.normalized()
        bump = 1.0 + 0.08 * math.sin(n.x * 3.8 + n.y * 2.9) * math.cos(n.z * 3.2) + rng.uniform(-0.035, 0.035)
        sz = scale[2] * (0.82 if n.z < -0.25 else 1.0)
        v.co = Vector((v.co.x * scale[0] * bump, v.co.y * scale[1] * bump, v.co.z * sz * bump)) + Vector(center)
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    tmp.normal_update()

    # Merge manually so each face gets top/side/bottom sunlit color!
    v_map: dict[int, bmesh.types.BMVert] = {}
    for v in tmp.verts:
        v_map[v.index] = cb.bm.verts.new(v.co)
    mat_idx = cb.mat_slots["matte"]
    for f in tmp.faces:
        try:
            nf = cb.bm.faces.new([v_map[v.index] for v in f.verts])
        except ValueError:
            continue
        nf.material_index = mat_idx
        nf.smooth = False
        nz = f.normal.z
        if nz > 0.35:
            col = LEAF_TOP
        elif nz > -0.2:
            col = LEAF_MID
        else:
            col = LEAF_DEEP
        lum = 1.0 + (rng.random() - 0.5) * 0.12
        rgba = bc.tint_rgba(col, lum)
        for lp in nf.loops:
            lp[cb.col_layer] = rgba
    tmp.free()


def add_apple_shape(cb: bc.CraftBuilder, pos: tuple[float, float, float], r: float = 0.12) -> None:
    """Cute plump lathed low-poly red apple with subtle top dimple & brown stem."""
    px, py, pz = pos
    cb.cyl(r * 0.92, r * 0.62, r * 0.72, 7, (px, py, pz - r * 0.36), APPLE_DARK, slot="painted", jitter=0.04)
    cb.cyl(r * 0.76, r * 0.92, r * 0.76, 7, (px, py, pz + r * 0.34), APPLE_RED, slot="painted", jitter=0.04)
    cb.cyl(r * 0.10, r * 0.12, r * 0.52, 4, (px, py, pz + r * 0.85), BARK_DARK, rot=(0.18, 0.12, 0.0), slot="matte")


def add_ground_mound(cb: bc.CraftBuilder, radius: float, height: float, segs: int = 10) -> None:
    """Low stylized dirt-rimmed mossy ground pad grounded cleanly at Z=0."""
    tmp = bmesh.new()
    bot_ring: list[bmesh.types.BMVert] = []
    top_ring: list[bmesh.types.BMVert] = []
    rng = cb.rng
    for i in range(segs):
        a = (i / segs) * math.pi * 2.0
        rr = radius * (1.0 + 0.12 * math.sin(a * 3.0 + 0.5) + rng.uniform(-0.06, 0.06))
        bot_ring.append(tmp.verts.new((math.cos(a) * rr * 1.06, math.sin(a) * rr * 1.06, 0.0)))
        top_ring.append(tmp.verts.new((math.cos(a) * rr * 0.96, math.sin(a) * rr * 0.96, height + rng.uniform(-0.015, 0.02))))
    v_bot_c = tmp.verts.new((0, 0, 0.0))
    v_top_c = tmp.verts.new((0, 0, height + 0.04))

    for i in range(segs):
        j = (i + 1) % segs
        tmp.faces.new((bot_ring[i], bot_ring[j], top_ring[j], top_ring[i]))
        tmp.faces.new((top_ring[i], top_ring[j], v_top_c))
        tmp.faces.new((bot_ring[j], bot_ring[i], v_bot_c))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    tmp.normal_update()
    v_map: dict[int, bmesh.types.BMVert] = {v.index: cb.bm.verts.new(v.co) for v in tmp.verts}
    mat_idx = cb.mat_slots["matte"]
    for f in tmp.faces:
        try:
            nf = cb.bm.faces.new([v_map[v.index] for v in f.verts])
        except ValueError:
            continue
        nf.material_index = mat_idx
        nf.smooth = False
        col = MOSS_TOP if f.normal.z > 0.45 else SOIL
        rgba = bc.tint_rgba(col, 1.0 + (rng.random() - 0.5) * 0.12)
        for lp in nf.loops:
            lp[cb.col_layer] = rgba
    tmp.free()


def add_grass_tuft(cb: bc.CraftBuilder, pos: tuple[float, float, float], scale: float = 1.0, blades: int = 5) -> None:
    gx, gy, gz = pos
    for i in range(blades):
        a = (i / blades) * math.pi * 2.0 + cb.rng.uniform(-0.25, 0.25)
        lean = cb.rng.uniform(0.32, 0.62)
        d = (math.cos(a) * lean, math.sin(a) * lean, 1.0)
        add_leaf_blade(
            cb,
            (gx + math.cos(a) * 0.04 * scale, gy + math.sin(a) * 0.04 * scale, gz),
            d,
            cb.rng.uniform(0.28, 0.48) * scale,
            0.095 * scale,
            GRASS_BRIGHT if i % 2 == 0 else GRASS_MID,
            bend=0.22,
        )


# ─────────────────────────────────────────────────────────────────────────────
# 1. NAT_TREE_APPLE  (Target H: 5.0 m, <= 3000 tris, 2 / 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def build_apple_tree() -> None:
    cb = make_builder(
        "NAT_TREE_APPLE",
        seed=601,
        slots=[
            ("matte", bc.create_vertex_color_material("AppleTree_Matte", 0.90, 0.02)),
            ("painted", bc.create_vertex_color_material("AppleTree_Apple", 0.45, 0.06)),
        ],
    )

    # Gnarled curved main trunk (Z = 0 .. 2.35)
    add_tapered_branch(
        cb,
        [(0.0, 0.0, 0.0), (0.08, -0.04, 0.65), (-0.14, 0.05, 1.35), (0.04, 0.0, 2.05), (0.0, 0.0, 2.55)],
        [0.44, 0.30, 0.26, 0.22, 0.16],
        segs=8,
        hex_color=BARK_WARM,
        ao_base_z=0.0,
        ao_height=0.7,
        ao_strength=0.28,
    )

    # 6 sprawling buttress roots gripping ground cleanly at Z = 0
    for i in range(6):
        a = (i / 6.0) * math.pi * 2.0 + cb.rng.uniform(-0.18, 0.18)
        ca, sa = math.cos(a), math.sin(a)
        rlen = cb.rng.uniform(0.95, 1.30)
        add_tapered_branch(
            cb,
            [(ca * 0.22, sa * 0.22, 0.42), (ca * rlen * 0.56, sa * rlen * 0.56, 0.16), (ca * rlen, sa * rlen, 0.02)],
            [0.18, 0.11, 0.04],
            segs=5,
            hex_color=BARK_WARM if i % 2 == 0 else BARK_DARK,
        )
        # Small grass blades tucked between roots
        ga = a + math.pi / 6.0
        add_grass_tuft(cb, (math.cos(ga) * 0.58, math.sin(ga) * 0.58, 0.0), scale=0.68, blades=3)

    # 5 primary gnarled forked boughs radiating into canopy lobes
    boughs = [
        [(0.0, 0.0, 1.95), (-0.72, -0.25, 2.38), (-1.42, -0.35, 2.75)],
        [(0.0, 0.0, 2.05), (0.68, -0.32, 2.48), (1.35, -0.28, 2.86)],
        [(0.0, 0.0, 2.10), (-0.28, 0.66, 2.65), (-0.52, 1.15, 3.10)],
        [(0.0, 0.0, 2.15), (0.42, 0.62, 2.72), (0.85, 1.05, 3.18)],
        [(0.0, 0.0, 2.35), (-0.05, -0.10, 3.05), (0.04, 0.05, 3.65)],
    ]
    for b_pts in boughs:
        add_tapered_branch(cb, b_pts, [0.16, 0.11, 0.06], segs=5, hex_color=BARK_WARM)

    # 8 organic faceted canopy lobes forming broad storybook apple crown (top ≈ 5.0 m)
    lobes = [
        ((0.0, 0.0, 3.92), 1.08, (1.12, 1.06, 0.94)),       # hero crown peak
        ((-1.08, -0.32, 3.45), 0.88, (1.08, 1.00, 0.90)),   # mid-left
        ((1.02, -0.25, 3.55), 0.86, (1.06, 1.02, 0.90)),    # mid-right
        ((-1.62, -0.12, 2.78), 0.72, (1.05, 0.98, 0.85)),   # low-left
        ((1.55, 0.08, 2.86), 0.72, (1.02, 0.98, 0.85)),     # low-right
        ((-0.25, -0.82, 3.15), 0.84, (1.06, 0.96, 0.88)),   # front pocket
        ((-0.42, 0.88, 3.32), 0.88, (1.08, 1.02, 0.90)),    # back-left
        ((0.68, 0.82, 3.22), 0.80, (1.02, 1.00, 0.88)),     # back-right
    ]
    for c_pos, r, sc in lobes:
        add_faceted_canopy_lobe(cb, c_pos, r, sc, u_segs=12, v_rings=8)
        # 3 expressive outward 2-leaf sprigs tucked around each lobe silhouette
        cx, cy, cz = c_pos
        for k in range(3):
            la = (k / 3.0) * math.pi * 2.0 + cb.rng.uniform(-0.3, 0.3)
            lz_dir = cb.rng.uniform(0.18, 0.72)
            d = Vector((math.cos(la), math.sin(la), lz_dir)).normalized()
            orig = Vector((cx, cy, cz)) + d * (r * 0.90)
            add_leaf_blade(cb, (orig.x, orig.y, orig.z), (d.x, d.y, d.z), 0.36, 0.16, LEAF_TOP if lz_dir > 0.3 else LEAF_MID, bend=0.22)

    # 6 bright hanging red apples prominently placed OUTSIDE canopy pockets!
    apple_positions = [
        (-0.88, -1.24, 2.86),
        (0.52, -1.36, 2.94),
        (1.06, -1.04, 3.60),
        (-1.76, -0.66, 2.24),
        (1.78, -0.34, 2.32),
        (-0.18, 1.48, 2.88),
    ]
    for ap in apple_positions:
        add_apple_shape(cb, ap, r=0.175)

    cb.finalize_and_export(os.path.join(OUT_DIR, "NAT_TREE_APPLE.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 2. NAT_TREE_PINE  (Target H: 7.5 m, <= 2500 tris, 1 / 2 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def add_scalloped_pine_tier(
    cb: bc.CraftBuilder,
    base_z: float,
    top_z: float,
    r_bot: float,
    r_top: float,
    lobes: int,
    rot_offset: float,
    is_top: bool = False,
) -> None:
    """Chunky broad-tipped drooping evergreen bough skirt matching Pine_tree_game_asset_ef3478db."""
    tmp = bmesh.new()
    segs = lobes * 3  # 2 broad paddle vertices + 1 recessed notch per bough!
    top_ring: list[bmesh.types.BMVert] = []
    mid_ring: list[bmesh.types.BMVert] = []
    bot_ring: list[bmesh.types.BMVert] = []

    h = top_z - base_z
    mid_z = base_z + h * 0.42
    rng = cb.rng
    for i in range(segs):
        sub = i % 3
        a = rot_offset + (i / segs) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        is_notch = (sub == 2)
        if is_notch:
            flare = 0.80 + rng.uniform(-0.02, 0.02)
            drop = 0.16
            mid_f = 0.88
        else:
            flare = 1.12 + rng.uniform(-0.04, 0.05)
            drop = -0.14 + rng.uniform(-0.05, 0.04)
            mid_f = 1.05
        mid_r = (r_top * 0.36 + r_bot * 0.64) * mid_f
        bot_r = r_bot * flare

        top_ring.append(tmp.verts.new((ca * r_top, sa * r_top, top_z)))
        mid_ring.append(tmp.verts.new((ca * mid_r, sa * mid_r, mid_z + (0.04 if is_notch else drop * 0.25))))
        bot_ring.append(tmp.verts.new((ca * bot_r, sa * bot_r, base_z + drop)))

    v_peak = tmp.verts.new((0, 0, top_z + (0.30 if is_top else 0.0)))
    v_bot_c = tmp.verts.new((0, 0, base_z + 0.28))

    for i in range(segs):
        j = (i + 1) % segs
        if is_top:
            tmp.faces.new((mid_ring[i], mid_ring[j], v_peak))
        else:
            tmp.faces.new((mid_ring[i], mid_ring[j], top_ring[j], top_ring[i]))
        tmp.faces.new((bot_ring[i], bot_ring[j], mid_ring[j], mid_ring[i]))
        tmp.faces.new((bot_ring[j], bot_ring[i], v_bot_c))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    tmp.normal_update()
    v_map: dict[int, bmesh.types.BMVert] = {v.index: cb.bm.verts.new(v.co) for v in tmp.verts}
    mat_idx = cb.mat_slots["matte"]
    for f in tmp.faces:
        try:
            nf = cb.bm.faces.new([v_map[v.index] for v in f.verts])
        except ValueError:
            continue
        nf.material_index = mat_idx
        nf.smooth = False
        nz = f.normal.z
        if nz > 0.34:
            col = PINE_TIP
        elif nz > -0.15:
            col = PINE_MID
        else:
            col = PINE_DEEP
        rgba = bc.tint_rgba(col, 1.0 + (rng.random() - 0.5) * 0.11)
        for lp in nf.loops:
            lp[cb.col_layer] = rgba
    tmp.free()


def build_pine_tree() -> None:
    cb = make_builder(
        "NAT_TREE_PINE",
        seed=602,
        slots=[("matte", bc.create_vertex_color_material("PineTree_Matte", 0.90, 0.02))],
    )

    # Low grassy earthen base pad (Z = 0 .. 0.16)
    add_ground_mound(cb, radius=1.28, height=0.16, segs=10)
    for i in range(5):
        ga = (i / 5.0) * math.pi * 2.0 + 0.3
        add_grass_tuft(cb, (math.cos(ga) * 0.86, math.sin(ga) * 0.86, 0.14), scale=0.80, blades=4)

    # Sturdy fluted brown trunk rising into crown skirts
    add_tapered_branch(
        cb,
        [(0, 0, 0.10), (0, 0, 1.25), (0, 0, 2.55), (0, 0, 4.20)],
        [0.44, 0.30, 0.24, 0.16],
        segs=8,
        hex_color=BARK_WARM,
        ao_base_z=0.10,
        ao_height=0.75,
        ao_strength=0.24,
    )
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        add_tapered_branch(
            cb,
            [(ca * 0.22, sa * 0.22, 0.52), (ca * 0.68, sa * 0.68, 0.14)],
            [0.14, 0.06],
            segs=4,
            hex_color=BARK_DARK,
        )

    # 5 lush chunky broad-paddle evergreen bough tiers (peak H ≈ 7.50 m)
    add_scalloped_pine_tier(cb, base_z=1.95, top_z=3.45, r_bot=2.12, r_top=1.05, lobes=9, rot_offset=0.0)
    add_scalloped_pine_tier(cb, base_z=3.05, top_z=4.48, r_bot=1.74, r_top=0.82, lobes=8, rot_offset=0.38)
    add_scalloped_pine_tier(cb, base_z=4.10, top_z=5.45, r_bot=1.38, r_top=0.60, lobes=7, rot_offset=0.78)
    add_scalloped_pine_tier(cb, base_z=5.08, top_z=6.32, r_bot=1.04, r_top=0.38, lobes=6, rot_offset=1.18)
    add_scalloped_pine_tier(cb, base_z=5.96, top_z=7.22, r_bot=0.72, r_top=0.08, lobes=5, rot_offset=1.55, is_top=True)

    cb.finalize_and_export(os.path.join(OUT_DIR, "NAT_TREE_PINE.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 3. NAT_TREE_MARSH  (Target H: 6.2 m, <= 3000 tris, 1 / 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def add_hanging_moss(cb: bc.CraftBuilder, pos: tuple[float, float, float], width: float, drop: float, yaw: float) -> None:
    """Ragged draping Spanish moss ribbon hanging vertically beneath dead limbs."""
    cx, cy, cz = pos
    ca, sa = math.cos(yaw), math.sin(yaw)
    tmp = bmesh.new()
    # 3 staggered pointed icicle-like hanging tongues
    offsets = [(-width * 0.34, drop * 0.72), (0.0, drop * 1.0), (width * 0.34, drop * 0.62)]
    for ox, length in offsets:
        w2 = width * 0.22
        v0 = tmp.verts.new((cx + ca * (ox - w2), cy + sa * (ox - w2), cz + 0.04))
        v1 = tmp.verts.new((cx + ca * (ox + w2), cy + sa * (ox + w2), cz + 0.04))
        v2 = tmp.verts.new((cx + ca * ox - sa * 0.03, cy + sa * ox + ca * 0.03, cz - length))
        v3 = tmp.verts.new((cx + ca * ox + sa * 0.03, cy + sa * ox - ca * 0.03, cz - length * 0.92))
        tmp.faces.new((v0, v1, v2))
        tmp.faces.new((v1, v0, v3))
    cb._merge_tmp(tmp, MOSS_HANG, "matte", jitter=0.07, ao_base_z=None, ao_height=0.0, ao_strength=0.0, smooth=False)


def add_shelf_fungus(cb: bc.CraftBuilder, pos: tuple[float, float, float], dir_xy: float, radius: float) -> None:
    """Layered bracket mushroom projecting horizontally off tree trunk."""
    ca, sa = math.cos(dir_xy), math.sin(dir_xy)
    fx, fy, fz = pos
    cb.cyl(radius, radius * 0.55, radius * 0.34, 7, (fx + ca * radius * 0.52, fy + sa * radius * 0.52, fz), FUNGI_TOP, jitter=0.05)
    cb.cyl(radius * 0.78, radius * 0.28, radius * 0.14, 7, (fx + ca * radius * 0.45, fy + sa * radius * 0.45, fz - radius * 0.18), FUNGI_UNDER, jitter=0.04)


def build_marsh_tree() -> None:
    cb = make_builder(
        "NAT_TREE_MARSH",
        seed=603,
        slots=[("matte", bc.create_vertex_color_material("MarshTree_Matte", 0.92, 0.02))],
    )

    # Low mossy marsh earthen pad (Z = 0 .. 0.20)
    add_ground_mound(cb, radius=1.55, height=0.20, segs=10)
    for i in range(4):
        ga = (i / 4.0) * math.pi * 2.0 + 0.5
        add_grass_tuft(cb, (math.cos(ga) * 0.96, math.sin(ga) * 0.96, 0.18), scale=0.65, blades=3)

    # Twisted weathered dead trunk (Z = 0.14 .. 4.15)
    add_tapered_branch(
        cb,
        [(0.0, 0.0, 0.14), (-0.12, 0.08, 1.05), (-0.28, -0.05, 2.15), (-0.10, 0.02, 3.25), (0.08, -0.04, 4.20)],
        [0.48, 0.34, 0.28, 0.20, 0.13],
        segs=7,
        hex_color=BARK_DEAD,
        ao_base_z=0.14,
        ao_height=0.9,
        ao_strength=0.26,
    )

    # 7 sprawling gnarled roots anchoring tree into marsh pad
    for i in range(7):
        a = (i / 7.0) * math.pi * 2.0 + cb.rng.uniform(-0.18, 0.18)
        ca, sa = math.cos(a), math.sin(a)
        rlen = cb.rng.uniform(1.15, 1.52)
        add_tapered_branch(
            cb,
            [(ca * 0.26, sa * 0.26, 0.56), (ca * rlen * 0.55, sa * rlen * 0.55, 0.30), (ca * rlen, sa * rlen, 0.14)],
            [0.18, 0.10, 0.035],
            segs=5,
            hex_color=BARK_DEAD if i % 2 == 0 else BARK_DEAD_DARK,
        )

    # Primary crooked bare limbs & forked twigs (chunky woody silhouettes!) reaching H ≈ 6.20 m
    branches = [
        # Left sweeping lower bough
        ([(-0.22, -0.02, 2.65), (-0.98, -0.18, 2.95), (-1.58, -0.12, 3.68), (-1.92, -0.05, 4.18)], [0.22, 0.15, 0.085, 0.038]),
        ([(-1.24, -0.15, 3.22), (-1.45, 0.36, 3.85), (-1.62, 0.62, 4.22)], [0.11, 0.068, 0.032]),
        # Right crooked bough
        ([(-0.14, 0.0, 2.85), (0.68, 0.12, 3.25), (1.36, 0.08, 3.65), (1.88, -0.10, 3.88)], [0.21, 0.14, 0.08, 0.036]),
        ([(0.95, 0.10, 3.40), (1.18, -0.45, 4.02), (1.38, -0.68, 4.38)], [0.10, 0.06, 0.03]),
        # Upper-left soaring fork
        ([(-0.12, 0.02, 3.55), (-0.75, 0.14, 4.35), (-0.92, 0.05, 5.25), (-1.18, -0.12, 5.95)], [0.18, 0.12, 0.072, 0.032]),
        ([(-0.75, 0.14, 4.35), (-0.42, -0.35, 5.15), (-0.52, -0.48, 5.65)], [0.095, 0.058, 0.028]),
        # Upper-right soaring fork (highest peak ~6.2 m)
        ([(0.05, -0.02, 3.92), (0.65, -0.08, 4.68), (0.86, 0.16, 5.52), (0.72, 0.22, 6.20)], [0.17, 0.115, 0.068, 0.03]),
        ([(0.65, -0.08, 4.68), (1.12, 0.28, 5.18), (1.36, 0.42, 5.42)], [0.09, 0.056, 0.028]),
        # Mid-crown rear branch
        ([(-0.08, 0.05, 3.85), (0.05, 0.72, 4.55), (-0.18, 1.15, 5.22)], [0.13, 0.08, 0.034]),
    ]
    for pts, rads in branches:
        add_tapered_branch(cb, pts, rads, segs=6, hex_color=BARK_DEAD)

    # Draping Spanish moss curtains hanging straight down under limbs
    moss_spots = [
        ((-1.32, -0.16, 3.32), 0.44, 1.05, 0.1),
        ((-0.88, -0.12, 2.95), 0.36, 0.85, 0.4),
        ((1.05, 0.09, 3.45), 0.46, 1.12, -0.2),
        ((0.72, -0.05, 4.72), 0.38, 0.92, 0.3),
        ((-0.78, 0.12, 4.38), 0.34, 0.82, -0.4),
        ((1.52, 0.04, 3.72), 0.30, 0.72, 0.2),
    ]
    for mp, mw, md, myaw in moss_spots:
        add_hanging_moss(cb, mp, mw, md, myaw)

    # Bracket shelf fungi protruding from lower trunk
    add_shelf_fungus(cb, (-0.36, -0.20, 1.38), math.radians(-145), 0.24)
    add_shelf_fungus(cb, (0.06, -0.24, 1.72), math.radians(-62), 0.20)
    add_shelf_fungus(cb, (0.12, -0.18, 2.02), math.radians(-38), 0.16)

    cb.finalize_and_export(os.path.join(OUT_DIR, "NAT_TREE_MARSH.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 4. NAT_ROCK_SET  (Target H: 2.2 m, <= 2000 tris, 1 / 3 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def add_mossy_boulder(
    cb: bc.CraftBuilder,
    center: tuple[float, float, float],
    scale: tuple[float, float, float],
    subdiv: int = 2,
    yaw: float = 0.0,
) -> None:
    """Chiseled faceted boulder with flat resting base and lush yellow-olive moss cap."""
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=1.0)
    rng = cb.rng
    rot_m = Euler((0, 0, yaw), "XYZ").to_matrix()
    for v in tmp.verts:
        p = v.co.copy()
        # Stylized angular cleavage sculpting
        warp = 1.0 + 0.15 * math.sin(p.x * 2.8 + p.z * 2.1) - 0.12 * math.cos(p.y * 3.1) + rng.uniform(-0.08, 0.08)
        p.x *= scale[0] * warp
        p.y *= scale[1] * warp
        # Taper softly upward into peak silhouette like reference sheet
        taper = 1.0 - max(0.0, p.z) * 0.28
        p.x *= taper
        p.y *= taper
        p.z *= scale[2] * warp
        # Flatten bottom squarely on ground plane
        if p.z < -scale[2] * 0.56:
            p.z = -scale[2] * 0.56
        p = rot_m @ p
        v.co = p + Vector((center[0], center[1], center[2] + scale[2] * 0.56))

    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    tmp.normal_update()
    v_map: dict[int, bmesh.types.BMVert] = {v.index: cb.bm.verts.new(v.co) for v in tmp.verts}
    mat_idx = cb.mat_slots["matte"]
    for f in tmp.faces:
        try:
            nf = cb.bm.faces.new([v_map[v.index] for v in f.verts])
        except ValueError:
            continue
        nf.material_index = mat_idx
        nf.smooth = False
        fc = f.calc_center_median()
        h_frac = (fc.z - center[2]) / max(0.01, scale[2] * 1.56)
        nz = f.normal.z
        # Clean continuous moss cap draping smoothly over upper crown (no speckled faces!)
        cap_line = 0.66 + 0.08 * math.sin(math.atan2(fc.y - center[1], fc.x - center[0]) * 3.0)
        if h_frac > cap_line and nz > 0.08:
            col = MOSS_TOP if (h_frac > cap_line + 0.09 or nz > 0.62) else MOSS_DARK
        elif h_frac > 0.40:
            col = ROCK_LIGHT
        elif h_frac > 0.16:
            col = ROCK_MID
        else:
            col = ROCK_DARK
        rgba = bc.tint_rgba(col, 1.0 + (rng.random() - 0.5) * 0.08)
        for lp in nf.loops:
            lp[cb.col_layer] = rgba
    tmp.free()


def build_rock_set() -> None:
    cb = make_builder(
        "NAT_ROCK_SET",
        seed=604,
        slots=[("matte", bc.create_vertex_color_material("RockSet_Matte", 0.92, 0.02))],
    )

    # Upgraded sculpted stratified coastal boulder cluster w/ broad natural ledges,
    # lush moss caps, and nested small cobble pebbles (still 1 instanced draw call!).
    add_mossy_boulder(cb, (0.45, 0.12, 0.0), (1.08, 0.88, 1.42), subdiv=3, yaw=0.25)    # Hero peak
    add_mossy_boulder(cb, (0.98, 0.42, 0.0), (0.64, 0.56, 0.88), subdiv=2, yaw=1.35)    # Buttress shoulder
    add_mossy_boulder(cb, (-0.98, 0.24, 0.0), (0.82, 0.68, 0.92), subdiv=3, yaw=-0.42)  # Medium left
    add_mossy_boulder(cb, (1.18, -0.34, 0.0), (0.60, 0.54, 0.62), subdiv=2, yaw=0.82)   # Right front shelf
    add_mossy_boulder(cb, (-0.32, -0.58, 0.0), (0.50, 0.44, 0.46), subdiv=2, yaw=0.14)  # Center cobble
    add_mossy_boulder(cb, (-1.58, -0.22, 0.0), (0.44, 0.38, 0.40), subdiv=2, yaw=-0.7)  # Left cobble
    # Small tucked accent pebbles anchoring cluster into soil!
    add_mossy_boulder(cb, (0.28, -0.78, 0.0), (0.26, 0.22, 0.20), subdiv=1, yaw=0.6)
    add_mossy_boulder(cb, (-1.18, -0.62, 0.0), (0.24, 0.20, 0.18), subdiv=1, yaw=-1.1)
    # Subtle grass tufts sprouting cleanly between boulders!
    add_grass_tuft(cb, (-0.24, 0.22, 0.0), scale=0.68, blades=3)
    add_grass_tuft(cb, (0.72, -0.52, 0.0), scale=0.58, blades=3)

    cb.finalize_and_export(os.path.join(OUT_DIR, "NAT_ROCK_SET.glb"), ground_to_zero=True)


# ─────────────────────────────────────────────────────────────────────────────
# 5. NAT_FOLIAGE_MARSH  (Target H: 1.4 m, <= 1500 tris, 1 / 4 draw calls)
# ─────────────────────────────────────────────────────────────────────────────
def add_wildflower(cb: bc.CraftBuilder, pos: tuple[float, float, float], petal_hex: int, height: float) -> None:
    """Cheerful low-poly daisy / buttercup wildflower with slender stem & petal ring."""
    fx, fy, fz = pos
    top = (fx + cb.rng.uniform(-0.04, 0.04), fy + cb.rng.uniform(-0.04, 0.04), fz + height)
    cb.tube([(fx, fy, fz), top], 0.009, 3, REED_GREEN)
    # Warm center disk + 5 flat outward petals
    cb.cyl(0.022, 0.022, 0.016, 5, top, FLOWER_CENTER, rot=(0.28, 0.0, 0.0))
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0
        add_leaf_blade(cb, top, (math.cos(a), math.sin(a), 0.25), 0.068, 0.036, petal_hex, bend=0.1)


def build_marsh_foliage() -> None:
    cb = make_builder(
        "NAT_FOLIAGE_MARSH",
        seed=605,
        slots=[("matte", bc.create_vertex_color_material("MarshFoliage_Matte", 0.90, 0.02))],
    )

    # Compact mossy earthen vignette base (Z = 0 .. 0.12)
    add_ground_mound(cb, radius=0.74, height=0.12, segs=12)

    # 3 tall iconic cattail reeds rising cleanly to ~1.40 m on left side
    cattails = [
        ((-0.38, -0.02, 0.11), (-0.48, -0.04, 1.18), 0.20, 0.056),
        ((-0.20, 0.06, 0.11), (-0.24, 0.04, 1.40), 0.24, 0.060),
        ((-0.02, -0.06, 0.11), (0.06, -0.08, 1.24), 0.22, 0.056),
    ]
    for p0, p_top, head_h, head_r in cattails:
        p_mid = ((p0[0] + p_top[0]) * 0.5, (p0[1] + p_top[1]) * 0.5, (p0[2] + p_top[2]) * 0.55)
        cb.tube([p0, p_mid, p_top], 0.017, 4, REED_GREEN)
        hz = p_top[2] - 0.19
        cb.cyl(head_r * 0.92, head_r, head_h, 8, (p_top[0], p_top[1], hz), CATTAIL_HEAD)
        cb.cyl(0.010, head_r * 0.65, 0.045, 6, (p_top[0], p_top[1], hz + head_h * 0.56), CATTAIL_HEAD)
        cb.cyl(head_r * 0.62, 0.012, 0.038, 6, (p_top[0], p_top[1], hz - head_h * 0.56), CATTAIL_HEAD)

    # Tall arching marsh reed blades framing cattails
    for i in range(11):
        a = (i / 11.0) * math.pi * 2.0
        ox = -0.22 + math.cos(a) * 0.12
        oy = 0.02 + math.sin(a) * 0.12
        add_leaf_blade(
            cb,
            (ox, oy, 0.11),
            (math.cos(a) * 0.55, math.sin(a) * 0.55, 1.0),
            cb.rng.uniform(0.55, 0.92),
            0.095,
            REED_LIGHT if i % 2 == 0 else REED_GREEN,
            bend=0.35,
        )

    # Lush airy leafy bush on right side (X = +0.30) — 32 full-hemisphere leaf blades!
    bx, by, bz = 0.30, 0.04, 0.30
    cb.sphere(0.24, (bx, by, bz), LEAF_MID, scale=(1.04, 0.96, 0.84), subdiv=2)
    for i in range(32):
        phi = math.acos(1.0 - 2.0 * (i + 0.5) / 32.0) * 0.88
        theta = i * 2.39996
        dx = math.sin(phi) * math.cos(theta)
        dy = math.sin(phi) * math.sin(theta)
        dz = math.cos(phi)
        orig = (bx + dx * 0.17, by + dy * 0.17, bz + dz * 0.15)
        col = LEAF_TOP if dz > 0.45 else (LEAF_MID if dz > 0.05 else PINE_MID)
        add_leaf_blade(cb, orig, (dx, dy, dz), 0.25, 0.15, col, bend=0.22, roll=0.18)

    # Foreground grass tufts
    add_grass_tuft(cb, (-0.55, -0.32, 0.12), scale=0.72, blades=4)
    add_grass_tuft(cb, (0.04, -0.38, 0.12), scale=0.68, blades=4)

    # Cheerful white daisies & golden buttercups in foreground
    flowers = [
        ((-0.42, -0.44, 0.12), FLOWER_WHITE, 0.28),
        ((-0.22, -0.36, 0.12), FLOWER_WHITE, 0.34),
        ((-0.02, -0.48, 0.12), FLOWER_WHITE, 0.22),
        ((0.22, -0.44, 0.12), FLOWER_YELLOW, 0.26),
        ((0.40, -0.38, 0.12), FLOWER_YELLOW, 0.20),
        ((0.52, -0.26, 0.12), FLOWER_WHITE, 0.28),
    ]
    for fp, fcol, fh in flowers:
        add_wildflower(cb, fp, fcol, fh)

    cb.finalize_and_export(os.path.join(OUT_DIR, "NAT_FOLIAGE_MARSH.glb"), ground_to_zero=True)


def main() -> None:
    builders = [
        build_apple_tree,
        build_pine_tree,
        build_marsh_tree,
        build_rock_set,
        build_marsh_foliage,
    ]
    for fn in builders:
        bc.reset_scene()
        fn()


if __name__ == "__main__":
    main()
