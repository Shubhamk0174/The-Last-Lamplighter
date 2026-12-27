/**
 * Typed, deterministic data model for Hollowmere Island (Phase 2 greybox).
 *
 * Coordinate convention:
 * - Origin (0, 0) at island center
 * - +X east, -Z north, +Y up
 * - Island ~120 m across (terrain mesh extends to ±70 m for ocean drop-off)
 *
 * Every building, lamp, prop, and instanced cluster carries an `assetId` matching
 * `docs/ART_REFERENCE.md` so greybox blocks can later be swapped for GLBs without
 * changing gameplay or physics code.
 */

export type ZoneId = 'dock' | 'village' | 'orchard' | 'marsh' | 'chapel' | 'lighthouse';

export type LampId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export type ShortcutId = 'S1' | 'S2';

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface Vec3XYZ {
  x: number;
  y: number;
  z: number;
}

export interface PathWaypoint {
  x: number;
  z: number;
  y: number;
}

export interface IslandPathDef {
  id: string;
  label: string;
  category: 'main' | 'shortcut' | 'loop-return';
  width: number;
  waypoints: PathWaypoint[];
  /** If true, the terrain heightfield grades itself smoothly onto this spline. */
  gradeTerrain: boolean;
  /** Optional shortcut ID gating this path. */
  shortcutId?: ShortcutId;
}

export interface ZoneDef {
  id: ZoneId;
  index: number; // 1..6 for teleport hotkeys
  name: string;
  subtitle: string;
  center: Vec2XZ;
  triggerRadius: number;
  /** Safe respawn position (x, z); y is sampled or overridden if elevated (pier/boardwalk). */
  safePoint: Vec3XYZ;
  /** Optional fog barrier blocking entry from the previous chapter zone (zones 2..6). */
  barrier?: FogBarrierDef;
  /** Optional great lamp located in this zone. */
  lampId?: LampId;
  /** Map display color (hex string). */
  color: string;
}

export interface FogBarrierDef {
  id: string;
  zoneId: ZoneId;
  label: string;
  position: Vec3XYZ;
  yawRad: number;
  width: number;
  height: number;
  depth: number;
}

export interface ShortcutGateDef {
  id: ShortcutId;
  label: string;
  unlocksWithLamp: LampId;
  position: Vec3XYZ;
  yawRad: number;
  width: number;
  height: number;
  depth: number;
}

export interface BoundaryWallDef {
  id: string;
  style: 'dock-fence' | 'orchard-wall' | 'hedgerow' | 'marsh-barricade' | 'cliff-rocks';
  /** Wall polyline points in world (x, z). */
  points: [number, number][];
  /** Full thickness in meters (used identically for Rapier collider & visual). */
  thickness: number;
  /** Wall height above local terrain in meters (> 3 m prevents jumping over). */
  height: number;
}

export interface LampDef {
  id: LampId;
  zoneId: ZoneId;
  assetId: string;
  label: string;
  position: Vec3XYZ;
  height: number;
}

export interface StructureDef {
  id: string;
  assetId: string;
  zoneId: ZoneId;
  kind:
    | 'pier'
    | 'ferry'
    | 'rowboat'
    | 'well'
    | 'cottage'
    | 'bakery'
    | 'orchard-shed'
    | 'windmill'
    | 'windmill-crank'
    | 'chapel-ruins'
    | 'chapel-mirror'
    | 'lighthouse'
    | 'keeper-cottage'
    | 'boardwalk'
    | 'stepping-stone';
  position: Vec3XYZ;
  size: Vec3XYZ;
  yawRad: number;
  color: number;
  /** False for narrow/unstable surfaces like stepping stones so safe points ignore them. */
  safeSurface: boolean;
  /** Whether to generate primitive collision geometry decoupled from visuals. */
  solid: boolean;
}

export interface InstanceTransform {
  position: Vec3XYZ;
  rotationY: number;
  scale: number;
}

export interface InstancedClusterDef {
  id: string;
  assetId: string;
  kind: 'pine' | 'apple' | 'marsh-tree' | 'rock' | 'fence' | 'reed';
  collides: boolean;
  colliderRadius?: number;
  colliderHeight?: number;
  instances: InstanceTransform[];
}

export const ISLAND_WORLD_HALF_SIZE = 70;
export const ISLAND_GRID_SEGMENTS = 96;
export const WATER_LEVEL_Y = -0.35;
export const DEEP_WATER_RESPAWN_Y = -1.05; // > 0.70 m below water surface
export const FALL_RESPAWN_Y = -6.0;

/**
 * Main loop + return spine + 2 unlockable shortcuts.
 * Waypoints are spaced tightly so terrain grading keeps slopes gentle (<= 22 deg).
 */
