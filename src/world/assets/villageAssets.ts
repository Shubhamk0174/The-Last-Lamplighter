import * as THREE from 'three';
import { PALETTE, type AssetBuilder } from './geometryHelpers';

function addWindow(
  ab: AssetBuilder,
  parent: THREE.Object3D,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);

  const wood = ab.mat(PALETTE.timber, 0.88);
  const glass = ab.mat(PALETTE.glassDark, 0.25, 0.35);
  ab.box(g, w, h, 0.08, glass, 0, 0, 0);
  // Frame & cross mullions
  ab.box(g, w + 0.14, 0.1, 0.14, wood, 0, h * 0.5, 0.02);
  ab.box(g, w + 0.18, 0.12, 0.18, wood, 0, -h * 0.5, 0.04);
  ab.box(g, 0.1, h + 0.04, 0.14, wood, -w * 0.5, 0, 0.02);
  ab.box(g, 0.1, h + 0.04, 0.14, wood, w * 0.5, 0, 0.02);
  ab.box(g, 0.06, h, 0.12, wood, 0, 0, 0.02);
  ab.box(g, w, 0.06, 0.12, wood, 0, 0, 0.02);
}

/**
 * Matches `3D_cottage_game_asset_46a45411.png`:
 * stone foundation plinth, half-timber plaster walls, slate-blue pitched gable roof,
 * round gable attic window, stone side chimney, recessed plank door & mullioned windows.
 */
export function buildCottage(ab: AssetBuilder, root: THREE.Group): void {
  const plaster = ab.mat(PALETTE.plaster, 0.9);
  const stone = ab.mat(PALETTE.stone, 0.92);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const timberLight = ab.mat(PALETTE.timberLight, 0.86);
  const slate = ab.mat(PALETTE.roofSlate, 0.78);
  const slateLight = ab.mat(PALETTE.roofSlateLight, 0.8);
  const iron = ab.mat(PALETTE.iron, 0.5, 0.5);

  const w = 5.4;
  const d = 5.8;
  const wallH = 3.1;
  const skirt = 1.4;

  // Stone foundation plinth (extends below grade so hillside never shows a gap).
  ab.box(root, w + 0.35, 0.7 + skirt, d + 0.35, stone, 0, (0.7 - skirt) * 0.5, 0);
  // Plaster main walls.
  ab.box(root, w, wallH, d, plaster, 0, 0.7 + wallH * 0.5 - 0.15, 0);

  // Corner timber posts & horizontal beams.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ab.box(
        root,
        0.28,
        wallH,
        0.28,
        timber,
        sx * (w * 0.5),
        0.7 + wallH * 0.5 - 0.15,
        sz * (d * 0.5),
      );
    }
    // Side eaves beam
    ab.box(root, 0.22, 0.24, d + 0.2, timber, sx * (w * 0.5), 0.7 + wallH - 0.25, 0);
    // Diagonal corner braces on front
    ab.box(
      root,
      0.16,
      1.0,
      0.16,
      timber,
      sx * (w * 0.5 - 0.38),
      2.9,
      d * 0.5 + 0.04,
      0,
      0,
      sx * -0.78,
    );
  }
  // Front & back top tie beams.
  ab.box(root, w + 0.25, 0.26, 0.26, timber, 0, 0.7 + wallH - 0.25, d * 0.5 + 0.04);
  ab.box(root, w + 0.25, 0.26, 0.26, timber, 0, 0.7 + wallH - 0.25, -d * 0.5 - 0.04);

  // Pitched slate-blue gable roof + subtle shingle ridge accents.
  ab.gableRoof(root, w, d, 2.7, 3.55, slate, plaster, timber, 0.55);
  ab.box(root, w * 0.28, 0.16, d + 0.9, slateLight, -1.6, 5.1, 0, 0, 0, Math.atan2(2.7, w * 0.5));
  ab.box(root, w * 0.28, 0.16, d + 0.9, slateLight, 1.6, 5.1, 0, 0, 0, -Math.atan2(2.7, w * 0.5));

  // Round gable attic window (+Z front).
  const ringGeom = ab.trackGeom(new THREE.TorusGeometry(0.48, 0.08, 6, 14));
  const ring = new THREE.Mesh(ringGeom, timber);
  ring.position.set(0, 4.75, d * 0.5 + 0.06);
  root.add(ring);
  ab.cyl(
    root,
    0.45,
    0.45,
    0.08,
    12,
    ab.mat(PALETTE.glassDark, 0.25, 0.35),
    0,
    4.75,
    d * 0.5 + 0.02,
    Math.PI * 0.5,
  );
  ab.box(root, 0.07, 0.9, 0.12, timber, 0, 4.75, d * 0.5 + 0.05);
  ab.box(root, 0.9, 0.07, 0.12, timber, 0, 4.75, d * 0.5 + 0.05);

  // Recessed wooden front door + stone steps + iron hinge straps.
  ab.box(root, 1.45, 2.15, 0.16, timber, 0, 1.72, d * 0.5 + 0.06);
  ab.box(root, 1.18, 1.98, 0.14, timberLight, 0, 1.66, d * 0.5 + 0.1);
  ab.box(root, 0.65, 0.08, 0.06, iron, -0.22, 2.15, d * 0.5 + 0.19);
  ab.box(root, 0.65, 0.08, 0.06, iron, -0.22, 1.25, d * 0.5 + 0.19);
  ab.box(root, 1.7, 0.28, 0.65, stone, 0, 0.56, d * 0.5 + 0.34);

  // Windows (2 front, 1 side, 1 back).
  addWindow(ab, root, 0.95, 1.0, -1.6, 1.95, d * 0.5 + 0.05);
  addWindow(ab, root, 0.95, 1.0, 1.6, 1.95, d * 0.5 + 0.05);
  addWindow(ab, root, 1.0, 1.0, w * 0.5 + 0.05, 1.95, 0, Math.PI * 0.5);
  addWindow(ab, root, 1.0, 1.0, -w * 0.5 - 0.05, 1.95, 0, -Math.PI * 0.5);
  addWindow(ab, root, 1.0, 1.0, 0, 1.95, -d * 0.5 - 0.05, Math.PI);

  // Tall stone side chimney with rim cap.
  ab.box(root, 0.85, 3.8, 0.85, stone, -1.9, 5.2, -1.2);
  ab.box(root, 1.05, 0.28, 1.05, ab.mat(PALETTE.stoneDark, 0.92), -1.9, 7.15, -1.2);
}

