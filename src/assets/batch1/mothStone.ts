import * as THREE from 'three';
import { AssetComposer, createSeededRng } from '../kit/geometryKit';
import { ASSET_PALETTE } from '../kit/materials';
import type { AssetHandle } from '../types';

/**
 * PROP_MOTH_STONE — matches `Mossy_stone_with_carved_moth_1c4a249a.png`:
 * irregular faceted stone slab with beveled undercut edges, glowing recessed
 * cyan Luna-moth carving (swept forewings, eyespots, swallowtail hindwings,
 * segmented body & antennae), and organic mossy rim clusters with tiny grass tufts.
 */
export function createMothStone(): AssetHandle {
  const c = new AssetComposer('PROP_MOTH_STONE', 'Mossy Moth-Carved Stone');

  // Irregular faceted slab outline (approx 1.56 m diameter, undercut beveled profile).
  const rng = createSeededRng(701);
  const segs = 14;
  const radii: number[] = [];
  const slabShape = new THREE.Shape();
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const r = 0.72 + (rng() - 0.5) * 0.14 + Math.sin(a * 3) * 0.04;
    radii.push(r);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) slabShape.moveTo(x, y);
    else slabShape.lineTo(x, y);
  }
  slabShape.closePath();

  // Bottom undercut darker base course (rests flush at y = 0).
  const baseShape = new THREE.Shape();
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const r = (radii[i] ?? 0.72) * 0.91;
    if (i === 0) baseShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else baseShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  baseShape.closePath();

  c.extrude(baseShape, 0.11, 0x50534f, {
    bevel: 0.02,
    bevelSegments: 1,
    curveSegments: 1,
    centerZ: false,
    position: [0, 0.13, 0],
    rotation: [Math.PI * 0.5, 0, 0],
    aoBaseY: -0.05,
    aoHeight: 0.18,
    aoStrength: 0.35,
    jitter: 0.045,
  });

  // Main upper flat-topped slab with crisp chamfered rim.
  c.extrude(slabShape, 0.1, 0x6f736d, {
    bevel: 0.024,
    bevelSegments: 1,
    curveSegments: 1,
    centerZ: false,
    position: [0, 0.21, 0],
    rotation: [Math.PI * 0.5, 0, 0],
    topTintHex: 0x82867e,
    topTintThreshold: 0.75,
    topTintStrength: 0.35,
    jitter: 0.032,
  });

  // Cracked radial notch wedges around the outer bevel rim for handcrafted stone silhouette.
  const crackAngles = [0.42, 1.88, 3.15, 4.92];
  for (const a of crackAngles) {
    const r = (radii[Math.floor((a / (Math.PI * 2)) * segs) % segs] ?? 0.72) * 0.86;
    c.box(0.035, 0.14, 0.18, ASSET_PALETTE.stoneDark, {
      position: [Math.cos(a) * r, 0.16, Math.sin(a) * r],
      rotation: [0, -a + Math.PI * 0.5, 0.12],
    });
  }

  // Carved glowing cyan Luna-moth relief sitting crisply on top face (y ≈ 0.236 m).
  const runeY = 0.238;
  const runeGrooveY = 0.232;
  const runeHex = ASSET_PALETTE.glowCyan;
  const glowGroup = new THREE.Group();
  glowGroup.name = 'MothRuneEmissive';
  c.root.add(glowGroup);

  const addMirroredWing = (
    pts: [number, number][],
    holePts: [number, number][] | null,
    side: 1 | -1,
    colorHex: number,
    y: number,
    thickness: number,
    isEmissive: boolean,
  ): void => {
    const s = new THREE.Shape();
    pts.forEach(([x, z], idx) => {
      const mx = x * side;
      if (idx === 0) s.moveTo(mx, z);
      else s.lineTo(mx, z);
    });
    s.closePath();
    if (holePts && holePts.length >= 3) {
      const h = new THREE.Path();
      holePts.forEach(([x, z], idx) => {
        const mx = x * side;
        if (idx === 0) h.moveTo(mx, z);
        else h.lineTo(mx, z);
      });
      h.closePath();
      s.holes.push(h);
    }
    c.extrude(s, thickness, colorHex, {
      bucket: isEmissive ? 'emissive' : 'matte',
      bevel: 0,
      curveSegments: 2,
      centerZ: false,
      position: [0, y, 0],
      rotation: [-Math.PI * 0.5, 0, 0],
      jitter: isEmissive ? 0.01 : 0.02,
      dynamic: isEmissive,
      ...(isEmissive ? { parent: glowGroup } : {}),
    });
  };

  // Forewing outer silhouette (long sweeping luna-moth arc, both left & right).
  const forewingOuter: [number, number][] = [
    [0.04, 0.08],
    [0.18, 0.16],
    [0.39, 0.22],
    [0.48, 0.18],
    [0.44, 0.08],
    [0.31, -0.02],
    [0.18, -0.07],
    [0.04, -0.04],
  ];
  const forewingInner: [number, number][] = [
    [0.09, 0.07],
    [0.24, 0.15],
    [0.41, 0.18],
    [0.4, 0.1],
    [0.26, 0.01],
    [0.1, -0.01],
  ];

  // Swallowtail hindwing with iconic trailing tail.
  const hindwingOuter: [number, number][] = [
    [0.04, -0.05],
    [0.2, -0.06],
    [0.3, -0.15],
    [0.27, -0.25],
    [0.21, -0.35],
    [0.17, -0.4],
    [0.14, -0.3],
    [0.1, -0.22],
    [0.04, -0.14],
  ];
  const hindwingInner: [number, number][] = [
    [0.09, -0.08],
    [0.2, -0.1],
    [0.24, -0.18],
    [0.18, -0.27],
    [0.12, -0.19],
    [0.08, -0.12],
  ];

  for (const side of [-1, 1] as const) {
    // Darker carved stone backing outline
    addMirroredWing(forewingOuter, null, side, 0x3b6869, runeGrooveY, 0.008, false);
    addMirroredWing(hindwingOuter, null, side, 0x3b6869, runeGrooveY, 0.008, false);

    // Glowing cyan carved perimeter rim (hollowed center so inner veins & eyespot pop!)
    addMirroredWing(forewingOuter, forewingInner, side, runeHex, runeY, 0.012, true);
    addMirroredWing(hindwingOuter, hindwingInner, side, runeHex, runeY, 0.012, true);

    // Forewing glowing eyespot ring + central vein line
    c.torus(0.055, 0.012, 5, 10, runeHex, {
      bucket: 'emissive',
      position: [side * 0.27, runeY + 0.004, -0.11],
      rotation: [Math.PI * 0.5, 0, 0],
      dynamic: true,
      parent: glowGroup,
    });
    c.torus(0.036, 0.01, 5, 8, runeHex, {
      bucket: 'emissive',
      position: [side * 0.16, runeY + 0.004, 0.16],
      rotation: [Math.PI * 0.5, 0, 0],
      dynamic: true,
      parent: glowGroup,
    });
    c.tube(
      [
        new THREE.Vector3(side * 0.06, runeY + 0.003, -0.05),
        new THREE.Vector3(side * 0.19, runeY + 0.003, -0.09),
        new THREE.Vector3(side * 0.35, runeY + 0.003, -0.13),
      ],
      0.011,
      5,
      4,
      runeHex,
      { bucket: 'emissive', dynamic: true, parent: glowGroup },
    );

    // Curved moth antennae
    c.tube(
      [
        new THREE.Vector3(side * 0.025, runeY + 0.004, -0.11),
        new THREE.Vector3(side * 0.075, runeY + 0.004, -0.2),
        new THREE.Vector3(side * 0.125, runeY + 0.004, -0.24),
      ],
      0.011,
      5,
      4,
      runeHex,
      { bucket: 'emissive', dynamic: true, parent: glowGroup },
    );
  }

  // Moth thorax & segmented tapered abdomen.
  c.sphere(0.048, 8, 5, runeHex, {
    bucket: 'emissive',
    position: [0, runeY + 0.005, -0.08],
    scale: [1.0, 0.3, 1.35],
    dynamic: true,
    parent: glowGroup,
  });
  c.sphere(0.038, 7, 5, runeHex, {
    bucket: 'emissive',
    position: [0, runeY + 0.004, 0.03],
    scale: [1.0, 0.28, 2.2],
    dynamic: true,
    parent: glowGroup,
  });
  c.sphere(0.024, 6, 4, runeHex, {
    bucket: 'emissive',
    position: [0, runeY + 0.004, 0.16],
    scale: [0.9, 0.26, 1.5],
    dynamic: true,
    parent: glowGroup,
  });

  // Organic mossy patches hugging the 4 corners of the slab (matching reference!).
  const mossClusters: [number, number, number, number, number][] = [
    // Upper-left cluster
    [-0.5, 0.225, -0.34, 0.14, 0.42],
    [-0.4, 0.23, -0.46, 0.11, 0.4],
    [-0.6, 0.205, -0.22, 0.11, 0.45],
    [-0.31, 0.232, -0.53, 0.09, 0.38],
    // Upper-right cluster
    [0.42, 0.228, -0.46, 0.13, 0.4],
    [0.54, 0.215, -0.35, 0.12, 0.42],
    [0.62, 0.2, -0.2, 0.09, 0.45],
    // Lower-left cluster
    [-0.44, 0.225, 0.44, 0.14, 0.4],
    [-0.31, 0.228, 0.54, 0.12, 0.38],
    [-0.56, 0.21, 0.32, 0.1, 0.44],
    // Lower-right cluster
    [0.48, 0.225, 0.38, 0.13, 0.4],
    [0.36, 0.228, 0.5, 0.11, 0.38],
    [0.58, 0.21, 0.25, 0.09, 0.44],
  ];
  for (const [mx, my, mz, mr, sy] of mossClusters) {
    c.icosahedron(mr, 0, ASSET_PALETTE.moss, {
      displace: 0.22,
      position: [mx, my, mz],
      scale: [1.3, sy, 1.15],
      topTintHex: ASSET_PALETTE.foliageAppleTip,
      topTintStrength: 0.45,
      jitter: 0.06,
    });
  }

  // Tiny grass sprout blades around mossy rim
  const bladeSpots: [number, number, number][] = [
    [-0.52, 0.24, -0.38],
    [0.46, 0.24, -0.48],
    [-0.42, 0.24, 0.48],
    [0.52, 0.24, 0.34],
  ];
  for (const [bx, by, bz] of bladeSpots) {
    for (let bi = 0; bi < 3; bi += 1) {
      const ang = bi * 2.1 + bx;
      c.cone(0.018, 0.1, 3, ASSET_PALETTE.foliageAppleTip, {
        position: [bx + Math.cos(ang) * 0.04, by + 0.03, bz + Math.sin(ang) * 0.04],
        rotation: [0.32 * Math.sin(ang), ang, 0.32 * Math.cos(ang)],
      });
    }
  }

  c.addCollider({
    kind: 'cylinder',
    size: { x: 1.48, y: 0.24, z: 1.48 },
    offset: { x: 0, y: 0.12, z: 0 },
    safeSurface: true,
  });

  // Override emissive bucket color to glowing cyan-teal!
  c.addRigGroup(glowGroup);
  c.materials.emissive.emissive.setHex(0x4be0cf);
  c.materials.emissive.emissiveIntensity = 1.05;

  let isLit = true;
  let elapsed = 0;

  return c.finalize({
    setLit(lit: boolean): void {
      isLit = lit;
      c.materials.emissive.emissive.setHex(lit ? 0x4be0cf : 0x000000);
      c.materials.emissive.emissiveIntensity = lit ? 1.05 : 0.0;
    },
    update(dt: number): void {
      elapsed += dt;
      if (isLit) {
        c.materials.emissive.emissiveIntensity = 0.92 + Math.sin(elapsed * 2.2) * 0.2;
      }
    },
  });
}
