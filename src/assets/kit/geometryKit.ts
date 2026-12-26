import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetColliderHint, AssetHandle } from '../types';
import { createMaterialBuckets, type MaterialBucket, type MaterialPaletteSet } from './materials';
import { computeAssetStats } from './metrics';

/** Deterministic mulberry32 PRNG so asset color jitter & organic displacement never flicker. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface VertexColorOptions {
  /** Subtle per-triangle tonal jitter amount (0–0.12). Default: 0.028. */
  jitter?: number;
  /** Ambient occlusion darkening near `aoBaseY` up to `aoBaseY + aoHeight`. */
  aoBaseY?: number;
  aoHeight?: number;
  aoStrength?: number;
  /** Slight upward-facing sun warmth (or cool underside tint). Default: 0.06. */
  normalShade?: number;
  /** Optional world-space top tint (e.g. moss cap on rocks/roofs). */
  topTintHex?: number;
  topTintThreshold?: number;
  topTintStrength?: number;
  seed?: number;
}

/**
 * Converts a BufferGeometry to crisp flat-shaded non-indexed form with baked
 * per-vertex colors (base tint + per-face handcrafted variation + grounded AO).
 */
export function bakeVertexAOAndColor(
  source: THREE.BufferGeometry,
  baseHex: number,
  options: VertexColorOptions = {},
): THREE.BufferGeometry {
  const geom = source.index ? source.toNonIndexed() : source.clone();
  geom.deleteAttribute('uv');
  geom.computeVertexNormals();

  const pos = geom.getAttribute('position');
  const norm = geom.getAttribute('normal');
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  const baseColor = new THREE.Color(baseHex);
  const topTint = options.topTintHex !== undefined ? new THREE.Color(options.topTintHex) : null;
  const tmpColor = new THREE.Color();

  const jitter = options.jitter ?? 0.028;
  const aoBaseY = options.aoBaseY ?? 0;
  const aoHeight = options.aoHeight ?? 0;
  const aoStrength = options.aoStrength ?? 0;
  const normalShade = options.normalShade ?? 0.06;
  const topThreshold = options.topTintThreshold ?? 0.72;
  const topStrength = options.topTintStrength ?? 0.35;
  const rng = createSeededRng(options.seed ?? 1337);

  for (let i = 0; i < count; i += 3) {
    // Per-triangle jitter gives crisp handcrafted faceted variation without noise textures.
    const faceShift = jitter > 0 ? (rng() - 0.5) * 2 * jitter : 0;

    for (let k = 0; k < 3; k += 1) {
      const vi = i + k;
      if (vi >= count) break;
      const py = pos.getY(vi);
      const ny = norm.getY(vi);

      let lum = 1 + faceShift + ny * normalShade;

      if (aoStrength > 0 && aoHeight > 0) {
        const t = THREE.MathUtils.clamp((py - aoBaseY) / aoHeight, 0, 1);
        lum *= 1 - aoStrength * (1 - t) * (1 - t);
      }

      tmpColor.copy(baseColor);
      if (topTint && ny > topThreshold) {
        const blend = THREE.MathUtils.clamp(
          ((ny - topThreshold) / (1 - topThreshold)) * topStrength,
          0,
          1,
        );
        tmpColor.lerp(topTint, blend);
      }
      tmpColor.multiplyScalar(THREE.MathUtils.clamp(lum, 0.35, 1.3));

      colors[vi * 3] = tmpColor.r;
      colors[vi * 3 + 1] = tmpColor.g;
      colors[vi * 3 + 2] = tmpColor.b;
    }
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

export interface ShapeOptions extends VertexColorOptions {
  bucket?: MaterialBucket;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  /** If true, keeps this mesh un-batched (for animated parts like windmill sails or limbs). */
  dynamic?: boolean;
  name?: string;
  parent?: THREE.Object3D;
}

/**
 * Creates a rounded/chamfered 2D rectangle shape centered at (0, 0).
 */
export function roundedRectShape(w: number, h: number, radius: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/**
 * Creates a toothed spur gear 2D Shape (for Windmill crank & Chapel mirror turntable).
 */
export function gearShape(
  outerRadius: number,
  innerRadius: number,
  teeth: number,
  holeRadius = 0,
): THREE.Shape {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.45;
    const a3 = a0 + step * 0.72;
    if (i === 0) {
      s.moveTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
    } else {
      s.lineTo(Math.cos(a0) * innerRadius, Math.sin(a0) * innerRadius);
    }
    s.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
    s.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    s.lineTo(Math.cos(a3) * innerRadius, Math.sin(a3) * innerRadius);
  }
  s.closePath();

  if (holeRadius > 0.001) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
    s.holes.push(hole);
  }
  return s;
}

/**
 * Creates a Gothic pointed arch `Path` usable as a hole in `ExtrudeGeometry`.
 */
export function gothicArchHole(
  cx: number,
  bottomY: number,
  width: number,
  springY: number,
  apexY: number,
): THREE.Path {
  const hw = width * 0.5;
  const p = new THREE.Path();
  p.moveTo(cx - hw, bottomY);
  p.lineTo(cx - hw, springY);
  p.quadraticCurveTo(cx - hw * 0.85, (springY + apexY) * 0.52, cx, apexY);
  p.quadraticCurveTo(cx + hw * 0.85, (springY + apexY) * 0.52, cx + hw, springY);
  p.lineTo(cx + hw, bottomY);
  p.closePath();
  return p;
}

/**
 * Builds catenary sag points between two 3D anchors (for pier/bridge/cliff ropes).
 */
export function catenaryPoints(
  from: [number, number, number],
  to: [number, number, number],
  sag: number,
  samples = 9,
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const x = THREE.MathUtils.lerp(from[0], to[0], t);
    const y = THREE.MathUtils.lerp(from[1], to[1], t) - 4 * sag * t * (1 - t);
    const z = THREE.MathUtils.lerp(from[2], to[2], t);
    pts.push(new THREE.Vector3(x, y, z));
  }
  return pts;
}

