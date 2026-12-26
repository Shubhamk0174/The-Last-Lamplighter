"""
Generates public/assets/models/PROP_MOTH_STONE.glb in headless Blender 5.3
directly from the top-down view of Mossy_stone_with_carved_moth_1c4a249a.png.

Produces:
  - Exact organic sculpted stone slab contour (beveled shoulder + undercut base)
  - 3D displaced moss mound relief & subtle recessed moth carving
  - Embedded 512x512 PBR textures (albedo with edge bleed, normal, roughness, emissive)
  - Clean 1-material / 1-draw-call GLB grounded at Y = 0, diameter = 1.52 m
"""

import math
import os
import tempfile
import bpy
import bmesh
import numpy as np

REF_PNG = r"c:\Users\shubh\OneDrive\Desktop\game\reference_image\Mossy_stone_with_carved_moth_1c4a249a.png"
OUT_GLB = r"c:\Users\shubh\OneDrive\Desktop\game\public\assets\models\PROP_MOTH_STONE.glb"
TEX_SIZE = 512
TARGET_DIAMETER = 1.52
SLAB_HEIGHT = 0.225


def load_rgba_array(path: str) -> np.ndarray:
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    return arr


def save_rgba_png(arr: np.ndarray, path: str, colorspace: str = "sRGB") -> None:
    h, w, _ = arr.shape
    img = bpy.data.images.new(name=os.path.basename(path), width=w, height=h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels[:] = np.clip(arr, 0.0, 1.0).ravel().tolist()
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def resize_bilinear(arr: np.ndarray, out_h: int, out_w: int) -> np.ndarray:
    in_h, in_w, c = arr.shape
    ys = np.linspace(0, in_h - 1, out_h)
    xs = np.linspace(0, in_w - 1, out_w)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, in_h - 1)
    x1 = np.minimum(x0 + 1, in_w - 1)
    wy = (ys - y0)[:, None, None]
    wx = (xs - x0)[None, :, None]
    top = arr[y0[:, None], x0[None, :]] * (1.0 - wx) + arr[y0[:, None], x1[None, :]] * wx
    bot = arr[y1[:, None], x0[None, :]] * (1.0 - wx) + arr[y1[:, None], x1[None, :]] * wx
    return top * (1.0 - wy) + bot * wy


def dilate_colors(rgb: np.ndarray, mask: np.ndarray, iterations: int = 16) -> np.ndarray:
    """Bleed foreground stone/moss edge colors outward so mipmaps & UV bevels never show white halos."""
    out = rgb.copy()
    valid = mask.copy()
    for _ in range(iterations):
        inv = ~valid
        if not np.any(inv):
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(valid.shape, dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]:
            shifted_v = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            shifted_c = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
            acc += shifted_c * shifted_v[..., None]
            cnt += shifted_v.astype(np.float32)
        fill = inv & (cnt > 0)
        if not np.any(fill):
            break
        out[fill] = acc[fill] / cnt[fill, None]
        valid[fill] = True
    return out


def box_blur(a: np.ndarray, passes: int = 2) -> np.ndarray:
    out = a.copy()
    for _ in range(passes):
        s = out.copy()
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            s += np.roll(np.roll(out, dy, axis=0), dx, axis=1)
        out = s / 5.0
    return out


