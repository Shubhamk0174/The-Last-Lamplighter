"""
Clean handcrafted Blender 5.3.1 geometry library for architectural, prop & vehicle GLBs.
NO visual-hull hacks, NO photo-projection seams — pure manifold 3D topology with
subtle vertex colors + shared PBR materials so every asset renders cleanly from 360°
in minimal draw calls (1–4 per asset).

Blender coordinate convention: +X right, -Y front (maps to glTF +Z Front), +Z up.
"""

from __future__ import annotations

import math
import os
import random
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(hex_color: int) -> tuple[float, float, float, float]:
    def ch(v: float) -> float:
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    r = ((hex_color >> 16) & 0xFF) / 255.0
    g = ((hex_color >> 8) & 0xFF) / 255.0
    b = (hex_color & 0xFF) / 255.0
    return (ch(r), ch(g), ch(b), 1.0)


def tint_rgba(hex_color: int, factor: float) -> tuple[float, float, float, float]:
    r, g, b, a = srgb_to_linear(hex_color)
    return (
        max(0.0, min(1.0, r * factor)),
        max(0.0, min(1.0, g * factor)),
        max(0.0, min(1.0, b * factor)),
        a,
    )


def create_vertex_color_material(
    name: str,
    roughness: float = 0.85,
    metallic: float = 0.04,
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
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"

    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])

    if emission_strength > 0.0:
        nt.links.new(attr.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


class CraftBuilder:
    """Collects crisp multi-part geometry grouped into clean shared vertex-colored material slots."""

    def __init__(self, asset_name: str, seed: int = 101):
        self.asset_name = asset_name
        self.rng = random.Random(seed)
        self.bm = bmesh.new()
        self.col_layer = self.bm.loops.layers.color.new("Col")
        self.materials: list[bpy.types.Material] = []
        self.mat_slots: dict[str, int] = {}

        # Standard 4 shared PBR buckets (max 4 draw calls per asset!).
        self.add_mat("matte", create_vertex_color_material(f"{asset_name}_Matte", 0.88, 0.02))
        self.add_mat("painted", create_vertex_color_material(f"{asset_name}_Painted", 0.68, 0.06))
        self.add_mat("metal", create_vertex_color_material(f"{asset_name}_Metal", 0.34, 0.62))
        self.add_mat(
            "emissive",
            create_vertex_color_material(f"{asset_name}_Emissive", 0.35, 0.02, emission_strength=0.65),
        )

    def add_mat(self, key: str, mat: bpy.types.Material) -> int:
        idx = len(self.materials)
        self.materials.append(mat)
        self.mat_slots[key] = idx
        return idx

    def _paint_faces(
        self,
        faces: list[bmesh.types.BMFace],
        hex_color: int,
        slot: str = "matte",
        jitter: float = 0.05,
        ao_base_z: float | None = None,
        ao_height: float = 0.0,
        ao_strength: float = 0.0,
        smooth: bool = False,
    ) -> None:
        mat_idx = self.mat_slots[slot]
        for f in faces:
            f.material_index = mat_idx
            f.smooth = smooth
            face_var = 1.0 + (self.rng.random() - 0.5) * 2.0 * jitter
            for loop in f.loops:
                lum = face_var
                if ao_base_z is not None and ao_height > 0.0 and ao_strength > 0.0:
                    t = max(0.0, min(1.0, (loop.vert.co.z - ao_base_z) / ao_height))
                    lum *= 1.0 - ao_strength * ((1.0 - t) ** 2)
                loop[self.col_layer] = tint_rgba(hex_color, lum)

    def box(
        self,
        size: tuple[float, float, float],
        pos: tuple[float, float, float],
        hex_color: int,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        slot: str = "matte",
        bevel: float = 0.0,
        jitter: float = 0.05,
        ao_base_z: float | None = None,
        ao_height: float = 0.0,
        ao_strength: float = 0.0,
    ) -> None:
        sx, sy, sz = size
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        bmesh.ops.scale(tmp, vec=(sx, sy, sz), verts=tmp.verts)
        if bevel > 0.0:
            b = min(bevel, sx * 0.25, sy * 0.25, sz * 0.25)
            bmesh.ops.bevel(
                tmp,
                geom=list(tmp.edges),
                offset=b,
                segments=1,
                affect="EDGES",
                clamp_overlap=True,
            )
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge_tmp(tmp, hex_color, slot, jitter, ao_base_z, ao_height, ao_strength, False)

    def cyl(
        self,
        r_top: float,
        r_bot: float,
        height: float,
        segs: int,
        pos: tuple[float, float, float],
        hex_color: int,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        slot: str = "matte",
        jitter: float = 0.05,
        ao_base_z: float | None = None,
        ao_height: float = 0.0,
        ao_strength: float = 0.0,
        smooth: bool = False,
    ) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_cone(
            tmp,
            cap_ends=True,
            cap_tris=False,
            segments=segs,
            radius1=r_bot,
            radius2=r_top,
            depth=height,
        )
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge_tmp(tmp, hex_color, slot, jitter, ao_base_z, ao_height, ao_strength, smooth)

    def sphere(
        self,
        radius: float,
        pos: tuple[float, float, float],
        hex_color: int,
        scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
        subdiv: int = 1,
        slot: str = "matte",
        jitter: float = 0.05,
        smooth: bool = False,
    ) -> None:
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=radius)
        bmesh.ops.scale(tmp, vec=scale, verts=tmp.verts)
        bmesh.ops.transform(tmp, matrix=Matrix.Translation(pos), verts=tmp.verts)
        self._merge_tmp(tmp, hex_color, slot, jitter, None, 0.0, 0.0, smooth)

    def torus(
        self,
        major_r: float,
        minor_r: float,
        major_segs: int,
        minor_segs: int,
        pos: tuple[float, float, float],
        hex_color: int,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        arc: float = math.pi * 2.0,
        slot: str = "matte",
        jitter: float = 0.04,
    ) -> None:
        tmp = bmesh.new()
        closed = abs(arc - math.pi * 2.0) < 0.02
        ring_count = major_segs if closed else major_segs + 1
        rings: list[list[bmesh.types.BMVert]] = []
        for i in range(ring_count):
            a = (i / major_segs) * arc
            ca, sa = math.cos(a), math.sin(a)
            ring: list[bmesh.types.BMVert] = []
            for j in range(minor_segs):
                b = (j / minor_segs) * math.pi * 2.0
                r = major_r + math.cos(b) * minor_r
                z = math.sin(b) * minor_r
                ring.append(tmp.verts.new((ca * r, sa * r, z)))
            rings.append(ring)
        for i in range(major_segs):
            r0 = rings[i]
            r1 = rings[(i + 1) % ring_count]
            for j in range(minor_segs):
                jn = (j + 1) % minor_segs
                tmp.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
        if not closed:
            tmp.faces.new(list(reversed(rings[0])))
            tmp.faces.new(rings[-1])
        mat = Matrix.Translation(pos) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(tmp, matrix=mat, verts=tmp.verts)
        self._merge_tmp(tmp, hex_color, slot, jitter, None, 0.0, 0.0, False)

    def tube(
        self,
        points: list[tuple[float, float, float]],
        radius: float,
        segs: int,
        hex_color: int,
        slot: str = "matte",
        jitter: float = 0.04,
        closed: bool = False,
    ) -> None:
        pts = [Vector(p) for p in points]
        n = len(pts)
        if n < 2:
            return
        tmp = bmesh.new()
        rings: list[list[bmesh.types.BMVert]] = []
        for i, p in enumerate(pts):
            if i == 0:
                tangent = (pts[1] - pts[0]).normalized()
            elif i == n - 1:
                tangent = (pts[-1] - pts[-2]).normalized()
            else:
                tangent = (pts[i + 1] - pts[i - 1]).normalized()
            up = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            side = tangent.cross(up).normalized()
            norm = side.cross(tangent).normalized()
            ring: list[bmesh.types.BMVert] = []
            for j in range(segs):
                a = (j / segs) * math.pi * 2.0
                off = side * (math.cos(a) * radius) + norm * (math.sin(a) * radius)
                ring.append(tmp.verts.new(p + off))
            rings.append(ring)
        seg_count = n if closed else n - 1
        for i in range(seg_count):
            r0 = rings[i]
            r1 = rings[(i + 1) % n]
            for j in range(segs):
                jn = (j + 1) % segs
                tmp.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
        if not closed:
            tmp.faces.new(list(reversed(rings[0])))
            tmp.faces.new(rings[-1])
        self._merge_tmp(tmp, hex_color, slot, jitter, None, 0.0, 0.0, False)

    def prism_xz(
        self,
        profile_xz: list[tuple[float, float]],
        depth_y: float,
        pos_y: float,
        hex_color: int,
        slot: str = "matte",
        jitter: float = 0.04,
    ) -> None:
        """Extrudes a 2D (x, z) polygon along Y centered at `pos_y`."""
        tmp = bmesh.new()
        hy = depth_y * 0.5
        front = [tmp.verts.new((x, pos_y - hy, z)) for x, z in profile_xz]
        back = [tmp.verts.new((x, pos_y + hy, z)) for x, z in profile_xz]
        n = len(profile_xz)
        tmp.faces.new(front)
        tmp.faces.new(list(reversed(back)))
        for i in range(n):
            j = (i + 1) % n
            tmp.faces.new((front[j], front[i], back[i], back[j]))
        self._merge_tmp(tmp, hex_color, slot, jitter, None, 0.0, 0.0, False)

    def _merge_tmp(
        self,
        tmp: bmesh.types.BMesh,
        hex_color: int,
        slot: str,
        jitter: float,
        ao_base_z: float | None,
        ao_height: float,
        ao_strength: float,
        smooth: bool,
    ) -> None:
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        v_map: dict[int, bmesh.types.BMVert] = {}
        for v in tmp.verts:
            v_map[v.index] = self.bm.verts.new(v.co)
        created: list[bmesh.types.BMFace] = []
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([v_map[v.index] for v in f.verts])
                created.append(nf)
            except ValueError:
                pass
        self._paint_faces(created, hex_color, slot, jitter, ao_base_z, ao_height, ao_strength, smooth)
        tmp.free()

    def shift_all(self, dx: float, dy: float, dz: float) -> None:
        """Shifts every vertex so the object's local origin lands at its exact hinge/axle pivot."""
        offset = Vector((dx, dy, dz))
        for v in self.bm.verts:
            v.co += offset

    def to_object(
        self,
        obj_name: str | None = None,
        ground_to_zero: bool = False,
        location: tuple[float, float, float] = (0.0, 0.0, 0.0),
        parent: bpy.types.Object | None = None,
        strip_unused_mats: bool = True,
    ) -> bpy.types.Object:
        """Finalizes this builder into a linked Blender object while preserving its local pivot."""
        name = obj_name or self.asset_name
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        if ground_to_zero and len(self.bm.verts) > 0:
            min_z = min(v.co.z for v in self.bm.verts)
            for v in self.bm.verts:
                v.co.z -= min_z

        used_slots: list[int] = sorted({f.material_index for f in self.bm.faces}) if strip_unused_mats else list(range(len(self.materials)))
        if strip_unused_mats and len(used_slots) < len(self.materials):
            remap = {old_i: new_i for new_i, old_i in enumerate(used_slots)}
            for f in self.bm.faces:
                f.material_index = remap[f.material_index]
            mats_to_add = [self.materials[i] for i in used_slots]
        else:
            mats_to_add = list(self.materials)

        mesh = bpy.data.meshes.new(f"{name}_Mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()

        if "Col" in mesh.color_attributes:
            mesh.color_attributes.active_color = mesh.color_attributes["Col"]
            mesh.color_attributes.render_color_index = list(mesh.color_attributes.keys()).index("Col")

        for mat in mats_to_add:
            mesh.materials.append(mat)

        obj = bpy.data.objects.new(name, mesh)
        obj.location = Vector(location)
        bpy.context.collection.objects.link(obj)
        if parent is not None:
            obj.parent = parent
            obj.matrix_parent_inverse = Matrix.Identity(4)
        return obj

    def finalize_and_export(self, out_glb_path: str, ground_to_zero: bool = True) -> None:
        obj = self.to_object(self.asset_name, ground_to_zero=ground_to_zero, strip_unused_mats=True)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)

        os.makedirs(os.path.dirname(out_glb_path), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=out_glb_path,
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
        mesh = obj.data
        tris = sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)
        print(f"EXPORTED {out_glb_path}  verts={len(mesh.vertices)}  tris={tris}")


