import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { IslandGlbLibrary } from './islandGlbLoader';
import {
  ISLAND_BOUNDARY_WALLS,
  sampleIslandHeight,
  WATER_LEVEL_Y,
  type BoundaryWallDef,
} from './islandLayout';

function hash(n: number): number {
  const s = Math.sin(n * 91.7 + 13.3) * 43758.5453123;
  return s - Math.floor(s);
}

function pushColored(
  target: THREE.BufferGeometry[],
  geom: THREE.BufferGeometry,
  hex: number,
  tmpColor: THREE.Color,
): void {
  const g = geom.index ? geom.toNonIndexed() : geom;
  g.deleteAttribute('uv');
  if (!(g.getAttribute('normal') instanceof THREE.BufferAttribute)) g.computeVertexNormals();
  const pos = g.getAttribute('position');
  tmpColor.setHex(hex);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  }
  target.push(g);
}

export interface BoundaryAssetHandles {
  /** Single batched procedural mesh (stone walls, curbs, hedges, driftwood stakes). */
  proceduralGroup: THREE.Group;
  /** Matrices collected for GLB GPU instancing once `IslandGlbLibrary` loads. */
  fenceMatrices: THREE.Matrix4[];
  rockMatrices: THREE.Matrix4[];
  reedMatrices: THREE.Matrix4[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

/**
 * Builds cohesive multi-type natural boundary assets along every `ISLAND_BOUNDARY_WALLS` polyline:
 *  - `dock-fence`: Low weathered wooden rail fence (PROP_FENCE.glb) on a mossy stone curb with corner boulders
 *                  so cottages, bakery, and lighthouse remain clearly framed from the pier!
 *  - `orchard-wall`: Classic dry-stone village wall with individual courses & overhanging flat capstones + moss
 *  - `hedgerow`: Multi-layered sculpted low-poly hedges on a low stone footing with subtle blossom accents
 *  - `marsh-barricade`: Mossy rock clusters, gnarled driftwood stakes & shoreline reeds
 *  - `cliff-rocks`: Stacked coastal granite boulder ridges (NAT_ROCK_SET.glb)
 *
 * Physics colliders match natural jump-proof heights (1.85–2.5 m) so no locked zone can be bypassed or jumped over.
 */
export function buildBoundaryAssets(
  physics: PhysicsWorld,
  unsafeColliderHandles: Set<number>,
): BoundaryAssetHandles {
  const proceduralGroup = new THREE.Group();
  proceduralGroup.name = 'BoundaryAssetsProcedural';

  const parts: THREE.BufferGeometry[] = [];
  const fenceMatrices: THREE.Matrix4[] = [];
  const rockMatrices: THREE.Matrix4[] = [];
  const reedMatrices: THREE.Matrix4[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const tmpColor = new THREE.Color();
  const dummy = new THREE.Object3D();

  const stoneColors = [0x8e918a, 0x7e827b, 0x9b9d94, 0x727772];
  const capstoneColors = [0x9da096, 0x898d84, 0xa8aa9f];
  const mossColors = [0x587a3d, 0x4b6b34, 0x678844];
  const hedgeColors = [0x3d6931, 0x4a783a, 0x345b2a, 0x52823e];
  const blossomColors = [0xefe0a4, 0xf2c9be, 0xf4eee0];
  const driftwoodColors = [0x614b38, 0x544030, 0x6f5741];
  const woodPostColors = [0x6c4c31, 0x5b3f28, 0x7a5739];

  let seed = 701;

  for (const wall of ISLAND_BOUNDARY_WALLS) {
    for (let i = 0; i < wall.points.length - 1; i += 1) {
      const a = wall.points[i];
      const b = wall.points[i + 1];
      if (!a || !b) continue;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;

      const yaw = Math.atan2(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[1] + b[1]) * 0.5;
      const hyA = sampleIslandHeight(a[0], a[1]);
      const hyB = sampleIslandHeight(b[0], b[1]);
      const hyM = sampleIslandHeight(mx, mz);
      const colBottom = Math.min(hyA, hyB, hyM) - 1.5;
      const colTop = Math.max(hyA, hyB, hyM) + wall.height;

      // Solid continuous Rapier collider matching exact wall footprint & jump-proof height.
      const col = physics.createStaticBox({
        halfExtents: {
          x: wall.thickness * 0.5,
          y: (colTop - colBottom) * 0.5,
          z: (len + 0.5) * 0.5,
        },
        position: { x: mx, y: (colBottom + colTop) * 0.5, z: mz },
        rotationEuler: { x: 0, y: yaw, z: 0 },
      });
      unsafeColliderHandles.add(col.handle);

      if (wall.id === 'wall-pond-seam') {
        // Dress the pond seam with visible mossy shoreline boulders & reed tufts (zero invisible wall!)
        const segSteps = Math.max(2, Math.ceil(len / 2.2));
        for (let k = 0; k < segSteps; k += 1) {
          const t = (k + 0.5) / segSteps;
          const bx = a[0] + dx * t;
          const bz = a[1] + dz * t;
          dummy.position.set(bx, WATER_LEVEL_Y - 0.55, bz);
          dummy.rotation.set(0, hash(seed++) * Math.PI * 2, 0);
          const sc = 0.72 + hash(seed++) * 0.28;
          dummy.scale.set(sc * 1.1, sc * 1.15, sc * 0.9);
          dummy.updateMatrix();
          rockMatrices.push(dummy.matrix.clone());
          for (let r = 0; r < 3; r += 1) {
            const blade = new THREE.ConeGeometry(0.09, 0.95 + hash(seed++) * 0.35, 3).toNonIndexed();
            blade.rotateZ((hash(seed++) - 0.5) * 0.22);
            blade.translate(bx + (hash(seed++) - 0.5) * 1.1, WATER_LEVEL_Y + 0.35, bz + (hash(seed++) - 0.5) * 0.9);
            pushColored(parts, blade, mossColors[Math.floor(hash(seed++) * mossColors.length)] ?? 0x4b6b34, tmpColor);
          }
        }
        continue;
      }

      switch (wall.style) {
        case 'dock-fence':
          addDockFenceSegment(a, b, dx, dz, len, ux, uz, yaw, parts, fenceMatrices, rockMatrices, woodPostColors, stoneColors, tmpColor, dummy, () => hash(seed++));
          break;
        case 'orchard-wall':
          addDryStoneWallSegment(a, b, dx, dz, len, yaw, wall, parts, rockMatrices, stoneColors, capstoneColors, mossColors, tmpColor, dummy, () => hash(seed++));
          break;
        case 'hedgerow':
          addHedgerowSegment(a, b, dx, dz, len, ux, uz, yaw, wall, parts, stoneColors, hedgeColors, blossomColors, tmpColor, () => hash(seed++));
          break;
        case 'marsh-barricade':
          addMarshBarricadeSegment(a, b, dx, dz, len, yaw, parts, rockMatrices, reedMatrices, driftwoodColors, mossColors, tmpColor, dummy, () => hash(seed++));
          break;
        case 'cliff-rocks':
          addCliffRockSegment(a, b, dx, dz, len, yaw, rockMatrices, parts, stoneColors, dummy, tmpColor, () => hash(seed++));
          break;
      }
    }
  }

  if (parts.length > 0) {
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.name = 'IslandBoundaryWallsProcedural';
    proceduralGroup.add(mesh);
    geometries.push(merged);
    materials.push(mat);
  }

  return { proceduralGroup, fenceMatrices, rockMatrices, reedMatrices, geometries, materials };
}

/** Mounts instanced GLB fence/rock/reed segments onto the island's GLB layer (only 3 draw calls total). */
export function mountBoundaryGlbInstances(
  glbLib: IslandGlbLibrary,
  targetGroup: THREE.Group,
  handles: BoundaryAssetHandles,
): void {
  if (handles.fenceMatrices.length > 0) {
    const fences = glbLib.createInstancedGroup('PROP_FENCE', handles.fenceMatrices, false, true);
    if (fences) {
      fences.name = 'BoundaryFences_GLB';
      targetGroup.add(fences);
    }
  }
  if (handles.rockMatrices.length > 0) {
    const rocks = glbLib.createInstancedGroup('NAT_ROCK_SET', handles.rockMatrices, false, true);
    if (rocks) {
      rocks.name = 'BoundaryRocks_GLB';
      targetGroup.add(rocks);
    }
  }
  if (handles.reedMatrices.length > 0) {
    const reeds = glbLib.createInstancedGroup('NAT_FOLIAGE_MARSH', handles.reedMatrices, false, true);
    if (reeds) {
      reeds.name = 'BoundaryReeds_GLB';
      targetGroup.add(reeds);
    }
  }
}

/**
 * Low charming harbor fence (`PROP_FENCE.glb` spans 2.46 m along local X!) resting atop
 * a modest stone curb, with coastal boulders flanking the outer cliff edges.
 */
function addDockFenceSegment(
  a: [number, number],
  _b: [number, number],
  dx: number,
  dz: number,
  len: number,
  ux: number,
  uz: number,
  yaw: number,
  parts: THREE.BufferGeometry[],
  fenceMatrices: THREE.Matrix4[],
  rockMatrices: THREE.Matrix4[],
  woodColors: number[],
  stoneColors: number[],
  tmpColor: THREE.Color,
  dummy: THREE.Object3D,
  rng: () => number,
): void {
  // Note: PROP_FENCE.glb spans along local X, so rotate by yaw + PI/2 to align along segment!
  const fenceYaw = yaw + Math.PI * 0.5;
  const span = 2.85;
  const count = Math.max(1, Math.round(len / span));
  const step = len / count;

  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const gy = sampleIslandHeight(x, z);
    if (gy < WATER_LEVEL_Y - 0.3) continue;

    // On outer rocky flanks (|x| > 24), place natural coastal boulders instead of village fences
    if (Math.abs(x) > 22) {
      if (k % 2 !== 0 && k !== count - 1) continue;
      const s = 0.95 + rng() * 0.45;
      dummy.position.set(x, gy - 0.72, z);
      dummy.rotation.set((rng() - 0.5) * 0.1, rng() * Math.PI * 2, (rng() - 0.5) * 0.1);
      dummy.scale.set(s, s * (0.9 + rng() * 0.3), s);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
      continue;
    }

    // Low mossy harbor curb stone beneath the fence (0.47 m above ground — never hides cottages!)
    const curb = new THREE.BoxGeometry(0.62, 0.78, step + 0.14).toNonIndexed();
    curb.rotateY(yaw);
    curb.translate(x, gy + 0.08, z);
    pushColored(parts, curb, stoneColors[Math.floor(rng() * stoneColors.length)] ?? 0x868a83, tmpColor);

    // Occasional sturdy timber gatepost accent between spans
    if (k % 2 === 0) {
      const px = x - ux * step * 0.5;
      const pz = z - uz * step * 0.5;
      const pgy = sampleIslandHeight(px, pz);
      const post = new THREE.CylinderGeometry(0.11, 0.13, 1.72, 6).toNonIndexed();
      post.translate(px, pgy + 0.78, pz);
      pushColored(parts, post, woodColors[Math.floor(rng() * woodColors.length)] ?? 0x62442c, tmpColor);
    }

    // Instanced weathered wooden rail fence (PROP_FENCE.glb) atop curb (top ~1.68 m, matching 1.85 m collider)
    dummy.position.set(x, gy + 0.32, z);
    dummy.rotation.set(0, fenceYaw, 0);
    dummy.scale.set(step / 2.38, 1.18, 1.15);
    dummy.updateMatrix();
    fenceMatrices.push(dummy.matrix.clone());
  }
}

/**
 * Handcrafted dry-stone orchard wall with base course, stepped stones, flat overhanging capstones,
 * subtle moss patches, and rocky cliff transitions near the western coast.
 */
function addDryStoneWallSegment(
  a: [number, number],
  _b: [number, number],
  dx: number,
  dz: number,
  len: number,
  yaw: number,
  wall: BoundaryWallDef,
  parts: THREE.BufferGeometry[],
  rockMatrices: THREE.Matrix4[],
  stoneColors: number[],
  capstoneColors: number[],
  mossColors: number[],
  tmpColor: THREE.Color,
  dummy: THREE.Object3D,
  rng: () => number,
): void {
  const step = 1.9;
  const count = Math.max(2, Math.ceil(len / step));
  const subLen = len / count;

  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const gy = sampleIslandHeight(x, z);
    if (gy < WATER_LEVEL_Y - 0.5) continue;

    // Outer coast uses natural granite boulders
    if (Math.abs(x) > 45) {
      if (k % 2 !== 0 && k !== count - 1) continue;
      const s = 1.0 + rng() * 0.4;
      dummy.position.set(x, gy - 0.85, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * 0.95, s);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
      continue;
    }

    const wallH = 1.58 + rng() * 0.18;
    const w = Math.min(0.92, wall.thickness * 0.58);

    // Lower stone course (embedded 0.6 m into sloped ground)
    const lower = new THREE.BoxGeometry(w * 1.12, wallH + 0.6, subLen + 0.14).toNonIndexed();
    lower.rotateY(yaw + (rng() - 0.5) * 0.04);
    lower.translate(x, gy + wallH * 0.5 - 0.3, z);
    pushColored(parts, lower, stoneColors[Math.floor(rng() * stoneColors.length)] ?? 0x828680, tmpColor);

    // Flat overhanging capstone slab
    const cap = new THREE.BoxGeometry(w * 1.28, 0.22, subLen + 0.08).toNonIndexed();
    cap.rotateY(yaw + (rng() - 0.5) * 0.06);
    cap.translate(x, gy + wallH + 0.06, z);
    pushColored(parts, cap, capstoneColors[Math.floor(rng() * capstoneColors.length)] ?? 0x999c92, tmpColor);

    // Intermittent mossy stone cap tuft
    if (rng() > 0.45) {
      const moss = new THREE.BoxGeometry(w * 0.72, 0.12, subLen * 0.48).toNonIndexed();
      moss.rotateY(yaw + (rng() - 0.5) * 0.2);
      moss.translate(x, gy + wallH + 0.2, z);
      pushColored(parts, moss, mossColors[Math.floor(rng() * mossColors.length)] ?? 0x56773c, tmpColor);
    }
  }
}

/**
 * Multi-layered organic village hedgerow on a low stone plinth with rounded faceted leaf tufts
 * and subtle pale cream/blush flower buds.
 */
function addHedgerowSegment(
  a: [number, number],
  _b: [number, number],
  dx: number,
  dz: number,
  len: number,
  ux: number,
  uz: number,
  yaw: number,
  wall: BoundaryWallDef,
  parts: THREE.BufferGeometry[],
  stoneColors: number[],
  hedgeColors: number[],
  blossomColors: number[],
  tmpColor: THREE.Color,
  rng: () => number,
): void {
  const step = 1.65;
  const count = Math.max(2, Math.ceil(len / step));
  const subLen = len / count;

  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const gy = sampleIslandHeight(x, z);
    if (gy < WATER_LEVEL_Y - 0.5) continue;

    // Modest stone border curb grounded into slope
    const curb = new THREE.BoxGeometry(wall.thickness * 0.62, 0.75, subLen + 0.16).toNonIndexed();
    curb.rotateY(yaw);
    curb.translate(x, gy + 0.05, z);
    pushColored(parts, curb, stoneColors[Math.floor(rng() * stoneColors.length)] ?? 0x828680, tmpColor);

    // Overlapping organic faceted foliage puffs (never flat boxy walls!)
    for (let j = 0; j < 2; j += 1) {
      const off = (j === 0 ? -0.25 : 0.25) * subLen;
      const sx = 0.72 + rng() * 0.26;
      const sy = 0.72 + rng() * 0.28;
      const sz = 0.85 + rng() * 0.3;
      const puff = new THREE.DodecahedronGeometry(1.0, 0);
      puff.scale(sx, sy, sz);
      puff.rotateY(rng() * Math.PI * 2);
      puff.rotateZ((rng() - 0.5) * 0.25);
      puff.translate(
        x + ux * off + (rng() - 0.5) * 0.22,
        gy + 0.90 + rng() * 0.22,
        z + uz * off + (rng() - 0.5) * 0.22,
      );
      pushColored(parts, puff, hedgeColors[Math.floor(rng() * hedgeColors.length)] ?? 0x3e6931, tmpColor);
    }

    // Subtle cream/wildflower dots on sunward foliage
    if (rng() > 0.58) {
      const bud = new THREE.DodecahedronGeometry(0.14, 0);
      bud.translate(x + (rng() - 0.5) * 0.55, gy + 1.35 + rng() * 0.22, z + (rng() - 0.5) * 0.55);
      pushColored(parts, bud, blossomColors[Math.floor(rng() * blossomColors.length)] ?? 0xefe0a4, tmpColor);
    }
  }
}