export const ISLAND_PATHS: IslandPathDef[] = [
  {
    id: 'dock-to-village',
    label: 'Dock → Village',
    category: 'main',
    width: 3.0,
    gradeTerrain: true,
    waypoints: [
      { x: 0, z: 45.0, y: 0.7 },
      { x: 5.5, z: 42.5, y: 0.9 },
      { x: 10.5, z: 37.5, y: 1.2 },
      { x: 11.2, z: 31.5, y: 1.45 },
      { x: 6.5, z: 27.2, y: 1.6 },
      { x: 0, z: 25.0, y: 1.6 },
    ],
  },
  {
    id: 'village-to-orchard',
    label: 'Village → Orchard',
    category: 'main',
    width: 3.0,
    gradeTerrain: true,
    waypoints: [
      { x: -3.5, z: 24.5, y: 1.6 },
      { x: -12.0, z: 20.5, y: 1.65 },
      { x: -19.5, z: 14.0, y: 1.75 },
      { x: -27.0, z: 10.5, y: 1.85 },
      { x: -35.0, z: 8.5, y: 2.0 },
      { x: -39.0, z: 3.0, y: 2.6 },
      { x: -35.0, z: 0.0, y: 3.4 },
    ],
  },
  {
    id: 'orchard-to-marsh',
    label: 'Orchard → Marsh',
    category: 'main',
    width: 2.8,
    gradeTerrain: true,
    waypoints: [
      { x: -33.0, z: 2.0, y: 3.0 },
      { x: -38.5, z: 11.5, y: 1.9 },
      { x: -30.0, z: 17.5, y: 1.75 },
      { x: -18.5, z: 14.5, y: 1.7 },
      { x: -7.5, z: 12.2, y: 1.65 },
      { x: 4.0, z: 12.5, y: 1.6 },
      { x: 14.0, z: 11.0, y: 1.15 },
      { x: 19.5, z: 9.5, y: 0.65 },
    ],
  },
  {
    id: 'marsh-to-chapel',
    label: 'Marsh → Chapel',
    category: 'main',
    width: 2.6,
    gradeTerrain: true,
    waypoints: [
      { x: 35.5, z: -9.5, y: 0.65 },
      { x: 41.0, z: -13.5, y: 1.5 },
      { x: 42.0, z: -21.0, y: 2.8 },
      { x: 37.0, z: -26.5, y: 4.0 },
      { x: 28.0, z: -29.0, y: 4.8 },
    ],
  },
  {
    id: 'chapel-to-lighthouse',
    label: 'Chapel → Lighthouse',
    category: 'main',
    width: 2.8,
    gradeTerrain: true,
    waypoints: [
      { x: 22.0, z: -30.5, y: 4.7 },
      { x: 14.5, z: -32.0, y: 4.5 },
      { x: 6.0, z: -33.5, y: 4.9 },
      { x: -3.5, z: -32.5, y: 6.2 },
      { x: -12.5, z: -33.5, y: 7.6 },
      { x: -18.5, z: -38.5, y: 9.2 },
      { x: -17.5, z: -45.5, y: 10.6 },
      { x: -11.5, z: -47.5, y: 11.6 },
      { x: -5.0, z: -43.0, y: 12.0 },
    ],
  },
  {
    id: 'lighthouse-to-village',
    label: 'Lighthouse → Village (Loop Return)',
    category: 'loop-return',
    width: 2.6,
    gradeTerrain: true,
    waypoints: [
      { x: -5.0, z: -43.0, y: 12.0 },
      { x: -15.0, z: -39.5, y: 9.0 },
      { x: -20.5, z: -29.5, y: 6.2 },
      { x: -16.5, z: -18.0, y: 4.0 },
      { x: -14.0, z: -6.0, y: 2.4 },
      { x: -11.5, z: 6.5, y: 1.75 },
      { x: -6.5, z: 17.5, y: 1.65 },
      { x: 0.0, z: 25.0, y: 1.6 },
    ],
  },
  {
    id: 'shortcut-s1',
    label: 'Shortcut S1: Village ↔ Chapel Spine',
    category: 'shortcut',
    shortcutId: 'S1',
    width: 2.4,
    gradeTerrain: true,
    waypoints: [
      { x: 2.0, z: 19.0, y: 1.6 },
      { x: 7.0, z: 10.0, y: 1.55 },
      { x: 11.5, z: 0.0, y: 1.8 },
      { x: 13.5, z: -11.0, y: 2.8 },
      { x: 17.5, z: -20.5, y: 4.1 },
      { x: 23.0, z: -26.0, y: 4.6 },
    ],
  },
  {
    id: 'shortcut-s2',
    label: 'Shortcut S2: Orchard ↔ Lighthouse',
    category: 'shortcut',
    shortcutId: 'S2',
    width: 2.4,
    gradeTerrain: true,
    waypoints: [
      { x: -28.0, z: -9.5, y: 3.1 },
      { x: -23.5, z: -18.5, y: 4.8 },
      { x: -19.5, z: -26.5, y: 6.4 },
      { x: -15.0, z: -33.5, y: 7.8 },
    ],
  },
];

export const ISLAND_ZONES: ZoneDef[] = [
  {
    id: 'dock',
    index: 1,
    name: 'Harbour Dock',
    subtitle: 'The darkened harbour',
    center: { x: 0, z: 50 },
    triggerRadius: 11,
    safePoint: { x: 0, y: 0.72, z: 52 },
    color: '#6da3c7',
  },
  {
    id: 'village',
    index: 2,
    name: 'Village Square',
    subtitle: 'Aangan Lamp',
    center: { x: 0, z: 25 },
    triggerRadius: 14,
    safePoint: { x: 2.5, y: 1.65, z: 27.5 },
    lampId: 'L1',
    barrier: {
      id: 'B2',
      zoneId: 'village',
      label: 'Village Gate',
      position: { x: 10.6, y: 2.8, z: 34.8 },
      yawRad: -0.22,
      width: 5.5,
      height: 4.0,
      depth: 0.6,
    },
    color: '#d9a459',
  },
  {
    id: 'orchard',
    index: 3,
    name: 'Orchard & Windmill',
    subtitle: 'Bagicha Lamp',
    center: { x: -35, z: 0 },
    triggerRadius: 17,
    safePoint: { x: -29.5, y: 2.05, z: 8.5 },
    lampId: 'L2',
    barrier: {
      id: 'B3',
      zoneId: 'orchard',
      label: 'Orchard Fog Barrier',
      position: { x: -15.6, y: 3.1, z: 17.4 },
      yawRad: -0.78,
      width: 5.5,
      height: 4.0,
      depth: 0.6,
    },
    color: '#7ab06c',
  },
  {
    id: 'marsh',
    index: 4,
    name: 'Sagar Taal Marsh',
    subtitle: 'Taal Lamp',
    center: { x: 35, z: 5 },
    triggerRadius: 18,
    safePoint: { x: 18.6, y: 0.78, z: 9.7 },
    lampId: 'L3',
    barrier: {
      id: 'B4',
      zoneId: 'marsh',
      label: 'Marsh Fog Barrier',
      position: { x: 14.8, y: 2.6, z: 10.4 },
      yawRad: Math.PI * 0.5,
      width: 5.5,
      height: 4.0,
      depth: 0.6,
    },
    color: '#5a9488',
  },
  {
    id: 'chapel',
    index: 5,
    name: 'Aastha Chapel Ruins',
    subtitle: 'Aastha Lamp',
    center: { x: 28, z: -30 },
    triggerRadius: 15,
    safePoint: { x: 26.2, y: 4.88, z: -18.6 },
    lampId: 'L4',
    barrier: {
      id: 'B5',
      zoneId: 'chapel',
      label: 'Chapel Fog Barrier',
      position: { x: 38.2, y: 2.6, z: -11.5 },
      yawRad: -0.92,
      width: 5.5,
      height: 4.0,
      depth: 0.6,
    },
    color: '#9b8bb8',
  },
  {
    id: 'lighthouse',
    index: 6,
    name: 'Lighthouse Hill',
    subtitle: 'Usha Lamp',
    center: { x: -5, z: -45 },
    triggerRadius: 13,
    safePoint: { x: -4.8, y: 12.08, z: -40.8 },
    lampId: 'L5',
    barrier: {
      id: 'B6',
      zoneId: 'lighthouse',
      label: 'Lighthouse Fog Barrier',
      position: { x: 6.2, y: 6.5, z: -33.4 },
      yawRad: Math.PI * 0.45,
      width: 5.5,
      height: 4.2,
      depth: 0.6,
    },
    color: '#e6c173',
  },
];

