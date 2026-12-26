"""
Upgraded Blender 5.3.1 humanoid character modeling, 1024x1024 painted face/cloth
atlas generator, sculpted 5-finger hands, seamless arms/shoulders/collars,
layered hair & beard sculpting, 22-bone semantic skinning, animation baking,
GLB auditing, and high-res multi-view verification library for Batch 7 NPCs.

Blender coordinate convention:
  +X = character's LEFT (viewer's right in front view)
  -X = character's RIGHT (viewer's left in front view)
  -Y = character's FRONT (maps to glTF +Z front!)
  +Z = UP (maps to glTF +Y up!)

Material budget (strictly <= 4 draw calls per NPC):
  1. "tex"      — 1024x1024 RGBA NumPy-painted atlas (razor-sharp faces, irises,
                  eyelids, brows, lips, nostrils, garment textures, aurora swirl)
  2. "matte"    — linear FLOAT_COLOR PBR (skin, hair, cloth, beard, boots)
  3. "metal"    — linear FLOAT_COLOR metallic PBR (buttons, buckles, glasses rims)
  4. "emissive" — optional glowing accents (CHAR_KEEPER_GHOST lenses/eyes)
"""

from __future__ import annotations

import json
import math
import os
import struct
import zlib
from dataclasses import dataclass
from typing import Callable

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector


# ─────────────────────────────────────────────────────────────────────────────
# PNG Writer & Anti-Aliased NumPy 2D Texture Canvas (zero Pillow dependency!)
# ─────────────────────────────────────────────────────────────────────────────

def write_png_rgba(path: str, img: np.ndarray) -> None:
    """Writes an (H, W, 4) uint8 RGBA numpy array (row 0 = top) to PNG."""
    h, w, c = img.shape
    assert c == 4
    arr = np.clip(img, 0, 255).astype(np.uint8)
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw.extend(arr[y].tobytes())

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    os.makedirs(os.path.dirname(path), exist_ok=True)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def hex_rgb(hex_color: int) -> tuple[float, float, float]:
    return (
        float((hex_color >> 16) & 0xFF),
        float((hex_color >> 8) & 0xFF),
        float(hex_color & 0xFF),
    )


def srgb_to_linear_rgba(hex_color: int, factor: float = 1.0, alpha: float = 1.0) -> tuple[float, float, float, float]:
    def ch(v: float) -> float:
        lin = v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
        return max(0.0, min(1.0, lin * factor))

    r = ((hex_color >> 16) & 0xFF) / 255.0
    g = ((hex_color >> 8) & 0xFF) / 255.0
    b = (hex_color & 0xFF) / 255.0
    return (ch(r), ch(g), ch(b), alpha)


def lerp_hex(c0: int, c1: int, t: float) -> int:
    t = max(0.0, min(1.0, t))
    r0, g0, b0 = hex_rgb(c0)
    r1, g1, b1 = hex_rgb(c1)
    return (int(r0 + (r1 - r0) * t) << 16) | (int(g0 + (g1 - g0) * t) << 8) | int(b0 + (b1 - b0) * t)


class AtlasCanvas:
    """Float32 (H, W, 4) RGBA drawing canvas in UV coordinates (u: 0..1 left->right, v: 0..1 bottom->top)."""

    def __init__(self, size: int = 1024, fill_hex: int = 0xE6C3A4):
        self.size = size
        r, g, b = hex_rgb(fill_hex)
        self.img = np.zeros((size, size, 4), dtype=np.float32)
        self.img[:, :, 0] = r
        self.img[:, :, 1] = g
        self.img[:, :, 2] = b
        self.img[:, :, 3] = 255.0
        yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
        self.xx = xx + 0.5
        self.yy = yy + 0.5

    def _blend_mask(self, mask: np.ndarray, hex_color: int, alpha: float = 1.0) -> None:
        m = np.clip(mask, 0.0, 1.0) * alpha
        inv = 1.0 - m
        r, g, b = hex_rgb(hex_color)
        self.img[:, :, 0] = self.img[:, :, 0] * inv + r * m
        self.img[:, :, 1] = self.img[:, :, 1] * inv + g * m
        self.img[:, :, 2] = self.img[:, :, 2] * inv + b * m

    def fill_rect_uv(self, u0: float, v0: float, u1: float, v1: float, hex_color: int, alpha: float = 1.0) -> None:
        s = self.size
        px0 = int(max(0, math.floor(u0 * s)))
        px1 = int(min(s, math.ceil(u1 * s)))
        py0 = int(max(0, math.floor((1.0 - v1) * s)))
        py1 = int(min(s, math.ceil((1.0 - v0) * s)))
        if px1 <= px0 or py1 <= py0:
            return
        r, g, b = hex_rgb(hex_color)
        a = alpha
        self.img[py0:py1, px0:px1, 0] = self.img[py0:py1, px0:px1, 0] * (1.0 - a) + r * a
        self.img[py0:py1, px0:px1, 1] = self.img[py0:py1, px0:px1, 1] * (1.0 - a) + g * a
        self.img[py0:py1, px0:px1, 2] = self.img[py0:py1, px0:px1, 2] * (1.0 - a) + b * a

    def ellipse_uv(
        self,
        cu: float,
        cv: float,
        ru: float,
        rv: float,
        hex_color: int,
        alpha: float = 1.0,
        soft: float = 0.0,
        rot: float = 0.0,
    ) -> None:
        s = self.size
        cx, cy = cu * s, (1.0 - cv) * s
        dx = self.xx - cx
        dy = self.yy - cy
        if abs(rot) > 1e-5:
            cr, sr = math.cos(rot), math.sin(rot)
            dx, dy = dx * cr + dy * sr, -dx * sr + dy * cr
        rx, ry = max(1e-4, ru * s), max(1e-4, rv * s)
        d = np.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
        if soft > 0.0:
            mask = np.clip((1.0 + soft * 0.5 - d) / max(1e-4, soft), 0.0, 1.0)
            mask = mask * mask * (3.0 - 2.0 * mask)
        else:
            edge = 1.5 / max(rx, ry)
            mask = np.clip((1.0 - d) / edge + 0.5, 0.0, 1.0)
        self._blend_mask(mask, hex_color, alpha)

    def capsule_uv(
        self,
        u0: float,
        v0: float,
        u1: float,
        v1: float,
        radius_uv: float,
        hex_color: int,
        alpha: float = 1.0,
        soft: float = 0.0,
    ) -> None:
        s = self.size
        ax, ay = u0 * s, (1.0 - v0) * s
        bx, by = u1 * s, (1.0 - v1) * s
        abx, aby = bx - ax, by - ay
        denom = max(1e-6, abx * abx + aby * aby)
        t = np.clip(((self.xx - ax) * abx + (self.yy - ay) * aby) / denom, 0.0, 1.0)
        px = ax + t * abx
        py = ay + t * aby
        d = np.sqrt((self.xx - px) ** 2 + (self.yy - py) ** 2)
        rad = max(0.5, radius_uv * s)
        aa = max(1.0, soft * s)
        mask = np.clip((rad - d) / aa + 0.5, 0.0, 1.0)
        self._blend_mask(mask, hex_color, alpha)

    def tapered_curve_uv(
        self,
        pts_uv: list[tuple[float, float]],
        r_start: float,
        r_mid: float,
        r_end: float,
        hex_color: int,
        alpha: float = 1.0,
        soft: float = 0.0018,
    ) -> None:
        """Draws a smooth tapered brush stroke (perfect for natural eyebrows, lashes, lips!)."""
        n = len(pts_uv)
        if n < 2:
            return
        for i in range(n - 1):
            t0 = i / (n - 1)
            t1 = (i + 1) / (n - 1)
            steps = 6
            for k in range(steps):
                f = k / steps
                ft = t0 + (t1 - t0) * f
                # Quadratic Bézier thickness profile r_start -> r_mid -> r_end
                mt = 1.0 - ft
                r = mt * mt * r_start + 2.0 * mt * ft * r_mid + ft * ft * r_end
                u0 = pts_uv[i][0] + (pts_uv[i + 1][0] - pts_uv[i][0]) * f
                v0 = pts_uv[i][1] + (pts_uv[i + 1][1] - pts_uv[i][1]) * f
                u1 = pts_uv[i][0] + (pts_uv[i + 1][0] - pts_uv[i][0]) * ((k + 1) / steps)
                v1 = pts_uv[i][1] + (pts_uv[i + 1][1] - pts_uv[i][1]) * ((k + 1) / steps)
                self.capsule_uv(u0, v0, u1, v1, r, hex_color, alpha, soft)

    def polycurve_uv(
        self,
        pts_uv: list[tuple[float, float]],
        radius_uv: float,
        hex_color: int,
        alpha: float = 1.0,
        soft: float = 0.0,
    ) -> None:
        for i in range(len(pts_uv) - 1):
            self.capsule_uv(
                pts_uv[i][0],
                pts_uv[i][1],
                pts_uv[i + 1][0],
                pts_uv[i + 1][1],
                radius_uv,
                hex_color,
                alpha,
                soft,
            )

    def save(self, path: str) -> None:
        write_png_rgba(path, self.img)