def extract_left_topdown_view(full: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    h, w, _ = full.shape
    # Sample uniform studio background color from top-left margin.
    bg = np.median(full[h - 60 : h - 10, 10:60, :3].reshape(-1, 3), axis=0)
    left = full[:, : int(w * 0.35), :3]
    dist = np.linalg.norm(left - bg[None, None, :], axis=2)
    mask = dist > 0.085

    # Remove any isolated tiny speckles by requiring neighbor support.
    ys, xs = np.where(mask)
    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    cy = (y_min + y_max) * 0.5
    cx = (x_min + x_max) * 0.5
    span = max(y_max - y_min, x_max - x_min) * 1.12
    half = int(span * 0.5)

    # Pad source safely in case crop touches edges.
    sy0, sy1 = int(cy - half), int(cy + half)
    sx0, sx1 = int(cx - half), int(cx + half)
    crop_h = sy1 - sy0
    crop_w = sx1 - sx0
    crop_rgb = np.broadcast_to(bg, (crop_h, crop_w, 3)).copy()
    crop_mask = np.zeros((crop_h, crop_w), dtype=np.float32)

    py0 = max(0, sy0)
    py1 = min(left.shape[0], sy1)
    px0 = max(0, sx0)
    px1 = min(left.shape[1], sx1)

    crop_rgb[py0 - sy0 : py1 - sy0, px0 - sx0 : px1 - sx0] = left[py0:py1, px0:px1]
    crop_mask[py0 - sy0 : py1 - sy0, px0 - sx0 : px1 - sx0] = mask[py0:py1, px0:px1].astype(
        np.float32
    )

    rgb_512 = resize_bilinear(crop_rgb, TEX_SIZE, TEX_SIZE)
    mask_512 = resize_bilinear(crop_mask[..., None], TEX_SIZE, TEX_SIZE)[..., 0] > 0.5
    return rgb_512, mask_512


def compute_masks(rgb: np.ndarray, stone_mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # Glowing cyan Luna-moth runes: strongly cooler & brighter in G+B than R.
    cyan_score = ((g + b) * 0.5 - r) * 2.4
    bright = (r + g + b) / 3.0
    moth_mask = np.clip((cyan_score - 0.14) * 3.8, 0.0, 1.0) * np.clip((bright - 0.42) * 3.0, 0.0, 1.0)
    moth_mask *= stone_mask.astype(np.float32)

    # Moss clusters: distinctly green (G significantly above R and B).
    moss_score = (g - np.maximum(r * 0.92, b * 1.18)) * 4.5
    moss_mask = np.clip(moss_score, 0.0, 1.0) * stone_mask.astype(np.float32)
    return moth_mask, moss_mask


def build_normal_and_roughness(
    rgb: np.ndarray, stone_mask: np.ndarray, moth_mask: np.ndarray, moss_mask: np.ndarray
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    luma = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
    # Composite relief height: stone micro-texture + raised moss - carved moth groove.
    height = luma * 0.45 + box_blur(moss_mask, 3) * 0.72 - box_blur(moth_mask, 1) * 0.58
    height = box_blur(height, 1)

    dy = np.zeros_like(height)
    dx = np.zeros_like(height)
    dy[1:-1, :] = (height[2:, :] - height[:-2, :]) * 0.5
    dx[:, 1:-1] = (height[:, 2:] - height[:, :-2]) * 0.5

    strength = 4.6
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.maximum(np.sqrt(nx * nx + ny * ny + nz * nz), 1e-6)
    normal = np.stack([nx * inv_len * 0.5 + 0.5, ny * inv_len * 0.5 + 0.5, nz * inv_len * 0.5 + 0.5, np.ones_like(nz)], axis=2)

    # Roughness map: stone ~0.82, moss ~0.95, carved glowing rune ~0.32.
    rough = np.full_like(height, 0.82)
    rough = rough * (1.0 - moss_mask) + 0.95 * moss_mask
    rough = rough * (1.0 - moth_mask) + 0.32 * moth_mask
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=2)

    return normal, rough_rgba, height


def trace_radial_contour(mask: np.ndarray, num_angles: int = 40) -> list[tuple[float, float]]:
    """Traces exact normalized contour radii around centroid in UV space [0..1]."""
    h, w = mask.shape
    ys, xs = np.where(mask)
    cy = float(ys.mean())
    cx = float(xs.mean())
    max_r = max(h, w) * 0.5

    pts: list[tuple[float, float]] = []
    radii: list[float] = []
    for i in range(num_angles):
        ang = (i / num_angles) * math.pi * 2.0
        dx = math.cos(ang)
        dy = math.sin(ang)
        last_hit = 0.25 * max_r
        for step in range(4, int(max_r)):
            py = int(round(cy + dy * step))
            px = int(round(cx + dx * step))
            if py < 0 or py >= h or px < 0 or px >= w:
                break
            if mask[py, px]:
                last_hit = float(step)
        radii.append(last_hit)

    # Very light smoothing preserves crisp rock corners while avoiding pixel stair-stepping.
    for i in range(num_angles):
        r_s = radii[(i - 1) % num_angles] * 0.2 + radii[i] * 0.6 + radii[(i + 1) % num_angles] * 0.2
        ang = (i / num_angles) * math.pi * 2.0
        u = (cx + math.cos(ang) * r_s) / w
        v = (cy + math.sin(ang) * r_s) / h
        pts.append((u, v))
    return pts


def build_atlas_and_side_colors(
    albedo_rgb: np.ndarray, stone_mask: np.ndarray, moss_mask: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """
    Replaces any outer ink halo outside the top rim with a seamless procedural
    chiseled dark-slate rock tone sampled from the stone's interior median color,
    so UV edge bleeding & vertical rock side walls look clean and hand-painted.
    """
    # Compute clean median interior stone color (excluding bright moth runes & green moss).
    interior = stone_mask & (moss_mask < 0.15)
    luma = albedo_rgb[..., 0] * 0.299 + albedo_rgb[..., 1] * 0.587 + albedo_rgb[..., 2] * 0.114
    stone_pixels = albedo_rgb[interior & (luma > 0.25) & (luma < 0.62)]
    base_stone = np.median(stone_pixels, axis=0) if len(stone_pixels) > 20 else np.array([0.42, 0.43, 0.41], dtype=np.float32)

    # Create a dedicated clean 2x1 horizontal atlas? Even simpler: pack a clean
    # side-wall color band using a pure procedural seamless rock texture strip.
    h, w, _ = albedo_rgb.shape
    side_rgb = np.zeros((h, w, 3), dtype=np.float32)
    yy = np.linspace(0.0, 1.0, h)[:, None]
    xx = np.linspace(0.0, 1.0, w)[None, :]
    # Subtle vertical shading (lighter bevel edge -> darker grounded bottom AO) + rock grain
    grain = (
        np.sin(xx * math.pi * 16.0) * 0.03
        + np.sin(xx * math.pi * 34.0 + yy * 7.0) * 0.025
        + np.cos(yy * math.pi * 10.0) * 0.02
    )
    shade = (0.58 + 0.42 * yy) + grain
    side_rgb = np.clip(base_stone[None, None, :] * shade[..., None], 0.08, 0.95)
    return base_stone, side_rgb
def sample_map_uv(field: np.ndarray, u: float, v: float) -> float:
    h, w = field.shape
    px = int(np.clip(round(u * (w - 1)), 0, w - 1))
    py = int(np.clip(round(v * (h - 1)), 0, h - 1))
    return float(field[py, px])


def build_moth_stone_mesh(
    contour_uv: list[tuple[float, float]],
    moth_mask: np.ndarray,
    moss_mask: np.ndarray,
    tex_paths: dict[str, str],
) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    n = len(contour_uv)
    cu = sum(p[0] for p in contour_uv) / n
    cv = sum(p[1] for p in contour_uv) / n
    avg_r = sum(math.hypot(p[0] - cu, p[1] - cv) for p in contour_uv) / n
    scale = (TARGET_DIAMETER * 0.5) / max(avg_r, 1e-4)

    def uv_to_xy(u: float, v: float, r_mul: float = 1.0) -> tuple[float, float]:
        du = (u - cu) * r_mul
        dv = (v - cv) * r_mul
        return du * scale, dv * scale

    def relief_z(u: float, v: float, edge_fade: float) -> float:
        moss_h = sample_map_uv(moss_mask, u, v) * 0.032 * edge_fade
        moth_d = sample_map_uv(moth_mask, u, v) * 0.011
        return SLAB_HEIGHT + moss_h - moth_d

    # Build a clean 2-slot material or atlas? Keep **1 DRAW CALL** by using a 1024x512 atlas:
    #   U in [0.0, 0.5] -> top-down exact moth-stone projection (albedo/emissive/normal/rough)
    #   U in [0.5, 1.0] -> clean weathered chiseled rock wall strip with grounded AO!
    def to_top_uv(u: float, v: float) -> tuple[float, float]:
        return (u * 0.5, v)

    def to_side_uv(i_idx: int, frac_y: float) -> tuple[float, float]:
        return (0.52 + ((i_idx / n) * 0.46), frac_y)

    # Outer rim bevel curves slightly down to frame the stone slab like the reference.
    ring_fracs = [0.22, 0.44, 0.66, 0.85, 0.94, 0.99]
    rings_verts: list[list[bmesh.types.BMVert]] = []
    rings_uv: list[list[tuple[float, float]]] = []

    cx_v = bm.verts.new((0.0, 0.0, relief_z(cu, cv, 0.5)))

    for rf in ring_fracs:
        rv: list[bmesh.types.BMVert] = []
        ruv: list[tuple[float, float]] = []
        for i, (u, v) in enumerate(contour_uv):
            ru = cu + (u - cu) * rf
            rv_coord = cv + (v - cv) * rf
            if rf >= 0.99:
                x, y = uv_to_xy(u, v, 0.995)
                z = SLAB_HEIGHT * 0.78
            elif rf >= 0.94:
                x, y = uv_to_xy(u, v, 0.95)
                z = relief_z(ru, rv_coord, 0.85) - 0.008
            else:
                x, y = uv_to_xy(ru, rv_coord, 1.0)
                z = relief_z(ru, rv_coord, min(1.0, rf * 1.15))
            rv.append(bm.verts.new((x, y, z)))
            ruv.append(to_top_uv(ru, rv_coord))
        rings_verts.append(rv)
        rings_uv.append(ruv)

    # Chunky chiseled rock skirt matching the middle side view of 1c4a249a.png.
    mid_verts: list[bmesh.types.BMVert] = []
    bot_verts: list[bmesh.types.BMVert] = []
    for i, (u, v) in enumerate(contour_uv):
        jitter = 1.0 + math.sin(i * 2.1) * 0.028
        mx, my = uv_to_xy(u, v, 1.015 * jitter)
        mid_verts.append(bm.verts.new((mx, my, SLAB_HEIGHT * 0.42)))

        bx, by = uv_to_xy(u, v, 0.92 * (1.0 + math.cos(i * 1.7) * 0.015))
        bot_verts.append(bm.verts.new((bx, by, 0.0)))

    def make_tri_uv(v0, v1, v2, uv0, uv1, uv2):
        f = bm.faces.new((v0, v1, v2))
        f.smooth = False
        f.loops[0][uv_layer].uv = uv0
        f.loops[1][uv_layer].uv = uv1
        f.loops[2][uv_layer].uv = uv2

    def make_quad_uv(v0, v1, v2, v3, uv0, uv1, uv2, uv3):
        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = False
        f.loops[0][uv_layer].uv = uv0
        f.loops[1][uv_layer].uv = uv1
        f.loops[2][uv_layer].uv = uv2
        f.loops[3][uv_layer].uv = uv3

    # Center fan
    for i in range(n):
        j = (i + 1) % n
        make_tri_uv(cx_v, rings_verts[0][i], rings_verts[0][j], to_top_uv(cu, cv), rings_uv[0][i], rings_uv[0][j])

    # Concentric top rings + bevel shoulder (excluding outer cliff wall strip)
    for r_idx in range(len(ring_fracs) - 1):
        for i in range(n):
            j = (i + 1) % n
            make_quad_uv(
                rings_verts[r_idx][i],
                rings_verts[r_idx + 1][i],
                rings_verts[r_idx + 1][j],
                rings_verts[r_idx][j],
                rings_uv[r_idx][i],
                rings_uv[r_idx + 1][i],
                rings_uv[r_idx + 1][j],
                rings_uv[r_idx][j],
            )

    # Outer chiseled rock wall mapped cleanly to right half of atlas (ZERO ink halos!)
    outer_top = rings_verts[-1]
    for i in range(n):
        j = (i + 1) % n
        i_next = i + 1
        make_quad_uv(
            outer_top[i], mid_verts[i], mid_verts[j], outer_top[j],
            to_side_uv(i, 0.96), to_side_uv(i, 0.48), to_side_uv(i_next, 0.48), to_side_uv(i_next, 0.96),
        )
        make_quad_uv(
            mid_verts[i], bot_verts[i], bot_verts[j], mid_verts[j],
            to_side_uv(i, 0.48), to_side_uv(i, 0.04), to_side_uv(i_next, 0.04), to_side_uv(i_next, 0.48),
        )

    # Flat bottom cap at Z = 0 mapped to dark grounded stone in side atlas
    bc_v = bm.verts.new((0.0, 0.0, 0.0))
    for i in range(n):
        j = (i + 1) % n
        make_tri_uv(bc_v, bot_verts[j], bot_verts[i], (0.75, 0.08), (0.72, 0.05), (0.78, 0.05))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Ensure flat shading across chiseled rock facets + smooth top slightly? Flat looks super crisp!
    mesh = bpy.data.meshes.new("PROP_MOTH_STONE_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("PROP_MOTH_STONE", mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Create single packed PBR material (1 draw call!).
    mat = bpy.data.materials.new(name="M_MothStone")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.02
    bsdf.inputs["Emission Strength"].default_value = 1.65
    nt.links.new(bsdf.outputs["BSDF"], out_node.inputs["Surface"])

    tex_albedo = nt.nodes.new("ShaderNodeTexImage")
    tex_albedo.image = bpy.data.images.load(tex_paths["albedo"])
    tex_albedo.image.colorspace_settings.name = "sRGB"
    tex_albedo.image.pack()
    nt.links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])

    tex_rough = nt.nodes.new("ShaderNodeTexImage")
    tex_rough.image = bpy.data.images.load(tex_paths["roughness"])
    tex_rough.image.colorspace_settings.name = "Non-Color"
    tex_rough.image.pack()
    nt.links.new(tex_rough.outputs["Color"], bsdf.inputs["Roughness"])

    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = bpy.data.images.load(tex_paths["normal"])
    tex_norm.image.colorspace_settings.name = "Non-Color"
    tex_norm.image.pack()
    norm_map = nt.nodes.new("ShaderNodeNormalMap")
    norm_map.inputs["Strength"].default_value = 1.35
    nt.links.new(tex_norm.outputs["Color"], norm_map.inputs["Color"])
    nt.links.new(norm_map.outputs["Normal"], bsdf.inputs["Normal"])

    tex_emis = nt.nodes.new("ShaderNodeTexImage")
    tex_emis.image = bpy.data.images.load(tex_paths["emissive"])
    tex_emis.image.colorspace_settings.name = "sRGB"
    tex_emis.image.pack()
    nt.links.new(tex_emis.outputs["Color"], bsdf.inputs["Emission Color"])

    obj.data.materials.append(mat)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        use_selection=True,
    )
    print(f"EXPORTED {OUT_GLB}  verts={len(mesh.vertices)}  polys={len(mesh.polygons)}")


def main() -> None:
    full = load_rgba_array(REF_PNG)
    rgb, stone_mask = extract_left_topdown_view(full)
    moth_mask, moss_mask = compute_masks(rgb, stone_mask)

    # Dilate real edge colors outward so beveled sides & mipmaps stay seamless.
    albedo_rgb = dilate_colors(rgb, stone_mask, iterations=20)
    albedo_rgba = np.concatenate([albedo_rgb, np.ones((*stone_mask.shape, 1), dtype=np.float32)], axis=2)

    # Emissive map isolates ONLY the glowing cyan Luna-moth runes.
    emissive_rgb = rgb * (moth_mask[..., None] * 1.15)
    emissive_rgba = np.concatenate([emissive_rgb, np.ones((*stone_mask.shape, 1), dtype=np.float32)], axis=2)

    normal_rgba, rough_rgba, _ = build_normal_and_roughness(albedo_rgb, stone_mask, moth_mask, moss_mask)
    contour_uv = trace_radial_contour(stone_mask, num_angles=40)

    # Pack top projection (left half) + clean weathered stone side strip (right half) -> 1024x512 atlas!
    _, side_rgb = build_atlas_and_side_colors(albedo_rgb, stone_mask, moss_mask)
    side_rgba = np.concatenate([side_rgb, np.ones((*stone_mask.shape, 1), dtype=np.float32)], axis=2)

    albedo_atlas = np.concatenate([albedo_rgba, side_rgba], axis=1)
    black_half = np.concatenate(
        [np.zeros_like(side_rgb), np.ones((*stone_mask.shape, 1), dtype=np.float32)], axis=2
    )
    emissive_atlas = np.concatenate([emissive_rgba, black_half], axis=1)

    flat_normal = np.zeros_like(normal_rgba)
    flat_normal[..., 0] = 0.5
    flat_normal[..., 1] = 0.5
    flat_normal[..., 2] = 1.0
    flat_normal[..., 3] = 1.0
    normal_atlas = np.concatenate([normal_rgba, flat_normal], axis=1)

    side_rough = np.full_like(rough_rgba, 0.88)
    side_rough[..., 3] = 1.0
    rough_atlas = np.concatenate([rough_rgba, side_rough], axis=1)

    with tempfile.TemporaryDirectory() as tmp:
        tex_paths = {
            "albedo": os.path.join(tmp, "moth_stone_albedo.png"),
            "emissive": os.path.join(tmp, "moth_stone_emissive.png"),
            "normal": os.path.join(tmp, "moth_stone_normal.png"),
            "roughness": os.path.join(tmp, "moth_stone_roughness.png"),
        }
        save_rgba_png(albedo_atlas, tex_paths["albedo"], "sRGB")
        save_rgba_png(emissive_atlas, tex_paths["emissive"], "sRGB")
        save_rgba_png(normal_atlas, tex_paths["normal"], "Non-Color")
        save_rgba_png(rough_atlas, tex_paths["roughness"], "Non-Color")
        build_moth_stone_mesh(contour_uv, moth_mask, moss_mask, tex_paths)


if __name__ == "__main__":
    main()
