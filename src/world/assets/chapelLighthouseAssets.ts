import * as THREE from 'three';
import { PALETTE, type AssetBuilder } from './geometryHelpers';

/**
 * Matches `Chapel_ruins_3D_model_0ebd6b22.png` + `Ruined_stone_chapel_at_dusk_4589b393.png`:
 * hollow stone ruins with Gothic arched entrance gable + circular rose window,
 * double-arch open side arcades, corner buttresses, jagged rear gable, altar & mossy ivy.
 */
export function buildChapelRuins(ab: AssetBuilder, root: THREE.Group): void {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const stoneDark = ab.mat(PALETTE.stoneDark, 0.92);
  const ivy = ab.mat(PALETTE.moss, 0.88);
  const skirt = 1.2;

  // Raised stone floor slab + front entrance steps.
  ab.box(root, 9.2, 0.4 + skirt, 11.5, stoneDark, 0, (0.4 - skirt) * 0.5, 0);
  ab.box(root, 3.4, 0.22, 0.8, stone, 0, 0.11, 6.05);

  // Front gable wall (+Z) carved with a TRUE pointed arch doorway & circular rose window!
  const frontShape = new THREE.Shape();
  frontShape.moveTo(-4.6, 0);
  frontShape.lineTo(4.6, 0);
  frontShape.lineTo(4.6, 5.2);
  frontShape.lineTo(0, 8.8);
  frontShape.lineTo(-4.6, 5.2);
  frontShape.closePath();

  const doorHole = new THREE.Path();
  doorHole.moveTo(-1.55, 0);
  doorHole.lineTo(-1.55, 2.95);
  doorHole.quadraticCurveTo(-1.45, 4.15, 0, 4.6);
  doorHole.quadraticCurveTo(1.45, 4.15, 1.55, 2.95);
  doorHole.lineTo(1.55, 0);
  doorHole.closePath();
  frontShape.holes.push(doorHole);

  const roseHole = new THREE.Path();
  roseHole.absarc(0, 6.15, 0.85, 0, Math.PI * 2, true);
  frontShape.holes.push(roseHole);

  const frontGeom = ab.trackGeom(
    new THREE.ExtrudeGeometry(frontShape, { depth: 0.95, bevelEnabled: false }),
  );
  const frontWall = new THREE.Mesh(frontGeom, stone);
  frontWall.position.set(0, 0.4, 4.78);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  root.add(frontWall);

  // Rear jagged ruined gable (-Z) with matching rose window.
  const backShape = new THREE.Shape();
  backShape.moveTo(-4.6, 0);
  backShape.lineTo(4.6, 0);
  backShape.lineTo(4.6, 5.8);
  backShape.lineTo(2.4, 6.4);
  backShape.lineTo(1.1, 7.6);
  backShape.lineTo(-0.5, 7.9);
  backShape.lineTo(-2.2, 6.0);
  backShape.lineTo(-4.6, 4.8);
  backShape.closePath();
  const backRose = new THREE.Path();
  backRose.absarc(0, 5.2, 0.78, 0, Math.PI * 2, true);
  backShape.holes.push(backRose);

  const backGeom = ab.trackGeom(
    new THREE.ExtrudeGeometry(backShape, { depth: 0.95, bevelEnabled: false }),
  );
  const backWall = new THREE.Mesh(backGeom, stone);
  backWall.position.set(0, 0.4, -5.73);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  root.add(backWall);

  // Side double-arch arcade walls (left & right).
  for (const sx of [-1, 1]) {
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-5.25, 0);
    sideShape.lineTo(5.25, 0);
    sideShape.lineTo(5.25, sx < 0 ? 4.6 : 4.2);
    sideShape.lineTo(1.8, sx < 0 ? 4.9 : 3.9);
    sideShape.lineTo(-0.4, sx < 0 ? 4.1 : 3.6);
    sideShape.lineTo(-3.2, sx < 0 ? 4.8 : 4.4);
    sideShape.lineTo(-5.25, sx < 0 ? 4.5 : 4.1);
    sideShape.closePath();

    for (const ac of [-2.4, 2.2]) {
      const arch = new THREE.Path();
      arch.moveTo(ac - 1.25, 0.8);
      arch.lineTo(ac - 1.25, 2.55);
      arch.quadraticCurveTo(ac - 1.1, 3.4, ac, 3.65);
      arch.quadraticCurveTo(ac + 1.1, 3.4, ac + 1.25, 2.55);
      arch.lineTo(ac + 1.25, 0.8);
      arch.closePath();
      sideShape.holes.push(arch);
    }

    const sideGeom = ab.trackGeom(
      new THREE.ExtrudeGeometry(sideShape, { depth: 0.85, bevelEnabled: false }),
    );
    sideGeom.rotateY(Math.PI * 0.5);
    const sideWall = new THREE.Mesh(sideGeom, stone);
    sideWall.position.set(sx < 0 ? -4.6 : 3.75, 0.4, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    root.add(sideWall);
  }

  // Corner buttresses + mossy ivy drapes.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ab.box(root, 1.05, 4.1, 1.05, stoneDark, sx * 4.55, 2.45, sz * 5.2);
      ab.box(root, 1.25, 1.8, 1.25, stoneDark, sx * 4.65, 1.3, sz * 5.25);
    }
  }
  // Organic clustered ivy vines cascading across stonework (matching Chapel_ruins_3D_model).
  const ivyClusters: [number, number, number, number][] = [
    [2.6, 5.2, 5.76, 0.62],
    [3.1, 4.5, 5.76, 0.54],
    [2.85, 3.85, 5.76, 0.48],
    [3.35, 3.35, 5.76, 0.42],
    [-2.9, 3.1, 5.76, 0.56],
    [-3.3, 2.45, 5.76, 0.46],
    [-2.75, 1.9, 5.76, 0.4],
    [-3.25, 1.35, 5.76, 0.36],
    [-4.68, 3.7, 2.2, 0.55],
    [-4.68, 3.15, 1.75, 0.44],
    [4.68, 3.15, -1.4, 0.5],
    [4.68, 2.65, -1.85, 0.42],
  ];
  for (const [ix, iy, iz, ir] of ivyClusters) {
    ab.sphere(root, ir, 6, 4, ivy, ix, iy, iz, 1.15, 0.85, 0.42);
  }

  // Small stone altar pedestal inside rear nave.
  ab.box(root, 2.2, 0.95, 1.0, stoneDark, 0, 0.88, -4.35);
}