export const ISLAND_SHORTCUT_GATES: ShortcutGateDef[] = [
  {
    id: 'S1',
    label: 'Spine Gate (S1)',
    unlocksWithLamp: 'L3',
    position: { x: 9.2, y: 2.9, z: 5.0 },
    yawRad: 0.45,
    width: 4.6,
    height: 3.4,
    depth: 0.55,
  },
  {
    id: 'S2',
    label: 'Cliffside Gate (S2)',
    unlocksWithLamp: 'L4',
    position: { x: -23.0, y: 6.1, z: -19.5 },
    yawRad: 0.55,
    width: 4.6,
    height: 3.4,
    depth: 0.55,
  },
];

/**
 * Returns exact world-space (x, z) coordinates of a fog barrier or shortcut gate's left/right piers.
 * Used to anchor continuous natural boundary walls with zero drift from gate positions.
 */
export function getGateEndpoints(gate: {
  position: Vec3XYZ;
  yawRad: number;
  width: number;
}): { left: [number, number]; right: [number, number] } {
  const hw = gate.width * 0.5;
  const cx = Math.cos(gate.yawRad);
  const sx = Math.sin(gate.yawRad);
  return {
    left: [gate.position.x - hw * cx, gate.position.z + hw * sx],
    right: [gate.position.x + hw * cx, gate.position.z - hw * sx],
  };
}

function buildIslandBoundaryWalls(): BoundaryWallDef[] {
  const b2 = ISLAND_ZONES.find((z) => z.id === 'village')?.barrier;
  const b3 = ISLAND_ZONES.find((z) => z.id === 'orchard')?.barrier;
  const b4 = ISLAND_ZONES.find((z) => z.id === 'marsh')?.barrier;
  const b5 = ISLAND_ZONES.find((z) => z.id === 'chapel')?.barrier;
  const b6 = ISLAND_ZONES.find((z) => z.id === 'lighthouse')?.barrier;
  const s1 = ISLAND_SHORTCUT_GATES.find((g) => g.id === 'S1');
  const s2 = ISLAND_SHORTCUT_GATES.find((g) => g.id === 'S2');
  if (!b2 || !b3 || !b4 || !b5 || !b6 || !s1 || !s2) return [];

  const B2 = getGateEndpoints(b2);
  const B3 = getGateEndpoints(b3);
  const B4 = getGateEndpoints(b4);
  const B5 = getGateEndpoints(b5);
  const B6 = getGateEndpoints(b6);
  const S1 = getGateEndpoints(s1);
  const S2 = getGateEndpoints(s2);

  return [
    // 1) Dock <-> Village harbor line (low wooden rail fence + curb in front of cottages, rocks on flanks)
    {
      id: 'wall-dock-west',
      style: 'dock-fence',
      thickness: 1.8,
      height: 1.85,
      points: [[-58, 37], [-32, 37], [-12, 37.5], [3.5, 37.6], [6.8, 35.8], B2.left],
    },
    {
      id: 'wall-dock-east',
      style: 'dock-fence',
      thickness: 1.8,
      height: 1.85,
      points: [B2.right, [24, 34.5], [42, 32], [60, 30]],
    },

    // 2) Village <-> Orchard & Marsh-approach corridor (dry-stone orchard walls + wooden gates)
    {
      id: 'wall-village-orchard-west',
      style: 'orchard-wall',
      thickness: 1.6,
      height: 1.9,
      points: [[-60, 23], [-42, 22.5], [-28, 22.5], [-21.5, 19.8], B3.left],
    },
    {
      id: 'wall-village-orchard-east',
      style: 'hedgerow',
      thickness: 1.6,
      height: 1.95,
      points: [B3.right, [-9.5, 16.5], [-1.0, 16.2], [9.5, 16.0], [14.8, 14.5], B4.left],
    },
    // East edge of Village sealing directly to Dock east wall
    {
      id: 'wall-village-east',
      style: 'hedgerow',
      thickness: 1.8,
      height: 1.95,
      points: [B4.left, [17.8, 19.5], [20.5, 27], [24, 34.5]],
    },

    // 3) Orchard corridor <-> Marsh (B4) and Village/Orchard <-> Chapel Spine (S1)
    {
      id: 'wall-b4-to-s1',
      style: 'orchard-wall',
      thickness: 1.7,
      height: 1.9,
      points: [B4.right, [14.2, 5.4], S1.right],
    },
    {
      id: 'wall-s1-to-pond',
      style: 'orchard-wall',
      thickness: 1.7,
      height: 1.9,
      points: [S1.left, [5.8, 1.5], [4.5, -2.5]],
    },

    // 4) Marsh <-> Chapel (anchored to B5 piers — boulders, driftwood stakes & reeds)
    {
      id: 'wall-b5-west',
      style: 'marsh-barricade',
      thickness: 1.8,
      height: 1.9,
      points: [B5.left, [29, -14.2], [19, -11.8], [10.5, -8.0], [4.5, -2.5]],
    },
    {
      id: 'wall-b5-east',
      style: 'marsh-barricade',
      thickness: 1.8,
      height: 1.9,
      points: [B5.right, [47, -11], [62, -13]],
    },

    // 5) Chapel <-> Lighthouse (natural stacked coastal cliff boulders)
    {
      id: 'wall-b6-north',
      style: 'cliff-rocks',
      thickness: 1.9,
      height: 2.5,
      points: [B6.right, [6.2, -46], [5.5, -62]],
    },
    {
      id: 'wall-b6-south',
      style: 'cliff-rocks',
      thickness: 1.9,
      height: 2.4,
      points: [B6.left, [4.8, -20], [4.5, -8], [4.5, -2.5]],
    },

    // 6) Orchard <-> Lighthouse cliffside shortcut (natural stacked cliff boulders)
    {
      id: 'wall-s2-west',
      style: 'cliff-rocks',
      thickness: 1.9,
      height: 2.4,
      points: [S2.left, [-35, -17.5], [-58, -15]],
    },
    {
      id: 'wall-s2-east',
      style: 'cliff-rocks',
      thickness: 1.9,
      height: 2.4,
      points: [S2.right, [-12, -16], [-5.5, -10], [-3.8, -2.5]],
    },

    // 7) Submerged pond boulder reef preventing shallow-water wading bypass between east & west banks
    {
      id: 'wall-pond-seam',
      style: 'marsh-barricade',
      thickness: 1.8,
      height: 1.85,
      points: [[-3.8, -2.5], [1.5, -3.5], [4.5, -2.5]],
    },
  ];
}