/**
 * Matches `Bakery_cottage_game_asset_1046da15.png`:
 * terracotta tile roof, striped awning, wide bread display window, flower box,
 * hanging sign bracket, door lantern, and attached domed brick bread oven + firewood.
 */
export function buildBakery(ab: AssetBuilder, root: THREE.Group): void {
  const plaster = ab.mat(PALETTE.plasterWarm, 0.9);
  const stone = ab.mat(PALETTE.stone, 0.92);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const timberLight = ab.mat(PALETTE.timberLight, 0.86);
  const clay = ab.mat(PALETTE.roofClay, 0.8);
  const brick = ab.mat(PALETTE.brick, 0.88);
  const bread = ab.mat(PALETTE.bread, 0.85);
  const iron = ab.mat(PALETTE.iron, 0.5, 0.5);

  const w = 6.0;
  const d = 5.8;
  const wallH = 3.25;
  const skirt = 1.4;

  ab.box(root, w + 0.35, 0.72 + skirt, d + 0.35, stone, 0, (0.72 - skirt) * 0.5, 0);
  ab.box(root, w, wallH, d, plaster, 0, 0.72 + wallH * 0.5 - 0.15, 0);

  // Corner timbers & tie beams.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ab.box(
        root,
        0.28,
        wallH,
        0.28,
        timber,
        sx * (w * 0.5),
        0.72 + wallH * 0.5 - 0.15,
        sz * (d * 0.5),
      );
    }
    ab.box(root, 0.24, 0.24, d + 0.2, timber, sx * (w * 0.5), 3.7, 0);
  }
  ab.box(root, w + 0.25, 0.26, 0.26, timber, 0, 3.7, d * 0.5 + 0.04);

  // Warm terracotta pitched roof + brick chimney.
  ab.gableRoof(root, w, d, 2.85, 3.72, clay, plaster, timber, 0.55);
  ab.box(root, 0.9, 3.6, 0.9, stone, -2.0, 5.2, -1.0);
  ab.box(root, 1.1, 0.26, 1.1, ab.mat(PALETTE.stoneDark, 0.92), -2.0, 7.05, -1.0);

  // Striped storefront awning (coral, cream, teal repeating across front).
  const stripeColors = [PALETTE.awningCoral, PALETTE.plaster, PALETTE.awningTeal];
  const stripeCount = 9;
  const awningW = w - 0.4;
  const sw = awningW / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    const sx = -awningW * 0.5 + sw * (i + 0.5);
    const mat = ab.mat(stripeColors[i % 3] ?? PALETTE.awningCoral, 0.85);
    ab.box(root, sw + 0.01, 0.12, 1.35, mat, sx, 2.95, d * 0.5 + 0.58, 0.42);
  }

  // Wide display window with wooden shelves & golden bread loaves inside.
  ab.box(root, 2.75, 1.6, 0.14, ab.mat(PALETTE.glassDark, 0.22, 0.35), -1.0, 1.75, d * 0.5 + 0.02);
  ab.box(root, 2.9, 0.12, 0.26, timber, -1.0, 2.55, d * 0.5 + 0.06);
  ab.box(root, 2.9, 0.14, 0.3, timber, -1.0, 0.95, d * 0.5 + 0.08);
  ab.box(root, 0.12, 1.7, 0.24, timber, -2.4, 1.75, d * 0.5 + 0.06);
  ab.box(root, 0.12, 1.7, 0.24, timber, 0.4, 1.75, d * 0.5 + 0.06);
  // Loaves on two shelves
  for (const sy of [1.3, 1.95]) {
    for (let li = 0; li < 4; li += 1) {
      ab.sphere(root, 0.22, 7, 5, bread, -1.95 + li * 0.62, sy, d * 0.5 + 0.12, 1.15, 0.65, 0.7);
    }
  }

  // Front plank door + glowing lantern.
  ab.box(root, 1.3, 2.15, 0.16, timber, 1.65, 1.72, d * 0.5 + 0.05);
  ab.box(root, 1.05, 1.98, 0.14, timberLight, 1.65, 1.66, d * 0.5 + 0.09);
  ab.box(
    root,
    0.24,
    0.32,
    0.24,
    ab.emissiveMat(PALETTE.glowAmber, 0xffaa3b, 0.9),
    2.55,
    2.15,
    d * 0.5 + 0.22,
  );

  // Upper gable window + flower box with tiny blossoms.
  addWindow(ab, root, 1.05, 0.95, 0, 4.9, d * 0.5 + 0.05);
  ab.box(root, 1.35, 0.26, 0.34, timber, 0, 4.28, d * 0.5 + 0.16);
  for (let fi = 0; fi < 5; fi += 1) {
    const fCol = fi % 2 === 0 ? PALETTE.flowerPink : PALETTE.flowerYellow;
    ab.sphere(root, 0.11, 5, 4, ab.mat(fCol, 0.8), -0.45 + fi * 0.22, 4.46, d * 0.5 + 0.18);
  }

  // Hanging side shop sign on iron bracket (-X side).
  ab.box(root, 0.95, 0.08, 0.08, iron, -w * 0.5 - 0.45, 2.95, d * 0.5 - 0.3);
  ab.box(root, 0.7, 0.55, 0.08, timberLight, -w * 0.5 - 0.55, 2.45, d * 0.5 - 0.3);

  // Attached domed brick bread oven annex (+X side).
  ab.box(
    root,
    2.1,
    1.15 + skirt * 0.6,
    2.3,
    stone,
    w * 0.5 + 1.0,
    (1.15 - skirt * 0.6) * 0.5,
    -0.2,
  );
  ab.sphere(root, 1.05, 10, 7, brick, w * 0.5 + 1.0, 1.15, -0.2, 1.0, 1.1, 1.05);
  ab.box(root, 0.75, 0.55, 0.35, ab.mat(0x281e1a, 0.95), w * 0.5 + 1.0, 1.35, 0.82); // oven mouth
  ab.cyl(root, 0.3, 0.35, 1.9, 8, stone, w * 0.5 + 1.0, 3.0, -0.2);
  ab.box(root, 0.76, 0.18, 0.76, ab.mat(PALETTE.stoneDark, 0.92), w * 0.5 + 1.0, 4.0, -0.2);
  // Firewood log rack tucked beside oven.
  for (let row = 0; row < 2; row += 1) {
    for (let li = 0; li < 4; li += 1) {
      ab.cyl(
        root,
        0.1,
        0.1,
        0.75,
        6,
        timber,
        w * 0.5 + 0.5 + li * 0.22,
        0.2 + row * 0.18,
        1.15,
        Math.PI * 0.5,
      );
    }
  }
}