def paint_storybook_face_quadrant(
    canvas: AtlasCanvas,
    skin_hex: int,
    blush_hex: int,
    iris_hex: int,
    pupil_hex: int,
    brow_hex: int,
    lip_hex: int,
    *,
    eye_scale: tuple[float, float] = (1.0, 1.0),
    eye_sep: float = 0.082,
    eye_v: float = 0.742,
    brow_arch: float = 0.015,
    brow_tilt: float = 0.0,
    brow_v: float = 0.808,
    brow_thick: float = 0.010,
    mouth_v: float = 0.638,
    mouth_w: float = 0.048,
    smile: float = 0.008,
    lip_fullness: float = 1.0,
    add_wrinkles: bool = False,
    add_smile_lines: bool = False,
    blush_alpha: float = 0.30,
    sclera_hex: int = 0xF7F3EE,
    iris_outer_hex: int | None = None,
    iris_glow_hex: int | None = None,
    lash_hex: int = 0x261A15,
    eyelid_shade: float = 0.22,
    nose_shadow_hex: int | None = None,
    glow_eyes: bool = False,
    hide_mouth: bool = False,
) -> None:
    """
    Paints an expressive, painterly, NON-doll Hollowmere character face into UV [0..0.5, 0.5..1.0].
    Includes natural orbital eye shading, soft temple/jaw sculpting, nose bridge & nostril
    shadows, subtle philtrum, layered iris with dark limbal ring, natural tapered upper
    eyelid & lower lid line, tapered curved eyebrows, and softly shaded upper/lower lips!
    """
    cu, cv = 0.25, 0.745
    canvas.fill_rect_uv(0.0, 0.5, 0.5, 1.0, skin_hex, 1.0)

    skin_dark = lerp_hex(skin_hex, 0x6E3E2E, 0.42)
    skin_deep = lerp_hex(skin_hex, 0x562E22, 0.56)
    skin_warm = lerp_hex(skin_hex, 0xFFE8D4, 0.38)
    n_shade = nose_shadow_hex if nose_shadow_hex is not None else skin_dark

    # ── Painterly 3D facial plane shading (kills flat-egg doll look!) ──────
    # Warm center-forehead & cheekbone planes
    canvas.ellipse_uv(cu, cv + 0.095, 0.135, 0.075, skin_warm, alpha=0.22, soft=0.95)
    # Soft side-temple & jaw contouring
    for sx in (-1.0, 1.0):
        canvas.ellipse_uv(cu + sx * 0.185, cv + 0.02, 0.070, 0.16, skin_dark, alpha=0.14, soft=0.95)
        canvas.ellipse_uv(cu + sx * 0.115, cv - 0.125, 0.095, 0.065, skin_dark, alpha=0.14, soft=0.95)
        # Cheekbone highlight above blush
        canvas.ellipse_uv(cu + sx * (eye_sep + 0.018), eye_v - 0.042, 0.042, 0.022, skin_warm, alpha=0.22, soft=0.9)
        # Soft rosy blush blended naturally across cheek (NOT bright clown circles!)
        canvas.ellipse_uv(cu + sx * (eye_sep + 0.022), eye_v - 0.062, 0.056, 0.032, blush_hex, alpha=blush_alpha, soft=0.98)
        # Gentle recessed orbital eye socket shading (critical for realistic depth!)
        canvas.ellipse_uv(cu + sx * eye_sep, eye_v + 0.008, 0.052 * eye_scale[0], 0.042 * eye_scale[1], skin_dark, alpha=eyelid_shade, soft=0.95)

    # Soft chin dimple shadow underneath lower lip + chin center warmth
    canvas.ellipse_uv(cu, cv - 0.162, 0.075, 0.040, skin_dark, alpha=0.16, soft=0.9)
    canvas.ellipse_uv(cu, cv - 0.138, 0.036, 0.018, skin_warm, alpha=0.18, soft=0.9)

    # Soft nose bridge shading + subtle wing/nostril shadows (blends sculpted 3D nose!)
    canvas.ellipse_uv(cu, cv - 0.015, 0.016, 0.052, skin_warm, alpha=0.28, soft=0.9)
    for sx in (-1.0, 1.0):
        canvas.ellipse_uv(cu + sx * 0.021, cv - 0.020, 0.012, 0.046, n_shade, alpha=0.22, soft=0.95)
        # Nostril soft crescent
        canvas.ellipse_uv(cu + sx * 0.014, cv - 0.066, 0.009, 0.0055, skin_deep, alpha=0.52, soft=0.65)
    canvas.ellipse_uv(cu, cv - 0.062, 0.026, 0.015, blush_hex, alpha=0.20, soft=0.9)
    canvas.ellipse_uv(cu, cv - 0.073, 0.026, 0.010, skin_dark, alpha=0.24, soft=0.9)

    # Subtle philtrum indent above mouth
    canvas.ellipse_uv(cu, mouth_v + 0.026, 0.008, 0.016, skin_dark, alpha=0.20, soft=0.9)

    # Optional age/expression lines
    if add_wrinkles:
        for fy, al in ((0.850, 0.28), (0.870, 0.24), (0.888, 0.16)):
            canvas.tapered_curve_uv(
                [(cu - 0.058, fy), (cu, fy + 0.007), (cu + 0.058, fy)],
                0.001, 0.0028, 0.001, skin_deep, alpha=al, soft=0.0025,
            )
        # Subtle glabella frown creases between brows
        for sx in (-1.0, 1.0):
            canvas.tapered_curve_uv(
                [(cu + sx * 0.014, brow_v - 0.008), (cu + sx * 0.011, brow_v + 0.018)],
                0.0015, 0.0022, 0.001, skin_deep, alpha=0.28, soft=0.002,
            )
            # Soft tear-trough / under-eye creases
            canvas.tapered_curve_uv(
                [
                    (cu + sx * (eye_sep - 0.026), eye_v - 0.026 * eye_scale[1]),
                    (cu + sx * eye_sep, eye_v - 0.032 * eye_scale[1]),
                    (cu + sx * (eye_sep + 0.028), eye_v - 0.025 * eye_scale[1]),
                ],
                0.001, 0.0028, 0.001, skin_deep, alpha=0.38, soft=0.0025,
            )
            # Delicate crow's feet fanning at outer eye corners
            ex = cu + sx * (eye_sep + 0.035 * eye_scale[0])
            canvas.tapered_curve_uv([(ex, eye_v + 0.005), (ex + sx * 0.018, eye_v + 0.014)], 0.002, 0.0015, 0.0006, skin_deep, alpha=0.32, soft=0.0018)
            canvas.tapered_curve_uv([(ex, eye_v - 0.003), (ex + sx * 0.020, eye_v - 0.009)], 0.002, 0.0015, 0.0006, skin_deep, alpha=0.30, soft=0.0018)

    if add_smile_lines:
        for sx in (-1.0, 1.0):
            canvas.tapered_curve_uv(
                [
                    (cu + sx * 0.031, cv - 0.060),
                    (cu + sx * 0.056, cv - 0.088),
                    (cu + sx * 0.052, mouth_v - 0.004),
                ],
                0.001, 0.0028, 0.0008, skin_deep, alpha=0.28, soft=0.0025,
            )

    # ── Natural Storybook Eyes (NO doll sticker look!) ────────────────────
    ew = 0.034 * eye_scale[0]
    eh = 0.024 * eye_scale[1]
    limbal = iris_outer_hex if iris_outer_hex is not None else lerp_hex(iris_hex, 0x160E0A, 0.62)
    i_glow = iris_glow_hex if iris_glow_hex is not None else lerp_hex(iris_hex, 0xD8A878, 0.48)

    for sx in (-1.0, 1.0):
        ex = cu + sx * eye_sep
        if glow_eyes:
            # Soft ethereal cyan iris & sclera visible behind tinted round spectacles!
            canvas.ellipse_uv(ex, eye_v, ew * 0.96, eh * 0.92, 0xB8F5FF, alpha=0.88, soft=0.35)
            canvas.ellipse_uv(ex, eye_v, ew * 0.56, eh * 0.72, 0x62D8F2, alpha=0.92, soft=0.28)
            canvas.ellipse_uv(ex, eye_v, ew * 0.30, eh * 0.38, 0xEFFFFF, alpha=0.98, soft=0.35)
            canvas.ellipse_uv(ex - ew * 0.14, eye_v + eh * 0.22, ew * 0.15, eh * 0.18, 0xFFFFFF, alpha=0.95, soft=0.2)
            # Soft upper lash arc so Keeper looks kindly wise, NOT blank!
            canvas.tapered_curve_uv(
                [(ex - sx * ew * 0.96, eye_v + eh * 0.05), (ex, eye_v + eh * 0.88), (ex + sx * ew * 1.02, eye_v + eh * 0.06)],
                0.0018, 0.0046, 0.0022, 0x265466, alpha=0.72, soft=0.002,
            )
            continue

        # Subtle almond sclera with slight natural outer tilt (never sad/surprised droop!)
        canvas.ellipse_uv(ex, eye_v, ew, eh, sclera_hex, alpha=1.0, soft=0.08, rot=sx * -0.05)
        # Warm inner tear-duct corner tint (huge realism boost!)
        canvas.ellipse_uv(ex - sx * ew * 0.86, eye_v - eh * 0.08, ew * 0.20, eh * 0.24, blush_hex, alpha=0.45, soft=0.7)
        # Upper eyelid ambient occlusion shadow across top of eye white + iris
        canvas.ellipse_uv(ex, eye_v + eh * 0.58, ew * 1.02, eh * 0.52, 0x8D7E78, alpha=0.34, soft=0.75)

        # Rich layered iris (limbal ring -> gradient fill -> bright lower crescent -> crisp pupil)
        ir_u = ew * 0.54
        ir_v = eh * 0.78
        canvas.ellipse_uv(ex, eye_v + eh * 0.02, ir_u, ir_v, limbal, alpha=1.0, soft=0.08)
        canvas.ellipse_uv(ex, eye_v + eh * 0.02, ir_u * 0.84, ir_v * 0.84, iris_hex, alpha=1.0, soft=0.14)
        canvas.ellipse_uv(ex, eye_v - eh * 0.24, ir_u * 0.58, ir_v * 0.34, i_glow, alpha=0.52, soft=0.72)
        canvas.ellipse_uv(ex, eye_v + eh * 0.03, ir_u * 0.44, ir_v * 0.46, pupil_hex, alpha=1.0, soft=0.08)
        # Re-soften top shadow gently over iris
        canvas.ellipse_uv(ex, eye_v + eh * 0.62, ir_u * 1.05, ir_v * 0.46, 0x201512, alpha=0.22, soft=0.8)

        # Crisp asymmetrical specular catchlight (warm white upper + tiny subtle lower bounce)
        canvas.ellipse_uv(ex - ew * 0.16, eye_v + eh * 0.28, ew * 0.15, eh * 0.20, 0xFFFFFF, alpha=0.96, soft=0.10)
        canvas.ellipse_uv(ex + ew * 0.17, eye_v - eh * 0.22, ew * 0.075, eh * 0.095, 0xFFF8EE, alpha=0.72, soft=0.15)

        # Delicate tapered upper eyelid lash line (NOT a thick black doll semicircle!)
        lash_pts = [
            (ex - sx * ew * 0.94, eye_v + eh * 0.05),
            (ex - sx * ew * 0.28, eye_v + eh * 0.88),
            (ex + sx * ew * 0.36, eye_v + eh * 0.86),
            (ex + sx * ew * 1.08, eye_v + eh * 0.12),
        ]
        canvas.tapered_curve_uv(lash_pts, 0.0018, 0.0056, 0.0032, lash_hex, alpha=0.98, soft=0.0018)
        # Subtle lower lid rim
        canvas.tapered_curve_uv(
            [
                (ex - sx * ew * 0.68, eye_v - eh * 0.72),
                (ex, eye_v - eh * 0.96),
                (ex + sx * ew * 0.72, eye_v - eh * 0.72),
            ],
            0.0008, 0.0019, 0.0008, skin_deep, alpha=0.45, soft=0.0020,
        )
        # Soft upper eyelid fold crease sitting cleanly above the eye
        canvas.tapered_curve_uv(
            [
                (ex - sx * ew * 0.76, eye_v + eh * 1.38),
                (ex, eye_v + eh * 1.66),
                (ex + sx * ew * 0.78, eye_v + eh * 1.32),
            ],
            0.0009, 0.0024, 0.0009, skin_deep, alpha=0.48, soft=0.0022,
        )

    # ── Natural Tapered Eyebrows (with subtle inner-to-tail brush feather!) ─
    for sx in (-1.0, 1.0):
        ex = cu + sx * eye_sep
        p0 = (ex - sx * 0.036, brow_v + brow_tilt)
        p1 = (ex + sx * 0.004, brow_v + brow_arch)
        p2 = (ex + sx * 0.044, brow_v - brow_tilt * 0.55 - 0.006)
        canvas.tapered_curve_uv([p0, p1, p2], brow_thick * 0.92, brow_thick * 1.02, brow_thick * 0.34, brow_hex, alpha=0.94, soft=0.0022)

    # ── Sculpted Painted Lips & Mouth (Cupid's bow + lower lip shadow!) ───
    if not hide_mouth:
        upper_lip_col = lerp_hex(lip_hex, skin_deep, 0.25)
        lower_lip_hi = lerp_hex(lip_hex, 0xFFE6DC, 0.44)
        # Soft upper lip cupid's bow blush
        canvas.ellipse_uv(cu, mouth_v + 0.006, mouth_w * 0.62, 0.008 * lip_fullness, lip_hex, alpha=0.38, soft=0.9)
        # Lower lip soft fullness + highlight + chin drop shadow
        canvas.ellipse_uv(cu, mouth_v - 0.011 * lip_fullness, mouth_w * 0.54, 0.009 * lip_fullness, lower_lip_hi, alpha=0.52, soft=0.9)
        canvas.ellipse_uv(cu, mouth_v - 0.022 * lip_fullness, mouth_w * 0.44, 0.006, skin_deep, alpha=0.22, soft=0.95)
        # Natural tapered mouth parting line with gentle soft corner dimples
        mouth_pts = [
            (cu - mouth_w, mouth_v + smile),
            (cu - mouth_w * 0.38, mouth_v - 0.001),
            (cu, mouth_v + 0.001),
            (cu + mouth_w * 0.38, mouth_v - 0.001),
            (cu + mouth_w, mouth_v + smile),
        ]
        canvas.tapered_curve_uv(mouth_pts, 0.0018, 0.0036, 0.0018, upper_lip_col, alpha=0.94, soft=0.0018)
        for sx in (-1.0, 1.0):
            canvas.ellipse_uv(cu + sx * mouth_w * 1.02, mouth_v + smile, 0.007, 0.006, skin_deep, alpha=0.28, soft=0.9)


