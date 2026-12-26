"""
Builds CRIT_AMBER_MOTH.glb (Batch 7 — Amber Guide Moth) in Blender 5.3.1 matching
Moth_with_amber_glow_c41d1619.png with extraordinary 360° faceted low-poly craft!

Structure (EXACTLY 3 / 3 draw calls, <= 1500 tris, H ~0.50 m, flapping-ready pivots!):
  - MothBody  (matte vertex-colored PBR): rounded faceted head, big dark glossy eyes
              with warm specular catchlights, fluffy jagged spiky neck ruff, plump
              striped segmented abdomen, 6 jointed legs, feathery comb antennae.
  - WingLeft  (textured stained-glass amber glow + crisp dark bronze wing veins!)
  - WingRight (mirrored, shares exact same material & UV texture -> 0 extra VRAM!)

Both wings share a crisp 256x256 procedural PNG albedo+emissive map generated with
pure Python stdlib (no Pillow needed!) and packed straight into the GLB, so glTF 2.0
exports glowing honey-amber stained-glass cells framed by crisp dark bronze veins,
and Asset Studio's `Lit` toggle cleanly dims/lights the wings!
"""

from __future__ import annotations

import math
import os
import struct
import sys
import zlib

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_craft_lib as bc

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"
TEX_DIR = os.path.join(SCRIPT_DIR, "_moth_tex")

CREAM_HEAD = 0xEFE1C6
RUFF_TOP = 0xF4E7CE
RUFF_SHADE = 0xD4B891
BODY_LIGHT = 0xE6C698
BODY_STRIPE = 0xC69A64
EYE_DARK = 0x2B1E18
EYE_GLINT = 0xFFF3DE
LEG_TAN = 0xD8B484
LEG_DARK = 0x8F633E
ANTENNA_TAN = 0xBD8D5A