/**
 * Matches `Weathered_plank_pier_on_posts_e95b02dd.png`:
 * individual plank strips, stringers, heavy corner pilings w/ cross braces & coiled rope.
 */
export function buildPierSection(
  ab: AssetBuilder,
  root: THREE.Group,
  width: number,
  depth: number,
): void {
  const plankA = ab.mat(PALETTE.woodWeathered, 0.9);
  const plankB = ab.mat(0x7c5f42, 0.92);
  const postMat = ab.mat(PALETTE.timber, 0.9);
  const ropeMat = ab.mat(PALETTE.rope, 0.92);
  const ironMat = ab.mat(PALETTE.iron, 0.5, 0.55);

  // Longitudinal stringers underneath.
  for (const sx of [-width * 0.38, 0, width * 0.38]) {
    ab.box(root, 0.22, 0.24, depth - 0.1, postMat, sx, 0.04, 0);
  }

  // Individual crosswise weathered deck planks.
  const plankStep = 0.52;
  const plankCount = Math.max(4, Math.floor(depth / plankStep));
  const actualStep = depth / plankCount;
  for (let i = 0; i < plankCount; i += 1) {
    const z = -depth * 0.5 + actualStep * (i + 0.5);
    const jitterW = i % 3 === 0 ? 0.08 : i % 3 === 1 ? -0.05 : 0.02;
    const mat = i % 2 === 0 ? plankA : plankB;
    ab.box(root, width + jitterW, 0.14, actualStep - 0.06, mat, 0, 0.23, z);
  }

  // Heavy pilings along both sides + coiled mooring rope wraps + cross bracing.
  const pilingSpacing = depth > 6 ? 4 : 1;
  for (let pi = 0; pi <= pilingSpacing; pi += 1) {
    const pz = -depth * 0.5 + 0.45 + ((depth - 0.9) * pi) / pilingSpacing;
    for (const sx of [-1, 1]) {
      const px = sx * (width * 0.5 - 0.18);
      ab.cyl(root, 0.19, 0.22, 2.75, 8, postMat, px, -0.55, pz);
      if (pi === 0 || pi === pilingSpacing) {
        // Rope coil wrapped near top of corner bollards.
        const coilGeom = ab.trackGeom(new THREE.TorusGeometry(0.24, 0.055, 5, 10));
        const coil = new THREE.Mesh(coilGeom, ropeMat);
        coil.position.set(px, 0.55, pz);
        coil.rotation.x = Math.PI * 0.5;
        root.add(coil);
      }
    }
    if (pi < pilingSpacing) {
      ab.box(root, width - 0.4, 0.14, 0.12, postMat, 0, -0.65, pz);
    }
  }

  // Iron mooring cleats near the south tip.
  if (depth > 6) {
    ab.box(root, 0.55, 0.08, 0.14, ironMat, width * 0.34, 0.38, depth * 0.32);
    ab.box(root, 0.16, 0.12, 0.14, ironMat, width * 0.34, 0.32, depth * 0.32);
  }
}

