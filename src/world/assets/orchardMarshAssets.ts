import * as THREE from 'three';
import { PALETTE, type AssetBuilder } from './geometryHelpers';

/**
 * Matches `Windmill_3D_game_asset_be8e7f08.png`:
 * stone foundation plinth, tapered stone tower, arched plank door, wrap-around
 * wooden balcony w/ balusters, conical terracotta roof, iron weathervane,
 * and 4-blade lattice wooden sails with cream canvas panels.
 */
export function buildWindmill(ab: AssetBuilder, root: THREE.Group): THREE.Group {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const stoneDark = ab.mat(PALETTE.stoneDark, 0.92);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const timberLight = ab.mat(PALETTE.timberLight, 0.86);
  const clay = ab.mat(PALETTE.roofClay, 0.8);
  const iron = ab.mat(PALETTE.iron, 0.45, 0.55);
  const sailCream = ab.mat(PALETTE.sailCream, 0.92);

  const skirt = 1.6;
  // Stone base plinth extending cleanly into hill slope.
  ab.cyl(root, 3.05, 3.2, 0.95 + skirt, 12, stoneDark, 0, (0.95 - skirt) * 0.5, 0);
  // Lower tapered stone shaft + upper tapered shaft.
  ab.cyl(root, 2.55, 3.0, 3.2, 12, stone, 0, 2.4, 0);
  ab.cyl(root, 2.1, 2.55, 3.4, 12, stone, 0, 5.65, 0);

  // Wrap-around wooden balcony deck + handrail + 12 balusters.
  ab.cyl(root, 3.18, 3.1, 0.24, 12, timber, 0, 3.85, 0);
  const railGeom = ab.trackGeom(new THREE.TorusGeometry(3.05, 0.09, 5, 14));
  const rail = new THREE.Mesh(railGeom, timberLight);
  rail.position.y = 4.78;
  rail.rotation.x = Math.PI * 0.5;
  rail.castShadow = true;
  root.add(rail);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ab.box(root, 0.12, 0.92, 0.12, timber, Math.cos(a) * 3.02, 4.35, Math.sin(a) * 3.02);
  }

  // Conical terracotta tile roof + cap.
  ab.cone(root, 2.85, 3.25, 12, clay, 0, 8.9, 0);
  ab.cyl(root, 2.4, 2.7, 0.35, 12, timber, 0, 7.3, 0);

  // Iron weathervane at peak.
  ab.cyl(root, 0.05, 0.06, 1.5, 6, iron, 0, 11.15, 0);
  ab.box(root, 1.15, 0.07, 0.07, iron, 0, 11.65, 0);
  ab.box(root, 0.07, 0.07, 0.9, iron, 0, 11.65, 0);
  ab.box(root, 0.38, 0.28, 0.05, iron, -0.45, 11.65, 0);

  // Front arched plank door + stone step + side/upper arched windows.
  ab.box(root, 1.35, 2.05, 0.28, timber, 0, 1.4, 2.82);
  ab.box(root, 1.05, 1.85, 0.2, timberLight, 0, 1.35, 2.9);
  ab.box(root, 1.65, 0.28, 0.72, stoneDark, 0, 0.28, 3.08);
  ab.box(root, 0.75, 1.05, 0.25, ab.mat(PALETTE.glassDark, 0.3, 0.3), 0, 5.55, 2.34);
  ab.box(root, 0.95, 0.14, 0.34, timber, 0, 5.02, 2.38);

  // Windmill axle dormer housing + rotating 4-blade lattice sails.
  ab.box(root, 0.95, 0.95, 1.25, timber, 0, 7.6, 2.1);
  const sails = new THREE.Group();
  sails.position.set(0, 7.6, 2.75);
  ab.cyl(sails, 0.36, 0.36, 0.45, 8, iron, 0, 0, 0, Math.PI * 0.5);

  for (let i = 0; i < 4; i += 1) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    // Main spar
    ab.box(blade, 0.18, 4.9, 0.16, timber, 0, 2.45, 0);
    // Crossbars (lattice frame)
    for (let bi = 0; bi < 4; bi += 1) {
      ab.box(blade, 1.12, 0.08, 0.08, timberLight, 0.52, 1.45 + bi * 1.05, 0.04);
    }
    ab.box(blade, 0.08, 3.5, 0.08, timberLight, 1.04, 3.02, 0.04);
    // Cream canvas cloth panel
    ab.box(blade, 0.92, 3.3, 0.04, sailCream, 0.54, 3.02, 0.08);
    sails.add(blade);
  }
  root.add(sails);
  return sails;
}

