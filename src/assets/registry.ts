import { createMaterialSwatch, createScaleReference } from './kit/showcaseAssets';
import type { AssetDefinition } from './types';

/**
 * Master registry of standalone assets created in batches.
 * Each batch appends its approved/reviewable asset factories here so they can be
 * inspected individually in `assets.html` BEFORE integrating into Hollowmere Island.
 */
export const ASSET_REGISTRY: readonly AssetDefinition[] = [
  {
    id: 'KIT_MATERIAL_SWATCH',
    name: 'Material & Geometry Showcase',
    category: 'kit',
    batch: 0,
    status: 'kit',
    referenceFiles: ['(Shared kit — 5 PBR buckets + Lathe/Extrude/Tube + vertex AO)'],
    targetHeightMeters: 2.0,
    triBudget: 5000,
    maxDrawCalls: 6,
    supportsLitToggle: true,
    notes:
      'Verifies matte, painted, metal, glass, and emissive buckets plus beveled Gothic arch, Lathe brass bell, toothed spur gear, mossy boulder, shingle swatch, and catenary rope.',
    create: createMaterialSwatch,
  },
  {
    id: 'KIT_SCALE_REFERENCE',
    name: 'Mira Scale Reference (1.35 m)',
    category: 'kit',
    batch: 0,
    status: 'kit',
    referenceFiles: ['Character_turnaround_sheet_of_girl_71e6e9ca.png (height metric)'],
    targetHeightMeters: 1.35,
    triBudget: 2000,
    maxDrawCalls: 4,
    notes:
      'Canonical 1.35 m height & 0.25 m radius silhouette used beside every asset to verify door heights, railings, cranks, and NPC scale.',
    create: createScaleReference,
  },
];

export function getAssetDefinition(id: string): AssetDefinition | undefined {
  return ASSET_REGISTRY.find((entry) => entry.id === id);
}