# ─────────────────────────────────────────────────────────────────────────────
# Humanoid Rig Specification (Shared 22-Bone Skeleton)
# ─────────────────────────────────────────────────────────────────────────────

BONE_ORDER: tuple[str, ...] = (
    "Root",
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "Shoulder.L",
    "UpperArm.L",
    "Forearm.L",
    "Hand.L",
    "Shoulder.R",
    "UpperArm.R",
    "Forearm.R",
    "Hand.R",
    "Thigh.L",
    "Shin.L",
    "Foot.L",
    "Toe.L",
    "Thigh.R",
    "Shin.R",
    "Foot.R",
    "Toe.R",
)


@dataclass
class RigProportions:
    """World-space joint coordinates in Blender meters (Z-up, -Y front, +X left)."""
    hips_z: float
    hips_y: float = 0.0
    spine_z: float = 0.0
    spine_y: float = 0.0
    chest_z: float = 0.0
    chest_y: float = 0.0
    neck_z: float = 0.0
    neck_y: float = 0.0
    head_z: float = 0.0
    head_y: float = 0.0
    head_top_z: float = 0.0

    shoulder_x: float = 0.06
    shoulder_z: float = 0.0
    upper_arm_x: float = 0.16
    upper_arm_z: float = 0.0
    elbow_x: float = 0.28
    elbow_z: float = 0.0
    wrist_x: float = 0.39
    wrist_z: float = 0.0
    hand_tip_x: float = 0.46
    hand_tip_z: float = 0.0
    arm_y: float = 0.0
    elbow_y: float = 0.012
    wrist_y: float = -0.018

    hip_x: float = 0.095
    knee_z: float = 0.0
    knee_y: float = -0.015
    ankle_z: float = 0.0
    ankle_y: float = 0.010
    toe_z: float = 0.025
    toe_y: float = -0.105
    toe_tip_y: float = -0.155

    hunch: float = 0.0
    float_bob: float = 0.0
    walk_stride: float = 0.44
    walk_bob: float = 0.028


def create_humanoid_armature(name: str, p: RigProportions) -> bpy.types.Object:
    arm_data = bpy.data.armatures.new(f"{name}_Armature")
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(bname: str, head: tuple[float, float, float], tail: tuple[float, float, float], parent: str | None, connected: bool = False) -> None:
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.use_deform = bname != "Root"
        if parent is not None:
            b.parent = eb[parent]
            b.use_connect = connected

    add_bone("Root", (0.0, 0.0, 0.0), (0.0, -0.18, 0.0), None, False)
    add_bone("Hips", (0.0, p.hips_y, p.hips_z), (0.0, p.spine_y, p.spine_z), "Root", False)
    add_bone("Spine", (0.0, p.spine_y, p.spine_z), (0.0, p.chest_y, p.chest_z), "Hips", True)
    add_bone("Chest", (0.0, p.chest_y, p.chest_z), (0.0, p.neck_y, p.neck_z), "Spine", True)
    add_bone("Neck", (0.0, p.neck_y, p.neck_z), (0.0, p.head_y, p.head_z), "Chest", True)
    add_bone("Head", (0.0, p.head_y, p.head_z), (0.0, p.head_y, p.head_top_z), "Neck", True)

    for sx, side in ((1.0, "L"), (-1.0, "R")):
        add_bone(
            f"Shoulder.{side}",
            (sx * p.shoulder_x, p.arm_y, p.shoulder_z),
            (sx * p.upper_arm_x, p.arm_y, p.upper_arm_z),
            "Chest",
            False,
        )
        add_bone(
            f"UpperArm.{side}",
            (sx * p.upper_arm_x, p.arm_y, p.upper_arm_z),
            (sx * p.elbow_x, p.elbow_y, p.elbow_z),
            f"Shoulder.{side}",
            True,
        )
        add_bone(
            f"Forearm.{side}",
            (sx * p.elbow_x, p.elbow_y, p.elbow_z),
            (sx * p.wrist_x, p.wrist_y, p.wrist_z),
            f"UpperArm.{side}",
            True,
        )
        add_bone(
            f"Hand.{side}",
            (sx * p.wrist_x, p.wrist_y, p.wrist_z),
            (sx * p.hand_tip_x, p.wrist_y - 0.012, p.hand_tip_z),
            f"Forearm.{side}",
            True,
        )

        add_bone(
            f"Thigh.{side}",
            (sx * p.hip_x, p.hips_y, p.hips_z - 0.015),
            (sx * p.hip_x, p.knee_y, p.knee_z),
            "Hips",
            False,
        )
        add_bone(
            f"Shin.{side}",
            (sx * p.hip_x, p.knee_y, p.knee_z),
            (sx * p.hip_x, p.ankle_y, p.ankle_z),
            f"Thigh.{side}",
            True,
        )
        add_bone(
            f"Foot.{side}",
            (sx * p.hip_x, p.ankle_y, p.ankle_z),
            (sx * p.hip_x, p.toe_y, p.toe_z),
            f"Shin.{side}",
            True,
        )
        add_bone(
            f"Toe.{side}",
            (sx * p.hip_x, p.toe_y, p.toe_z),
            (sx * p.hip_x, p.toe_tip_y, p.toe_z),
            f"Foot.{side}",
            True,
        )

    for b in eb:
        b.roll = 0.0

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


# ─────────────────────────────────────────────────────────────────────────────
# Material Helpers
# ─────────────────────────────────────────────────────────────────────────────