/**
 * Matches `Small_wooden_rowboat_with_oars_3b1b6cfa.png`:
 * curved blue hull, wooden gunwale, inner thwarts, angled oars, and glowing bow lantern post.
 */
export function buildBoat(ab: AssetBuilder, root: THREE.Group, scale = 1.0, isFerry = false): void {
  const hullMat = ab.mat(PALETTE.boatBlue, 0.78);
  const woodMat = ab.mat(PALETTE.timberLight, 0.86);
  const darkWood = ab.mat(PALETTE.timber, 0.88);
  const ironMat = ab.mat(PALETTE.iron, 0.45, 0.55);

  const boat = new THREE.Group();
  boat.scale.setScalar(scale);
  root.add(boat);

  // Pointed hull via extruded top-down silhouette.
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -1.9); // bow tip (-Z)
  hullShape.quadraticCurveTo(0.82, -0.9, 0.76, 0.4);
  hullShape.quadraticCurveTo(0.7, 1.45, 0.42, 1.75);
  hullShape.lineTo(-0.42, 1.75);
  hullShape.quadraticCurveTo(-0.7, 1.45, -0.76, 0.4);
  hullShape.quadraticCurveTo(-0.82, -0.9, 0, -1.9);

  const hullGeom = ab.trackGeom(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  hullGeom.rotateX(Math.PI * 0.5);
  const hull = new THREE.Mesh(hullGeom, hullMat);
  hull.position.set(0, 0.34, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Inner wooden deck / gunwale rim.
  ab.box(boat, 1.24, 0.08, 2.55, darkWood, 0, 0.08, 0.1);
  // Thwart benches.
  ab.box(boat, 1.32, 0.08, 0.36, woodMat, 0, 0.36, -0.45);
  ab.box(boat, 1.24, 0.08, 0.38, woodMat, 0, 0.36, 0.65);

  if (isFerry) {
    // Larger ferry passenger shelter canopy.
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.35, 0.9]) {
        ab.box(boat, 0.1, 1.15, 0.1, darkWood, sx, 0.92, sz);
      }
    }
    ab.box(boat, 1.3, 0.1, 1.5, ab.mat(PALETTE.roofSlate, 0.8), 0, 1.52, 0.28);
  } else {
    // Two angled wooden oars seated on oarlocks.
    for (const sx of [-1, 1]) {
      ab.box(boat, 0.12, 0.12, 0.12, ironMat, sx * 0.72, 0.48, 0.12);
      ab.box(boat, 0.06, 0.06, 1.85, woodMat, sx * 0.62, 0.58, 0.55, 0.18, sx * 0.35);
      ab.box(boat, 0.18, 0.04, 0.52, woodMat, sx * 0.96, 0.44, 1.35, 0.18, sx * 0.35);
    }
  }

  // Bow lantern post + hanging glowing lantern.
  ab.box(boat, 0.11, 1.15, 0.11, darkWood, 0, 0.92, -1.52);
  ab.box(boat, 0.1, 0.1, 0.48, darkWood, 0, 1.4, -1.72);
  ab.box(boat, 0.2, 0.28, 0.2, ab.emissiveMat(PALETTE.glowAmber, 0xffb347, 1.1), 0, 1.16, -1.9);
}