/**
 * Matches `Chapel_mirror_on_stone_pedestal_cfb3fb2f.png`:
 * octagonal Gothic stone pedestal, brass geared yoke + side hand crank, round framed mirror.
 */
export function buildChapelMirror(ab: AssetBuilder, root: THREE.Group): void {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const stoneDark = ab.mat(PALETTE.stoneDark, 0.92);
  const brass = ab.mat(PALETTE.brass, 0.34, 0.72);
  const glass = ab.mat(PALETTE.glassReflect, 0.12, 0.85);

  // Stepped octagonal pedestal.
  ab.cyl(root, 0.56, 0.62, 0.22, 8, stoneDark, 0, 0.11, 0);
  ab.cyl(root, 0.44, 0.46, 0.82, 8, stone, 0, 0.63, 0);
  ab.cyl(root, 0.54, 0.5, 0.16, 8, stoneDark, 0, 1.12, 0);

  // Brass gear mount + crank arm + U-yoke.
  ab.cyl(root, 0.24, 0.28, 0.14, 10, brass, 0, 1.27, 0);
  ab.cyl(root, 0.08, 0.08, 0.35, 8, brass, 0, 1.46, 0);
  ab.box(root, 0.32, 0.06, 0.06, brass, 0.24, 1.46, 0);
  ab.box(root, 0.06, 0.18, 0.06, brass, 0.38, 1.38, 0);

  const yokeGeom = ab.trackGeom(new THREE.TorusGeometry(0.64, 0.055, 6, 14, Math.PI));
  const yoke = new THREE.Mesh(yokeGeom, brass);
  yoke.position.set(0, 2.02, 0);
  yoke.rotation.z = Math.PI;
  root.add(yoke);

  // Round brass-framed reflective mirror disc.
  const rimGeom = ab.trackGeom(new THREE.TorusGeometry(0.55, 0.07, 6, 16));
  const rim = new THREE.Mesh(rimGeom, brass);
  rim.position.set(0, 2.05, 0);
  rim.castShadow = true;
  root.add(rim);
  ab.cyl(root, 0.51, 0.51, 0.1, 16, glass, 0, 2.05, 0, Math.PI * 0.5);
}

