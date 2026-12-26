import * as THREE from 'three';
import type { AssetHandle } from '../types';
import { AssetComposer, catenaryPoints, gearShape, gothicArchHole } from './geometryKit';
import { ASSET_PALETTE } from './materials';

/**
 * Reusable 1.35 m Mira height & capsule silhouette reference (for visual scale checks).
 * Mirrors `gameConfig.player.totalHeight = 1.35` and `radius = 0.25`.
 */
export function createScaleReference(): AssetHandle {
  const c = new AssetComposer('KIT_SCALE_REFERENCE', 'Mira Scale Reference (1.35 m)');

  // Plinth disc + height tick bar
  c.cyl(0.42, 0.46, 0.04, 16, ASSET_PALETTE.stoneDark, {
    position: [0, 0.02, 0],
    jitter: 0.015,
  });

  // Capsule silhouette matching physics body (radius 0.25, total height 1.35 m)
  c.cyl(0.24, 0.24, 0.85, 16, ASSET_PALETTE.miraCoat, {
    bucket: 'painted',
    position: [0, 0.675, 0],
    aoBaseY: -0.42,
    aoHeight: 0.45,
    aoStrength: 0.2,
  });
  c.sphere(0.24, 12, 8, ASSET_PALETTE.miraCoatLight, {
    bucket: 'painted',
    position: [0, 1.1, 0],
    jitter: 0.015,
  });
  c.sphere(0.24, 12, 8, ASSET_PALETTE.miraBoots, {
    position: [0, 0.25, 0],
    jitter: 0.015,
  });

  // Scarf ring + facing visor wedge (+Z front)
  c.torus(0.255, 0.055, 8, 16, ASSET_PALETTE.miraScarf, {
    position: [0, 0.96, 0],
    rotation: [Math.PI * 0.5, 0, 0],
  });
  c.beveledBox(0.26, 0.09, 0.14, 0.02, ASSET_PALETTE.iron, {
    bucket: 'metal',
    position: [0, 1.13, 0.21],
  });

  // Brass height gauge rod on side showing 0.5 m, 1.0 m, 1.35 m ticks
  c.cyl(0.014, 0.014, 1.35, 8, ASSET_PALETTE.brass, {
    bucket: 'metal',
    position: [0.42, 0.675, 0],
  });
  for (const ty of [0.5, 1.0, 1.35]) {
    c.box(0.14, 0.016, 0.02, ASSET_PALETTE.brassBright, {
      bucket: 'metal',
      position: [0.36, ty, 0],
    });
  }

  c.addCollider({
    kind: 'cylinder',
    size: { x: 0.5, y: 1.35, z: 0.5 },
    offset: { x: 0, y: 0.675, z: 0 },
  });

  return c.finalize();
}

/**
 * Batch 0 showcase fixture verifying all 5 shared PBR material buckets,
 * vertex-AO grounding, Lathe bell, beveled Extrude Gothic arch, toothed spur gear,
 * and TubeGeometry catenary rope inside the standalone Asset Studio.
 */