/**
 * Matches the stone well from `Village_prop_set_3D_models_ce59eaf8.png`.
 */
export function buildWell(ab: AssetBuilder, root: THREE.Group): void {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const stoneDark = ab.mat(PALETTE.stoneDark, 0.92);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const clay = ab.mat(PALETTE.roofClay, 0.8);

  // Outer stone ring + coping lip + dark water disc.
  ab.cyl(root, 1.02, 1.08, 0.92, 12, stone, 0, 0.46, 0);
  const copingGeom = ab.trackGeom(new THREE.TorusGeometry(0.95, 0.13, 6, 12));
  const coping = new THREE.Mesh(copingGeom, stoneDark);
  coping.position.y = 0.94;
  coping.rotation.x = Math.PI * 0.5;
  root.add(coping);
  ab.cyl(root, 0.82, 0.82, 0.05, 10, ab.mat(0x284754, 0.2, 0.3), 0, 0.72, 0);

  // Timber roof posts, crank axle, rope bucket.
  ab.box(root, 0.15, 1.85, 0.15, timber, -0.84, 1.8, 0);
  ab.box(root, 0.15, 1.85, 0.15, timber, 0.84, 1.8, 0);
  ab.cyl(root, 0.06, 0.06, 1.9, 6, timber, 0, 2.05, 0, 0, 0, Math.PI * 0.5);
  ab.cyl(root, 0.16, 0.13, 0.28, 8, ab.mat(PALETTE.timberLight, 0.86), 0, 1.48, 0);

  // Pitched shingle gable roof.
  ab.box(root, 2.15, 0.14, 1.32, clay, 0, 2.86, 0.46, 0.62);
  ab.box(root, 2.15, 0.14, 1.32, clay, 0, 2.86, -0.46, -0.62);
  ab.box(root, 2.24, 0.18, 0.2, timber, 0, 3.25, 0);
}

