"""
Upgraded v2 builders for ALL 4 Batch 7 Hollowmere Island NPC GLBs:
  - 1024x1024 painterly stylized faces (NO doll eggs, NO sticker eyes!)
  - Integrated sculpted head/brow/eye-socket/nose/chin anatomy
  - Real 5-finger stylized hands emerging seamlessly from hollow cuffed sleeves
  - Seamless shoulder-to-elbow-to-wrist arms with natural slight elbow bend
  - Clean curved front-only apron shell (Baker), 8-panel cap (Boy), ribbed watch
    cap & layered beard/open turtleneck coat (Ferryman), translucent glass
    spectacles with visible glowing eyes & draped hood (Keeper Ghost)
  - 21-deform-bone Armature + 5 baked looping clips (Idle, Walk, Run, Jump, Talk)

Usage:
  blender --background --python tools/blender/build_batch7_npcs.py
  blender --background --python tools/blender/build_batch7_npcs.py -- --only baker,boy
"""

from __future__ import annotations

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import npc_rig_lib as nr

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"
TEX_DIR = os.path.join(SCRIPT_DIR, "_npc_tex")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "_npc_preview")


def _reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _arm_weight_fn(shoulder_pt: Vector, elbow_pt: Vector, wrist_pt: Vector, side: str):
    u_vec = elbow_pt - shoulder_pt
    u_len = max(1e-4, u_vec.length)
    u_dir = u_vec / u_len
    f_vec = wrist_pt - elbow_pt
    f_len = max(1e-4, f_vec.length)
    f_dir = f_vec / f_len
    sh_b, ua_b, fa_b, ha_b = f"Shoulder.{side}", f"UpperArm.{side}", f"Forearm.{side}", f"Hand.{side}"

    def fn(co: Vector) -> dict[str, float]:
        proj_u = (co - shoulder_pt).dot(u_dir)
        if proj_u < u_len * 0.14:
            k = nr.smoothstep(-0.04, u_len * 0.18, proj_u)
            return {sh_b: 1.0 - k, ua_b: k}
        if proj_u < u_len * 0.84:
            return {ua_b: 1.0}
        proj_f = (co - elbow_pt).dot(f_dir)
        if proj_f < f_len * 0.18:
            k = nr.smoothstep(-f_len * 0.14, f_len * 0.18, proj_f)
            return {ua_b: 1.0 - k, fa_b: k}
        if proj_f < f_len * 0.86:
            return {fa_b: 1.0}
        k = nr.smoothstep(f_len * 0.84, f_len * 1.04, proj_f)
        return {fa_b: 1.0 - k, ha_b: k}

    return fn


def _torso_weight_fn(hips_z: float, spine_z: float, chest_z: float, neck_z: float):
    def fn(co: Vector) -> dict[str, float]:
        z = co.z
        if z <= hips_z + 0.03:
            return {"Hips": 1.0}
        if z < spine_z:
            k = nr.smoothstep(hips_z + 0.03, spine_z, z)
            return {"Hips": 1.0 - k, "Spine": k}
        if z < chest_z:
            k = nr.smoothstep(spine_z, chest_z, z)
            return {"Spine": 1.0 - k, "Chest": k}
        if z < neck_z - 0.02:
            return {"Chest": 1.0}
        k = nr.smoothstep(neck_z - 0.02, neck_z + 0.05, z)
        return {"Chest": 1.0 - k, "Neck": k}

    return fn


def _skirt_or_coat_weight_fn(hips_z: float, hem_z: float, knee_z: float, leg_follow: float = 0.60):
    def fn(co: Vector) -> dict[str, float]:
        if co.z >= hips_z + 0.02:
            k = nr.smoothstep(hips_z + 0.02, hips_z + 0.18, co.z)
            return {"Hips": 1.0 - k, "Spine": k}
        down_t = nr.smoothstep(hips_z, hem_z, co.z)
        side_l = nr.smoothstep(-0.07, 0.07, co.x)
        lw = side_l * down_t * leg_follow
        rw = (1.0 - side_l) * down_t * leg_follow
        shin_t = nr.smoothstep(knee_z + 0.06, hem_z, co.z) * 0.24 if hem_z < knee_z + 0.05 else 0.0
        hw = max(0.05, 1.0 - lw - rw)
        return {
            "Hips": hw,
            "Thigh.L": lw * (1.0 - shin_t),
            "Shin.L": lw * shin_t,
            "Thigh.R": rw * (1.0 - shin_t),
            "Shin.R": rw * shin_t,
        }

    return fn


def _leg_weight_fn(hips_z: float, knee_z: float, ankle_z: float, side: str):
    th_b, sh_b, ft_b = f"Thigh.{side}", f"Shin.{side}", f"Foot.{side}"

    def fn(co: Vector) -> dict[str, float]:
        if co.z > hips_z - 0.02:
            k = nr.smoothstep(hips_z - 0.02, hips_z + 0.05, co.z)
            return {th_b: 1.0 - k * 0.45, "Hips": k * 0.45}
        if co.z > knee_z + 0.04:
            return {th_b: 1.0}
        if co.z > knee_z - 0.04:
            k = nr.smoothstep(knee_z + 0.04, knee_z - 0.04, co.z)
            return {th_b: 1.0 - k, sh_b: k}
        if co.z > ankle_z + 0.025:
            return {sh_b: 1.0}
        k = nr.smoothstep(ankle_z + 0.025, ankle_z - 0.015, co.z)
        return {sh_b: 1.0 - k, ft_b: k}

    return fn


# ═════════════════════════════════════════════════════════════════════════════
# 1. CHAR_BAKER — Warm Village Baker (1.65 m tall, <= 6500 tris)
# ═════════════════════════════════════════════════════════════════════════════

def _paint_baker_atlas(path: str) -> None:
    c = nr.AtlasCanvas(1024, fill_hex=0xE5B896)
    nr.paint_storybook_face_quadrant(
        c,
        skin_hex=0xE5B896,
        blush_hex=0xCE7E6C,
        iris_hex=0x523422,
        pupil_hex=0x1B120C,
        brow_hex=0x3E2E26,
        lip_hex=0xB46B5C,
        eye_scale=(0.94, 0.90),
        eye_sep=0.078,
        eye_v=0.744,
        brow_arch=0.016,
        brow_tilt=0.004,
        brow_v=0.806,
        brow_thick=0.0085,
        mouth_v=0.638,
        mouth_w=0.048,
        smile=0.011,
        lip_fullness=1.05,
        add_smile_lines=True,
        blush_alpha=0.28,
        eyelid_shade=0.20,
    )
    # Top-right: rust terracotta apron with organic dusted flour marks
    c.fill_rect_uv(0.5, 0.5, 1.0, 1.0, 0xBE6246, 1.0)
    c.fill_rect_uv(0.5, 0.50, 1.0, 0.54, 0x944630, 0.45)
    c.ellipse_uv(0.75, 0.78, 0.20, 0.14, 0xD1765A, alpha=0.28, soft=0.95)
    flour_spots = [
        (0.62, 0.66, 0.085, 0.055, 0.34),
        (0.68, 0.61, 0.055, 0.045, 0.28),
        (0.84, 0.67, 0.068, 0.075, 0.30),
        (0.61, 0.80, 0.045, 0.036, 0.24),
        (0.83, 0.82, 0.055, 0.038, 0.26),
        (0.74, 0.56, 0.052, 0.028, 0.25),
    ]
    for fu, fv, rx, ry, al in flour_spots:
        c.ellipse_uv(fu, fv, rx, ry, 0xF3EAE0, alpha=al, soft=0.96)
    c.capsule_uv(0.52, 0.515, 0.98, 0.515, 0.0028, 0xE7C6AA, alpha=0.45, soft=0.0018)

    # Bottom-left: lined cream spiral notepad page
    c.fill_rect_uv(0.0, 0.0, 0.5, 0.5, 0xEDE3CF, 1.0)
    c.fill_rect_uv(0.0, 0.0, 0.5, 0.07, 0xCEBDA2, 0.50)
    for i in range(6):
        lv = 0.39 - i * 0.052
        c.capsule_uv(0.06, lv, 0.43 - (i % 3) * 0.06, lv, 0.0032, 0x6D5B4B, alpha=0.60, soft=0.0018)
    c.ellipse_uv(0.40, 0.14, 0.09, 0.07, 0xC6A27C, alpha=0.30, soft=0.92)

    # Bottom-right: warm olive skirt fabric
    c.fill_rect_uv(0.5, 0.0, 1.0, 0.5, 0x6D5D4C, 1.0)
    c.save(path)