/**
 * Matches `Chapel_lamp_game_asset_913cd977.png`:
 * Gothic stone plinth, pointed iron arch frame surrounding the lantern.
 */
export function buildChapelLamp(
  ab: AssetBuilder,
  root: THREE.Group,
): { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const iron = ab.mat(PALETTE.iron, 0.48, 0.55);
  const brass = ab.mat(PALETTE.brass, 0.38, 0.7);

  ab.box(root, 0.96, 0.6, 0.96, stone, 0, 0.3, 0);
  ab.cyl(root, 0.11, 0.15, 2.1, 8, iron, 0, 1.62, 0);
  ab.box(root, 1.05, 0.09, 0.09, iron, 0, 2.55, 0);

  // Pointed Gothic outer arch frame.
  ab.box(root, 0.08, 1.05, 0.08, iron, -0.46, 3.08, 0);
  ab.box(root, 0.08, 1.05, 0.08, iron, 0.46, 3.08, 0);
  ab.box(root, 0.08, 0.72, 0.08, iron, -0.24, 3.78, 0, 0, 0, -0.68);
  ab.box(root, 0.08, 0.72, 0.08, iron, 0.24, 3.78, 0, 0, 0, 0.68);

  const bulbMat = ab.emissiveMat(0x62707a, 0x000000, 0.0);
  const bulb = new THREE.Mesh(
    ab.trackGeom(new THREE.CylinderGeometry(0.28, 0.2, 0.62, 4)),
    bulbMat,
  );
  bulb.position.set(0, 3.12, 0);
  bulb.rotation.y = Math.PI * 0.25;
  root.add(bulb);
  ab.cone(root, 0.4, 0.35, 4, brass, 0, 3.55, 0, Math.PI * 0.25);

  const haloMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffc864,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(ab.trackGeom(new THREE.SphereGeometry(1.4, 10, 8)), haloMat);
  halo.position.y = 3.18;
  halo.visible = false;
  root.add(halo);
  return { bulbMat, halo };
}

/**
 * Matches `Lighthouse_game_asset_views_77c669db.png`:
 * stone base skirt, tapered cream tower w/ teal band, pedimented wooden door,
 * recessed windows, corbeled gallery deck + railing balusters, glazed lantern room,
 * domed cap + lightning finial, and rotating light beam cone.
 */
