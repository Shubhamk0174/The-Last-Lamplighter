"""
Builds ALL 3 Batch 3 major landmarks as clean, manifold, 360°-ready Blender 5.3.1 GLBs:
  - public/assets/models/BLD_WINDMILL.glb     (Windmill_3D_game_asset_be8e7f08.png)
  - public/assets/models/BLD_CHAPEL_RUINS.glb (Chapel_ruins_3D_model_0ebd6b22.png + 4589b393 cues)
  - public/assets/models/BLD_LIGHTHOUSE.glb   (Lighthouse_game_asset_views_77c669db.png)
"""

from __future__ import annotations

import math
import os
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"

STONES = [0x9A968A, 0x88857A, 0xA8A192, 0x76756D, 0xB0A896]
STONES_DARK = [0x6D6E68, 0x5E605B, 0x7A7B73]
CLAYS = [0xBA6542, 0xC8734A, 0xA45334, 0xD28258]
TIMBER = 0x7A5334
TIMBER_DARK = 0x543822
TIMBER_LIGHT = 0xA4764B
CREAM = 0xE7DFCE
TEAL = 0x567E86
SLATE_TEAL = 0x3F5D66
COPPER = 0x8D5A44
COPPER_DARK = 0x674336
IRON = 0x3A3F45
GLASS = 0x455E6B
GLASS_BRIGHT = 0x93BCC8
IVY = [0x597D3E, 0x6A8F4A, 0x4B6B33, 0x7B9E55]
SAIL_CREAM = 0xF0E6CE
GLOW = 0xFFB040


def add_arched_opening_frame(
    cb: bc.CraftBuilder,
    radius: float,
    straight_h: float,
    pos: tuple[float, float, float],
    rot_z: float,
    stone_palette: list[int],
    wood_color: int,
    with_door: bool = False,
    open_hole: bool = False,
) -> None:
    cx, cy, cz = pos
    cos_r, sin_r = math.cos(rot_z), math.sin(rot_z)

    def local(lx: float, ly: float, lz: float) -> tuple[float, float, float]:
        return (cx + lx * cos_r - ly * sin_r, cy + lx * sin_r + ly * cos_r, cz + lz)

    # Dark interior backing, plank door, or completely open walk-through portal.
    if with_door:
        for pi in range(5):
            lx = -radius * 0.78 + pi * (radius * 0.39)
            ph = straight_h + math.sqrt(max(0.0, radius * radius - lx * lx))
            cb.box((radius * 0.37, 0.14, ph), local(lx, 0.06, ph * 0.5), wood_color if pi % 2 == 0 else TIMBER_LIGHT, rot=(0, 0, rot_z), bevel=0.01)
        for hz in (straight_h * 0.32, straight_h * 0.85):
            cb.box((radius * 1.15, 0.05, 0.09), local(-radius * 0.25, -0.02, hz), IRON, rot=(0, 0, rot_z), slot="metal")
        cb.torus(0.09, 0.02, 8, 5, local(radius * 0.42, -0.04, straight_h * 0.58), IRON, rot=(math.pi * 0.5, 0, rot_z), slot="metal")
    elif not open_hole:
        cb.box((radius * 1.75, 0.12, straight_h + radius * 0.6), local(0, 0.08, (straight_h + radius * 0.5) * 0.5), GLASS, rot=(0, 0, rot_z), slot="painted")
        cb.box((radius * 2.15, 0.28, 0.16), local(0, -0.05, -0.04), stone_palette[0], rot=(0, 0, rot_z), bevel=0.025)

    # Side stone jamb piers
    for sx in (-1.0, 1.0):
        for zi in range(3):
            cb.box((0.28, 0.28, straight_h / 3.0 + 0.03), local(sx * (radius + 0.08), -0.02, (zi + 0.5) * straight_h / 3.0), cb.rng.choice(stone_palette), rot=(0, 0, rot_z), bevel=0.03)
    # Radiating arch voussoirs
    for vi in range(7):
        a = -math.pi * 0.46 + (vi / 6.0) * math.pi * 0.92
        vx = math.sin(a) * (radius + 0.08)
        vz = straight_h + math.cos(a) * (radius + 0.08)
        cb.box((0.28, 0.3, 0.24), local(vx, -0.02, vz), cb.rng.choice(stone_palette), rot=(0, a, rot_z), bevel=0.03)


