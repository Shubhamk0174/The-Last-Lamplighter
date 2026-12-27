import * as THREE from 'three';
import { AssetComposer } from '../kit/geometryKit';
import { ASSET_PALETTE } from '../kit/materials';
import type { AssetHandle } from '../types';
import { buildSatchelParts } from './leatherSatchel';

/**
 * CHAR_MIRA — canonical 12-year-old apprentice lamplighter (1.35 m tall).
 * Combines:
 *   - `Character_turnaround_sheet_of_girl_71e6e9ca.png` (dark leggings, A-line hooded yellow coat,
 *     bob haircut, brown ankle boots, crossbody satchel)
 *   - `Character_turnaround_sheet_of_girl_dccf24b0.png` (fringed teal scarf ends)
 *   - `Mira_holding_lamp_facing_island_a49f033c.png` (wooden shepherd's-crook lantern staff)
 *
 * Faces +Z in Asset Studio so Front view shows her face cleanly.
 * Articulated child groups (`head`, `leftArm`, `rightArm`, `leftLeg`, `rightLeg`, `lanternSwing`)
 * remain un-merged so gameplay integration can animate idle/walk/run/jump cleanly.
 */
export function createMiraCharacter(): AssetHandle {
  const c = new AssetComposer('CHAR_MIRA', 'Mira (Apprentice Lamplighter)');

  const coat = ASSET_PALETTE.miraCoat;
  const coatLight = ASSET_PALETTE.miraCoatLight;
  const scarf = ASSET_PALETTE.miraScarf;
  const scarfDark = 0x2a696e;
  const leggings = ASSET_PALETTE.miraLeggings;
  const boots = ASSET_PALETTE.miraBoots;
  const bootSole = 0x35261c;
  const hair = ASSET_PALETTE.miraHair;
  const hairDark = 0x34231a;
  const skin = ASSET_PALETTE.miraSkin;
  const eyeWhite = 0xf4f1eb;
  const eyeDark = 0x261a14;
  const eyeIris = 0x5c3824;
  const blush = 0xdf9e85;
  const wood = ASSET_PALETTE.timber;
  const iron = ASSET_PALETTE.iron;

  // Articulated rig groups
  const leftLeg = new THREE.Group();
  leftLeg.name = 'LeftLeg';
  leftLeg.position.set(0.088, 0.44, 0);
  c.root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.name = 'RightLeg';
  rightLeg.position.set(-0.088, 0.44, 0);
  c.root.add(rightLeg);

  const leftArm = new THREE.Group();
  leftArm.name = 'LeftArm';
  leftArm.position.set(0.185, 0.9, 0.0);
  leftArm.rotation.z = 0.44; // relaxed A-pose
  c.root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.name = 'RightArm';
  rightArm.position.set(-0.18, 0.9, 0.01);
  rightArm.rotation.set(-0.46, 0, -0.32); // hand reaches forward onto the lantern staff grip
  c.root.add(rightArm);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 1.0, 0);
  c.root.add(head);

  // ── Legs & Rounded Ankle Boots (resting strictly at y = 0.00) ───────────
  for (const leg of [leftLeg, rightLeg]) {
    // Dark fitted leggings
    c.cyl(0.056, 0.044, 0.3, 10, leggings, {
      parent: leg,
      position: [0, -0.15, 0],
      jitter: 0.015,
    });
    // Boot shaft
    c.cyl(0.058, 0.05, 0.145, 10, boots, {
      bucket: 'painted',
      parent: leg,
      position: [0, -0.32, 0],
      jitter: 0.02,
    });
    // Boot cuff collar ring
    c.torus(0.056, 0.012, 5, 10, boots, {
      bucket: 'painted',
      parent: leg,
      position: [0, -0.25, 0],
      rotation: [Math.PI * 0.5, 0, 0],
    });
    // Rounded toe box extending +Z
    c.sphere(0.054, 9, 6, boots, {
      bucket: 'painted',
      parent: leg,
      position: [0, -0.392, 0.052],
      scale: [0.98, 0.68, 1.48],
      jitter: 0.018,
    });
    // Thick dark treaded boot sole (bottom at local y = -0.44 => world y = 0.00!)
    c.beveledBox(0.114, 0.036, 0.205, 0.01, bootSole, {
      parent: leg,
      position: [0, -0.422, 0.038],
    });
  }

  // ── Yellow A-Line Hooded Raincoat Body (LatheGeometry silhouette!) ───────
  // Keep jitter at 0 and widen Z slightly so moving legs & front trim never flicker/clip!
  const coatProfile: [number, number][] = [
    [0.01, 0.38],
    [0.248, 0.38],
    [0.256, 0.42],
    [0.228, 0.59],
    [0.196, 0.79],
    [0.175, 0.91],
    [0.135, 0.97],
    [0.01, 0.97],
  ];
  c.lathe(coatProfile, 18, coat, {
    bucket: 'painted',
    scale: [1.04, 1.0, 0.94],
    aoBaseY: 0.38,
    aoHeight: 0.24,
    aoStrength: 0.16,
  });

  // Center-front overlapping coat placket + split shadow + 3 golden-brown buttons!
  // Positioned cleanly proud of the sloped coat surface (coat front Z = 0.240 at y=0.42 -> 0.165 at y=0.91).
  c.beveledBox(0.068, 0.51, 0.026, 0.005, coatLight, {
    bucket: 'painted',
    position: [0, 0.665, 0.208],
    rotation: [-0.145, 0, 0],
  });
  c.box(0.008, 0.49, 0.008, 0x9b6d20, {
    position: [-0.016, 0.662, 0.222],
    rotation: [-0.145, 0, 0],
  });
  for (let bi = 0; bi < 3; bi += 1) {
    const by = 0.82 - bi * 0.125;
    const bz = 0.198 + bi * 0.0185;
    c.cyl(0.017, 0.017, 0.016, 8, 0x9e6c24, {
      bucket: 'painted',
      position: [0.012, by, bz],
      rotation: [Math.PI * 0.5 - 0.145, 0, 0],
    });
  }

  // Angled side slash welt pockets sitting cleanly outside the lower front skirt.
  for (const sx of [-1, 1] as const) {
    c.beveledBox(0.028, 0.112, 0.028, 0.005, coatLight, {
      bucket: 'painted',
      position: [sx * 0.172, 0.575, 0.178],
      rotation: [-0.145, sx * 0.65, sx * 0.26],
    });
  }

  // Chunky folded-over draped raincoat hood resting smoothly on upper back (-Z).
  c.sphere(0.155, 12, 8, coat, {
    bucket: 'painted',
    position: [0, 0.89, -0.095],
    scale: [1.14, 0.68, 0.96],
    jitter: 0.02,
  });
  c.torus(0.138, 0.036, 6, 12, coatLight, {
    bucket: 'painted',
    position: [0, 0.915, -0.055],
    rotation: [Math.PI * 0.44, 0, 0],
    arc: Math.PI * 1.1,
  });
  c.sphere(0.088, 8, 5, coat, {
    bucket: 'painted',
    position: [0, 0.825, -0.158],
    scale: [1.28, 0.6, 0.85],
  });

  // ── Fringed Teal Knit Scarf (collar + 2 draped front tails + tassels) ───
  c.torus(0.128, 0.048, 7, 14, scarf, {
    position: [0, 0.965, 0.005],
    rotation: [Math.PI * 0.48, 0, 0],
    scale: [1.08, 1.0, 0.95],
    jitter: 0.025,
  });
  c.torus(0.138, 0.038, 6, 12, scarfDark, {
    position: [0, 0.935, 0.015],
    rotation: [Math.PI * 0.52, 0, 0],
    scale: [1.08, 1.0, 0.98],
    jitter: 0.025,
  });

  // Long front draped scarf tail hanging down her left chest (+X).
  const addScarfTail = (x: number, len: number, zOff: number, rotZ: number, hex: number): void => {
    c.beveledBox(0.088, len, 0.026, 0.007, hex, {
      position: [x, 0.93 - len * 0.5, 0.218 + zOff],
      rotation: [-0.15, 0, rotZ],
    });
    const bottomY = 0.93 - len - 0.018;
    const bottomZ = 0.218 + zOff + Math.sin(0.15) * (len * 0.5);
    for (let fi = 0; fi < 5; fi += 1) {
      const fx = x + (fi - 2) * 0.018 + Math.sin(rotZ) * (len * 0.5);
      c.cyl(0.006, 0.005, 0.052, 4, hex, {
        position: [fx, bottomY, bottomZ],
        rotation: [-0.1, 0, rotZ * 0.5],
      });
    }
  };
  addScarfTail(0.068, 0.31, 0.015, 0.06, scarf);
  addScarfTail(0.015, 0.24, 0.0, -0.05, scarfDark);

  // ── Crossbody Strap + Detailed Miniature Leather Satchel (left hip +X) ───
  // Front strap runs cleanly proud of coat and tucked underneath the teal scarf tails.
  c.tube(
    [
      new THREE.Vector3(-0.11, 0.93, 0.115),
      new THREE.Vector3(0.04, 0.78, 0.192),
      new THREE.Vector3(0.205, 0.63, 0.15),
      new THREE.Vector3(0.27, 0.565, 0.03),
    ],
    0.014,
    10,
    5,
    ASSET_PALETTE.leather,
    { bucket: 'painted' },
  );
  c.tube(
    [
      new THREE.Vector3(-0.11, 0.93, -0.105),
      new THREE.Vector3(-0.095, 0.915, -0.155),
      new THREE.Vector3(0.06, 0.76, -0.218),
      new THREE.Vector3(0.228, 0.61, -0.148),
      new THREE.Vector3(0.27, 0.565, 0.03),
    ],
    0.018,
    12,
    5,
    ASSET_PALETTE.leather,
    { bucket: 'painted' },
  );

  // Reusable satchel mesh scaled cleanly on Mira's hip (+X side!).
  const hipSatchel = new THREE.Group();
  hipSatchel.name = 'HipSatchel';
  hipSatchel.position.set(0.295, 0.455, 0.01);
  hipSatchel.rotation.set(0.06, Math.PI * 0.5, -0.14);
  hipSatchel.scale.setScalar(0.46);
  c.root.add(hipSatchel);
  buildSatchelParts(c, hipSatchel);
  c.addRigGroup(hipSatchel);

  // ── Articulated Arms, Wide Folded Cuffs & Sculpted Hands ────────────────
  for (const arm of [leftArm, rightArm]) {
    // Flared coat sleeve
    c.cyl(0.056, 0.072, 0.28, 10, coat, {
      bucket: 'painted',
      parent: arm,
      position: [0, -0.13, 0],
      jitter: 0.02,
    });
    // Wide chunky rolled cuff
    c.cyl(0.084, 0.078, 0.078, 10, coatLight, {
      bucket: 'painted',
      parent: arm,
      position: [0, -0.255, 0],
      jitter: 0.02,
    });
    // Soft wrist + palm + thumb
    c.sphere(0.044, 8, 6, skin, {
      parent: arm,
      position: [0, -0.325, 0.008],
      scale: [0.85, 1.15, 0.68],
      jitter: 0.01,
    });
    c.sphere(0.02, 6, 4, skin, {
      parent: arm,
      position: [arm === leftArm ? -0.028 : 0.028, -0.32, 0.025],
      scale: [0.75, 1.2, 0.75],
    });
  }

  // ── Head, Storybook Face & Layered Chestnut Bob Hair (total top = 1.35 m) ─
  // Neck
  c.cyl(0.048, 0.052, 0.09, 8, skin, {
    parent: head,
    position: [0, 0.02, 0],
  });
  // Slightly wide adorable child head (width ~0.27 m, top ~1.31 m before hair crown)
  c.sphere(0.145, 14, 11, skin, {
    parent: head,
    position: [0, 0.165, 0.005],
    scale: [0.96, 1.0, 0.94],
    jitter: 0.012,
  });
  // Side ears peeking under hair
  for (const sx of [-1, 1] as const) {
    c.sphere(0.032, 7, 5, skin, {
      parent: head,
      position: [sx * 0.135, 0.15, -0.01],
      scale: [0.55, 1.0, 0.85],
    });
  }
  // Small cute rounded nose
  c.sphere(0.016, 6, 5, 0xe6b58f, {
    parent: head,
    position: [0, 0.14, 0.145],
    scale: [1.0, 0.8, 0.9],
  });
  // Soft rosy cheeks
  for (const sx of [-1, 1] as const) {
    c.sphere(0.026, 6, 4, blush, {
      parent: head,
      position: [sx * 0.075, 0.125, 0.122],
      scale: [1.15, 0.55, 0.35],
    });
  }
  // Subtle mouth arc
  c.box(0.038, 0.007, 0.01, 0x9c5e4a, {
    parent: head,
    position: [0, 0.096, 0.134],
  });

  // Large expressive storybook eyes + catchlights + eyebrows!
  for (const sx of [-1, 1] as const) {
    const ex = sx * 0.056;
    c.sphere(0.03, 8, 6, eyeWhite, {
      parent: head,
      position: [ex, 0.165, 0.125],
      scale: [1.0, 1.08, 0.42],
    });
    c.sphere(0.023, 8, 6, eyeIris, {
      parent: head,
      position: [ex, 0.163, 0.134],
      scale: [0.95, 1.05, 0.36],
    });
    c.sphere(0.013, 6, 5, eyeDark, {
      parent: head,
      position: [ex, 0.163, 0.139],
      scale: [0.9, 1.0, 0.35],
    });
    // Glossy white specular catchlight dot
    c.sphere(0.007, 5, 4, 0xffffff, {
      parent: head,
      position: [ex + sx * 0.007, 0.174, 0.144],
      scale: [1, 1, 0.4],
    });
    // Upper lash line
    c.box(0.06, 0.011, 0.014, eyeDark, {
      parent: head,
      position: [ex, 0.194, 0.132],
      rotation: [0, 0, sx * -0.14],
    });
    // Expressive eyebrow
    c.box(0.056, 0.012, 0.012, hairDark, {
      parent: head,
      position: [ex, 0.222, 0.128],
      rotation: [0, 0, sx * -0.12],
    });
  }

  // Sculpted layered chestnut-brown bob haircut matching exact front/side/back sheets!
  // Main crown dome (lifted gently so Mira's forehead & big eyes show clearly!)
  c.sphere(0.168, 14, 10, hair, {
    parent: head,
    position: [0, 0.212, -0.024],
    scale: [1.0, 0.92, 0.98],
    jitter: 0.026,
  });
  // Full rounded back bob mass extending past nape
  c.sphere(0.166, 12, 8, hairDark, {
    parent: head,
    position: [0, 0.138, -0.068],
    scale: [1.0, 0.78, 0.86],
    jitter: 0.024,
  });
  // Soft rounded side bob curtains framing cheeks with delicate outward tips!
  for (const sx of [-1, 1] as const) {
    c.sphere(0.066, 8, 7, hair, {
      parent: head,
      position: [sx * 0.145, 0.155, -0.012],
      scale: [0.62, 1.62, 1.38],
      rotation: [0.06, 0, sx * -0.12],
      jitter: 0.024,
    });
    c.cone(0.044, 0.09, 5, hairDark, {
      parent: head,
      position: [sx * 0.172, 0.068, -0.008],
      rotation: [0.08, 0, sx * -0.58],
    });
    c.cone(0.044, 0.09, 5, hair, {
      parent: head,
      position: [sx * 0.138, 0.056, -0.092],
      rotation: [-0.32, 0, sx * -0.4],
    });
  }
  // Parted wispy forehead bangs resting cleanly ABOVE eyebrows!
  const bangSpecs: [number, number, number, number, number, number][] = [
    [-0.1, 0.278, 0.092, 0.26, 0.34, 0.072],
    [-0.052, 0.288, 0.116, 0.22, 0.2, 0.062],
    [-0.005, 0.292, 0.124, 0.2, -0.08, 0.058],
    [0.045, 0.29, 0.12, 0.2, -0.22, 0.06],
    [0.092, 0.278, 0.098, 0.26, -0.36, 0.072],
  ];
  for (const [bx, by, bz, rx, rz, bh] of bangSpecs) {
    c.beveledBox(0.052, bh, 0.032, 0.01, hair, {
      parent: head,
      position: [bx, by, bz],
      rotation: [rx, 0, rz],
      jitter: 0.024,
    });
  }
  // Rear flared bob wisps so back view silhouette matches perfectly
  for (const rx of [-0.08, -0.025, 0.035, 0.09]) {
    c.cone(0.046, 0.095, 5, hairDark, {
      parent: head,
      position: [rx, 0.048, -0.144],
      rotation: [-0.52, 0, rx * -1.4],
    });
  }

  // ── Shepherd's-Crook Wooden Lantern Staff (held in Mira's right hand -X) ──
  const staffRoot = new THREE.Group();
  staffRoot.name = 'LanternStaff';
  staffRoot.position.set(-0.295, 0.0, 0.16);
  staffRoot.rotation.z = -0.04;
  c.root.add(staffRoot);

  // Gently organic curved wooden shaft (grounded at y = 0.00 up to y = 1.48 m)
  c.tube(
    [
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0.01, 0.42, 0.012),
      new THREE.Vector3(-0.014, 0.85, -0.008),
      new THREE.Vector3(0.008, 1.25, 0.012),
      new THREE.Vector3(0, 1.49, 0),
    ],
    0.024,
    14,
    7,
    wood,
    { parent: staffRoot, jitter: 0.03 },
  );
  // Leather wrapped handgrip band
  c.cyl(0.029, 0.029, 0.18, 8, ASSET_PALETTE.leatherDark, {
    bucket: 'painted',
    parent: staffRoot,
    position: [-0.004, 0.65, 0.0],
  });
  // Horizontal overhanging cross-arm + diagonal knee brace
  c.box(0.28, 0.038, 0.038, wood, {
    parent: staffRoot,
    position: [-0.11, 1.38, 0],
    rotation: [0, 0, 0.08],
  });
  c.box(0.14, 0.028, 0.028, wood, {
    parent: staffRoot,
    position: [-0.06, 1.32, 0],
    rotation: [0, 0, 0.78],
  });
  // Small peg & iron strap ring
  c.cyl(0.028, 0.028, 0.025, 8, iron, {
    bucket: 'metal',
    parent: staffRoot,
    position: [0, 1.38, 0],
  });

  // Hanging swinging lantern group!
  const lanternSwing = new THREE.Group();
  lanternSwing.name = 'LanternSwing';
  lanternSwing.position.set(-0.22, 1.36, 0);
  staffRoot.add(lanternSwing);

  // Iron hook ring
  c.torus(0.026, 0.006, 5, 10, iron, {
    bucket: 'metal',
    parent: lanternSwing,
    position: [0, -0.025, 0],
  });
  // Lantern roof cap
  c.cone(0.105, 0.075, 4, iron, {
    bucket: 'metal',
    parent: lanternSwing,
    position: [0, -0.08, 0],
    rotation: [0, Math.PI * 0.25, 0],
  });
  // Emissive warm amber glass flame core
  const bulbMesh = c.cyl(0.056, 0.044, 0.145, 4, ASSET_PALETTE.glowAmber, {
    bucket: 'emissive',
    parent: lanternSwing,
    position: [0, -0.175, 0],
    rotation: [0, Math.PI * 0.25, 0],
    dynamic: true,
    name: 'MiraLanternCore',
  });
  // Corner iron cage bars
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    c.box(0.012, 0.155, 0.012, iron, {
      bucket: 'metal',
      parent: lanternSwing,
      position: [Math.cos(a) * 0.068, -0.175, Math.sin(a) * 0.068],
    });
  }
  // Lantern base plate
  c.box(0.12, 0.022, 0.12, iron, {
    bucket: 'metal',
    parent: lanternSwing,
    position: [0, -0.255, 0],
  });

  // Merge articulated rig groups into 1 draw call per material per moving joint.
  c.addRigGroup(leftLeg)
    .addRigGroup(rightLeg)
    .addRigGroup(leftArm)
    .addRigGroup(rightArm)
    .addRigGroup(head)
    .addRigGroup(staffRoot)
    .addRigGroup(lanternSwing);

  c.materials.emissive.emissive.setHex(ASSET_PALETTE.glowWarm);
  c.materials.emissive.emissiveIntensity = 1.25;

  c.addCollider({
    kind: 'cylinder',
    size: { x: 0.5, y: 1.35, z: 0.5 },
    offset: { x: 0, y: 0.675, z: 0 },
  });

  let isLit = true;
  let elapsed = 0;

  return c.finalize({
    setLit(lit: boolean): void {
      isLit = lit;
      c.materials.emissive.emissive.setHex(lit ? ASSET_PALETTE.glowWarm : 0x000000);
      c.materials.emissive.emissiveIntensity = lit ? 1.25 : 0.0;
      if (bulbMesh) bulbMesh.visible = true;
    },
    update(dt: number): void {
      elapsed += dt;
      // Subtle living idle motion: gentle breathing + soft hanging lantern sway!
      head.rotation.y = Math.sin(elapsed * 0.9) * 0.04;
      lanternSwing.rotation.z = Math.sin(elapsed * 1.9) * 0.045;
      lanternSwing.rotation.x = Math.cos(elapsed * 1.4) * 0.025;
      if (isLit) {
        c.materials.emissive.emissiveIntensity = 1.15 + Math.sin(elapsed * 3.1) * 0.12;
      }
    },
  });
}