export const ISLAND_BOUNDARY_WALLS: BoundaryWallDef[] = buildIslandBoundaryWalls();

export const ISLAND_LAMPS: LampDef[] = [
  {
    id: 'L1',
    zoneId: 'village',
    assetId: 'LAMP_L1_VILLAGE',
    label: 'Aangan Lamp (L1)',
    position: { x: 3.5, y: 1.6, z: 22.8 },
    height: 3.8,
  },
  {
    id: 'L2',
    zoneId: 'orchard',
    assetId: 'LAMP_L2_ORCHARD',
    label: 'Bagicha Lamp (L2)',
    position: { x: -28.4, y: 1.8, z: 5.6 },
    height: 3.8,
  },
  {
    id: 'L3',
    zoneId: 'marsh',
    assetId: 'LAMP_L3_MARSH',
    label: 'Taal Lamp (L3)',
    position: { x: 35.2, y: 0.6, z: 4.8 },
    height: 3.6,
  },
  {
    id: 'L4',
    zoneId: 'chapel',
    assetId: 'LAMP_L4_CHAPEL',
    label: 'Aastha Lamp (L4)',
    position: { x: 31.2, y: 4.8, z: -21.2 },
    height: 4.0,
  },
  {
    id: 'L5',
    zoneId: 'lighthouse',
    assetId: 'LAMP_L5_LIGHTHOUSE',
    label: 'Usha Lamp (L5)',
    position: { x: -8.6, y: 12.0, z: -41.6 },
    height: 4.0,
  },
];

// -----------------------------------------------------------------------------
// Terrain height math (shared identically by Three.js mesh & Rapier trimesh)
// -----------------------------------------------------------------------------

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distToSegmentWithT(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-8) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function gaussianBump(x: number, z: number, cx: number, cz: number, radius: number): number {
  const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
  return Math.exp(-dSq / (2 * radius * radius));
}

function plateauHeight(
  x: number,
  z: number,
  cx: number,
  cz: number,
  innerRadius: number,
  outerRadius: number,
): number {
  const d = Math.hypot(x - cx, z - cz);
  return 1 - smoothstep(innerRadius, outerRadius, d);
}

/** Deterministic smooth 2D value noise for organic rolling hills & craggy bluffs. */
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number): number {
  const n1 = valueNoise2D(x, z) * 2 - 1;
  const n2 = valueNoise2D(x * 2.13 + 7.4, z * 2.13 - 3.1) * 2 - 1;
  const n3 = valueNoise2D(x * 4.21 - 2.3, z * 4.21 + 5.7) * 2 - 1;
  return n1 * 0.58 + n2 * 0.28 + n3 * 0.14;
}

/**
 * Returns the exact coastal radius along any compass angle from island center.
 * Used identically for terrain height, sea-cliff placement, and shoreline foam.
 */
export function sampleCoastRadius(angle: number): number {
  return (
    55.0 +
    4.0 * Math.sin(angle * 3 + 0.55) +
    2.6 * Math.cos(angle * 5 - 0.85) +
    1.5 * Math.sin(angle * 7 + 1.1)
  );
}

/**
 * Computes the deterministic terrain elevation at any world (x, z) point.
 * Used identically for visual geometry, physics trimesh, asset placement, dressing, and unit tests.
 */
