import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameConfig } from '../config/gameConfig';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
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
 * Builds the Phase 2 greybox version of Hollowmere Island from typed layout data.
 *
 * - Terrain mesh & Rapier trimesh share identical heights from `sampleIslandHeight`.
 * - Repeated foliage, rocks, fences, boardwalk planks, and stepping stones use InstancedMesh.
 * - Collision primitives are decoupled from visual meshes.
 * - Fog barriers (zones 2..6), shortcuts (S1, S2), and lamps (L1..L5) sync live with IslandState.
 */
export class IslandWorld {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly lights: THREE.Light[] = [];

  private readonly lampVisuals = new Map<LampId, LampVisual>();
  private readonly barrierVisuals = new Map<ZoneId, GateVisual>();
  private readonly shortcutVisuals = new Map<ShortcutId, GateVisual>();
  private readonly unsafeColliderHandles = new Set<number>();

  private windmillSails: THREE.Object3D | null = null;
  private lighthouseBeam: THREE.Object3D | null = null;
  private elapsedSec = 0;

  constructor(scene: THREE.Scene, physics: PhysicsWorld, config: GameConfig) {
    this.group.name = 'HollowmereIsland';
    scene.add(this.group);

    this.setupAtmosphereAndLights(scene, config);
    this.buildTerrain(physics);
    this.buildWaterPlane();
    this.buildStructures(physics);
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
    this.barrierVisuals.clear();
    this.shortcutVisuals.clear();
    this.unsafeColliderHandles.clear();
  }