def build_windmill() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_WINDMILL", seed=301)

    # Heavy ashlar stone plinth blocks around base (14 chunks)
    for i in range(14):
        a = (i / 14.0) * math.pi * 2.0
        bx, by = math.cos(a) * 2.86, math.sin(a) * 2.86
        cb.box((1.35, 0.62, 0.88), (bx, by, 0.44), cb.rng.choice(STONES_DARK), rot=(0, 0, a + math.pi * 0.5), bevel=0.06, jitter=0.06, ao_base_z=0, ao_height=0.5, ao_strength=0.25)

    # Tapered stone tower drum (lower + upper)
    cb.cyl(2.65, 2.98, 3.6, 14, (0, 0, 2.35), STONES[0], jitter=0.04, ao_base_z=0.5, ao_height=1.2, ao_strength=0.18)
    cb.cyl(2.15, 2.65, 3.45, 14, (0, 0, 5.85), STONES[2], jitter=0.04)

    # Protruding staggered limestone blocks around the tapered tower for crisp masonry craft!
    for ring_z, r_ring, cnt in [(1.4, 2.9, 10), (2.7, 2.76, 10), (5.0, 2.52, 9), (6.4, 2.32, 8)]:
        for i in range(cnt):
            a = (i / cnt) * math.pi * 2.0 + ring_z * 0.35
            # Skip front doorway arc on lower ring (-Y -> -pi/2)
            if ring_z < 3.0 and abs(math.sin(a + math.pi * 0.5)) < 0.38 and math.sin(a) < 0:
                continue
            cb.box((0.68, 0.18, 0.34), (math.cos(a) * r_ring, math.sin(a) * r_ring, ring_z), cb.rng.choice(STONES), rot=(0, 0, a + math.pi * 0.5), bevel=0.03, jitter=0.06)

    # Wrap-around wooden balcony gallery supported by 12 curved corbel brackets!
    bal_z = 3.92
    cb.cyl(3.26, 3.16, 0.24, 14, (0, 0, bal_z), TIMBER_DARK, jitter=0.04)
    cb.torus(3.16, 0.085, 14, 6, (0, 0, bal_z + 0.96), TIMBER_LIGHT)
    cb.torus(3.16, 0.055, 14, 6, (0, 0, bal_z + 0.5), TIMBER)
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        # Baluster post
        cb.box((0.12, 0.12, 0.94), (ca * 3.15, sa * 3.15, bal_z + 0.5), TIMBER, rot=(0, 0, a), bevel=0.015)
        # Diagonal supporting corbel bracket underneath gallery deck
        cb.box((0.62, 0.14, 0.16), (ca * 2.86, sa * 2.86, bal_z - 0.34), TIMBER_DARK, rot=(0, 0.72, a + math.pi), bevel=0.018)

    # Dark timber eaves collar under conical roof + 12 short rafters
    cb.cyl(2.38, 2.15, 0.34, 14, (0, 0, 7.52), TIMBER_DARK)

    # Iconic conical terracotta tile roof built from 5 staggered overlapping tile rings!
    roof_base_z = 7.42
    roof_h = 3.35
    roof_r = 2.95
    cb.cyl(0.24, roof_r - 0.15, roof_h, 14, (0, 0, roof_base_z + roof_h * 0.5), TIMBER_DARK)
    ring_count = 5
    for r in range(ring_count):
        t0 = r / ring_count
        t1 = (r + 1.12) / ring_count
        tm = (t0 + t1) * 0.5
        rad = roof_r * (1.0 - tm * 0.88)
        z = roof_base_z + tm * roof_h
        tile_count = max(6, int(round(16 - r * 2.2)))
        tile_w = (2.0 * math.pi * rad) / tile_count * 1.06
        tile_h = (roof_h / ring_count) * 1.15
        slope_ang = -math.atan2(roof_r, roof_h)
        for ti in range(tile_count):
            a = ((ti + (0.5 if r % 2 == 1 else 0.0)) / tile_count) * math.pi * 2.0
            cb.box(
                (tile_w, 0.11, tile_h),
                (math.cos(a) * rad, math.sin(a) * rad, z),
                cb.rng.choice(CLAYS),
                rot=(slope_ang, 0.0, a + math.pi * 0.5),
                slot="painted",
                jitter=0.07,
            )

    # Lead cap & N/E/S/W wrought-iron weathervane!
    cb.cyl(0.06, 0.58, 0.58, 12, (0, 0, 10.95), SLATE_TEAL, slot="metal")
    cb.cyl(0.05, 0.06, 1.55, 6, (0, 0, 11.75), IRON, slot="metal")
    cb.box((1.3, 0.06, 0.06), (0, 0, 12.15), IRON, slot="metal")
    cb.box((0.06, 1.1, 0.06), (0, 0, 12.15), IRON, slot="metal")
    # Weathervane arrow pointer & fletched tail
    cb.box((1.55, 0.07, 0.08), (0, 0, 12.52), IRON, slot="metal")
    cb.box((0.36, 0.04, 0.34), (-0.64, 0, 12.52), IRON, slot="metal")
    cb.cyl(0.01, 0.14, 0.28, 4, (0.82, 0, 12.52), IRON, rot=(0, math.pi * 0.5, 0), slot="metal")

    # Arched front plank door + side windows + upper loading window (-Y front!).
    add_arched_opening_frame(cb, 0.62, 1.28, (0, -2.92, 0.26), 0.0, STONES, TIMBER, with_door=True)
    cb.box((1.7, 0.62, 0.24), (0, -3.18, 0.12), STONES[0], bevel=0.03)
    add_arched_opening_frame(cb, 0.36, 0.62, (2.78, 0.0, 1.58), math.pi * 0.5, STONES, TIMBER)
    add_arched_opening_frame(cb, 0.36, 0.62, (-2.78, 0.0, 1.58), -math.pi * 0.5, STONES, TIMBER)
    add_arched_opening_frame(cb, 0.42, 0.68, (0, -2.35, 5.15), 0.0, STONES, TIMBER)
    add_arched_opening_frame(cb, 0.38, 0.64, (2.35, 0.0, 5.15), math.pi * 0.5, STONES, TIMBER)

    # Timber projecting axle dormer housing (-Y front at height 8.35 m)
    cb.box((1.15, 1.45, 1.12), (0, -2.15, 8.35), TIMBER_DARK, bevel=0.03)
    cb.box((1.32, 1.55, 0.18), (0, -2.15, 8.95), CLAYS[0], slot="painted", bevel=0.02)

    # Finalize static stone tower object first, then add articulated `WindmillSails` child!
    bmesh.ops.recalc_face_normals(cb.bm, faces=cb.bm.faces)
    tower_mesh = bpy.data.meshes.new("BLD_WINDMILL_TowerMesh")
    cb.bm.to_mesh(tower_mesh)
    cb.bm.free()
    for mat in cb.materials:
        tower_mesh.materials.append(mat)
    if "Col" in tower_mesh.color_attributes:
        tower_mesh.color_attributes.active_color = tower_mesh.color_attributes["Col"]
        tower_mesh.color_attributes.render_color_index = list(tower_mesh.color_attributes.keys()).index("Col")
    tower_obj = bpy.data.objects.new("BLD_WINDMILL", tower_mesh)
    bpy.context.collection.objects.link(tower_obj)

    # Separate named spinning sails assembly (`WindmillSails`) centered cleanly at axle hub!
    sb = bc.CraftBuilder("WindmillSails", seed=309)
    sb.cyl(0.42, 0.42, 0.62, 10, (0, 0, 0), TIMBER_DARK, rot=(math.pi * 0.5, 0, 0))
    sb.cyl(0.24, 0.24, 0.72, 10, (0, -0.05, 0), IRON, rot=(math.pi * 0.5, 0, 0), slot="metal")
    for i in range(4):
        ang = i * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)

        def blade_pos(r: float, off_t: float, y: float) -> tuple[float, float, float]:
            return (ca * r - sa * off_t, y, sa * r + ca * off_t)

        # Heavy main wooden spar
        sb.box((5.1, 0.2, 0.22), blade_pos(2.55, 0.0, 0.0), TIMBER, rot=(0, -ang, 0), bevel=0.02)
        # Outer lattice rails & crossbars
        sb.box((3.7, 0.08, 0.08), blade_pos(3.2, 1.05, -0.06), TIMBER_LIGHT, rot=(0, -ang, 0))
        for ri in range(5):
            rr = 1.4 + ri * 0.92
            sb.box((0.08, 0.09, 1.12), blade_pos(rr, 0.54, -0.06), TIMBER_LIGHT, rot=(0, -ang, 0))
        # Cream woven canvas cloth panel!
        sb.box((3.55, 0.04, 0.96), blade_pos(3.2, 0.55, -0.1), SAIL_CREAM, rot=(0, -ang, 0), jitter=0.04)

    bmesh.ops.recalc_face_normals(sb.bm, faces=sb.bm.faces)
    sails_mesh = bpy.data.meshes.new("WindmillSails_Mesh")
    sb.bm.to_mesh(sails_mesh)
    sb.bm.free()
    for mat in sb.materials:
        sails_mesh.materials.append(mat)
    if "Col" in sails_mesh.color_attributes:
        sails_mesh.color_attributes.active_color = sails_mesh.color_attributes["Col"]
        sails_mesh.color_attributes.render_color_index = list(sails_mesh.color_attributes.keys()).index("Col")
    sails_obj = bpy.data.objects.new("WindmillSails", sails_mesh)
    sails_obj.location = (0.0, -3.02, 8.35)
    bpy.context.collection.objects.link(sails_obj)

    bpy.ops.object.select_all(action="DESELECT")
    tower_obj.select_set(True)
    sails_obj.select_set(True)
    bpy.context.view_layer.objects.active = tower_obj
    out = os.path.join(OUT_DIR, "BLD_WINDMILL.glb")
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=True,
        export_materials="EXPORT",
        use_selection=True,
    )
    print(f"EXPORTED {out}  (tower + articulated WindmillSails)")