/**
 * Fluent procedural asset composer.
 * Collects parts per shared material bucket (`matte`, `painted`, `metal`, `glass`, `emissive`)
 * and merges static parts into **1 draw call per bucket** on `finalize()`, keeping assets
 * crisp, high-detail, and strictly optimized.
 */
export class AssetComposer {
  readonly id: string;
  readonly name: string;
  readonly root: THREE.Group;
  readonly materials: MaterialPaletteSet;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly extraMaterials: THREE.Material[] = [];
  private readonly staticBuckets = new Map<MaterialBucket, THREE.BufferGeometry[]>();
  private readonly colliders: AssetColliderHint[] = [];
  private readonly rigGroups: THREE.Group[] = [];
  private partSeed = 101;

  constructor(id: string, name: string, materials?: MaterialPaletteSet) {
    this.id = id;
    this.name = name;
    this.root = new THREE.Group();
    this.root.name = id;
    this.materials = materials ?? createMaterialBuckets();
    this.ownsMaterials = materials === undefined;
  }

  private readonly ownsMaterials: boolean;

  private nextSeed(override?: number): number {
    this.partSeed += 37;
    return override ?? this.partSeed;
  }

  addCollider(hint: AssetColliderHint): this {
    this.colliders.push(hint);
    return this;
  }

  /**
   * Registers an articulated sub-group (e.g., `head`, `leftArm`, `lanternSwing`).
   * On `finalize()`, direct static child meshes inside this group are merged
   * by shared material bucket (1 draw call per material inside that joint!),
   * preserving 100% articulation while cutting draw calls dramatically.
   */
  addRigGroup(group: THREE.Group): this {
    this.rigGroups.push(group);
    return this;
  }

  trackGeom<T extends THREE.BufferGeometry>(geom: T): T {
    this.geometries.push(geom);
    return geom;
  }

  trackMat<T extends THREE.Material>(mat: T): T {
    this.extraMaterials.push(mat);
    return mat;
  }