def add_nla_keyframes(
    obj: bpy.types.Object,
    clip_name: str,
    keys: dict[str, list[tuple[int, tuple[float, float, float]]]],
    interpolation: str = "LINEAR",
) -> None:
    """
    Bakes keyed local transform tracks onto a dedicated NLA track named `clip_name`.
    `keys` maps Blender data_path ('rotation_euler', 'location', 'scale') -> [(frame, (x, y, z)), ...].
    """
    obj.rotation_mode = "XYZ"
    if obj.animation_data is None:
        obj.animation_data_create()

    action = bpy.data.actions.new(name=f"{obj.name}_{clip_name}")
    obj.animation_data.action = action

    frame_min = 10**9
    frame_max = -10**9
    for data_path, samples in keys.items():
        for frame, values in samples:
            frame_min = min(frame_min, frame)
            frame_max = max(frame_max, frame)
            setattr(obj, data_path, values)
            obj.keyframe_insert(data_path=data_path, frame=frame)

    # Set interpolation cleanly on all fcurves (Blender 5.x layered action API fallback safe).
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

    # Reset object rest pose to frame 0/first sample & push action into its own NLA track.
    if frame_min < frame_max:
        bpy.context.scene.frame_start = min(bpy.context.scene.frame_start, frame_min) if bpy.context.scene.frame_start > 0 else frame_min
        bpy.context.scene.frame_end = max(bpy.context.scene.frame_end, frame_max)
    for data_path, samples in keys.items():
        if samples:
            setattr(obj, data_path, samples[0][1])

    track = obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, frame_min if frame_min < 10**9 else 1, action)
    strip.name = clip_name
    obj.animation_data.action = None


