"""
Upgraded v2 handcrafted Blender 5.3.1 builders for BLD_CHAPEL_RUINS.glb & BLD_LIGHTHOUSE.glb:
  - BLD_CHAPEL_RUINS.glb: full coursed ashlar relief masonry, stepped crumbling walls,
    double-molded Gothic portal + capitals, arched side window voussoirs, 3-tier buttresses,
    flagstone paving, broken timber truss rafters, lush cascading ivy mats, sunlit limestone!
  - BLD_LIGHTHOUSE.glb: 2-course coastal granite plinth, 24-sided smooth shaft, collared
    teal band, classical pilaster/pediment doorway + exterior glowing lantern + 3 steps,
    4-pane recessed windows, 16 two-tier corbels, post-capped double railing, crystal-clear
    lantern room with brass-ringed glowing Fresnel lens, 12-rib copper dome & lightning spire!
"""

from __future__ import annotations

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc
from build_batch3_glbs import add_arched_opening_frame

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"

STONES = [0xB3AC9B, 0xA29B8C, 0xBEB6A4, 0x918E83, 0xC6BEAA]
STONES_DARK = [0x828178, 0x73746D, 0x908F85]
TIMBER = 0x7A5334
TIMBER_DARK = 0x543822
TIMBER_LIGHT = 0xA4764B
CREAM = 0xEAE2D2
TEAL = 0x567E86
SLATE_TEAL = 0x3F5D66
COPPER = 0x945F47
COPPER_DARK = 0x674336
IRON = 0x3A3F45
GLASS = 0x455E6B
GLASS_BRIGHT = 0x9BC7D4
IVY = [0x587F3B, 0x6C9448, 0x47692F, 0x7FA657]
GLOW = 0xFFA62F