  /**
   * Adds a raw geometry into either the static merge bucket or as an un-batched dynamic mesh.
   * Returns the created `Mesh` only for `dynamic: true` parts (otherwise null).
   */
  addGeometry(
    rawGeom: THREE.BufferGeometry,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    const bucket = opts.bucket ?? 'matte';
    const baked = bakeVertexAOAndColor(rawGeom, hex, {
      ...opts,
      seed: this.nextSeed(opts.seed),
    });
    rawGeom.dispose();

    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3(...(opts.position ?? [0, 0, 0]));
    const euler = new THREE.Euler(...(opts.rotation ?? [0, 0, 0]));
    const quat = new THREE.Quaternion().setFromEuler(euler);
    const scale = new THREE.Vector3(...(opts.scale ?? [1, 1, 1]));
    mat4.compose(pos, quat, scale);

    if (opts.dynamic || opts.parent) {
      this.trackGeom(baked);
      const mesh = new THREE.Mesh(baked, this.materials.get(bucket));
      mesh.position.copy(pos);
      mesh.rotation.copy(euler);
      mesh.scale.copy(scale);
      mesh.castShadow = bucket !== 'glass' && bucket !== 'emissive';
      mesh.receiveShadow = true;
      if (opts.name) mesh.name = opts.name;
      (opts.parent ?? this.root).add(mesh);
      return mesh;
    }

    baked.applyMatrix4(mat4);
    const list = this.staticBuckets.get(bucket) ?? [];
    list.push(baked);
    this.staticBuckets.set(bucket, list);
    return null;
  }

  box(w: number, h: number, d: number, hex: number, opts: ShapeOptions = {}): THREE.Mesh | null {
    return this.addGeometry(new THREE.BoxGeometry(w, h, d), hex, opts);
  }

