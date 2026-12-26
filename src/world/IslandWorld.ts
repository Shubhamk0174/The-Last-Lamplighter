import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameConfig } from '../config/gameConfig';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import {
  buildChapelLamp,
  buildChapelMirror,
  buildChapelRuins,
  buildKeeperCottage,
  buildLighthouse,
  buildLighthouseLamp,
} from './assets/chapelLighthouseAssets';
import { AssetBuilder, PALETTE } from './assets/geometryHelpers';
import {
  buildMarshLamp,
  buildOrchardLamp,
  buildOrchardShed,
  buildWindmill,
  buildWindmillCrank,
} from './assets/orchardMarshAssets';
import {
  buildBakery,
  buildBoat,
  buildCottage,
  buildPierSection,
  buildVillageAndDockProps,
  buildVillageLamp,
  buildWell,
} from './assets/villageAssets';
import {
  BOARDWALK_POINTS,
  buildInstancedClusters,
  distanceToNearestPath,
  ISLAND_GRID_SEGMENTS,
  ISLAND_LAMPS,
  ISLAND_SHORTCUT_GATES,
  ISLAND_STRUCTURES,
  ISLAND_WORLD_HALF_SIZE,
  ISLAND_ZONES,
  sampleIslandHeight,
  STEPPING_STONES,
  WATER_LEVEL_Y,
  type InstancedClusterDef,
  type LampDef,
  type LampId,
  type ShortcutId,
  type StructureDef,
  type ZoneId,
} from './islandLayout';
import type { IslandState } from './IslandState';

interface LampVisual {
  def: LampDef;
  bulbMat: THREE.MeshStandardMaterial;
  halo: THREE.Mesh;
}

interface GateVisual {
  mesh: THREE.Object3D;
  collider: RAPIER.Collider;
}

/**
 * Builds Hollowmere Island with detailed procedural 3D structures derived from
 * `reference_image/` turnaround sheets.
 *
 * - Terrain mesh & Rapier trimesh share identical heights from `sampleIslandHeight`.
 * - Repeated foliage, rocks, fences, boardwalk decks, posts, and stepping stones use InstancedMesh.
 * - Static structural sub-meshes merge into 1 vertex-colored BufferGeometry via `mergeGeometries`.
 * - Collision primitives remain completely decoupled from visual meshes.
 */
export class IslandWorld {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly ab: AssetBuilder;

  private readonly lampVisuals = new Map<LampId, LampVisual>();
  private readonly lampBulbMaterials = new Set<THREE.Material>();
  private readonly barrierVisuals = new Map<ZoneId, GateVisual>();
  private readonly shortcutVisuals = new Map<ShortcutId, GateVisual>();
  private readonly unsafeColliderHandles = new Set<number>();

  private windmillSails: THREE.Object3D | null = null;
  private lighthouseBeam: THREE.Object3D | null = null;
  private elapsedSec = 0;

  constructor(scene: THREE.Scene, physics: PhysicsWorld, config: GameConfig) {
    this.group.name = 'HollowmereIsland';
    scene.add(this.group);
    this.ab = new AssetBuilder(this.geometries, this.materials);

    this.setupAtmosphereAndLights(scene, config);
    this.buildTerrain(physics);
    this.buildWaterPlane();
    this.buildStructures(physics);
    buildVillageAndDockProps(this.ab, this.group);
    this.buildBoardwalkAndSteppingStones(physics);
    this.buildInstancedProps(physics);
    this.buildLamps(physics);
    this.buildFogBarriers(physics);
    this.buildShortcutGates(physics);
    this.batchStaticStructures();
  }

  isUnsafeCollider(collider: RAPIER.Collider): boolean {
    return this.unsafeColliderHandles.has(collider.handle);
  }

  syncState(state: IslandState): void {
    for (const [lampId, visual] of this.lampVisuals) {
      const lit = state.isLampLit(lampId);
      visual.bulbMat.color.setHex(lit ? 0xffe6a6 : 0x62707a);
      visual.bulbMat.emissive.setHex(lit ? 0xffae42 : 0x000000);
      visual.bulbMat.emissiveIntensity = lit ? 1.6 : 0.0;
      visual.halo.visible = lit;
    }

    if (this.lighthouseBeam) {
      this.lighthouseBeam.visible = state.isLampLit('L5');
    }

    for (const [zoneId, gate] of this.barrierVisuals) {
      const open = state.isBarrierOpen(zoneId);
      gate.mesh.visible = !open;
      gate.collider.setEnabled(!open);
    }

    for (const [shortcutId, gate] of this.shortcutVisuals) {
      const open = state.isShortcutOpen(shortcutId);
      gate.mesh.visible = !open;
      gate.collider.setEnabled(!open);
    }
  }

