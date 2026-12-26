import type * as THREE from 'three';

export type AssetCategory =
  'kit' | 'character' | 'creature' | 'building' | 'lamp' | 'prop' | 'nature';

export type AssetBatchId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type AssetStatus = 'kit' | 'proxy' | 'glb-todo' | 'review' | 'approved';

export interface AssetBounds {
  width: number;
  height: number;
  depth: number;
  minY: number;
  maxY: number;
  center: { x: number; y: number; z: number };
}

export interface AssetStats {
  triangles: number;
  vertices: number;
  drawCalls: number;
  uniqueGeometries: number;
  uniqueMaterials: number;
  instancedMeshes: number;
  bounds: AssetBounds;
  hasNaN: boolean;
}

export interface AssetColliderHint {
  kind: 'box' | 'cylinder';
  size: { x: number; y: number; z: number };
  offset: { x: number; y: number; z: number };
  safeSurface?: boolean;
}

export interface AssetBudgetIssue {
  level: 'warn' | 'error';
  code: 'over-budget' | 'nan-geometry' | 'grounding' | 'materials' | 'draw-calls' | 'height';
  message: string;
}

export interface AssetHandle {
  readonly id: string;
  readonly name: string;
  readonly group: THREE.Group;
  readonly stats: AssetStats;
  readonly colliders: readonly AssetColliderHint[];
  setLit?: (lit: boolean) => void;
  update?: (dt: number) => void;
  dispose: () => void;
}

export interface AssetDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: AssetCategory;
  readonly batch: AssetBatchId;
  readonly status: AssetStatus;
  readonly referenceFiles: readonly string[];
  readonly targetHeightMeters: number;
  readonly triBudget: number;
  readonly maxDrawCalls: number;
  readonly notes: string;
  readonly supportsLitToggle?: boolean;
  /** Optional procedural proxy factory used while `<ID>.glb` is not yet placed in `public/assets/models/`. */
  readonly create?: () => AssetHandle;
}

export interface AssetBatchMeta {
  readonly id: AssetBatchId;
  readonly title: string;
  readonly summary: string;
}

export const ASSET_BATCHES: readonly AssetBatchMeta[] = [
  { id: 0, title: 'Batch 0 · Kit & Studio', summary: 'Shared materials, AO & scale fixtures' },
  { id: 1, title: 'Batch 1 · Mira & Hero Gear', summary: 'Mira, leather satchel, moth stone' },
  { id: 2, title: 'Batch 2 · Village & Dock', summary: 'Cottage, bakery, pier, rowboat' },
  { id: 3, title: 'Batch 3 · Major Landmarks', summary: 'Windmill, chapel ruins, lighthouse' },
  { id: 4, title: 'Batch 4 · Five Great Lamps', summary: 'L1–L5 unlit/lit hero lanterns' },
  { id: 5, title: 'Batch 5 · Props & Sets', summary: 'Crank, mirror, dock & village sets' },
  { id: 6, title: 'Batch 6 · Nature & Foliage', summary: 'Trees, boulders, marsh plants' },
  { id: 7, title: 'Batch 7 · NPCs & Creature', summary: 'Amber moth & 4 village characters' },
];