def build_baker(do_render: bool = True) -> dict:
    _reset_scene()
    atlas = os.path.join(TEX_DIR, "baker_atlas.png")
    _paint_baker_atlas(atlas)

    p = nr.RigProportions(
        hips_z=0.78,
        spine_z=0.92,
        chest_z=1.10,
        neck_z=1.22,
        head_z=1.28,
        head_top_z=1.60,
        shoulder_x=0.10,
        shoulder_z=1.17,
        upper_arm_x=0.22,
        upper_arm_z=1.135,
        elbow_x=0.35,
        elbow_y=0.015,
        elbow_z=0.96,
        wrist_x=0.43,
        wrist_y=-0.020,
        wrist_z=0.79,
        hand_tip_x=0.48,
        hand_tip_z=0.68,
        hip_x=0.105,
        knee_z=0.44,
        ankle_z=0.11,
        toe_z=0.025,
        toe_y=-0.105,
        toe_tip_y=-0.155,
        walk_stride=0.38,
        walk_bob=0.026,
    )
    arm_obj = nr.create_humanoid_armature("CHAR_BAKER", p)
    cb = nr.CharacterBuilder("CHAR_BAKER", atlas, roughness=0.80, tex_roughness=0.70)

    SKIN = 0xE5B896
    HAIR = 0x3D302A
    HAIR_DARK = 0x2B211D
    SHIRT = 0xEBE0C9
    APRON = 0xBE6246
    SKIRT = 0x6D5D4C
    ROPE = 0xC6A276
    SHOE = 0x5E402F
    SOLE = 0x312118
    METAL = 0x7A746C

    # ── Grounded Shoes & Bare Lower Legs ──────────────────────────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = _leg_weight_fn(p.hips_z, p.knee_z, p.ankle_z, side)
        cb.loft_z(
            [
                (0.08, 0.01, 0.044, 0.046, 1.0),
                (0.26, 0.005, 0.056, 0.058, 1.0),
                (0.45, 0.0, 0.064, 0.066, 1.0),
                (0.76, 0.0, 0.088, 0.090, 1.0),
            ],
            12,
            cx=sx * p.hip_x,
            hex_color=SKIN,
            weight_fn=lw,
            smooth=True,
        )
        cb.add_sculpted_boot(
            sx * p.hip_x,
            p.ankle_y,
            p.ankle_z,
            SHOE,
            SOLE,
            side,
            height=0.095,
            width=0.056,
            toe_len=0.148,
        )

    # ── Olive-Taupe A-Line Skirt (smoothly weighted with legs!) ───────────
    skirt_w = _skirt_or_coat_weight_fn(0.84, 0.25, p.knee_z, leg_follow=0.52)
    cb.loft_z(
        [
            (0.25, 0.01, 0.268, 0.228, 1.02),
            (0.42, 0.005, 0.252, 0.214, 1.02),
            (0.62, 0.0, 0.236, 0.198, 1.03),
            (0.82, -0.005, 0.218, 0.184, 1.05),
            (0.90, -0.005, 0.205, 0.172, 1.06),
        ],
        18,
        hex_color=SKIRT,
        weight_fn=skirt_w,
        smooth=True,
    )

    # ── Warm Cream Blouse Torso & Tapered Neck ────────────────────────────
    torso_w = _torso_weight_fn(p.hips_z, p.spine_z, p.chest_z, p.neck_z)
    cb.loft_z(
        [
            (0.86, -0.005, 0.202, 0.170, 1.06),
            (0.98, -0.012, 0.208, 0.180, 1.12),
            (1.10, -0.010, 0.218, 0.168, 1.12),
            (1.19, 0.0, 0.188, 0.132, 1.0),
            (1.23, 0.0, 0.088, 0.082, 1.0),
        ],
        18,
        hex_color=SHIRT,
        weight_fn=torso_w,
        smooth=True,
    )
    # Soft shirt collar ring + tapered neck nestling neatly under chin!
    cb.torus(0.082, 0.016, 14, 6, (0.0, -0.004, 1.226), SHIRT, weight_fn={"Chest": 0.65, "Neck": 0.35}, smooth=True)
    cb.loft_z(
        [
            (1.21, 0.012, 0.056, 0.054, 1.0),
            (1.27, 0.010, 0.050, 0.048, 1.0),
            (1.33, 0.008, 0.044, 0.042, 1.0),
        ],
        12,
        hex_color=SKIN,
        weight_fn={"Neck": 0.68, "Head": 0.32},
        smooth=True,
    )

    # ── Curved FRONT-ONLY Rust Apron Shell (ZERO back bleed!) ─────────────
    def apron_uv(co: Vector) -> tuple[float, float]:
        u = 0.75 + max(-0.22, min(0.22, co.x * 0.90))
        v = 0.52 + max(0.0, min(0.46, (co.z - 0.31) * 0.52))
        return (u, v)

    apron_w = _skirt_or_coat_weight_fn(0.84, 0.31, p.knee_z, leg_follow=0.50)
    # Front-only skirt apron panel (-pi*0.86 to -pi*0.14 centered at -Y!)
    cb.arc_shell_z(
        [
            (0.31, 0.008, 0.270, 0.236, -math.pi * 0.85, -math.pi * 0.15),
            (0.50, 0.003, 0.256, 0.226, -math.pi * 0.85, -math.pi * 0.15),
            (0.70, -0.002, 0.238, 0.212, -math.pi * 0.85, -math.pi * 0.15),
            (0.86, -0.006, 0.220, 0.198, -math.pi * 0.86, -math.pi * 0.14),
        ],
        12,
        thickness=0.014,
        slot="tex",
        hex_color=APRON,
        uv_fn=apron_uv,
        weight_fn=apron_w,
        smooth=True,
    )
    # Front-only curved chest bib (-pi*0.72 to -pi*0.28!)
    cb.arc_shell_z(
        [
            (0.86, -0.008, 0.214, 0.194, -math.pi * 0.76, -math.pi * 0.24),
            (0.99, -0.014, 0.216, 0.208, -math.pi * 0.74, -math.pi * 0.26),
            (1.11, -0.012, 0.222, 0.196, -math.pi * 0.72, -math.pi * 0.28),
            (1.18, -0.006, 0.194, 0.160, -math.pi * 0.70, -math.pi * 0.30),
        ],
        10,
        thickness=0.014,
        slot="tex",
        hex_color=APRON,
        uv_fn=apron_uv,
        weight_fn={"Spine": 0.45, "Chest": 0.55},
        smooth=True,
    )
    # Dual apron shoulder straps wrapping cleanly over shoulders around nape
    for sx in (-1.0, 1.0):
        cb.loft_limb(
            [
                (Vector((sx * 0.102, -0.158, 1.168)), 0.018, 0.009),
                (Vector((sx * 0.095, -0.055, 1.226)), 0.018, 0.009),
                (Vector((sx * 0.072, 0.058, 1.220)), 0.018, 0.009),
                (Vector((0.0, 0.098, 1.212)), 0.018, 0.009),
            ],
            6,
            hex_color=APRON,
            weight_fn={"Chest": 1.0},
            smooth=True,
        )

    # ── Hemp Rope Waist Belt + Front Knot & Back Terracotta Bow ───────────
    cb.torus(0.214, 0.015, 18, 6, (0.0, -0.006, 0.875), ROPE, scale=(1.04, 0.90, 1.0), weight_fn={"Hips": 0.65, "Spine": 0.35}, smooth=True)
    cb.sphere(0.024, (-0.095, -0.198, 0.868), ROPE, scale=(1.2, 0.9, 1.0), subdiv=1, weight_fn={"Hips": 1.0}, smooth=True)
    for dx, ex in ((-0.095, -0.120), (-0.082, -0.062)):
        cb.loft_limb(
            [
                (Vector((dx, -0.200, 0.868)), 0.010, 0.010),
                (Vector(((dx + ex) * 0.5, -0.212, 0.785)), 0.0095, 0.0095),
                (Vector((ex, -0.206, 0.720)), 0.008, 0.008),
            ],
            6,
            hex_color=ROPE,
            weight_fn={"Hips": 1.0},
            smooth=True,
        )
    # Back apron terracotta bow sash + ribbon tails
    cb.box((0.26, 0.022, 0.048), (0.0, 0.175, 0.88), APRON, bevel=0.008, weight_fn={"Hips": 0.65, "Spine": 0.35}, smooth=True)
    cb.sphere(0.024, (0.0, 0.198, 0.882), APRON, subdiv=1, weight_fn={"Hips": 1.0}, smooth=True)
    for sx in (-1.0, 1.0):
        cb.box((0.085, 0.026, 0.048), (sx * 0.056, 0.20, 0.892), APRON, rot=(0.0, sx * -0.35, 0.0), bevel=0.008, weight_fn={"Hips": 1.0}, smooth=True)
        cb.box((0.036, 0.016, 0.125), (sx * 0.042, 0.202, 0.818), APRON, rot=(0.08, sx * -0.28, 0.0), bevel=0.004, weight_fn={"Hips": 1.0}, smooth=True)

    # ── Hanging Spiral Notepad on Left Hip (+X!) ───────────────────────────
    def pad_uv(co: Vector) -> tuple[float, float]:
        u = 0.25 + max(-0.22, min(0.22, (co.y + 0.04) * 3.0))
        v = 0.25 + max(-0.22, min(0.22, (co.z - 0.74) * 2.5))
        return (u, v)

    cb.box((0.028, 0.132, 0.162), (0.228, -0.055, 0.745), 0xE8DEC8, rot=(0.06, -0.26, 0.12), slot="tex", bevel=0.004, uv_fn=pad_uv, weight_fn={"Hips": 1.0})
    for ri in range(5):
        ry = -0.104 + ri * 0.024
        cb.torus(0.014, 0.004, 8, 4, (0.212, ry, 0.824), METAL, rot=(math.pi * 0.5, 0.0, 0.12), slot="metal", weight_fn={"Hips": 1.0})

    # ── Seamless Curved Arms, Rolled Sleeves & 5-Finger Hands! ────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        in_sh = Vector((sx * 0.13, 0.0, 1.158))
        sh = Vector((sx * p.upper_arm_x, 0.0, p.upper_arm_z))
        el = Vector((sx * p.elbow_x, p.elbow_y, p.elbow_z))
        wr = Vector((sx * p.wrist_x, p.wrist_y, p.wrist_z))
        aw = _arm_weight_fn(sh, el, wr, side)
        # Continuous sloping cream sleeve flowing DIRECTLY from torso shoulder!
        cb.loft_limb(
            [
                (in_sh, 0.072, 0.076),
                (sh, 0.072, 0.072),
                (sh.lerp(el, 0.48), 0.068, 0.068),
                (sh.lerp(el, 0.85), 0.062, 0.062),
                (el, 0.072, 0.072),
                (el.lerp(wr, 0.06), 0.064, 0.064),
            ],
            12,
            hex_color=SHIRT,
            weight_fn=aw,
            smooth=True,
        )
        # Plump bare forearm emerging cleanly from inside hollow rolled sleeve cuff
        cb.loft_limb(
            [
                (el.lerp(wr, -0.06), 0.052, 0.050),
                (el.lerp(wr, 0.48), 0.044, 0.042),
                (wr, 0.033, 0.031),
            ],
            10,
            hex_color=SKIN,
            weight_fn=aw,
            smooth=True,
        )
        hand_dir = (Vector((sx * p.hand_tip_x, p.wrist_y - 0.012, p.hand_tip_z)) - wr).normalized()
        cb.add_sculpted_hand(wr, hand_dir, sx, SKIN, scale=1.02)

    # ── Sculpted Warm Face, Layered Wavy Hair & High Bun ──────────────────
    head_c = Vector((0.0, -0.015, 1.415))
    # Slightly wider, firmer chin & jaw for friendly storybook profile
    cb.add_sculpted_head(
        head_c,
        rx=0.128,
        ry=0.130,
        rz=0.142,
        skin_hex=SKIN,
        nose_len=0.022,
        nose_w=0.015,
        nose_h=0.036,
        chin_taper=0.72,
        jaw_width=0.92,
        cheek_fullness=0.095,
        ear_size=1.02,
        chin_proj=0.11,
    )

    wh = {"Head": 1.0}
    # Full smooth dark brown hair crown cradling back & sides of head
    cb.sphere(0.140, (0.0, 0.018, 1.454), HAIR, scale=(1.04, 1.04, 0.96), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.132, (0.0, 0.070, 1.388), HAIR_DARK, scale=(1.00, 0.80, 0.92), subdiv=2, weight_fn=wh, smooth=True)
    # Soft center-parted curving hair curtains sweeping gently down over temples (NO puffy forehead buns!)
    for sx in (-1.0, 1.0):
        cb.loft_limb(
            [
                (Vector((sx * 0.014, -0.074, 1.542)), 0.034, 0.026),
                (Vector((sx * 0.074, -0.072, 1.512)), 0.044, 0.030),
                (Vector((sx * 0.118, -0.032, 1.455)), 0.038, 0.036),
                (Vector((sx * 0.118, 0.028, 1.392)), 0.034, 0.034),
            ],
            8,
            hex_color=HAIR,
            weight_fn=wh,
            smooth=True,
        )
    # Wrapped hair tie + sculpted high bun at back-crown!
    cb.torus(0.060, 0.012, 12, 6, (0.0, 0.114, 1.548), HAIR_DARK, rot=(0.75, 0.0, 0.0), weight_fn=wh, smooth=True)
    cb.sphere(0.088, (0.0, 0.146, 1.572), HAIR, scale=(1.02, 0.96, 0.94), subdiv=2, weight_fn=wh, smooth=True)

    mesh_obj = cb.finalize_skinned_mesh(arm_obj, ground_to_zero=True)
    nr.bake_npc_animations(arm_obj, p)
    stats = nr.export_npc_glb(arm_obj, mesh_obj, os.path.join(OUT_DIR, "CHAR_BAKER.glb"))
    if do_render:
        nr.render_verification_sheet(arm_obj, mesh_obj, PREVIEW_DIR, "baker", 1.65, 1.42, (p.wrist_x + 0.03, p.wrist_y - 0.01, p.wrist_z - 0.05))
    return stats


