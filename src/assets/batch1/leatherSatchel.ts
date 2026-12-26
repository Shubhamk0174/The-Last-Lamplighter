import * as THREE from 'three';
import { AssetComposer, roundedRectShape } from '../kit/geometryKit';
import { ASSET_PALETTE } from '../kit/materials';
import type { AssetHandle } from '../types';

/**
 * PROP_SATCHEL — matches `Worn_leather_satchel_with_buckle_436ddb23.png`:
 * gusseted rounded leather messenger pouch, curved overhanging flap with embossed
 * lantern emblem, brass front buckle & leather keeper strap, side D-rings with brass
 * rivets, rear slip pocket, and looping leather shoulder strap.
 *
 * Also exposes `buildSatchelMesh` so `CHAR_MIRA` can wear an identical miniature satchel.
 */
export function buildSatchelParts(c: AssetComposer, parent?: THREE.Object3D): void {
  const leather = ASSET_PALETTE.leather;
  const leatherDark = ASSET_PALETTE.leatherDark;
  const leatherWarm = 0x94623d;
  const brass = ASSET_PALETTE.brass;
  const brassBright = ASSET_PALETTE.brassBright;
  const common = parent ? { parent } : {};

  // Main rounded rectangular gusseted body (0.44 W × 0.34 H × 0.16 D, resting on y = 0).
  const bodyShape = roundedRectShape(0.44, 0.34, 0.065);
  c.extrude(bodyShape, 0.13, leather, {
    ...common,
    bucket: 'painted',
    bevel: 0.022,
    bevelSegments: 1,
    curveSegments: 4,
    position: [0, 0.19, 0],
    aoBaseY: -0.17,
    aoHeight: 0.16,
    aoStrength: 0.28,
    jitter: 0.025,
  });

  // Side leather piping gusset strips giving authentic stitched thickness.
  for (const sx of [-1, 1] as const) {
    c.beveledBox(0.032, 0.28, 0.165, 0.008, leatherDark, {
      ...common,
      bucket: 'painted',
      position: [sx * 0.215, 0.185, 0],
    });
  }

  // Rear slip pocket panel (-Z).
  const pocketShape = roundedRectShape(0.36, 0.22, 0.03);
  c.extrude(pocketShape, 0.022, leatherDark, {
    ...common,
    bucket: 'painted',
    bevel: 0.006,
    curveSegments: 3,
    position: [0, 0.155, -0.088],
  });

  // Curved overhanging top flap draping from back, curving over top, down front (+Z).
  const flapSideProfile = new THREE.Shape();
  flapSideProfile.moveTo(-0.085, 0.24);
  flapSideProfile.lineTo(-0.085, 0.335);
  flapSideProfile.quadraticCurveTo(-0.085, 0.382, -0.02, 0.386);
  flapSideProfile.lineTo(0.04, 0.386);
  flapSideProfile.quadraticCurveTo(0.106, 0.382, 0.106, 0.31);
  flapSideProfile.lineTo(0.106, 0.165);
  flapSideProfile.lineTo(0.082, 0.165);
  flapSideProfile.lineTo(0.082, 0.305);
  flapSideProfile.quadraticCurveTo(0.08, 0.358, 0.03, 0.36);
  flapSideProfile.lineTo(-0.02, 0.36);
  flapSideProfile.quadraticCurveTo(-0.06, 0.358, -0.062, 0.33);
  flapSideProfile.lineTo(-0.062, 0.24);
  flapSideProfile.closePath();

  c.extrude(flapSideProfile, 0.44, leatherWarm, {
    ...common,
    bucket: 'painted',
    bevel: 0.008,
    curveSegments: 4,
    position: [0, 0, 0],
    rotation: [0, Math.PI * 0.5, 0],
    jitter: 0.022,
  });

  // Curved lower front hem apron rounding off the flap bottom edge.
  const hemShape = new THREE.Shape();
  hemShape.moveTo(-0.22, 0.18);
  hemShape.lineTo(0.22, 0.18);
  hemShape.quadraticCurveTo(0.21, 0.125, 0.0, 0.118);
  hemShape.quadraticCurveTo(-0.21, 0.125, -0.22, 0.18);
  c.extrude(hemShape, 0.026, leatherWarm, {
    ...common,
    bucket: 'painted',
    bevel: 0.006,
    curveSegments: 4,
    position: [0, 0, 0.095],
  });

  // Darker stitched piping rim under flap curve.
  c.tube(
    [
      new THREE.Vector3(-0.215, 0.175, 0.106),
      new THREE.Vector3(-0.11, 0.132, 0.112),
      new THREE.Vector3(0, 0.122, 0.114),
      new THREE.Vector3(0.11, 0.132, 0.112),
      new THREE.Vector3(0.215, 0.175, 0.106),
    ],
    0.008,
    10,
    4,
    leatherDark,
    { ...common, bucket: 'painted' },
  );

  // Embossed miniature lantern icon right in the center of the front flap (+Z).
  const embossZ = 0.122;
  c.box(0.056, 0.014, 0.012, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.215, embossZ],
  });
  c.cyl(0.022, 0.026, 0.056, 6, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.25, embossZ],
  });
  c.cyl(0.014, 0.012, 0.04, 6, leatherWarm, {
    ...common,
    bucket: 'painted',
    position: [0, 0.25, embossZ + 0.004],
  });
  c.cone(0.032, 0.024, 6, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.288, embossZ],
  });
  c.torus(0.012, 0.004, 4, 8, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.308, embossZ],
  });
  // Tiny subtle embossed amber flame glyph inside lantern mark.
  c.cone(0.008, 0.022, 5, ASSET_PALETTE.glowAmber, {
    ...common,
    bucket: 'emissive',
    position: [0, 0.25, embossZ + 0.011],
  });

  // Vertical strap tongue + brass buckle frame + center prong + keeper loop.
  c.beveledBox(0.068, 0.09, 0.02, 0.005, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.155, 0.112],
  });
  // Brass rectangular rounded buckle frame.
  const buckleOuter = roundedRectShape(0.088, 0.072, 0.012);
  const buckleInner = new THREE.Path();
  buckleInner.moveTo(-0.028, -0.022);
  buckleInner.lineTo(0.028, -0.022);
  buckleInner.lineTo(0.028, 0.022);
  buckleInner.lineTo(-0.028, 0.022);
  buckleInner.closePath();
  buckleOuter.holes.push(buckleInner);
  c.extrude(buckleOuter, 0.018, brass, {
    ...common,
    bucket: 'metal',
    bevel: 0.004,
    curveSegments: 3,
    position: [0, 0.105, 0.115],
  });
  // Brass prong pin
  c.box(0.01, 0.036, 0.012, brassBright, {
    ...common,
    bucket: 'metal',
    position: [0, 0.115, 0.125],
  });
  // Lower leather strap tip & keeper loop.
  c.beveledBox(0.062, 0.085, 0.018, 0.006, leather, {
    ...common,
    bucket: 'painted',
    position: [0, 0.065, 0.102],
  });
  c.beveledBox(0.076, 0.022, 0.024, 0.004, leatherDark, {
    ...common,
    bucket: 'painted',
    position: [0, 0.056, 0.106],
  });

  // Side attachment tabs, brass rivets & D-rings.
  for (const sx of [-1, 1] as const) {
    c.beveledBox(0.024, 0.095, 0.064, 0.004, leatherDark, {
      ...common,
      bucket: 'painted',
      position: [sx * 0.232, 0.255, 0],
    });
    c.sphere(0.011, 6, 4, brassBright, {
      ...common,
      bucket: 'metal',
      position: [sx * 0.246, 0.245, 0],
    });
    c.torus(0.028, 0.007, 5, 10, brass, {
      ...common,
      bucket: 'metal',
      position: [sx * 0.238, 0.295, 0],
      rotation: [0, Math.PI * 0.5, 0],
    });
  }
}