/**
 * Marsh barrier: mossy shoreline boulders (`NAT_ROCK_SET`), crossed weathered driftwood stakes,
 * and swaying marsh reeds (`NAT_FOLIAGE_MARSH`).
 */
function addMarshBarricadeSegment(
  a: [number, number],
  _b: [number, number],
  dx: number,
  dz: number,
  len: number,
  yaw: number,
  parts: THREE.BufferGeometry[],
  rockMatrices: THREE.Matrix4[],
  _reedMatrices: THREE.Matrix4[],
  driftwoodColors: number[],
  mossColors: number[],
  tmpColor: THREE.Color,
  dummy: THREE.Object3D,
  rng: () => number,
): void {
  const step = 3.2;
  const count = Math.max(2, Math.ceil(len / step));
  const subLen = len / count;

  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const gy = sampleIslandHeight(x, z);
    if (gy < WATER_LEVEL_Y - 1.2) continue;

    // Triple-rail weathered timber marsh fence with stout embedded posts (never cross-shaped)
    const pOffset = subLen * 0.48;
    const ux = dx / len;
    const uz = dz / len;
    for (const s of [-1, 1]) {
      const px = x + ux * pOffset * s;
      const pz = z + uz * pOffset * s;
      const pgy = sampleIslandHeight(px, pz);
      const post = new THREE.CylinderGeometry(0.085, 0.11, 2.05, 5).toNonIndexed();
      post.rotateZ((rng() - 0.5) * 0.1);
      post.translate(px, pgy + 0.55, pz);
      pushColored(parts, post, driftwoodColors[Math.floor(rng() * driftwoodColors.length)] ?? 0x5c4634, tmpColor);
    }

    for (const ry of [0.50, 1.00, 1.52]) {
      const rail = new THREE.BoxGeometry(0.09, 0.11, subLen + 0.25).toNonIndexed();
      rail.rotateY(yaw);
      rail.translate(x, gy + ry, z);
      pushColored(parts, rail, driftwoodColors[Math.floor(rng() * driftwoodColors.length)] ?? 0x544030, tmpColor);
    }

    // Occasional mossy boulder seated deeply into the bank
    if (k % 2 === 0) {
      const s = 0.72 + rng() * 0.35;
      dummy.position.set(x, gy - 0.65, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * 0.85, s);
      dummy.updateMatrix();
      rockMatrices.push(dummy.matrix.clone());
    }

    // Lightweight 3-blade reed tuft (ultra low triangle cost vs 1,184-tri GLB!)
    for (let r = 0; r < 3; r += 1) {
      const rx = x + (rng() - 0.5) * 1.4;
      const rz = z + (rng() - 0.5) * 1.4;
      const rgy = sampleIslandHeight(rx, rz);
      const blade = new THREE.ConeGeometry(0.08, 0.78 + rng() * 0.35, 3).toNonIndexed();
      blade.rotateZ((rng() - 0.5) * 0.22);
      blade.translate(rx, rgy + 0.28, rz);
      pushColored(parts, blade, mossColors[Math.floor(rng() * mossColors.length)] ?? 0x4b6b34, tmpColor);
    }
  }
}