export function sampleIslandHeight(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const coastRadius = sampleCoastRadius(angle);
  const distCenter = Math.hypot(x, z);

  // Steep faceted coastal bluff drop-off plunging cleanly below sea level
  // (gentle sandy coves strictly around the southern Dock harbor & eastern Marsh beach)
  const dockCoveAngle = Math.exp(-Math.pow(angle - Math.PI * 0.5, 2) / 0.22);
  const marshShoreAngle = Math.exp(-Math.pow(angle - 0.08, 2) / 0.16);
  const cliffSharpness = Math.max(0.32, 1.0 - 0.55 * Math.max(dockCoveAngle, marshShoreAngle));
  const dropStart = coastRadius - 7.5 * (1.25 - cliffSharpness * 0.65);
  const dropEnd = coastRadius + 3.2 * (1.3 - cliffSharpness * 0.5);
  const landMask = 1 - smoothstep(dropStart, dropEnd, distCenter);

  // Rolling interior meadow & headland undulations (never dead flat!)
  const interiorMask = smoothstep(0.15, 0.72, landMask);
  const rollingHills = fbm2D(x * 0.055, z * 0.055) * 1.45 * interiorMask;
  const microFacet = fbm2D(x * 0.16 + 11.2, z * 0.16 - 4.8) * 0.34 * interiorMask;
  let h = -3.8 + 5.95 * landMask + rollingHills + microFacet;

  // Dramatic outer headland ridges framing the island silhouette
  h += 3.2 * gaussianBump(x, z, -44, -26, 7.8); // NW rocky bluff behind Windmill
  h += 2.6 * gaussianBump(x, z, 44, -21, 7.2); // NE bluff behind Chapel
  h += 2.2 * gaussianBump(x, z, -24, 34, 8.2); // SW grassy headland
  h += 1.9 * gaussianBump(x, z, 22, 30, 7.0); // SE bluff above Dock cove
  h += 1.4 * gaussianBump(x, z, -8, -16, 7.5); // Central pine ridge overlooking pond

  // Village Square plateau (+1.6 m, wide enough to seat all 3 cottages & bakery completely flat)
  const villageFlat = plateauHeight(x, z, 0, 26.5, 13.5, 20.5);
  h = h * (1 - villageFlat) + 1.6 * villageFlat;

  // Dock southern cove cut (shallow beach leading out to pier)
  const dockCove = plateauHeight(x, z, 0, 50, 7.2, 13.5);
  h = h * (1 - dockCove) + -1.25 * dockCove;

  // Orchard terrace (+1.8 m with subtle grassy swell outside tree trunks)
  const orchardFlat = plateauHeight(x, z, -35, 2, 12.0, 20.5);
  const orchardSwell = fbm2D(x * 0.11, z * 0.11) * 0.2 * (1 - plateauHeight(x, z, -35, 2, 4, 10));
  h = h * (1 - orchardFlat) + (1.8 + orchardSwell) * orchardFlat;

  // Windmill rocky knoll (+4.6 m wide flat pad covering windmill + hand crank!)
  const millRise = plateauHeight(x, z, -38.0, -3.2, 6.2, 11.8);
  if (millRise > 0.001) {
    h = h * (1 - millRise) + 4.6 * millRise;
  }

  // Marsh basin (-1.35 m deep water pockets framed by sculpted mossy banks)
  const marshBasin = plateauHeight(x, z, 34.5, 2.5, 10.5, 17.5);
  if (marshBasin > 0.001) {
    const pocket = -1.35 + 0.52 * Math.sin(x * 0.34) * Math.cos(z * 0.32);
    h = h * (1 - marshBasin) + pocket * marshBasin;
  }

  // Central scenic pond (-1.25 m tucked inside grassy banks)
  const pond = plateauHeight(x, z, 1.5, -4.5, 4.8, 9.2);
  h = h * (1 - pond) + -1.25 * pond;

  // Chapel ruins raised stone cliff terrace (+4.8 m flat courtyard covering ruins, 3 mirrors & L4!)
  const chapelPlateau = plateauHeight(x, z, 28, -29.0, 11.8, 18.2);
  h = h * (1 - chapelPlateau) + 4.8 * chapelPlateau;

  // Lighthouse Hill (+12.0 m dramatic sea-stack crag with wide flat summit!)
  const lhPlateau = plateauHeight(x, z, -5, -45, 9.6, 19.2);
  h = h * (1 - lhPlateau) + 12.0 * lhPlateau;
  // Angular cliff ribs strictly OUTSIDE the walkable summit rim (never poking into tower/fences!)
  const lhCliffDist = Math.hypot(x + 5, z + 45);
  if (lhCliffDist > 11.4 && distCenter > 47) {
    const lhCliffFace = plateauHeight(x, z, -9.5, -54.5, 3.0, 9.5);
    if (lhCliffFace > 0.001) {
      const rib = Math.max(0, fbm2D(x * 0.25, z * 0.25)) * 1.4;
      h += rib * lhCliffFace;
    }
  }

  // Smoothly grade main paths, return spine, and shortcuts onto their exact splines.
  for (const path of ISLAND_PATHS) {
    if (!path.gradeTerrain) continue;
    let bestDist = Number.POSITIVE_INFINITY;
    let bestY = h;
    for (let i = 0; i < path.waypoints.length - 1; i += 1) {
      const a = path.waypoints[i];
      const b = path.waypoints[i + 1];
      if (!a || !b) continue;
      const { dist, t } = distToSegmentWithT(x, z, a.x, a.z, b.x, b.z);
      if (dist < bestDist) {
        bestDist = dist;
        bestY = a.y + (b.y - a.y) * t;
      }
    }
    const halfW = path.width * 0.5 + 0.65;
    const blend = 1 - smoothstep(halfW, halfW + 2.35, bestDist);
    if (blend > 0.001) {
      h = h * (1 - blend) + bestY * blend;
    }
  }

  // Final stamp of dead-flat building pads AFTER path blending so hero structures,
  // lamps, mirrors, and cranks NEVER overhang or float above sloped ground!
  const wmPad = plateauHeight(x, z, -38.0, -3.2, 5.2, 8.2);
  if (wmPad > 0.001) h = h * (1 - wmPad) + 4.6 * wmPad;

  const lhPad = plateauHeight(x, z, -5.0, -45.0, 8.4, 11.4);
  if (lhPad > 0.001) h = h * (1 - lhPad) + 12.0 * lhPad;

  const chapelPad = plateauHeight(x, z, 28.0, -28.6, 8.6, 11.6);
  if (chapelPad > 0.001) h = h * (1 - chapelPad) + 4.8 * chapelPad;

  const shedPad = plateauHeight(x, z, -24.5, -2.0, 3.0, 5.2);
  if (shedPad > 0.001) h = h * (1 - shedPad) + 1.85 * shedPad;

  const cottage2Pad = plateauHeight(x, z, -7.5, 32.0, 4.0, 6.2);
  if (cottage2Pad > 0.001) h = h * (1 - cottage2Pad) + 1.6 * cottage2Pad;

  const cottage3Pad = plateauHeight(x, z, 5.0, 33.8, 3.8, 6.0);
  if (cottage3Pad > 0.001) h = h * (1 - cottage3Pad) + 1.6 * cottage3Pad;

  return h;
}