def export_assembly(
    root_obj: bpy.types.Object,
    objects: list[bpy.types.Object],
    out_glb_path: str,
    export_animations: bool = True,
    export_texcoords: bool = False,
) -> None:
    """
    Exports a hierarchical multi-object GLB preserving local pivot origins (`export_apply=False`)
    and baking NLA tracks as named glTF animation clips (`export_animation_mode='NLA_TRACKS'`).
    """
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root_obj

    os.makedirs(os.path.dirname(out_glb_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_texcoords=export_texcoords,
        export_normals=True,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=True,
        export_materials="EXPORT",
        export_animations=export_animations,
        export_animation_mode="NLA_TRACKS" if export_animations else "ACTIONS",
        export_nla_strips_merged_animation_name="Animation",
        export_optimize_animation_size=True,
        export_force_sampling=True,
        export_def_bones=False,
        use_selection=True,
    )
    total_tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
        for obj in objects
        if obj.type == "MESH"
    )
    print(f"EXPORTED {out_glb_path}  objects={len(objects)}  tris={total_tris}  anims={export_animations}")


def add_stone_course_ring(
    cb: CraftBuilder,
    w: float,
    d: float,
    z_bot: float,
    z_top: float,
    stone_palette: list[int],
    skip_front_door_w: float = 0.0,
) -> None:
    """Adds real staggered protruding ashlar stone foundation blocks around all 4 walls."""
    h = z_top - z_bot
    zc = (z_bot + z_top) * 0.5
    rng = cb.rng

    def run_wall(length: float, is_x: bool, sign: float, skip_center: float) -> None:
        # 2 staggered rows of chunky beveled stones
        for row in range(2):
            rh = h * 0.48
            rz = z_bot + rh * 0.5 + row * (h * 0.52)
            cursor = -length * 0.5 + (0.28 if row == 1 else 0.0)
            while cursor < length * 0.5:
                sw = rng.uniform(0.55, 0.92)
                cx = cursor + sw * 0.5
                if cx > length * 0.5 + 0.08:
                    break
                if skip_center > 0.0 and abs(cx) < skip_center * 0.5 + 0.05:
                    cursor += sw + 0.04
                    continue
                actual_w = min(sw, length * 0.5 + 0.14 - cursor)
                if actual_w < 0.2:
                    break
                depth = rng.uniform(0.28, 0.36)
                out_off = (d * 0.5 if is_x else w * 0.5) + depth * 0.18 + rng.uniform(-0.02, 0.04)
                pos = (cx, sign * out_off, rz) if is_x else (sign * out_off, cx, rz)
                size = (actual_w - 0.03, depth, rh - 0.02) if is_x else (depth, actual_w - 0.03, rh - 0.02)
                cb.box(
                    size,
                    pos,
                    rng.choice(stone_palette),
                    bevel=0.04,
                    jitter=0.06,
                    ao_base_z=z_bot,
                    ao_height=0.35,
                    ao_strength=0.25,
                )
                cursor += sw + 0.02

    run_wall(w + 0.2, True, -1.0, skip_front_door_w)
    run_wall(w + 0.2, True, 1.0, 0.0)
    run_wall(d + 0.2, False, -1.0, 0.0)
    run_wall(d + 0.2, False, 1.0, 0.0)
    _ = zc


