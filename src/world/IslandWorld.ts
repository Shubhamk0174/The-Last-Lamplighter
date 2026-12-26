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
import { buildIslandGroundDressing } from './islandGroundDressing';
import { IslandGlbLibrary } from './islandGlbLoader';
import {
  BOARDWALK_POINTS,
  buildInstancedClusters,
  distanceToNearestPath,
  fbm2D,
  ISLAND_BOUNDARY_WALLS,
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

const ISLAND_GLB_IDS = [
  'BLD_COTTAGE',
  'BLD_BAKERY',
  'BLD_WINDMILL',
  'BLD_CHAPEL_RUINS',
  'BLD_LIGHTHOUSE',
  'BLD_ORCHARD_SHED',
  'BLD_KEEPER_COTTAGE',
  'STRUCT_PIER',
  'STRUCT_FOOTBRIDGE',
  'PROP_ROWBOAT',
  'PROP_WINDMILL_CRANK',
  'PROP_CHAPEL_MIRROR',
  'PROP_PATH_LANTERN',
  'PROP_MOTH_STONE',
  'PROP_SET_DOCK',
  'PROP_FENCE',
  'PROP_CRATE',
  'PROP_BARREL',
  'PROP_BENCH',
  'PROP_WELL',
  'PROP_SIGNPOST',
  'PROP_BREAD_STALL',
  'LAMP_L1_VILLAGE',
  'LAMP_L2_ORCHARD',
  'LAMP_L3_MARSH',
  'LAMP_L4_CHAPEL',
  'LAMP_L5_LIGHTHOUSE',
  'NAT_TREE_APPLE',
  'NAT_TREE_PINE',
  'NAT_TREE_MARSH',
  'NAT_ROCK_SET',
  'NAT_FOLIAGE_MARSH',
  'CRIT_AMBER_MOTH',
] as const;

interface LampVisual {
  def: LampDef;
  bulbMat: THREE.MeshStandardMaterial;
  glbEmissiveMats: THREE.MeshStandardMaterial[];
  halo: THREE.Object3D;
  pointLight: THREE.PointLight;
}

interface GateVisual {
  mesh: THREE.Object3D;
  collider: RAPIER.Collider;
  baseY: number;
  open: boolean;
}

interface MothRig {
  root: THREE.Group;
  wingLeft: THREE.Object3D | null;
  wingRight: THREE.Object3D | null;
  targetPos: THREE.Vector3;
}

interface ManagedMixer {
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction;
  gatedByLamp?: LampId;
}

const DYNAMIC_NODE_RE = /^(Spin_|Sway_|Pivot_|Anim_|Door_|Gear_|WingLeft|WingRight|WindmillSails)/i;

function isDynamicNodeName(name: string): boolean {
  return DYNAMIC_NODE_RE.test(name);
}

const LAMP_COLLIDER_RADIUS: Record<LampId, number> = {
  L1: 0.52,
  L2: 0.48,
  L3: 0.78,
  L4: 0.52,
  L5: 0.94,
};

const REPLACED_STRUCTURE_KINDS = new Set<StructureDef['kind']>([
  'pier',
  'ferry',
  'rowboat',
  'well',
  'cottage',
  'bakery',
  'orchard-shed',
  'windmill',
  'windmill-crank',
  'chapel-ruins',
  'chapel-mirror',
  'lighthouse',
  'keeper-cottage',
]);

/**
 * Builds Hollowmere Island using the approved handcrafted Blender 5.3.1 GLB library
 * (`public/assets/models/*.glb`) while keeping procedural silhouettes as instant fallbacks.
 *
 * - Terrain mesh & Rapier trimesh share identical heights from `sampleIslandHeight`.
 * - Repeated trees, rocks, marsh foliage, fences, boardwalk decks, posts, and path lanterns use InstancedMesh.
 * - Collision primitives remain completely decoupled from visual meshes.
 * - Keeps scene well under 200 draw calls and 300k triangles.
 */
export class IslandWorld {
  private readonly group = new THREE.Group();
  private readonly glbGroup = new THREE.Group();
  private readonly proceduralReplaceable = new THREE.Group();
  private readonly proceduralKeep = new THREE.Group();
  private readonly proceduralClusters = new THREE.Group();
  private readonly glbLib = new IslandGlbLibrary();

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
  private glbWindmillSails: THREE.Object3D | null = null;
  private lighthouseBeam: THREE.Object3D | null = null;
  private shorelineFoam: THREE.Mesh | null = null;
  private oceanWater: THREE.Mesh | null = null;
  private oceanBaseY: Float32Array | null = null;
  private skyClouds: THREE.Group | null = null;
  private mothRig: MothRig | null = null;
  private mothStoneMats: THREE.MeshStandardMaterial[] = [];
  private readonly managedMixers: ManagedMixer[] = [];
  private readonly animatedTargetRoots = new Set<THREE.Object3D>();
  private readonly windUniforms: { value: number }[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly physicsRef: PhysicsWorld;
  private cachedState: IslandState | null = null;
  private glbsLoaded = false;
  private elapsedSec = 0;

  constructor(scene: THREE.Scene, physics: PhysicsWorld, config: GameConfig) {
    this.physicsRef = physics;
    this.group.name = 'HollowmereIsland';
    this.glbGroup.name = 'IslandGlbLayer';
    this.proceduralReplaceable.name = 'ProceduralReplaceable';
    this.proceduralKeep.name = 'ProceduralKeep';
    this.proceduralClusters.name = 'ProceduralClusters';
    this.group.add(
      this.proceduralKeep,
      this.proceduralReplaceable,
      this.proceduralClusters,
      this.glbGroup,
    );
    scene.add(this.group);
    this.ab = new AssetBuilder(this.geometries, this.materials);

    this.setupAtmosphereAndLights(scene, config);
    this.buildSubtleClouds();
    this.buildTerrain(physics);
    this.buildWaterPlane();
    this.shorelineFoam = buildIslandGroundDressing(
      this.ab,
      this.proceduralKeep,
      physics,
      this.unsafeColliderHandles,
    );
    this.buildStructures(physics);
    buildVillageAndDockProps(this.ab, this.proceduralReplaceable);
    this.buildBoardwalkAndSteppingStones(physics);
    this.buildInstancedProps(physics);
    this.buildLamps(physics);
    this.buildFogBarriers(physics);
    this.buildShortcutGates(physics);
    this.buildNaturalBoundaryWalls(physics);
    this.batchStaticStructures();
  }

  get isGlbLoaded(): boolean {
    return this.glbsLoaded;
  }

  async loadGlbAssets(): Promise<void> {
    if (this.glbsLoaded) return;
    const loaded = await this.glbLib.loadAll(ISLAND_GLB_IDS);
    if (loaded.size === 0) return;

    // 1. Place hero architectural, vehicle, pier, well, crank, mirror & lighthouse GLBs
    for (const s of ISLAND_STRUCTURES) {
      if (!REPLACED_STRUCTURE_KINDS.has(s.kind)) continue;
      this.mountStructureGlb(s);
    }

    // 2. Replace the 5 Great Lamps with their handcrafted GLBs + independent emissive toggle
    for (const def of ISLAND_LAMPS) {
      this.mountLampGlb(def);
    }

    // 3. Replace repeated nature & fence clusters via GPU InstancedMesh (1–2 draw calls each!)
    this.mountInstancedNatureGlbs();

    // 4. Add curated scenic village, dock, moth-stone, footbridge & instanced path lantern GLBs
    this.mountScenicPropGlbs();

    // 5. Mount the living animated Amber Guide Moth spirit
    this.mountAmberMoth();

    // 6. Batch all static opaque vertex-colored GLB primitives by PBR bucket
    //    (keeps draw calls ~50 instead of 260+, huge win for both GPU and shadows!)
    this.batchStaticGlbs();

    // 7. Hide replaced procedural blocks cleanly (no overlapping z-fighting!)
    this.proceduralReplaceable.visible = false;
    this.proceduralClusters.visible = false;
    if (this.windmillSails) this.windmillSails.visible = false;

    this.glbsLoaded = true;
    if (this.cachedState) {
      this.syncState(this.cachedState);
    }
  }

  isUnsafeCollider(collider: RAPIER.Collider): boolean {
    return this.unsafeColliderHandles.has(collider.handle);
  }

  syncState(state: IslandState): void {
    this.cachedState = state;
    for (const [lampId, visual] of this.lampVisuals) {
      const lit = state.isLampLit(lampId);
      visual.bulbMat.color.setHex(lit ? 0xffe6a6 : 0x62707a);
      visual.bulbMat.emissive.setHex(lit ? 0xffae42 : 0x000000);
      visual.bulbMat.emissiveIntensity = lit ? 1.6 : 0.0;
      visual.halo.visible = lit;
      visual.pointLight.visible = lit;

      for (const em of visual.glbEmissiveMats) {
        em.emissiveIntensity = lit ? 1.55 : 0.08;
      }
    }

    if (this.lighthouseBeam) {
      this.lighthouseBeam.visible = state.isLampLit('L5');
    }

    for (const entry of this.managedMixers) {
      if (entry.gatedByLamp) {
        entry.action.paused = !state.isLampLit(entry.gatedByLamp);
      }
    }

    for (const [zoneId, gate] of this.barrierVisuals) {
      const open = state.isBarrierOpen(zoneId);
      gate.open = open;
      gate.mesh.visible = !open;
      gate.collider.setEnabled(!open);
    }

    for (const [shortcutId, gate] of this.shortcutVisuals) {
      const open = state.isShortcutOpen(shortcutId);
      gate.open = open;
      gate.collider.setEnabled(!open);
    }

    // Guide the living Amber Moth toward the next unlit Great Lamp!
    if (this.mothRig) {
      const nextUnlit = ISLAND_LAMPS.find((l) => !state.isLampLit(l.id)) ?? ISLAND_LAMPS[4];
      if (nextUnlit) {
        this.mothRig.targetPos.set(
          nextUnlit.position.x,
          nextUnlit.position.y + nextUnlit.height + 0.85,
          nextUnlit.position.z,
        );
      }
    }
  }

  update(dt: number): void {
    this.elapsedSec += dt;
    const t = this.elapsedSec;

    // Advance all embedded glTF AnimationMixers (windmill sails/vane, crank gears,
    // chapel mirror, well windlass/bucket, lamps, boats, hanging signs, moth flutter!).
    for (const entry of this.managedMixers) {
      entry.mixer.update(dt);
    }

    // Fallback spin only when GLB assets aren't loaded yet
    if (!this.glbsLoaded && this.windmillSails) {
      this.windmillSails.rotation.z = t * 0.45;
    }

    if (this.lighthouseBeam?.visible) {
      this.lighthouseBeam.rotation.y = t * 0.55;
    }
    if (this.shorelineFoam) {
      const pulse = 1.0 + Math.sin(t * 1.15) * 0.012;
      this.shorelineFoam.scale.set(pulse, 1, pulse);
    }

    // Gentle living ocean wave motion
    if (this.oceanWater && this.oceanBaseY) {
      const pos = this.oceanWater.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const base = this.oceanBaseY[i] ?? 0;
        pos.setY(i, base + Math.sin(x * 0.08 + t * 0.9) * Math.cos(z * 0.08 + t * 0.65) * 0.075);
      }
      pos.needsUpdate = true;
    }

    // Update vertex-shader wind sway on instanced trees & marsh foliage
    for (const u of this.windUniforms) {
      u.value = t;
    }

    // Subtle drifting high coastal clouds
    if (this.skyClouds) {
      this.skyClouds.rotation.y = t * 0.008;
    }

    // Subtle carved-rune glow pulse on the ancient moth stone
    if (this.mothStoneMats.length > 0) {
      const glow = 0.85 + Math.sin(t * 1.8) * 0.45;
      for (const m of this.mothStoneMats) {
        m.emissiveIntensity = glow;
      }
    }

    // Smoothly lower/raise shortcut gates when unlocked
    for (const gate of this.shortcutVisuals.values()) {
      const targetY = gate.open ? gate.baseY - 3.6 : gate.baseY;
      gate.mesh.position.y += (targetY - gate.mesh.position.y) * Math.min(1, dt * 4.2);
      gate.mesh.visible = gate.mesh.position.y > gate.baseY - 3.45;
    }

    if (this.mothRig) {
      const ox = Math.cos(t * 0.72) * 1.45;
      const oz = Math.sin(t * 0.72) * 1.45;
      const oy = Math.sin(t * 2.1) * 0.24;
      const px = this.mothRig.targetPos.x + ox;
      const py = this.mothRig.targetPos.y + oy;
      const pz = this.mothRig.targetPos.z + oz;
      this.mothRig.root.position.set(px, py, pz);
      this.mothRig.root.rotation.y = Math.atan2(-Math.sin(t * 0.72), Math.cos(t * 0.72));
    }
  }

  dispose(): void {
    for (const entry of this.managedMixers) {
      entry.mixer.stopAllAction();
    }
    this.managedMixers.length = 0;
    this.animatedTargetRoots.clear();
    this.windUniforms.length = 0;
    this.mothStoneMats.length = 0;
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
    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
    this.glbLib.dispose();
    this.lampVisuals.clear();
    this.lampBulbMaterials.clear();
    this.barrierVisuals.clear();
    this.shortcutVisuals.clear();
    this.unsafeColliderHandles.clear();
  }

  private setupAtmosphereAndLights(scene: THREE.Scene, config: GameConfig): void {
    const r = config.renderer;
    const sunPos = new THREE.Vector3(46, 54, 34);
    const sunDir = sunPos.clone().normalize();
    scene.background = new THREE.Color(0x8ec4e6);
    // Very light coastal atmospheric depth so foreground colors stay rich and vivid
    scene.fog = new THREE.FogExp2(0xc4dce8, 0.0036);

    // Subtle crisp daytime sky gradient: clear coastal blue zenith → airy sky → soft warm-white horizon + gentle sun halo
    const skyGeom = this.ab.trackGeom(new THREE.SphereGeometry(280, 32, 18));
    const skyMat = this.ab.trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uSunDir: { value: sunDir },
          uZenithColor: { value: new THREE.Color(0x5b9bd1) },
          uMidColor: { value: new THREE.Color(0x8ec4e6) },
          uHorizonColor: { value: new THREE.Color(0xdae9f2) },
          uSunColor: { value: new THREE.Color(0xfff1cc) },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uSunDir;
          uniform vec3 uZenithColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunColor;
          varying vec3 vWorldDir;
          void main() {
            float h = clamp(vWorldDir.y, 0.0, 1.0);
            vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
            col = mix(col, uZenithColor, smoothstep(0.20, 0.85, h));
            float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
            float halo = pow(sunDot, 14.0) * 0.28;
            float innerGlow = pow(sunDot, 96.0) * 0.45;
            float disc = smoothstep(0.9972, 0.9992, sunDot) * 0.95;
            col += uSunColor * (halo + innerGlow + disc);
            if (vWorldDir.y < 0.0) {
              col = mix(uHorizonColor, vec3(0.55, 0.72, 0.82), clamp(-vWorldDir.y * 3.0, 0.0, 1.0));
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    const skyDome = new THREE.Mesh(skyGeom, skyMat);
    skyDome.name = 'DaylightSkyDome';
    skyDome.frustumCulled = false;
    this.group.add(skyDome);

    // Bright coastal daylight hemisphere fill with gentle warm meadow bounce
    const hemi = new THREE.HemisphereLight(0xcfe9ff, 0x878d5d, 1.32);
    hemi.position.set(0, 50, 0);
    scene.add(hemi);
    this.lights.push(hemi);

    // Gently warm sunny afternoon light (soft cream, crisp shadows)
    const sun = new THREE.DirectionalLight(0xfff0d4, 2.2);
    sun.position.copy(sunPos);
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

  private buildSubtleClouds(): void {
    // 6 soft drifting low-poly sunlit cloud clusters merged into 1 draw call!
    const cloudParts: THREE.BufferGeometry[] = [];
    const clusters: { x: number; y: number; z: number; s: number }[] = [
      { x: -65, y: 58, z: -135, s: 1.25 },
      { x: 48, y: 64, z: -155, s: 1.1 },
      { x: 130, y: 55, z: -60, s: 0.95 },
      { x: -125, y: 62, z: -20, s: 1.05 },
      { x: 95, y: 68, z: 115, s: 1.2 },
      { x: -95, y: 60, z: 120, s: 0.9 },
    ];
    const puffs: [number, number, number, number, number, number][] = [
      [0, 0, 0, 14, 4.6, 8.5],
      [-9.5, -0.9, 1.2, 9.5, 3.6, 6.8],
      [10.2, -1.1, -0.8, 10.5, 3.4, 7.0],
      [3.5, 2.2, 0.5, 8.0, 3.2, 6.0],
    ];
    for (const c of clusters) {
      for (const [ox, oy, oz, sx, sy, sz] of puffs) {
        const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
        g.scale(sx * c.s, sy * c.s, sz * c.s);
        g.translate(c.x + ox * c.s, c.y + oy * c.s, c.z + oz * c.s);
        g.deleteAttribute('uv');
        g.computeVertexNormals();
        cloudParts.push(g);
      }
    }
    const cloudGeom = this.ab.trackGeom(mergeGeometries(cloudParts, false));
    for (const p of cloudParts) p.dispose();
    const cloudMat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xdcebf5,
        emissiveIntensity: 0.45,
        roughness: 1.0,
        metalness: 0.0,
        flatShading: true,
        fog: false,
      }),
    );
    const cloudMesh = new THREE.Mesh(cloudGeom, cloudMat);
    cloudMesh.name = 'DriftingCoastalClouds';
    const holder = new THREE.Group();
    holder.add(cloudMesh);
    this.skyClouds = holder;
    this.group.add(holder);
  }

  private buildTerrain(physics: PhysicsWorld): void {
    const segs = ISLAND_GRID_SEGMENTS;
    const size = ISLAND_WORLD_HALF_SIZE * 2;
    const step = size / segs;
    const vertCount = (segs + 1) * (segs + 1);

    const positions = new Float32Array(vertCount * 3);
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

    // Smooth continuous per-vertex blended biome palette (rich vivid natural daylight colors!)
    const normals = geom.getAttribute('normal');
    const vColors = new Float32Array(vertCount * 3);
    const cSeabed = new THREE.Color(0x1f5363);
    const cSand = new THREE.Color(0xd2b37c);
    const cGrass = new THREE.Color(0x558d35);
    const cGrassLight = new THREE.Color(0x74a941);
    const cGrassMoss = new THREE.Color(0x3a6d2e);
    const cMarsh = new THREE.Color(0x3f6b41);
    const cPath = new THREE.Color(0xb88b55);
    const cPlaza = new THREE.Color(0xa69882);
    const cRock = new THREE.Color(0x6d726e);
    const cWetRock = new THREE.Color(0x475254);
    const temp = new THREE.Color();

    const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
    const smooth = (e0: number, e1: number, x: number): number => {
      const t = clamp01((x - e0) / (e1 - e0));
      return t * t * (3 - 2 * t);
    };

    for (let i = 0; i < vertCount; i += 1) {
      const x = positions[i * 3] ?? 0;
      const y = positions[i * 3 + 1] ?? 0;
      const z = positions[i * 3 + 2] ?? 0;
      const ny = normals.getY(i);
      const nVal = fbm2D(x * 0.12, z * 0.12);
      const pathDist = distanceToNearestPath(x, z);
      const marshW = 1 - smooth(10.5, 18.0, Math.hypot(x - 35, z - 3));
      const plazaW = 1 - smooth(5.8, 8.2, Math.hypot(x, z - 25));

      // Base lush meadow with soft warm/cool variation
      temp.copy(cGrass);
      temp.lerp(cGrassLight, smooth(0.05, 0.55, nVal) * 0.72);
      temp.lerp(cGrassMoss, smooth(-0.05, -0.55, nVal) * 0.65);

      // Marsh zone tint
      temp.lerp(cMarsh, marshW * 0.75);

      // Warm dirt roads fading smoothly into grassy shoulders
      const pathW = (1 - smooth(1.15, 2.75, pathDist)) * smooth(WATER_LEVEL_Y + 0.05, WATER_LEVEL_Y + 0.45, y);
      temp.lerp(cPath, pathW * 0.92);

      // Village Square sandstone apron under radial cobble rings
      temp.lerp(cPlaza, plazaW * smooth(1.1, 1.5, y) * 0.88);

      // Coastal beach sand transition
      const sandW = 1 - smooth(WATER_LEVEL_Y + 0.15, WATER_LEVEL_Y + 1.05, y);
      temp.lerp(cSand, sandW);

      // Steep rocky cliff facets (smooth slope ramp, never harsh alternating triangles!)
      const rockW = (1 - smooth(0.76, 0.91, ny)) * smooth(WATER_LEVEL_Y + 0.0, WATER_LEVEL_Y + 0.85, y);
      temp.lerp(y < WATER_LEVEL_Y + 1.1 ? cWetRock : cRock, rockW);

      // Shallow-to-deep seabed fade below ocean
      const seaW = 1 - smooth(WATER_LEVEL_Y - 0.55, WATER_LEVEL_Y + 0.15, y);
      temp.lerp(cSeabed, seaW);

      vColors[i * 3] = temp.r;
      vColors[i * 3 + 1] = temp.g;
      vColors[i * 3 + 2] = temp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(vColors, 3));

    const mat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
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
    const geom = this.ab.trackGeom(new THREE.PlaneGeometry(520, 520, 32, 32));
    geom.rotateX(-Math.PI * 0.5);
    const wPos = geom.getAttribute('position');
    const baseY = new Float32Array(wPos.count);
    for (let i = 0; i < wPos.count; i += 1) {
      const x = wPos.getX(i);
      const z = wPos.getZ(i);
      const y = Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.06;
      baseY[i] = y;
      wPos.setY(i, y);
    }
    geom.computeVertexNormals();
    const mat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2b7d9e,
        roughness: 0.24,
        metalness: 0.14,
        transparent: true,
        opacity: 0.86,
        flatShading: true,
      }),
    );
    const water = new THREE.Mesh(geom, mat);
    water.position.y = WATER_LEVEL_Y;
    water.receiveShadow = true;
    water.name = 'IslandOceanWater';
    this.oceanWater = water;
    this.oceanBaseY = baseY;
    this.group.add(water);
  }

  private buildStructures(physics: PhysicsWorld): void {
    for (const s of ISLAND_STRUCTURES) {
      const root = new THREE.Group();
      root.name = `${s.id} (${s.assetId})`;
      root.position.set(s.position.x, s.position.y, s.position.z);
      root.rotation.y = s.yawRad;
      const targetParent = REPLACED_STRUCTURE_KINDS.has(s.kind)
        ? this.proceduralReplaceable
        : this.proceduralKeep;
      targetParent.add(root);

      switch (s.kind) {
        case 'pier':
          buildPierSection(this.ab, root, s.size.x, s.size.z);
          break;
        case 'boardwalk':
          // Custom octagonal timber marsh-hub-deck is crafted inside buildBoardwalkAndSteppingStones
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

  private addLocalBoxCollider(
    physics: PhysicsWorld,
    s: StructureDef,
    lx: number,
    ly: number,
    lz: number,
    hx: number,
    hy: number,
    hz: number,
  ): RAPIER.Collider {
    const cosY = Math.cos(s.yawRad);
    const sinY = Math.sin(s.yawRad);
    const wx = s.position.x + lx * cosY + lz * sinY;
    const wz = s.position.z - lx * sinY + lz * cosY;
    const col = physics.createStaticBox({
      halfExtents: { x: hx, y: hy, z: hz },
      position: { x: wx, y: s.position.y + ly, z: wz },
      rotationEuler: { x: 0, y: s.yawRad, z: 0 },
    });
    if (!s.safeSurface) this.unsafeColliderHandles.add(col.handle);
    return col;
  }

  private addStructureCollider(physics: PhysicsWorld, s: StructureDef): void {
    let collider: RAPIER.Collider;
    if (s.kind === 'chapel-ruins') {
      // Matched tightly to scaled (0.90) BLD_CHAPEL_RUINS.glb with open walk-through portal!
      const base = { x: s.position.x, y: s.position.y, z: s.position.z };
      physics.createStaticBox({
        halfExtents: { x: 4.3, y: 0.2, z: 5.3 },
        position: { x: base.x, y: base.y + 0.2, z: base.z },
      });
      const wallCol = (hx: number, hy: number, hz: number, ox: number, oy: number, oz: number): void => {
        const c = physics.createStaticBox({
          halfExtents: { x: hx, y: hy, z: hz },
          position: { x: base.x + ox, y: base.y + oy, z: base.z + oz },
        });
        this.unsafeColliderHandles.add(c.handle);
      };
      // West & East arcaded side walls
      wallCol(0.54, 2.3, 5.0, -3.78, 2.5, 0);
      wallCol(0.54, 2.1, 5.0, 3.78, 2.3, 0);
      // Front portal jamb piers (leaves clean 2.54 m wide doorway opening!)
      wallCol(1.55, 3.2, 0.56, -2.82, 3.4, 4.77);
      wallCol(1.55, 3.2, 0.56, 2.82, 3.4, 4.77);
      // Rear ruined gable wall
      wallCol(4.3, 2.8, 0.56, 0, 3.0, -4.77);
      // Interior carved stone altar
      wallCol(1.22, 0.65, 0.64, 0, 0.85, -3.28);
      // 4 stepped Gothic corner buttresses
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          wallCol(0.72, 2.2, 0.72, sx * 4.05, 2.4, sz * 4.65);
        }
      }
      return;
    }

    if (s.kind === 'bakery') {
      // Matched tightly to scaled (0.80) BLD_BAKERY.glb including brick oven annex!
      this.addLocalBoxCollider(physics, s, 0.0, 2.9, 0.0, 2.42, 2.9, 2.42);
      // Domed brick oven annex & firewood stack on local +X
      this.addLocalBoxCollider(physics, s, 2.95, 1.9, -0.58, 1.12, 1.9, 1.24);
      // Front bread display counter / entry steps overhang
      this.addLocalBoxCollider(physics, s, 0.0, 1.35, 2.52, 2.22, 1.35, 0.42);
      return;
    }

    if (s.kind === 'cottage') {
      // Matched tightly to scaled (0.84) BLD_COTTAGE.glb stone plinth & walls
      this.addLocalBoxCollider(physics, s, 0.0, 3.0, 0.0, 2.42, 3.0, 2.58);
      return;
    }

    if (s.kind === 'orchard-shed') {
      // Matched tightly to BLD_ORCHARD_SHED.glb main body + side apple-crate lean-to (+X)
      this.addLocalBoxCollider(physics, s, 0.0, 1.9, 0.0, 2.02, 1.9, 1.72);
      this.addLocalBoxCollider(physics, s, 2.38, 1.0, 0.0, 0.62, 1.0, 1.18);
      return;
    }

    if (s.kind === 'keeper-cottage') {
      // Matched tightly to scaled (0.86) BLD_KEEPER_COTTAGE.glb stone plinth & walls
      this.addLocalBoxCollider(physics, s, 0.0, 2.5, 0.0, 1.95, 2.5, 2.15);
      return;
    }

    if (s.kind === 'windmill') {
      // Scaled (0.95) plinth outer radius = 3.24 * 0.95 = 3.08 m
      collider = physics.createStaticCylinder(3.02, 5.5, {
        x: s.position.x,
        y: s.position.y + 5.5,
        z: s.position.z,
      });
    } else if (s.kind === 'lighthouse') {
      // Scaled (0.88) granite base outer radius = 3.24 * 0.88 = 2.85 m
      collider = physics.createStaticCylinder(2.82, 8.0, {
        x: s.position.x,
        y: s.position.y + 8.0,
        z: s.position.z,
      });
    } else if (s.kind === 'well') {
      // PROP_WELL.glb stone base rim outer radius = 0.81 m
      collider = physics.createStaticCylinder(0.84, 1.4, {
        x: s.position.x,
        y: s.position.y + 1.4,
        z: s.position.z,
      });
    } else if (s.kind === 'windmill-crank') {
      // Offset box matching PROP_WINDMILL_CRANK.glb [-0.51..0.73, 0..1.39, -0.43..0.50]
      this.addLocalBoxCollider(physics, s, 0.11, 0.70, 0.04, 0.64, 0.70, 0.48);
      return;
    } else if (s.kind === 'chapel-mirror') {
      collider = physics.createStaticCylinder(0.50, 0.95, {
        x: s.position.x,
        y: s.position.y + 0.95,
        z: s.position.z,
      });
    } else if (s.kind === 'ferry') {
      // Matched to scaled (1.42) PROP_ROWBOAT.glb seated at WATER_LEVEL_Y - 0.14
      const col = physics.createStaticBox({
        halfExtents: { x: 1.42, y: 0.95, z: 2.75 },
        position: { x: s.position.x, y: WATER_LEVEL_Y + 0.48, z: s.position.z },
        rotationEuler: { x: 0, y: s.yawRad, z: 0 },
      });
      this.unsafeColliderHandles.add(col.handle);
      return;
    } else if (s.kind === 'rowboat') {
      // Matched to scaled (0.95) PROP_ROWBOAT.glb seated at WATER_LEVEL_Y - 0.12
      const col = physics.createStaticBox({
        halfExtents: { x: 0.96, y: 0.68, z: 1.88 },
        position: { x: s.position.x, y: WATER_LEVEL_Y + 0.30, z: s.position.z },
        rotationEuler: { x: 0, y: s.yawRad, z: 0 },
      });
      this.unsafeColliderHandles.add(col.handle);
      return;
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
    // Cohesive handcrafted timber lake bridge & octagonal hub deck (deck top flush at y = 0.60 m).
    const bridgeParts: THREE.BufferGeometry[] = [];
    const ropeParts: THREE.BufferGeometry[] = [];
    const deckTopY = 0.60;
    const bridgeWidth = 2.48;
    const halfW = bridgeWidth * 0.5;
    const plankH = 0.08;
    const plankY = deckTopY - plankH * 0.5;

    const pushColored = (
      target: THREE.BufferGeometry[],
      geom: THREE.BufferGeometry,
      hex: number,
    ): void => {
      const g = geom.index ? geom.toNonIndexed() : geom;
      g.deleteAttribute('uv');
      if (!(g.getAttribute('normal') instanceof THREE.BufferAttribute)) g.computeVertexNormals();
      const pos = g.getAttribute('position');
      const col = new THREE.Color(hex);
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i += 1) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      for (const k of Object.keys(g.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
      }
      target.push(g);
    };

    const addBeam = (
      cx: number,
      cy: number,
      cz: number,
      w: number,
      h: number,
      d: number,
      yaw: number,
      hex: number,
      rx = 0,
      rz = 0,
    ): void => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      if (yaw) g.rotateY(yaw);
      g.translate(cx, cy, cz);
      pushColored(bridgeParts, g, hex);
    };

    const addPiling = (x: number, z: number, topY = 1.44): void => {
      const bottomY = -2.25;
      const wetTopY = 0.06;
      // Wet soaked dark piling base plunging deeply into the lakebed
      const wetH = wetTopY - bottomY;
      const wet = new THREE.CylinderGeometry(0.145, 0.165, wetH, 7).toNonIndexed();
      wet.translate(x, bottomY + wetH * 0.5, z);
      pushColored(bridgeParts, wet, 0x38281c);
      // Weathered upper timber post
      const dryH = topY - wetTopY;
      const dry = new THREE.CylinderGeometry(0.125, 0.145, dryH, 7).toNonIndexed();
      dry.translate(x, wetTopY + dryH * 0.5, z);
      pushColored(bridgeParts, dry, 0x5f422b);
      // Chamfered post cap
      const cap = new THREE.CylinderGeometry(0.105, 0.145, 0.09, 7).toNonIndexed();
      cap.translate(x, topY + 0.045, z);
      pushColored(bridgeParts, cap, 0x76563b);
    };

    const addSaggingRope = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      sag = 0.16,
    ): void => {
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      const my = (ay + by) * 0.5 - sag;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax, ay, az),
        new THREE.Vector3(mx, my, mz),
        new THREE.Vector3(bx, by, bz),
      ]);
      const tube = new THREE.TubeGeometry(curve, 8, 0.036, 5, false).toNonIndexed();
      pushColored(ropeParts, tube, 0xb89660);
    };

    const woodShades = [0x825f3e, 0x755436, 0x8d6945, 0x6c4c31, 0x7e5a3b];
    const hashSeed = (n: number): number => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    // Start timber boardwalk at waypoint [1] (24.0, 9.0); span [0]->[1] uses arched STRUCT_FOOTBRIDGE cleanly!
    const hubCenterX = 35.0;
    const hubCenterZ = 4.8;
    const hubRadius = 2.85;
    const startIdx = 1;
    let seed = 1;

    for (let i = startIdx; i < BOARDWALK_POINTS.length - 1; i += 1) {
      const a = BOARDWALK_POINTS[i];
      const b = BOARDWALK_POINTS[i + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      const nx = -uz;
      const nz = ux;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;

      // Twin heavy longitudinal stringer beams beneath planks
      for (const s of [-1, 1]) {
        addBeam(
          mx + nx * (halfW - 0.34) * s,
          deckTopY - plankH - 0.13,
          mz + nz * (halfW - 0.34) * s,
          0.20,
          0.24,
          len + 0.42,
          yaw,
          0x4f3622,
        );
      }

      // Transverse cross-bearer beams at start and end of span
      for (const t of [0.08, 0.5, 0.92]) {
        const bx = a.x + dx * t;
        const bz = a.z + dz * t;
        addBeam(bx, deckTopY - plankH - 0.24, bz, bridgeWidth + 0.24, 0.20, 0.22, yaw, 0x45301f);
      }

      // Individual weathered transverse planks with crisp gaps so water glints beneath!
      const plankStep = 0.285;
      const nPlanks = Math.max(4, Math.floor(len / plankStep));
      for (let k = 0; k < nPlanks; k += 1) {
        const t = (k + 0.5) / nPlanks;
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        if (Math.hypot(px - hubCenterX, pz - hubCenterZ) < hubRadius - 0.45) continue;
        const r = hashSeed(seed++);
        const r2 = hashSeed(seed++);
        const pw = bridgeWidth + (r - 0.5) * 0.16;
        const pd = 0.245;
        const ph = plankH + (r2 - 0.5) * 0.012;
        const shade = woodShades[Math.floor(r * woodShades.length)] ?? 0x7a5839;
        addBeam(px, plankY + (r2 - 0.5) * 0.012, pz, pw, ph, pd, yaw + (r - 0.5) * 0.03, shade);
      }

      // Walkable flat collider matching deckTopY = 0.60 m exact
      physics.createStaticBox({
        halfExtents: { x: halfW, y: 0.14, z: (len + 0.35) * 0.5 },
        position: { x: mx, y: deckTopY - 0.14, z: mz },
        rotationEuler: { x: 0, y: yaw, z: 0 },
      });

      // Paired pilings & sagging catenary rope railings along both edges (clear of hub deck)
      const pOffset = halfW - 0.06;
      const aInHub = Math.hypot(a.x - hubCenterX, a.z - hubCenterZ) < hubRadius + 0.2;
      const bInHub = Math.hypot(b.x - hubCenterX, b.z - hubCenterZ) < hubRadius + 0.2;
      const axL = a.x + nx * pOffset;
      const azL = a.z + nz * pOffset;
      const axR = a.x - nx * pOffset;
      const azR = a.z - nz * pOffset;
      const bxL = b.x + nx * pOffset;
      const bzL = b.z + nz * pOffset;
      const bxR = b.x - nx * pOffset;
      const bzR = b.z - nz * pOffset;
      if (!aInHub) {
        addPiling(axL, azL, 1.44);
        addPiling(axR, azR, 1.44);
      }
      if (i === BOARDWALK_POINTS.length - 2 && !bInHub) {
        addPiling(bxL, bzL, 1.44);
        addPiling(bxR, bzR, 1.44);
      }
      if (!aInHub && !bInHub) {
        addSaggingRope(axL, 1.24, azL, bxL, 1.24, bzL, 0.15);
        addSaggingRope(axR, 1.24, azR, bxR, 1.24, bzR, 0.15);
        addSaggingRope(axL, 0.88, azL, bxL, 0.88, bzL, 0.11);
        addSaggingRope(axR, 0.88, azR, bxR, 0.88, bzR, 0.11);
      }
    }

    // ── Octagonal Timber Marsh Hub Deck around Great Lamp L3 ──
    const octDeck = new THREE.CylinderGeometry(hubRadius, hubRadius + 0.12, 0.22, 8).toNonIndexed();
    octDeck.rotateY(Math.PI / 8);
    octDeck.translate(hubCenterX, deckTopY - 0.17, hubCenterZ);
    pushColored(bridgeParts, octDeck, 0x4b3320);

    // Individual weathered planks laid cleanly across the octagonal platform
    const nHubPlanks = 17;
    for (let k = 0; k < nHubPlanks; k += 1) {
      const zOff = -hubRadius + 0.28 + (k / (nHubPlanks - 1)) * (hubRadius * 2 - 0.56);
      const halfSpan = Math.sqrt(Math.max(0.2, hubRadius * hubRadius - zOff * zOff)) * 0.96;
      const r = hashSeed(seed++);
      const shade = woodShades[Math.floor(r * woodShades.length)] ?? 0x7c593a;
      addBeam(hubCenterX, plankY, hubCenterZ + zOff, halfSpan * 2, plankH, 0.27, 0, shade);
    }

    // 8 Corner pilings + fascia trim + rope rails on water sides (leave SW & N walk-on openings clear!)
    const octPosts: [number, number][] = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const px = hubCenterX + Math.cos(a) * (hubRadius - 0.08);
      const pz = hubCenterZ + Math.sin(a) * (hubRadius - 0.08);
      octPosts.push([px, pz]);
      addPiling(px, pz, 1.50);
    }
    for (let k = 0; k < 8; k += 1) {
      const p0 = octPosts[k];
      const p1 = octPosts[(k + 1) % 8];
      if (!p0 || !p1) continue;
      const mx = (p0[0] + p1[0]) * 0.5;
      const mz = (p0[1] + p1[1]) * 0.5;
      const edgeLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const edgeYaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      addBeam(mx, deckTopY - 0.10, mz, 0.18, 0.22, edgeLen + 0.12, edgeYaw, 0x452f1e);
      // Leave clear entry openings facing boardwalk SW (angle ~2.8 rad) and N (angle ~-1.35 rad)
      const edgeAngle = Math.atan2(mz - hubCenterZ, mx - hubCenterX);
      const isSwEntry = Math.abs(Math.atan2(Math.sin(edgeAngle - 2.8), Math.cos(edgeAngle - 2.8))) < 0.65;
      const isNorthEntry = Math.abs(Math.atan2(Math.sin(edgeAngle + 1.32), Math.cos(edgeAngle + 1.32))) < 0.65;
      if (!isSwEntry && !isNorthEntry) {
        addSaggingRope(p0[0], 1.28, p0[1], p1[0], 1.28, p1[1], 0.12);
        addSaggingRope(p0[0], 0.90, p0[1], p1[0], 0.90, p1[1], 0.09);
      }
    }

    const bridgeGeom = this.ab.trackGeom(mergeGeometries(bridgeParts, false));
    for (const bp of bridgeParts) bp.dispose();
    const bridgeMesh = new THREE.Mesh(
      bridgeGeom,
      this.ab.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.90,
          metalness: 0.04,
          flatShading: true,
        }),
      ),
    );
    bridgeMesh.castShadow = true;
    bridgeMesh.receiveShadow = true;
    bridgeMesh.name = 'MarshLakeBridge';
    this.group.add(bridgeMesh);

    const ropeGeom = this.ab.trackGeom(mergeGeometries(ropeParts, false));
    for (const rp of ropeParts) rp.dispose();
    const ropeMesh = new THREE.Mesh(
      ropeGeom,
      this.ab.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.96,
          metalness: 0.0,
        }),
      ),
    );
    ropeMesh.castShadow = false;
    ropeMesh.receiveShadow = true;
    ropeMesh.name = 'MarshBridgeRopes';
    this.group.add(ropeMesh);

    // ── Organic Beveled Mossy Stepping Stones plunging deep below the lakebed ──
    const stoneParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < STEPPING_STONES.length; i += 1) {
      const st = STEPPING_STONES[i];
      if (!st) continue;
      const r = hashSeed(seed++);
      const base = new THREE.CylinderGeometry(0.76 + r * 0.14, 0.98 + r * 0.16, 1.85, 7).toNonIndexed();
      base.rotateY(i * 0.9);
      base.scale(1.0 + (r - 0.5) * 0.25, 1.0, 0.88 + (r - 0.5) * 0.22);
      base.translate(st.x, -0.78, st.z);
      pushColored(stoneParts, base, i % 2 === 0 ? 0x5c6460 : 0x676d66);
      // Mossy flat top rim cap
      const cap = new THREE.CylinderGeometry(0.68 + r * 0.12, 0.78 + r * 0.12, 0.12, 7).toNonIndexed();
      cap.rotateY(i * 0.9);
      cap.scale(1.0 + (r - 0.5) * 0.25, 1.0, 0.88 + (r - 0.5) * 0.22);
      cap.translate(st.x, 0.14, st.z);
      pushColored(stoneParts, cap, 0x557540);

      const col = physics.createStaticCylinder(0.75, 0.9, { x: st.x, y: -0.68, z: st.z });
      this.unsafeColliderHandles.add(col.handle);
    }
    const stonesGeom = this.ab.trackGeom(mergeGeometries(stoneParts, false));
    for (const sp of stoneParts) sp.dispose();
    const stonesMesh = new THREE.Mesh(
      stonesGeom,
      this.ab.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.94,
          metalness: 0.02,
          flatShading: true,
        }),
      ),
    );
    stonesMesh.castShadow = true;
    stonesMesh.receiveShadow = true;
    stonesMesh.name = 'MarshSteppingStones';
    this.group.add(stonesMesh);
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
        this.proceduralClusters.add(trunks, t1, t2, t3);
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
        this.proceduralClusters.add(trunks, crowns, apples);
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
        this.proceduralClusters.add(trunks, branches);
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
          const col = physics.createStaticBox({
            halfExtents: { x: 1.32 * it.scale, y: 0.78 * it.scale, z: 0.85 * it.scale },
            position: { x: it.position.x, y: it.position.y + 0.65 * it.scale, z: it.position.z },
            rotationEuler: { x: 0, y: it.rotationY, z: 0 },
          });
          this.unsafeColliderHandles.add(col.handle);
        }
        mesh.instanceMatrix.needsUpdate = true;
        this.proceduralClusters.add(mesh);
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
        this.proceduralClusters.add(mesh);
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
        this.proceduralClusters.add(mesh);
      }
    }
  }

  private buildLamps(physics: PhysicsWorld): void {
    // Soft radial sprite texture for warm fuzzy Great Lamp halos (no hard polygon bubble!)
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 64;
    haloCanvas.height = 64;
    const hCtx = haloCanvas.getContext('2d');
    let haloTex: THREE.CanvasTexture | null = null;
    if (hCtx) {
      const hg = hCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
      hg.addColorStop(0.0, 'rgba(255, 224, 150, 0.85)');
      hg.addColorStop(0.32, 'rgba(255, 182, 86, 0.36)');
      hg.addColorStop(0.7, 'rgba(255, 150, 52, 0.08)');
      hg.addColorStop(1.0, 'rgba(255, 130, 40, 0.0)');
      hCtx.fillStyle = hg;
      hCtx.fillRect(0, 0, 64, 64);
      haloTex = new THREE.CanvasTexture(haloCanvas);
      this.ownedTextures.push(haloTex);
    }
    const softHaloMat = this.ab.trackMat(
      new THREE.SpriteMaterial({
        map: haloTex,
        color: 0xffd185,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );

    for (const def of ISLAND_LAMPS) {
      const root = new THREE.Group();
      root.name = `${def.id} (${def.assetId})`;
      root.position.set(def.position.x, def.position.y, def.position.z);
      this.proceduralReplaceable.add(root);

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

      // Hide hard polygonal sphere halo and replace with a smooth fuzzy golden glow sprite
      built.halo.visible = false;
      built.halo.parent?.remove(built.halo);
      const softHalo = new THREE.Sprite(softHaloMat);
      softHalo.scale.set(3.2, 3.2, 1.0);
      softHalo.position.set(0, def.height - 0.65, 0);
      softHalo.visible = false;
      root.add(softHalo);

      const col = physics.createStaticCylinder(LAMP_COLLIDER_RADIUS[def.id], def.height * 0.5, {
        x: def.position.x,
        y: def.position.y + def.height * 0.5,
        z: def.position.z,
      });
      this.unsafeColliderHandles.add(col.handle);
      this.lampBulbMaterials.add(built.bulbMat);
      const pointLight = new THREE.PointLight(0xffb65a, 11, 14, 2);
      pointLight.position.set(def.position.x, def.position.y + def.height - 0.55, def.position.z);
      pointLight.visible = false;
      this.group.add(pointLight);
      this.lights.push(pointLight);
      this.lampVisuals.set(def.id, {
        def,
        bulbMat: built.bulbMat,
        glbEmissiveMats: [],
        halo: softHalo,
        pointLight,
      });
    }
  }

  private buildFogBarriers(physics: PhysicsWorld): void {
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = 256;
    fogCanvas.height = 128;
    const fCtx = fogCanvas.getContext('2d');
    let fogTex: THREE.CanvasTexture | null = null;
    if (fCtx) {
      fCtx.clearRect(0, 0, 256, 128);
      const grad = fCtx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, 'rgba(218, 232, 240, 0.0)');
      grad.addColorStop(0.28, 'rgba(218, 232, 240, 0.45)');
      grad.addColorStop(0.75, 'rgba(212, 228, 236, 0.72)');
      grad.addColorStop(1.0, 'rgba(206, 222, 232, 0.85)');
      fCtx.fillStyle = grad;
      fCtx.fillRect(0, 0, 256, 128);
      // Soft swirling cloud wisps across curtain
      for (let i = 0; i < 18; i += 1) {
        const cx = ((i * 53) % 256);
        const cy = 32 + ((i * 29) % 80);
        const rx = 34 + (i % 4) * 14;
        const g2 = fCtx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        g2.addColorStop(0, 'rgba(240, 247, 252, 0.42)');
        g2.addColorStop(1, 'rgba(220, 234, 242, 0.0)');
        fCtx.fillStyle = g2;
        fCtx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
      }
      fogTex = new THREE.CanvasTexture(fogCanvas);
      this.ownedTextures.push(fogTex);
    }

    const fogMat = this.ab.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd0e2ee,
        map: fogTex,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const postMat = this.ab.mat(PALETTE.stone, 0.92);
    const capMat = this.ab.mat(PALETTE.stoneDark, 0.92);

    for (const zone of ISLAND_ZONES) {
      if (!zone.barrier) continue;
      const b = zone.barrier;
      const root = new THREE.Group();
      root.name = `FogBarrier_${b.id}`;
      root.position.set(b.position.x, b.position.y, b.position.z);
      root.rotation.y = b.yawRad;

      // Soft multi-layer mist curtain merged into 1 draw call per barrier!
      const layerGeoms: THREE.BufferGeometry[] = [];
      for (const zOff of [-0.18, 0.0, 0.18]) {
        const lg = new THREE.PlaneGeometry(b.width, b.height).toNonIndexed();
        lg.translate(0, 0, zOff);
        layerGeoms.push(lg);
      }
      const curtainGeom = this.ab.trackGeom(mergeGeometries(layerGeoms, false));
      for (const lg of layerGeoms) lg.dispose();
      root.add(new THREE.Mesh(curtainGeom, fogMat));

      // Stepped carved stone gate piers w/ chamfered caps & iron finials
      const frame = new THREE.Group();
      frame.position.set(b.position.x, b.position.y, b.position.z);
      frame.rotation.y = b.yawRad;
      for (const sx of [-1, 1]) {
        const px = sx * b.width * 0.5;
        this.ab.box(frame, 0.86, 0.85, 0.86, capMat, px, -b.height * 0.5 + 0.42, 0);
        this.ab.box(frame, 0.62, b.height - 0.9, 0.62, postMat, px, -0.1, 0);
        this.ab.box(frame, 0.82, 0.24, 0.82, capMat, px, b.height * 0.5 - 0.4, 0);
        this.ab.box(frame, 0.56, 0.28, 0.56, postMat, px, b.height * 0.5 - 0.14, 0);
      }
      this.group.add(frame, root);

      const collider = physics.createStaticBox({
        halfExtents: { x: b.width * 0.5, y: b.height * 0.5, z: b.depth * 0.5 },
        position: { x: b.position.x, y: b.position.y, z: b.position.z },
        rotationEuler: { x: 0, y: b.yawRad, z: 0 },
      });

      this.barrierVisuals.set(zone.id, { mesh: root, collider, baseY: b.position.y, open: false });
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

      this.shortcutVisuals.set(g.id, { mesh: door, collider, baseY: g.position.y, open: false });
    }
  }

  /**
   * Builds continuous natural rock bluffs, mossy stone ridges, and dense hedge banks
   * anchored directly to every fog barrier and shortcut gate pier so no locked zone
   * can be bypassed around open grass or jumped over. Merged into 1 draw call.
   */
  private buildNaturalBoundaryWalls(physics: PhysicsWorld): void {
    const parts: THREE.BufferGeometry[] = [];
    const tmpColor = new THREE.Color();

    const pushPart = (geom: THREE.BufferGeometry, hex: number): void => {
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
      parts.push(g);
    };

    let seed = 1;
    const hash = (n: number): number => {
      const s = Math.sin(n * 91.7 + 13.3) * 43758.5453;
      return s - Math.floor(s);
    };

    const rockColors = [0x676f6d, 0x5c6463, 0x737974, 0x535c5c];
    const hedgeColors = [0x3d6731, 0x487639, 0x335929, 0x4f7c3c];
    const marshColors = [0x4c5850, 0x586357, 0x424d47, 0x5e6b58];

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
        const mx = (a[0] + b[0]) * 0.5;
        const mz = (a[1] + b[1]) * 0.5;
        const hyA = sampleIslandHeight(a[0], a[1]);
        const hyB = sampleIslandHeight(b[0], b[1]);
        const hyM = sampleIslandHeight(mx, mz);
        const minGround = Math.min(hyA, hyB, hyM);
        const maxGround = Math.max(hyA, hyB, hyM);
        const colBottom = minGround - 1.5;
        const colTop = maxGround + wall.height;

        // Solid Rapier wall collider extending deep below terrain & high above jump apex.
        const col = physics.createStaticBox({
          halfExtents: {
            x: wall.thickness * 0.5,
            y: (colTop - colBottom) * 0.5,
            z: (len + 0.5) * 0.5,
          },
          position: { x: mx, y: (colBottom + colTop) * 0.5, z: mz },
          rotationEuler: { x: 0, y: yaw, z: 0 },
        });
        this.unsafeColliderHandles.add(col.handle);

        // Skip visual geometry for submerged pond ridge below ocean surface.
        if (wall.id === 'wall-pond-seam') continue;

        const palette =
          wall.style === 'hedge'
            ? hedgeColors
            : wall.style === 'marsh-rock'
              ? marshColors
              : rockColors;

        // Build grounded continuous wall courses matching exact segment geometry & biome style.
        const stepM = wall.style === 'hedge' ? 2.1 : 2.8;
        const count = Math.max(2, Math.ceil(len / stepM));
        const segSubLen = len / count;

        for (let k = 0; k < count; k += 1) {
          const t0 = k / count;
          const t1 = (k + 1) / count;
          const tm = (t0 + t1) * 0.5;
          const x = a[0] + dx * tm;
          const z = a[1] + dz * tm;
          const g0 = sampleIslandHeight(a[0] + dx * t0, a[1] + dz * t0);
          const g1 = sampleIslandHeight(a[0] + dx * t1, a[1] + dz * t1);
          const gm = sampleIslandHeight(x, z);
          if (Math.max(g0, g1, gm) < WATER_LEVEL_Y - 0.8) continue;

          const baseY = Math.min(g0, g1, gm) - 0.7;
          const r1 = hash(seed++);
          const r2 = hash(seed++);
          const r3 = hash(seed++);

          if (wall.style === 'hedge') {
            const topY = Math.max(g0, g1, gm) + wall.height * 0.56 + r2 * 0.28;
            const bodyH = Math.max(1.2, topY - baseY);
            const stoneBaseH = Math.min(0.9, bodyH * 0.34);
            const stoneG = new THREE.BoxGeometry(
              wall.thickness * 0.88,
              stoneBaseH + 0.5,
              segSubLen + 0.3,
            ).toNonIndexed();
            stoneG.rotateY(yaw);
            stoneG.translate(x, baseY + (stoneBaseH + 0.5) * 0.5, z);
            pushPart(stoneG, rockColors[Math.floor(r1 * rockColors.length)] ?? 0x626a68);

            const hedgeH = Math.max(1.1, bodyH - stoneBaseH);
            const hedgeG = new THREE.BoxGeometry(
              wall.thickness * (0.95 + r3 * 0.14),
              hedgeH,
              segSubLen + 0.34,
            ).toNonIndexed();
            hedgeG.rotateY(yaw + (r2 - 0.5) * 0.04);
            hedgeG.translate(x, baseY + stoneBaseH + hedgeH * 0.5, z);
            pushPart(hedgeG, hedgeColors[Math.floor(r2 * hedgeColors.length)] ?? 0x3d6731);
          } else {
            const wallTopY = Math.max(g0, g1, gm) + wall.height * 0.55 + r2 * 0.4;
            const wallH = Math.max(1.4, wallTopY - baseY);
            const slabG = new THREE.CylinderGeometry(
              wall.thickness * (0.42 + r1 * 0.12),
              wall.thickness * (0.62 + r3 * 0.14),
              wallH,
              5,
            ).toNonIndexed();
            slabG.scale(1.0, 1.0, Math.max(1.0, (segSubLen * 0.68) / wall.thickness));
            slabG.rotateY(yaw + (r3 - 0.5) * 0.25);
            slabG.translate(x, baseY + wallH * 0.5, z);
            pushPart(slabG, palette[Math.floor(r1 * palette.length)] ?? 0x5c6463);

            if (wall.style === 'rock-hedge') {
              const capG = new THREE.BoxGeometry(
                wall.thickness * 0.86,
                0.55 + r2 * 0.25,
                segSubLen + 0.28,
              ).toNonIndexed();
              capG.rotateY(yaw);
              capG.translate(x, wallTopY - 0.12, z);
              pushPart(capG, hedgeColors[Math.floor(r3 * hedgeColors.length)] ?? 0x3d6731);
            }
          }
        }
      }
    }

    if (parts.length === 0) return;
    const merged = this.ab.trackGeom(mergeGeometries(parts, false));
    for (const p of parts) p.dispose();
    const mat = this.ab.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      }),
    );
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'NaturalBoundaryWalls';
    this.group.add(mesh);
  }

  private attachClip(
    assetId: string,
    instance: THREE.Object3D,
    clipName: string,
    options?: { startOffsetSec?: number; timeScale?: number; gatedByLamp?: LampId },
  ): void {
    const asset = this.glbLib.get(assetId);
    if (!asset || asset.animations.length === 0) return;
    const clip =
      asset.animations.find((c) => c.name === clipName) ??
      asset.animations.find((c) => c.name.toLowerCase().includes(clipName.toLowerCase())) ??
      asset.animations[0];
    if (!clip) return;
    const mixer = new THREE.AnimationMixer(instance);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Number.POSITIVE_INFINITY);
    action.timeScale = options?.timeScale ?? 1.0;
    action.play();
    if (options?.startOffsetSec) {
      action.time = options.startOffsetSec % Math.max(0.01, clip.duration);
    }
    if (options?.gatedByLamp) {
      action.paused = !(this.cachedState?.isLampLit(options.gatedByLamp) ?? false);
    }
    // Track any animated node explicitly targeted by clip tracks (e.g. PROP_ROWBOAT hull bob)
    for (const track of clip.tracks) {
      const targetNodeName = track.name.split('.')[0];
      if (!targetNodeName) continue;
      instance.traverse((node) => {
        if (node.name === targetNodeName) {
          this.animatedTargetRoots.add(node);
        }
      });
    }
    this.managedMixers.push({ mixer, action, ...(options?.gatedByLamp ? { gatedByLamp: options.gatedByLamp } : {}) });
  }

  private applyWindSway(instGroup: THREE.Group, amplitude: number, speed: number): void {
    const uTime = { value: 0 };
    this.windUniforms.push(uTime);
    const matMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    instGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const next = mats.map((m) => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m;
        const existing = matMap.get(m);
        if (existing) return existing;
        const swayMat = m.clone();
        this.materials.push(swayMat);
        swayMat.onBeforeCompile = (shader) => {
          shader.uniforms['uWindTime'] = uTime;
          shader.uniforms['uWindAmp'] = { value: amplitude };
          shader.uniforms['uWindSpeed'] = { value: speed };
          shader.vertexShader =
            `uniform float uWindTime;\nuniform float uWindAmp;\nuniform float uWindSpeed;\n` +
            shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             float swayWeight = smoothstep(0.35, 3.2, position.y);
             float phase = uWindTime * uWindSpeed;
             #ifdef USE_INSTANCING
               phase += instanceMatrix[3].x * 0.27 + instanceMatrix[3].z * 0.31;
             #endif
             transformed.x += sin(phase) * uWindAmp * swayWeight;
             transformed.z += cos(phase * 0.83) * uWindAmp * 0.65 * swayWeight;`,
          );
        };
        swayMat.customProgramCacheKey = () => `wind_sway_${amplitude}_${speed}`;
        matMap.set(m, swayMat);
        return swayMat;
      });
      obj.material = Array.isArray(obj.material) ? next : (next[0] ?? obj.material);
    });
  }

  private mountStructureGlb(s: StructureDef): void {
    const mount = (obj: THREE.Object3D, px = s.position.x, py = s.position.y, pz = s.position.z): void => {
      obj.position.set(px, py, pz);
      obj.rotation.y = s.yawRad;
      this.glbGroup.add(obj);
    };

    switch (s.kind) {
      case 'pier': {
        // STRUCT_PIER.glb deck plank top = 1.535 m, length = 5.77 m, width = 3.16 m.
        // Seat exact deck surface FLUSH with Rapier collider top (y = 0.70 m)!
        const pierScaleY = 0.92;
        const pierY = 0.7 - 1.535 * pierScaleY; // -0.7122 m
        if (s.id === 'dock-pier-main') {
          // Two non-overlapping modular sections covering the exact 14.0 m span (2 * 5.77 * 1.21 = 13.96 m)
          for (const zOff of [-3.49, 3.49]) {
            const p = this.glbLib.instantiate('STRUCT_PIER');
            if (!p) continue;
            p.scale.set(1.06, pierScaleY, 1.21);
            // Flip south section? No, keep ladder cleanly on outer west side; avoid overlapping pilings!
            mount(p, s.position.x, pierY, s.position.z + zOff);
          }
        } else {
          // West spur aligned flush beside main pier's outer edge with zero walkway overlap!
          const p = this.glbLib.instantiate('STRUCT_PIER');
          if (!p) return;
          p.scale.set(0.95, pierScaleY, 0.48);
          mount(p, -3.28, pierY, s.position.z);
        }
        break;
      }
      case 'ferry': {
        const boat = this.glbLib.instantiate('PROP_ROWBOAT');
        if (!boat) return;
        boat.scale.setScalar(1.42);
        mount(boat, s.position.x, WATER_LEVEL_Y - 0.16, s.position.z);
        this.attachClip('PROP_ROWBOAT', boat, 'IdleBob', { startOffsetSec: 0.4 });
        break;
      }
      case 'rowboat': {
        const boat = this.glbLib.instantiate('PROP_ROWBOAT');
        if (!boat) return;
        boat.scale.setScalar(0.95);
        mount(boat, s.position.x, WATER_LEVEL_Y - 0.14, s.position.z);
        this.attachClip('PROP_ROWBOAT', boat, 'IdleBob', { startOffsetSec: 1.7 });
        break;
      }
      case 'well': {
        const well = this.glbLib.instantiate('PROP_WELL');
        if (!well) return;
        mount(well, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.04, s.position.z);
        this.attachClip('PROP_WELL', well, 'DrawWater', { timeScale: 0.65 });
        break;
      }
      case 'cottage': {
        const cottage = this.glbLib.instantiate('BLD_COTTAGE');
        if (!cottage) return;
        cottage.scale.setScalar(0.84);
        mount(cottage, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.08, s.position.z);
        break;
      }
      case 'bakery': {
        const bakery = this.glbLib.instantiate('BLD_BAKERY');
        if (!bakery) return;
        bakery.scale.setScalar(0.8);
        mount(bakery, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.06, s.position.z);
        this.attachClip('BLD_BAKERY', bakery, 'IdleSway');
        break;
      }
      case 'orchard-shed': {
        const shed = this.glbLib.instantiate('BLD_ORCHARD_SHED');
        if (!shed) return;
        mount(shed, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.06, s.position.z);
        this.attachClip('BLD_ORCHARD_SHED', shed, 'IdleSway');
        break;
      }
      case 'keeper-cottage': {
        const kc = this.glbLib.instantiate('BLD_KEEPER_COTTAGE');
        if (!kc) return;
        kc.scale.setScalar(0.86);
        mount(kc, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.08, s.position.z);
        this.attachClip('BLD_KEEPER_COTTAGE', kc, 'IdleSway');
        break;
      }
      case 'windmill': {
        const wm = this.glbLib.instantiate('BLD_WINDMILL');
        if (!wm) return;
        wm.scale.setScalar(0.95);
        wm.traverse((node) => {
          if (node.name.toLowerCase().includes('sail')) {
            this.glbWindmillSails = node;
          }
        });
        mount(wm, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.18, s.position.z);
        this.attachClip('BLD_WINDMILL', wm, 'Spin', { timeScale: 0.72 });
        break;
      }
      case 'windmill-crank': {
        const crank = this.glbLib.instantiate('PROP_WINDMILL_CRANK');
        if (!crank) return;
        mount(crank, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.04, s.position.z);
        this.attachClip('PROP_WINDMILL_CRANK', crank, 'CrankTurn', { timeScale: 0.65 });
        break;
      }
      case 'chapel-ruins': {
        const chapel = this.glbLib.instantiate('BLD_CHAPEL_RUINS');
        if (!chapel) return;
        chapel.scale.setScalar(0.9);
        mount(chapel, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.08, s.position.z);
        break;
      }
      case 'chapel-mirror': {
        const mirror = this.glbLib.instantiate('PROP_CHAPEL_MIRROR');
        if (!mirror) return;
        mount(mirror, s.position.x, sampleIslandHeight(s.position.x, s.position.z) - 0.04, s.position.z);
        const phase = s.id.endsWith('2') ? 1.8 : s.id.endsWith('3') ? 3.5 : 0.0;
        this.attachClip('PROP_CHAPEL_MIRROR', mirror, 'AimPreview', {
          startOffsetSec: phase,
          timeScale: 0.55,
        });
        break;
      }
      case 'lighthouse': {
        const lh = this.glbLib.instantiate('BLD_LIGHTHOUSE');
        if (!lh) return;
        lh.scale.setScalar(0.88);
        const lhY = sampleIslandHeight(s.position.x, s.position.z) - 0.14;
        mount(lh, s.position.x, lhY, s.position.z);
        this.attachClip('BLD_LIGHTHOUSE', lh, 'BeaconSpin', {
          timeScale: 0.55,
          gatedByLamp: 'L5',
        });
        if (this.lighthouseBeam) {
          this.lighthouseBeam.position.set(s.position.x, lhY + 14.3, s.position.z);
          this.glbGroup.add(this.lighthouseBeam);
        }
        break;
      }
      default:
        break;
    }
  }

  private mountLampGlb(def: LampDef): void {
    const obj = this.glbLib.instantiate(def.assetId, true);
    if (!obj) return;
    // L3 stands on the raised marsh hub wooden deck (0.60 m); all others seat firmly into terrain!
    const lampY =
      def.id === 'L3' ? def.position.y : sampleIslandHeight(def.position.x, def.position.z) - 0.05;
    obj.position.set(def.position.x, lampY, def.position.z);
    this.glbGroup.add(obj);

    if (def.id === 'L1' || def.id === 'L2') {
      this.attachClip(def.assetId, obj, 'IdleSway', {
        startOffsetSec: def.id === 'L2' ? 0.9 : 0.0,
        timeScale: 0.85,
      });
    } else if (def.id === 'L5') {
      this.attachClip(def.assetId, obj, 'Operate', {
        timeScale: 0.55,
        gatedByLamp: 'L5',
      });
    }

    const visual = this.lampVisuals.get(def.id);
    if (visual) {
      visual.glbEmissiveMats = this.glbLib.collectEmissiveMaterials(obj);
      const box = new THREE.Box3().setFromObject(obj);
      visual.halo.position.set(def.position.x, box.max.y - 0.72, def.position.z);
      this.glbGroup.add(visual.halo);
    }
  }

  private mountInstancedNatureGlbs(): void {
    const clusters = buildInstancedClusters();
    const dummy = new THREE.Object3D();

    const idMap: Record<InstancedClusterDef['kind'], string> = {
      pine: 'NAT_TREE_PINE',
      apple: 'NAT_TREE_APPLE',
      'marsh-tree': 'NAT_TREE_MARSH',
      rock: 'NAT_ROCK_SET',
      reed: 'NAT_FOLIAGE_MARSH',
      fence: 'PROP_FENCE',
    };

    for (const cluster of clusters) {
      if (cluster.instances.length === 0) continue;
      const glbId = idMap[cluster.kind];
      const matrices: THREE.Matrix4[] = [];

      for (const it of cluster.instances) {
        // Sink trees/rocks/reeds firmly into terrain slopes so bases never hover on hillsides!
        const ySink =
          cluster.kind === 'rock'
            ? -0.35
            : cluster.kind === 'pine' || cluster.kind === 'apple' || cluster.kind === 'marsh-tree'
              ? -0.22
              : cluster.kind === 'reed'
                ? -0.20
                : 0.0;
        if (cluster.kind === 'pine' || cluster.kind === 'apple' || cluster.kind === 'marsh-tree' || cluster.kind === 'reed') {
          const hL = sampleIslandHeight(it.position.x - 0.8, it.position.z);
          const hR = sampleIslandHeight(it.position.x + 0.8, it.position.z);
          const hD = sampleIslandHeight(it.position.x, it.position.z - 0.8);
          const hU = sampleIslandHeight(it.position.x, it.position.z + 0.8);
          const maxDiff = Math.max(Math.abs(hL - hR), Math.abs(hD - hU));
          if (cluster.kind === 'reed' && maxDiff > 0.38) continue;
          if (maxDiff > 1.2) continue; // never sprout trees awkwardly on sheer cliffs
        }
        dummy.position.set(it.position.x, it.position.y + ySink, it.position.z);
        dummy.rotation.set(0, it.rotationY, 0);
        const s =
          cluster.kind === 'rock'
            ? it.scale * 0.68
            : cluster.kind === 'reed'
              ? it.scale * 0.92
              : cluster.kind === 'fence'
                ? 1.0
                : it.scale;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }

      const instGroup = this.glbLib.createInstancedGroup(
        glbId,
        matrices,
        cluster.kind === 'pine' || cluster.kind === 'apple' || cluster.kind === 'marsh-tree',
        true,
      );
      if (instGroup) {
        if (cluster.kind === 'pine' || cluster.kind === 'apple') {
          this.applyWindSway(instGroup, 0.08, 1.35);
        } else if (cluster.kind === 'marsh-tree') {
          this.applyWindSway(instGroup, 0.05, 1.1);
        } else if (cluster.kind === 'reed') {
          this.applyWindSway(instGroup, 0.10, 2.0);
        }
        this.glbGroup.add(instGroup);
      }
    }
  }

  private mountScenicPropGlbs(): void {
    const place = (
      id: string,
      x: number,
      y: number,
      z: number,
      yaw = 0,
      scale = 1,
      clip?: { name: string; offset?: number; speed?: number },
    ): THREE.Group | null => {
      const obj = this.glbLib.instantiate(id, id === 'PROP_MOTH_STONE');
      if (!obj) return null;
      obj.position.set(x, y, z);
      obj.rotation.y = yaw;
      obj.scale.setScalar(scale);
      this.glbGroup.add(obj);
      if (clip) {
        this.attachClip(id, obj, clip.name, {
          startOffsetSec: clip.offset ?? 0,
          timeScale: clip.speed ?? 1,
        });
      }
      return obj;
    };

    const addBox = (
      x: number,
      y: number,
      z: number,
      hx: number,
      hy: number,
      hz: number,
      yaw = 0,
    ): void => {
      const col = this.physicsRef.createStaticBox({
        halfExtents: { x: hx, y: hy, z: hz },
        position: { x, y: y + hy, z },
        rotationEuler: { x: 0, y: yaw, z: 0 },
      });
      this.unsafeColliderHandles.add(col.handle);
    };

    const addCyl = (x: number, y: number, z: number, r: number, hh: number, safe = false): void => {
      const col = this.physicsRef.createStaticCylinder(r, hh, { x, y: y + hh, z });
      if (!safe) this.unsafeColliderHandles.add(col.handle);
    };

    // Dock vignette cluster resting neatly on pier edge (solid bollard/basket!)
    place('PROP_SET_DOCK', -1.05, 0.70, 48.2, 0.35, 0.88, { name: 'IdleSway', speed: 0.9 });
    addBox(-1.05, 0.70, 48.2, 0.75 * 0.88, 0.54 * 0.88, 0.42 * 0.88, 0.35);

    // Ancient moth-carved stone marker beside the chapel / lighthouse trail fork (walkable + pulsing glow!)
    const mothStoneY = sampleIslandHeight(13.5, -31.8);
    const mothStone = place('PROP_MOTH_STONE', 13.5, mothStoneY, -31.8, -0.45, 1.0);
    if (mothStone) {
      this.mothStoneMats = this.glbLib.collectEmissiveMaterials(mothStone);
    }
    addCyl(13.5, mothStoneY, -31.8, 0.78, 0.12, true);

    // Village Square market dressing — ALL solid!
    place('PROP_BREAD_STALL', 5.2, 1.6, 24.4, -Math.PI * 0.38, 0.95);
    addBox(5.2, 1.6, 24.4, 1.02 * 0.95, 1.08 * 0.95, 0.62 * 0.95, -Math.PI * 0.38);

    place('PROP_CRATE', 7.2, 1.6, 26.2, 0.25, 0.95);
    addBox(7.2, 1.6, 26.2, 0.40 * 0.95, 0.40 * 0.95, 0.40 * 0.95, 0.25);

    place('PROP_BARREL', 6.3, 1.6, 26.5, 0.0, 0.95);
    addCyl(6.3, 1.6, 26.5, 0.35 * 0.95, 0.45 * 0.95);

    place('PROP_CRATE', -5.4, 1.6, 23.6, -0.35, 0.90);
    addBox(-5.4, 1.6, 23.6, 0.40 * 0.90, 0.40 * 0.90, 0.40 * 0.90, -0.35);

    place('PROP_BARREL', -4.7, 1.6, 24.2, 0.0, 0.92);
    addCyl(-4.7, 1.6, 24.2, 0.35 * 0.92, 0.45 * 0.92);

    place('PROP_BENCH', -2.8, 1.6, 21.6, 0.22, 0.95);
    addBox(-2.8, 1.6, 21.6, 0.76 * 0.95, 0.45 * 0.95, 0.28 * 0.95, 0.22);

    place('PROP_SIGNPOST', 5.8, 1.6, 29.2, -0.55, 1.0);
    addCyl(5.8, 1.6, 29.2, 0.14, 0.86);

    // Entry arched rope footbridge spanning BOARDWALK_POINTS[0] → [1] cleanly (ZERO overlap!)
    const fbA = BOARDWALK_POINTS[0];
    const fbB = BOARDWALK_POINTS[1];
    if (fbA && fbB) {
      const fbX = (fbA.x + fbB.x) * 0.5;
      const fbZ = (fbA.z + fbB.z) * 0.5;
      const fbY = 0.08;
      const fbYaw = Math.atan2(fbB.x - fbA.x, fbB.z - fbA.z);
      const fbLen = Math.hypot(fbB.x - fbA.x, fbB.z - fbA.z);
      const fbObj = place('STRUCT_FOOTBRIDGE', fbX, fbY, fbZ, fbYaw, 1.0);
      if (fbObj) {
        // Stretch precisely to connect sandy bank (19.5, 9.5) to boardwalk start (24.0, 9.0)
        fbObj.scale.set(1.06, 1.02, Math.max(0.92, (fbLen + 0.4) / 5.2));
      }
      // Solid walkable deck matching height y = 0.60 m exact (never marked unsafe!)
      this.physicsRef.createStaticBox({
        halfExtents: { x: 1.18, y: 0.14, z: (fbLen + 0.55) * 0.5 },
        position: { x: fbX, y: 0.60 - 0.14, z: fbZ },
        rotationEuler: { x: 0, y: fbYaw, z: 0 },
      });
      // Outer rope-rail side colliders positioned cleanly outside walkway width
      const cY = Math.cos(fbYaw);
      const sY = Math.sin(fbYaw);
      for (const side of [-1, 1]) {
        const lx = side * 1.18;
        addBox(fbX + lx * cY, fbY + 0.55, fbZ - lx * sY, 0.12, 0.72, fbLen * 0.5, fbYaw);
      }
    }

    // 6 individually animated swinging path lantern poles (solid poles, non-shadow-casting lantern heads!)
    const lanternSpots: [number, number, number][] = [
      [4.2, 43.2, 0.8],
      [9.4, 31.8, -1.6],
      [-14.2, 18.2, 0.6],
      [-26.5, 11.2, 0.2],
      [15.8, 11.4, 1.2],
      [3.8, -32.2, 0.1],
    ];
    lanternSpots.forEach(([lx, lz, yaw], idx) => {
      const ly = sampleIslandHeight(lx, lz);
      const lantern = place('PROP_PATH_LANTERN', lx, ly, lz, yaw, 1.0, {
        name: 'IdleSway',
        offset: idx * 0.55,
        speed: 0.92,
      });
      if (lantern) {
        lantern.traverse((n) => {
          if (n instanceof THREE.Mesh) n.castShadow = false;
        });
      }
      addCyl(lx, ly, lz, 0.14, 1.38);
    });
  }

  /**
   * Batches ALL static opaque vertex-colored GLB primitives into 3 shared PBR draw calls
   * (matte / painted / metal), while cleanly preserving every articulated node, pivot hierarchy,
   * and AnimationMixer target. Static parent meshes that host moving children are converted to
   * lightweight Groups so their children keep exact local transforms without extra draw calls!
   */
  private batchStaticGlbs(): void {
    this.glbGroup.updateMatrixWorld(true);
    const dynamicRoots = new Set<THREE.Object3D>(this.animatedTargetRoots);
    if (this.glbWindmillSails) dynamicRoots.add(this.glbWindmillSails);
    if (this.lighthouseBeam) dynamicRoots.add(this.lighthouseBeam);
    if (this.mothRig) dynamicRoots.add(this.mothRig.root);
    for (const v of this.lampVisuals.values()) dynamicRoots.add(v.halo);

    const noShadowNodeRe =
      /^(Sway_|Spin_FresnelLens|Spin_ValveWheel|Spin_HandCrank|Spin_Flywheel|Spin_Windlass|Pivot_|Anim_Bucket|Anim_Oar|Gear_|Door_|MothBody|WingLeft|WingRight)/i;
    const isUnderNoShadow = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== this.glbGroup) {
        if (noShadowNodeRe.test(cur.name)) return true;
        cur = cur.parent;
      }
      return false;
    };

    this.glbGroup.traverse((obj) => {
      if (isDynamicNodeName(obj.name)) {
        dynamicRoots.add(obj);
      }
      if (obj instanceof THREE.Mesh && isUnderNoShadow(obj)) {
        obj.castShadow = false;
      }
    });

    const lampEmissiveSet = new Set<THREE.Material>();
    for (const v of this.lampVisuals.values()) {
      for (const em of v.glbEmissiveMats) lampEmissiveSet.add(em);
    }

    const isDynamicSubtree = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== this.glbGroup) {
        if (dynamicRoots.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const buckets = new Map<
      string,
      { geoms: THREE.BufferGeometry[]; roughness: number; metalness: number }
    >();
    const meshesToStrip: THREE.Mesh[] = [];
    const invGroup = this.glbGroup.matrixWorld.clone().invert();
    const relMatrix = new THREE.Matrix4();

    this.glbGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj instanceof THREE.InstancedMesh) return;
      if (isDynamicSubtree(obj)) return;
      const mat: unknown = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      if (mat.transparent) return;
      if (lampEmissiveSet.has(mat) || mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01) {
        obj.castShadow = false;
        return;
      }
      if (mat.map || mat.normalMap || mat.roughnessMap || mat.emissiveMap) return;

      const geom = obj.geometry as THREE.BufferGeometry;
      if (!(geom.getAttribute('color') instanceof THREE.BufferAttribute)) return;

      const bucketKey =
        mat.metalness > 0.25 ? 'metal' : mat.roughness < 0.78 ? 'painted' : 'matte';
      let bucket = buckets.get(bucketKey);
      if (!bucket) {
        bucket = {
          geoms: [],
          roughness: bucketKey === 'metal' ? 0.56 : bucketKey === 'painted' ? 0.72 : 0.88,
          metalness: bucketKey === 'metal' ? 0.16 : bucketKey === 'painted' ? 0.05 : 0.02,
        };
        buckets.set(bucketKey, bucket);
      }

      const cloned = geom.index ? geom.toNonIndexed() : geom.clone();
      relMatrix.multiplyMatrices(invGroup, obj.matrixWorld);
      cloned.applyMatrix4(relMatrix);
      cloned.deleteAttribute('uv');
      if (!(cloned.getAttribute('normal') instanceof THREE.BufferAttribute)) {
        cloned.computeVertexNormals();
      }

      const colAttr = cloned.getAttribute('color');
      if (colAttr.itemSize === 4) {
        const rgb = new Float32Array(colAttr.count * 3);
        for (let i = 0; i < colAttr.count; i += 1) {
          rgb[i * 3] = colAttr.getX(i);
          rgb[i * 3 + 1] = colAttr.getY(i);
          rgb[i * 3 + 2] = colAttr.getZ(i);
        }
        cloned.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      }

      for (const attrName of Object.keys(cloned.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'color') {
          cloned.deleteAttribute(attrName);
        }
      }

      bucket.geoms.push(cloned);
      meshesToStrip.push(obj);
    });

    for (const [key, bucket] of buckets) {
      if (bucket.geoms.length === 0) continue;
      const merged = this.ab.trackGeom(mergeGeometries(bucket.geoms, false));
      for (const g of bucket.geoms) g.dispose();
      const mat = this.ab.trackMat(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: bucket.roughness,
          metalness: bucket.metalness,
        }),
      );
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `IslandGlbsBatched_${key}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.glbGroup.add(mesh);
    }

    // Safely detach static meshes; if one hosts child pivots/nodes, replace it with an empty Group
    // keeping identical transform and children!
    for (const m of meshesToStrip) {
      const parent = m.parent;
      if (!parent) continue;
      if (m.children.length === 0) {
        parent.remove(m);
      } else {
        const holder = new THREE.Group();
        holder.name = m.name;
        holder.position.copy(m.position);
        holder.quaternion.copy(m.quaternion);
        holder.scale.copy(m.scale);
        while (m.children.length > 0) {
          const child = m.children[0];
          if (child) holder.add(child);
        }
        parent.add(holder);
        parent.remove(m);
      }
    }
  }

  private mountAmberMoth(): void {
    const moth = this.glbLib.instantiate('CRIT_AMBER_MOTH');
    if (!moth) return;
    moth.scale.setScalar(1.15);
    this.attachClip('CRIT_AMBER_MOTH', moth, 'Flutter', { timeScale: 1.0 });
    let wingLeft: THREE.Object3D | null = null;
    let wingRight: THREE.Object3D | null = null;
    moth.traverse((node) => {
      if (node.name.startsWith('WingLeft')) wingLeft = node;
      if (node.name.startsWith('WingRight')) wingRight = node;
    });
    const firstLamp = ISLAND_LAMPS[0];
    const targetPos = firstLamp
      ? new THREE.Vector3(
          firstLamp.position.x,
          firstLamp.position.y + firstLamp.height + 0.85,
          firstLamp.position.z,
        )
      : new THREE.Vector3(0, 4.0, 25);
    moth.position.copy(targetPos);
    this.glbGroup.add(moth);
    this.mothRig = { root: moth, wingLeft, wingRight, targetPos };
  }

  /**
   * Merges static procedural meshes separately for replaceable (hidden once GLBs load)
   * vs kept structures (`orchard-shed`, `keeper-cottage`, `marsh-hub-deck`, barrier posts)
   * so draw calls stay low both during initial load and after GLB swap.
   */
  private batchStaticStructures(): void {
    this.batchContainer(this.proceduralReplaceable, 'IslandStructuresReplaceableBatched');
    this.batchContainer(this.proceduralKeep, 'IslandStructuresKeepBatched');
  }

  private batchContainer(container: THREE.Group, meshName: string): void {
    container.updateMatrixWorld(true);
    const dynamicObjects = new Set<THREE.Object3D>();
    if (this.windmillSails) dynamicObjects.add(this.windmillSails);
    if (this.lighthouseBeam) dynamicObjects.add(this.lighthouseBeam);
    for (const v of this.barrierVisuals.values()) dynamicObjects.add(v.mesh);
    for (const v of this.shortcutVisuals.values()) dynamicObjects.add(v.mesh);
    for (const v of this.lampVisuals.values()) dynamicObjects.add(v.halo);

    const isDynamicDescendant = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur && cur !== container) {
        if (dynamicObjects.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const candidates: { mesh: THREE.Object3D; geom: THREE.BufferGeometry; color: THREE.Color }[] =
      [];
    container.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj instanceof THREE.InstancedMesh) return;
      if (obj.name === 'IslandTerrain' || obj.name === 'IslandOceanWater') return;
      if (isDynamicDescendant(obj)) return;
      const mat: unknown = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      if (mat.transparent) return;
      if (mat.vertexColors) return;
      if (this.lampBulbMaterials.has(mat)) return;
      if (mat.emissive.getHex() !== 0) return;
      const geom = obj.geometry as THREE.BufferGeometry;
      candidates.push({ mesh: obj, geom, color: mat.color.clone() });
    });

    if (candidates.length === 0) return;

    const parts: THREE.BufferGeometry[] = [];
    const groupInvMatrix = container.matrixWorld.clone().invert();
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
    batchedMesh.name = meshName;
    container.add(batchedMesh);
  }
}