export function createMaterialSwatch(): AssetHandle {
  const c = new AssetComposer('KIT_MATERIAL_SWATCH', 'Material & Geometry Kit Showcase');

  // Stepped stone pedestal base with baked ground AO
  c.beveledBox(3.4, 0.24, 1.85, 0.04, ASSET_PALETTE.stoneDark, {
    position: [0, 0.12, 0],
    aoBaseY: -0.12,
    aoHeight: 0.24,
    aoStrength: 0.28,
    topTintHex: ASSET_PALETTE.moss,
    topTintStrength: 0.22,
  });
  c.beveledBox(3.12, 0.18, 1.56, 0.03, ASSET_PALETTE.stone, {
    position: [0, 0.33, 0],
    jitter: 0.035,
  });

  // 1) Matte + ExtrudeGeometry Gothic arch stone frame (left)
  const archShape = new THREE.Shape();
  archShape.moveTo(-0.56, 0);
  archShape.lineTo(0.56, 0);
  archShape.lineTo(0.56, 1.05);
  archShape.lineTo(0, 1.58);
  archShape.lineTo(-0.56, 1.05);
  archShape.closePath();
  archShape.holes.push(gothicArchHole(0, 0, 0.64, 0.62, 1.12));

  c.extrude(archShape, 0.28, ASSET_PALETTE.stoneLight, {
    bevel: 0.025,
    bevelSegments: 1,
    position: [-0.95, 0.42, 0],
    aoBaseY: 0,
    aoHeight: 0.6,
    aoStrength: 0.32,
  });

  // 2) Painted + displaced mossy boulder (center-left)
  c.icosahedron(0.35, 1, ASSET_PALETTE.stone, {
    displace: 0.16,
    position: [-0.36, 0.68, 0.24],
    scale: [1.08, 0.8, 0.92],
    topTintHex: ASSET_PALETTE.moss,
    topTintStrength: 0.58,
    aoBaseY: -0.35,
    aoHeight: 0.45,
    aoStrength: 0.3,
  });

  // 3) Metal + LatheGeometry brass bell (bottom→top profile for outward normals!) + toothed spur gear
  const bellProfile: [number, number][] = [
    [0.01, 0.38],
    [0.19, 0.1],
    [0.26, 0.0],
    [0.3, 0.0],
    [0.24, 0.08],
    [0.17, 0.26],
    [0.14, 0.42],
    [0.08, 0.5],
    [0.01, 0.52],
  ];
  c.lathe(bellProfile, 14, ASSET_PALETTE.brassBright, {
    bucket: 'metal',
    position: [0.3, 0.42, 0.08],
    jitter: 0.02,
  });
  c.sphere(0.055, 8, 6, ASSET_PALETTE.brassBright, {
    bucket: 'metal',
    position: [0.3, 0.48, 0.08],
  });

  const gear = gearShape(0.34, 0.25, 10, 0.11);
  c.extrude(gear, 0.08, ASSET_PALETTE.iron, {
    bucket: 'metal',
    bevel: 0.012,
    position: [1.02, 0.88, -0.25],
  });
  c.cyl(0.07, 0.07, 0.2, 8, ASSET_PALETTE.timber, {
    position: [1.02, 0.88, -0.25],
    rotation: [Math.PI * 0.5, 0, 0],
  });

  // 4) Glass + Emissive miniature lantern (center-right)
  c.cyl(0.22, 0.26, 0.1, 6, ASSET_PALETTE.iron, {
    bucket: 'metal',
    position: [0.96, 0.47, 0.35],
  });
  const lanternCore = c.cyl(0.12, 0.1, 0.36, 6, ASSET_PALETTE.glowAmber, {
    bucket: 'emissive',
    position: [0.96, 0.72, 0.35],
    dynamic: true,
    name: 'SwatchLanternCore',
  });
  c.cyl(0.19, 0.16, 0.42, 6, ASSET_PALETTE.glassReflect, {
    bucket: 'glass',
    position: [0.96, 0.72, 0.35],
  });
  c.cone(0.28, 0.22, 6, ASSET_PALETTE.roofClay, {
    bucket: 'painted',
    position: [0.96, 1.04, 0.35],
  });

  // 5) TubeGeometry catenary rope connecting two timber posts across the front
  for (const px of [-1.42, 1.42]) {
    c.cyl(0.065, 0.08, 0.68, 8, ASSET_PALETTE.timber, {
      position: [px, 0.72, 0.62],
      aoBaseY: -0.34,
      aoHeight: 0.25,
      aoStrength: 0.28,
    });
  }
  c.tube(
    catenaryPoints([-1.42, 0.96, 0.62], [1.42, 0.96, 0.62], 0.26, 14),
    0.032,
    18,
    6,
    ASSET_PALETTE.rope,
    {
      jitter: 0.02,
    },
  );

  // Painted tile sample leaning at center-back
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      c.beveledBox(
        0.22,
        0.18,
        0.06,
        0.015,
        row % 2 === 0 ? ASSET_PALETTE.roofSlate : ASSET_PALETTE.roofSlateLight,
        {
          bucket: 'painted',
          position: [-0.05 + col * 0.23, 0.56 + row * 0.17, -0.48 - row * 0.06],
          rotation: [-0.36, 0, 0],
        },
      );
    }
  }

  let elapsed = 0;
  let isLit = true;

  return c.finalize({
    setLit(lit: boolean): void {
      isLit = lit;
      c.materials.emissive.emissiveIntensity = lit ? 1.25 : 0.0;
      c.materials.emissive.emissive.setHex(lit ? ASSET_PALETTE.glowWarm : 0x000000);
      if (lanternCore) {
        lanternCore.visible = true;
      }
    },
    update(dt: number): void {
      elapsed += dt;
      if (isLit) {
        const pulse = 1.1 + Math.sin(elapsed * 3.0) * 0.14;
        c.materials.emissive.emissiveIntensity = pulse;
      }
    },
  });
}