export function buildLighthouse(ab: AssetBuilder, root: THREE.Group): THREE.Group {
  const stone = ab.mat(PALETTE.stoneDark, 0.92);
  const cream = ab.mat(PALETTE.creamLighthouse, 0.85);
  const teal = ab.mat(PALETTE.tealStripe, 0.78);
  const slate = ab.mat(PALETTE.roofSlate, 0.76);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const copper = ab.mat(PALETTE.roofClayDark, 0.45, 0.5);

  const skirt = 1.6;
  // Rough stone foundation plinth.
  ab.cyl(root, 2.75, 2.95, 1.05 + skirt, 12, stone, 0, (1.05 - skirt) * 0.5, 0);
  // Lower cream shaft, teal mid band, upper cream shaft.
  ab.cyl(root, 2.15, 2.7, 6.2, 14, cream, 0, 4.1, 0);
  ab.cyl(root, 1.88, 2.15, 3.0, 14, teal, 0, 8.7, 0);
  ab.cyl(root, 1.68, 1.88, 2.6, 14, cream, 0, 11.5, 0);

  // Pedimented front doorway + stone step (+Z south toward island!).
  ab.box(root, 1.55, 2.25, 0.45, stone, 0, 1.85, 2.48);
  ab.box(root, 1.05, 1.9, 0.35, timber, 0, 1.72, 2.62);
  ab.cone(root, 1.25, 0.65, 4, stone, 0, 3.25, 2.52, Math.PI * 0.25);
  ab.box(root, 1.75, 0.28, 0.85, stone, 0, 0.62, 2.86);

  // Recessed shaft windows.
  ab.box(root, 0.68, 0.92, 0.28, ab.mat(PALETTE.glassDark, 0.25, 0.35), 0, 10.9, 1.75);
  ab.box(root, 0.85, 0.14, 0.34, stone, 0, 10.42, 1.78);
  ab.box(root, 0.68, 0.92, 0.28, ab.mat(PALETTE.glassDark, 0.25, 0.35), 2.15, 5.2, 0);

  // Corbeled gallery walkway + 12 balusters + handrail ring.
  ab.cyl(root, 2.35, 1.75, 0.55, 14, teal, 0, 12.85, 0);
  ab.cyl(root, 2.45, 2.4, 0.24, 14, slate, 0, 13.2, 0);
  const railGeom = ab.trackGeom(new THREE.TorusGeometry(2.35, 0.08, 5, 16));
  const rail = new THREE.Mesh(railGeom, slate);
  rail.position.y = 14.08;
  rail.rotation.x = Math.PI * 0.5;
  root.add(rail);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ab.box(root, 0.1, 0.82, 0.1, slate, Math.cos(a) * 2.34, 13.68, Math.sin(a) * 2.34);
  }

  // Glazed glowing lantern room.
  const lanternMat = ab.emissiveMat(PALETTE.glowAmber, 0xffb84d, 0.9);
  ab.cyl(root, 1.2, 1.2, 1.95, 10, lanternMat, 0, 14.25, 0);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ab.box(root, 0.12, 2.0, 0.12, slate, Math.cos(a) * 1.22, 14.25, Math.sin(a) * 1.22);
  }

  // Domed cap + lightning finial.
  ab.cone(root, 1.55, 1.5, 12, slate, 0, 15.95, 0);
  ab.sphere(root, 0.24, 8, 6, copper, 0, 16.75, 0);
  ab.cyl(root, 0.04, 0.08, 1.15, 6, copper, 0, 17.35, 0);

  // Rotating soft beam cone (visible once L5 is lit).
  const beamGroup = new THREE.Group();
  beamGroup.position.set(0, 14.25, 0);
  const beamGeom = ab.trackGeom(new THREE.ConeGeometry(5.2, 42, 14, 1, true));
  beamGeom.translate(0, -21, 0);
  beamGeom.rotateX(Math.PI * 0.5);
  const beamMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe69c,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beamGroup.add(new THREE.Mesh(beamGeom, beamMat));
  beamGroup.visible = false;
  root.add(beamGroup);
  return beamGroup;
}

/**
 * Attached lighthouse keeper's cottage matching `Lighthouse_hill_game_environment_f7410a26.png`.
 */