def create_vc_material(
    name: str,
    roughness: float = 0.80,
    metallic: float = 0.03,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    if emission_strength > 0.0:
        nt.links.new(attr.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_atlas_material(
    name: str,
    albedo_path: str,
    roughness: float = 0.72,
    metallic: float = 0.02,
    emissive_path: str | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(albedo_path, check_existing=False)
    img.pack()
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if emissive_path and emission_strength > 0.0:
        tex_e = nt.nodes.new("ShaderNodeTexImage")
        img_e = bpy.data.images.load(emissive_path, check_existing=False)
        img_e.pack()
        tex_e.image = img_e
        nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ─────────────────────────────────────────────────────────────────────────────
# Semantic-Weighted Character Mesh Builder
# ─────────────────────────────────────────────────────────────────────────────

def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if abs(edge1 - edge0) < 1e-6:
        return 0.0 if x < edge0 else 1.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


WeightFn = Callable[[Vector], dict[str, float]]


class CharacterBuilder:
    """
    Collects sculpted manifold anatomy/clothing parts with exact FLOAT_COLOR linear vertex
    colors matching our 1024x1024 sRGB atlas, crisp UV control, and max-4 semantic bone weights.
    """

    def __init__(
        self,
        name: str,
        atlas_path: str,
        *,
        roughness: float = 0.78,
        tex_roughness: float = 0.70,
        alpha: float = 1.0,
        emissive_atlas_path: str | None = None,
        tex_emission_strength: float = 0.0,
        extra_emissive_strength: float = 0.0,
        extra_emissive_alpha: float = 0.85,
    ):
        self.name = name
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.col_layer = self.bm.loops.layers.float_color.new("Col")
        self.deform_layer = self.bm.verts.layers.deform.verify()
        self.bone_to_idx: dict[str, int] = {bn: i for i, bn in enumerate(BONE_ORDER)}

        self.materials: list[bpy.types.Material] = []
        self.mat_slots: dict[str, int] = {}

        self.add_mat("matte", create_vc_material(f"{name}_Matte", roughness=roughness, metallic=0.02, alpha=alpha))
        self.add_mat(
            "tex",
            create_atlas_material(
                f"{name}_Atlas",
                atlas_path,
                roughness=tex_roughness,
                metallic=0.02,
                emissive_path=emissive_atlas_path,
                emission_strength=tex_emission_strength,
                alpha=alpha,
            ),
        )
        self.add_mat("metal", create_vc_material(f"{name}_Metal", roughness=0.28, metallic=0.72, alpha=1.0))
        if extra_emissive_strength > 0.0:
            self.add_mat(
                "emissive",
                create_vc_material(
                    f"{name}_Glow",
                    roughness=0.14,
                    metallic=0.04,
                    emission_strength=extra_emissive_strength,
                    alpha=extra_emissive_alpha,
                ),
            )

    def add_mat(self, key: str, mat: bpy.types.Material) -> int:
        idx = len(self.materials)
        self.materials.append(mat)
        self.mat_slots[key] = idx
        return idx

    def _assign_weights(self, v: bmesh.types.BMVert, weights: dict[str, float]) -> None:
        items = [(bn, w) for bn, w in weights.items() if w > 1e-4 and bn in self.bone_to_idx]
        if not items:
            return
        items.sort(key=lambda pair: pair[1], reverse=True)
        items = items[:4]
        total = sum(w for _, w in items)
        if total <= 1e-6:
            return
        d = v[self.deform_layer]
        for bname, w in items:
            d[self.bone_to_idx[bname]] = w / total

    def _merge(
        self,
        tmp: bmesh.types.BMesh,
        *,
        slot: str = "matte",
        hex_color: int = 0xFFFFFF,
        color_fn: Callable[[Vector], tuple[float, float, float, float]] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        weight_fn: WeightFn | dict[str, float] | None = None,
        smooth: bool = True,
        keep_normals: bool = False,
        jitter: float = 0.0,
    ) -> None:
        if not keep_normals:
            bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        mat_idx = self.mat_slots[slot]
        src_uv = tmp.loops.layers.uv.get("UVMap")

        v_map: dict[int, bmesh.types.BMVert] = {}
        for v in tmp.verts:
            nv = self.bm.verts.new(v.co)
            if isinstance(weight_fn, dict):
                self._assign_weights(nv, weight_fn)
            elif callable(weight_fn):
                self._assign_weights(nv, weight_fn(v.co))
            v_map[v.index] = nv

        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([v_map[v.index] for v in f.verts])
            except ValueError:
                continue
            nf.material_index = mat_idx
            nf.smooth = smooth
            face_var = (
                1.0
                + jitter
                * math.sin(f.calc_center_median().x * 91.3 + f.calc_center_median().y * 47.7 + f.calc_center_median().z * 63.1)
                if jitter > 0.0
                else 1.0
            )
            for lp_src, lp_dst in zip(f.loops, nf.loops):
                if src_uv is not None and uv_fn is None:
                    lp_dst[self.uv_layer].uv = lp_src[src_uv].uv
                elif uv_fn is not None:
                    lp_dst[self.uv_layer].uv = uv_fn(lp_src.vert.co)
                else:
                    lp_dst[self.uv_layer].uv = (0.04, 0.96)

                if color_fn is not None:
                    lp_dst[self.col_layer] = color_fn(lp_src.vert.co)
                else:
                    lp_dst[self.col_layer] = srgb_to_linear_rgba(hex_color, face_var)

        tmp.free()

    def loft_z(
        self,
        rings: list[tuple[float, float, float, float, float]],
        segs: int,
        *,
        cx: float = 0.0,
        hex_color: int = 0xCCCCCC,
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        color_fn: Callable[[Vector], tuple[float, float, float, float]] | None = None,
        smooth: bool = True,
        cap_bottom: bool = True,
        cap_top: bool = True,
        sq_pow: float = 1.0,
        jitter: float = 0.0,
        rot_z: float = 0.0,
    ) -> None:
        tmp = bmesh.new()
        uv_l = tmp.loops.layers.uv.new("UVMap")
        ring_verts: list[list[bmesh.types.BMVert]] = []
        n_rings = len(rings)
        cos_rz, sin_rz = math.cos(rot_z), math.sin(rot_z)

        for z, cy, rx, ry, front_mul in rings:
            verts: list[bmesh.types.BMVert] = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                lx = math.copysign(abs(ca) ** sq_pow, ca) * rx
                ly_raw = math.copysign(abs(sa) ** sq_pow, sa) * ry
                if ly_raw < 0.0:
                    ly_raw *= front_mul
                x = cx + lx * cos_rz - ly_raw * sin_rz
                y = cy + lx * sin_rz + ly_raw * cos_rz
                verts.append(tmp.verts.new((x, y, z)))
            ring_verts.append(verts)

        for ri in range(n_rings - 1):
            r0 = ring_verts[ri]
            r1 = ring_verts[ri + 1]
            v0 = ri / max(1, n_rings - 1)
            v1 = (ri + 1) / max(1, n_rings - 1)
            for s in range(segs):
                sn = (s + 1) % segs
                f = tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for lp, uv in zip(f.loops, ((s / segs, v0), ((s + 1) / segs, v0), ((s + 1) / segs, v1), (s / segs, v1))):
                    lp[uv_l].uv = uv

        if cap_bottom:
            fb = tmp.faces.new(list(reversed(ring_verts[0])))
            for lp in fb.loops:
                lp[uv_l].uv = (0.5, 0.0)
        if cap_top:
            ft = tmp.faces.new(ring_verts[-1])
            for lp in ft.loops:
                lp[uv_l].uv = (0.5, 1.0)

        self._merge(tmp, slot=slot, hex_color=hex_color, color_fn=color_fn, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth, jitter=jitter)

    def arc_shell_z(
        self,
        rings: list[tuple[float, float, float, float, float, float]],
        segs: int,
        *,
        thickness: float = 0.012,
        hex_color: int = 0xCCCCCC,
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        smooth: bool = True,
    ) -> None:
        """
        Builds a closed, manifold curved FRONT-ONLY shell (e.g. Baker's apron skirt & bib,
        open trench coat lapels) that hugs a torso/skirt with ZERO back-side bleed!
        rings = [(z, cy, rx, ry, ang_start, ang_end), ...] where -pi/2 is straight front (-Y).
        """
        tmp = bmesh.new()
        uv_l = tmp.loops.layers.uv.new("UVMap")
        outer_rows: list[list[bmesh.types.BMVert]] = []
        inner_rows: list[list[bmesh.types.BMVert]] = []

        for z, cy, rx, ry, a0, a1 in rings:
            o_row: list[bmesh.types.BMVert] = []
            i_row: list[bmesh.types.BMVert] = []
            for s in range(segs + 1):
                f = s / segs
                a = a0 + (a1 - a0) * f
                ca, sa = math.cos(a), math.sin(a)
                o_row.append(tmp.verts.new((ca * (rx + thickness * 0.5), cy + sa * (ry + thickness * 0.5), z)))
                i_row.append(tmp.verts.new((ca * (rx - thickness * 0.5), cy + sa * (ry - thickness * 0.5), z)))
            outer_rows.append(o_row)
            inner_rows.append(i_row)

        nr = len(rings)
        for ri in range(nr - 1):
            for s in range(segs):
                tmp.faces.new((outer_rows[ri][s], outer_rows[ri][s + 1], outer_rows[ri + 1][s + 1], outer_rows[ri + 1][s]))
                tmp.faces.new((inner_rows[ri][s + 1], inner_rows[ri][s], inner_rows[ri + 1][s], inner_rows[ri + 1][s + 1]))
        # Stitch left/right vertical rims & top/bottom horizontal rims
        for ri in range(nr - 1):
            tmp.faces.new((inner_rows[ri][0], outer_rows[ri][0], outer_rows[ri + 1][0], inner_rows[ri + 1][0]))
            tmp.faces.new((outer_rows[ri][segs], inner_rows[ri][segs], inner_rows[ri + 1][segs], outer_rows[ri + 1][segs]))
        for s in range(segs):
            tmp.faces.new((outer_rows[0][s + 1], outer_rows[0][s], inner_rows[0][s], inner_rows[0][s + 1]))
            tmp.faces.new((outer_rows[nr - 1][s], outer_rows[nr - 1][s + 1], inner_rows[nr - 1][s + 1], inner_rows[nr - 1][s]))

        self._merge(tmp, slot=slot, hex_color=hex_color, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth)

    def loft_limb(
        self,
        stations: list[tuple[Vector, float, float]],
        segs: int,
        *,
        hex_color: int = 0xCCCCCC,
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        color_fn: Callable[[Vector], tuple[float, float, float, float]] | None = None,
        smooth: bool = True,
        cap_start: bool = True,
        cap_end: bool = True,
        jitter: float = 0.0,
    ) -> None:
        tmp = bmesh.new()
        uv_l = tmp.loops.layers.uv.new("UVMap")
        n = len(stations)
        ring_verts: list[list[bmesh.types.BMVert]] = []
        pts = [st[0] for st in stations]

        for i, (pt, rx, ry) in enumerate(stations):
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == n - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            ref = Vector((0.0, -1.0, 0.0)) if abs(t.y) < 0.85 else Vector((1.0, 0.0, 0.0))
            side = t.cross(ref).normalized()
            front = side.cross(t).normalized()
            verts: list[bmesh.types.BMVert] = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                off = side * (math.cos(a) * rx) + front * (math.sin(a) * ry)
                verts.append(tmp.verts.new(pt + off))
            ring_verts.append(verts)

        for i in range(n - 1):
            r0 = ring_verts[i]
            r1 = ring_verts[i + 1]
            v0 = i / max(1, n - 1)
            v1 = (i + 1) / max(1, n - 1)
            for s in range(segs):
                sn = (s + 1) % segs
                f = tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for lp, uv in zip(f.loops, ((s / segs, v0), ((s + 1) / segs, v0), ((s + 1) / segs, v1), (s / segs, v1))):
                    lp[uv_l].uv = uv

        if cap_start:
            f0 = tmp.faces.new(list(reversed(ring_verts[0])))
            for lp in f0.loops:
                lp[uv_l].uv = (0.5, 0.0)
        if cap_end:
            f1 = tmp.faces.new(ring_verts[-1])
            for lp in f1.loops:
                lp[uv_l].uv = (0.5, 1.0)

        self._merge(tmp, slot=slot, hex_color=hex_color, color_fn=color_fn, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth, jitter=jitter)

    def box(
        self,
        size: tuple[float, float, float],
        pos: tuple[float, float, float],
        hex_color: int,
        *,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        slot: str = "matte",
        bevel: float = 0.0,
        weight_fn: WeightFn | dict[str, float] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        smooth: bool = False,
        jitter: float = 0.0,
    ) -> None:
        sx, sy, sz = size
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        bmesh.ops.scale(tmp, vec=(sx, sy, sz), verts=tmp.verts)
        if bevel > 0.0:
            b = min(bevel, sx * 0.25, sy * 0.25, sz * 0.25)
            bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=b, segments=1, affect="EDGES", clamp_overlap=True)
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge(tmp, slot=slot, hex_color=hex_color, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth, jitter=jitter)

    def sphere(
        self,
        radius: float,
        pos: tuple[float, float, float],
        hex_color: int,
        *,
        scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        subdiv: int = 2,
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        color_fn: Callable[[Vector], tuple[float, float, float, float]] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        smooth: bool = True,
        jitter: float = 0.0,
    ) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=radius)
        bmesh.ops.scale(tmp, vec=scale, verts=tmp.verts)
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge(tmp, slot=slot, hex_color=hex_color, color_fn=color_fn, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth, jitter=jitter)

    def cyl(
        self,
        r_top: float,
        r_bot: float,
        height: float,
        segs: int,
        pos: tuple[float, float, float],
        hex_color: int,
        *,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        smooth: bool = True,
        jitter: float = 0.0,
    ) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=height)
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge(tmp, slot=slot, hex_color=hex_color, weight_fn=weight_fn, smooth=smooth, jitter=jitter)

    def torus(
        self,
        major_r: float,
        minor_r: float,
        major_segs: int,
        minor_segs: int,
        pos: tuple[float, float, float],
        hex_color: int,
        *,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
        slot: str = "matte",
        weight_fn: WeightFn | dict[str, float] | None = None,
        uv_fn: Callable[[Vector], tuple[float, float]] | None = None,
        smooth: bool = True,
    ) -> None:
        tmp = bmesh.new()
        rings: list[list[bmesh.types.BMVert]] = []
        for i in range(major_segs):
            a = (i / major_segs) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            ring: list[bmesh.types.BMVert] = []
            for j in range(minor_segs):
                b = (j / minor_segs) * math.pi * 2.0
                r = major_r + math.cos(b) * minor_r
                z = math.sin(b) * minor_r
                ring.append(tmp.verts.new((ca * r * scale[0], sa * r * scale[1], z * scale[2])))
            rings.append(ring)
        for i in range(major_segs):
            r0 = rings[i]
            r1 = rings[(i + 1) % major_segs]
            for j in range(minor_segs):
                jn = (j + 1) % minor_segs
                tmp.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge(tmp, slot=slot, hex_color=hex_color, uv_fn=uv_fn, weight_fn=weight_fn, smooth=smooth)

    def add_sculpted_head(
        self,
        center: Vector,
        *,
        rx: float,
        ry: float,
        rz: float,
        skin_hex: int,
        nose_len: float = 0.022,
        nose_w: float = 0.015,
        nose_h: float = 0.036,
        nose_droop: float = -0.006,
        chin_taper: float = 0.68,
        jaw_width: float = 0.88,
        cheek_fullness: float = 0.075,
        ear_size: float = 1.0,
        brow_ridge: float = 0.028,
        chin_proj: float = 0.105,
        face_slot: str = "tex",
    ) -> None:
        """
        Builds a sculpted stylized storybook head with REAL chin & jaw anatomy:
          - Horizontal submental plane under the jaw cutting crisply into the neck
          - Forward-projecting chin tip (mental protuberance) + subtle dip below lower lip
          - Defined side jaw angles (gonion) under the ears sweeping forward to chin
          - Recessed eye sockets beneath a sculpted brow ridge + integrated bridge nose
        """
        w_head = {"Head": 1.0}
        # Explicit anatomical latitude table: (z_norm in [-1..+1], side_rx_mul, back_ry_mul, front_ry_mul)
        # Notice the crisp shelf from row 0 (neck underside) -> row 1..2 (flat jaw bottom -> forward chin)!
        profile_table: list[tuple[float, float, float, float]] = [
            (-0.92, 0.34, 0.42, 0.28),   # 0: neck socket underside (recessed behind chin)
            (-0.96, 0.40, 0.60, 0.62),   # 1: soft rounded submental jaw underside
            (-0.88, 0.47, 0.72, 0.80 + chin_proj * 0.16),  # 2: gentle modest rounded chin (BEHIND lips!)
            (-0.75, 0.58, 0.80, 0.83),   # 3: soft labiomental dip under lower lip
            (-0.58, 0.71, 0.88, 0.90),   # 4: mouth / lips barrel (projects slightly past chin!)
            (-0.38, 0.81 * (jaw_width / 0.88), 0.94, 0.92),  # 5: softly tapered jawline
            (-0.18, 0.93 + cheek_fullness * 0.32, 0.98, 0.94),  # 6: warm rounded mid-cheek / nose base
            (0.00, 0.98, 1.00, 0.92),    # 7: orbital eye socket hollow & nose-bridge dip
            (0.18, 0.99, 1.00, 0.96 + brow_ridge),  # 8: gentle brow ridge
            (0.38, 0.96, 0.98, 0.95),    # 9: lower forehead
            (0.58, 0.88, 0.91, 0.88),    # 10: upper forehead
            (0.75, 0.73, 0.76, 0.73),    # 11: temple dome
            (0.89, 0.50, 0.52, 0.50),    # 12: crown ring
            (0.98, 0.22, 0.22, 0.22),    # 13: crown cap
        ]
        rings_n = len(profile_table)
        segs = 24
        tmp = bmesh.new()
        uv_l = tmp.loops.layers.uv.new("UVMap")
        ring_verts: list[list[bmesh.types.BMVert]] = []

        for ri, (zn, x_mul, by_mul, fy_mul) in enumerate(profile_table):
            t = (zn + 1.0) * 0.5  # 0 at bottom, 1 at top
            z = center.z + zn * rz
            cheek = cheek_fullness * math.exp(-((t - 0.39) / 0.14) ** 2)

            verts: list[bmesh.types.BMVert] = []
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                front = max(0.0, -sa)
                back = max(0.0, sa)

                # Smoothly transition side->front (fy_mul) and side->back (by_mul)
                y_mul = fy_mul * front + by_mul * back + (0.5 * (fy_mul + by_mul)) * (1.0 - front - back)
                r_x = rx * (x_mul + cheek * front * 0.55)
                # Slightly square off front chin tip (avoid overly narrow needle chin)
                if ri == 2 and front > 0.2:
                    r_x *= 1.0 + 0.14 * (chin_taper - 0.65)
                r_y = ry * y_mul

                # Subtle recessed eye-socket hollows left/right of nose bridge
                socket_mask = math.exp(-(((abs(ca) - 0.34) / 0.18) ** 2)) * (front ** 1.5)
                r_y -= ry * 0.032 * socket_mask * math.exp(-((t - 0.50) / 0.075) ** 2)

                # Integrated continuous sculpted 3D nose with gentle bridge dip & cute rounded tip
                nose_w_norm = max(0.06, nose_w / max(1e-4, rx))
                nose_center_mask = math.exp(-((ca / (nose_w_norm * 1.40)) ** 2)) * (front ** 2.4)
                nose_v_profile = math.exp(-((t - 0.385) / (nose_h * 0.62 / rz)) ** 2)
                nose_bridge = math.exp(-((t - 0.47) / 0.085) ** 2) * 0.20
                nose_proj = nose_len * (nose_v_profile * 1.18 + nose_bridge) * nose_center_mask
                wing_mask = math.exp(-(((abs(ca) - nose_w_norm * 0.92) / (nose_w_norm * 0.62)) ** 2)) * (front ** 2.2)
                nose_proj += nose_len * 0.22 * wing_mask * math.exp(-((t - 0.355) / 0.042) ** 2)

                # Soft natural rounded chin curve (no sharp jut!)
                px = center.x + ca * r_x
                py = center.y + sa * r_y - nose_proj
                pz = z + nose_droop * nose_v_profile * nose_center_mask
                verts.append(tmp.verts.new((px, py, pz)))
            ring_verts.append(verts)

        def head_uv(co: Vector) -> tuple[float, float]:
            dy = co.y - center.y
            if dy > 0.025 * ry:
                return (0.04, 0.96)
            nx = (co.x - center.x) / max(1e-4, rx * 1.18)
            nz = (co.z - center.z) / max(1e-4, rz * 1.18)
            u = 0.25 + max(-0.23, min(0.23, nx * 0.22))
            v = 0.745 + max(-0.22, min(0.22, nz * 0.21))
            return (u, v)

        for ri in range(rings_n - 1):
            r0 = ring_verts[ri]
            r1 = ring_verts[ri + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                f = tmp.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
                for lp in f.loops:
                    lp[uv_l].uv = head_uv(lp.vert.co)

        fb = tmp.faces.new(list(reversed(ring_verts[0])))
        for lp in fb.loops:
            lp[uv_l].uv = (0.25, 0.54)
        ft = tmp.faces.new(ring_verts[-1])
        for lp in ft.loops:
            lp[uv_l].uv = (0.25, 0.95)

        self._merge(tmp, slot=face_slot, hex_color=skin_hex, uv_fn=head_uv, weight_fn=w_head, smooth=True)

        # Proper sculpted ears seated tightly behind jawline (with inner shade contour!)
        ear_in = lerp_hex(skin_hex, 0x8F5844, 0.30)
        for sx in (-1.0, 1.0):
            ex = center.x + sx * rx * 0.95
            ey = center.y + ry * 0.06
            ez = center.z - rz * 0.04
            self.sphere(
                0.026 * ear_size,
                (ex, ey, ez),
                skin_hex,
                scale=(0.44, 0.72, 1.18),
                rot=(0.06, sx * 0.22, sx * -0.18),
                subdiv=2,
                weight_fn=w_head,
                smooth=True,
            )
            self.sphere(
                0.015 * ear_size,
                (ex + sx * 0.004, ey - 0.003, ez - 0.002),
                ear_in,
                scale=(0.25, 0.58, 0.92),
                rot=(0.06, sx * 0.22, sx * -0.18),
                subdiv=1,
                weight_fn=w_head,
                smooth=True,
            )

    def add_sculpted_hand(
        self,
        wrist: Vector,
        hand_dir: Vector,
        side: float,
        skin_hex: int,
        scale: float = 1.0,
        weight_bone: str | None = None,
    ) -> None:
        """
        Builds a REAL sculpted stylized 5-finger storybook hand (NO canoe paddles!):
          - Broad tapered palm emerging seamlessly from wrist
          - 4 distinct naturally curved, staggered fingers (index, middle, ring, pinky!)
          - Properly angled opposable thumb with knuckle curve!
        """
        w_name = weight_bone or ("Hand.L" if side > 0 else "Hand.R")
        w = {w_name: 1.0}
        d = hand_dir.normalized()
        # Local frame: d = down-along-hand, front = -Y (thumb side!), out = normal facing away from thigh!
        front_ref = Vector((0.0, -1.0, 0.0))
        out = d.cross(front_ref).normalized()
        if out.x * side < 0.0:
            out = -out
        palm_front = out.cross(d).normalized()
        if palm_front.y > 0.0:
            palm_front = -palm_front

        # Seamless rounded palm (broad, tapered gracefully across knuckles — zero flat shelf!)
        wrist_back = wrist - d * (0.018 * scale)
        palm_base = wrist + d * (0.018 * scale)
        palm_mid = wrist + d * (0.046 * scale)
        knuckle = wrist + d * (0.072 * scale) - out * (0.004 * scale)
        knuckle_tip = wrist + d * (0.082 * scale) - out * (0.005 * scale)

        self.loft_limb(
            [
                (wrist_back, 0.022 * scale, 0.024 * scale),
                (palm_base, 0.023 * scale, 0.032 * scale),
                (palm_mid, 0.020 * scale, 0.037 * scale),
                (knuckle, 0.016 * scale, 0.036 * scale),
                (knuckle_tip, 0.010 * scale, 0.028 * scale),
            ],
            10,
            hex_color=skin_hex,
            weight_fn=w,
            smooth=True,
        )

        # 4 distinct staggered fingers with rounded knuckle roots & rounded fingertip domes!
        finger_specs = [
            (0.026, 0.056, 0.0086, 0.005),
            (0.009, 0.062, 0.0088, 0.001),
            (-0.009, 0.056, 0.0083, -0.002),
            (-0.025, 0.045, 0.0074, -0.005),
        ]
        for foff, flen, frad, spread in finger_specs:
            base = knuckle + palm_front * (foff * scale) - d * (0.012 * scale)
            mid = base + d * (flen * 0.58 * scale) + palm_front * (spread * 0.5 * scale) - out * (0.006 * scale)
            tip = mid + d * (flen * 0.48 * scale) + palm_front * (spread * 0.4 * scale) - out * (0.015 * scale)
            tip_cap = tip + d * (frad * 0.5 * scale)
            self.loft_limb(
                [
                    (base, frad * 1.06 * scale, frad * 1.06 * scale),
                    (mid, frad * 0.90 * scale, frad * 0.90 * scale),
                    (tip, frad * 0.72 * scale, frad * 0.72 * scale),
                    (tip_cap, frad * 0.34 * scale, frad * 0.34 * scale),
                ],
                7,
                hex_color=skin_hex,
                weight_fn=w,
                smooth=True,
            )

        # Opposable rounded thumb with smooth thenar root & rounded dome tip!
        tb_root = wrist + d * (0.014 * scale) + palm_front * (0.022 * scale)
        tb = wrist + d * (0.028 * scale) + palm_front * (0.032 * scale)
        tm = tb + d * (0.030 * scale) + palm_front * (0.020 * scale) - out * (0.004 * scale)
        tt = tm + d * (0.024 * scale) + palm_front * (0.006 * scale) - out * (0.012 * scale)
        tt_cap = tt + d * (0.005 * scale)
        self.loft_limb(
            [
                (tb_root, 0.0155 * scale, 0.0155 * scale),
                (tb, 0.0130 * scale, 0.0130 * scale),
                (tm, 0.0108 * scale, 0.0108 * scale),
                (tt, 0.0082 * scale, 0.0082 * scale),
                (tt_cap, 0.0040 * scale, 0.0040 * scale),
            ],
            7,
            hex_color=skin_hex,
            weight_fn=w,
            smooth=True,
        )

    def add_sculpted_boot(
        self,
        hip_x: float,
        ankle_y: float,
        ankle_z: float,
        boot_hex: int,
        sole_hex: int,
        side: str,
        *,
        height: float = 0.145,
        width: float = 0.056,
        toe_len: float = 0.165,
        cuff_hex: int | None = None,
        lace_hex: int | None = None,
        weight_override: dict[str, float] | None = None,
    ) -> None:
        """Builds a grounded chunky rounded stylized boot whose sole rests strictly at Z = 0.00!"""
        shin_b = f"Shin.{side}"
        foot_b = f"Foot.{side}"
        toe_b = f"Toe.{side}"

        def w_boot(co: Vector) -> dict[str, float]:
            if weight_override:
                return weight_override
            if co.z > ankle_z + 0.03:
                return {shin_b: 0.90, foot_b: 0.10}
            toe_t = smoothstep(ankle_y - toe_len * 0.35, ankle_y - toe_len * 0.85, co.y)
            return {foot_b: 1.0 - toe_t, toe_b: toe_t}

        self.loft_z(
            [
                (0.036, ankle_y - 0.01, width * 1.02, width * 1.15, 1.14),
                (ankle_z, ankle_y, width * 0.94, width * 1.02, 1.04),
                (height * 0.88, ankle_y, width * 1.00, width * 1.04, 1.0),
                (height, ankle_y, width * 1.08, width * 1.10, 1.0),
            ],
            12,
            cx=hip_x,
            hex_color=boot_hex,
            weight_fn=w_boot,
            smooth=True,
        )
        if cuff_hex is not None:
            self.torus(width * 1.04, 0.013, 12, 6, (hip_x, ankle_y, height - 0.005), cuff_hex, weight_fn={shin_b: 1.0}, smooth=True)

        # Rounded vamp & bulbous cozy storybook toe box
        boot_pts = [
            (Vector((hip_x, ankle_y + width * 0.88, 0.052)), width * 0.90, 0.036),
            (Vector((hip_x, ankle_y - 0.018, 0.058)), width * 1.04, 0.045),
            (Vector((hip_x, ankle_y - toe_len * 0.56, 0.050)), width * 1.06, 0.039),
            (Vector((hip_x, ankle_y - toe_len * 0.92, 0.040)), width * 0.84, 0.027),
        ]
        self.loft_limb(boot_pts, 12, hex_color=boot_hex, weight_fn=w_boot, smooth=True)

        # Rounded dark treaded sole + subtle heel step (bottom at Z = 0.00!)
        sole_len = toe_len + width * 1.1
        sole_cy = ankle_y - (toe_len - width * 0.88) * 0.5
        self.box(
            (width * 2.18, sole_len, 0.032),
            (hip_x, sole_cy, 0.016),
            sole_hex,
            bevel=0.010,
            weight_fn=w_boot,
            smooth=True,
        )
        self.box(
            (width * 2.08, width * 1.32, 0.036),
            (hip_x, ankle_y + width * 0.25, 0.018),
            sole_hex,
            bevel=0.008,
            weight_fn={foot_b: 1.0},
            smooth=True,
        )

        if lace_hex is not None:
            for i in range(3):
                ly = ankle_y - 0.042 - i * 0.020
                lz = 0.098 - i * 0.012
                self.box((width * 0.94, 0.009, 0.008), (hip_x, ly, lz), lace_hex, bevel=0.002, weight_fn=w_boot, smooth=True)

    def add_crossbody_bag(
        self,
        *,
        hip_z: float,
        hip_x_pos: float,
        chest_z: float,
        shoulder_x_neg: float,
        torso_ry: float,
        bag_hex: int,
        strap_hex: int,
        buckle_hex: int,
        bag_size: tuple[float, float, float] = (0.095, 0.22, 0.22),
    ) -> None:
        bw, bd, bh = bag_size
        bx = hip_x_pos + bw * 0.44
        bz = hip_z - 0.04
        self.box((bw, bd, bh), (bx, 0.0, bz), bag_hex, rot=(0.0, -0.08, 0.0), bevel=0.018, weight_fn={"Hips": 1.0}, smooth=True)
        self.box(
            (bw * 0.36, bd * 1.04, bh * 0.56),
            (bx + bw * 0.40, 0.0, bz + bh * 0.24),
            bag_hex,
            rot=(0.0, -0.08, 0.0),
            bevel=0.012,
            weight_fn={"Hips": 1.0},
            smooth=True,
        )
        self.box((0.022, 0.036, bh * 0.62), (bx + bw * 0.54, -0.01, bz + 0.02), strap_hex, rot=(0.0, -0.08, 0.0), weight_fn={"Hips": 1.0}, smooth=True)
        self.box((0.028, 0.046, 0.042), (bx + bw * 0.55, -0.01, bz - 0.01), buckle_hex, slot="metal", weight_fn={"Hips": 1.0})

        def w_strap(co: Vector) -> dict[str, float]:
            t_sp = smoothstep(hip_z + 0.02, chest_z, co.z)
            if t_sp < 0.5:
                k = t_sp * 2.0
                return {"Hips": 1.0 - k, "Spine": k}
            k = (t_sp - 0.5) * 2.0
            return {"Spine": 1.0 - k, "Chest": k}

        pts_front = [
            (Vector((shoulder_x_neg, -0.035, chest_z + 0.072)), 0.018, 0.008),
            (Vector((shoulder_x_neg * 0.48, -torso_ry * 1.02, chest_z - 0.05)), 0.018, 0.008),
            (Vector((0.04, -torso_ry * 1.08, (chest_z + hip_z) * 0.52)), 0.018, 0.008),
            (Vector((hip_x_pos * 0.85, -torso_ry * 0.80, hip_z + 0.09)), 0.018, 0.008),
            (Vector((bx, -bd * 0.42, bz + bh * 0.42)), 0.018, 0.008),
        ]
        self.loft_limb(pts_front, 6, hex_color=strap_hex, weight_fn=w_strap, smooth=True)

        pts_back = [
            (Vector((shoulder_x_neg, 0.025, chest_z + 0.070)), 0.018, 0.008),
            (Vector((shoulder_x_neg * 0.45, torso_ry * 0.90, chest_z - 0.05)), 0.018, 0.008),
            (Vector((0.04, torso_ry * 0.96, (chest_z + hip_z) * 0.52)), 0.018, 0.008),
            (Vector((hip_x_pos * 0.85, torso_ry * 0.74, hip_z + 0.09)), 0.018, 0.008),
            (Vector((bx, bd * 0.40, bz + bh * 0.42)), 0.018, 0.008),
        ]
        self.loft_limb(pts_back, 6, hex_color=strap_hex, weight_fn=w_strap, smooth=True)

        self.box(
            (0.044, 0.024, 0.048),
            (shoulder_x_neg * 0.36, -torso_ry * 1.08, chest_z - 0.09),
            buckle_hex,
            rot=(0.0, -0.58, 0.0),
            slot="metal",
            weight_fn={"Chest": 1.0},
        )

    def finalize_skinned_mesh(self, arm_obj: bpy.types.Object, ground_to_zero: bool = True) -> bpy.types.Object:
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)

        if ground_to_zero and len(self.bm.verts) > 0:
            min_z = min(v.co.z for v in self.bm.verts)
            if abs(min_z) > 1e-5:
                for v in self.bm.verts:
                    v.co.z -= min_z
                bpy.context.view_layer.objects.active = arm_obj
                bpy.ops.object.mode_set(mode="EDIT")
                for b in arm_obj.data.edit_bones:
                    if b.name != "Root":
                        b.head.z -= min_z
                        b.tail.z -= min_z
                bpy.ops.object.mode_set(mode="OBJECT")

        used_slots = sorted({f.material_index for f in self.bm.faces})
        remap = {old_i: new_i for new_i, old_i in enumerate(used_slots)}
        for f in self.bm.faces:
            f.material_index = remap[f.material_index]
        mats_to_add = [self.materials[i] for i in used_slots]

        mesh = bpy.data.meshes.new(f"{self.name}_Mesh")
        obj = bpy.data.objects.new(f"{self.name}_Body", mesh)
        bpy.context.collection.objects.link(obj)

        for bn in BONE_ORDER:
            obj.vertex_groups.new(name=bn)

        self.bm.to_mesh(mesh)
        self.bm.free()

        if "Col" in mesh.color_attributes:
            mesh.color_attributes.active_color = mesh.color_attributes["Col"]
            mesh.color_attributes.render_color_index = list(mesh.color_attributes.keys()).index("Col")

        for mat in mats_to_add:
            mesh.materials.append(mat)

        obj.parent = arm_obj
        obj.matrix_parent_inverse = Matrix.Identity(4)
        mod = obj.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm_obj
        mod.use_vertex_groups = True

        return obj