# ═════════════════════════════════════════════════════════════════════════════
# 2. CHAR_BOY — Village Boy (1.30 m tall, <= 6000 tris)
# ═════════════════════════════════════════════════════════════════════════════

def _paint_boy_atlas(path: str) -> None:
    c = nr.AtlasCanvas(1024, fill_hex=0xECC3A1)
    nr.paint_storybook_face_quadrant(
        c,
        skin_hex=0xECC3A1,
        blush_hex=0xDF8E78,
        iris_hex=0x603A24,
        pupil_hex=0x1B120C,
        brow_hex=0x4E321F,
        lip_hex=0xBC7462,
        eye_scale=(1.08, 1.06),
        eye_sep=0.082,
        eye_v=0.738,
        brow_arch=0.012,
        brow_tilt=-0.002,
        brow_v=0.810,
        brow_thick=0.008,
        mouth_v=0.630,
        mouth_w=0.042,
        smile=0.005,
        lip_fullness=0.90,
        blush_alpha=0.28,
        eyelid_shade=0.16,
    )
    # Top-right: HORIZONTALLY STRIPED KNIT SWEATER
    NAVY = 0x455868
    MUSTARD = 0xBA8442
    CREAM = 0xDFD2B8
    for v0, v1, col in (
        (0.92, 1.00, NAVY),
        (0.83, 0.92, MUSTARD),
        (0.75, 0.83, NAVY),
        (0.67, 0.75, CREAM),
        (0.59, 0.67, NAVY),
        (0.53, 0.59, MUSTARD),
        (0.50, 0.53, NAVY),
    ):
        c.fill_rect_uv(0.5, v0, 1.0, v1, col, 1.0)
    for i in range(54):
        u = 0.504 + (i / 54.0) * 0.492
        c.capsule_uv(u, 0.504, u, 0.996, 0.0014, 0x263038, alpha=0.14, soft=0.0012)

    # Bottom-left: green/mustard striped sock (Right leg -X)
    c.fill_rect_uv(0.0, 0.0, 0.5, 0.5, 0x5E7A4A, 1.0)
    for sv in (0.08, 0.22, 0.36):
        c.fill_rect_uv(0.0, sv, 0.5, sv + 0.055, 0xB89448, 1.0)
    # Bottom-right: rust red polka-dot sock (Left leg +X)
    c.fill_rect_uv(0.5, 0.0, 1.0, 0.5, 0x9C4E3C, 1.0)
    for pu in (0.60, 0.75, 0.90):
        for pv in (0.10, 0.26, 0.42):
            off = 0.075 if int(pv * 10) % 2 == 0 else 0.0
            c.ellipse_uv(min(0.95, pu + off * 0.4), pv, 0.032, 0.032, 0xCCA868, alpha=0.92, soft=0.08)
    c.save(path)