  update(dt: number): void {
    this.elapsedSec += dt;
    if (this.windmillSails) {
      this.windmillSails.rotation.z = this.elapsedSec * 0.45;
    }
    if (this.lighthouseBeam?.visible) {
      this.lighthouseBeam.rotation.y = this.elapsedSec * 0.55;
    }
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const light of this.lights) {
      light.parent?.remove(light);
    }
    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.lampVisuals.clear();
    this.lampBulbMaterials.clear();
    this.barrierVisuals.clear();
    this.shortcutVisuals.clear();
    this.unsafeColliderHandles.clear();
  }

  private setupAtmosphereAndLights(scene: THREE.Scene, config: GameConfig): void {
    const r = config.renderer;
    scene.background = new THREE.Color(0xbecfd9);
    scene.fog = new THREE.Fog(0xbecfd9, 44, 158);

    const hemi = new THREE.HemisphereLight(0xe4eff6, 0x5c665b, 1.25);
    hemi.position.set(0, 50, 0);
    scene.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(r.sunColor, r.sunIntensity);
    sun.position.set(42, 62, 38);
    sun.castShadow = true;
    sun.shadow.mapSize.set(r.shadowMapSize, r.shadowMapSize);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 175;
    const d = 66;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.radius = 2.2;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    this.lights.push(sun);
  }

  private buildTerrain(physics: PhysicsWorld): void {
    const segs = ISLAND_GRID_SEGMENTS;
    const size = ISLAND_WORLD_HALF_SIZE * 2;
    const step = size / segs;
    const vertCount = (segs + 1) * (segs + 1);

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices = new Uint32Array(segs * segs * 6);

    let vi = 0;
    for (let gz = 0; gz <= segs; gz += 1) {
      const z = -ISLAND_WORLD_HALF_SIZE + gz * step;
      for (let gx = 0; gx <= segs; gx += 1) {
        const x = -ISLAND_WORLD_HALF_SIZE + gx * step;
        const y = sampleIslandHeight(x, z);
        positions[vi * 3] = x;
        positions[vi * 3 + 1] = y;
        positions[vi * 3 + 2] = z;
        vi += 1;
      }
    }

    let ii = 0;
    for (let gz = 0; gz < segs; gz += 1) {
      for (let gx = 0; gx < segs; gx += 1) {
        const a = gz * (segs + 1) + gx;
        const b = a + 1;
        const c = a + (segs + 1);
        const d = c + 1;
        indices[ii] = a;
        indices[ii + 1] = c;
        indices[ii + 2] = b;
        indices[ii + 3] = b;
        indices[ii + 4] = c;
        indices[ii + 5] = d;
        ii += 6;
      }
    }

    const geom = this.ab.trackGeom(new THREE.BufferGeometry());
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
    geom.computeVertexNormals();

    const normals = geom.getAttribute('normal');
    const cSeabed = new THREE.Color(0x3a5a5c);
    const cSand = new THREE.Color(0xb8ab8a);
    const cGrass = new THREE.Color(0x6d875c);
    const cMarsh = new THREE.Color(0x4c6650);
    const cPath = new THREE.Color(0xab9472);
    const cRock = new THREE.Color(0x6e7378);
    const tempColor = new THREE.Color();

    for (let i = 0; i < vertCount; i += 1) {
      const x = positions[i * 3] ?? 0;
      const y = positions[i * 3 + 1] ?? 0;
      const z = positions[i * 3 + 2] ?? 0;
      const ny = normals.getY(i);
      const pathDist = distanceToNearestPath(x, z);
      const inMarsh = Math.hypot(x - 35, z - 3) < 16;

      if (y < WATER_LEVEL_Y - 0.15) tempColor.copy(cSeabed);
      else if (ny < 0.82 && y > 0.3) tempColor.copy(cRock);
      else if (pathDist < 2.2 && y > WATER_LEVEL_Y + 0.1) tempColor.copy(cPath);
      else if (y < WATER_LEVEL_Y + 0.65) tempColor.copy(cSand);
      else if (inMarsh) tempColor.copy(cMarsh);
      else tempColor.copy(cGrass);

      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.0,
        flatShading: true,
      }),
    );

    const terrainMesh = new THREE.Mesh(geom, mat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    terrainMesh.name = 'IslandTerrain';
    this.group.add(terrainMesh);

    physics.createStaticTrimesh(positions, indices);
  }

  private buildWaterPlane(): void {
    const geom = this.ab.trackGeom(new THREE.PlaneGeometry(340, 340, 1, 1));
    geom.rotateX(-Math.PI * 0.5);
    const mat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b6d7e,
        roughness: 0.32,
        metalness: 0.12,
        transparent: true,
        opacity: 0.84,
      }),
    );
    const water = new THREE.Mesh(geom, mat);
    water.position.y = WATER_LEVEL_Y;
    water.receiveShadow = true;
    water.name = 'IslandOceanWater';
    this.group.add(water);
  }

  private buildStructures(physics: PhysicsWorld): void {
    for (const s of ISLAND_STRUCTURES) {
      const root = new THREE.Group();
      root.name = `${s.id} (${s.assetId})`;
      root.position.set(s.position.x, s.position.y, s.position.z);
      root.rotation.y = s.yawRad;
      this.group.add(root);

      switch (s.kind) {
        case 'pier':
          buildPierSection(this.ab, root, s.size.x, s.size.z);
          break;
        case 'boardwalk':
          buildPierSection(this.ab, root, s.size.x, s.size.z);
          break;
        case 'ferry':
          buildBoat(this.ab, root, 1.45, true);
          break;
        case 'rowboat':
          buildBoat(this.ab, root, 1.0, false);
          break;
        case 'well':
          buildWell(this.ab, root);
          break;
        case 'cottage':
          buildCottage(this.ab, root);
          break;
        case 'bakery':
          buildBakery(this.ab, root);
          break;
        case 'orchard-shed':
          buildOrchardShed(this.ab, root);
          break;
        case 'windmill':
          this.windmillSails = buildWindmill(this.ab, root);
          break;
        case 'windmill-crank':
          buildWindmillCrank(this.ab, root);
          break;
        case 'chapel-ruins':
          buildChapelRuins(this.ab, root);
          break;
        case 'chapel-mirror':
          buildChapelMirror(this.ab, root);
          break;
        case 'lighthouse':
          this.lighthouseBeam = buildLighthouse(this.ab, root);
          break;
        case 'keeper-cottage':
          buildKeeperCottage(this.ab, root);
          break;
        default:
          this.ab.box(
            root,
            s.size.x,
            s.size.y,
            s.size.z,
            this.ab.mat(s.color),
            0,
            s.size.y * 0.5,
            0,
          );
          break;
      }

      if (s.solid) {
        this.addStructureCollider(physics, s);
      }
    }
  }

  private addStructureCollider(physics: PhysicsWorld, s: StructureDef): void {
    let collider: RAPIER.Collider;
    if (s.kind === 'chapel-ruins') {
      const base = { x: s.position.x, y: s.position.y, z: s.position.z };
      physics.createStaticBox({
        halfExtents: { x: 4.6, y: 0.2, z: 5.75 },
        position: { x: base.x, y: base.y + 0.2, z: base.z },
      });
      physics.createStaticBox({
        halfExtents: { x: 0.45, y: 2.2, z: 5.3 },
        position: { x: base.x - 4.15, y: base.y + 2.4, z: base.z },
      });
      physics.createStaticBox({
        halfExtents: { x: 0.45, y: 1.6, z: 5.3 },
        position: { x: base.x + 4.15, y: base.y + 1.8, z: base.z },
      });
      physics.createStaticBox({
        halfExtents: { x: 1.45, y: 3.1, z: 0.48 },
        position: { x: base.x - 3.15, y: base.y + 3.3, z: base.z + 5.25 },
      });
      physics.createStaticBox({
        halfExtents: { x: 1.45, y: 3.1, z: 0.48 },
        position: { x: base.x + 3.15, y: base.y + 3.3, z: base.z + 5.25 },
      });
      physics.createStaticBox({
        halfExtents: { x: 4.6, y: 2.6, z: 0.48 },
        position: { x: base.x, y: base.y + 2.8, z: base.z - 5.25 },
      });
      return;
    }

    if (s.kind === 'lighthouse' || s.kind === 'windmill' || s.kind === 'well') {
      collider = physics.createStaticCylinder(s.size.x * 0.46, s.size.y * 0.5, {
        x: s.position.x,
        y: s.position.y + s.size.y * 0.5,
        z: s.position.z,
      });
    } else {
      collider = physics.createStaticBox({
        halfExtents: { x: s.size.x * 0.5, y: s.size.y * 0.5, z: s.size.z * 0.5 },
        position: {
          x: s.position.x,
          y: s.position.y + s.size.y * 0.5,
          z: s.position.z,
        },
        rotationEuler: { x: 0, y: s.yawRad, z: 0 },
      });
    }

    if (!s.safeSurface) {
      this.unsafeColliderHandles.add(collider.handle);
    }
  }

  private buildBoardwalkAndSteppingStones(physics: PhysicsWorld): void {
    const segCount = BOARDWALK_POINTS.length - 1;
    const deckGeom = this.ab.trackGeom(new THREE.BoxGeometry(2.6, 0.24, 1.0));
    const woodMat = this.ab.mat(PALETTE.woodWeathered, 0.9);
    const postMat = this.ab.mat(PALETTE.timber, 0.9);
    const inst = new THREE.InstancedMesh(deckGeom, woodMat, segCount);
    inst.castShadow = true;
    inst.receiveShadow = true;

    const postGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.11, 0.13, 1.65, 6));
    const postsInst = new THREE.InstancedMesh(postGeom, postMat, BOARDWALK_POINTS.length * 2);
    postsInst.castShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < segCount; i += 1) {
      const a = BOARDWALK_POINTS[i];
      const b = BOARDWALK_POINTS[i + 1];
      if (!a || !b) continue;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 0.35;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const y = 0.52;

      dummy.position.set(mx, y, mz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      physics.createStaticBox({
        halfExtents: { x: 1.3, y: 0.14, z: len * 0.5 },
        position: { x: mx, y, z: mz },
        rotationEuler: { x: 0, y: yaw, z: 0 },
      });
    }

    // Side railing posts along boardwalk waypoints.
    for (let i = 0; i < BOARDWALK_POINTS.length; i += 1) {
      const cur = BOARDWALK_POINTS[i];
      const prev = BOARDWALK_POINTS[Math.max(0, i - 1)];
      const next = BOARDWALK_POINTS[Math.min(BOARDWALK_POINTS.length - 1, i + 1)];
      if (!cur || !prev || !next) continue;
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = -tz / tLen;
      const nz = tx / tLen;
      for (let s = 0; s < 2; s += 1) {
        const sign = s === 0 ? -1 : 1;
        dummy.position.set(cur.x + nx * 1.18 * sign, 0.65, cur.z + nz * 1.18 * sign);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        postsInst.setMatrixAt(i * 2 + s, dummy.matrix);
      }
    }

    inst.instanceMatrix.needsUpdate = true;
    postsInst.instanceMatrix.needsUpdate = true;
    this.group.add(inst, postsInst);

    // Instanced stepping stones (marked unsafeSurface).
    const stoneGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.75, 0.85, 1.4, 8));
    const stoneInst = new THREE.InstancedMesh(
      stoneGeom,
      this.ab.mat(PALETTE.stoneMoss, 0.92),
      STEPPING_STONES.length,
    );
    stoneInst.castShadow = true;
    stoneInst.receiveShadow = true;

    for (let i = 0; i < STEPPING_STONES.length; i += 1) {
      const st = STEPPING_STONES[i];
      if (!st) continue;
      dummy.position.set(st.x, -0.35, st.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(i, dummy.matrix);

      const col = physics.createStaticCylinder(0.75, 0.7, { x: st.x, y: -0.35, z: st.z });
      this.unsafeColliderHandles.add(col.handle);
    }
    stoneInst.instanceMatrix.needsUpdate = true;
    this.group.add(stoneInst);
  }

  private buildInstancedProps(physics: PhysicsWorld): void {
    const clusters: InstancedClusterDef[] = buildInstancedClusters();
    const dummy = new THREE.Object3D();

    for (const cluster of clusters) {
      const count = cluster.instances.length;
      if (count === 0) continue;

      if (cluster.kind === 'pine') {
        // Multi-tiered evergreen pine silhouette matching Pine_tree_game_asset.
        const trunkGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.22, 0.42, 2.4, 7));
        const tier1Geom = this.ab.trackGeom(new THREE.ConeGeometry(2.15, 2.6, 8));
        const tier2Geom = this.ab.trackGeom(new THREE.ConeGeometry(1.7, 2.35, 8));
        const tier3Geom = this.ab.trackGeom(new THREE.ConeGeometry(1.15, 2.1, 8));
        const trunks = new THREE.InstancedMesh(trunkGeom, this.ab.mat(PALETTE.timber, 0.92), count);
        const pineMat = this.ab.mat(PALETTE.foliagePine, 0.88);
        const t1 = new THREE.InstancedMesh(tier1Geom, pineMat, count);
        const t2 = new THREE.InstancedMesh(tier2Geom, pineMat, count);
        const t3 = new THREE.InstancedMesh(tier3Geom, pineMat, count);
        trunks.castShadow = true;
        t1.castShadow = true;
        t2.castShadow = true;
        t3.castShadow = true;

        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          const s = it.scale;
          dummy.rotation.set(0, it.rotationY, 0);
          dummy.scale.setScalar(s);

          dummy.position.set(it.position.x, it.position.y + 1.15 * s, it.position.z);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.position.x, it.position.y + 2.6 * s, it.position.z);
          dummy.updateMatrix();
          t1.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.position.x, it.position.y + 4.1 * s, it.position.z);
          dummy.updateMatrix();
          t2.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.position.x, it.position.y + 5.45 * s, it.position.z);
          dummy.updateMatrix();
          t3.setMatrixAt(i, dummy.matrix);

          physics.createStaticCylinder(0.55 * s, 3.25 * s, {
            x: it.position.x,
            y: it.position.y + 3.25 * s,
            z: it.position.z,
          });
        }
        trunks.instanceMatrix.needsUpdate = true;
        t1.instanceMatrix.needsUpdate = true;
        t2.instanceMatrix.needsUpdate = true;
        t3.instanceMatrix.needsUpdate = true;
        this.group.add(trunks, t1, t2, t3);
      } else if (cluster.kind === 'apple') {
        // Multi-cluster apple tree canopy + visible red apples!
        const trunkGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.24, 0.44, 2.35, 7));
        const crownGeom = this.ab.trackGeom(new THREE.IcosahedronGeometry(1.35, 0));
        const appleGeom = this.ab.trackGeom(new THREE.SphereGeometry(0.22, 6, 4));
        const trunks = new THREE.InstancedMesh(trunkGeom, this.ab.mat(PALETTE.timber, 0.92), count);
        const crowns = new THREE.InstancedMesh(
          crownGeom,
          this.ab.mat(PALETTE.foliageApple, 0.86),
          count * 3,
        );
        const apples = new THREE.InstancedMesh(
          appleGeom,
          this.ab.mat(PALETTE.apple, 0.65),
          count * 4,
        );
        trunks.castShadow = true;
        crowns.castShadow = true;

        const crownOffsets: [number, number, number, number][] = [
          [0, 3.35, 0, 1.15],
          [-0.95, 2.75, 0.45, 0.85],
          [0.9, 2.8, -0.5, 0.88],
        ];
        const appleOffsets: [number, number, number][] = [
          [-1.15, 2.7, 1.0],
          [1.05, 2.85, 0.85],
          [0.25, 3.7, -1.2],
          [-0.45, 2.6, -1.15],
        ];

        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          const s = it.scale;
          dummy.rotation.set(0, it.rotationY, 0);
          dummy.scale.setScalar(s);
          dummy.position.set(it.position.x, it.position.y + 1.1 * s, it.position.z);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          crownOffsets.forEach(([ox, oy, oz, cs], ci) => {
            dummy.position.set(
              it.position.x + ox * s,
              it.position.y + oy * s,
              it.position.z + oz * s,
            );
            dummy.scale.setScalar(s * cs);
            dummy.updateMatrix();
            crowns.setMatrixAt(i * 3 + ci, dummy.matrix);
          });

          appleOffsets.forEach(([ox, oy, oz], ai) => {
            dummy.position.set(
              it.position.x + ox * s,
              it.position.y + oy * s,
              it.position.z + oz * s,
            );
            dummy.scale.setScalar(s);
            dummy.updateMatrix();
            apples.setMatrixAt(i * 4 + ai, dummy.matrix);
          });

          physics.createStaticCylinder(0.45 * s, 2.25 * s, {
            x: it.position.x,
            y: it.position.y + 2.25 * s,
            z: it.position.z,
          });
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        apples.instanceMatrix.needsUpdate = true;
        this.group.add(trunks, crowns, apples);
      } else if (cluster.kind === 'marsh-tree') {
        // Gnarled leafless dead trees with forked branches matching Dead_marsh_tree_asset.
        const trunkGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.18, 0.56, 5.2, 6));
        const branchGeom = this.ab.trackGeom(new THREE.CylinderGeometry(0.06, 0.16, 2.4, 5));
        const mat = this.ab.mat(PALETTE.deadWood, 0.94);
        const trunks = new THREE.InstancedMesh(trunkGeom, mat, count);
        const branches = new THREE.InstancedMesh(branchGeom, mat, count * 2);
        trunks.castShadow = true;

        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          const s = it.scale;
          dummy.position.set(it.position.x, it.position.y + 2.5 * s, it.position.z);
          dummy.rotation.set(0.08, it.rotationY, 0.05);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.position.x + 0.65 * s, it.position.y + 4.4 * s, it.position.z);
          dummy.rotation.set(0.3, it.rotationY, -0.78);
          dummy.updateMatrix();
          branches.setMatrixAt(i * 2, dummy.matrix);

          dummy.position.set(
            it.position.x - 0.55 * s,
            it.position.y + 3.9 * s,
            it.position.z + 0.3 * s,
          );
          dummy.rotation.set(-0.25, it.rotationY, 0.85);
          dummy.updateMatrix();
          branches.setMatrixAt(i * 2 + 1, dummy.matrix);

          physics.createStaticCylinder(0.45 * s, 2.5 * s, {
            x: it.position.x,
            y: it.position.y + 2.5 * s,
            z: it.position.z,
          });
        }
        trunks.instanceMatrix.needsUpdate = true;
        branches.instanceMatrix.needsUpdate = true;
        this.group.add(trunks, branches);
      } else if (cluster.kind === 'rock') {
        const geom = this.ab.trackGeom(new THREE.DodecahedronGeometry(1.35, 0));
        const mesh = new THREE.InstancedMesh(geom, this.ab.mat(PALETTE.stoneDark, 0.92), count);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          dummy.position.set(it.position.x, it.position.y + 0.55 * it.scale, it.position.z);
          dummy.rotation.set(0.15, it.rotationY, -0.1);
          dummy.scale.set(it.scale * 1.15, it.scale * 0.85, it.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          const col = physics.createStaticCylinder(1.2 * it.scale, 0.9 * it.scale, {
            x: it.position.x,
            y: it.position.y + 0.7 * it.scale,
            z: it.position.z,
          });
          this.unsafeColliderHandles.add(col.handle);
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      } else if (cluster.kind === 'reed') {
        const geom = this.ab.trackGeom(new THREE.ConeGeometry(0.42, 1.35, 5));
        const mesh = new THREE.InstancedMesh(geom, this.ab.mat(PALETTE.foliageMarsh, 0.9), count);
        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          dummy.position.set(it.position.x, it.position.y + 0.55 * it.scale, it.position.z);
          dummy.rotation.set(0, it.rotationY, 0);
          dummy.scale.setScalar(it.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      } else {
        // Multi-part wooden rail fence merged once into 1 InstancedMesh!
        const fenceParts: THREE.BufferGeometry[] = [];
        const addFenceBox = (
          w: number,
          h: number,
          d: number,
          x: number,
          y: number,
          rz = 0,
        ): void => {
          const bg = new THREE.BoxGeometry(w, h, d).toNonIndexed();
          bg.rotateZ(rz);
          bg.translate(x, y, 0);
          bg.deleteAttribute('uv');
          bg.computeVertexNormals();
          fenceParts.push(bg);
        };
        addFenceBox(0.16, 1.15, 0.16, -1.1, 0.55);
        addFenceBox(0.16, 1.15, 0.16, 0, 0.55);
        addFenceBox(0.16, 1.15, 0.16, 1.1, 0.55);
        addFenceBox(2.4, 0.12, 0.1, 0, 0.92);
        addFenceBox(2.4, 0.12, 0.1, 0, 0.48);
        addFenceBox(1.18, 0.08, 0.08, -0.55, 0.7, 0.36);
        addFenceBox(1.18, 0.08, 0.08, 0.55, 0.7, -0.36);
        const fenceGeom = this.ab.trackGeom(mergeGeometries(fenceParts, false));
        for (const p of fenceParts) p.dispose();

        const mesh = new THREE.InstancedMesh(fenceGeom, this.ab.mat(PALETTE.timber, 0.9), count);
        mesh.castShadow = true;
        for (let i = 0; i < count; i += 1) {
          const it = cluster.instances[i];
          if (!it) continue;
          dummy.position.set(it.position.x, it.position.y, it.position.z);
          dummy.rotation.set(0, it.rotationY, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          physics.createStaticBox({
            halfExtents: { x: 1.2, y: 0.55, z: 0.14 },
            position: { x: it.position.x, y: it.position.y + 0.5, z: it.position.z },
            rotationEuler: { x: 0, y: it.rotationY, z: 0 },
          });
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      }
    }
  }

  private buildLamps(physics: PhysicsWorld): void {
    for (const def of ISLAND_LAMPS) {
      const root = new THREE.Group();
      root.name = `${def.id} (${def.assetId})`;
      root.position.set(def.position.x, def.position.y, def.position.z);
      this.group.add(root);

      let built: { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh };
      switch (def.id) {
        case 'L1':
          built = buildVillageLamp(this.ab, root);
          break;
        case 'L2':
          built = buildOrchardLamp(this.ab, root);
          break;
        case 'L3':
          built = buildMarshLamp(this.ab, root);
          break;
        case 'L4':
          built = buildChapelLamp(this.ab, root);
          break;
        case 'L5':
          built = buildLighthouseLamp(this.ab, root);
          break;
      }

      const col = physics.createStaticCylinder(0.45, def.height * 0.5, {
        x: def.position.x,
        y: def.position.y + def.height * 0.5,
        z: def.position.z,
      });
      this.unsafeColliderHandles.add(col.handle);
      this.lampBulbMaterials.add(built.bulbMat);
      this.lampVisuals.set(def.id, { def, bulbMat: built.bulbMat, halo: built.halo });
    }
  }

  private buildFogBarriers(physics: PhysicsWorld): void {
    const fogMat = this.ab.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xdbe7ee,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const postMat = this.ab.mat(PALETTE.stoneDark, 0.9);

    for (const zone of ISLAND_ZONES) {
      if (!zone.barrier) continue;
      const b = zone.barrier;
      const root = new THREE.Group();
      root.name = `FogBarrier_${b.id}`;
      root.position.set(b.position.x, b.position.y, b.position.z);
      root.rotation.y = b.yawRad;

      const curtainGeom = this.ab.trackGeom(new THREE.BoxGeometry(b.width, b.height, b.depth));
      root.add(new THREE.Mesh(curtainGeom, fogMat));

      const frame = new THREE.Group();
      frame.position.set(b.position.x, b.position.y, b.position.z);
      frame.rotation.y = b.yawRad;
      this.ab.box(frame, 0.52, b.height, 0.52, postMat, -b.width * 0.5, 0, 0);
      this.ab.box(frame, 0.52, b.height, 0.52, postMat, b.width * 0.5, 0, 0);
      this.group.add(frame, root);

      const collider = physics.createStaticBox({
        halfExtents: { x: b.width * 0.5, y: b.height * 0.5, z: b.depth * 0.5 },
        position: { x: b.position.x, y: b.position.y, z: b.position.z },
        rotationEuler: { x: 0, y: b.yawRad, z: 0 },
      });

      this.barrierVisuals.set(zone.id, { mesh: root, collider });
    }
  }

  private buildShortcutGates(physics: PhysicsWorld): void {
    const gateMat = this.ab.mat(PALETTE.timber, 0.88);
    const postMat = this.ab.mat(PALETTE.stoneDark, 0.9);

    for (const g of ISLAND_SHORTCUT_GATES) {
      const frame = new THREE.Group();
      frame.position.set(g.position.x, g.position.y, g.position.z);
      frame.rotation.y = g.yawRad;
      this.ab.box(frame, 0.5, g.height, 0.5, postMat, -g.width * 0.5, 0, 0);
      this.ab.box(frame, 0.5, g.height, 0.5, postMat, g.width * 0.5, 0, 0);
      this.group.add(frame);

      const door = new THREE.Group();
      door.name = `ShortcutGate_${g.id}`;
      door.position.set(g.position.x, g.position.y, g.position.z);
      door.rotation.y = g.yawRad;
      this.ab.box(door, g.width, g.height * 0.72, g.depth, gateMat, 0, -g.height * 0.14, 0);
      this.group.add(door);

      const collider = physics.createStaticBox({
        halfExtents: { x: g.width * 0.5, y: g.height * 0.5, z: g.depth * 0.5 },
        position: { x: g.position.x, y: g.position.y, z: g.position.z },
        rotationEuler: { x: 0, y: g.yawRad, z: 0 },
      });

      this.shortcutVisuals.set(g.id, { mesh: door, collider });
    }
  }

  /**
   * Merges all static, non-animated, non-instanced structural meshes into a single
   * vertex-colored BufferGeometry so total draw calls stay well under 200.
   */
  private batchStaticStructures(): void {
    this.group.updateMatrixWorld(true);
    const dynamicObjects = new Set<THREE.Object3D>();
    if (this.windmillSails) dynamicObjects.add(this.windmillSails);
    if (this.lighthouseBeam) dynamicObjects.add(this.lighthouseBeam);
    for (const v of this.barrierVisuals.values()) dynamicObjects.add(v.mesh);
    for (const v of this.shortcutVisuals.values()) dynamicObjects.add(v.mesh);
    for (const v of this.lampVisuals.values()) dynamicObjects.add(v.halo);

    const isDynamicDescendant = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== this.group) {
        if (dynamicObjects.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const candidates: { mesh: THREE.Object3D; geom: THREE.BufferGeometry; color: THREE.Color }[] =
      [];
    this.group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj instanceof THREE.InstancedMesh) return;
      if (obj.name === 'IslandTerrain' || obj.name === 'IslandOceanWater') return;
      if (isDynamicDescendant(obj)) return;
      const mat: unknown = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      if (mat.transparent) return;
      if (this.lampBulbMaterials.has(mat)) return;
      if (mat.emissive.getHex() !== 0) return;
      const geom = obj.geometry as THREE.BufferGeometry;
      candidates.push({ mesh: obj, geom, color: mat.color.clone() });
    });

    if (candidates.length === 0) return;

    const parts: THREE.BufferGeometry[] = [];
    const groupInvMatrix = this.group.matrixWorld.clone().invert();
    const relMatrix = new THREE.Matrix4();

    for (const { mesh, geom, color } of candidates) {
      const cloned = geom.index ? geom.toNonIndexed() : geom.clone();
      relMatrix.multiplyMatrices(groupInvMatrix, mesh.matrixWorld);
      cloned.applyMatrix4(relMatrix);

      cloned.computeVertexNormals();
      cloned.deleteAttribute('uv');

      const posAttr = cloned.getAttribute('position');
      const vertColors = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i += 1) {
        vertColors[i * 3] = color.r;
        vertColors[i * 3 + 1] = color.g;
        vertColors[i * 3 + 2] = color.b;
      }
      cloned.setAttribute('color', new THREE.BufferAttribute(vertColors, 3));
      parts.push(cloned);
      mesh.parent?.remove(mesh);
    }

    const merged = this.ab.trackGeom(mergeGeometries(parts, false));
    for (const p of parts) p.dispose();

    const batchedMat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.04,
        flatShading: true,
      }),
    );

    const batchedMesh = new THREE.Mesh(merged, batchedMat);
    batchedMesh.castShadow = true;
    batchedMesh.receiveShadow = true;
    batchedMesh.name = 'IslandStructuresBatched';
    this.group.add(batchedMesh);
  }
}