/**
 * Matches `Windmill_crank_on_wooden_frame_6e84b3ce.png`:
 * wooden A-frame trestle, spoked iron flywheel, meshed gears, crank handle.
 */
export function buildWindmillCrank(ab: AssetBuilder, root: THREE.Group): void {
  const wood = ab.mat(PALETTE.timber, 0.88);
  const woodLight = ab.mat(PALETTE.timberLight, 0.86);
  const iron = ab.mat(PALETTE.iron, 0.45, 0.65);

  // Base skids & A-frame trestles.
  for (const sx of [-0.46, 0.46]) {
    ab.box(root, 0.16, 0.14, 1.1, wood, sx, 0.07, 0);
    ab.box(root, 0.14, 1.15, 0.14, wood, sx, 0.6, 0);
    ab.box(root, 0.12, 0.85, 0.12, wood, sx, 0.42, -0.26, 0.52);
    ab.box(root, 0.12, 0.85, 0.12, wood, sx, 0.42, 0.26, -0.52);
  }
  ab.box(root, 1.05, 0.14, 0.14, wood, 0, 0.42, 0);

  // Main axle & spoked iron flywheel (+Z front).
  ab.cyl(root, 0.06, 0.06, 1.25, 8, iron, 0, 1.0, 0, 0, 0, Math.PI * 0.5);
  const wheelGeom = ab.trackGeom(new THREE.TorusGeometry(0.56, 0.06, 6, 16));
  const wheel = new THREE.Mesh(wheelGeom, iron);
  wheel.position.set(0, 1.05, 0.26);
  wheel.castShadow = true;
  root.add(wheel);
  for (let si = 0; si < 3; si += 1) {
    ab.box(root, 1.08, 0.06, 0.05, iron, 0, 1.05, 0.26, 0, 0, (si * Math.PI) / 3);
  }

  // Rear meshed gear & side hand crank handle.
  ab.cyl(root, 0.28, 0.28, 0.09, 12, iron, 0.22, 0.68, -0.2, Math.PI * 0.5);
  ab.cyl(root, 0.2, 0.2, 0.09, 10, iron, 0.22, 1.05, -0.2, Math.PI * 0.5);
  ab.box(root, 0.08, 0.36, 0.08, iron, 0.62, 0.84, 0);
  ab.cyl(root, 0.05, 0.05, 0.28, 6, woodLight, 0.76, 0.68, 0, 0, 0, Math.PI * 0.5);
}

/**
 * Timber orchard storage shed matching `Orchard_with_apple_trees_windmill_d85f75fa.png`.
 */
export function buildOrchardShed(ab: AssetBuilder, root: THREE.Group): void {
  const wood = ab.mat(PALETTE.woodWeathered, 0.9);
  const darkWood = ab.mat(PALETTE.timber, 0.88);
  const roof = ab.mat(PALETTE.roofSlate, 0.82);
  const apple = ab.mat(PALETTE.apple, 0.72);
  const skirt = 1.4;

  ab.box(root, 4.2, 0.4 + skirt, 3.6, ab.mat(PALETTE.stoneDark, 0.92), 0, (0.4 - skirt) * 0.5, 0);
  ab.box(root, 4.0, 2.2, 3.4, wood, 0, 1.45, 0);
  ab.gableRoof(root, 4.0, 3.4, 1.45, 2.55, roof, wood, darkWood, 0.45);
  ab.box(root, 1.65, 1.85, 0.14, darkWood, 0, 1.25, 1.72);

  // Small crate of red apples beside the shed door.
  ab.box(root, 0.75, 0.55, 0.75, ab.mat(PALETTE.timberLight, 0.86), 1.45, 0.62, 2.05);
  for (let i = 0; i < 4; i += 1) {
    ab.sphere(root, 0.13, 5, 4, apple, 1.3 + (i % 2) * 0.28, 0.92, 1.92 + Math.floor(i / 2) * 0.26);
  }
}

/**
 * Matches `Iron_lamp_game_asset_design_95a0afbb.png`:
 * stone base, vine-wrapped iron post, apple finial & hanging apple charm.
 */