/**
 * Returns true if (x, z) lies close to any graded path center (used for path coloring
 * and ensuring trees/rocks never spawn on walkable roads).
 */
export function distanceToNearestPath(x: number, z: number): number {
  let bestDist = Number.POSITIVE_INFINITY;
  for (const path of ISLAND_PATHS) {
    for (let i = 0; i < path.waypoints.length - 1; i += 1) {
      const a = path.waypoints[i];
      const b = path.waypoints[i + 1];
      if (!a || !b) continue;
      const { dist } = distToSegmentWithT(x, z, a.x, a.z, b.x, b.z);
      if (dist < bestDist) bestDist = dist;
    }
  }
  return bestDist;
}

// -----------------------------------------------------------------------------
// Static greybox structures & buildings (decoupled footprints + colliders)
// -----------------------------------------------------------------------------

export const BOARDWALK_POINTS: Vec2XZ[] = [
  { x: 19.5, z: 9.5 },
  { x: 24.0, z: 9.0 },
  { x: 28.5, z: 7.2 },
  { x: 32.2, z: 5.5 },
  { x: 35.0, z: 4.5 }, // Marsh L3 island hub
  { x: 36.2, z: 1.0 },
  { x: 33.8, z: -2.8 },
  { x: 33.8, z: -6.5 },
  { x: 35.5, z: -9.5 },
];

export const STEPPING_STONES: Vec2XZ[] = [
  { x: 38.2, z: 7.2 },
  { x: 40.2, z: 5.2 },
  { x: 40.6, z: 2.6 },
  { x: 39.2, z: 0.2 },
  { x: 37.8, z: -2.0 },
  { x: 37.0, z: -4.6 },
  { x: 36.6, z: -7.2 },
];