def build_boy(do_render: bool = True) -> dict:
    _reset_scene()
    atlas = os.path.join(TEX_DIR, "boy_atlas.png")
    _paint_boy_atlas(atlas)

    p = nr.RigProportions(
        hips_z=0.55,
        spine_z=0.67,
        chest_z=0.82,
        neck_z=0.91,
        head_z=0.95,
        head_top_z=1.24,
        shoulder_x=0.085,
        shoulder_z=0.86,
        upper_arm_x=0.18,
        upper_arm_z=0.83,
        elbow_x=0.295,
        elbow_y=0.014,
        elbow_z=0.68,
        wrist_x=0.38,
        wrist_y=-0.016,
        wrist_z=0.54,
        hand_tip_x=0.43,
        hand_tip_z=0.44,
        hip_x=0.095,
        knee_z=0.33,
        ankle_z=0.10,
        toe_z=0.025,
        toe_y=-0.102,
        toe_tip_y=-0.148,
        walk_stride=0.52,
        walk_bob=0.034,
    )
    arm_obj = nr.create_humanoid_armature("CHAR_BOY", p)
    cb = nr.CharacterBuilder("CHAR_BOY", atlas, roughness=0.78, tex_roughness=0.72)

    SKIN = 0xECC3A1
    HAIR = 0x5C3A24
    HAIR_DARK = 0x432818
    CAP = 0x6C7E4A
    CAP_DARK = 0x526239
    NAVY = 0x455868
    SHORTS = 0x9E8460
    SHORTS_CUFF = 0x8A714E
    PATCH_GREEN = 0x5D7B64
    PATCH_TAN = 0xB89464
    PATCH_ELBOW = 0x8A5D3B
    BOOT = 0x765136
    SOLE = 0x352418
    LACE = 0x3E281A

    # ── Grounded Boots, Mismatched Socks & Knees ──────────────────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = _leg_weight_fn(p.hips_z, p.knee_z, p.ankle_z, side)
        cb.loft_z([(0.24, 0.0, 0.044, 0.046, 1.0), (0.36, 0.0, 0.052, 0.054, 1.0)], 10, cx=sx * p.hip_x, hex_color=SKIN, weight_fn=lw, smooth=True)

        def sock_uv(co: Vector, is_left: bool = side == "L") -> tuple[float, float]:
            u_base = 0.55 if is_left else 0.05
            v = 0.04 + max(0.0, min(0.42, (co.z - 0.11) * 2.8))
            ang = math.atan2(co.y, co.x - (p.hip_x if is_left else -p.hip_x))
            u = u_base + ((ang + math.pi) / (2.0 * math.pi)) * 0.40
            return (u, v)

        cb.loft_z([(0.11, 0.0, 0.045, 0.047, 1.0), (0.25, 0.0, 0.048, 0.050, 1.0)], 10, cx=sx * p.hip_x, slot="tex", hex_color=0xFFFFFF, uv_fn=sock_uv, weight_fn=lw, smooth=True)
        cb.add_sculpted_boot(sx * p.hip_x, p.ankle_y, p.ankle_z, BOOT, SOLE, side, height=0.135, width=0.053, toe_len=0.145, cuff_hex=BOOT, lace_hex=LACE)

    # ── Patched Cuffed Khaki Shorts (natural rounded hip contour!) ────────
    cb.loft_z(
        [
            (0.45, 0.0, 0.172, 0.138, 1.04),
            (0.55, 0.0, 0.170, 0.136, 1.02),
            (0.60, 0.0, 0.164, 0.130, 1.0),
        ],
        16,
        hex_color=SHORTS,
        weight_fn={"Hips": 1.0},
        smooth=True,
    )
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = {f"Thigh.{side}": 0.90, "Hips": 0.10}
        cb.loft_z(
            [
                (0.32, 0.0, 0.094, 0.096, 1.02),
                (0.47, 0.0, 0.093, 0.095, 1.02),
            ],
            12,
            cx=sx * 0.095,
            hex_color=SHORTS,
            weight_fn=lw,
            smooth=True,
        )
        cb.torus(0.094, 0.014, 12, 6, (sx * 0.095, 0.0, 0.328), SHORTS_CUFF, weight_fn=lw, smooth=True)
        cb.box((0.088, 0.016, 0.068), (sx * 0.092, 0.125, 0.49), SHORTS_CUFF, bevel=0.004, weight_fn={"Hips": 1.0}, smooth=True)
    cb.box((0.072, 0.016, 0.082), (-0.125, -0.090, 0.425), PATCH_GREEN, rot=(0.0, 0.0, 0.35), bevel=0.004, weight_fn={"Thigh.R": 0.85, "Hips": 0.15})
    cb.box((0.070, 0.016, 0.072), (0.125, -0.088, 0.398), PATCH_TAN, rot=(0.0, 0.0, -0.35), bevel=0.004, weight_fn={"Thigh.L": 0.85, "Hips": 0.15})

    # ── Striped Chunky Knit Sweater Torso ─────────────────────────────────
    def sweater_uv(co: Vector) -> tuple[float, float]:
        v = 0.51 + max(0.0, min(0.47, (co.z - 0.57) / 0.33 * 0.47))
        u = 0.75 + max(-0.22, min(0.22, co.x * 0.9))
        return (u, v)

    torso_w = _torso_weight_fn(p.hips_z, p.spine_z, p.chest_z, p.neck_z)
    cb.loft_z(
        [
            (0.57, -0.006, 0.175, 0.138, 1.04),
            (0.68, -0.012, 0.188, 0.152, 1.08),
            (0.81, -0.008, 0.182, 0.140, 1.06),
            (0.89, 0.0, 0.152, 0.118, 1.0),
            (0.92, 0.0, 0.076, 0.076, 1.0),
        ],
        18,
        slot="tex",
        hex_color=0xFFFFFF,
        uv_fn=sweater_uv,
        weight_fn=torso_w,
        smooth=True,
    )
    cb.torus(0.172, 0.022, 18, 6, (0.0, -0.006, 0.568), NAVY, scale=(1.02, 0.80, 1.25), weight_fn={"Hips": 0.7, "Spine": 0.3}, smooth=True)
    cb.torus(0.074, 0.020, 14, 6, (0.0, 0.0, 0.916), NAVY, weight_fn={"Chest": 0.7, "Neck": 0.3}, smooth=True)
    cb.loft_z([(0.90, 0.014, 0.048, 0.048, 1.0), (0.98, 0.010, 0.041, 0.041, 1.0)], 10, hex_color=SKIN, weight_fn={"Neck": 0.7, "Head": 0.3}, smooth=True)

    # ── Seamless Striped Sleeves + Elbow Patches + 5-Finger Hands! ────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        in_sh = Vector((sx * 0.11, 0.0, 0.848))
        sh = Vector((sx * p.upper_arm_x, 0.0, p.upper_arm_z))
        el = Vector((sx * p.elbow_x, p.elbow_y, p.elbow_z))
        wr = Vector((sx * p.wrist_x, p.wrist_y, p.wrist_z))
        arm_dir = (wr - in_sh).normalized()
        aw = _arm_weight_fn(sh, el, wr, side)

        def sleeve_uv(co: Vector, sh_p: Vector = in_sh, ad: Vector = arm_dir) -> tuple[float, float]:
            dist = (co - sh_p).dot(ad)
            v = 0.96 - max(0.0, min(0.44, dist / 0.41 * 0.44))
            return (0.75, v)

        cb.loft_limb(
            [
                (in_sh, 0.064, 0.064),
                (sh, 0.064, 0.064),
                (sh.lerp(el, 0.50), 0.058, 0.058),
                (el, 0.060, 0.060),
                (el.lerp(wr, 0.74), 0.051, 0.051),
            ],
            12,
            slot="tex",
            hex_color=0xFFFFFF,
            uv_fn=sleeve_uv,
            weight_fn=aw,
            smooth=True,
        )
        cb.loft_limb(
            [
                (el.lerp(wr, 0.72), 0.057, 0.057),
                (el.lerp(wr, 0.98), 0.045, 0.045),
            ],
            10,
            hex_color=NAVY,
            weight_fn={f"Forearm.{side}": 0.8, f"Hand.{side}": 0.2},
            smooth=True,
        )
        cb.box((0.056, 0.018, 0.068), (el.x, el.y + 0.054, el.z), PATCH_ELBOW, rot=(0.0, sx * 0.58, 0.0), bevel=0.008, weight_fn={f"UpperArm.{side}": 0.5, f"Forearm.{side}": 0.5}, smooth=True)
        hand_dir = (Vector((sx * p.hand_tip_x, p.wrist_y - 0.010, p.hand_tip_z)) - wr).normalized()
        cb.add_sculpted_hand(wr, hand_dir, sx, SKIN, scale=0.88)

    # ── Expressive Boy Head + Layered Hair + 8-Panel Newsboy Flat Cap ─────
    head_c = Vector((0.0, -0.012, 1.076))
    cb.add_sculpted_head(
        head_c,
        rx=0.130,
        ry=0.130,
        rz=0.138,
        skin_hex=SKIN,
        nose_len=0.018,
        nose_w=0.014,
        nose_h=0.028,
        chin_taper=0.70,
        jaw_width=0.88,
        cheek_fullness=0.088,
        ear_size=1.04,
    )

    wh = {"Head": 1.0}
    cb.sphere(0.138, (0.0, 0.016, 1.114), HAIR, scale=(1.04, 1.02, 0.88), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.124, (0.0, 0.068, 1.050), HAIR_DARK, scale=(1.02, 0.74, 0.88), subdiv=2, weight_fn=wh, smooth=True)
    # Soft side-swept tousled bangs arching cleanly over forehead beneath cap brim
    for bx, bz, rotz, sx_sc in (
        (-0.082, 1.160, 0.34, 1.05),
        (-0.036, 1.168, 0.16, 1.12),
        (0.012, 1.168, -0.14, 1.10),
        (0.056, 1.164, -0.26, 1.05),
        (0.090, 1.154, -0.40, 0.96),
    ):
        cb.sphere(0.024, (bx, -0.108, bz), HAIR, scale=(sx_sc, 0.65, 1.38), rot=(0.24, 0.0, rotz), subdiv=1, weight_fn=wh, smooth=True)
    for sx in (-1.0, 1.0):
        cb.sphere(0.040, (sx * 0.128, 0.018, 1.072), HAIR, scale=(0.56, 1.04, 1.38), rot=(0.18, sx * -0.18, 0.0), subdiv=2, weight_fn=wh, smooth=True)
        cb.sphere(0.036, (sx * 0.118, 0.062, 1.032), HAIR_DARK, scale=(0.68, 1.02, 1.22), rot=(0.35, sx * -0.22, 0.0), subdiv=1, weight_fn=wh, smooth=True)
    for bx in (-0.064, -0.020, 0.024, 0.068):
        cb.sphere(0.030, (bx, 0.112, 1.005), HAIR_DARK, scale=(0.88, 0.72, 1.35), rot=(-0.25, 0.0, 0.0), subdiv=1, weight_fn=wh, smooth=True)

    # Sculpted 8-Panel Newsboy Flat Cap with real stitched crown puffs & curved brim!
    cb.sphere(0.158, (0.0, 0.008, 1.206), CAP, scale=(1.12, 1.16, 0.56), rot=(-0.10, 0.0, 0.0), subdiv=2, weight_fn=wh, smooth=True)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0
        px = math.cos(ang) * 0.088
        py = 0.008 + math.sin(ang) * 0.092
        cb.sphere(0.068, (px, py, 1.216 - math.sin(ang) * 0.01), CAP, scale=(0.86, 0.86, 0.62), subdiv=1, weight_fn=wh, smooth=True)
    cb.torus(0.138, 0.022, 16, 6, (0.0, 0.002, 1.168), CAP_DARK, scale=(1.04, 1.08, 0.95), rot=(-0.12, 0.0, 0.0), weight_fn=wh, smooth=True)
    cb.sphere(0.116, (0.0, -0.106, 1.168), CAP_DARK, scale=(1.14, 0.96, 0.18), rot=(0.14, 0.0, 0.0), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.019, (0.0, 0.0, 1.294), CAP_DARK, scale=(1.15, 1.15, 0.58), subdiv=1, weight_fn=wh, smooth=True)

    mesh_obj = cb.finalize_skinned_mesh(arm_obj, ground_to_zero=True)
    nr.bake_npc_animations(arm_obj, p)
    stats = nr.export_npc_glb(arm_obj, mesh_obj, os.path.join(OUT_DIR, "CHAR_BOY.glb"))
    if do_render:
        nr.render_verification_sheet(arm_obj, mesh_obj, PREVIEW_DIR, "boy", 1.30, 1.08, (p.wrist_x + 0.025, p.wrist_y - 0.01, p.wrist_z - 0.04))
    return stats