def _write_png_rgba(path: str, w: int, h: int, pixels: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(data)


def _dist_to_seg(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    if denom < 1e-8:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def generate_wing_textures(albedo_path: str, emissive_path: str, size: int = 256) -> None:
    """Generates matching stained-glass amber wing albedo & emissive PNGs (256x256)."""
    os.makedirs(os.path.dirname(albedo_path), exist_ok=True)
    albedo = bytearray(size * size * 4)
    emissive = bytearray(size * size * 4)

    # Vein segments in normalized wing UV space (u: 0=root -> 1=tip, v: 0=bottom -> 1=top)
    veins = [
        # Main leading edge + radial ribs
        ((0.02, 0.45), (0.50, 0.88)),
        ((0.50, 0.88), (0.95, 0.90)),
        ((0.02, 0.45), (0.48, 0.68)),
        ((0.48, 0.68), (0.94, 0.70)),
        ((0.02, 0.45), (0.50, 0.50)),
        ((0.50, 0.50), (0.92, 0.44)),
        ((0.02, 0.45), (0.46, 0.30)),
        ((0.46, 0.30), (0.86, 0.16)),
        # Cross-cell struts
        ((0.48, 0.68), (0.50, 0.88)),
        ((0.48, 0.68), (0.50, 0.50)),
        ((0.50, 0.50), (0.46, 0.30)),
        ((0.72, 0.89), (0.72, 0.69)),
        ((0.72, 0.69), (0.70, 0.47)),
        ((0.70, 0.47), (0.66, 0.23)),
        # Trailing margin border curve approximation
        ((0.95, 0.90), (0.94, 0.70)),
        ((0.94, 0.70), (0.92, 0.44)),
        ((0.92, 0.44), (0.86, 0.16)),
    ]

    # Pale luminous cream-gold cell windows near mid/outer wing
    spots = [
        (0.58, 0.77, 0.12),
        (0.80, 0.79, 0.10),
        (0.59, 0.58, 0.11),
        (0.80, 0.57, 0.09),
        (0.58, 0.38, 0.10),
        (0.75, 0.34, 0.08),
    ]

    for iy in range(size):
        v = 1.0 - (iy + 0.5) / size  # PNG top=0 -> UV v=1
        for ix in range(size):
            u = (ix + 0.5) / size

            # Base warm honey-amber wing gradient (bright golden core -> toasted amber outer border)
            edge_dist = max(u, abs(v - 0.52) * 1.45)
            t_edge = max(0.0, min(1.0, (edge_dist - 0.28) / 0.72))

            r = 250.0 * (1.0 - t_edge) + 194.0 * t_edge
            g = 210.0 * (1.0 - t_edge) + 132.0 * t_edge
            b = 128.0 * (1.0 - t_edge) + 84.0 * t_edge

            # Add soft luminous cream stained-glass panes inside outer wing cells
            glow_boost = 0.0
            for su, sv, sr in spots:
                d = math.hypot((u - su) * 1.15, v - sv)
                if d < sr:
                    k = (1.0 - d / sr) ** 1.3
                    r += k * 28.0
                    g += k * 34.0
                    b += k * 42.0
                    glow_boost = max(glow_boost, k)

            # Warm golden heart glow near wing root
            root_d = math.hypot(u - 0.18, v - 0.46)
            root_k = max(0.0, 1.0 - root_d / 0.46) ** 1.5
            r = r * (1.0 - root_k * 0.4) + 255.0 * root_k * 0.4
            g = g * (1.0 - root_k * 0.4) + 204.0 * root_k * 0.4
            b = b * (1.0 - root_k * 0.4) + 102.0 * root_k * 0.4

            # Crisp dark cinnamon-bronze raised wing veins & thin outer rim border!
            min_d = min(_dist_to_seg(u, v, a[0], a[1], b[0], b[1]) for a, b in veins)
            if u > 0.955 or v > 0.94 or v < 0.06:
                min_d = min(min_d, 0.008)

            vein_mask = 0.0
            if min_d < 0.017:
                vein_mask = 1.0
            elif min_d < 0.028:
                vein_mask = 1.0 - (min_d - 0.017) / 0.011

            # Blend dark toasted bronze veins over glowing amber cells
            vr, vg, vb = 128.0, 82.0, 52.0
            fr = r * (1.0 - vein_mask) + vr * vein_mask
            fg = g * (1.0 - vein_mask) + vg * vein_mask
            fb = b * (1.0 - vein_mask) + vb * vein_mask

            # Emissive glow comes purely from the amber cells & bright spots (veins stay unlit!)
            em_mul = (1.0 - vein_mask * 0.92) * (0.48 + 0.42 * root_k + 0.35 * glow_boost)
            er = fr * em_mul
            eg = fg * em_mul * 0.88
            eb = fb * em_mul * 0.62

            idx = (iy * size + ix) * 4
            albedo[idx] = max(0, min(255, int(fr)))
            albedo[idx + 1] = max(0, min(255, int(fg)))
            albedo[idx + 2] = max(0, min(255, int(fb)))
            albedo[idx + 3] = 255

            emissive[idx] = max(0, min(255, int(er)))
            emissive[idx + 1] = max(0, min(255, int(eg)))
            emissive[idx + 2] = max(0, min(255, int(eb)))
            emissive[idx + 3] = 255

    _write_png_rgba(albedo_path, size, size, albedo)
    _write_png_rgba(emissive_path, size, size, emissive)


def create_wing_material(albedo_path: str, emissive_path: str) -> bpy.types.Material:
    mat = bpy.data.materials.new(name="AmberMoth_Wing")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.48
    bsdf.inputs["Metallic"].default_value = 0.04
    bsdf.inputs["Emission Strength"].default_value = 1.05

    tex_a = nt.nodes.new("ShaderNodeTexImage")
    img_a = bpy.data.images.load(albedo_path, check_existing=False)
    img_a.pack()
    tex_a.image = img_a
    nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])

    tex_e = nt.nodes.new("ShaderNodeTexImage")
    img_e = bpy.data.images.load(emissive_path, check_existing=False)
    img_e.colorspace_settings.name = "sRGB"
    img_e.pack()
    tex_e.image = img_e
    nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission Color"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _build_wing_mesh(
    name: str,
    side: float,
    root_pos: tuple[float, float, float],
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Builds chunky faceted forewing + rounded hindwing pair for one side (+X or -X), pivoted at root!"""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    def add_thick_plate(poly_xz: list[tuple[float, float, float, float]], y_off: float, thick: float, pitch_y: float) -> None:
        # poly_xz: list of (local_x_abs, local_z, u, v)
        front_vs: list[bmesh.types.BMVert] = []
        back_vs: list[bmesh.types.BMVert] = []
        rot = Euler((0.18, side * pitch_y, side * 0.48), "XYZ").to_matrix()
        for lx, lz, _u, _v in poly_xz:
            p_f = rot @ Vector((side * lx, y_off - thick * 0.5, lz))
            p_b = rot @ Vector((side * lx, y_off + thick * 0.5, lz))
            front_vs.append(bm.verts.new(p_f))
            back_vs.append(bm.verts.new(p_b))

        f_front = bm.faces.new(front_vs if side > 0 else list(reversed(front_vs)))
        f_back = bm.faces.new(list(reversed(back_vs)) if side > 0 else back_vs)

        uv_list = [(u, v) for _lx, _lz, u, v in poly_xz]
        for f, rev in ((f_front, side < 0), (f_back, side > 0)):
            seq = list(reversed(uv_list)) if rev else uv_list
            for lp, uv in zip(f.loops, seq):
                lp[uv_layer].uv = uv

        n = len(poly_xz)
        for i in range(n):
            j = (i + 1) % n
            if side > 0:
                sf = bm.faces.new((front_vs[j], front_vs[i], back_vs[i], back_vs[j]))
            else:
                sf = bm.faces.new((front_vs[i], front_vs[j], back_vs[j], back_vs[i]))
            for lp in sf.loops:
                lp[uv_layer].uv = (0.94, 0.50)

    # Large angular storybook forewing (matches Moth_with_amber_glow_c41d1619.png!)
    fore = [
        (0.00, 0.00, 0.02, 0.44),
        (0.11, 0.08, 0.45, 0.86),
        (0.24, 0.14, 0.90, 0.90),
        (0.27, 0.09, 0.92, 0.72),
        (0.23, 0.00, 0.89, 0.44),
        (0.16, -0.05, 0.68, 0.22),
        (0.05, -0.04, 0.25, 0.26),
    ]
    add_thick_plate(fore, y_off=0.0, thick=0.011, pitch_y=0.06)

    # Rounded lower hindwing tucked slightly behind forewing
    hind = [
        (0.00, -0.03, 0.04, 0.45),
        (0.11, -0.03, 0.50, 0.84),
        (0.19, -0.08, 0.88, 0.74),
        (0.18, -0.15, 0.88, 0.42),
        (0.11, -0.19, 0.72, 0.18),
        (0.03, -0.14, 0.24, 0.24),
    ]
    add_thick_plate(hind, y_off=0.022, thick=0.010, pitch_y=-0.04)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(root_pos)
    bpy.context.collection.objects.link(obj)
    return obj


def add_feathery_antenna(cb: bc.CraftBuilder, side: float) -> None:
    """Sweeping feathery comb antenna curving upward & outward from forehead."""
    pts = [
        (side * 0.036, -0.032, 0.378),
        (side * 0.062, -0.042, 0.422),
        (side * 0.088, -0.038, 0.464),
        (side * 0.106, -0.028, 0.496),
    ]
    cb.tube(pts, 0.006, 4, ANTENNA_TAN)
    # 7 crisp feathery lateral plumes fanning from each side of shaft
    for i in range(1, 8):
        t = i / 8.0
        idx = min(len(pts) - 2, int(t * (len(pts) - 1)))
        lt = t * (len(pts) - 1) - idx
        p = Vector(pts[idx]).lerp(Vector(pts[idx + 1]), lt)
        plume_len = 0.024 + 0.018 * math.sin(t * math.pi)
        for pside in (-1.0, 1.0):
            tip = p + Vector((pside * plume_len, -0.006, plume_len * 0.42))
            cb.tube([(p.x, p.y, p.z), (tip.x, tip.y, tip.z)], 0.003, 3, LEG_TAN if pside == side else ANTENNA_TAN)


def build_amber_moth() -> None:
    bc.reset_scene()
    albedo_path = os.path.join(TEX_DIR, "wing_albedo.png")
    emissive_path = os.path.join(TEX_DIR, "wing_emissive.png")
    generate_wing_textures(albedo_path, emissive_path, size=256)

    # Body uses ONLY 1 draw call (matte vertex-colored PBR)
    cb = bc.CraftBuilder("MothBody", seed=701)
    cb.materials.clear()
    cb.mat_slots.clear()
    cb.add_mat("matte", bc.create_vertex_color_material("AmberMoth_Body", 0.86, 0.02))

    # Grounded cute jointed legs (feet rest cleanly at Z = 0.0!)
    # 2 sturdy hind legs standing on ground
    for sx in (-1.0, 1.0):
        cb.tube([(sx * 0.048, 0.005, 0.088), (sx * 0.056, -0.018, 0.045), (sx * 0.058, -0.008, 0.012)], 0.015, 5, LEG_TAN)
        cb.box((0.022, 0.040, 0.016), (sx * 0.058, -0.022, 0.008), LEG_DARK)
    # 2 mid grasping legs tucked front-sides
    for sx in (-1.0, 1.0):
        cb.tube([(sx * 0.068, -0.032, 0.168), (sx * 0.088, -0.056, 0.125), (sx * 0.095, -0.062, 0.082)], 0.012, 4, LEG_TAN)
        cb.cyl(0.004, 0.010, 0.020, 4, (sx * 0.096, -0.064, 0.072), LEG_DARK)
    # 2 tiny front paws curled under chin ruff
    for sx in (-1.0, 1.0):
        cb.tube([(sx * 0.044, -0.068, 0.196), (sx * 0.052, -0.095, 0.156), (sx * 0.042, -0.098, 0.126)], 0.011, 4, LEG_TAN)
        cb.cyl(0.003, 0.009, 0.018, 4, (sx * 0.040, -0.099, 0.118), LEG_DARK)

    # Plump striped segmented abdomen curving backward (+Y)
    ab_segs = [
        ((0.0, 0.078, 0.105), 0.056, BODY_STRIPE),
        ((0.0, 0.048, 0.132), 0.078, BODY_LIGHT),
        ((0.0, 0.016, 0.165), 0.088, BODY_STRIPE),
        ((0.0, -0.008, 0.198), 0.084, BODY_LIGHT),
    ]
    for pos, r, col in ab_segs:
        cb.sphere(r, pos, col, scale=(1.02, 1.12, 0.94), subdiv=2)

    # Cute fluffy jagged cream-gold chest/neck ruff collar (pointed fur cones!)
    ruff_z = 0.242
    cb.sphere(0.094, (0.0, -0.012, ruff_z), RUFF_TOP, scale=(1.10, 1.00, 0.52), subdiv=2)
    for i in range(12):
        a = (i / 12.0) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        px = ca * 0.092
        py = -0.010 + sa * 0.084
        # Pointed fluffy tuft cone flared outward & downward
        tuft_dir = Vector((ca * 0.55, sa * 0.55, -1.0)).normalized()
        q = Vector((0, 0, -1)).rotation_difference(tuft_dir).to_euler()
        cb.cyl(0.030, 0.004, 0.072, 4, (px * 1.12, py * 1.10 - 0.005, ruff_z - 0.022), RUFF_TOP if i % 2 == 0 else RUFF_SHADE, rot=(q.x, q.y, q.z))

    # Rounded faceted head (Z ≈ 0.325)
    cb.sphere(0.082, (0.0, -0.024, 0.322), CREAM_HEAD, scale=(1.06, 0.98, 0.96), subdiv=2)

    # Big adorable dark espresso-brown eyes with tiny warm specular catchlights!
    for sx in (-1.0, 1.0):
        ex, ey, ez = sx * 0.046, -0.088, 0.324
        cb.sphere(0.025, (ex, ey, ez), EYE_DARK, scale=(0.86, 0.56, 1.08), subdiv=2)
        cb.sphere(0.007, (ex - sx * 0.004, ey - 0.012, ez + 0.009), EYE_GLINT, subdiv=1)

    # Subtle cute little dark smile V-mark
    cb.tube([(-0.016, -0.102, 0.292), (0.0, -0.106, 0.285), (0.016, -0.102, 0.292)], 0.003, 3, LEG_DARK)

    # Feathery comb antennae
    add_feathery_antenna(cb, -1.0)
    add_feathery_antenna(cb, 1.0)

    # Ground MothBody mesh cleanly to Z=0 & keep exact grounding offset for wings!
    bmesh.ops.recalc_face_normals(cb.bm, faces=cb.bm.faces)
    min_z = min(v.co.z for v in cb.bm.verts)
    for v in cb.bm.verts:
        v.co.z -= min_z

    mesh = bpy.data.meshes.new("MothBody_Mesh")
    cb.bm.to_mesh(mesh)
    cb.bm.free()
    if "Col" in mesh.color_attributes:
        mesh.color_attributes.active_color = mesh.color_attributes["Col"]
        mesh.color_attributes.render_color_index = list(mesh.color_attributes.keys()).index("Col")
    for mat in cb.materials:
        mesh.materials.append(mat)
    body_obj = bpy.data.objects.new("MothBody", mesh)
    bpy.context.collection.objects.link(body_obj)

    # Left & right articulated wings sharing 1 textured emissive material (total = 3 / 3 draw calls!)
    wing_mat = create_wing_material(albedo_path, emissive_path)
    wing_l = _build_wing_mesh("WingLeft", -1.0, (-0.068, 0.024, 0.242 - min_z), wing_mat)
    wing_r = _build_wing_mesh("WingRight", 1.0, (0.068, 0.024, 0.242 - min_z), wing_mat)
    wing_l.parent = body_obj
    wing_r.parent = body_obj
    wing_l.matrix_parent_inverse = Matrix.Identity(4)
    wing_r.matrix_parent_inverse = Matrix.Identity(4)

    # Bake embedded Flutter clip (0.6 s wingbeat loop at 30 fps) for Asset Studio & viewers.
    bpy.context.scene.render.fps = 30
    bc.add_nla_keyframes(
        wing_l,
        "Flutter",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, -0.45)),
                (10, (0.0, 0.0, 0.48)),
                (19, (0.0, 0.0, -0.45)),
            ]
        },
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        wing_r,
        "Flutter",
        {
            "rotation_euler": [
                (1, (0.0, 0.0, 0.45)),
                (10, (0.0, 0.0, -0.48)),
                (19, (0.0, 0.0, 0.45)),
            ]
        },
        interpolation="BEZIER",
    )
    bc.add_nla_keyframes(
        body_obj,
        "Flutter",
        {
            "location": [
                (1, (0.0, 0.0, 0.0)),
                (10, (0.0, 0.0, 0.035)),
                (19, (0.0, 0.0, 0.0)),
            ]
        },
        interpolation="BEZIER",
    )

    out_path = os.path.join(OUT_DIR, "CRIT_AMBER_MOTH.glb")
    bc.export_assembly(
        body_obj,
        [body_obj, wing_l, wing_r],
        out_path,
        export_animations=True,
        export_texcoords=True,
    )


if __name__ == "__main__":
    build_amber_moth()