export function buildKeeperCottage(ab: AssetBuilder, root: THREE.Group): void {
  const stone = ab.mat(PALETTE.stoneDark, 0.92);
  const plaster = ab.mat(PALETTE.creamLighthouse, 0.86);
  const slate = ab.mat(PALETTE.roofSlate, 0.8);
  const timber = ab.mat(PALETTE.timber, 0.88);
  const skirt = 1.6;

  // Detailed Keeper's Cottage matching Lighthouse_hill_game_environment_f7410a26.png
  ab.box(root, 4.3, 0.55 + skirt, 4.8, stone, 0, (0.55 - skirt) * 0.5, 0);
  ab.box(root, 4.0, 2.5, 4.5, plaster, 0, 1.7, 0);
  // Half-timbered corner posts & mid wall band
  for (const sx of [-1.96, 1.96]) {
    for (const sz of [-2.22, 2.22]) {
      ab.box(root, 0.22, 2.55, 0.22, timber, sx, 1.72, sz);
    }
  }
  ab.box(root, 4.18, 0.16, 4.68, timber, 0, 0.62, 0);
  ab.box(root, 4.18, 0.16, 4.68, timber, 0, 2.9, 0);
  ab.gableRoof(root, 4.0, 4.5, 1.75, 2.95, slate, plaster, timber, 0.45);
  ab.box(root, 0.72, 2.1, 0.72, stone, 1.1, 4.15, -1.0);
  ab.box(root, 0.9, 0.18, 0.9, timber, 1.1, 5.2, -1.0);
  // Warm mullioned front window with sill & lintel
  const winGlow = ab.emissiveMat(0xffd27a, 0xffa83c, 0.55);
  ab.box(root, 1.02, 1.1, 0.16, timber, 0, 1.85, 2.25);
  ab.box(root, 0.76, 0.84, 0.1, winGlow, 0, 1.85, 2.31);
  ab.box(root, 0.08, 0.84, 0.14, timber, 0, 1.85, 2.34);
  ab.box(root, 0.78, 0.08, 0.14, timber, 0, 1.85, 2.34);
  ab.box(root, 1.16, 0.12, 0.28, stone, 0, 1.28, 2.3);
}

/**
 * Matches `Lighthouse_lamp_3D_game_asset_b9bbdf22.png`:
 * octagonal stone pedestal with hatch & handwheel + spherical brass-ribbed Fresnel lens.
 */
export function buildLighthouseLamp(
  ab: AssetBuilder,
  root: THREE.Group,
): { bulbMat: THREE.MeshStandardMaterial; halo: THREE.Mesh } {
  const stone = ab.mat(PALETTE.stone, 0.92);
  const brass = ab.mat(PALETTE.brass, 0.32, 0.74);
  const iron = ab.mat(PALETTE.iron, 0.5, 0.55);

  ab.cyl(root, 0.68, 0.78, 1.15, 8, stone, 0, 0.58, 0);
  ab.box(root, 0.36, 0.46, 0.1, iron, 0, 0.56, 0.72); // access hatch
  ab.cyl(root, 0.18, 0.18, 0.08, 8, iron, 0.72, 0.72, 0, 0, 0, Math.PI * 0.5); // valve wheel

  const bulbMat = ab.emissiveMat(0x7d99a3, 0x000000, 0.0);
  const bulb = new THREE.Mesh(ab.trackGeom(new THREE.SphereGeometry(0.88, 12, 10)), bulbMat);
  bulb.position.y = 2.25;
  root.add(bulb);

  // Brass Fresnel latitude/longitude cage rings.
  const ringGeom = ab.trackGeom(new THREE.TorusGeometry(0.92, 0.06, 6, 16));
  const r1 = new THREE.Mesh(ringGeom, brass);
  r1.position.y = 2.25;
  r1.rotation.x = Math.PI * 0.5;
  const r2 = new THREE.Mesh(ringGeom, brass);
  r2.position.y = 2.25;
  const r3 = new THREE.Mesh(ringGeom, brass);
  r3.position.y = 2.25;
  r3.rotation.y = Math.PI * 0.5;
  root.add(r1, r2, r3);

  ab.cone(root, 0.48, 0.45, 8, iron, 0, 3.32, 0);
  ab.sphere(root, 0.12, 6, 5, brass, 0, 3.6, 0);

  const haloMat = ab.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(ab.trackGeom(new THREE.SphereGeometry(1.75, 10, 8)), haloMat);
  halo.position.y = 2.25;
  halo.visible = false;
  root.add(halo);
  return { bulbMat, halo };
}