def add_storybook_shingle_roof(
    cb: CraftBuilder,
    width: float,
    depth: float,
    eave_z: float,
    peak_rise: float,
    overhang_x: float,
    overhang_y: float,
    shingle_colors: list[int],
    trim_color: int,
    sag: float = 0.22,
    rows: int = 8,
    cols: int = 11,
) -> None:
    """
    Builds an iconic storybook gently-sagging gable roof with real staggered overlapping
    beveled shingle/tile rows, curved ridge cap tiles, and chunky bargeboards!
    """
    half_w = width * 0.5 + overhang_x
    half_d = depth * 0.5 + overhang_y

    def ridge_z(y: float) -> float:
        t = (y / max(half_d, 0.01))
        return eave_z + peak_rise - sag * (1.0 - t * t)

    def slope_pt(side: float, frac_down: float, y: float) -> tuple[float, float, float]:
        # Gentle fairy-tale concave swoop toward eaves, starting slightly above wall plate!
        swoop = 0.12 * (frac_down * (1.0 - frac_down)) * 4.0
        x = side * half_w * frac_down
        z = (
            ridge_z(y)
            - (peak_rise + overhang_x * (peak_rise / (width * 0.5))) * frac_down
            - swoop * 0.35
            + 0.08
        )
        return (x, y, z)

    # Solid dark roof backing deck so no sky ever leaks between individual tiles.
    segs_y = 6
    for side in (-1.0, 1.0):
        for iy in range(segs_y):
            y0 = -half_d + (2.0 * half_d * iy) / segs_y
            y1 = -half_d + (2.0 * half_d * (iy + 1)) / segs_y
            ym = (y0 + y1) * 0.5
            p_top = slope_pt(side, 0.0, ym)
            p_bot = slope_pt(side, 1.0, ym)
            mx = (p_top[0] + p_bot[0]) * 0.5
            # Keep roof backing deck tucked well underneath all overlapping curved shingle tiles!
            mz = (p_top[2] + p_bot[2]) * 0.5 - 0.26
            run = abs(p_bot[0] - p_top[0])
            rise = p_top[2] - p_bot[2]
            length = math.hypot(run, rise) + 0.08
            ang_y = side * math.atan2(rise, run)
            cb.box(
                (length, (y1 - y0) + 0.06, 0.16),
                (mx, ym, mz),
                trim_color,
                rot=(0.0, ang_y, 0.0),
                jitter=0.03,
            )

    # Overlapping staggered beveled shingle / terracotta tiles on BOTH slopes!
    tile_d = (half_d * 2.0) / cols
    for side in (-1.0, 1.0):
        for r in range(rows):
            f0 = r / rows
            f1 = (r + 1.12) / rows
            y_offset = (tile_d * 0.45) if (r % 2 == 1) else 0.0
            for c in range(cols + (1 if r % 2 == 1 else 0)):
                ym = -half_d + (c + 0.5) * tile_d - y_offset
                if ym < -half_d - 0.04 or ym > half_d + 0.04:
                    continue
                actual_td = min(tile_d * 1.12, (half_d + 0.14 - abs(ym)) * 2.0 + tile_d * 0.35)
                if actual_td < 0.18:
                    continue
                p_top = slope_pt(side, f0, ym)
                p_bot = slope_pt(side, min(1.04, f1), ym)
                run = abs(p_bot[0] - p_top[0])
                rise = p_top[2] - p_bot[2]
                t_len = math.hypot(run, rise) + 0.12
                ang_y = side * math.atan2(rise, run) - side * 0.032  # clean overlap tilt with zero gaps!
                cx = (p_top[0] + p_bot[0]) * 0.5
                cz = (p_top[2] + p_bot[2]) * 0.5 + 0.09 + cb.rng.uniform(-0.005, 0.008)
                cb.box(
                    (t_len, actual_td, 0.14),
                    (cx, ym, cz),
                    cb.rng.choice(shingle_colors),
                    rot=(cb.rng.uniform(-0.012, 0.012), ang_y, 0.0),
                    slot="painted",
                    bevel=0.0,
                    jitter=0.06,
                )

    # Chunky ridge cap tiles running along the sagging crest!
    ridge_count = cols
    for ic in range(ridge_count):
        ym = -half_d + (ic + 0.5) * (half_d * 2.0 / ridge_count)
        rz = ridge_z(ym) + 0.11
        cb.box(
            (0.46, (half_d * 2.0 / ridge_count) + 0.04, 0.24),
            (0.0, ym, rz),
            shingle_colors[0],
            slot="painted",
            bevel=0.05,
            jitter=0.05,
        )

    # Heavy curved bargeboards framing front (-Y) and back (+Y) gables.
    for sy in (-1.0, 1.0):
        by = sy * (half_d + 0.04)
        for side in (-1.0, 1.0):
            p_top = slope_pt(side, 0.0, by)
            p_bot = slope_pt(side, 1.02, by)
            run = abs(p_bot[0] - p_top[0])
            rise = p_top[2] - p_bot[2]
            b_len = math.hypot(run, rise) + 0.12
            ang_y = side * math.atan2(rise, run)
            cb.box(
                (b_len, 0.2, 0.28),
                ((p_top[0] + p_bot[0]) * 0.5, by, (p_top[2] + p_bot[2]) * 0.5 - 0.1),
                trim_color,
                rot=(0.0, ang_y, 0.0),
                bevel=0.025,
                jitter=0.04,
            )
        # Carved apex crest block
        cb.box((0.46, 0.26, 0.44), (0.0, by, ridge_z(by) - 0.12), trim_color, bevel=0.04)