# ─────────────────────────────────────────────────────────────────────────────
# Procedural Animation Baker (Blender 5.3.1 NLA Tracks -> Named glTF Clips!)
# ─────────────────────────────────────────────────────────────────────────────

def _reset_pose(arm_obj: bpy.types.Object) -> None:
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def _set_clip_interpolation(action: bpy.types.Action, interpolation: str = "LINEAR") -> None:
    fcurves = []
    if hasattr(action, "fcurves") and len(action.fcurves) > 0:
        fcurves = list(action.fcurves)
    elif hasattr(action, "layers"):
        for layer in action.layers:
            for strip in getattr(layer, "strips", []):
                for cb_bag in getattr(strip, "channelbags", []):
                    fcurves.extend(getattr(cb_bag, "fcurves", []))
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = interpolation


def _bake_clip(
    arm_obj: bpy.types.Object,
    clip_name: str,
    frame_count: int,
    pose_fn: Callable[[float, dict[str, bpy.types.PoseBone]], None],
    fps: int = 30,
) -> None:
    bpy.context.scene.render.fps = fps
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()

    action = bpy.data.actions.new(name=f"{arm_obj.name}_{clip_name}")
    arm_obj.animation_data.action = action
    pbones = arm_obj.pose.bones

    sample_frames = list(range(1, frame_count, 2))
    if sample_frames[-1] != frame_count:
        sample_frames.append(frame_count)

    for fr in sample_frames:
        t = (fr - 1) / max(1, frame_count - 1)
        _reset_pose(arm_obj)
        pose_fn(t, pbones)
        for pb in pbones:
            if pb.name == "Root":
                continue
            pb.keyframe_insert(data_path="rotation_euler", frame=fr)
            if pb.name == "Hips":
                pb.keyframe_insert(data_path="location", frame=fr)

    _set_clip_interpolation(action, "LINEAR")
    _reset_pose(arm_obj)

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, action)
    strip.name = clip_name
    arm_obj.animation_data.action = None