/**
 * Matches `Village_great_lamp_asset_a21c57ac.png`:
 * tiered stone plinth, flanged octagonal iron post, scroll arms, hanging brass bell,
 * tapered glass housing, and stepped brass cap finial.
 */
export function buildVillageLamp(
  ab: AssetBuilder,
  root: THREE.Group,
): { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const iron = ab.mat(PALETTE.iron, 0.52, 0.5);
  const brass = ab.mat(PALETTE.brass, 0.35, 0.72);

  // Tiered stone plinth.
  ab.box(root, 0.98, 0.35, 0.98, stone, 0, 0.175, 0);
  ab.box(root, 0.78, 0.42, 0.78, stone, 0, 0.56, 0);
  ab.box(root, 0.55, 0.12, 0.55, iron, 0, 0.82, 0);

  // Tapered flanged iron shaft + mid collar.
  ab.cyl(root, 0.1, 0.15, 2.15, 8, iron, 0, 1.92, 0);
  ab.box(root, 0.3, 0.16, 0.3, iron, 0, 1.65, 0);

  // Ornate cross-arms + hanging brass bell.
  ab.box(root, 1.15, 0.09, 0.09, iron, 0, 2.65, 0);
  ab.cone(root, 0.18, 0.28, 8, brass, 0.48, 2.38, 0);
  ab.cyl(root, 0.03, 0.03, 0.16, 6, iron, 0.48, 2.58, 0);

  // Tapered lantern housing + brass stepped cap & finial.
  const bulbMat = ab.emissiveMat(0x62707a, 0x000000, 0.0);
  const bulbGeom = ab.trackGeom(new THREE.CylinderGeometry(0.32, 0.22, 0.65, 4));
  const bulb = new THREE.Mesh(bulbGeom, bulbMat);
  bulb.position.set(0, 3.32, 0);
  bulb.rotation.y = Math.PI * 0.25;
  root.add(bulb);

  ab.box(root, 0.52, 0.1, 0.52, iron, 0, 2.98, 0);
  ab.cone(root, 0.48, 0.42, 4, brass, 0, 3.85, 0, Math.PI * 0.25);
  ab.sphere(root, 0.09, 6, 5, brass, 0, 4.12, 0);

  const haloGeom = ab.trackGeom(new THREE.SphereGeometry(1.35, 10, 8));
  const haloMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(haloGeom, haloMat);
  halo.position.y = 3.35;
  halo.visible = false;
  root.add(halo);
  return { bulbMat, halo };
}

/**
 * Adds grounded dressing props (crates, barrels, bench, bread stall, dock buoys)
 * matching `Village_prop_set` and `Dock_prop_set`.
 */
