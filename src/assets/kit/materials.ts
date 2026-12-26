import * as THREE from 'three';

/**
 * Shared 5-bucket PBR material strategy for all standalone assets:
 *   1. matte      — plaster, stone, weathered wood, fabric, foliage, soil
 *   2. painted    — glazed roof tiles, painted shutters, boat hull, leather
 *   3. metal      — ironwork, brass fittings, bells, gears, mirror bezels
 *   4. glass      — windows, lantern panes, mirror discs, spirit overlays
 *   5. emissive   — glowing lamp cores, moth wings, carved moth runes
 *
 * Surface color variation and subtle crevice/base ambient occlusion are baked
 * into vertex colors on each faceted mesh, eliminating runtime texture fetches
 * and merging static structures into 1 draw call per bucket.
 */
export type MaterialBucket = 'matte' | 'painted' | 'metal' | 'glass' | 'emissive';

export interface MaterialPaletteSet {
  readonly matte: THREE.MeshStandardMaterial;
  readonly painted: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshStandardMaterial;
  readonly emissive: THREE.MeshStandardMaterial;
  get(bucket: MaterialBucket): THREE.MeshStandardMaterial;
  dispose(): void;
}

export function createMaterialBuckets(): MaterialPaletteSet {
  const matte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  matte.name = 'Bucket_Matte';

  const painted = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.06,
    flatShading: true,
  });
  painted.name = 'Bucket_Painted';

  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.58,
    flatShading: true,
  });
  metal.name = 'Bucket_Metal';

  const glass = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.38,
    transparent: true,
    opacity: 0.72,
    flatShading: true,
  });
  glass.name = 'Bucket_Glass';

  // Emissive bucket starts dim or warm depending on asset state via material color/emissive.
  const emissive = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    emissive: 0xffb347,
    emissiveIntensity: 1.15,
    roughness: 0.28,
    metalness: 0.04,
    flatShading: true,
  });
  emissive.name = 'Bucket_Emissive';

  const map: Record<MaterialBucket, THREE.MeshStandardMaterial> = {
    matte,
    painted,
    metal,
    glass,
    emissive,
  };

  return {
    matte,
    painted,
    metal,
    glass,
    emissive,
    get(bucket: MaterialBucket): THREE.MeshStandardMaterial {
      return map[bucket];
    },
    dispose(): void {
      matte.dispose();
      painted.dispose();
      metal.dispose();
      glass.dispose();
      emissive.dispose();
    },
  };
}

/**
 * Curated color tokens derived directly from `reference_image/` sheets.
 * Standardizes on the Hollowmere coastal palette (cool slate/teal mists,
 * warm cream plaster, weathered timber, terracotta accents, amber lamp glow).
 */
export const ASSET_PALETTE = {
  // Architecture & masonry
  plaster: 0xe6deca,
  plasterWarm: 0xe2d3b8,
  plasterShadow: 0xcbc0aa,
  stoneLight: 0x9b998f,
  stone: 0x89887f,
  stoneDark: 0x62645f,
  stoneMoss: 0x737d68,
  brick: 0xa66045,
  brickDark: 0x834a36,

  // Timber & roofs
  timberDark: 0x4b3523,
  timber: 0x6d4c32,
  timberLight: 0x9d744d,
  woodWeathered: 0x8a6d4e,
  woodSilvered: 0x7e786c,
  roofSlate: 0x485e6f,
  roofSlateLight: 0x5c7487,
  roofClay: 0xba6643,
  roofClayDark: 0x914c31,

  // Cloth, paint & accents
  awningTeal: 0x4f8a88,
  awningCoral: 0xc9654d,
  creamLighthouse: 0xe8e0d0,
  tealStripe: 0x4c7e87,
  boatBlue: 0x375d7a,
  boatBlueLight: 0x4a7899,
  sailCream: 0xf1e8d2,
  rope: 0xb7996c,
  leather: 0x7a4e32,
  leatherDark: 0x4e3120,

  // Metals & glass
  iron: 0x393e45,
  ironRust: 0x5c473b,
  brass: 0xc89a47,
  brassBright: 0xe0b765,
  copper: 0x9b5a3d,
  copperPatina: 0x5c857d,
  glassDark: 0x465e6b,
  glassReflect: 0xa5cfdc,
  glassUnlit: 0x6d7f89,

  // Glow & spirit FX
  glowAmber: 0xffcb66,
  glowWarm: 0xffae42,
  glowCyan: 0x76e0d4,
  spiritTint: 0x7cc8d9,

  // Nature & organic
  foliageApple: 0x5e8644,
  foliageAppleTip: 0x7da157,
  foliagePine: 0x355e49,
  foliagePineDark: 0x264536,
  foliageMarsh: 0x6a804f,
  moss: 0x648349,
  deadWood: 0x584c3f,
  apple: 0xc73c32,
  appleHighlight: 0xdc5746,
  bread: 0xd69648,
  flowerYellow: 0xf0c954,
  flowerWhite: 0xf0ece0,
  flowerPink: 0xd97d87,

  // Characters
  miraCoat: 0xdfa73c,
  miraCoatLight: 0xeec05a,
  miraScarf: 0x3a878c,
  miraLeggings: 0x4a3b34,
  miraHair: 0x4b3326,
  miraSkin: 0xefc9a8,
  miraBoots: 0x5a3d2b,
  bakerApron: 0xb1553b,
  bakerShirt: 0xede5d3,
  boyCap: 0x4a6b48,
  ferrymanCoat: 0x2c4257,
  ferrymanBeanie: 0x6c4338,
} as const;