export function createLeatherSatchel(): AssetHandle {
  const c = new AssetComposer('PROP_SATCHEL', 'Worn Leather Satchel');
  buildSatchelParts(c);

  // Graceful trailing shoulder strap resting cleanly on y = 0 behind the satchel.
  c.tube(
    [
      new THREE.Vector3(-0.245, 0.28, 0),
      new THREE.Vector3(-0.29, 0.18, -0.06),
      new THREE.Vector3(-0.24, 0.032, -0.18),
      new THREE.Vector3(0, 0.024, -0.25),
      new THREE.Vector3(0.24, 0.032, -0.18),
      new THREE.Vector3(0.29, 0.18, -0.06),
      new THREE.Vector3(0.245, 0.28, 0),
    ],
    0.02,
    22,
    6,
    ASSET_PALETTE.leather,
    {
      bucket: 'painted',
      scale: [1, 1, 1],
      jitter: 0.02,
    },
  );

  // Dim subtle glow on embossed flame glyph so it reads gently instead of blazing neon.
  c.materials.emissive.emissive.setHex(0xd48a34);
  c.materials.emissive.emissiveIntensity = 0.28;

  c.addCollider({
    kind: 'box',
    size: { x: 0.52, y: 0.39, z: 0.34 },
    offset: { x: 0, y: 0.195, z: -0.04 },
  });

  return c.finalize();
}