def build_chapel_ruins_v2() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_CHAPEL_RUINS", seed=312)

    w, d = 8.4, 10.6
    # Grassy mound rim + base curb + individual varied flagstone floor slabs!
    cb.box((w + 2.0, d + 2.0, 0.2), (0, 0, 0.1), 0x648045, bevel=0.09, jitter=0.06)
    cb.box((w + 0.6, d + 0.6, 0.26), (0, 0, 0.25), STONES_DARK[1], bevel=0.05)
    for ix in range(5):
        for iy in range(6):
            fx = -3.1 + ix * 1.55 + cb.rng.uniform(-0.04, 0.04)
            fy_s = -4.1 + iy * 1.62 + cb.rng.uniform(-0.04, 0.04)
            cb.box((1.42, 1.48, 0.09), (fx, fy_s, 0.4 + cb.rng.uniform(-0.012, 0.016)), cb.rng.choice(STONES), bevel=0.0, jitter=0.07)

    # Tiny grass tufts along mossy perimeter
    for gx, gy in [(-4.8, -4.6), (4.7, -4.4), (-4.9, 1.2), (4.85, 2.4), (-3.8, 5.9), (3.9, 5.7)]:
        for bi in range(4):
            a = bi * 1.55 + gx
            cb.box((0.06, 0.06, 0.36), (gx + math.cos(a) * 0.18, gy + math.sin(a) * 0.18, 0.28), cb.rng.choice(IVY), rot=(0.25 * math.sin(a), 0.25 * math.cos(a), a))

    # 2 worn stone entrance steps
    cb.box((3.4, 0.92, 0.22), (0, -d * 0.5 - 0.56, 0.2), STONES[0], bevel=0.04)
    cb.box((2.95, 0.58, 0.24), (0, -d * 0.5 - 0.34, 0.34), STONES[2], bevel=0.04)

    def build_wall(profile_xz, holes, y_pos: float, thickness: float, side_rotate: bool = False, x_pos: float = 0.0) -> None:
        curve_data = bpy.data.curves.new("WallCurve", type="CURVE")
        curve_data.dimensions = "2D"
        curve_data.resolution_u = 6
        curve_data.fill_mode = "BOTH"
        curve_data.extrude = thickness * 0.5
        for poly in [profile_xz] + holes:
            sp = curve_data.splines.new("POLY")
            sp.points.add(len(poly) - 1)
            for idx, (px, pz) in enumerate(poly):
                sp.points[idx].co = (px, pz, 0.0, 1.0)
            sp.use_cyclic_u = True
        tmp_obj = bpy.data.objects.new("TmpWall", curve_data)
        bpy.context.collection.objects.link(tmp_obj)
        bpy.ops.object.select_all(action="DESELECT")
        tmp_obj.select_set(True)
        bpy.context.view_layer.objects.active = tmp_obj
        bpy.ops.object.convert(target="MESH")
        tmp_bm = bmesh.new()
        tmp_bm.from_mesh(tmp_obj.data)
        # Blender 2D Curve->Mesh leaves caps disconnected from extruded sides, causing
        # recalc_face_normals to flip inner walls backwards (see-through back-face culling!).
        # Weld vertices + recalculate outward normals so every wall is 100% solid & manifold!
        bmesh.ops.remove_doubles(tmp_bm, verts=tmp_bm.verts, dist=0.002)
        bmesh.ops.recalc_face_normals(tmp_bm, faces=tmp_bm.faces)
        if side_rotate:
            mat = Matrix.Translation((x_pos, 0.0, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X") @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
        else:
            mat = Matrix.Translation((0.0, y_pos, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
        bmesh.ops.transform(tmp_bm, matrix=mat, verts=tmp_bm.verts)
        cb._merge_tmp(tmp_bm, STONES[1], "matte", 0.05, 0.4, 1.5, 0.14, False)
        bpy.data.objects.remove(tmp_obj, do_unlink=True)
        bpy.data.curves.remove(curve_data)

    def gothic_arch_poly(cx: float, bot_z: float, width: float, spring_z: float, apex_z: float):
        hw = width * 0.5
        pts = [(cx - hw, bot_z), (cx - hw, spring_z)]
        for i in range(1, 7):
            t = i / 7.0
            pts.append((cx - hw + hw * t, spring_z + (apex_z - spring_z) * math.sin(t * math.pi * 0.5) ** 0.85))
        pts.append((cx, apex_z))
        for i in range(1, 7):
            t = i / 7.0
            pts.append((cx + hw * t, apex_z - (apex_z - spring_z) * (1.0 - math.cos(t * math.pi * 0.5) ** 0.85)))
        pts.append((cx + hw, bot_z))
        return pts

    def circle_poly(cx: float, cz: float, r: float, segs: int = 16):
        return [(cx + math.cos(i * math.pi * 2 / segs) * r, cz + math.sin(i * math.pi * 2 / segs) * r) for i in range(segs)]

    def add_ashlar_grid(x0: float, x1: float, z0: float, z1: float, fixed_coord: float, is_x_wall: bool, skip_fn=None) -> None:
        row_h = 0.56
        z = z0 + row_h * 0.5
        row_idx = 0
        while z < z1:
            cursor = x0 + (0.36 if row_idx % 2 == 1 else 0.0)
            while cursor < x1 - 0.15:
                sw = cb.rng.uniform(0.68, 1.05)
                cx = cursor + sw * 0.5
                if cx < x1 and (skip_fn is None or not skip_fn(cx, z)):
                    if cb.rng.random() < 0.74:
                        dep = cb.rng.uniform(0.11, 0.19)
                        pos = (fixed_coord, cx, z) if is_x_wall else (cx, fixed_coord, z)
                        size = (dep, sw - 0.06, row_h - 0.06) if is_x_wall else (sw - 0.06, dep, row_h - 0.06)
                        cb.box(size, pos, cb.rng.choice(STONES), bevel=0.0, jitter=0.07)
                cursor += sw + 0.05
            z += row_h
            row_idx += 1

    # Front Gothic gable wall (-Y front) with TRUE open pointed portal & rose window!
    fy = -d * 0.5 + 0.42
    build_wall(
        [(-4.2, 0.35), (4.2, 0.35), (4.2, 4.95), (0.0, 8.75), (-4.2, 4.95)],
        [gothic_arch_poly(0.0, 0.35, 2.75, 2.65, 4.45), circle_poly(0.0, 6.08, 0.88, 16)],
        fy,
        0.92,
    )
    add_ashlar_grid(
        -3.8, 3.8, 0.48, 8.0, fy - 0.46, False,
        lambda cx, z: z > 4.95 + (1.0 - abs(cx) / 4.2) * 3.5 or (abs(cx) < 1.85 and z < 4.75) or math.hypot(cx, z - 6.08) < 1.32,
    )

    # Molded rose window rings front & back + stepped jamb columns + double-ring portal voussoirs!
    cb.torus(0.98, 0.16, 16, 6, (0, fy - 0.38, 6.08), STONES[0], rot=(math.pi * 0.5, 0, 0))
    cb.torus(0.98, 0.14, 16, 6, (0, fy + 0.38, 6.08), STONES[2], rot=(math.pi * 0.5, 0, 0))
    for sx in (-1.0, 1.0):
        cb.box((0.46, 1.08, 2.35), (sx * 1.46, fy, 1.54), STONES[2], bevel=0.04)
        cb.box((0.62, 1.18, 0.24), (sx * 1.46, fy, 2.74), STONES[0], bevel=0.04)
        cb.box((0.64, 1.22, 0.32), (sx * 1.46, fy, 0.52), STONES_DARK[0], bevel=0.04)
    add_arched_opening_frame(cb, 1.42, 2.32, (0, fy - 0.46, 0.36), 0.0, STONES, TIMBER, open_hole=True)
    add_arched_opening_frame(cb, 1.42, 2.32, (0, fy + 0.46, 0.36), 0.0, STONES, TIMBER, open_hole=True)

    # Flush sloped coping blocks + apex keystone!
    for side in (-1.0, 1.0):
        for bi in range(6):
            t = (bi + 0.5) / 6.0
            cb.box((0.94, 1.08, 0.34), (side * (4.1 - t * 3.85), fy, 5.0 + t * 3.66), cb.rng.choice(STONES), rot=(0, side * 0.74, 0), bevel=0.04)
    cb.box((0.94, 1.16, 0.46), (0.0, fy, 8.88), STONES[0], bevel=0.05)

    # Rear jagged ruined gable wall (+Y back) with coursed ashlar, stepped capstones & rose window!
    by = d * 0.5 - 0.42
    rear_profile = [
        (-4.2, 4.45), (-3.4, 5.0), (-2.3, 5.9), (-1.1, 7.1), (0.0, 8.05),
        (0.9, 7.6), (2.2, 6.2), (3.1, 5.3), (4.2, 4.9),
    ]
    def rear_roof_z(cx: float) -> float:
        for i in range(len(rear_profile) - 1):
            x0, z0 = rear_profile[i]
            x1, z1 = rear_profile[i + 1]
            if x0 <= cx <= x1:
                t = (cx - x0) / max(1e-5, x1 - x0)
                return z0 + (z1 - z0) * t
        return 4.45

    build_wall(
        [(-4.2, 0.35), (4.2, 0.35)] + list(reversed(rear_profile)),
        [circle_poly(0.0, 5.45, 0.86, 16)],
        by,
        0.92,
    )
    cb.torus(0.94, 0.16, 16, 6, (0, by + 0.38, 5.45), STONES[0], rot=(math.pi * 0.5, 0, 0))
    cb.torus(0.94, 0.14, 16, 6, (0, by - 0.38, 5.45), STONES[2], rot=(math.pi * 0.5, 0, 0))
    add_ashlar_grid(-3.8, 3.8, 0.48, 7.3, by + 0.46, False, lambda cx, z: z > rear_roof_z(cx) - 0.45 or math.hypot(cx, z - 5.45) < 1.28)
    add_ashlar_grid(-3.6, 3.6, 0.48, 6.5, by - 0.46, False, lambda cx, z: z > rear_roof_z(cx) - 0.45 or math.hypot(cx, z - 5.45) < 1.28)
    for cx, cz in [(-3.6, 4.75), (-2.6, 5.6), (-1.5, 6.65), (-0.5, 7.55), (0.35, 8.05), (1.35, 7.2), (2.35, 6.05), (3.35, 5.25)]:
        cb.box((0.92, 0.98, 0.44), (cx, by, cz), cb.rng.choice(STONES), bevel=0.05)

    # Left & Right Double-Arch Open Side Arcades with voussoirs, sills, capitals & coursed stone!
    for side in (-1.0, 1.0):
        sx = side * (w * 0.5 - 0.42)
        h_l = 4.55 if side < 0 else 4.15
        h_r = 4.35 if side < 0 else 3.9
        build_wall(
            [
                (-4.9, 0.35), (4.9, 0.35), (4.9, h_r), (2.5, h_r + 0.45),
                (0.0, 3.6 if side < 0 else 3.25), (-2.4, h_l + 0.35), (-4.9, h_l),
            ],
            [gothic_arch_poly(-2.25, 1.12, 2.28, 2.55, 3.48), gothic_arch_poly(2.25, 1.12, 2.28, 2.55, 3.48)],
            0.0,
            0.88,
            side_rotate=True,
            x_pos=sx,
        )
        for ac in (-2.25, 2.25):
            cb.box((1.05, 2.58, 0.24), (sx, ac, 1.06), STONES[0], bevel=0.04)
            add_arched_opening_frame(cb, 1.15, 1.48, (sx + side * 0.44, ac, 1.12), math.pi * 0.5 if side > 0 else -math.pi * 0.5, STONES, TIMBER, open_hole=True)
        cb.box((1.06, 0.92, 0.26), (sx, 0.0, 2.65), STONES[0], bevel=0.04)
        for cy_r, cz_r in [(-3.6, h_l + 0.15), (-1.4, h_l - 0.1), (0.0, 3.55 if side < 0 else 3.2), (1.8, h_r + 0.15), (3.4, h_r + 0.05)]:
            cb.box((0.92, 0.82, 0.38), (sx, cy_r, cz_r), cb.rng.choice(STONES), bevel=0.05)
        add_ashlar_grid(
            -4.3, 4.3, 0.48, 3.4, sx + side * 0.46, True,
            lambda cy_s, z_s: z_s > 3.6 or (abs(cy_s + 2.25) < 1.4 and 0.9 < z_s < 3.6) or (abs(cy_s - 2.25) < 1.4 and 0.9 < z_s < 3.6),
        )

    # 3-tier stepped Gothic corner buttresses with sloped weatherings & quoin blocks!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            bx = sx * (w * 0.5 + 0.06)
            by_p = sy * (d * 0.5 - 0.15)
            cb.box((1.05, 1.1, 4.5), (bx, by_p, 2.45), STONES_DARK[2], bevel=0.05)
            cb.box((1.3, 1.32, 2.8), (bx + sx * 0.14, by_p + sy * 0.08, 1.6), STONES[1], bevel=0.06)
            cb.box((1.52, 1.52, 1.15), (bx + sx * 0.24, by_p + sy * 0.14, 0.78), STONES[0], bevel=0.06)
            cb.box((1.12, 1.18, 0.28), (bx, by_p, 4.8), STONES[2], bevel=0.04)
            cb.box((1.36, 1.38, 0.22), (bx + sx * 0.14, by_p + sy * 0.08, 3.06), STONES[2], rot=(0, sx * 0.22, 0), bevel=0.03)
            for qz in (1.0, 1.85, 2.65, 3.6):
                cb.box((1.16, 1.18, 0.28), (bx + sx * 0.04, by_p, qz), cb.rng.choice(STONES), bevel=0.03)

    # Interior carved stone altar + broken weathered timber roof truss rafters!
    cb.box((2.4, 1.18, 0.96), (0, 3.65, 0.88), STONES_DARK[0], bevel=0.05)
    cb.box((2.68, 1.4, 0.2), (0, 3.65, 1.42), STONES[2], bevel=0.04)
    for ry in (1.1, 3.05):
        cb.box((7.5, 0.24, 0.24), (0, ry, 4.25), TIMBER_DARK, bevel=0.02)
        cb.box((3.4, 0.2, 0.2), (-1.75, ry, 5.25), TIMBER, rot=(0, -0.58, 0), bevel=0.02)
        cb.box((3.4, 0.2, 0.2), (1.75, ry, 5.25), TIMBER, rot=(0, 0.58, 0), bevel=0.02)
        cb.box((0.2, 0.2, 1.8), (0.0, ry, 5.15), TIMBER_DARK, bevel=0.02)

    # Fallen carved rubble stones scattered around threshold & nave corners
    for rx, ry, rs in [
        (-2.6, -5.8, 0.44), (2.2, -5.5, 0.38), (-1.9, -2.5, 0.34),
        (2.4, 1.8, 0.46), (1.8, -3.2, 0.3), (-2.9, 2.2, 0.36), (0.9, -4.6, 0.28),
    ]:
        cb.box((rs * 1.4, rs, rs * 0.72), (rx, ry, 0.32 + rs * 0.26), cb.rng.choice(STONES), rot=(0.12, -0.1, rx), bevel=0.05)

    # Lush layered cascading ivy mats clinging tightly around stonework!
    def add_ivy_mat(pts, spread: float = 0.3) -> None:
        cb.tube(pts, 0.05, 5, IVY[2], jitter=0.04)
        for px, py, pz in pts:
            for _ in range(4):
                ox = cb.rng.uniform(-spread, spread)
                oz = cb.rng.uniform(-spread * 0.9, spread * 0.9)
                cb.sphere(cb.rng.uniform(0.18, 0.34), (px + ox, py, pz + oz), cb.rng.choice(IVY), scale=(1.2, 0.52, 0.92), subdiv=0, jitter=0.08)

    add_ivy_mat([(0.95, fy - 0.5, 6.7), (1.85, fy - 0.5, 5.95), (2.45, fy - 0.5, 5.05), (2.9, fy - 0.5, 4.1), (3.15, fy - 0.5, 3.15), (2.6, fy - 0.5, 2.6)], 0.34)
    add_ivy_mat([(-2.85, fy - 0.5, 3.6), (-3.15, fy - 0.5, 2.75), (-2.75, fy - 0.5, 1.85), (-3.05, fy - 0.5, 1.05)], 0.3)
    add_ivy_mat([(-w * 0.5 - 0.08, -2.1, 4.4), (-w * 0.5 - 0.08, -1.5, 3.6), (-w * 0.5 - 0.08, -0.9, 2.8), (-w * 0.5 - 0.08, -0.4, 2.1)], 0.28)
    add_ivy_mat([(w * 0.5 + 0.08, 1.2, 3.9), (w * 0.5 + 0.08, 1.9, 3.1), (w * 0.5 + 0.08, 2.2, 2.2)], 0.28)
    add_ivy_mat([(2.25, by + 0.5, 5.35), (1.65, by + 0.5, 4.55), (1.35, by + 0.5, 3.65), (2.05, by + 0.5, 3.0)], 0.32)
    add_ivy_mat([(-2.4, by + 0.5, 4.9), (-2.85, by + 0.5, 3.85), (-2.55, by + 0.5, 2.75)], 0.3)

    cb.finalize_and_export(os.path.join(OUT_DIR, "BLD_CHAPEL_RUINS.glb"))


def build_lighthouse_v2() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_LIGHTHOUSE", seed=313)

    # 2-course rough coastal granite plinth skirt + molded cap ring!
    cb.cyl(2.88, 3.12, 1.4, 20, (0, 0, 0.7), STONES_DARK[1], jitter=0.05, ao_base_z=0, ao_height=0.75, ao_strength=0.22)
    for row, (rz, r_ring, h_b, cnt) in enumerate([(0.44, 3.0, 0.86, 14), (1.12, 2.84, 0.62, 12)]):
        for i in range(cnt):
            a = ((i + (0.5 if row else 0.0)) / cnt) * math.pi * 2.0
            if abs(math.sin(a + math.pi * 0.5)) < 0.38 and math.sin(a) < 0:
                continue
            cb.box((1.28, 0.48, h_b), (math.cos(a) * r_ring, math.sin(a) * r_ring, rz), cb.rng.choice(STONES_DARK), rot=(0, 0, a + math.pi * 0.5), bevel=0.08, jitter=0.07)
    cb.cyl(2.74, 2.94, 0.2, 20, (0, 0, 1.48), STONES[0])

    # Smoother 24-sided tapered cream shaft + teal mid band with crisp slate-teal trim collars!
    cb.cyl(2.26, 2.74, 5.75, 24, (0, 0, 4.44), CREAM, jitter=0.018, smooth=True)
    cb.cyl(2.28, 2.31, 0.16, 24, (0, 0, 7.26), SLATE_TEAL, slot="painted")
    cb.cyl(2.02, 2.26, 2.8, 24, (0, 0, 8.7), TEAL, slot="painted", jitter=0.025, smooth=True)
    cb.cyl(2.06, 2.08, 0.16, 24, (0, 0, 10.12), SLATE_TEAL, slot="painted")
    cb.cyl(1.82, 2.02, 2.85, 24, (0, 0, 11.58), CREAM, jitter=0.018, smooth=True)

    # Elaborate classical pedimented doorway (-Y front) pushed cleanly past plinth cylinder!
    cb.box((1.95, 0.72, 2.55), (0, -2.62, 1.65), STONES[0], bevel=0.04)
    for sx in (-0.82, 0.82):
        cb.box((0.28, 0.36, 2.28), (sx, -2.92, 1.52), STONES[2], bevel=0.03)
        cb.box((0.36, 0.42, 0.2), (sx, -2.93, 2.66), STONES[0], bevel=0.03)
    cb.box((2.24, 0.84, 0.22), (0, -2.66, 2.84), STONES[2], bevel=0.03)
    cb.prism_xz([(-1.18, 2.94), (1.18, 2.94), (0.0, 3.62)], 0.86, -2.66, STONES[0])
    # Dark interior doorway backing set cleanly behind hinged door (zero Z-fighting!)
    cb.box((1.16, 0.06, 2.08), (0, -2.78, 1.38), 0x1D2226)
    # Small warm exterior wall lantern beside front door
    cb.box((0.32, 0.06, 0.06), (1.15, -2.92, 2.22), IRON, slot="metal")
    cb.cyl(0.095, 0.07, 0.22, 6, (1.26, -2.94, 2.0), GLOW, slot="emissive")
    cb.cyl(0.02, 0.14, 0.1, 6, (1.26, -2.94, 2.14), IRON, slot="metal")
    # 3 graduated stone entry steps
    cb.box((2.15, 0.98, 0.2), (0, -3.14, 0.1), STONES[0], bevel=0.03)
    cb.box((1.92, 0.72, 0.22), (0, -3.02, 0.29), STONES[2], bevel=0.03)
    cb.box((1.7, 0.48, 0.2), (0, -2.92, 0.46), STONES[0], bevel=0.03)

    # Detailed 4-pane recessed windows with corbeled sills & projecting lintels!
    for wx, wy, wz, rz in [
        (0, -1.94, 11.45, 0.0),
        (2.44, 0, 5.25, math.pi * 0.5),
        (-2.44, 0, 5.25, -math.pi * 0.5),
        (0, 1.94, 11.45, math.pi),
    ]:
        cos_r, sin_r = math.cos(rz), math.sin(rz)
        cb.box((0.84, 0.28, 1.18), (wx, wy, wz), STONES[0], rot=(0, 0, rz), bevel=0.03)
        cb.box((0.58, 0.14, 0.88), (wx + sin_r * 0.1, wy - cos_r * 0.1, wz), GLASS, rot=(0, 0, rz), slot="painted")
        cb.box((0.06, 0.18, 0.88), (wx + sin_r * 0.11, wy - cos_r * 0.11, wz), TIMBER_DARK, rot=(0, 0, rz))
        cb.box((0.58, 0.18, 0.06), (wx + sin_r * 0.11, wy - cos_r * 0.11, wz), TIMBER_DARK, rot=(0, 0, rz))
        cb.box((1.02, 0.36, 0.16), (wx + sin_r * 0.06, wy - cos_r * 0.06, wz - 0.62), STONES[2], rot=(0, 0, rz), bevel=0.025)
        cb.box((1.0, 0.34, 0.16), (wx + sin_r * 0.06, wy - cos_r * 0.06, wz + 0.62), STONES[2], rot=(0, 0, rz), bevel=0.025)

    # Rich corbeled gallery deck: stepped frieze collar + 16 two-tier bracket corbels!
    cb.cyl(1.94, 1.82, 0.32, 24, (0, 0, 12.92), SLATE_TEAL, slot="painted")
    cb.cyl(2.15, 1.94, 0.24, 24, (0, 0, 13.16), TEAL, slot="painted")
    cb.cyl(2.68, 2.58, 0.26, 24, (0, 0, 13.48), SLATE_TEAL, slot="painted")
    for i in range(16):
        a = (i / 16.0) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        cb.box((0.68, 0.14, 0.3), (ca * 2.22, sa * 2.22, 13.2), SLATE_TEAL, rot=(0, 0.42, a + math.pi), slot="painted", bevel=0.02)
        cb.box((0.42, 0.14, 0.26), (ca * 2.0, sa * 2.0, 12.96), TEAL, rot=(0, 0.65, a + math.pi), slot="painted", bevel=0.015)

    # Double-ring wrought-iron/slate gallery railing + 16 square balusters & post caps!
    cb.torus(2.54, 0.065, 20, 6, (0, 0, 14.38), SLATE_TEAL, slot="metal")
    cb.torus(2.54, 0.045, 20, 6, (0, 0, 13.98), SLATE_TEAL, slot="metal")
    for i in range(16):
        a = (i / 16.0) * math.pi * 2.0
        cb.box((0.085, 0.085, 0.84), (math.cos(a) * 2.54, math.sin(a) * 2.54, 13.98), SLATE_TEAL, slot="metal")
        if i % 2 == 0:
            cb.sphere(0.068, (math.cos(a) * 2.54, math.sin(a) * 2.54, 14.44), SLATE_TEAL, slot="metal")

    # Crystal-clear glazed lantern room revealing rotating Fresnel lens assembly inside!
    cb.add_mat(
        "glass",
        bc.create_vertex_color_material("BLD_LIGHTHOUSE_Glass", 0.1, 0.18, alpha=0.28),
    )
    cb.cyl(1.46, 1.54, 0.46, 16, (0, 0, 13.82), SLATE_TEAL, slot="painted")
    cb.cyl(1.32, 1.32, 1.76, 16, (0, 0, 14.9), GLASS_BRIGHT, slot="glass", jitter=0.015)
    cb.cyl(0.54, 0.6, 0.62, 10, (0, 0, 14.5), STONES[0])
    for i in range(8):
        a = (i / 8.0) * math.pi * 2.0
        cb.box((0.095, 0.095, 1.84), (math.cos(a) * 1.34, math.sin(a) * 1.34, 14.9), SLATE_TEAL, rot=(0, 0, a), slot="metal")
    cb.torus(1.34, 0.042, 16, 5, (0, 0, 14.9), SLATE_TEAL, slot="metal")

    # Eaves cornice ring + 12-panel ribbed copper dome + turned finial orb & spire!
    cb.cyl(1.68, 1.5, 0.24, 16, (0, 0, 15.86), SLATE_TEAL, slot="metal")
    cb.cyl(0.12, 1.62, 1.24, 12, (0, 0, 16.56), COPPER, slot="metal", jitter=0.04)
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        cb.box((1.62, 0.055, 0.075), (math.cos(a) * 0.82, math.sin(a) * 0.82, 16.52), COPPER_DARK, rot=(0, 0.65, a), slot="metal")
    cb.cyl(0.28, 0.34, 0.16, 10, (0, 0, 17.16), COPPER_DARK, slot="metal")
    cb.sphere(0.24, (0, 0, 17.4), COPPER, subdiv=1, slot="metal")
    cb.cyl(0.026, 0.075, 1.1, 6, (0, 0, 18.02), COPPER_DARK, slot="metal")

    min_z = min(v.co.z for v in cb.bm.verts)
    lh_obj = cb.to_object("BLD_LIGHTHOUSE", ground_to_zero=True)

    # Articulated spinning Fresnel lens assembly inside the lantern room!
    fb = bc.CraftBuilder("Spin_FresnelLens", seed=318)
    fb.sphere(0.46, (0, 0, 0), GLOW, subdiv=1, slot="emissive")
    fb.torus(0.54, 0.045, 12, 5, (0, 0, 0), COPPER, slot="metal")
    fb.torus(0.54, 0.045, 12, 5, (0, 0, 0), COPPER, rot=(math.pi * 0.5, 0, 0), slot="metal")
    # Directional brass bull's-eye ring hoods on -Y/+Y so rotation reads clearly from outside!
    for sy in (-1.0, 1.0):
        fb.torus(0.32, 0.036, 12, 4, (0, sy * 0.44, 0), COPPER, rot=(math.pi * 0.5, 0, 0), slot="metal")
        fb.cyl(0.26, 0.32, 0.10, 10, (0, sy * 0.46, 0), GLOW, rot=(math.pi * 0.5, 0, 0), slot="emissive")
    fresnel_obj = fb.to_object("Spin_FresnelLens", location=(0.0, 0.0, 15.05 - min_z), parent=lh_obj)

    # Articulated wooden plank front door hinged at left jamb (-0.56, -2.98, 1.38) — completely clear of granite plinth!
    db = bc.CraftBuilder("Door_Front", seed=319)
    for pi in range(4):
        db.box((0.27, 0.16, 2.06), (-0.42 + pi * 0.28, -2.98, 1.38), TIMBER if pi % 2 == 0 else TIMBER_LIGHT, bevel=0.01)
    for hz in (1.92, 0.92):
        db.box((0.68, 0.05, 0.08), (-0.18, -3.08, hz), IRON, slot="metal")
    db.sphere(0.055, (0.36, -3.10, 1.36), COPPER, slot="metal")
    db.shift_all(0.56, 2.98, -1.38)
    door_obj = db.to_object("Door_Front", location=(-0.56, -2.98, 1.38 - min_z), parent=lh_obj)

    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        fresnel_obj,
        "BeaconSpin",
        {"rotation_euler": [(1, (0.0, 0.0, 0.0)), (181, (0.0, 0.0, math.pi * 2.0))]},
        interpolation="LINEAR",
    )
    bc.add_nla_keyframes(
        door_obj,
        "DoorOpen",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.0)),
                (35, (0.0, 0.0, -1.45)),
                (85, (0.0, 0.0, -1.45)),
                (120, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    bc.export_assembly(
        lh_obj,
        [lh_obj, fresnel_obj, door_obj],
        os.path.join(OUT_DIR, "BLD_LIGHTHOUSE.glb"),
        export_animations=True,
    )


if __name__ == "__main__":
    build_chapel_ruins_v2()
    build_lighthouse_v2()