export function buildOrchardLamp(
  ab: AssetBuilder,
  root: THREE.Group,
): { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const iron = ab.mat(PALETTE.iron, 0.5, 0.52);
  const vine = ab.mat(PALETTE.foliageApple, 0.82);
  const apple = ab.mat(PALETTE.apple, 0.7);

  ab.box(root, 0.92, 0.45, 0.92, stone, 0, 0.225, 0);
  ab.cyl(root, 0.11, 0.16, 2.45, 8, iron, 0, 1.65, 0);
  ab.box(root, 1.05, 0.09, 0.09, iron, 0, 2.65, 0);
  // Hanging apple charm & spiraled vine accent.
  ab.sphere(root, 0.14, 6, 5, apple, 0.46, 2.4, 0);
  const spiralGeom = ab.trackGeom(new THREE.TorusGeometry(0.18, 0.035, 5, 10));
  for (let vi = 0; vi < 3; vi += 1) {
    const loop = new THREE.Mesh(spiralGeom, vine);
    loop.position.set(0, 1.05 + vi * 0.55, 0);
    loop.rotation.set(0.95, vi * 1.1, 0);
    root.add(loop);
  }

  const bulbMat = ab.emissiveMat(0x62707a, 0x000000, 0.0);
  const bulb = new THREE.Mesh(
    ab.trackGeom(new THREE.CylinderGeometry(0.32, 0.22, 0.65, 4)),
    bulbMat,
  );
  bulb.position.set(0, 3.25, 0);
  bulb.rotation.y = Math.PI * 0.25;
  root.add(bulb);
  ab.cone(root, 0.48, 0.4, 4, iron, 0, 3.75, 0, Math.PI * 0.25);
  ab.sphere(root, 0.14, 6, 5, apple, 0, 4.05, 0); // apple finial

  const haloMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(ab.trackGeom(new THREE.SphereGeometry(1.35, 10, 8)), haloMat);
  halo.position.y = 3.28;
  halo.visible = false;
  root.add(halo);
  return { bulbMat, halo };
}

/**
 * Matches `Leaning_marsh_lamp_game_asset_e0f23398.png`:
 * mossy boulder anchor, crooked leaning iron shaft, cattails & tapered lantern.
 */
export function buildMarshLamp(
  ab: AssetBuilder,
  root: THREE.Group,
): { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const rock = ab.mat(PALETTE.stoneMoss, 0.92);
  const iron = ab.mat(PALETTE.iron, 0.55, 0.48);
  const reed = ab.mat(PALETTE.foliageMarsh, 0.88);
  const cattail = ab.mat(PALETTE.timber, 0.9);

  ab.sphere(root, 0.72, 7, 5, rock, 0, 0.3, 0, 1.15, 0.75, 1.1);
  // Subtle leaning lamp group.
  const lean = new THREE.Group();
  lean.rotation.z = 0.09;
  root.add(lean);

  ab.cyl(lean, 0.09, 0.14, 2.5, 7, iron, 0, 1.55, 0);
  ab.box(lean, 0.65, 0.08, 0.08, iron, 0.15, 2.6, 0);

  // Flanking cattails rising from the mossy boulder.
  for (const [cx, cz] of [
    [-0.55, 0.25],
    [0.52, -0.22],
  ] as const) {
    ab.cyl(root, 0.025, 0.035, 1.45, 5, reed, cx, 0.85, cz);
    ab.cyl(root, 0.075, 0.075, 0.28, 6, cattail, cx, 1.42, cz);
  }

  const bulbMat = ab.emissiveMat(0x62707a, 0x000000, 0.0);
  const bulb = new THREE.Mesh(
    ab.trackGeom(new THREE.CylinderGeometry(0.32, 0.22, 0.65, 4)),
    bulbMat,
  );
  bulb.position.set(0, 3.1, 0);
  bulb.rotation.y = Math.PI * 0.25;
  lean.add(bulb);
  ab.cone(lean, 0.48, 0.4, 4, ab.mat(PALETTE.brass, 0.4, 0.65), 0, 3.6, 0, Math.PI * 0.25);

  const haloMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(ab.trackGeom(new THREE.SphereGeometry(1.35, 10, 8)), haloMat);
  halo.position.y = 3.12;
  halo.visible = false;
  lean.add(halo);
  return { bulbMat, halo };
}