def add_curved_brace(
    cb: CraftBuilder,
    p0: tuple[float, float, float],
    ctrl: tuple[float, float, float],
    p1: tuple[float, float, float],
    radius: float,
    hex_color: int,
    steps: int = 5,
) -> None:
    pts: list[tuple[float, float, float]] = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt * mt * p0[0] + 2 * mt * t * ctrl[0] + t * t * p1[0]
        y = mt * mt * p0[1] + 2 * mt * t * ctrl[1] + t * t * p1[1]
        z = mt * mt * p0[2] + 2 * mt * t * ctrl[2] + t * t * p1[2]
        pts.append((x, y, z))
    cb.tube(pts, radius, 6, hex_color, jitter=0.03)


def add_mullion_window(
    cb: CraftBuilder,
    w: float,
    h: float,
    pos: tuple[float, float, float],
    rot_z: float,
    timber: int,
    glass: int,
    glass_slot: str = "painted",
) -> None:
    cx, cy, cz = pos
    cos_r, sin_r = math.cos(rot_z), math.sin(rot_z)

    def local(lx: float, ly: float, lz: float) -> tuple[float, float, float]:
        return (cx + lx * cos_r - ly * sin_r, cy + lx * sin_r + ly * cos_r, cz + lz)

    # Glass pane recessed slightly inside wooden frame
    cb.box((w - 0.08, 0.06, h - 0.08), local(0, 0.02, 0), glass, rot=(0, 0, rot_z), slot=glass_slot, jitter=0.02)
    # Top lintel, protruding sill, side jambs, cross mullions
    cb.box((w + 0.22, 0.16, 0.14), local(0, -0.05, h * 0.5), timber, rot=(0, 0, rot_z), bevel=0.02)
    cb.box((w + 0.28, 0.22, 0.14), local(0, -0.08, -h * 0.5), timber, rot=(0, 0, rot_z), bevel=0.02)
    for sx in (-1.0, 1.0):
        cb.box((0.12, 0.15, h + 0.04), local(sx * w * 0.5, -0.04, 0), timber, rot=(0, 0, rot_z), bevel=0.015)
    cb.box((0.06, 0.11, h - 0.06), local(0, -0.03, 0), timber, rot=(0, 0, rot_z))
    cb.box((w - 0.06, 0.11, 0.06), local(0, -0.03, 0), timber, rot=(0, 0, rot_z))