def build_chapel_ruins() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_CHAPEL_RUINS", seed=302)

    w, d = 8.4, 10.6
    # Grassy earthen rim base + cracked flagstone nave floor + front entrance steps.
    cb.box((w + 1.8, d + 1.8, 0.22), (0, 0, 0.11), 0x627D44, bevel=0.08, jitter=0.06)
    cb.box((w + 0.5, d + 0.5, 0.28), (0, 0, 0.26), STONES_DARK[0], bevel=0.05)
    cb.box((3.2, 0.85, 0.22), (0, -d * 0.5 - 0.55, 0.2), STONES[0], bevel=0.04)
    cb.box((2.8, 0.55, 0.24), (0, -d * 0.5 - 0.35, 0.34), STONES[2], bevel=0.04)

    def build_stone_wall_extrude(profile_xz: list[tuple[float, float]], holes: list[list[tuple[float, float]]], y_pos: float, thickness: float) -> None:
        """Uses Blender Curve 2D fill -> extruded solid stone wall with TRUE sharp arch/rose holes!"""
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

        mesh = tmp_obj.data
        tmp_bm = bmesh.new()
        tmp_bm.from_mesh(mesh)
        mat = Matrix.Translation((0.0, y_pos, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
        bmesh.ops.transform(tmp_bm, matrix=mat, verts=tmp_bm.verts)
        cb._merge_tmp(tmp_bm, STONES[1], "matte", 0.05, 0.4, 1.6, 0.22, False)
        bpy.data.objects.remove(tmp_obj, do_unlink=True)
        bpy.data.curves.remove(curve_data)

    def gothic_arch_poly(cx: float, bot_z: float, width: float, spring_z: float, apex_z: float) -> list[tuple[float, float]]:
        hw = width * 0.5
        pts = [(cx - hw, bot_z), (cx - hw, spring_z)]
        for i in range(1, 6):
            t = i / 6.0
            x = cx - hw + hw * t
            z = spring_z + (apex_z - spring_z) * math.sin(t * math.pi * 0.5) ** 0.85
            pts.append((x, z))
        pts.append((cx, apex_z))
        for i in range(1, 6):
            t = i / 6.0
            x = cx + hw * t
            z = apex_z - (apex_z - spring_z) * (1.0 - math.cos(t * math.pi * 0.5) ** 0.85)
            pts.append((x, z))
        pts.append((cx + hw, bot_z))
        return pts

    def circle_poly(cx: float, cz: float, r: float, segs: int = 14) -> list[tuple[float, float]]:
        return [(cx + math.cos(i * math.pi * 2 / segs) * r, cz + math.sin(i * math.pi * 2 / segs) * r) for i in range(segs)]

    # Front Gothic gable wall (-Y front) with TRUE pointed portal & circular rose window!
    fy = -d * 0.5 + 0.42
    front_poly = [(-4.2, 0.35), (4.2, 0.35), (4.2, 4.9), (0.0, 8.75), (-4.2, 4.9)]
    door_hole = gothic_arch_poly(0.0, 0.35, 2.75, 2.65, 4.35)
    rose_hole = circle_poly(0.0, 6.05, 0.86, 14)
    build_stone_wall_extrude(front_poly, [door_hole, rose_hole], fy, 0.88)

    # Trim stone ring around front rose window + OPEN walk-through Gothic portal!
    cb.torus(0.95, 0.16, 16, 6, (0, fy - 0.36, 6.05), STONES[0], rot=(math.pi * 0.5, 0, 0))
    add_arched_opening_frame(cb, 1.38, 2.32, (0, fy - 0.42, 0.36), 0.0, STONES, TIMBER, open_hole=True)

    # Rear jagged ruined gable wall (+Y back) with matching rose window!
    by = d * 0.5 - 0.42
    back_poly = [
        (-4.2, 0.35), (4.2, 0.35), (4.2, 5.1), (2.7, 5.8), (1.9, 6.6),
        (0.6, 8.05), (-0.7, 7.6), (-1.9, 6.3), (-3.1, 5.4), (-4.2, 4.6),
    ]
    build_stone_wall_extrude(back_poly, [circle_poly(0.0, 5.45, 0.82, 14)], by, 0.88)
    cb.torus(0.9, 0.15, 16, 6, (0, by + 0.36, 5.45), STONES[2], rot=(math.pi * 0.5, 0, 0))

    # Staggered protruding ashlar masonry blocks across front, rear & side walls!
    wall_stones: list[tuple[float, float, float, float, float]] = [
        (-2.6, fy - 0.44, 1.4, 0.82, 0.4), (2.5, fy - 0.44, 2.1, 0.78, 0.38),
        (-2.1, fy - 0.44, 3.8, 0.75, 0.38), (2.2, fy - 0.44, 4.3, 0.72, 0.36),
        (-1.4, fy - 0.44, 5.2, 0.68, 0.36), (1.7, fy - 0.44, 1.2, 0.76, 0.38),
        (-2.2, by + 0.44, 1.8, 0.9, 0.42), (2.0, by + 0.44, 2.6, 0.88, 0.4),
        (-1.6, by + 0.44, 3.9, 0.82, 0.38), (1.4, by + 0.44, 4.1, 0.8, 0.38),
        (0.0, by + 0.44, 2.1, 0.95, 0.42), (-2.9, by + 0.44, 3.2, 0.78, 0.36),
    ]
    for sx, sy, sz, bw, bh in wall_stones:
        cb.box((bw, 0.14, bh), (sx, sy, sz), cb.rng.choice(STONES), bevel=0.03, jitter=0.06)

    # Left & Right Double-Arch Open Side Arcades (built along X then rotated 90°!)
    for side in (-1.0, 1.0):
        sx = side * (w * 0.5 - 0.42)
        h_l = 4.55 if side < 0 else 4.1
        h_r = 4.3 if side < 0 else 3.8
        side_poly = [
            (-4.9, 0.35), (4.9, 0.35), (4.9, h_r), (2.4, h_r + 0.5),
            (0.0, 3.65 if side < 0 else 3.25), (-2.3, h_l + 0.35), (-4.9, h_l),
        ]
        a1 = gothic_arch_poly(-2.25, 1.1, 2.3, 2.55, 3.45)
        a2 = gothic_arch_poly(2.25, 1.1, 2.3, 2.55, 3.45)

        curve_data = bpy.data.curves.new("SideCurve", type="CURVE")
        curve_data.dimensions = "2D"
        curve_data.fill_mode = "BOTH"
        curve_data.extrude = 0.42
        for poly in [side_poly, a1, a2]:
            sp = curve_data.splines.new("POLY")
            sp.points.add(len(poly) - 1)
            for idx, (px, pz) in enumerate(poly):
                sp.points[idx].co = (px, pz, 0.0, 1.0)
            sp.use_cyclic_u = True
        tmp_obj = bpy.data.objects.new("TmpSide", curve_data)
        bpy.context.collection.objects.link(tmp_obj)
        bpy.ops.object.select_all(action="DESELECT")
        tmp_obj.select_set(True)
        bpy.context.view_layer.objects.active = tmp_obj
        bpy.ops.object.convert(target="MESH")
        tmp_bm = bmesh.new()
        tmp_bm.from_mesh(tmp_obj.data)
        mat = Matrix.Translation((sx, 0.0, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X") @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
        bmesh.ops.transform(tmp_bm, matrix=mat, verts=tmp_bm.verts)
        cb._merge_tmp(tmp_bm, STONES[0], "matte", 0.05, 0.4, 1.6, 0.22, False)
        bpy.data.objects.remove(tmp_obj, do_unlink=True)
        bpy.data.curves.remove(curve_data)

    # Stepped Gothic corner buttresses + protruding coping quoins!
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            bx = sx * (w * 0.5 + 0.05)
            by_p = sy * (d * 0.5 - 0.15)
            cb.box((1.08, 1.12, 4.35), (bx, by_p, 2.35), STONES_DARK[0], bevel=0.05)
            cb.box((1.35, 1.4, 2.15), (bx + sx * 0.14, by_p + sy * 0.1, 1.25), STONES[3], bevel=0.06)
            cb.box((1.02, 1.08, 0.26), (bx, by_p, 4.62), STONES[2], bevel=0.04)

    # Sloped stone coping blocks flush along the front gable roof edges!
    for side in (-1.0, 1.0):
        for bi in range(6):
            t = (bi + 0.5) / 6.0
            cb.box((0.92, 1.02, 0.32), (side * (4.1 - t * 3.85), fy, 4.98 + t * 3.68), cb.rng.choice(STONES), rot=(0, side * 0.74, 0), bevel=0.04)
        # Keystone cap at peak
    cb.box((0.88, 1.08, 0.44), (0.0, fy, 8.85), STONES[0], bevel=0.05)

    # Interior carved stone altar + broken timber roof truss rafters (cue from 4589b393!)
    cb.box((2.3, 1.1, 0.92), (0, 3.65, 0.86), STONES_DARK[0], bevel=0.05)
    cb.box((2.58, 1.32, 0.18), (0, 3.65, 1.38), STONES[2], bevel=0.04)
    # 2 weathered broken roof beams spanning across rear bay
    for ry in (1.2, 3.1):
        cb.box((7.5, 0.24, 0.24), (0, ry, 4.25), TIMBER_DARK, bevel=0.02)
        cb.box((3.4, 0.2, 0.2), (-1.75, ry, 5.25), TIMBER, rot=(0, -0.58, 0), bevel=0.02)
        cb.box((3.4, 0.2, 0.2), (1.75, ry, 5.25), TIMBER, rot=(0, 0.58, 0), bevel=0.02)

    # Fallen carved rubble stones around threshold & nave corners
    for rx, ry, rs in [(-2.6, -5.8, 0.42), (2.2, -5.5, 0.36), (-1.9, -2.5, 0.32), (2.4, 1.8, 0.45), (1.8, -3.2, 0.28)]:
        cb.box((rs * 1.4, rs, rs * 0.72), (rx, ry, 0.28 + rs * 0.28), cb.rng.choice(STONES), rot=(0.12, -0.1, rx), bevel=0.05)

    # Connected cascading ivy vines (curved tendrils + varied leaf clusters).
    def add_ivy_vine(pts: list[tuple[float, float, float]]) -> None:
        cb.tube(pts, 0.045, 5, IVY[2], jitter=0.04)
        for px, py, pz in pts:
            for li in range(2):
                ox = cb.rng.uniform(-0.18, 0.18)
                oz = cb.rng.uniform(-0.16, 0.16)
                cb.sphere(cb.rng.uniform(0.18, 0.3), (px + ox, py, pz + oz), cb.rng.choice(IVY), scale=(1.15, 0.55, 0.88), subdiv=1, jitter=0.08)

    add_ivy_vine([(1.45, fy - 0.48, 6.25), (2.15, fy - 0.48, 5.45), (2.65, fy - 0.48, 4.55), (2.95, fy - 0.48, 3.6), (3.15, fy - 0.48, 2.7)])
    add_ivy_vine([(-2.85, fy - 0.48, 3.35), (-3.15, fy - 0.48, 2.55), (-2.75, fy - 0.48, 1.7), (-3.05, fy - 0.48, 0.95)])
    add_ivy_vine([(-w * 0.5 - 0.06, -1.9, 4.2), (-w * 0.5 - 0.06, -1.3, 3.35), (-w * 0.5 - 0.06, -0.8, 2.55)])
    add_ivy_vine([(w * 0.5 + 0.06, 1.2, 3.85), (w * 0.5 + 0.06, 1.85, 3.0), (w * 0.5 + 0.06, 2.15, 2.15)])
    add_ivy_vine([(2.25, by + 0.48, 5.15), (1.7, by + 0.48, 4.35), (1.4, by + 0.48, 3.45)])

    cb.finalize_and_export(os.path.join(OUT_DIR, "BLD_CHAPEL_RUINS.glb"))


def build_lighthouse() -> None:
    bc.reset_scene()
    cb = bc.CraftBuilder("BLD_LIGHTHOUSE", seed=303)

    # Heavy chamfered rough ashlar stone plinth base (12 chunks wrapping circular skirt)
    cb.cyl(2.85, 3.05, 1.25, 16, (0, 0, 0.625), STONES_DARK[0], jitter=0.05, ao_base_z=0, ao_height=0.65, ao_strength=0.25)
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        if abs(math.sin(a + math.pi * 0.5)) < 0.35 and math.sin(a) < 0:
            continue
        cb.box((1.28, 0.45, 0.95), (math.cos(a) * 2.86, math.sin(a) * 2.86, 0.52), cb.rng.choice(STONES_DARK), rot=(0, 0, a + math.pi * 0.5), bevel=0.08, jitter=0.06)

    # Tapered 16-sided cream lighthouse shaft + iconic teal mid band!
    cb.cyl(2.26, 2.75, 5.9, 16, (0, 0, 4.18), CREAM, jitter=0.025)
    cb.cyl(2.04, 2.26, 2.75, 16, (0, 0, 8.5), TEAL, slot="painted", jitter=0.03)
    cb.cyl(1.82, 2.04, 3.15, 16, (0, 0, 11.45), CREAM, jitter=0.025)

    # Pedimented classical stone doorway surround (-Y front!) + recessed plank door + steps
    cb.box((1.68, 0.55, 2.38), (0, -2.56, 1.48), STONES[0], bevel=0.04)
    cb.prism_xz([(-1.05, 2.66), (1.05, 2.66), (0.0, 3.25)], 0.72, -2.58, STONES[2])
    cb.box((1.05, 0.22, 1.98), (0, -2.78, 1.28), TIMBER, bevel=0.02)
    for hz in (1.78, 0.88):
        cb.box((0.68, 0.05, 0.08), (-0.18, -2.9, hz), IRON, slot="metal")
    cb.box((1.88, 0.78, 0.24), (0, -2.92, 0.12), STONES[0], bevel=0.03)
    cb.box((1.6, 0.52, 0.26), (0, -2.78, 0.34), STONES[2], bevel=0.03)

    # Recessed stone-silled windows (upper front + mid sides)
    for wx, wy, wz, rz in [
        (0, -1.94, 11.2, 0.0),
        (2.42, 0, 5.2, math.pi * 0.5),
        (-2.42, 0, 5.2, -math.pi * 0.5),
    ]:
        cos_r, sin_r = math.cos(rz), math.sin(rz)
        cb.box((0.76, 0.26, 1.05), (wx, wy, wz), STONES[0], rot=(0, 0, rz), bevel=0.03)
        cb.box((0.54, 0.16, 0.8), (wx + sin_r * 0.09, wy - cos_r * 0.09, wz), GLASS, rot=(0, 0, rz), slot="painted")
        cb.box((0.92, 0.32, 0.14), (wx + sin_r * 0.05, wy - cos_r * 0.05, wz - 0.56), STONES[2], rot=(0, 0, rz), bevel=0.02)
        cb.box((0.92, 0.3, 0.14), (wx + sin_r * 0.05, wy - cos_r * 0.05, wz + 0.56), STONES[2], rot=(0, 0, rz), bevel=0.02)

    # Corbeled teal gallery deck + 12 sculpted bracket corbels + double railing + 16 balusters!
    cb.cyl(2.0, 1.84, 0.5, 16, (0, 0, 12.92), SLATE_TEAL, slot="painted")
    cb.cyl(2.58, 2.48, 0.28, 16, (0, 0, 13.42), SLATE_TEAL, slot="painted")
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        cb.box((0.55, 0.16, 0.34), (math.cos(a) * 2.15, math.sin(a) * 2.15, 13.15), TEAL, rot=(0, 0.55, a + math.pi), slot="painted", bevel=0.02)

    cb.torus(2.44, 0.065, 16, 6, (0, 0, 14.32), SLATE_TEAL, slot="painted")
    cb.torus(2.44, 0.045, 16, 6, (0, 0, 13.94), SLATE_TEAL, slot="painted")
    for i in range(16):
        a = (i / 16.0) * math.pi * 2.0
        cb.box((0.08, 0.08, 0.8), (math.cos(a) * 2.44, math.sin(a) * 2.44, 13.94), SLATE_TEAL, slot="painted")

    # Glazed multi-mullion lantern room with semi-translucent cyan glass so warm amber core shines through!
    cb.add_mat(
        "glass",
        bc.create_vertex_color_material("BLD_LIGHTHOUSE_Glass", 0.14, 0.25, alpha=0.38),
    )
    cb.cyl(1.42, 1.48, 0.42, 12, (0, 0, 13.78), SLATE_TEAL, slot="painted")
    cb.cyl(1.3, 1.3, 1.72, 12, (0, 0, 14.84), GLASS_BRIGHT, slot="glass", jitter=0.02)
    cb.cyl(0.55, 0.6, 0.62, 10, (0, 0, 14.55), STONES[0])
    cb.sphere(0.46, (0, 0, 15.02), GLOW, subdiv=1, slot="emissive")
    for i in range(8):
        a = (i / 8.0) * math.pi * 2.0
        cb.box((0.1, 0.1, 1.8), (math.cos(a) * 1.32, math.sin(a) * 1.32, 14.84), SLATE_TEAL, rot=(0, 0, a), slot="metal")

    # Ribbed weathered copper dome cap + lightning finial orb & spire!
    cb.cyl(1.62, 1.48, 0.24, 12, (0, 0, 15.8), SLATE_TEAL, slot="metal")
    cb.cyl(0.08, 1.56, 1.18, 12, (0, 0, 16.48), COPPER, slot="metal", jitter=0.03)
    for i in range(8):
        a = (i / 8.0) * math.pi * 2.0
        cb.box((1.55, 0.06, 0.08), (math.cos(a) * 0.78, math.sin(a) * 0.78, 16.45), COPPER_DARK, rot=(0, 0.65, a), slot="metal")
    cb.sphere(0.24, (0, 0, 17.16), COPPER, subdiv=1, slot="metal")
    cb.cyl(0.03, 0.075, 1.05, 6, (0, 0, 17.75), COPPER_DARK, slot="metal")

    cb.finalize_and_export(os.path.join(OUT_DIR, "BLD_LIGHTHOUSE.glb"))


if __name__ == "__main__":
    build_windmill()
    build_chapel_ruins()
    build_lighthouse()