  /**
   * Beveled chunky block — reads dramatically better under flat shading & shadows
   * than sharp-edged plain boxes.
   */
  beveledBox(
    w: number,
    h: number,
    d: number,
    bevel: number,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    const b = Math.min(bevel, w * 0.25, h * 0.25, d * 0.25);
    const shape = roundedRectShape(w - b * 2, h - b * 2, b * 0.6);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.01, d - b * 2),
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
      curveSegments: 2,
    });
    geom.center();
    return this.addGeometry(geom, hex, opts);
  }

  cyl(
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    return this.addGeometry(new THREE.CylinderGeometry(rTop, rBot, h, segs), hex, opts);
  }

  cone(
    r: number,
    h: number,
    segs: number,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    return this.addGeometry(new THREE.ConeGeometry(r, h, segs), hex, opts);
  }

  sphere(
    r: number,
    wSegs: number,
    hSegs: number,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    return this.addGeometry(new THREE.SphereGeometry(r, wSegs, hSegs), hex, opts);
  }

  icosahedron(
    r: number,
    detail: number,
    hex: number,
    opts: ShapeOptions & { displace?: number } = {},
  ): THREE.Mesh | null {
    const geom = new THREE.IcosahedronGeometry(r, detail);
    if (opts.displace && opts.displace > 0) {
      const rng = createSeededRng(this.nextSeed(opts.seed));
      const pos = geom.getAttribute('position');
      // Displace shared spatial vertices together so the hull stays watertight.
      const offsetCache = new Map<string, number>();
      for (let i = 0; i < pos.count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const key = `${Math.round(vx * 100)}_${Math.round(vy * 100)}_${Math.round(vz * 100)}`;
        let factor = offsetCache.get(key);
        if (factor === undefined) {
          factor = 1 + (rng() - 0.5) * 2 * opts.displace;
          offsetCache.set(key, factor);
        }
        pos.setXYZ(i, vx * factor, vy * factor, vz * factor);
      }
    }
    return this.addGeometry(geom, hex, opts);
  }

  lathe(
    profile: [number, number][],
    segs: number,
    hex: number,
    opts: ShapeOptions = {},
  ): THREE.Mesh | null {
    const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
    return this.addGeometry(new THREE.LatheGeometry(pts, segs), hex, opts);
  }

  extrude(
    shape: THREE.Shape,
    depth: number,
    hex: number,
    opts: ShapeOptions & {
      bevel?: number;
      bevelSegments?: number;
      curveSegments?: number;
      centerZ?: boolean;
    } = {},
  ): THREE.Mesh | null {
    const bevel = opts.bevel ?? 0;
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: opts.bevelSegments ?? 1,
      curveSegments: opts.curveSegments ?? 6,
    });
    if (opts.centerZ !== false) {
      geom.translate(0, 0, -depth * 0.5);
    }
    return this.addGeometry(geom, hex, opts);
  }

  tube(
    points: THREE.Vector3[],
    radius: number,
    tubularSegs: number,
    radialSegs: number,
    hex: number,
    opts: ShapeOptions & { closed?: boolean } = {},
  ): THREE.Mesh | null {
    const curve = new THREE.CatmullRomCurve3(points, opts.closed ?? false);
    const geom = new THREE.TubeGeometry(
      curve,
      tubularSegs,
      radius,
      radialSegs,
      opts.closed ?? false,
    );
    return this.addGeometry(geom, hex, opts);
  }

  torus(
    radius: number,
    tubeRadius: number,
    radialSegs: number,
    tubularSegs: number,
    hex: number,
    opts: ShapeOptions & { arc?: number } = {},
  ): THREE.Mesh | null {
    return this.addGeometry(
      new THREE.TorusGeometry(radius, tubeRadius, radialSegs, tubularSegs, opts.arc ?? Math.PI * 2),
      hex,
      opts,
    );
  }

  /**
   * Merges all static bucket geometries into 1 draw call per material bucket
   * and returns the finished, self-contained `AssetHandle`.
   */
  finalize(hooks?: {
    setLit?: (lit: boolean) => void;
    update?: (dt: number) => void;
  }): AssetHandle {
    for (const [bucket, parts] of this.staticBuckets) {
      if (parts.length === 0) continue;
      const merged = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      this.trackGeom(merged);

      const mesh = new THREE.Mesh(merged, this.materials.get(bucket));
      mesh.name = `${this.id}_${bucket}`;
      mesh.castShadow = bucket !== 'glass' && bucket !== 'emissive';
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.staticBuckets.clear();

    // Merge direct child meshes inside each registered articulated rig group by material bucket.
    const buckets: MaterialBucket[] = ['matte', 'painted', 'metal', 'glass', 'emissive'];
    for (const group of this.rigGroups) {
      for (const bucket of buckets) {
        const mat = this.materials.get(bucket);
        const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
        for (const child of [...group.children]) {
          if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue;
          const meshObj = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
          const rawMat: unknown = meshObj.material;
          if (rawMat instanceof THREE.Material && rawMat.uuid === mat.uuid) {
            meshes.push(meshObj);
          }
        }
        if (meshes.length <= 1) continue;
        const parts: THREE.BufferGeometry[] = [];
        let castShadow = false;
        for (const m of meshes) {
          m.updateMatrix();
          const cloned = m.geometry.clone();
          cloned.applyMatrix4(m.matrix);
          parts.push(cloned);
          if (m.castShadow) castShadow = true;
          group.remove(m);
        }
        const merged = mergeGeometries(parts, false);
        for (const p of parts) p.dispose();
        this.trackGeom(merged);
        const batchMesh = new THREE.Mesh(merged, mat);
        batchMesh.name = `${group.name}_${bucket}`;
        batchMesh.castShadow = castShadow;
        batchMesh.receiveShadow = true;
        group.add(batchMesh);
      }
    }

    const stats = computeAssetStats(this.root);

    const handle: AssetHandle = {
      id: this.id,
      name: this.name,
      group: this.root,
      stats,
      colliders: this.colliders,
      dispose: () => {
        this.root.parent?.remove(this.root);
        for (const geom of this.geometries) geom.dispose();
        for (const mat of this.extraMaterials) mat.dispose();
        if (this.ownsMaterials) this.materials.dispose();
      },
    };
    if (hooks?.setLit) handle.setLit = hooks.setLit;
    if (hooks?.update) handle.update = hooks.update;
    return handle;
  }
}