/**
 * Stacked natural granite coastal boulders (`NAT_ROCK_SET.glb`) sealing the upper cliff ridges
 * around Lighthouse Hill and Chapel Ruins — seated deeply into steep slopes so none float!
 */
function addCliffRockSegment(
  a: [number, number],
  _b: [number, number],
  dx: number,
  dz: number,
  len: number,
  yaw: number,
  rockMatrices: THREE.Matrix4[],
  parts: THREE.BufferGeometry[],
  stoneColors: number[],
  dummy: THREE.Object3D,
  tmpColor: THREE.Color,
  rng: () => number,
): void {
  const step = 4.2;
  const count = Math.max(2, Math.ceil(len / step));

  for (let k = 0; k < count; k += 1) {
    const t = (k + 0.5) / count;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    const gy = sampleIslandHeight(x, z);
    if (gy < WATER_LEVEL_Y - 0.8) continue;

    // Seat deeply relative to the lowest surrounding hillside edge so boulders never hang over cliffs
    const hMin = Math.min(
      gy,
      sampleIslandHeight(x - 1.2, z),
      sampleIslandHeight(x + 1.2, z),
      sampleIslandHeight(x, z - 1.2),
      sampleIslandHeight(x, z + 1.2),
    );
    const s = 1.0 + rng() * 0.35;
    dummy.position.set(x, hMin - 0.35, z);
    dummy.rotation.set((rng() - 0.5) * 0.08, yaw + (rng() - 0.5) * 1.0, (rng() - 0.5) * 0.08);
    dummy.scale.set(s * 1.05, s * (1.05 + rng() * 0.3), s);
    dummy.updateMatrix();
    rockMatrices.push(dummy.matrix.clone());

    // Deep grounded rocky ridge skirt connecting boulders cleanly down into the slope
    const scree = new THREE.CylinderGeometry(0.95, 1.85, 4.2, 5).toNonIndexed();
    scree.rotateY(yaw + rng() * 0.5);
    scree.translate(x, hMin - 1.0, z);
    pushColored(parts, scree, stoneColors[Math.floor(rng() * stoneColors.length)] ?? 0x727772, tmpColor);
  }
}