# ═════════════════════════════════════════════════════════════════════════════
# 3. CHAR_FERRYMAN — Weathered Bearded Ferryman (1.75 m tall, <= 6500 tris)
# ═════════════════════════════════════════════════════════════════════════════

def _paint_ferryman_atlas(path: str) -> None:
    c = nr.AtlasCanvas(1024, fill_hex=0xE1B392)
    nr.paint_storybook_face_quadrant(
        c,
        skin_hex=0xE1B392,
        blush_hex=0xC8806E,
        iris_hex=0x483B32,
        pupil_hex=0x161210,
        brow_hex=0xD2CEC6,
        lip_hex=0x9B6A5E,
        eye_scale=(0.90, 0.84),
        eye_sep=0.080,
        eye_v=0.746,
        brow_arch=0.010,
        brow_tilt=0.018,
        brow_v=0.812,
        brow_thick=0.013,
        mouth_v=0.630,
        mouth_w=0.040,
        smile=-0.006,
        add_wrinkles=True,
        blush_alpha=0.22,
        eyelid_shade=0.26,
        hide_mouth=True,
    )
    c.fill_rect_uv(0.5, 0.0, 1.0, 1.0, 0x3E5266, 1.0)
    c.save(path)


def build_ferryman(do_render: bool = True) -> dict:
    _reset_scene()
    atlas = os.path.join(TEX_DIR, "ferryman_atlas.png")
    _paint_ferryman_atlas(atlas)

    p = nr.RigProportions(
        hips_z=0.86,
        hips_y=0.010,
        spine_z=1.02,
        spine_y=0.015,
        chest_z=1.24,
        chest_y=-0.010,
        neck_z=1.37,
        neck_y=-0.042,
        head_z=1.42,
        head_y=-0.068,
        head_top_z=1.74,
        shoulder_x=0.10,
        shoulder_z=1.32,
        upper_arm_x=0.225,
        upper_arm_z=1.275,
        elbow_x=0.36,
        elbow_y=0.002,
        elbow_z=1.04,
        wrist_x=0.45,
        wrist_y=-0.036,
        wrist_z=0.84,
        hand_tip_x=0.50,
        hand_tip_z=0.73,
        arm_y=-0.015,
        hip_x=0.105,
        knee_z=0.48,
        ankle_z=0.12,
        toe_z=0.025,
        toe_y=-0.108,
        toe_tip_y=-0.165,
        hunch=0.14,
        walk_stride=0.40,
        walk_bob=0.024,
    )
    arm_obj = nr.create_humanoid_armature("CHAR_FERRYMAN", p)
    cb = nr.CharacterBuilder("CHAR_FERRYMAN", atlas, roughness=0.82, tex_roughness=0.72)

    SKIN = 0xE1B392
    BEARD = 0xDBD7CE
    BEARD_SHADE = 0xBDB8AD
    BEANIE = 0x30363E
    BEANIE_RIB = 0x414852
    TURTLE = 0x366468
    COAT = 0x3E5266
    COAT_DARK = 0x2F4050
    PANTS = 0x34363B
    BOOT = 0x6A462C
    SOLE = 0x302016
    BAG = 0x7A4F30
    STRAP = 0x633D22
    BRASS = 0xC49C54

    # ── Slim Charcoal Trousers & Chunky Laced Boots ───────────────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = _leg_weight_fn(p.hips_z, p.knee_z, p.ankle_z, side)
        cb.loft_z([(0.14, 0.01, 0.056, 0.058, 1.0), (0.46, 0.0, 0.068, 0.070, 1.0), (0.84, 0.01, 0.088, 0.090, 1.0)], 12, cx=sx * p.hip_x, hex_color=PANTS, weight_fn=lw, smooth=True)
        cb.add_sculpted_boot(sx * p.hip_x, p.ankle_y, p.ankle_z, BOOT, SOLE, side, height=0.22, width=0.058, toe_len=0.165, cuff_hex=BOOT, lace_hex=0x3D2618)

    # ── Inner Ribbed Teal Turtleneck Sweater ──────────────────────────────
    torso_w = _torso_weight_fn(p.hips_z, p.spine_z, p.chest_z, p.neck_z)
    cb.loft_z(
        [
            (0.84, 0.0, 0.176, 0.142, 1.06),
            (1.10, -0.015, 0.188, 0.150, 1.08),
            (1.30, -0.028, 0.178, 0.136, 1.04),
            (1.40, -0.045, 0.082, 0.080, 1.0),
        ],
        16,
        hex_color=TURTLE,
        weight_fn=torso_w,
        smooth=True,
    )
    cb.torus(0.088, 0.026, 14, 6, (0.0, -0.045, 1.382), TURTLE, rot=(0.18, 0.0, 0.0), weight_fn={"Chest": 0.45, "Neck": 0.55}, smooth=True)

    # ── Long Weathered Navy Maritime Trench Coat (with open lapels & split vent!) ─
    coat_w = _skirt_or_coat_weight_fn(0.90, 0.42, p.knee_z, leg_follow=0.68)
    cb.loft_z(
        [
            (0.42, 0.02, 0.258, 0.205, 0.96),
            (0.64, 0.015, 0.238, 0.192, 0.98),
            (0.88, 0.008, 0.220, 0.178, 1.02),
            (1.10, -0.008, 0.218, 0.168, 1.04),
            (1.28, -0.020, 0.215, 0.155, 1.02),
            (1.35, -0.025, 0.175, 0.132, 0.95),
        ],
        18,
        hex_color=COAT,
        weight_fn=coat_w,
        smooth=True,
    )
    # Teal turtleneck center V-front strip showing cleanly between coat lapels!
    cb.arc_shell_z(
        [
            (1.06, -0.010, 0.092, 0.178, -math.pi * 0.62, -math.pi * 0.38),
            (1.22, -0.018, 0.098, 0.172, -math.pi * 0.68, -math.pi * 0.32),
            (1.34, -0.026, 0.096, 0.152, -math.pi * 0.72, -math.pi * 0.28),
        ],
        8,
        thickness=0.014,
        hex_color=TURTLE,
        weight_fn={"Chest": 1.0},
        smooth=True,
    )
    for sx in (-1.0, 1.0):
        cb.box((0.064, 0.036, 0.24), (sx * 0.088, -0.154, 1.242), COAT_DARK, rot=(0.12, sx * -0.18, sx * 0.30), bevel=0.010, weight_fn={"Chest": 1.0}, smooth=True)
        cb.box((0.028, 0.118, 0.115), (sx * 0.218, -0.045, 0.78), COAT_DARK, rot=(0.0, sx * -0.08, 0.0), bevel=0.008, weight_fn=coat_w, smooth=True)
        cb.box((0.036, 0.128, 0.032), (sx * 0.220, -0.045, 0.835), COAT, bevel=0.005, weight_fn=coat_w, smooth=True)
    cb.box((0.022, 0.014, 0.62), (0.0, -0.172, 0.84), COAT_DARK, weight_fn=coat_w, smooth=True)
    cb.box((0.018, 0.020, 0.34), (0.0, 0.200, 0.59), 0x1E262F, weight_fn=coat_w)
    for bz, by in ((1.06, -0.174), (0.91, -0.178), (0.76, -0.184)):
        cb.cyl(0.018, 0.018, 0.016, 10, (-0.062, by, bz), BRASS, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal", weight_fn=coat_w, smooth=True)

    # ── Seamless Navy Coat Sleeves, Folded Cuffs & 5-Finger Hands! ────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        in_sh = Vector((sx * 0.13, -0.015, 1.298))
        sh = Vector((sx * p.upper_arm_x, p.arm_y, p.upper_arm_z))
        el = Vector((sx * p.elbow_x, p.elbow_y, p.elbow_z))
        wr = Vector((sx * p.wrist_x, p.wrist_y, p.wrist_z))
        aw = _arm_weight_fn(sh, el, wr, side)
        cb.loft_limb(
            [
                (in_sh, 0.076, 0.078),
                (sh, 0.076, 0.076),
                (sh.lerp(el, 0.52), 0.070, 0.070),
                (el, 0.066, 0.066),
                (el.lerp(wr, 0.80), 0.062, 0.062),
            ],
            12,
            hex_color=COAT,
            weight_fn=aw,
            smooth=True,
        )
        cb.loft_limb([(el.lerp(wr, 0.72), 0.075, 0.075), (el.lerp(wr, 0.98), 0.077, 0.077)], 12, hex_color=COAT_DARK, weight_fn={f"Forearm.{side}": 0.85, f"Hand.{side}": 0.15}, smooth=True)
        hand_dir = (Vector((sx * p.hand_tip_x, p.wrist_y - 0.012, p.hand_tip_z)) - wr).normalized()
        cb.add_sculpted_hand(wr, hand_dir, sx, SKIN, scale=1.06)

    # ── Leather Crossbody Messenger Bag & Strap ───────────────────────────
    cb.add_crossbody_bag(hip_z=0.86, hip_x_pos=0.225, chest_z=1.24, shoulder_x_neg=-0.16, torso_ry=0.168, bag_hex=BAG, strap_hex=STRAP, buckle_hex=BRASS, bag_size=(0.095, 0.21, 0.22))

    # ── Weathered Head, Layered Beard/Mustache & Ribbed Knit Watch Cap ────
    head_c = Vector((0.0, -0.068, 1.548))
    cb.add_sculpted_head(
        head_c,
        rx=0.120,
        ry=0.130,
        rz=0.146,
        skin_hex=SKIN,
        nose_len=0.030,
        nose_w=0.017,
        nose_h=0.044,
        nose_droop=-0.010,
        chin_taper=0.70,
        jaw_width=0.90,
        cheek_fullness=0.065,
        ear_size=1.05,
        brow_ridge=0.034,
    )

    wh = {"Head": 1.0}
    # Layered sculpted beard (wraps cleanly around sculpted chin with zero skin poke-through!)
    cb.sphere(0.088, (0.0, -0.156, 1.430), BEARD, scale=(1.08, 0.80, 0.86), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.060, (0.0, -0.168, 1.388), BEARD_SHADE, scale=(0.90, 0.70, 0.86), subdiv=2, weight_fn=wh, smooth=True)
    for sx in (-1.0, 1.0):
        cb.sphere(0.046, (sx * 0.086, -0.108, 1.466), BEARD, scale=(0.64, 0.90, 1.24), subdiv=2, weight_fn=wh, smooth=True)
        cb.sphere(0.042, (sx * 0.048, -0.150, 1.412), BEARD_SHADE, scale=(0.78, 0.62, 0.96), subdiv=1, weight_fn=wh, smooth=True)
        cb.sphere(0.042, (sx * 0.108, -0.025, 1.565), BEARD_SHADE, scale=(0.55, 0.96, 1.0), subdiv=2, weight_fn=wh, smooth=True)
    # Single continuous drooping sculpted mustache (pulled slightly forward so zero nose poke-through!)
    cb.loft_limb(
        [
            (Vector((-0.066, -0.158, 1.454)), 0.015, 0.014),
            (Vector((-0.036, -0.194, 1.484)), 0.020, 0.017),
            (Vector((0.0, -0.205, 1.494)), 0.022, 0.019),
            (Vector((0.036, -0.194, 1.484)), 0.020, 0.017),
            (Vector((0.066, -0.158, 1.454)), 0.015, 0.014),
        ],
        8,
        hex_color=BEARD,
        weight_fn=wh,
        smooth=True,
    )
    cb.sphere(0.096, (0.0, 0.012, 1.525), BEARD_SHADE, scale=(1.06, 0.56, 0.65), subdiv=2, weight_fn=wh, smooth=True)

    # Charcoal ribbed knit watch cap (lifted slightly so worried grey brows read cleanly!)
    cb.sphere(0.130, (0.0, -0.054, 1.652), BEANIE, scale=(1.04, 1.10, 0.84), rot=(-0.20, 0.0, 0.0), subdiv=2, weight_fn=wh, smooth=True)
    cb.torus(0.126, 0.032, 18, 6, (0.0, -0.058, 1.622), BEANIE_RIB, scale=(1.02, 1.08, 1.12), rot=(-0.22, 0.0, 0.0), weight_fn=wh, smooth=True)

    mesh_obj = cb.finalize_skinned_mesh(arm_obj, ground_to_zero=True)
    nr.bake_npc_animations(arm_obj, p)
    stats = nr.export_npc_glb(arm_obj, mesh_obj, os.path.join(OUT_DIR, "CHAR_FERRYMAN.glb"))
    if do_render:
        nr.render_verification_sheet(arm_obj, mesh_obj, PREVIEW_DIR, "ferryman", 1.75, 1.55, (p.wrist_x + 0.03, p.wrist_y - 0.01, p.wrist_z - 0.05))
    return stats


# ═════════════════════════════════════════════════════════════════════════════
# 4. CHAR_KEEPER_GHOST — Spectral Lighthouse Keeper (1.72 m, Lit Toggle!)
# ═════════════════════════════════════════════════════════════════════════════

def _paint_keeper_atlases(albedo_path: str, emissive_path: str) -> None:
    c = nr.AtlasCanvas(1024, fill_hex=0x6BA9BC)
    nr.paint_storybook_face_quadrant(
        c,
        skin_hex=0x74B2C4,
        blush_hex=0x8CD2E2,
        iris_hex=0x8EF2FF,
        pupil_hex=0xEFFFFF,
        brow_hex=0xC6F4FC,
        lip_hex=0x50889B,
        eye_scale=(1.02, 0.98),
        eye_sep=0.080,
        eye_v=0.742,
        brow_arch=0.012,
        brow_tilt=0.008,
        brow_v=0.812,
        brow_thick=0.010,
        mouth_v=0.630,
        mouth_w=0.044,
        smile=0.010,
        add_wrinkles=True,
        blush_alpha=0.20,
        eyelid_shade=0.22,
        nose_shadow_hex=0x447B8E,
        glow_eyes=True,
        hide_mouth=True,
    )
    # Aurora coat swirl with delicate starlight flecks
    c.fill_rect_uv(0.5, 0.0, 1.0, 1.0, 0x3D6D82, 1.0)
    c.fill_rect_uv(0.0, 0.0, 0.5, 0.5, 0x4B7E94, 1.0)
    c.polycurve_uv([(0.52, 0.25), (0.68, 0.45), (0.85, 0.72), (0.98, 0.88)], 0.075, 0x77E8FF, alpha=0.38, soft=0.065)
    c.polycurve_uv([(0.55, 0.75), (0.72, 0.55), (0.90, 0.30)], 0.070, 0x8F72E8, alpha=0.32, soft=0.070)
    c.ellipse_uv(0.75, 0.52, 0.22, 0.16, 0x99F2FF, alpha=0.24, soft=0.9)
    c.ellipse_uv(0.24, 0.24, 0.20, 0.18, 0x8F72E8, alpha=0.28, soft=0.9)
    rng = np.random.default_rng(704)
    for _ in range(36):
        c.ellipse_uv(float(rng.uniform(0.52, 0.98)), float(rng.uniform(0.04, 0.96)), 0.006, 0.006, 0xD8FFFF, alpha=0.78, soft=0.45)
    c.save(albedo_path)

    e = nr.AtlasCanvas(1024, fill_hex=0x163848)
    e.ellipse_uv(0.25, 0.742, 0.18, 0.18, 0x489CB4, alpha=0.42, soft=0.9)
    e.ellipse_uv(0.25 - 0.080, 0.742, 0.042, 0.040, 0xC4FCFF, alpha=0.98, soft=0.45)
    e.ellipse_uv(0.25 + 0.080, 0.742, 0.042, 0.040, 0xC4FCFF, alpha=0.98, soft=0.45)
    e.polycurve_uv([(0.52, 0.25), (0.68, 0.45), (0.85, 0.72), (0.98, 0.88)], 0.070, 0x62E2FF, alpha=0.65, soft=0.065)
    e.polycurve_uv([(0.55, 0.75), (0.72, 0.55), (0.90, 0.30)], 0.065, 0x8A6DF0, alpha=0.52, soft=0.065)
    e.save(emissive_path)


def build_keeper_ghost(do_render: bool = True) -> dict:
    _reset_scene()
    albedo = os.path.join(TEX_DIR, "keeper_atlas.png")
    emissive = os.path.join(TEX_DIR, "keeper_emissive.png")
    _paint_keeper_atlases(albedo, emissive)

    p = nr.RigProportions(
        hips_z=0.84,
        spine_z=1.00,
        chest_z=1.22,
        neck_z=1.34,
        head_z=1.38,
        head_top_z=1.71,
        shoulder_x=0.10,
        shoulder_z=1.28,
        upper_arm_x=0.22,
        upper_arm_z=1.24,
        elbow_x=0.355,
        elbow_y=0.012,
        elbow_z=1.02,
        wrist_x=0.44,
        wrist_y=-0.022,
        wrist_z=0.82,
        hand_tip_x=0.49,
        hand_tip_z=0.71,
        hip_x=0.102,
        knee_z=0.46,
        ankle_z=0.11,
        toe_z=0.025,
        toe_y=-0.105,
        toe_tip_y=-0.160,
        float_bob=0.045,
        walk_stride=0.36,
        walk_bob=0.018,
    )
    arm_obj = nr.create_humanoid_armature("CHAR_KEEPER_GHOST", p)
    cb = nr.CharacterBuilder(
        "CHAR_KEEPER_GHOST",
        albedo,
        roughness=0.55,
        tex_roughness=0.42,
        alpha=0.88,
        emissive_atlas_path=emissive,
        tex_emission_strength=0.72,
        extra_emissive_strength=1.15,
        extra_emissive_alpha=0.28,  # TRANSLUCENT glass lenses so his friendly eyes shine RIGHT through!
    )

    SKIN = 0x76B7C9
    HAIR = 0xB8F0F8
    HAIR_SHADE = 0x6AA5BA
    COAT = 0x4A889C
    COAT_TRIM = 0x9DEEFF
    PANTS = 0x3D6E82
    BOOT = 0x356275
    SOLE = 0x204252
    RIM = 0xD2FAFF
    LENS_GLOW = 0x9DF8FF
    BAG = 0x5E9BB0

    # ── Spectral Trousers & Rain Boots ────────────────────────────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = _leg_weight_fn(p.hips_z, p.knee_z, p.ankle_z, side)
        cb.loft_z([(0.14, 0.01, 0.056, 0.058, 1.0), (0.46, 0.0, 0.068, 0.070, 1.0), (0.84, 0.0, 0.088, 0.090, 1.0)], 12, cx=sx * p.hip_x, hex_color=PANTS, weight_fn=lw, smooth=True)
        cb.add_sculpted_boot(sx * p.hip_x, p.ankle_y, p.ankle_z, BOOT, SOLE, side, height=0.22, width=0.058, toe_len=0.160, cuff_hex=COAT_TRIM)

    # ── Long Spectral Hooded Raincoat ─────────────────────────────────────
    def coat_uv(co: Vector) -> tuple[float, float]:
        u = 0.75 + max(-0.22, min(0.22, co.x * 0.90))
        v = 0.06 + max(0.0, min(0.88, (co.z - 0.45) * 0.95))
        return (u, v)

    coat_w = _skirt_or_coat_weight_fn(0.88, 0.46, p.knee_z, leg_follow=0.62)
    cb.loft_z(
        [
            (0.46, 0.01, 0.258, 0.210, 1.02),
            (0.68, 0.005, 0.236, 0.194, 1.04),
            (0.92, 0.0, 0.216, 0.178, 1.06),
            (1.12, -0.005, 0.212, 0.166, 1.06),
            (1.28, 0.0, 0.200, 0.148, 1.02),
            (1.34, 0.0, 0.145, 0.125, 1.0),
        ],
        18,
        slot="tex",
        hex_color=COAT,
        uv_fn=coat_uv,
        weight_fn=coat_w,
        smooth=True,
    )
    cb.box((0.030, 0.016, 0.72), (0.0, -0.176, 0.88), COAT_TRIM, weight_fn=coat_w, smooth=True)
    for bz, by in ((1.10, -0.186), (0.95, -0.188), (0.80, -0.192)):
        cb.cyl(0.017, 0.017, 0.016, 10, (0.0, by, bz), RIM, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal", weight_fn=coat_w, smooth=True)
    for sx in (-1.0, 1.0):
        cb.box((0.030, 0.112, 0.112), (sx * 0.218, -0.045, 0.78), COAT, bevel=0.008, weight_fn=coat_w, smooth=True)
        cb.loft_limb([(Vector((sx * 0.055, -0.145, 1.29)), 0.007, 0.007), (Vector((sx * 0.062, -0.178, 1.18)), 0.006, 0.006), (Vector((sx * 0.060, -0.182, 1.09)), 0.006, 0.006)], 5, hex_color=COAT_TRIM, weight_fn={"Chest": 1.0}, smooth=True)

    # Draped hood flowing naturally from collar down upper back
    cb.sphere(0.172, (0.0, 0.088, 1.268), COAT, scale=(1.22, 0.86, 0.78), rot=(0.24, 0.0, 0.0), subdiv=2, weight_fn={"Chest": 0.85, "Neck": 0.15}, smooth=True)
    cb.torus(0.118, 0.036, 16, 6, (0.0, 0.010, 1.335), COAT_TRIM, rot=(0.26, 0.0, 0.0), scale=(1.08, 1.0, 0.90), weight_fn={"Chest": 0.7, "Neck": 0.3}, smooth=True)

    # ── Seamless Spectral Coat Sleeves & 5-Finger Hands! ──────────────────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        in_sh = Vector((sx * 0.13, 0.0, 1.258))
        sh = Vector((sx * p.upper_arm_x, 0.0, p.upper_arm_z))
        el = Vector((sx * p.elbow_x, p.elbow_y, p.elbow_z))
        wr = Vector((sx * p.wrist_x, p.wrist_y, p.wrist_z))
        aw = _arm_weight_fn(sh, el, wr, side)
        cb.loft_limb(
            [
                (in_sh, 0.072, 0.074),
                (sh, 0.072, 0.072),
                (sh.lerp(el, 0.50), 0.068, 0.068),
                (el, 0.064, 0.064),
                (el.lerp(wr, 0.80), 0.060, 0.060),
            ],
            12,
            slot="tex",
            hex_color=COAT,
            uv_fn=coat_uv,
            weight_fn=aw,
            smooth=True,
        )
        cb.loft_limb([(el.lerp(wr, 0.72), 0.075, 0.075), (el.lerp(wr, 0.98), 0.077, 0.077)], 12, hex_color=COAT_TRIM, weight_fn={f"Forearm.{side}": 0.85, f"Hand.{side}": 0.15}, smooth=True)
        hand_dir = (Vector((sx * p.hand_tip_x, p.wrist_y - 0.012, p.hand_tip_z)) - wr).normalized()
        cb.add_sculpted_hand(wr, hand_dir, sx, SKIN, scale=1.06)

    cb.add_crossbody_bag(hip_z=0.84, hip_x_pos=0.220, chest_z=1.22, shoulder_x_neg=-0.15, torso_ry=0.166, bag_hex=BAG, strap_hex=COAT_TRIM, buckle_hex=RIM, bag_size=(0.090, 0.21, 0.22))

    # ── Spectral Head, Beard, Swept Hair & TRANSLUCENT ROUND GLASSES! ─────
    head_c = Vector((0.0, -0.015, 1.508))
    cb.add_sculpted_head(
        head_c,
        rx=0.122,
        ry=0.128,
        rz=0.146,
        skin_hex=SKIN,
        nose_len=0.025,
        nose_w=0.016,
        nose_h=0.038,
        chin_taper=0.70,
        jaw_width=0.90,
        cheek_fullness=0.070,
        ear_size=1.05,
        brow_ridge=0.030,
    )

    wh = {"Head": 1.0}
    cb.sphere(0.088, (0.0, -0.100, 1.402), HAIR, scale=(1.08, 0.80, 0.86), subdiv=2, weight_fn=wh, smooth=True)
    for sx in (-1.0, 1.0):
        cb.sphere(0.046, (sx * 0.088, -0.056, 1.442), HAIR, scale=(0.62, 0.88, 1.15), subdiv=2, weight_fn=wh, smooth=True)
        cb.sphere(0.040, (sx * 0.046, -0.098, 1.384), HAIR_SHADE, scale=(0.76, 0.64, 0.90), subdiv=1, weight_fn=wh, smooth=True)
    cb.loft_limb(
        [
            (Vector((-0.062, -0.112, 1.424)), 0.014, 0.013),
            (Vector((-0.034, -0.144, 1.448)), 0.019, 0.016),
            (Vector((0.0, -0.156, 1.458)), 0.021, 0.018),
            (Vector((0.034, -0.144, 1.448)), 0.019, 0.016),
            (Vector((0.062, -0.112, 1.424)), 0.014, 0.013),
        ],
        8,
        hex_color=HAIR,
        weight_fn=wh,
        smooth=True,
    )

    cb.sphere(0.136, (0.0, 0.018, 1.568), HAIR, scale=(1.06, 1.06, 0.88), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.125, (0.0, 0.068, 1.495), HAIR_SHADE, scale=(1.02, 0.72, 0.88), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.072, (-0.035, -0.065, 1.628), HAIR, scale=(1.42, 0.95, 0.56), rot=(-0.20, -0.22, 0.25), subdiv=2, weight_fn=wh, smooth=True)
    cb.sphere(0.058, (0.068, -0.048, 1.615), HAIR, scale=(1.15, 0.98, 0.52), rot=(-0.18, 0.25, -0.15), subdiv=2, weight_fn=wh, smooth=True)

    # Round wire-frame spectacles with translucent glowing cyan lenses (eyes visible behind glass!)
    gy = -0.152
    gz = 1.508
    for sx in (-1.0, 1.0):
        gx = sx * 0.050
        cb.torus(0.035, 0.0052, 18, 6, (gx, gy, gz), RIM, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal", weight_fn=wh, smooth=True)
        cb.cyl(0.031, 0.031, 0.005, 16, (gx, gy + 0.002, gz), LENS_GLOW, rot=(math.pi * 0.5, 0.0, 0.0), slot="emissive", weight_fn=wh, smooth=True)
        cb.loft_limb(
            [
                (Vector((gx + sx * 0.035, gy, gz)), 0.004, 0.004),
                (Vector((sx * 0.124, -0.015, gz + 0.006)), 0.004, 0.004),
                (Vector((sx * 0.123, 0.042, gz - 0.018)), 0.004, 0.004),
            ],
            5,
            hex_color=RIM,
            slot="metal",
            weight_fn=wh,
            smooth=True,
        )
    cb.box((0.030, 0.006, 0.006), (0.0, gy, gz + 0.006), RIM, slot="metal", weight_fn=wh)

    mesh_obj = cb.finalize_skinned_mesh(arm_obj, ground_to_zero=True)
    nr.bake_npc_animations(arm_obj, p)
    stats = nr.export_npc_glb(arm_obj, mesh_obj, os.path.join(OUT_DIR, "CHAR_KEEPER_GHOST.glb"))
    if do_render:
        nr.render_verification_sheet(arm_obj, mesh_obj, PREVIEW_DIR, "keeper", 1.72, 1.50, (p.wrist_x + 0.03, p.wrist_y - 0.01, p.wrist_z - 0.05), dark_bg=True)
    return stats


def main() -> None:
    argv = sys.argv
    extra = argv[argv.index("--") + 1 :] if "--" in argv else []
    do_render = "--no-render" not in extra
    only = None
    for i, tok in enumerate(extra):
        if tok == "--only" and i + 1 < len(extra):
            only = set(extra[i + 1].lower().split(","))

    builders = {
        "baker": build_baker,
        "boy": build_boy,
        "ferryman": build_ferryman,
        "keeper": build_keeper_ghost,
    }
    for key, fn in builders.items():
        if only is not None and key not in only:
            continue
        print(f"\n=== BUILDING {key.upper()} v2 ===")
        fn(do_render=do_render)


if __name__ == "__main__":
    main()