def bake_npc_animations(arm_obj: bpy.types.Object, p: RigProportions) -> None:
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    def rot_local_world(pb: bpy.types.PoseBone, rx_pitch_fwd: float = 0.0, ry_roll: float = 0.0, rz_yaw: float = 0.0) -> None:
        rest_mat = pb.bone.matrix_local.to_3x3()
        world_q = Euler((rx_pitch_fwd, ry_roll, rz_yaw), "XYZ").to_quaternion()
        local_q = rest_mat.inverted() @ world_q.to_matrix() @ rest_mat
        pb.rotation_euler = local_q.to_euler("XYZ")

    def shift_hips(pb: bpy.types.PoseBone, dy_back: float = 0.0, dz_up: float = 0.0, dx_left: float = 0.0) -> None:
        rest_mat = pb.bone.matrix_local.to_3x3()
        pb.location = rest_mat.inverted() @ Vector((dx_left, dy_back, dz_up))

    hunch = p.hunch

    def pose_idle(t: float, pb: dict[str, bpy.types.PoseBone]) -> None:
        ph = t * math.pi * 2.0
        breath = math.sin(ph)
        sway = math.sin(ph) * 0.018
        bob = (math.sin(ph) * 0.010) + p.float_bob * math.sin(ph)
        shift_hips(pb["Hips"], dz_up=bob, dx_left=sway * 0.35)
        rot_local_world(pb["Hips"], ry_roll=sway * 0.5)
        rot_local_world(pb["Spine"], rx_pitch_fwd=hunch * 0.45 + 0.015 * breath, ry_roll=-sway * 0.3)
        rot_local_world(pb["Chest"], rx_pitch_fwd=hunch * 0.45 + 0.025 * breath)
        rot_local_world(pb["Neck"], rx_pitch_fwd=-hunch * 0.42)
        rot_local_world(pb["Head"], rx_pitch_fwd=-hunch * 0.36 - 0.03 * math.sin(ph * 0.5 + 0.4), rz_yaw=0.065 * math.sin(ph))

        for sx, side in ((1.0, "L"), (-1.0, "R")):
            rot_local_world(pb[f"UpperArm.{side}"], ry_roll=sx * (0.04 + 0.022 * breath), rx_pitch_fwd=-0.04)
            rot_local_world(pb[f"Forearm.{side}"], rx_pitch_fwd=-0.16)

    def pose_walk(t: float, pb: dict[str, bpy.types.PoseBone]) -> None:
        ph = t * math.pi * 2.0
        s = math.sin(ph)
        c = math.cos(ph)
        bob = -abs(s) * p.walk_bob + p.float_bob * 0.5 * s
        shift_hips(pb["Hips"], dz_up=bob + p.float_bob * 0.4)
        rot_local_world(pb["Hips"], rz_yaw=-s * 0.11, ry_roll=s * 0.05)
        rot_local_world(pb["Spine"], rx_pitch_fwd=hunch * 0.50 + 0.05, rz_yaw=s * 0.10)
        rot_local_world(pb["Chest"], rx_pitch_fwd=hunch * 0.45 + 0.04, rz_yaw=s * 0.12)
        rot_local_world(pb["Neck"], rx_pitch_fwd=-hunch * 0.45)
        rot_local_world(pb["Head"], rx_pitch_fwd=-hunch * 0.38 - 0.025 * abs(c), rz_yaw=-s * 0.05)

        amp = p.walk_stride
        for sx, side, phase in ((1.0, "L", ph), (-1.0, "R", ph + math.pi)):
            sp = math.sin(phase)
            cp = math.cos(phase)
            thigh_rx = -sp * amp
            knee_bend = max(0.0, cp) * 0.68 + max(0.0, -sp) * 0.14
            foot_rx = -thigh_rx * 0.32 - max(0.0, -cp) * 0.16
            rot_local_world(pb[f"Thigh.{side}"], rx_pitch_fwd=thigh_rx)
            rot_local_world(pb[f"Shin.{side}"], rx_pitch_fwd=knee_bend)
            rot_local_world(pb[f"Foot.{side}"], rx_pitch_fwd=foot_rx)
            arm_rx = sp * (amp * 0.78)
            elbow_rx = -(0.22 + max(0.0, -sp) * 0.34)
            rot_local_world(pb[f"UpperArm.{side}"], rx_pitch_fwd=arm_rx, ry_roll=sx * 0.04)
            rot_local_world(pb[f"Forearm.{side}"], rx_pitch_fwd=elbow_rx)

    def pose_run(t: float, pb: dict[str, bpy.types.PoseBone]) -> None:
        ph = t * math.pi * 2.0
        s = math.sin(ph)
        bob = (1.0 - abs(s)) * (p.walk_bob * 1.9) - p.walk_bob * 0.7
        shift_hips(pb["Hips"], dz_up=bob)
        rot_local_world(pb["Hips"], rx_pitch_fwd=0.10, rz_yaw=-s * 0.16, ry_roll=s * 0.06)
        rot_local_world(pb["Spine"], rx_pitch_fwd=hunch * 0.45 + 0.14, rz_yaw=s * 0.14)
        rot_local_world(pb["Chest"], rx_pitch_fwd=hunch * 0.30 + 0.12, rz_yaw=s * 0.18)
        rot_local_world(pb["Neck"], rx_pitch_fwd=-0.14 - hunch * 0.35)
        rot_local_world(pb["Head"], rx_pitch_fwd=-0.12 - hunch * 0.30, rz_yaw=-s * 0.06)

        amp = p.walk_stride * 1.50
        for sx, side, phase in ((1.0, "L", ph), (-1.0, "R", ph + math.pi)):
            sp = math.sin(phase)
            cp = math.cos(phase)
            rot_local_world(pb[f"Thigh.{side}"], rx_pitch_fwd=-sp * amp - 0.10)
            knee_bend = max(0.0, cp) * 1.12 + max(0.0, -sp) * 0.38
            rot_local_world(pb[f"Shin.{side}"], rx_pitch_fwd=knee_bend)
            rot_local_world(pb[f"Foot.{side}"], rx_pitch_fwd=sp * 0.25)
            rot_local_world(pb[f"UpperArm.{side}"], rx_pitch_fwd=sp * amp * 0.75, ry_roll=sx * 0.06)
            rot_local_world(pb[f"Forearm.{side}"], rx_pitch_fwd=-1.05)

    def pose_jump(t: float, pb: dict[str, bpy.types.PoseBone]) -> None:
        if t < 0.22:
            k = smoothstep(0.0, 0.22, t)
            shift_hips(pb["Hips"], dz_up=-0.10 * k)
            rot_local_world(pb["Spine"], rx_pitch_fwd=0.22 * k + hunch * 0.4)
            rot_local_world(pb["Head"], rx_pitch_fwd=-0.18 * k - hunch * 0.35)
            for sx, side in ((1.0, "L"), (-1.0, "R")):
                rot_local_world(pb[f"Thigh.{side}"], rx_pitch_fwd=-0.45 * k)
                rot_local_world(pb[f"Shin.{side}"], rx_pitch_fwd=0.82 * k)
                rot_local_world(pb[f"Foot.{side}"], rx_pitch_fwd=-0.35 * k)
                rot_local_world(pb[f"UpperArm.{side}"], rx_pitch_fwd=0.45 * k, ry_roll=sx * 0.08)
        elif t < 0.75:
            u = (t - 0.22) / 0.53
            arc = math.sin(u * math.pi)
            shift_hips(pb["Hips"], dz_up=0.28 * arc)
            rot_local_world(pb["Spine"], rx_pitch_fwd=-0.06 * arc + hunch * 0.3)
            rot_local_world(pb["Head"], rx_pitch_fwd=0.06 * arc - hunch * 0.3)
            for sx, side in ((1.0, "L"), (-1.0, "R")):
                off = 0.25 if side == "L" else -0.05
                rot_local_world(pb[f"Thigh.{side}"], rx_pitch_fwd=-(0.45 + off) * arc)
                rot_local_world(pb[f"Shin.{side}"], rx_pitch_fwd=(0.72 + off * 0.4) * arc)
                rot_local_world(pb[f"Foot.{side}"], rx_pitch_fwd=0.28 * arc)
                rot_local_world(pb[f"UpperArm.{side}"], rx_pitch_fwd=-1.25 * arc, ry_roll=sx * 0.26 * arc)
                rot_local_world(pb[f"Forearm.{side}"], rx_pitch_fwd=-0.35 * arc)
        else:
            k = 1.0 - smoothstep(0.75, 1.0, t)
            shift_hips(pb["Hips"], dz_up=-0.09 * k)
            rot_local_world(pb["Spine"], rx_pitch_fwd=0.18 * k + hunch * 0.4)
            rot_local_world(pb["Head"], rx_pitch_fwd=-0.14 * k - hunch * 0.35)
            for sx, side in ((1.0, "L"), (-1.0, "R")):
                rot_local_world(pb[f"Thigh.{side}"], rx_pitch_fwd=-0.40 * k)
                rot_local_world(pb[f"Shin.{side}"], rx_pitch_fwd=0.75 * k)
                rot_local_world(pb[f"Foot.{side}"], rx_pitch_fwd=-0.30 * k)
                rot_local_world(pb[f"UpperArm.{side}"], rx_pitch_fwd=-0.35 * k, ry_roll=sx * 0.12 * k)

    def pose_talk(t: float, pb: dict[str, bpy.types.PoseBone]) -> None:
        ph = t * math.pi * 2.0
        g = math.sin(ph)
        g2 = math.sin(ph * 2.0 + 0.5)
        shift_hips(pb["Hips"], dz_up=p.float_bob * g * 0.7)
        rot_local_world(pb["Spine"], rx_pitch_fwd=hunch * 0.45 + 0.03 * g, rz_yaw=0.05 * g)
        rot_local_world(pb["Chest"], rx_pitch_fwd=hunch * 0.45, rz_yaw=0.08 * g)
        rot_local_world(pb["Head"], rx_pitch_fwd=-hunch * 0.35 + 0.08 * g2, rz_yaw=0.12 * math.sin(ph))
        rot_local_world(pb["UpperArm.R"], rx_pitch_fwd=-0.45 - 0.18 * g, ry_roll=-0.10)
        rot_local_world(pb["Forearm.R"], rx_pitch_fwd=-0.72 - 0.22 * g2, rz_yaw=0.18)
        rot_local_world(pb["UpperArm.L"], rx_pitch_fwd=-0.22 + 0.10 * g, ry_roll=0.06)
        rot_local_world(pb["Forearm.L"], rx_pitch_fwd=-0.38)

    _bake_clip(arm_obj, "Idle", 72, pose_idle, 30)
    _bake_clip(arm_obj, "Walk", 30, pose_walk, 30)
    _bake_clip(arm_obj, "Run", 20, pose_run, 30)
    _bake_clip(arm_obj, "Jump", 30, pose_jump, 30)
    _bake_clip(arm_obj, "Talk", 60, pose_talk, 30)

    bpy.ops.object.mode_set(mode="OBJECT")