  private setupAtmosphereAndLights(scene: THREE.Scene, config: GameConfig): void {
    const r = config.renderer;
    scene.background = new THREE.Color(0xbecfd9);
    scene.fog = new THREE.Fog(0xbecfd9, 42, 155);

    const hemi = new THREE.HemisphereLight(0xe4eff6, 0x5c665b, 1.2);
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
        // Counter-clockwise outward (+Y) winding.
        indices[ii] = a;
        indices[ii + 1] = c;
        indices[ii + 2] = b;
        indices[ii + 3] = b;
        indices[ii + 4] = c;
        indices[ii + 5] = d;
        ii += 6;
      }
    }

    const geom = new THREE.BufferGeometry();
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

      if (y < WATER_LEVEL_Y - 0.15) {
        tempColor.copy(cSeabed);
      } else if (ny < 0.82 && y > 0.3) {
        tempColor.copy(cRock);
      } else if (pathDist < 2.2 && y > WATER_LEVEL_Y + 0.1) {
        tempColor.copy(cPath);
      } else if (y < WATER_LEVEL_Y + 0.65) {
        tempColor.copy(cSand);
      } else if (inMarsh) {
        tempColor.copy(cMarsh);
      } else {
        tempColor.copy(cGrass);
      }

      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometries.push(geom);

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    });
    this.materials.push(mat);

    const terrainMesh = new THREE.Mesh(geom, mat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    terrainMesh.name = 'IslandTerrain';
    this.group.add(terrainMesh);

    // Exact shared vertices/indices for Rapier static trimesh collider.
    physics.createStaticTrimesh(positions, indices);
  }

  private buildWaterPlane(): void {
    const geom = new THREE.PlaneGeometry(340, 340, 1, 1);
    geom.rotateX(-Math.PI * 0.5);
    this.geometries.push(geom);

    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b6d7e,
      roughness: 0.32,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
    });
    this.materials.push(mat);

    const water = new THREE.Mesh(geom, mat);
    water.position.y = WATER_LEVEL_Y;
    water.receiveShadow = true;
    water.name = 'IslandOceanWater';
    this.group.add(water);
  }

  private makeMat(hex: number, roughness = 0.86, metalness = 0.03): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    this.materials.push(mat);
    return mat;
  }

  private addBoxMesh(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    parent: THREE.Object3D,
    x = 0,
    y = 0,
    z = 0,
  ): THREE.Mesh {
    const geom = new THREE.BoxGeometry(w, h, d);
    this.geometries.push(geom);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildStructures(physics: PhysicsWorld): void {
    const roofSlateMat = this.makeMat(0x4b5c69, 0.82);
    const roofClayMat = this.makeMat(0x9e5b43, 0.82);
    const stoneMat = this.makeMat(0x888b87, 0.9);
    const woodDarkMat = this.makeMat(0x5c432e, 0.88);
    const creamMat = this.makeMat(0xe0dacb, 0.85);
    const tealBandMat = this.makeMat(0x4c7c85, 0.78);
    const sailMat = this.makeMat(0xece4d0, 0.9);

    for (const s of ISLAND_STRUCTURES) {
      const root = new THREE.Group();
      root.name = `${s.id} (${s.assetId})`;
      root.position.set(s.position.x, s.position.y, s.position.z);
      root.rotation.y = s.yawRad;
      this.group.add(root);

      const baseMat = this.makeMat(s.color, 0.86);

      switch (s.kind) {
        case 'pier':
        case 'boardwalk':
          this.addBoxMesh(s.size.x, s.size.y, s.size.z, baseMat, root, 0, s.size.y * 0.5, 0);
          // Corner posts reaching into water.
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              this.addBoxMesh(
                0.28,
                2.2,
                0.28,
                woodDarkMat,
                root,
                sx * (s.size.x * 0.5 - 0.25),
                -0.65,
                sz * (s.size.z * 0.5 - 0.4),
              );
            }
          }
          break;

        case 'ferry':
        case 'rowboat':
          this.addBoxMesh(s.size.x, 0.55, s.size.z, baseMat, root, 0, 0.05, 0);
          if (s.kind === 'ferry') {
            this.addBoxMesh(s.size.x * 0.72, 1.35, s.size.z * 0.42, woodDarkMat, root, 0, 0.95, 0);
          }
          break;

        case 'well': {
          const rimGeom = new THREE.CylinderGeometry(1.0, 1.05, 0.95, 10);
          this.geometries.push(rimGeom);
          const rim = new THREE.Mesh(rimGeom, stoneMat);
          rim.position.y = 0.48;
          rim.castShadow = true;
          rim.receiveShadow = true;
          root.add(rim);
          this.addBoxMesh(0.14, 1.8, 0.14, woodDarkMat, root, -0.82, 1.4, 0);
          this.addBoxMesh(0.14, 1.8, 0.14, woodDarkMat, root, 0.82, 1.4, 0);
          const roofGeom = new THREE.ConeGeometry(1.5, 0.95, 4);
          this.geometries.push(roofGeom);
          const roof = new THREE.Mesh(roofGeom, roofClayMat);
          roof.position.y = 2.6;
          roof.rotation.y = Math.PI * 0.25;
          roof.castShadow = true;
          root.add(roof);
          break;
        }

        case 'cottage':
        case 'bakery':
        case 'keeper-cottage':
        case 'orchard-shed': {
          const bodyH = s.size.y * 0.56;
          const roofH = s.size.y * 0.44;
          const skirt = 1.4;
          this.addBoxMesh(
            s.size.x,
            bodyH + skirt,
            s.size.z,
            creamMat,
            root,
            0,
            (bodyH - skirt) * 0.5,
            0,
          );
          const roofGeom = new THREE.ConeGeometry(Math.max(s.size.x, s.size.z) * 0.76, roofH, 4);
          this.geometries.push(roofGeom);
          const roof = new THREE.Mesh(roofGeom, s.kind === 'bakery' ? roofClayMat : roofSlateMat);
          roof.position.y = bodyH + roofH * 0.5;
          roof.rotation.y = Math.PI * 0.25;
          roof.castShadow = true;
          roof.receiveShadow = true;
          root.add(roof);
          if (s.kind === 'bakery') {
            // Side bread oven annex matching Bakery_cottage_game_asset.
            this.addBoxMesh(2.0, 2.0, 2.2, roofClayMat, root, s.size.x * 0.5 + 0.9, 1.0, 0);
            this.addBoxMesh(
              s.size.x * 0.65,
              0.22,
              1.35,
              roofClayMat,
              root,
              0,
              2.35,
              s.size.z * 0.5 + 0.6,
            );
          }
          break;
        }

        case 'windmill': {
          const skirt = 1.6;
          const towerGeom = new THREE.CylinderGeometry(2.0, 3.0, 8.2 + skirt, 10);
          this.geometries.push(towerGeom);
          const tower = new THREE.Mesh(towerGeom, baseMat);
          tower.position.y = (8.2 - skirt) * 0.5;
          tower.castShadow = true;
          tower.receiveShadow = true;
          root.add(tower);

          const capGeom = new THREE.ConeGeometry(2.6, 3.0, 10);
          this.geometries.push(capGeom);
          const cap = new THREE.Mesh(capGeom, roofClayMat);
          cap.position.y = 9.5;
          cap.castShadow = true;
          root.add(cap);

          const balconyGeom = new THREE.CylinderGeometry(2.9, 2.9, 0.25, 10);
          this.geometries.push(balconyGeom);
          const balcony = new THREE.Mesh(balconyGeom, woodDarkMat);
          balcony.position.y = 3.5;
          root.add(balcony);

          // Slowly turning 4-blade sails silhouette.
          const sails = new THREE.Group();
          sails.position.set(0, 7.6, 2.45);
          for (let i = 0; i < 4; i += 1) {
            const bladeGroup = new THREE.Group();
            bladeGroup.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
            this.addBoxMesh(0.2, 4.6, 0.16, woodDarkMat, bladeGroup, 0, 2.4, 0);
            this.addBoxMesh(0.95, 3.4, 0.06, sailMat, bladeGroup, 0.5, 2.8, 0.06);
            sails.add(bladeGroup);
          }
          root.add(sails);
          this.windmillSails = sails;
          break;
        }

        case 'windmill-crank':
          this.addBoxMesh(s.size.x, s.size.y * 0.75, 0.45, woodDarkMat, root, 0, 0.55, 0);
          this.addBoxMesh(0.9, 0.9, 0.12, baseMat, root, 0, 0.95, 0.25);
          break;

        case 'chapel-ruins': {
          // Open ruined shell: front arch gable, side broken walls, rear wall — easy camera clearance!
          this.addBoxMesh(9.2, 0.4, 11.5, stoneMat, root, 0, 0.2, 0); // floor slab
          // Side walls
          this.addBoxMesh(0.9, 4.4, 10.6, stoneMat, root, -4.15, 2.4, 0);
          this.addBoxMesh(0.9, 3.2, 10.6, stoneMat, root, 4.15, 1.8, 0);
          // Front gable flanking a 3.2 m wide open entrance arch
          this.addBoxMesh(2.9, 6.2, 0.95, stoneMat, root, -3.15, 3.3, 5.25);
          this.addBoxMesh(2.9, 6.2, 0.95, stoneMat, root, 3.15, 3.3, 5.25);
          this.addBoxMesh(4.0, 2.0, 0.95, stoneMat, root, 0, 6.2, 5.25);
          // Rear sanctuary broken wall
          this.addBoxMesh(9.2, 5.2, 0.95, stoneMat, root, 0, 2.8, -5.25);
          break;
        }

        case 'chapel-mirror': {
          const pedGeom = new THREE.CylinderGeometry(0.45, 0.58, 1.15, 8);
          this.geometries.push(pedGeom);
          const ped = new THREE.Mesh(pedGeom, stoneMat);
          ped.position.y = 0.58;
          ped.castShadow = true;
          root.add(ped);
          this.addBoxMesh(0.9, 0.9, 0.16, baseMat, root, 0, 1.6, 0);
          const glassMat = this.makeMat(0xaad0de, 0.15, 0.8);
          this.addBoxMesh(0.7, 0.7, 0.19, glassMat, root, 0, 1.6, 0);
          break;
        }

        case 'lighthouse': {
          const lowerGeom = new THREE.CylinderGeometry(2.05, 2.6, 7.0, 12);
          this.geometries.push(lowerGeom);
          const lower = new THREE.Mesh(lowerGeom, creamMat);
          lower.position.y = 3.5;
          lower.castShadow = true;
          lower.receiveShadow = true;
          root.add(lower);

          const bandGeom = new THREE.CylinderGeometry(1.78, 2.05, 3.0, 12);
          this.geometries.push(bandGeom);
          const band = new THREE.Mesh(bandGeom, tealBandMat);
          band.position.y = 8.5;
          band.castShadow = true;
          root.add(band);

          const upperGeom = new THREE.CylinderGeometry(1.65, 1.78, 2.6, 12);
          this.geometries.push(upperGeom);
          const upper = new THREE.Mesh(upperGeom, creamMat);
          upper.position.y = 11.3;
          upper.castShadow = true;
          root.add(upper);

          const galleryGeom = new THREE.CylinderGeometry(2.25, 2.15, 0.35, 12);
          this.geometries.push(galleryGeom);
          const gallery = new THREE.Mesh(galleryGeom, roofSlateMat);
          gallery.position.y = 12.6;
          root.add(gallery);

          const lanternRoomGeom = new THREE.CylinderGeometry(1.15, 1.15, 2.0, 10);
          this.geometries.push(lanternRoomGeom);
          const lanternMat = this.makeMat(0xffe1a0, 0.25, 0.1);
          lanternMat.emissive.setHex(0xffb84d);
          lanternMat.emissiveIntensity = 0.7;
          const lanternRoom = new THREE.Mesh(lanternRoomGeom, lanternMat);
          lanternRoom.position.y = 13.8;
          root.add(lanternRoom);

          const domeGeom = new THREE.ConeGeometry(1.5, 1.6, 10);
          this.geometries.push(domeGeom);
          const dome = new THREE.Mesh(domeGeom, roofSlateMat);
          dome.position.y = 15.6;
          root.add(dome);

          // Rotating beam cone (visible once L5 is lit).
          const beamGroup = new THREE.Group();
          beamGroup.position.set(0, 13.8, 0);
          const beamGeom = new THREE.ConeGeometry(4.5, 36, 12, 1, true);
          beamGeom.translate(0, -18, 0);
          beamGeom.rotateX(Math.PI * 0.5);
          this.geometries.push(beamGeom);
          const beamMat = new THREE.MeshBasicMaterial({
            color: 0xffe69c,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          this.materials.push(beamMat);
          const beam = new THREE.Mesh(beamGeom, beamMat);
          beamGroup.add(beam);
          beamGroup.visible = false;
          root.add(beamGroup);
          this.lighthouseBeam = beamGroup;
          break;
        }

        default:
          this.addBoxMesh(s.size.x, s.size.y, s.size.z, baseMat, root, 0, s.size.y * 0.5, 0);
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
      // Hollow walkable shell so player can enter the ruined chapel nave cleanly.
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
    // 1. Instanced boardwalk segments connecting marsh west bank -> L3 hub -> north exit.
    const segCount = BOARDWALK_POINTS.length - 1;
    const deckGeom = new THREE.BoxGeometry(2.6, 0.25, 1.0);
    this.geometries.push(deckGeom);
    const woodMat = this.makeMat(0x806346, 0.9);
    const inst = new THREE.InstancedMesh(deckGeom, woodMat, segCount);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.name = 'MarshBoardwalkInstanced';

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
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);

    // 2. Instanced stepping stones (marked unsafeSurface so falling returns to boardwalk/bank).
    const stoneGeom = new THREE.CylinderGeometry(0.75, 0.85, 1.4, 8);
    this.geometries.push(stoneGeom);
    const stoneMat = this.makeMat(0x7c847d, 0.9);
    const stoneInst = new THREE.InstancedMesh(stoneGeom, stoneMat, STEPPING_STONES.length);
    stoneInst.castShadow = true;
    stoneInst.receiveShadow = true;
    stoneInst.name = 'MarshSteppingStonesInstanced';

    for (let i = 0; i < STEPPING_STONES.length; i += 1) {
      const st = STEPPING_STONES[i];
      if (!st) continue;
      dummy.position.set(st.x, -0.35, st.z);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stoneInst.setMatrixAt(i, dummy.matrix);

      const col = physics.createStaticCylinder(0.75, 0.7, {
        x: st.x,
        y: -0.35,
        z: st.z,
      });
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

      if (cluster.kind === 'pine' || cluster.kind === 'apple') {
        const trunkGeom = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6);
        this.geometries.push(trunkGeom);
        const trunkMat = this.makeMat(0x634832, 0.92);
        const trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, count);
        trunks.castShadow = true;
        trunks.receiveShadow = true;

        const crownGeom =
          cluster.kind === 'pine'
            ? new THREE.ConeGeometry(1.9, 5.2, 7)
            : new THREE.IcosahedronGeometry(1.95, 0);
        this.geometries.push(crownGeom);
        const crownMat = this.makeMat(cluster.kind === 'pine' ? 0x3b634b : 0x5c8549, 0.88);
        const crowns = new THREE.InstancedMesh(crownGeom, crownMat, count);
        crowns.castShadow = true;
        crowns.receiveShadow = true;

        for (let i = 0; i < count; i += 1) {
          const t = cluster.instances[i];
          if (!t) continue;
          dummy.position.set(t.position.x, t.position.y + 1.1 * t.scale, t.position.z);
          dummy.rotation.set(0, t.rotationY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          dummy.position.set(
            t.position.x,
            t.position.y + (cluster.kind === 'pine' ? 4.3 : 3.2) * t.scale,
            t.position.z,
          );
          dummy.updateMatrix();
          crowns.setMatrixAt(i, dummy.matrix);

          if (cluster.collides) {
            physics.createStaticCylinder(
              (cluster.colliderRadius ?? 0.45) * t.scale,
              (cluster.colliderHeight ?? 4.0) * 0.5 * t.scale,
              {
                x: t.position.x,
                y: t.position.y + (cluster.colliderHeight ?? 4.0) * 0.5 * t.scale,
                z: t.position.z,
              },
            );
          }
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        this.group.add(trunks, crowns);
      } else if (cluster.kind === 'marsh-tree') {
        const geom = new THREE.CylinderGeometry(0.18, 0.52, 5.2, 6);
        this.geometries.push(geom);
        const mat = this.makeMat(0x524c44, 0.94);
        const mesh = new THREE.InstancedMesh(geom, mat, count);
        mesh.castShadow = true;
        for (let i = 0; i < count; i += 1) {
          const t = cluster.instances[i];
          if (!t) continue;
          dummy.position.set(t.position.x, t.position.y + 2.5 * t.scale, t.position.z);
          dummy.rotation.set(0.08, t.rotationY, 0.05);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          if (cluster.collides) {
            physics.createStaticCylinder(0.45 * t.scale, 2.5 * t.scale, {
              x: t.position.x,
              y: t.position.y + 2.5 * t.scale,
              z: t.position.z,
            });
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      } else if (cluster.kind === 'rock') {
        const geom = new THREE.DodecahedronGeometry(1.35, 0);
        this.geometries.push(geom);
        const mat = this.makeMat(0x73797d, 0.92);
        const mesh = new THREE.InstancedMesh(geom, mat, count);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        for (let i = 0; i < count; i += 1) {
          const t = cluster.instances[i];
          if (!t) continue;
          dummy.position.set(t.position.x, t.position.y + 0.55 * t.scale, t.position.z);
          dummy.rotation.set(0.15, t.rotationY, -0.1);
          dummy.scale.set(t.scale * 1.15, t.scale * 0.85, t.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          if (cluster.collides) {
            const col = physics.createStaticCylinder(1.2 * t.scale, 0.9 * t.scale, {
              x: t.position.x,
              y: t.position.y + 0.7 * t.scale,
              z: t.position.z,
            });
            this.unsafeColliderHandles.add(col.handle);
          }
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      } else if (cluster.kind === 'reed') {
        const geom = new THREE.ConeGeometry(0.42, 1.35, 5);
        this.geometries.push(geom);
        const mat = this.makeMat(0x637d53, 0.9);
        const mesh = new THREE.InstancedMesh(geom, mat, count);
        for (let i = 0; i < count; i += 1) {
          const t = cluster.instances[i];
          if (!t) continue;
          dummy.position.set(t.position.x, t.position.y + 0.55 * t.scale, t.position.z);
          dummy.rotation.set(0, t.rotationY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      } else {
        // Fence segments
        const geom = new THREE.BoxGeometry(2.4, 1.0, 0.22);
        this.geometries.push(geom);
        const mat = this.makeMat(0x6f553b, 0.9);
        const mesh = new THREE.InstancedMesh(geom, mat, count);
        mesh.castShadow = true;
        for (let i = 0; i < count; i += 1) {
          const t = cluster.instances[i];
          if (!t) continue;
          dummy.position.set(t.position.x, t.position.y + 0.5, t.position.z);
          dummy.rotation.set(0, t.rotationY, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          physics.createStaticBox({
            halfExtents: { x: 1.2, y: 0.55, z: 0.14 },
            position: { x: t.position.x, y: t.position.y + 0.5, z: t.position.z },
            rotationEuler: { x: 0, y: t.rotationY, z: 0 },
          });
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.group.add(mesh);
      }
    }
  }

  private buildLamps(physics: PhysicsWorld): void {
    const postMat = this.makeMat(0x3a4046, 0.55, 0.45);
    const stoneMat = this.makeMat(0x7c7f7c, 0.9);

    for (const def of ISLAND_LAMPS) {
      const root = new THREE.Group();
      root.name = `${def.id} (${def.assetId})`;
      root.position.set(def.position.x, def.position.y, def.position.z);
      this.group.add(root);

      this.addBoxMesh(0.85, 0.7, 0.85, stoneMat, root, 0, 0.35, 0);
      this.addBoxMesh(
        0.22,
        def.height - 1.2,
        0.22,
        postMat,
        root,
        0,
        0.7 + (def.height - 1.2) * 0.5,
        0,
      );

      const bulbGeom = new THREE.OctahedronGeometry(0.45, 0);
      this.geometries.push(bulbGeom);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0x62707a,
        roughness: 0.35,
        metalness: 0.1,
      });
      this.materials.push(bulbMat);
      const bulb = new THREE.Mesh(bulbGeom, bulbMat);
      bulb.position.y = def.height - 0.15;
      root.add(bulb);

      const haloGeom = new THREE.SphereGeometry(1.15, 10, 8);
      this.geometries.push(haloGeom);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffc864,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      this.materials.push(haloMat);
      const halo = new THREE.Mesh(haloGeom, haloMat);
      halo.position.y = def.height - 0.15;
      halo.visible = false;
      root.add(halo);

      const col = physics.createStaticCylinder(0.42, def.height * 0.5, {
        x: def.position.x,
        y: def.position.y + def.height * 0.5,
        z: def.position.z,
      });
      this.unsafeColliderHandles.add(col.handle);

      this.lampVisuals.set(def.id, { def, bulbMat, halo });
    }
  }

  private buildFogBarriers(physics: PhysicsWorld): void {
    const fogMat = new THREE.MeshBasicMaterial({
      color: 0xdbe7ee,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(fogMat);
    const postMat = this.makeMat(0x4c5660, 0.85);

    for (const zone of ISLAND_ZONES) {
      if (!zone.barrier) continue;
      const b = zone.barrier;
      const root = new THREE.Group();
      root.name = `FogBarrier_${b.id}`;
      root.position.set(b.position.x, b.position.y, b.position.z);
      root.rotation.y = b.yawRad;

      const curtainGeom = new THREE.BoxGeometry(b.width, b.height, b.depth);
      this.geometries.push(curtainGeom);
      const curtain = new THREE.Mesh(curtainGeom, fogMat);
      root.add(curtain);

      // Flanking stone/wood posts so the chokepoint reads clearly even when open.
      const frame = new THREE.Group();
      frame.position.set(b.position.x, b.position.y, b.position.z);
      frame.rotation.y = b.yawRad;
      this.addBoxMesh(0.45, b.height, 0.45, postMat, frame, -b.width * 0.5, 0, 0);
      this.addBoxMesh(0.45, b.height, 0.45, postMat, frame, b.width * 0.5, 0, 0);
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
    const gateMat = this.makeMat(0x7c5b3e, 0.86);
    const postMat = this.makeMat(0x4b535b, 0.88);

    for (const g of ISLAND_SHORTCUT_GATES) {
      const frame = new THREE.Group();
      frame.position.set(g.position.x, g.position.y, g.position.z);
      frame.rotation.y = g.yawRad;
      this.addBoxMesh(0.45, g.height, 0.45, postMat, frame, -g.width * 0.5, 0, 0);
      this.addBoxMesh(0.45, g.height, 0.45, postMat, frame, g.width * 0.5, 0, 0);
      this.group.add(frame);

      const door = new THREE.Group();
      door.name = `ShortcutGate_${g.id}`;
      door.position.set(g.position.x, g.position.y, g.position.z);
      door.rotation.y = g.yawRad;
      this.addBoxMesh(g.width, g.height * 0.72, g.depth, gateMat, door, 0, -g.height * 0.14, 0);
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
   * Merges static, non-animated, non-instanced greybox meshes into a single
   * vertex-colored BufferGeometry to keep total draw calls well under budget.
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
      // Keep lamp bulbs unmerged because their emissive color toggles at runtime.
      if (obj.geometry instanceof THREE.OctahedronGeometry) return;
      // Keep lighthouse lantern room unmerged (emissive glow).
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

      // Ensure matching attributes across all merged geometries (position, normal, color).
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

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    this.geometries.push(merged);

    const batchedMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
      flatShading: true,
    });
    this.materials.push(batchedMat);

    const batchedMesh = new THREE.Mesh(merged, batchedMat);
    batchedMesh.castShadow = true;
    batchedMesh.receiveShadow = true;
    batchedMesh.name = 'IslandStructuresBatched';
    this.group.add(batchedMesh);

    // Disable shadow casting on small translucent/additive parts and distant reed tufts.
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'IslandOceanWater') {
        obj.castShadow = false;
      }
    });
  }
}