export const ISLAND_STRUCTURES: StructureDef[] = [
  // Zone 1: Dock
  {
    id: 'dock-pier-main',
    assetId: 'STRUCT_PIER',
    zoneId: 'dock',
    kind: 'pier',
    position: { x: 0, y: 0.4, z: 51.0 },
    size: { x: 3.4, y: 0.3, z: 14.0 },
    yawRad: 0,
    color: 0x8f6b47,
    safeSurface: true,
    solid: true,
  },
  {
    id: 'dock-pier-spur-west',
    assetId: 'STRUCT_PIER',
    zoneId: 'dock',
    kind: 'pier',
    position: { x: -3.2, y: 0.4, z: 52.5 },
    size: { x: 3.2, y: 0.3, z: 2.8 },
    yawRad: 0,
    color: 0x8f6b47,
    safeSurface: true,
    solid: true,
  },
  {
    id: 'dock-ferry',
    assetId: 'PROP_ROWBOAT',
    zoneId: 'dock',
    kind: 'ferry',
    position: { x: 3.8, y: 0.0, z: 54.0 },
    size: { x: 2.4, y: 1.0, z: 6.2 },
    yawRad: 0.06,
    color: 0x45637c,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'dock-rowboat',
    assetId: 'PROP_ROWBOAT',
    zoneId: 'dock',
    kind: 'rowboat',
    position: { x: -3.8, y: -0.05, z: 55.6 },
    size: { x: 1.9, y: 1.35, z: 3.7 },
    yawRad: -0.25,
    color: 0x5c7c94,
    safeSurface: false,
    solid: true,
  },

  // Zone 2: Village Square
  {
    id: 'village-well',
    assetId: 'PROP_SET_VILLAGE',
    zoneId: 'village',
    kind: 'well',
    position: { x: 0, y: 1.6, z: 25.0 },
    size: { x: 2.1, y: 2.6, z: 2.1 },
    yawRad: 0,
    color: 0x7e8388,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'village-bakery',
    assetId: 'BLD_BAKERY',
    zoneId: 'village',
    kind: 'bakery',
    position: { x: 9.8, y: 1.6, z: 22.0 },
    size: { x: 6.8, y: 5.8, z: 6.5 },
    yawRad: -Math.PI * 0.5,
    color: 0xc27b5b,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'village-cottage-1',
    assetId: 'BLD_COTTAGE',
    zoneId: 'village',
    kind: 'cottage',
    position: { x: -9.8, y: 1.6, z: 23.0 },
    size: { x: 5.8, y: 5.5, z: 6.2 },
    yawRad: Math.PI * 0.5,
    color: 0x6b7f91,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'village-cottage-2',
    assetId: 'BLD_COTTAGE',
    zoneId: 'village',
    kind: 'cottage',
    position: { x: -7.5, y: 1.6, z: 32.0 },
    size: { x: 5.6, y: 5.2, z: 6.0 },
    yawRad: Math.PI * 0.35,
    color: 0x73848e,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'village-cottage-3',
    assetId: 'BLD_COTTAGE',
    zoneId: 'village',
    kind: 'cottage',
    position: { x: 5.0, y: 1.6, z: 33.8 },
    size: { x: 5.4, y: 5.0, z: 5.6 },
    yawRad: -Math.PI * 0.25,
    color: 0x877b70,
    safeSurface: false,
    solid: true,
  },

  // Zone 3: Orchard & Windmill
  {
    id: 'orchard-windmill',
    assetId: 'BLD_WINDMILL',
    zoneId: 'orchard',
    kind: 'windmill',
    position: { x: -38.5, y: 4.6, z: -3.5 },
    size: { x: 5.8, y: 10.5, z: 5.8 },
    yawRad: 0.4,
    color: 0xb09f89,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'orchard-crank',
    assetId: 'PROP_WINDMILL_CRANK',
    zoneId: 'orchard',
    kind: 'windmill-crank',
    position: { x: -34.8, y: 4.6, z: -1.6 },
    size: { x: 1.3, y: 1.4, z: 1.0 },
    yawRad: 0.5,
    color: 0x5c646c,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'orchard-shed',
    assetId: 'BLD_ORCHARD_SHED',
    zoneId: 'orchard',
    kind: 'orchard-shed',
    position: { x: -24.5, y: 1.85, z: -2.0 },
    size: { x: 4.2, y: 3.4, z: 3.6 },
    yawRad: -0.2,
    color: 0x8a6d4e,
    safeSurface: false,
    solid: true,
  },

  // Zone 4: Marsh Hub Deck (L3 stands on solid center platform)
  {
    id: 'marsh-hub-deck',
    assetId: 'STRUCT_FOOTBRIDGE',
    zoneId: 'marsh',
    kind: 'boardwalk',
    position: { x: 35.0, y: 0.3, z: 4.8 },
    size: { x: 4.8, y: 0.3, z: 4.8 },
    yawRad: 0,
    color: 0x7b634a,
    safeSurface: true,
    solid: true,
  },

  // Zone 5: Chapel Ruins, interior Sanctuary Mirror (M0) & 3 Rotating Courtyard Mirrors (M1..M3)
  {
    id: 'chapel-ruins',
    assetId: 'BLD_CHAPEL_RUINS',
    zoneId: 'chapel',
    kind: 'chapel-ruins',
    position: { x: 28.0, y: 4.8, z: -31.0 },
    size: { x: 9.2, y: 8.2, z: 11.5 },
    yawRad: 0,
    color: 0x9b9a94,
    safeSurface: false,
    solid: true,
  },
  {
    // Fixed Sanctuary Mirror inside the roofless ruin nave: catches moonlight/sunlight and beams straight out the arch to M1.
    id: 'chapel-mirror-0',
    assetId: 'PROP_CHAPEL_MIRROR',
    zoneId: 'chapel',
    kind: 'chapel-mirror',
    position: { x: 28.0, y: 5.08, z: -29.8 },
    size: { x: 1.2, y: 2.0, z: 1.2 },
    yawRad: 0.283,
    color: 0xd9e8f5,
    safeSurface: false,
    solid: true,
  },
  {
    // Courtyard M1 (straight south of Gothic doorway): catches beam from M0, reflects west to M2 at solved angle 0.
    id: 'chapel-mirror-1',
    assetId: 'PROP_CHAPEL_MIRROR',
    zoneId: 'chapel',
    kind: 'chapel-mirror',
    position: { x: 28.0, y: 4.8, z: -20.4 },
    size: { x: 1.2, y: 2.0, z: 1.2 },
    yawRad: -2.61,
    color: 0xc2a25a,
    safeSurface: false,
    solid: true,
  },
  {
    // Courtyard M2 (west): catches beam from M1, reflects east across courtyard behind L4 to M3 at solved angle 0.
    id: 'chapel-mirror-2',
    assetId: 'PROP_CHAPEL_MIRROR',
    zoneId: 'chapel',
    kind: 'chapel-mirror',
    position: { x: 22.6, y: 4.8, z: -23.4 },
    size: { x: 1.2, y: 2.0, z: 1.2 },
    yawRad: 1.308,
    color: 0xc2a25a,
    safeSurface: false,
    solid: true,
  },
  {
    // Courtyard M3 (east): catches beam from M2, reflects straight into L4 glass lantern core at solved angle 0.
    id: 'chapel-mirror-3',
    assetId: 'PROP_CHAPEL_MIRROR',
    zoneId: 'chapel',
    kind: 'chapel-mirror',
    position: { x: 33.0, y: 4.8, z: -23.2 },
    size: { x: 1.2, y: 2.0, z: 1.2 },
    yawRad: -1.161,
    color: 0xc2a25a,
    safeSurface: false,
    solid: true,
  },

  // Zone 6: Lighthouse Hill (+12 m plateau + 16 m tower -> 28 m peak!)
  {
    id: 'lighthouse-tower',
    assetId: 'BLD_LIGHTHOUSE',
    zoneId: 'lighthouse',
    kind: 'lighthouse',
    position: { x: -6.2, y: 12.0, z: -47.2 },
    size: { x: 5.0, y: 16.0, z: 5.0 },
    yawRad: 0,
    color: 0xded9cf,
    safeSurface: false,
    solid: true,
  },
  {
    id: 'lighthouse-keeper-cottage',
    assetId: 'BLD_KEEPER_COTTAGE',
    zoneId: 'lighthouse',
    kind: 'keeper-cottage',
    position: { x: -0.3, y: 12.0, z: -45.2 },
    size: { x: 4.2, y: 4.4, z: 4.8 },
    yawRad: 0.15,
    color: 0x9aa6ab,
    safeSurface: false,
    solid: true,
  },
];

// Deterministic PRNG for reproducible scatter across runs and tests.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isNearStructure(x: number, z: number, margin: number): boolean {
  for (const s of ISLAND_STRUCTURES) {
    const r = Math.max(s.size.x, s.size.z) * 0.5 + margin;
    if (Math.hypot(x - s.position.x, z - s.position.z) < r) {
      return true;
    }
  }
  return false;
}