# ─────────────────────────────────────────────────────────────────────────────
# Export & Binary GLB Auditor
# ─────────────────────────────────────────────────────────────────────────────

def export_npc_glb(arm_obj: bpy.types.Object, mesh_obj: bpy.types.Object, out_glb_path: str) -> dict:
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    os.makedirs(os.path.dirname(out_glb_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=True,
        export_materials="EXPORT",
        export_skins=True,
        export_all_influences=False,
        export_def_bones=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_optimize_animation_size=True,
        export_force_sampling=True,
        use_selection=True,
    )

    stats = audit_glb(out_glb_path)
    print(f"EXPORTED {os.path.basename(out_glb_path)} -> {json.dumps(stats)}")
    return stats


def audit_glb(glb_path: str) -> dict:
    with open(glb_path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "Not a GLB"
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    assert chunk_type == 0x4E4F534A
    gltf = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))

    accessors = gltf.get("accessors", [])
    tris = 0
    verts = 0
    draw_calls = 0
    min_y = 1e9
    max_y = -1e9
    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            draw_calls += 1
            if "indices" in prim:
                tris += accessors[prim["indices"]]["count"] // 3
            pos_acc = accessors[prim["attributes"]["POSITION"]]
            verts += pos_acc["count"]
            if "min" in pos_acc and "max" in pos_acc:
                min_y = min(min_y, pos_acc["min"][1])
                max_y = max(max_y, pos_acc["max"][1])

    skins = gltf.get("skins", [])
    joints = len(skins[0]["joints"]) if skins else 0
    anims = [a.get("name", "") for a in gltf.get("animations", [])]
    return {
        "bytes": len(data),
        "tris": tris,
        "verts": verts,
        "drawCalls": draw_calls,
        "materials": len(gltf.get("materials", [])),
        "textures": len(gltf.get("textures", [])),
        "joints": joints,
        "animations": anims,
        "minY": round(min_y, 3),
        "maxY": round(max_y, 3),
        "height": round(max_y - min_y, 3),
    }