export function buildVillageAndDockProps(ab: AssetBuilder, group: THREE.Group): void {
  const wood = ab.mat(PALETTE.timberLight, 0.86);
  const woodDark = ab.mat(PALETTE.timber, 0.88);
  const iron = ab.mat(PALETTE.iron, 0.48, 0.55);
  const bread = ab.mat(PALETTE.bread, 0.85);
  const awningCream = ab.mat(PALETTE.plaster, 0.88);
  const awningClay = ab.mat(PALETTE.awningCoral, 0.85);

  const addCrate = (x: number, y: number, z: number, ry = 0, s = 1): void => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    ab.box(g, 0.72, 0.72, 0.72, wood, 0, 0.36, 0);
    ab.box(g, 0.76, 0.08, 0.76, woodDark, 0, 0.68, 0);
    ab.box(g, 0.76, 0.08, 0.76, woodDark, 0, 0.04, 0);
    group.add(g);
  };

  const addBarrel = (x: number, y: number, z: number): void => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    ab.cyl(g, 0.28, 0.28, 0.78, 8, wood, 0, 0.39, 0);
    ab.cyl(g, 0.31, 0.31, 0.06, 8, iron, 0, 0.18, 0);
    ab.cyl(g, 0.31, 0.31, 0.06, 8, iron, 0, 0.62, 0);
    group.add(g);
  };

  const addBench = (x: number, y: number, z: number, ry: number): void => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    ab.box(g, 1.55, 0.08, 0.45, wood, 0, 0.42, 0);
    ab.box(g, 1.55, 0.36, 0.07, wood, 0, 0.7, -0.2);
    ab.box(g, 0.1, 0.42, 0.4, woodDark, -0.62, 0.21, 0);
    ab.box(g, 0.1, 0.42, 0.4, woodDark, 0.62, 0.21, 0);
    group.add(g);
  };

  // Dock crates, barrels & fishing floats.
  addCrate(-1.1, 0.7, 46.8, 0.2);
  addCrate(-1.1, 0.7, 47.7, -0.1, 0.85);
  addBarrel(1.15, 0.7, 46.2);
  addBarrel(1.15, 0.7, 46.9);

  // Village Square crates, barrels, benches & market bread stall.
  addCrate(5.8, 1.6, 20.6, 0.3);
  addBarrel(6.6, 1.6, 20.3);
  addCrate(-6.2, 1.6, 20.4, -0.2);
  addBarrel(-6.9, 1.6, 20.8);
  addBench(-2.8, 1.6, 23.2, 0.6);
  addBench(4.6, 1.6, 29.4, -0.95);

  // Bread market stall beside Bakery.
  const stall = new THREE.Group();
  stall.position.set(6.2, 1.6, 25.0);
  stall.rotation.y = -Math.PI * 0.45;
  ab.box(stall, 2.2, 0.82, 0.95, woodDark, 0, 0.41, 0);
  ab.box(stall, 0.1, 1.9, 0.1, woodDark, -1.0, 1.35, -0.4);
  ab.box(stall, 0.1, 1.9, 0.1, woodDark, 1.0, 1.35, -0.4);
  ab.box(stall, 0.1, 1.6, 0.1, woodDark, -1.0, 1.2, 0.4);
  ab.box(stall, 0.1, 1.6, 0.1, woodDark, 1.0, 1.2, 0.4);
  for (let i = 0; i < 5; i += 1) {
    ab.box(
      stall,
      0.46,
      0.08,
      1.25,
      i % 2 === 0 ? awningClay : awningCream,
      -0.92 + i * 0.46,
      2.18,
      0.05,
      0.28,
    );
  }
  for (let li = 0; li < 4; li += 1) {
    ab.sphere(stall, 0.18, 6, 4, bread, -0.68 + li * 0.45, 0.92, 0.08, 1.15, 0.65, 0.75);
  }
  group.add(stall);

  // Crossroads signpost near Village north-west exit.
  const sign = new THREE.Group();
  sign.position.set(-4.6, 1.6, 21.8);
  sign.rotation.y = 0.2;
  ab.box(sign, 0.16, 2.0, 0.16, woodDark, 0, 1.0, 0);
  ab.box(sign, 0.95, 0.24, 0.08, wood, 0.35, 1.72, 0.08, 0, -0.2);
  ab.box(sign, 0.95, 0.24, 0.08, wood, -0.35, 1.42, 0.08, 0, 0.3);
  group.add(sign);
}
