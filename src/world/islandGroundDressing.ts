import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { AssetBuilder } from './assets/geometryHelpers';
import {
  distanceToNearestPath,
  fbm2D,
  ISLAND_PATHS,
  ISLAND_STRUCTURES,
  sampleCoastRadius,
  sampleIslandHeight,
  WATER_LEVEL_Y,
} from './islandLayout';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function estimateTerrainNormal(x: number, z: number): THREE.Vector3 {
  const e = 0.6;
  const hL = sampleIslandHeight(x - e, z);
  const hR = sampleIslandHeight(x + e, z);
  const hD = sampleIslandHeight(x, z - e);
  const hU = sampleIslandHeight(x, z + e);
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

function isNearAnyStructure(x: number, z: number, margin: number): boolean {
  for (const s of ISLAND_STRUCTURES) {
    const r = Math.max(s.size.x, s.size.z) * 0.5 + margin;
    if (Math.hypot(x - s.position.x, z - s.position.z) < r) return true;
  }
  return false;
}

/**
 * Adds rich stylized low-poly ground craft & micro-storytelling inspired by the
 * concept art (`Island_game_environment_concept_art_9609b680`,
 * `Dock_and_village_square_concept_652bc5ac`, `Orchard_with_apple_trees_windmill_d85f75fa`,
 * `Lighthouse_hill_game_environment_f7410a26`) using ultra-low GPU InstancedMesh draw calls:
 *
 * 1. Radial cobblestone Village Square plaza around the well
 * 2. Flagstone path pavers & stone cliffside steps on the winding Lighthouse climb
 * 3. Sculpted faceted coastal sea-cliff buttresses & offshore sea stacks
 * 4. Low weathered stone garden walls around Orchard & Chapel Ruins
 * 5. Raised vegetable garden beds between Village & Windmill
 * 6. Stylized shoreline surf foam ribbons around the coast & stacks
 * 7. Hundreds of low-poly grass blade tufts, daisies, buttercups & marsh lily pads
 */
export function buildIslandGroundDressing(
  ab: AssetBuilder,
  parent: THREE.Group,
  physics: PhysicsWorld,
  unsafeColliderHandles: Set<number>,
): THREE.Mesh {
  const rng = mulberry32(90421);
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();

  // ── 1. Village Square radial sandstone plaza + Path flagstones + Cliff steps (1 draw call!) ──
  const cobbleGeom = ab.trackGeom(new THREE.CylinderGeometry(0.46, 0.50, 0.055, 6));
  cobbleGeom.scale(1.0, 1.0, 0.78);
  const cobbleMat = ab.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const cobbleMatrices: THREE.Matrix4[] = [];
  const cobbleColors: THREE.Color[] = [];
  const stonePalette = [0xc2b291, 0xb6a788, 0xcab998, 0xa89b7e, 0xbcae8f];

  // Cleanly spaced concentric circular flagstone rings radiating from the Village Well (0, 25)
  const ringSpecs = [
    { radius: 1.9, count: 12, sx: 0.78, sz: 0.86 },
    { radius: 2.85, count: 17, sx: 0.86, sz: 0.94 },
    { radius: 3.85, count: 23, sx: 0.88, sz: 0.96 },
    { radius: 4.9, count: 29, sx: 0.9, sz: 0.96 },
    { radius: 6.0, count: 34, sx: 0.88, sz: 0.94 },
  ];
  for (const ring of ringSpecs) {
    for (let i = 0; i < ring.count; i += 1) {
      if (rng() < 0.07) continue;
      const a = (i / ring.count) * Math.PI * 2 + rng() * 0.03;
      const x = Math.cos(a) * ring.radius;
      const z = 25 + Math.sin(a) * ring.radius;
      const y = sampleIslandHeight(x, z);
      dummy.position.set(x, y + 0.008, z);
      dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
      dummy.scale.set(ring.sx * (0.88 + rng() * 0.18), 0.78, ring.sz * (0.88 + rng() * 0.18));
      dummy.updateMatrix();
      cobbleMatrices.push(dummy.matrix.clone());
      cobbleColors.push(new THREE.Color(stonePalette[Math.floor(rng() * stonePalette.length)]));
    }
  }

  // Flagstone pavers & cliffside stepping slabs along main paths & Lighthouse ascent
  for (const path of ISLAND_PATHS) {
    if (path.category === 'shortcut') continue;
    const isClimb = path.id === 'chapel-to-lighthouse' || path.id === 'dock-to-village';
    const stepSpacing = isClimb ? 1.45 : 2.35;

    for (let i = 0; i < path.waypoints.length - 1; i += 1) {
      const a = path.waypoints[i];
      const b = path.waypoints[i + 1];
      if (!a || !b) continue;
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const count = Math.max(1, Math.floor(segLen / stepSpacing));

      for (let s = 0; s < count; s += 1) {
        const t = (s + 0.5) / count;
        const lat = isClimb ? (rng() - 0.5) * 0.22 : (rng() - 0.5) * 0.85;
        const x = a.x + (b.x - a.x) * t + Math.cos(yaw) * lat;
        const z = a.z + (b.z - a.z) * t - Math.sin(yaw) * lat;
        // Never overlap Dock pier, Village cobble plaza, Marsh arched bridge/boardwalk, or hero landmark pads!
        if (Math.hypot(x, z - 25) < 6.8) continue;
        if (z > 43.5 && Math.abs(x) < 4.0) continue;
        if (Math.hypot(x - 20.5, z - 9.2) < 5.0) continue;
        if (x > 18 && x < 38 && z > -10 && z < 11) continue;
        if (Math.hypot(x + 38.0, z + 3.2) < 5.0) continue;
        if (Math.hypot(x + 6.2, z + 47.2) < 3.6) continue;
        if (Math.hypot(x - 28.0, z + 31.0) < 6.2) continue;

        const y = sampleIslandHeight(x, z);
        if (y < WATER_LEVEL_Y + 0.25) continue;

        const n = estimateTerrainNormal(x, z);
        quat.setFromUnitVectors(upVec, n);
        dummy.position.set(x, y - 0.012, z);
        dummy.quaternion.copy(quat);
        // Align slab's WIDE X-axis perpendicular across the path direction (`yaw`)!
        dummy.rotateY(yaw + (rng() - 0.5) * (isClimb ? 0.08 : 0.35));
        if (isClimb) {
          dummy.scale.set(2.15 + rng() * 0.25, 0.9, 0.92 + rng() * 0.16);
        } else {
          dummy.scale.set(0.92 + rng() * 0.36, 0.85, 0.85 + rng() * 0.3);
        }
        dummy.updateMatrix();
        cobbleMatrices.push(dummy.matrix.clone());
        cobbleColors.push(new THREE.Color(stonePalette[Math.floor(rng() * stonePalette.length)]));
      }
    }
  }

  // Subtle loose flagstones around Chapel Ruins courtyard (outside doorway steps)
  for (let i = 0; i < 28; i += 1) {
    const a = rng() * Math.PI * 2;
    const rad = 5.4 + rng() * 4.5;
    const x = 28 + Math.cos(a) * rad;
    const z = -29 + Math.sin(a) * rad;
    const y = sampleIslandHeight(x, z);
    if (y < 4.2) continue;
    dummy.position.set(x, y + 0.006, z);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(0.85 + rng() * 0.4, 0.68, 0.75 + rng() * 0.35);
    dummy.updateMatrix();
    cobbleMatrices.push(dummy.matrix.clone());
    cobbleColors.push(new THREE.Color(0xb2ab99));
  }

  const cobbleInst = new THREE.InstancedMesh(cobbleGeom, cobbleMat, cobbleMatrices.length);
  cobbleInst.name = 'GroundCobblestonesAndSteps';
  cobbleInst.receiveShadow = true;
  cobbleInst.castShadow = false;
  for (let i = 0; i < cobbleMatrices.length; i += 1) {
    const m = cobbleMatrices[i];
    const c = cobbleColors[i];
    if (m) cobbleInst.setMatrixAt(i, m);
    if (c) cobbleInst.setColorAt(i, c);
  }
  cobbleInst.instanceMatrix.needsUpdate = true;
  if (cobbleInst.instanceColor) cobbleInst.instanceColor.needsUpdate = true;
  parent.add(cobbleInst);

  // ── 2. Sculpted Multi-Tier Stratified Coastal Sea Cliffs (mossy tops + dark wet bases, 1 draw call!) ──
  const makeRockLobe = (
    rx: number,
    ry: number,
    rz: number,
    ox: number,
    oy: number,
    oz: number,
    rotY: number,
  ): THREE.BufferGeometry => {
    const g = new THREE.IcosahedronGeometry(1.0, 0);
    g.rotateY(rotY);
    const p = g.getAttribute('position');
    const cArr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) {
      let vx = p.getX(i);
      let vy = p.getY(i);
      let vz = p.getZ(i);
      const ledge = 1.0 + 0.14 * Math.sin(vx * 3.1 + vz * 2.4) - 0.1 * Math.cos(vy * 4.2);
      const taper = vy > 0.25 ? 0.78 : vy < -0.25 ? 1.18 : 1.0;
      vx = vx * rx * ledge * taper + ox;
      vz = vz * rz * ledge * taper + oz;
      // Flatten top crown into realistic coastal turf ledge!
      vy = (vy > 0.62 ? 0.62 + (vy - 0.62) * 0.25 : vy) * ry + oy;
      p.setXYZ(i, vx, vy, vz);
    }
    g.computeVertexNormals();
    const nrm = g.getAttribute('normal');
    const cMoss = new THREE.Color(0x6d8e4c);
    const cLight = new THREE.Color(0x9b9789);
    const cMid = new THREE.Color(0x7d7e76);
    const cDark = new THREE.Color(0x565c5c);
    for (let i = 0; i < p.count; i += 1) {
      const ny = nrm.getY(i);
      const py = p.getY(i);
      const col =
        ny > 0.62 && py > oy + ry * 0.28
          ? cMoss
          : py < oy - ry * 0.25
            ? cDark
            : py > oy + ry * 0.05
              ? cLight
              : cMid;
      cArr[i * 3] = col.r;
      cArr[i * 3 + 1] = col.g;
      cArr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const cliffParts = [
    makeRockLobe(2.8, 3.6, 2.6, 0.0, 0.0, 0.0, 0.3),
    makeRockLobe(1.9, 2.5, 2.0, 2.0, -0.8, 0.8, 1.1),
    makeRockLobe(1.7, 2.2, 1.6, -1.8, -1.1, -0.7, -0.8),
  ];
  const cliffGeom = ab.trackGeom(mergeGeometries(cliffParts, false));
  for (const cp of cliffParts) cp.dispose();
  const cliffMat = ab.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const cliffMatrices: THREE.Matrix4[] = [];
  const cliffColors: THREE.Color[] = [];
  const cliffTones = [0xf2f0ea, 0xe8e5dd, 0xf8f5ef, 0xdedbd2];

  const addCliffClusterCollider = (
    cx: number,
    cy: number,
    cz: number,
    rotY: number,
    sx: number,
    sy: number,
    sz: number,
  ): void => {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const lobes: [number, number, number, number, number][] = [
      [0.0, 0.0, 0.0, 2.45, 3.2],
      [2.0, -0.8, 0.8, 1.65, 2.25],
      [-1.8, -1.1, -0.7, 1.48, 2.0],
    ];
    for (const [ox, oy, oz, rBase, hBase] of lobes) {
      const lx = ox * sx;
      const lz = oz * sz;
      const wx = cx + lx * cosY + lz * sinY;
      const wz = cz - lx * sinY + lz * cosY;
      const rad = rBase * Math.max(sx, sz) * 0.84;
      const hh = hBase * sy * 0.82;
      const col = physics.createStaticCylinder(rad, hh, {
        x: wx,
        y: cy + oy * sy,
        z: wz,
      });
      unsafeColliderHandles.add(col.handle);
    }
  };

  // Coastal cliff ring plunging into the sea (skipping Dock harbor mouth)
  for (let i = 0; i < 42; i += 1) {
    const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    const isDockMouth = Math.abs(a - Math.PI * 0.5) < 0.25;
    if (isDockMouth) continue;
    const r = sampleCoastRadius(a) - 1.4 + (rng() - 0.5) * 3.0;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = sampleIslandHeight(x, z);
    const isLH = Math.hypot(x + 5, z + 45) < 22;
    const sx = isLH ? 1.55 + rng() * 0.65 : 1.0 + rng() * 0.55;
    const sy = isLH ? 2.45 + rng() * 0.95 : 1.15 + rng() * 0.65;
    const sz = isLH ? 1.45 + rng() * 0.55 : 0.95 + rng() * 0.5;
    const cy = Math.max(-0.5, y - 1.6);
    const rotY = a + rng() * 0.6;
    dummy.position.set(x, cy, z);
    dummy.rotation.set((rng() - 0.5) * 0.22, rotY, (rng() - 0.5) * 0.22);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cliffMatrices.push(dummy.matrix.clone());
    cliffColors.push(new THREE.Color(cliffTones[Math.floor(rng() * cliffTones.length)]));
    addCliffClusterCollider(x, cy, z, rotY, sx, sy, sz);
  }

  // Push Lighthouse cliff buttresses clearly outward so summit paths & rim fences stay unobstructed!
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    if (a > 0.2 && a < 2.35) continue;
    const rad = 16.0 + rng() * 3.8;
    const x = -5 + Math.cos(a) * rad;
    const z = -45 + Math.sin(a) * rad;
    const y = sampleIslandHeight(x, z);
    const cy = y - 3.6;
    const sx = 1.2 + rng() * 0.4;
    const sy = 1.55 + rng() * 0.5;
    const sz = 1.1 + rng() * 0.35;
    dummy.position.set(x, cy, z);
    dummy.rotation.set((rng() - 0.5) * 0.16, a, (rng() - 0.5) * 0.16);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    cliffMatrices.push(dummy.matrix.clone());
    cliffColors.push(new THREE.Color(cliffTones[Math.floor(rng() * cliffTones.length)]));
    addCliffClusterCollider(x, cy, z, a, sx, sy, sz);
  }

  // Offshore sea stacks framing the horizon
  const stacks: [number, number, number][] = [
    [-22, -60, 1.4],
    [12, -62, 1.15],
    [48, -42, 1.25],
    [-58, -18, 1.1],
    [58, 22, 0.95],
    [-34, 52, 1.0],
    [22, 54, 0.9],
  ];
  for (const [sx, sz, sc] of stacks) {
    const cy = 0.1 * sc;
    const rotY = rng() * Math.PI * 2;
    dummy.position.set(sx, cy, sz);
    dummy.rotation.set(0.12, rotY, -0.08);
    dummy.scale.set(sc * 1.1, sc * 1.35, sc * 0.95);
    dummy.updateMatrix();
    cliffMatrices.push(dummy.matrix.clone());
    cliffColors.push(new THREE.Color(0x6c7272));
    addCliffClusterCollider(sx, cy, sz, rotY, sc * 1.1, sc * 1.35, sc * 0.95);
  }

  const cliffInst = new THREE.InstancedMesh(cliffGeom, cliffMat, cliffMatrices.length);
  cliffInst.name = 'CoastalCliffButtresses';
  cliffInst.castShadow = false;
  cliffInst.receiveShadow = true;
  for (let i = 0; i < cliffMatrices.length; i += 1) {
    const m = cliffMatrices[i];
    const c = cliffColors[i];
    if (m) cliffInst.setMatrixAt(i, m);
    if (c) cliffInst.setColorAt(i, c);
  }
  cliffInst.instanceMatrix.needsUpdate = true;
  if (cliffInst.instanceColor) cliffInst.instanceColor.needsUpdate = true;
  parent.add(cliffInst);

  // ── 3. Multi-Stone Mossy Dry-Stone Wall Segments around Chapel & Orchard border (1 draw call!) ──
  const wallParts: THREE.BufferGeometry[] = [];
  const addWallStone = (
    w: number,
    h: number,
    d: number,
    lx: number,
    ly: number,
    lz: number,
    hex: number,
  ): void => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(lx, ly, lz);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const col = new THREE.Color(hex);
    const p = g.getAttribute('position');
    const cArr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) {
      cArr[i * 3] = col.r;
      cArr[i * 3 + 1] = col.g;
      cArr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    wallParts.push(g);
  };
  // Deep foundation footing skirt extending down to -0.46 m so walls NEVER float on slopes!
  addWallStone(0.70, 0.48, 0.58, -0.35, -0.22, 0.0, 0x6e6c63);
  addWallStone(0.68, 0.48, 0.56, 0.35, -0.22, 0.01, 0x77746a);
  // Staggered 2-course dry-stone wall segment + flat coping stones + moss cushion
  addWallStone(0.68, 0.42, 0.56, -0.34, 0.21, 0.0, 0x8f8c80);
  addWallStone(0.64, 0.40, 0.54, 0.35, 0.20, 0.02, 0x9e998c);
  addWallStone(0.46, 0.34, 0.50, -0.44, 0.56, -0.01, 0xa8a293);
  addWallStone(0.50, 0.36, 0.52, 0.04, 0.57, 0.01, 0x939083);
  addWallStone(0.44, 0.30, 0.48, 0.49, 0.54, 0.0, 0xb0aa9a);
  addWallStone(0.72, 0.14, 0.58, -0.22, 0.78, 0.0, 0x76944b);
  addWallStone(0.48, 0.11, 0.46, 0.36, 0.72, 0.0, 0x6b8844);
  const wallGeom = ab.trackGeom(mergeGeometries(wallParts, false));
  for (const wp of wallParts) wp.dispose();
  const wallMat = ab.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    }),
  );
  const wallMatrices: THREE.Matrix4[] = [];
  const wallColors: THREE.Color[] = [];

  const wallTones = [0xf6f3eb, 0xeee9df, 0xe7e2d7, 0xfaf7f0];
  // Chapel plateau low curved ruined stone wall edging (grounded deeply, clear of paths, mirrors & L4!)
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const x = 28 + Math.cos(a) * 10.6;
    const z = -29.5 + Math.sin(a) * 10.6;
    if (distanceToNearestPath(x, z) < 2.8) continue;
    if (isNearAnyStructure(x, z, 1.5)) continue;
    if (Math.hypot(x - 31.2, z + 21.2) < 2.4) continue; // clear of Lamp L4!
    if (Math.hypot(x - 13.5, z + 31.8) < 2.2) continue; // clear of Moth Stone
    const y = sampleIslandHeight(x, z);
    const hL = sampleIslandHeight(x - 0.6, z);
    const hR = sampleIslandHeight(x + 0.6, z);
    const hD = sampleIslandHeight(x, z - 0.6);
    const hU = sampleIslandHeight(x, z + 0.6);
    const lowY = Math.min(y, hL, hR, hD, hU);
    if (y - lowY > 0.45) continue; // never float across steep bluff lip
    const brokenH = 0.72 + rng() * 0.28;
    const wsx = 0.92 + rng() * 0.22;
    const wsz = 0.90 + rng() * 0.18;
    const wallY = lowY - 0.04;
    const wallRotY = -a + Math.PI * 0.5;
    // Anchor firmly at lowY - 0.04 (wall geometry extends -0.46 m underground -> ZERO floating!)
    dummy.position.set(x, wallY, z);
    dummy.rotation.set((rng() - 0.5) * 0.03, wallRotY, (rng() - 0.5) * 0.04);
    dummy.scale.set(wsx, brokenH, wsz);
    dummy.updateMatrix();
    wallMatrices.push(dummy.matrix.clone());
    wallColors.push(new THREE.Color(wallTones[Math.floor(rng() * wallTones.length)]));
    const wCol = physics.createStaticBox({
      halfExtents: { x: 0.72 * wsx, y: 0.52 * brokenH, z: 0.30 * wsz },
      position: { x, y: wallY + 0.36 * brokenH, z },
      rotationEuler: { x: 0, y: wallRotY, z: 0 },
    });
    unsafeColliderHandles.add(wCol.handle);
  }

  // Orchard dry-stone terrace wall along southern/eastern orchard edge (grounded cleanly!)
  const orchardWallPts: [number, number][] = [
    [-42, 17.5],
    [-38, 18.2],
    [-33, 18.0],
    [-28, 16.8],
    [-24, 14.5],
    [-21.5, 9.0],
    [-21.5, 3.5],
  ];
  for (let i = 0; i < orchardWallPts.length - 1; i += 1) {
    const p0 = orchardWallPts[i];
    const p1 = orchardWallPts[i + 1];
    if (!p0 || !p1) continue;
    const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const nBlocks = Math.max(2, Math.floor(dist / 1.35));
    for (let k = 0; k < nBlocks; k += 1) {
      const t = (k + 0.5) / nBlocks;
      const x = p0[0] + (p1[0] - p0[0]) * t;
      const z = p0[1] + (p1[1] - p0[1]) * t;
      if (distanceToNearestPath(x, z) < 2.6) continue;
      if (isNearAnyStructure(x, z, 1.3)) continue;
      const y = sampleIslandHeight(x, z);
      const minY = Math.min(y, sampleIslandHeight(x - 0.6, z), sampleIslandHeight(x + 0.6, z));
      const wsx = 1.0 + rng() * 0.14;
      const wsy = 0.72 + rng() * 0.18;
      const wallY = minY - 0.04;
      const wallRotY = yaw + Math.PI * 0.5;
      dummy.position.set(x, wallY, z);
      dummy.rotation.set(0, wallRotY, (rng() - 0.5) * 0.03);
      dummy.scale.set(wsx, wsy, 0.92);
      dummy.updateMatrix();
      wallMatrices.push(dummy.matrix.clone());
      wallColors.push(new THREE.Color(wallTones[Math.floor(rng() * wallTones.length)]));
      const wCol = physics.createStaticBox({
        halfExtents: { x: 0.72 * wsx, y: 0.52 * wsy, z: 0.28 },
        position: { x, y: wallY + 0.36 * wsy, z },
        rotationEuler: { x: 0, y: wallRotY, z: 0 },
      });
      unsafeColliderHandles.add(wCol.handle);
    }
  }

  const wallInst = new THREE.InstancedMesh(wallGeom, wallMat, wallMatrices.length);
  wallInst.name = 'LowGardenAndRuinWalls';
  wallInst.castShadow = false;
  wallInst.receiveShadow = true;
  for (let i = 0; i < wallMatrices.length; i += 1) {
    const m = wallMatrices[i];
    const c = wallColors[i];
    if (m) wallInst.setMatrixAt(i, m);
    if (c) wallInst.setColorAt(i, c);
  }
  wallInst.instanceMatrix.needsUpdate = true;
  if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
  parent.add(wallInst);

  // ── 4. Handcrafted Orchard Vegetable Farm (per-bed grounded timber planters, pumpkins, cabbages, trellis! 1 draw call!) ──
  const gardenParts: THREE.BufferGeometry[] = [];
  const pushColored = (raw: THREE.BufferGeometry, hex: number): void => {
    const g = raw.index ? raw.toNonIndexed() : raw;
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const col = new THREE.Color(hex);
    const p = g.getAttribute('position');
    const arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i += 1) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    gardenParts.push(g);
  };
  const gBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    hex: number,
    ry = 0,
    rz = 0,
  ): void => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    pushColored(g, hex);
  };
  const gPumpkin = (x: number, y: number, z: number, r: number): void => {
    const body = new THREE.IcosahedronGeometry(r, 1);
    body.scale(1.18, 0.82, 1.12);
    body.translate(x, y + r * 0.65, z);
    pushColored(body, 0xd9732b);
    const stem = new THREE.CylinderGeometry(r * 0.14, r * 0.22, r * 0.45, 5);
    stem.rotateZ(0.22);
    stem.translate(x + r * 0.06, y + r * 1.48, z);
    pushColored(stem, 0x4f7838);
  };
  const gCabbage = (x: number, y: number, z: number, s: number): void => {
    const core = new THREE.IcosahedronGeometry(0.18 * s, 0);
    core.scale(1.1, 0.78, 1.1);
    core.translate(x, y + 0.14 * s, z);
    pushColored(core, 0x8cb85a);
    for (let li = 0; li < 4; li += 1) {
      const a = (li / 4) * Math.PI * 2 + 0.4;
      const leaf = new THREE.ConeGeometry(0.16 * s, 0.26 * s, 4);
      leaf.rotateX(0.95);
      leaf.rotateY(a);
      leaf.translate(x + Math.sin(a) * 0.14 * s, y + 0.11 * s, z + Math.cos(a) * 0.14 * s);
      pushColored(leaf, 0x5c8c42);
    }
  };
  const gCarrot = (x: number, y: number, z: number): void => {
    for (let b = 0; b < 3; b += 1) {
      const a = (b / 3) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.06, 0.28, 3);
      frond.rotateZ(0.32);
      frond.rotateY(a);
      frond.translate(x, y + 0.13, z);
      pushColored(frond, 0x679e43);
    }
  };

  // Place 3 timber-framed raised beds individually grounded onto the terrain slope!
  const farmYaw = 0.22;
  const fCos = Math.cos(farmYaw);
  const fSin = Math.sin(farmYaw);
  const farmCx = -17.5;
  const farmCz = 6.0;
  const bedLen = 4.6;
  const bedW = 1.42;

  for (let row = 0; row < 3; row += 1) {
    const localZ = -2.0 + row * 2.0;
    const bx = farmCx + localZ * fSin;
    const bz = farmCz + localZ * fCos;
    // Sink each bed down to the lowest corner under its footprint -> ZERO floating corners!
    const hL = sampleIslandHeight(bx - bedLen * 0.48 * fCos, bz + bedLen * 0.48 * fSin);
    const hR = sampleIslandHeight(bx + bedLen * 0.48 * fCos, bz - bedLen * 0.48 * fSin);
    const hC = sampleIslandHeight(bx, bz);
    const baseY = Math.min(hL, hR, hC) - 0.18;
    const topSoilY = Math.max(hL, hR, hC) + 0.18;
    const frameH = Math.max(0.42, topSoilY - baseY + 0.08);
    const frameMidY = baseY + frameH * 0.5;

    const toW = (lx: number, lz: number): [number, number] => [
      bx + lx * fCos + lz * fSin,
      bz - lx * fSin + lz * fCos,
    ];

    // Mounded tilled dark soil bed inside frame
    gBox(bedLen - 0.14, frameH - 0.04, bedW - 0.14, bx, frameMidY - 0.02, bz, 0x573b26, farmYaw);
    // 4 timber side boards framing the bed
    const [fx, fz] = toW(0, bedW * 0.5);
    const [kx, kz] = toW(0, -bedW * 0.5);
    const [lx, lz] = toW(-bedLen * 0.5, 0);
    const [rx, rz] = toW(bedLen * 0.5, 0);
    gBox(bedLen + 0.1, frameH, 0.1, fx, frameMidY, fz, 0x875f3c, farmYaw);
    gBox(bedLen + 0.1, frameH, 0.1, kx, frameMidY, kz, 0x7b5535, farmYaw);
    gBox(0.1, frameH, bedW + 0.1, lx, frameMidY, lz, 0x805a39, farmYaw);
    gBox(0.1, frameH, bedW + 0.1, rx, frameMidY, rz, 0x805a39, farmYaw);
    // 4 sturdy wooden corner stakes
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const [px, pz] = toW(sx * (bedLen * 0.5), sz * (bedW * 0.5));
        gBox(0.14, frameH + 0.18, 0.14, px, frameMidY + 0.06, pz, 0x5c3e24, farmYaw);
      }
    }

    // Solid collider matching raised bed frame + soil!
    const bedCol = physics.createStaticBox({
      halfExtents: { x: (bedLen + 0.16) * 0.5, y: (frameH + 0.18) * 0.5, z: (bedW + 0.16) * 0.5 },
      position: { x: bx, y: frameMidY + 0.05, z: bz },
      rotationEuler: { x: 0, y: farmYaw, z: 0 },
    });
    unsafeColliderHandles.add(bedCol.handle);

    // Crops seated solidly on topSoilY!
    if (row === 0) {
      // Sculpted autumn pumpkins + winding green vine runners
      for (let k = 0; k < 4; k += 1) {
        const [cx, cz] = toW(-1.65 + k * 1.1, (k % 2 === 0 ? -0.22 : 0.22));
        gPumpkin(cx, topSoilY - 0.04, cz, 0.26 + (k % 2) * 0.06);
      }
    } else if (row === 1) {
      // Leafy layered cabbages in two neat staggered rows
      for (let k = 0; k < 5; k += 1) {
        const [cx, cz] = toW(-1.75 + k * 0.88, -0.26);
        gCabbage(cx, topSoilY - 0.02, cz, 0.95);
        const [c2x, c2z] = toW(-1.4 + k * 0.82, 0.28);
        if (k < 4) gCabbage(c2x, topSoilY - 0.02, c2z, 0.85);
      }
    } else {
      // Carrot frond rows + rustic wooden climbing-bean trellis!
      for (let k = 0; k < 6; k += 1) {
        const [cx, cz] = toW(-1.75 + k * 0.7, 0.28);
        gCarrot(cx, topSoilY - 0.02, cz);
      }
      for (const sx of [-1.45, 0, 1.45]) {
        const [tx, tz] = toW(sx, -0.32);
        gBox(0.08, 1.25, 0.08, tx, topSoilY + 0.56, tz, 0x6b4b2e, farmYaw);
      }
      const [barX, barZ] = toW(0, -0.32);
      gBox(3.15, 0.06, 0.06, barX, topSoilY + 1.05, barZ, 0x825b38, farmYaw);
      gBox(3.15, 0.06, 0.06, barX, topSoilY + 0.62, barZ, 0x825b38, farmYaw);
      const trellisCol = physics.createStaticBox({
        halfExtents: { x: 1.62, y: 0.72, z: 0.16 },
        position: { x: barX, y: topSoilY + 0.65, z: barZ },
        rotationEuler: { x: 0, y: farmYaw, z: 0 },
      });
      unsafeColliderHandles.add(trellisCol.handle);
      for (let v = 0; v < 5; v += 1) {
        const [vx, vz] = toW(-1.2 + v * 0.6, -0.3);
        const vine = new THREE.IcosahedronGeometry(0.22, 0);
        vine.scale(1.15, 1.5, 0.45);
        vine.rotateY(farmYaw);
        vine.translate(vx, topSoilY + 0.68 + (v % 2) * 0.16, vz);
        pushColored(vine, v % 2 === 0 ? 0x5c8a42 : 0x709e4d);
      }
    }
  }

  // Wooden watering barrel beside the south-west bed corner
  const barPx = farmCx - 2.95 * fCos;
  const barPz = farmCz + 2.95 * fSin;
  const barPy = sampleIslandHeight(barPx, barPz) - 0.06;
  const barrel = new THREE.CylinderGeometry(0.32, 0.27, 0.78, 9);
  barrel.translate(barPx, barPy + 0.39, barPz);
  pushColored(barrel, 0x8c623d);
  const bWater = new THREE.CylinderGeometry(0.27, 0.27, 0.04, 9);
  bWater.translate(barPx, barPy + 0.75, barPz);
  pushColored(bWater, 0x3b7688);
  const barrelCol = physics.createStaticCylinder(0.34, 0.44, {
    x: barPx,
    y: barPy + 0.44,
    z: barPz,
  });
  unsafeColliderHandles.add(barrelCol.handle);

  const gardenGeom = ab.trackGeom(mergeGeometries(gardenParts, false));
  for (const g of gardenParts) g.dispose();
  const gardenMesh = new THREE.Mesh(
    gardenGeom,
    ab.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
      }),
    ),
  );
  gardenMesh.receiveShadow = true;
  gardenMesh.castShadow = false;
  gardenMesh.name = 'OrchardVegetableGarden';
  parent.add(gardenMesh);

  // ── 5. Ground-Hugging Grass Tufts (3-blade star fan, 1 draw call for ~360 tufts!) ──
  const bladeParts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 3; b += 1) {
    const bg = new THREE.ConeGeometry(0.11, 0.46, 3, 1, true).toNonIndexed();
    bg.translate(0, 0.23, 0);
    bg.rotateZ(0.28);
    bg.rotateY((b / 3) * Math.PI * 2);
    bg.deleteAttribute('uv');
    bg.computeVertexNormals();
    bladeParts.push(bg);
  }
  const tuftGeom = ab.trackGeom(mergeGeometries(bladeParts, false));
  for (const p of bladeParts) p.dispose();
  const tuftMat = ab.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const tuftMatrices: THREE.Matrix4[] = [];
  const tuftColors: THREE.Color[] = [];
  const grassTones = [0x82a34c, 0x709246, 0x94b054, 0x618242];

  for (let i = 0; i < 650; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = 4 + Math.sqrt(rng()) * 49;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = sampleIslandHeight(x, z);
    if (y < WATER_LEVEL_Y + 0.55) continue;
    if (distanceToNearestPath(x, z) < 1.85) continue;
    if (Math.hypot(x, z - 25) < 6.8) continue; // keep Village cobble plaza clean
    if (isNearAnyStructure(x, z, 0.9)) continue;
    const n = estimateTerrainNormal(x, z);
    if (n.y < 0.86) continue; // no grass sprouting vertically off cliff walls

    const s = 0.72 + rng() * 0.78;
    dummy.position.set(x, y - 0.03, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.8 + rng() * 0.5), s);
    dummy.updateMatrix();
    tuftMatrices.push(dummy.matrix.clone());
    tuftColors.push(new THREE.Color(grassTones[Math.floor(rng() * grassTones.length)]));
    if (tuftMatrices.length >= 380) break;
  }

  const tuftInst = new THREE.InstancedMesh(tuftGeom, tuftMat, tuftMatrices.length);
  tuftInst.name = 'GroundGrassTufts';
  tuftInst.receiveShadow = true;
  tuftInst.castShadow = false;
  for (let i = 0; i < tuftMatrices.length; i += 1) {
    const m = tuftMatrices[i];
    const c = tuftColors[i];
    if (m) tuftInst.setMatrixAt(i, m);
    if (c) tuftInst.setColorAt(i, c);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  parent.add(tuftInst);

  // ── 6. Rooted White & Golden Wildflowers with real stems (1 draw call for ~140 blooms!) ──
  const stemGeom = new THREE.CylinderGeometry(0.022, 0.032, 0.28, 3, 1, true).toNonIndexed();
  stemGeom.translate(0, 0.14, 0);
  stemGeom.deleteAttribute('uv');
  stemGeom.computeVertexNormals();
  const stemCol = new THREE.Color(0x5f8c3e);
  const sArr = new Float32Array(stemGeom.getAttribute('position').count * 3);
  for (let i = 0; i < stemGeom.getAttribute('position').count; i += 1) {
    sArr[i * 3] = stemCol.r;
    sArr[i * 3 + 1] = stemCol.g;
    sArr[i * 3 + 2] = stemCol.b;
  }
  stemGeom.setAttribute('color', new THREE.BufferAttribute(sArr, 3));

  const blossomGeom = new THREE.CylinderGeometry(0.14, 0.06, 0.06, 5).toNonIndexed();
  blossomGeom.translate(0, 0.29, 0);
  blossomGeom.deleteAttribute('uv');
  blossomGeom.computeVertexNormals();
  const bArr = new Float32Array(blossomGeom.getAttribute('position').count * 3);
  bArr.fill(1);
  blossomGeom.setAttribute('color', new THREE.BufferAttribute(bArr, 3));

  const flowerGeom = ab.trackGeom(mergeGeometries([stemGeom, blossomGeom], false));
  stemGeom.dispose();
  blossomGeom.dispose();
  const flowerMat = ab.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      flatShading: true,
    }),
  );
  const flowerMatrices: THREE.Matrix4[] = [];
  const flowerColors: THREE.Color[] = [];
  const bloomTones = [0xf2eee0, 0xebcb52, 0xf5f2e6, 0xe8b44c];

  for (let i = 0; i < 240; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = 6 + Math.sqrt(rng()) * 42;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = sampleIslandHeight(x, z);
    if (y < WATER_LEVEL_Y + 0.75) continue;
    if (distanceToNearestPath(x, z) < 2.0) continue;
    if (Math.hypot(x, z - 25) < 7.2) continue;
    if (isNearAnyStructure(x, z, 1.0)) continue;
    if (estimateTerrainNormal(x, z).y < 0.88) continue;

    const s = 0.75 + rng() * 0.55;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI, (rng() - 0.5) * 0.14);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    flowerMatrices.push(dummy.matrix.clone());
    flowerColors.push(new THREE.Color(bloomTones[Math.floor(rng() * bloomTones.length)]));
    if (flowerMatrices.length >= 140) break;
  }

  const flowerInst = new THREE.InstancedMesh(flowerGeom, flowerMat, flowerMatrices.length);
  flowerInst.name = 'GroundWildflowers';
  for (let i = 0; i < flowerMatrices.length; i += 1) {
    const m = flowerMatrices[i];
    const c = flowerColors[i];
    if (m) flowerInst.setMatrixAt(i, m);
    if (c) flowerInst.setColorAt(i, c);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  parent.add(flowerInst);

  // ── 7. Floating Lily Pads in Marsh & Central Pond (1 draw call!) ──
  const padGeom = ab.trackGeom(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 7, 1, false, 0.25, Math.PI * 1.85));
  const padMat = ab.trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c8a4c, roughness: 0.75, flatShading: true }),
  );
  const padMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < 60; i += 1) {
    const isPond = i < 18;
    const cx = isPond ? 1.5 : 34.5;
    const cz = isPond ? -4.5 : 2.5;
    const rad = isPond ? 1.2 + rng() * 3.8 : 2.5 + rng() * 10.2;
    const a = rng() * Math.PI * 2;
    const x = cx + Math.cos(a) * rad;
    const z = cz + Math.sin(a) * rad;
    if (sampleIslandHeight(x, z) > WATER_LEVEL_Y - 0.14) continue;
    dummy.position.set(x, WATER_LEVEL_Y + 0.03, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + rng() * 0.75);
    dummy.updateMatrix();
    padMatrices.push(dummy.matrix.clone());
    if (padMatrices.length >= 26) break;
  }
  const padInst = new THREE.InstancedMesh(padGeom, padMat, padMatrices.length);
  padInst.name = 'WaterLilyPads';
  for (let i = 0; i < padMatrices.length; i += 1) {
    const m = padMatrices[i];
    if (m) padInst.setMatrixAt(i, m);
  }
  padInst.instanceMatrix.needsUpdate = true;
  parent.add(padInst);

  // ── 8. Stylized Shoreline Surf Foam Ring (1 animated translucent draw call!) ──
  const foamSegs = 96;
  const foamVerts: number[] = [];
  const foamIdx: number[] = [];
  for (let i = 0; i < foamSegs; i += 1) {
    const a = (i / foamSegs) * Math.PI * 2;
    const rBase = sampleCoastRadius(a);
    const wave = Math.sin(a * 9) * 0.8 + fbm2D(Math.cos(a) * 4, Math.sin(a) * 4) * 1.1;
    const rIn = rBase - 0.6 + wave * 0.35;
    const rOut = rBase + 3.4 + wave;
    foamVerts.push(Math.cos(a) * rIn, WATER_LEVEL_Y + 0.055, Math.sin(a) * rIn);
    foamVerts.push(Math.cos(a) * rOut, WATER_LEVEL_Y + 0.04, Math.sin(a) * rOut);
    const next = (i + 1) % foamSegs;
    const v0 = i * 2;
    const v1 = v0 + 1;
    const v2 = next * 2;
    const v3 = v2 + 1;
    foamIdx.push(v0, v2, v1, v1, v2, v3);
  }
  const foamGeom = ab.trackGeom(new THREE.BufferGeometry());
  foamGeom.setAttribute('position', new THREE.Float32BufferAttribute(foamVerts, 3));
  foamGeom.setIndex(foamIdx);
  foamGeom.computeVertexNormals();
  const foamMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6f2f5,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const foamMesh = new THREE.Mesh(foamGeom, foamMat);
  foamMesh.name = 'ShorelineFoamRing';
  parent.add(foamMesh);

  return foamMesh;
}