# ─────────────────────────────────────────────────────────────────────────────
# High-Res Multi-View Verification Renderer (includes Hand & 3/4 Face Close-Ups!)
# ─────────────────────────────────────────────────────────────────────────────

def render_verification_sheet(
    arm_obj: bpy.types.Object,
    mesh_obj: bpy.types.Object,
    out_dir: str,
    tag: str,
    height: float,
    head_z: float,
    hand_pos: tuple[float, float, float] | None = None,
    *,
    dark_bg: bool = False,
) -> list[str]:
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 1
    scene.cycles.transparent_max_bounces = 6
    scene.render.resolution_x = 480
    scene.render.resolution_y = 600
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"

    world = bpy.data.worlds.new(f"{tag}_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.06, 0.09, 1.0) if dark_bg else (0.78, 0.81, 0.85, 1.0)
        bg.inputs["Strength"].default_value = 0.65 if dark_bg else 0.90

    def add_light(ltype: str, loc: tuple[float, float, float], rot: tuple[float, float, float], energy: float, color: tuple[float, float, float]) -> bpy.types.Object:
        ldata = bpy.data.lights.new(f"{tag}_{ltype}", type=ltype)
        ldata.energy = energy
        ldata.color = color
        if ltype == "AREA":
            ldata.size = 2.6
        lobj = bpy.data.objects.new(f"{tag}_{ltype}", ldata)
        lobj.location = loc
        lobj.rotation_euler = rot
        scene.collection.objects.link(lobj)
        return lobj

    lights = [
        add_light("SUN", (3.0, -4.0, 5.0), (0.85, 0.15, 0.55), 2.2, (1.0, 0.96, 0.90)),
        add_light("AREA", (-2.6, -2.2, 2.2), (1.15, 0.0, -0.78), 70.0, (0.86, 0.93, 1.0)),
        add_light("AREA", (0.5, 2.8, 2.0), (1.15, 0.0, 3.0), 48.0, (0.88, 0.94, 1.0)),
    ]

    bm_g = bmesh.new()
    bmesh.ops.create_circle(bm_g, cap_ends=True, radius=1.2, segments=24)
    gmesh = bpy.data.meshes.new(f"{tag}_Ground")
    bm_g.to_mesh(gmesh)
    bm_g.free()
    gmat = bpy.data.materials.new(f"{tag}_GMat")
    gmat.use_nodes = True
    bsdf = gmat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.06, 0.09, 0.13, 1.0) if dark_bg else (0.64, 0.67, 0.72, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.95
    gmesh.materials.append(gmat)
    gobj = bpy.data.objects.new(f"{tag}_Ground", gmesh)
    gobj.location = (0.0, 0.0, -0.002)
    scene.collection.objects.link(gobj)

    cam_data = bpy.data.cameras.new(f"{tag}_Cam")
    cam_data.lens = 52.0
    cam_obj = bpy.data.objects.new(f"{tag}_Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def look_at(cam_pos: Vector, target: Vector) -> None:
        cam_obj.location = cam_pos
        direction = (target - cam_pos).normalized()
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    def clear_nla_mute(active_name: str | None) -> None:
        if arm_obj.animation_data:
            for tr in arm_obj.animation_data.nla_tracks:
                tr.mute = tr.name != active_name

    dist = max(2.2, height * 2.02)
    mid_z = height * 0.52
    views: list[tuple[str, Vector, Vector, str | None, int]] = [
        ("front", Vector((0.0, -dist, mid_z + 0.05)), Vector((0.0, 0.0, mid_z)), None, 1),
        ("back", Vector((0.0, dist, mid_z + 0.05)), Vector((0.0, 0.0, mid_z)), None, 1),
        ("face", Vector((0.06, -0.82, head_z + 0.02)), Vector((0.0, -0.06, head_z - 0.01)), None, 1),
        ("face34", Vector((-0.52, -0.68, head_z + 0.03)), Vector((0.0, -0.05, head_z - 0.01)), None, 1),
        ("faceside", Vector((-0.82, -0.04, head_z + 0.01)), Vector((0.0, -0.04, head_z - 0.02)), None, 1),
        ("walk", Vector((-dist * 0.72, -dist * 0.76, mid_z + 0.12)), Vector((0.0, 0.0, mid_z)), "Walk", 8),
    ]
    if hand_pos is not None:
        hp = Vector(hand_pos)
        views.append(("hand", hp + Vector((0.28, -0.36, 0.08)), hp, None, 1))

    saved: list[str] = []
    for vname, cpos, tgt, clip, frame in views:
        clear_nla_mute(clip)
        if clip is None:
            _reset_pose(arm_obj)
        scene.frame_set(frame)
        look_at(cpos, tgt)
        out_path = os.path.join(out_dir, f"{tag}_{vname}.png")
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        saved.append(out_path)

    if arm_obj.animation_data:
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = False
    for obj in [cam_obj, gobj, *lights]:
        bpy.data.objects.remove(obj, do_unlink=True)

    return saved