export function buildInstancedClusters(): InstancedClusterDef[] {
  const rng = mulberry32(20261226);

  // Orchard apple tree rows (neat recognizable grid).
  const appleInstances: InstanceTransform[] = [];
  const appleCoords: [number, number][] = [
    [-44, 10],
    [-39, 10],
    [-34, 10],
    [-29, 10],
    [-44, 15],
    [-39, 15],
    [-34, 15],
    [-29, 15],
    [-44, 4],
    [-25, 4.5],
    [-44, -12],
    [-37, -13],
    [-31, -13],
  ];
  for (const [x, z] of appleCoords) {
    if (distanceToNearestPath(x, z) < 2.2) continue;
    appleInstances.push({
      position: { x, y: sampleIslandHeight(x, z), z },
      rotationY: rng() * Math.PI * 2,
      scale: 0.9 + rng() * 0.25,
    });
  }

  // Marsh dead trees framing the eastern wetland perimeter.
  const marshTreeInstances: InstanceTransform[] = [];
  const marshCandidates: [number, number][] = [
    [22, 16],
    [29, 16],
    [40, 14],
    [45, 9],
    [46, 1],
    [45, -5],
    [41, -10],
    [24, -4],
    [21, 2],
    [27, -12],
  ];
  for (const [x, z] of marshCandidates) {
    if (distanceToNearestPath(x, z) < 2.4) continue;
    marshTreeInstances.push({
      position: { x, y: Math.max(-0.4, sampleIslandHeight(x, z)), z },
      rotationY: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.35,
    });
  }

  // Marsh reeds/tufts around pond & marsh edges (budget-tuned for <300k total tris).
  const reedInstances: InstanceTransform[] = [];
  for (let i = 0; i < 20; i += 1) {
    const a = rng() * Math.PI * 2;
    const isPond = i < 7;
    const cx = isPond ? 1.5 : 35;
    const cz = isPond ? -4.5 : 3.5;
    const rad = isPond ? 4.8 + rng() * 3.0 : 8.5 + rng() * 7.5;
    const x = cx + Math.cos(a) * rad;
    const z = cz + Math.sin(a) * rad;
    const y = sampleIslandHeight(x, z);
    if (y < -0.9 || y > 1.2) continue;
    if (distanceToNearestPath(x, z) < 2.0) continue;
    reedInstances.push({
      position: { x, y, z },
      rotationY: rng() * Math.PI * 2,
      scale: 0.8 + rng() * 0.5,
    });
  }

  // Natural perimeter pines (framing boundaries without invisible walls).
  const pineInstances: InstanceTransform[] = [];
  for (let i = 0; i < 42; i += 1) {
    const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const r = 39 + rng() * 14;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = sampleIslandHeight(x, z);
    if (y < 0.4) continue;
    if (distanceToNearestPath(x, z) < 3.2) continue;
    if (isNearStructure(x, z, 3.6)) continue;
    // Keep marsh zone clear of pines so marsh keeps its spooky dead-tree identity.
    if (Math.hypot(x - 35, z - 5) < 16) continue;
    // Keep southern dock sightline open.
    if (z > 32 && Math.abs(x) < 14) continue;

    pineInstances.push({
      position: { x, y, z },
      rotationY: rng() * Math.PI * 2,
      scale: 0.85 + rng() * 0.55,
    });
  }

  // Scattered cliff & shoreline boulders (natural boundaries + landmark framing).
  const rockInstances: InstanceTransform[] = [];
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.05;
    const r = 46 + rng() * 12;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.abs(x) < 8 && z > 42) continue; // Keep dock harbor open.
    if (distanceToNearestPath(x, z) < 3.5) continue;
    const y = sampleIslandHeight(x, z);
    if (y < -1.8) continue;
    rockInstances.push({
      position: { x, y: y - 0.25, z },
      rotationY: rng() * Math.PI * 2,
      scale: 0.9 + rng() * 1.4,
    });
  }

  // Wooden guard fences on flat Lighthouse summit rim (never floating off slopes or crossing trails!)
  const fenceInstances: InstanceTransform[] = [];
  const lhRadius = 8.4;
  const lhSegments = 14;
  for (let i = 0; i < lhSegments; i += 1) {
    const a = (i / lhSegments) * Math.PI * 2;
    const x = -5 + Math.cos(a) * lhRadius;
    const z = -45 + Math.sin(a) * lhRadius;
    const rotY = -a + Math.PI * 0.5;
    if (distanceToNearestPath(x, z) < 2.6) continue;
    const cy = sampleIslandHeight(x, z);
    const dx = Math.cos(rotY) * 1.15;
    const dz = -Math.sin(rotY) * 1.15;
    const hA = sampleIslandHeight(x - dx, z - dz);
    const hB = sampleIslandHeight(x + dx, z + dz);
    if (Math.abs(hA - hB) > 0.2 || Math.abs(cy - 12.0) > 0.25) continue;
    fenceInstances.push({
      position: { x, y: Math.min(cy, hA, hB) - 0.06, z },
      rotationY: rotY,
      scale: 1,
    });
  }

  return [
    {
      id: 'inst-apple-trees',
      assetId: 'NAT_TREE_APPLE',
      kind: 'apple',
      collides: true,
      colliderRadius: 0.45,
      colliderHeight: 4.5,
      instances: appleInstances,
    },
    {
      id: 'inst-marsh-trees',
      assetId: 'NAT_TREE_MARSH',
      kind: 'marsh-tree',
      collides: true,
      colliderRadius: 0.5,
      colliderHeight: 5.5,
      instances: marshTreeInstances,
    },
    {
      id: 'inst-pines',
      assetId: 'NAT_TREE_PINE',
      kind: 'pine',
      collides: true,
      colliderRadius: 0.55,
      colliderHeight: 6.5,
      instances: pineInstances,
    },
    {
      id: 'inst-rocks',
      assetId: 'NAT_ROCK_SET',
      kind: 'rock',
      collides: true,
      colliderRadius: 1.4,
      colliderHeight: 2.2,
      instances: rockInstances,
    },
    {
      id: 'inst-reeds',
      assetId: 'NAT_FOLIAGE_MARSH',
      kind: 'reed',
      collides: false,
      instances: reedInstances,
    },
    {
      id: 'inst-fences',
      assetId: 'PROP_SET_VILLAGE',
      kind: 'fence',
      collides: true,
      colliderRadius: 0.85,
      colliderHeight: 1.1,
      instances: fenceInstances,
    },
  ];
}

/**
 * Computes approximate length of a polyline path in meters.
 */
export function computePathLength(waypoints: PathWaypoint[]): number {
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (!a || !b) continue;
    total += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return total;
}

/**
 * Returns the maximum slope angle (degrees) across all segments of a path.
 */
export function computeMaxPathSlopeDeg(waypoints: PathWaypoint[]): number {
  let maxDeg = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (!a || !b) continue;
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    if (horiz <= 1e-6) continue;
    const deg = (Math.atan2(Math.abs(b.y - a.y), horiz) * 180) / Math.PI;
    if (deg > maxDeg) maxDeg = deg;
  }
  return maxDeg;
}
