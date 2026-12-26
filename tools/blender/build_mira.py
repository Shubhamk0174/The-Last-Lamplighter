"""
Builds canonical hero protagonist CHAR_MIRA.glb (1.35 m tall to crown of head, <= 9000 tris,
4 draw calls, 22-bone semantic humanoid Armature + Staff/Lantern, 5 looping glTF clips)
matching ALL THREE reference sheets as closely as possible:
  - Character_turnaround_sheet_of_girl_71e6e9ca.png (dark leggings, A-line hooded yellow coat,
    3 buttons, slash pockets, folded hood, rounded ankle boots, crossbody satchel, bob hair)
  - Character_turnaround_sheet_of_girl_dccf24b0.png (fringed teal knit scarf ends & rich coat hue)
  - Mira_holding_lamp_facing_island_a49f033c.png (curved wooden shepherd's-crook lantern staff
    with rope X-lash & warm glowing hanging amber lantern held in her RIGHT hand!)

Usage:
  blender --background --python tools/blender/build_mira.py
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

import npc_rig_lib as nr

OUT_DIR = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models"
TEX_DIR = os.path.join(SCRIPT_DIR, "_npc_tex")
PREVIEW_DIR = os.path.join(SCRIPT_DIR, "_npc_preview")


def _paint_mira_atlas(path: str) -> None:
    c = nr.AtlasCanvas(1024, fill_hex=0xE0AE88)

    # Top-left quadrant: Mira's quiet, determined, warm 12-year-old face!
    # Matched closely to 71e6e9ca & dccf24b0: warm golden-tan skin, large dark brown eyes,
    # subtle calm closed smile, natural full arched brows, soft blush!
    nr.paint_storybook_face_quadrant(
        c,
        skin_hex=0xE0AE88,
        blush_hex=0xCA7F68,
        iris_hex=0x4E3222,
        iris_outer_hex=0x1D120D,
        iris_glow_hex=0x8A5D40,
        pupil_hex=0x160D09,
        brow_hex=0x3E2A20,
        lip_hex=0xAF6B5C,
        eye_scale=(1.10, 1.05),
        eye_sep=0.081,
        eye_v=0.738,
        brow_arch=0.014,
        brow_tilt=0.002,
        brow_v=0.806,
        brow_thick=0.0098,
        mouth_v=0.630,
        mouth_w=0.042,
        smile=0.003,
        lip_fullness=0.95,
        blush_alpha=0.28,
        eyelid_shade=0.22,
        lash_hex=0x221611,
    )

    # Top-right quadrant (u: 0.5..1.0, v: 0.5..1.0): subtle painted golden raincoat fabric!
    c.fill_rect_uv(0.5, 0.5, 1.0, 1.0, 0xE2B144, 1.0)
    # Soft vertical coat shading & subtle hem warmth
    c.fill_rect_uv(0.5, 0.50, 1.0, 0.55, 0xC69230, 0.48)
    c.ellipse_uv(0.75, 0.78, 0.22, 0.16, 0xF0C65E, alpha=0.30, soft=0.95)
    for sx in (0.62, 0.75, 0.88):
        c.capsule_uv(sx, 0.52, sx, 0.96, 0.018, 0xBA8828, alpha=0.14, soft=0.016)
    # Subtle stitched edge trim along bottom hem
    c.capsule_uv(0.51, 0.516, 0.99, 0.516, 0.0022, 0xB48024, alpha=0.55, soft=0.0014)

    # Bottom-left quadrant (u: 0.0..0.5, v: 0.0..0.5): teal knit scarf woven rib texture!
    c.fill_rect_uv(0.0, 0.0, 0.5, 0.5, 0x2E8A8E, 1.0)
    for i in range(44):
        u = 0.008 + (i / 44.0) * 0.484
        c.capsule_uv(u, 0.01, u, 0.49, 0.0018, 0x1D6064, alpha=0.22, soft=0.0012)
    c.ellipse_uv(0.25, 0.26, 0.20, 0.16, 0x45A8AC, alpha=0.22, soft=0.9)

    # Bottom-right quadrant (u: 0.5..1.0, v: 0.0..0.5): worn brown leather satchel texture!
    c.fill_rect_uv(0.5, 0.0, 1.0, 0.5, 0x82583C, 1.0)
    c.ellipse_uv(0.75, 0.30, 0.18, 0.14, 0x9C6E4E, alpha=0.28, soft=0.92)
    c.fill_rect_uv(0.5, 0.0, 1.0, 0.08, 0x5D3D27, 0.45)
    # Stitched border seam lines
    for (u0, v0, u1, v1) in (
        (0.53, 0.04, 0.97, 0.04),
        (0.53, 0.46, 0.97, 0.46),
        (0.53, 0.04, 0.53, 0.46),
        (0.97, 0.04, 0.97, 0.46),
    ):
        c.capsule_uv(u0, v0, u1, v1, 0.0020, 0xC89F72, alpha=0.45, soft=0.0012)

    c.save(path)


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


def _coat_weight_fn(hips_z: float, spine_z: float, chest_z: float, neck_z: float, hem_z: float):
    def fn(co: Vector) -> dict[str, float]:
        z = co.z
        if z >= hips_z + 0.03:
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
        down_t = nr.smoothstep(hips_z, hem_z, z)
        side_l = nr.smoothstep(-0.07, 0.07, co.x)
        lw = side_l * down_t * 0.56
        rw = (1.0 - side_l) * down_t * 0.56
        hw = max(0.08, 1.0 - lw - rw)
        return {"Hips": hw, "Thigh.L": lw, "Thigh.R": rw}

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


def _add_layered_bob_lock(
    cb: nr.CharacterBuilder,
    pts: list[tuple[Vector, float, float]],
    hex_color: int,
    weight: dict[str, float],
    segs: int = 8,
) -> None:
    cb.loft_limb(pts, segs, hex_color=hex_color, weight_fn=weight, smooth=True)


def _add_mira_lantern_staff(
    cb: nr.CharacterBuilder,
    staff_root_x: float,
    staff_root_y: float,
    hand_z: float,
    *,
    wood_hex: int,
    leather_hex: int,
    rope_hex: int,
    iron_hex: int,
    glow_hex: int,
) -> None:
    """
    Adds Mira's iconic rustic curved wooden shepherd's-crook lantern staff
    matching `Mira_holding_lamp_facing_island_a49f033c.png`, attached rigidly to `Hand.R`
    so she carries it smoothly in Idle / Walk / Run / Jump / Talk!
    Wait: for clean gameplay portability without breaking A-pose readability,
    the staff stands slightly angled outward on her RIGHT side (-X) passing straight through her grip!
    """
    w = {"Hand.R": 1.0}
    # Gently organic crooked wooden shaft (bottom slightly above ground while walking, tip ~1.53 m!)
    pts = [
        (Vector((staff_root_x - 0.010, staff_root_y + 0.015, 0.04)), 0.020, 0.020),
        (Vector((staff_root_x + 0.008, staff_root_y + 0.005, 0.34)), 0.021, 0.021),
        (Vector((staff_root_x - 0.006, staff_root_y - 0.006, hand_z)), 0.022, 0.022),
        (Vector((staff_root_x + 0.012, staff_root_y + 0.004, 1.02)), 0.021, 0.021),
        (Vector((staff_root_x - 0.008, staff_root_y - 0.008, 1.32)), 0.020, 0.020),
        (Vector((staff_root_x + 0.004, staff_root_y, 1.54)), 0.019, 0.019),
    ]
    cb.loft_limb(pts, 8, hex_color=wood_hex, weight_fn=w, smooth=True)

    # Leather grip wrap where hand holds staff
    cb.cyl(0.026, 0.026, 0.14, 10, (staff_root_x - 0.004, staff_root_y - 0.004, hand_z), leather_hex, weight_fn=w, smooth=True)

    # Horizontal overhanging cross-arm + rustic rope X-lash (exact match to a49f033c!)
    arm_z = 1.44
    arm_y = staff_root_y
    cb.loft_limb(
        [
            (Vector((staff_root_x + 0.06, arm_y, arm_z + 0.012)), 0.016, 0.016),
            (Vector((staff_root_x - 0.01, arm_y, arm_z + 0.002)), 0.018, 0.018),
            (Vector((staff_root_x - 0.20, arm_y - 0.006, arm_z - 0.018)), 0.015, 0.015),
        ],
        7,
        hex_color=wood_hex,
        weight_fn=w,
        smooth=True,
    )
    # Crossed rope lashing around shaft + cross-arm junction
    cb.torus(0.025, 0.007, 10, 5, (staff_root_x, arm_y, arm_z + 0.002), rope_hex, rot=(0.65, 0.72, 0.0), weight_fn=w, smooth=True)
    cb.torus(0.025, 0.007, 10, 5, (staff_root_x, arm_y, arm_z + 0.002), rope_hex, rot=(-0.65, 0.72, 0.0), weight_fn=w, smooth=True)

    # Hanging iron hook & hexagonal storybook lantern with glowing amber glass core!
    lx = staff_root_x - 0.165
    ly = arm_y - 0.005
    cb.torus(0.022, 0.0055, 10, 5, (lx, ly, arm_z - 0.036), iron_hex, rot=(math.pi * 0.5, 0.0, 0.0), slot="metal", weight_fn=w, smooth=True)
    # Lantern top ring & stepped roof cap
    cb.cyl(0.026, 0.095, 0.068, 6, (lx, ly, arm_z - 0.088), iron_hex, slot="metal", weight_fn=w, smooth=False)
    cb.torus(0.092, 0.008, 6, 4, (lx, ly, arm_z - 0.120), iron_hex, slot="metal", weight_fn=w, smooth=False)
    # Warm glowing amber glass flame core (`emissive` bucket -> toggles cleanly with Asset Studio `Lit`!)
    cb.cyl(0.064, 0.050, 0.132, 6, (lx, ly, arm_z - 0.188), glow_hex, slot="emissive", weight_fn=w, smooth=True)
    # 6 crisp dark iron cage struts framing glass panes
    for i in range(6):
        a = (i / 6.0) * math.pi * 2.0
        cb.cyl(
            0.0055, 0.0055, 0.138, 5,
            (lx + math.cos(a) * 0.066, ly + math.sin(a) * 0.066, arm_z - 0.188),
            iron_hex,
            slot="metal",
            weight_fn=w,
            smooth=False,
        )
    # Lantern base pan & finial button
    cb.cyl(0.072, 0.056, 0.026, 6, (lx, ly, arm_z - 0.264), iron_hex, slot="metal", weight_fn=w, smooth=False)


def build_mira(do_render: bool = True, with_staff: bool = True) -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    atlas = os.path.join(TEX_DIR, "mira_atlas.png")
    _paint_mira_atlas(atlas)

    # Canonical Mira proportions: EXACTLY 1.35 m tall to crown of head!
    # When holding her lantern staff in idle/walk, her RIGHT hand grips cleanly on the shaft.
    p = nr.RigProportions(
        hips_z=0.56,
        spine_z=0.69,
        chest_z=0.84,
        neck_z=0.94,
        head_z=0.985,
        head_top_z=1.35,
        shoulder_x=0.088,
        shoulder_z=0.89,
        upper_arm_x=0.185,
        upper_arm_z=0.86,
        elbow_x=0.295,
        elbow_y=0.012,
        elbow_z=0.71,
        wrist_x=0.382,
        wrist_y=-0.018,
        wrist_z=0.565,
        hand_tip_x=0.432,
        hand_tip_z=0.468,
        hip_x=0.088,
        knee_z=0.33,
        ankle_z=0.105,
        toe_z=0.025,
        toe_y=-0.102,
        toe_tip_y=-0.150,
        walk_stride=0.48,
        walk_bob=0.030,
    )
    arm_obj = nr.create_humanoid_armature("CHAR_MIRA", p)
    cb = nr.CharacterBuilder(
        "CHAR_MIRA",
        atlas,
        roughness=0.78,
        tex_roughness=0.70,
        extra_emissive_strength=1.55,
        extra_emissive_alpha=0.96,
    )

    SKIN = 0xE0AE88
    HAIR = 0x4F382B
    HAIR_DARK = 0x35241B
    COAT = 0xE2B144
    COAT_CUFF = 0xEBC05A
    COAT_DARK = 0xC49030
    SCARF = 0x2E8A8E
    SCARF_DARK = 0x1F6366
    LEGGINGS = 0x3B302B
    BOOT = 0x6C4C36
    SOLE = 0x322218
    BAG = 0x82583C
    STRAP = 0x66432C
    BRASS = 0xC6A058
    WOOD = 0x7A5438
    ROPE = 0xB89364
    IRON = 0x3B3D42
    GLOW_AMBER = 0xFFCC68

    # ── Dark Fitted Leggings & Chunky Rounded Ankle Boots (Z = 0.00!) ─────
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        lw = _leg_weight_fn(p.hips_z, p.knee_z, p.ankle_z, side)
        cb.loft_z(
            [
                (0.11, 0.008, 0.041, 0.042, 1.0),
                (0.28, 0.002, 0.049, 0.051, 1.0),
                (0.45, 0.0, 0.058, 0.060, 1.0),
                (0.56, 0.0, 0.068, 0.070, 1.0),
            ],
            12,
            cx=sx * p.hip_x,
            hex_color=LEGGINGS,
            weight_fn=lw,
            smooth=True,
        )
        cb.add_sculpted_boot(
            sx * p.hip_x,
            p.ankle_y,
            p.ankle_z,
            BOOT,
            SOLE,
            side,
            height=0.145,
            width=0.052,
            toe_len=0.148,
            cuff_hex=BOOT,
        )

    # ── Golden Yellow A-Line Hooded Raincoat (exact silhouette!) ──────────
    def coat_uv(co: Vector) -> tuple[float, float]:
        u = 0.75 + max(-0.22, min(0.22, co.x * 0.90))
        v = 0.51 + max(0.0, min(0.47, (co.z - 0.36) / 0.59 * 0.47))
        return (u, v)

    coat_w = _coat_weight_fn(p.hips_z, p.spine_z, p.chest_z, p.neck_z, 0.36)
    cb.loft_z(
        [
            (0.36, 0.008, 0.252, 0.214, 1.04),
            (0.48, 0.004, 0.236, 0.200, 1.06),
            (0.64, 0.0, 0.214, 0.180, 1.08),
            (0.79, -0.004, 0.194, 0.162, 1.08),
            (0.89, 0.0, 0.172, 0.140, 1.04),
            (0.95, 0.0, 0.118, 0.110, 1.0),
        ],
        20,
        slot="tex",
        hex_color=COAT,
        uv_fn=coat_uv,
        weight_fn=coat_w,
        smooth=True,
    )
    # Center-front overlapping coat placket + split shadow + 3 golden-yellow round buttons!
    cb.box((0.056, 0.018, 0.54), (0.0, -0.176, 0.64), COAT_CUFF, rot=(-0.13, 0.0, 0.0), bevel=0.005, weight_fn=coat_w, smooth=True)
    cb.box((0.008, 0.020, 0.52), (-0.014, -0.179, 0.635), COAT_DARK, rot=(-0.13, 0.0, 0.0), weight_fn=coat_w)
    for bi in range(3):
        by = 0.78 - bi * 0.125
        bz = -0.160 - bi * 0.017
        cb.cyl(0.016, 0.016, 0.016, 12, (0.010, bz, by), COAT_DARK, rot=(math.pi * 0.5 - 0.13, 0.0, 0.0), weight_fn=coat_w, smooth=True)

    # Angled side slash welt pockets on lower front skirt
    for sx in (-1.0, 1.0):
        cb.box((0.026, 0.028, 0.115), (sx * 0.158, -0.152, 0.545), COAT_DARK, rot=(-0.12, sx * 0.28, sx * -0.55), bevel=0.006, weight_fn=coat_w, smooth=True)

    # Iconic chunky folded-over draped hood resting cleanly on upper back (+Y!)
    cb.sphere(0.156, (0.0, 0.088, 0.878), COAT, scale=(1.18, 0.90, 0.72), rot=(0.24, 0.0, 0.0), subdiv=2, weight_fn={"Chest": 0.85, "Neck": 0.15}, smooth=True)
    cb.torus(0.124, 0.036, 16, 7, (0.0, 0.018, 0.916), COAT_CUFF, rot=(0.30, 0.0, 0.0), scale=(1.08, 1.02, 0.88), weight_fn={"Chest": 0.72, "Neck": 0.28}, smooth=True)
    # Tapered soft rear hood point drape (exact silhouette in back/side turnaround!)
    cb.sphere(0.084, (0.0, 0.156, 0.818), COAT_DARK, scale=(1.16, 0.62, 0.74), rot=(0.36, 0.0, 0.0), subdiv=2, weight_fn={"Chest": 0.8, "Spine": 0.2}, smooth=True)

    # ── Fringed Teal Knit Scarf (2-loop collar + long front tail + tassels!) ─
    def scarf_uv(co: Vector) -> tuple[float, float]:
        u = 0.25 + max(-0.22, min(0.22, co.x * 1.4))
        v = 0.25 + max(-0.22, min(0.22, (co.z - 0.76) * 0.9))
        return (u, v)

    cb.torus(0.120, 0.044, 18, 8, (0.0, -0.002, 0.954), SCARF, scale=(1.10, 1.0, 0.88), slot="tex", uv_fn=scarf_uv, weight_fn={"Chest": 0.5, "Neck": 0.5}, smooth=True)
    cb.torus(0.132, 0.036, 18, 7, (0.0, 0.006, 0.922), SCARF_DARK, scale=(1.08, 1.0, 0.86), weight_fn={"Chest": 0.65, "Neck": 0.35}, smooth=True)

    # Long front draped scarf tail on Mira's LEFT chest (+X) + 5 knit fringe tassels!
    cb.arc_shell_z(
        [
            (0.60, -0.015, 0.224, 0.214, -math.pi * 0.44, -math.pi * 0.26),
            (0.76, -0.010, 0.206, 0.194, -math.pi * 0.44, -math.pi * 0.24),
            (0.92, -0.004, 0.168, 0.158, -math.pi * 0.42, -math.pi * 0.20),
        ],
        8,
        thickness=0.022,
        slot="tex",
        hex_color=SCARF,
        uv_fn=scarf_uv,
        weight_fn={"Spine": 0.50, "Chest": 0.35, "Hips": 0.15},
        smooth=True,
    )
    for fi in range(5):
        ang = -math.pi * 0.43 + (fi / 4.0) * (math.pi * 0.16)
        fx = math.cos(ang) * 0.226
        fy = -0.015 + math.sin(ang) * 0.216
        cb.loft_limb(
            [
                (Vector((fx, fy, 0.602)), 0.0068, 0.0068),
                (Vector((fx * 1.02, fy - 0.006, 0.548)), 0.0052, 0.0052),
            ],
            5,
            hex_color=SCARF if fi % 2 == 0 else SCARF_DARK,
            weight_fn={"Spine": 0.3, "Hips": 0.7},
            smooth=True,
        )

    # ── Tapered Neck ──────────────────────────────────────────────────────
    cb.loft_z(
        [
            (0.93, 0.008, 0.052, 0.050, 1.0),
            (0.99, 0.006, 0.046, 0.044, 1.0),
            (1.04, 0.004, 0.042, 0.040, 1.0),
        ],
        12,
        hex_color=SKIN,
        weight_fn={"Neck": 0.68, "Head": 0.32},
        smooth=True,
    )

    # ── Seamless Sloping Yellow Sleeves, Folded Cuffs & 5-Finger Hands! ───
    for sx, side in ((1.0, "L"), (-1.0, "R")):
        in_sh = Vector((sx * 0.115, 0.0, 0.878))
        sh = Vector((sx * p.upper_arm_x, 0.0, p.upper_arm_z))
        el = Vector((sx * p.elbow_x, p.elbow_y, p.elbow_z))
        wr = Vector((sx * p.wrist_x, p.wrist_y, p.wrist_z))
        aw = _arm_weight_fn(sh, el, wr, side)
        cb.loft_limb(
            [
                (in_sh, 0.068, 0.070),
                (sh, 0.068, 0.068),
                (sh.lerp(el, 0.50), 0.064, 0.064),
                (el, 0.066, 0.066),
                (el.lerp(wr, 0.76), 0.062, 0.062),
            ],
            12,
            slot="tex",
            hex_color=COAT,
            uv_fn=coat_uv,
            weight_fn=aw,
            smooth=True,
        )
        # Wide chunky folded raincoat cuff
        cb.loft_limb(
            [
                (el.lerp(wr, 0.70), 0.074, 0.074),
                (el.lerp(wr, 0.98), 0.076, 0.076),
            ],
            12,
            hex_color=COAT_CUFF,
            weight_fn={f"Forearm.{side}": 0.85, f"Hand.{side}": 0.15},
            smooth=True,
        )
        hand_dir = (Vector((sx * p.hand_tip_x, p.wrist_y - 0.012, p.hand_tip_z)) - wr).normalized()
        cb.add_sculpted_hand(wr, hand_dir, sx, SKIN, scale=0.92)

    # ── Crossbody Worn Leather Satchel (LEFT hip +X, exact match!) ────────
    cb.add_crossbody_bag(
        hip_z=0.56,
        hip_x_pos=0.205,
        chest_z=0.86,
        shoulder_x_neg=-0.135,
        torso_ry=0.168,
        bag_hex=BAG,
        strap_hex=STRAP,
        buckle_hex=BRASS,
        bag_size=(0.088, 0.195, 0.205),
    )

    # ── Optional Iconic Wooden Shepherd's-Crook Lantern Staff (Right hand) ─
    if with_staff:
        _add_mira_lantern_staff(
            cb,
            staff_root_x=-0.402,
            staff_root_y=-0.036,
            hand_z=0.525,
            wood_hex=WOOD,
            leather_hex=STRAP,
            rope_hex=ROPE,
            iron_hex=IRON,
            glow_hex=GLOW_AMBER,
        )

    # ── Sculpted 12-Year-Old Mira Head & Layered Chestnut Bob Hair! ───────
    head_c = Vector((0.0, -0.012, 1.148))
    cb.add_sculpted_head(
        head_c,
        rx=0.136,
        ry=0.136,
        rz=0.148,
        skin_hex=SKIN,
        nose_len=0.019,
        nose_w=0.014,
        nose_h=0.030,
        chin_taper=0.68,
        jaw_width=0.86,
        cheek_fullness=0.088,
        ear_size=1.02,
        chin_proj=0.09,
    )

    wh = {"Head": 1.0}
    # Main rounded chestnut bob crown (slightly lifted above forehead for big clear eyes!)
    cb.sphere(0.154, (0.0, 0.016, 1.196), HAIR, scale=(1.03, 1.02, 0.94), subdiv=2, weight_fn=wh, smooth=True)
    # Full rear bob bell-shape extending cleanly down past nape above teal scarf!
    cb.loft_z(
        [
            (1.01, 0.032, 0.168, 0.138, 0.65),
            (1.08, 0.028, 0.162, 0.140, 0.68),
            (1.16, 0.022, 0.150, 0.136, 0.72),
            (1.24, 0.014, 0.136, 0.128, 0.75),
        ],
        16,
        hex_color=HAIR_DARK,
        weight_fn=wh,
        smooth=True,
    )
    # Layered curved side bob curtains framing cheeks with adorable flared lower tips!
    for sx in (-1.0, 1.0):
        _add_layered_bob_lock(
            cb,
            [
                (Vector((sx * 0.072, -0.056, 1.298)), 0.044, 0.038),
                (Vector((sx * 0.136, -0.038, 1.228)), 0.046, 0.052),
                (Vector((sx * 0.154, -0.016, 1.124)), 0.044, 0.068),
                (Vector((sx * 0.166, -0.008, 1.046)), 0.028, 0.048),
                (Vector((sx * 0.184, 0.002, 1.014)), 0.011, 0.018),
            ],
            HAIR,
            wh,
        )
        # Secondary outer bob flick tucked behind cheek lock (matches side/back turnaround!)
        _add_layered_bob_lock(
            cb,
            [
                (Vector((sx * 0.126, 0.034, 1.202)), 0.042, 0.048),
                (Vector((sx * 0.152, 0.052, 1.096)), 0.038, 0.056),
                (Vector((sx * 0.182, 0.076, 1.032)), 0.016, 0.026),
            ],
            HAIR_DARK,
            wh,
        )
    # Rear bob tips fanning softly across nape
    for rx, flick in ((-0.098, -0.022), (-0.042, -0.008), (0.018, 0.006), (0.078, 0.018)):
        _add_layered_bob_lock(
            cb,
            [
                (Vector((rx, 0.128, 1.148)), 0.042, 0.032),
                (Vector((rx + flick * 0.4, 0.146, 1.058)), 0.036, 0.028),
                (Vector((rx + flick, 0.166, 1.008)), 0.018, 0.014),
            ],
            HAIR_DARK,
            wh,
        )
    # Wispy side-parted forehead bangs resting cleanly ABOVE eyebrows!
    for bx, bz, rotz, scx, scz in (
        (-0.088, 1.248, 0.34, 1.0, 1.38),
        (-0.044, 1.258, 0.22, 1.08, 1.42),
        (0.004, 1.262, -0.10, 1.05, 1.35),
        (0.048, 1.258, -0.22, 1.02, 1.38),
        (0.090, 1.246, -0.36, 0.96, 1.32),
    ):
        cb.sphere(0.024, (bx, -0.114, bz), HAIR, scale=(scx, 0.62, scz), rot=(0.24, 0.0, rotz), subdiv=1, weight_fn=wh, smooth=True)

    mesh_obj = cb.finalize_skinned_mesh(arm_obj, ground_to_zero=True)
    nr.bake_npc_animations(arm_obj, p)
    stats = nr.export_npc_glb(arm_obj, mesh_obj, os.path.join(OUT_DIR, "CHAR_MIRA.glb"))
    if do_render:
        nr.render_verification_sheet(
            arm_obj,
            mesh_obj,
            PREVIEW_DIR,
            "mira",
            1.45,
            1.15,
            (p.wrist_x + 0.025, p.wrist_y - 0.01, p.wrist_z - 0.045),
        )
    return stats


if __name__ == "__main__":
    build_mira(do_render=True, with_staff=True)
