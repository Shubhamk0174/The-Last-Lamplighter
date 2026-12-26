import * as THREE from 'three';

/**
 * Shared factory tracking all allocated BufferGeometries and Materials so every
 * detailed procedural asset integrates cleanly with `IslandWorld.dispose()`.
 */
export class AssetBuilder {
  private readonly geometries: THREE.BufferGeometry[];
  private readonly materials: THREE.Material[];
  private readonly matCache = new Map<string, THREE.MeshStandardMaterial>();

  constructor(geometries: THREE.BufferGeometry[], materials: THREE.Material[]) {
    this.geometries = geometries;
    this.materials = materials;
  }

  mat(hex: number, roughness = 0.86, metalness = 0.04): THREE.MeshStandardMaterial {
    const key = `${hex}_${roughness}_${metalness}`;
    const cached = this.matCache.get(key);
    if (cached) return cached;
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness,
      metalness,
      flatShading: true,
    });
    this.matCache.set(key, m);
    this.materials.push(m);
    return m;
  }

  emissiveMat(hex: number, emissiveHex: number, intensity = 1.2): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: emissiveHex,
      emissiveIntensity: intensity,
      roughness: 0.3,
      metalness: 0.05,
    });
    this.materials.push(m);
    return m;
  }

  trackGeom<T extends THREE.BufferGeometry>(geom: T): T {
    this.geometries.push(geom);
    return geom;
  }

  trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    if (rx !== 0 || ry !== 0 || rz !== 0) mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  cyl(
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    h: number,
    segs: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(rTop, rBot, h, segs)),
      mat,
    );
    mesh.position.set(x, y, z);
    if (rx !== 0 || ry !== 0 || rz !== 0) mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  cone(
    parent: THREE.Object3D,
    r: number,
    h: number,
    segs: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    ry = 0,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeom(new THREE.ConeGeometry(r, h, segs)), mat);
    mesh.position.set(x, y, z);
    if (ry !== 0) mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  sphere(
    parent: THREE.Object3D,
    r: number,
    wSegs: number,
    hSegs: number,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(r, wSegs, hSegs)), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /**
   * Builds a true pitched gable roof + triangular plaster gable ends oriented
   * with ridge running along Z (front/back gables at ±depth/2).
   */
  gableRoof(
    parent: THREE.Object3D,
    width: number,
    depth: number,
    peakHeight: number,
    baseY: number,
    roofMat: THREE.Material,
    gableWallMat: THREE.Material,
    trimMat: THREE.Material,
    overhang = 0.55,
  ): void {
    const halfW = width * 0.5;
    const halfD = depth * 0.5;

    // Triangular gable walls at front (+Z) and back (-Z).
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-halfW, 0);
    gableShape.lineTo(halfW, 0);
    gableShape.lineTo(0, peakHeight);
    gableShape.closePath();

    const gableGeom = this.trackGeom(
      new THREE.ExtrudeGeometry(gableShape, { depth: 0.25, bevelEnabled: false }),
    );
    const frontGable = new THREE.Mesh(gableGeom, gableWallMat);
    frontGable.position.set(0, baseY, halfD - 0.24);
    frontGable.castShadow = true;
    frontGable.receiveShadow = true;
    parent.add(frontGable);

    const backGable = new THREE.Mesh(gableGeom, gableWallMat);
    backGable.position.set(0, baseY, -halfD);
    backGable.castShadow = true;
    backGable.receiveShadow = true;
    parent.add(backGable);

    // Pitched roof slopes with generous eaves overhang.
    const slopeHalfW = halfW + overhang;
    const slopeRun = slopeHalfW;
    const slopeRise = (peakHeight / halfW) * slopeRun;
    const slopeLen = Math.hypot(slopeRun, slopeRise) + 0.12;
    const angle = Math.atan2(slopeRise, slopeRun);
    const roofD = depth + overhang * 1.6;
    const midX = slopeRun * 0.5;
    const midY = baseY + peakHeight - slopeRise * 0.5;

    this.box(parent, slopeLen, 0.24, roofD, roofMat, -midX, midY, 0, 0, 0, angle);
    this.box(parent, slopeLen, 0.24, roofD, roofMat, midX, midY, 0, 0, 0, -angle);

    // Ridge beam cap.
    this.box(parent, 0.34, 0.3, roofD + 0.12, trimMat, 0, baseY + peakHeight + 0.08, 0);

    // Front & back wooden bargeboards framing the gable triangle.
    for (const sz of [-1, 1]) {
      const bz = sz * (halfD + overhang * 0.72);
      this.box(parent, slopeLen, 0.22, 0.14, trimMat, -midX, midY - 0.04, bz, 0, 0, angle);
      this.box(parent, slopeLen, 0.22, 0.14, trimMat, midX, midY - 0.04, bz, 0, 0, -angle);
    }
  }
}

/** Shared color palette derived from the reference_image/ sheets. */
export const PALETTE = {
  plaster: 0xe6decb,
  plasterWarm: 0xe2d4ba,
  stone: 0x8e8d85,
  stoneDark: 0x6c6d68,
  stoneMoss: 0x7a8072,
  timber: 0x6c4c33,
  timberLight: 0x9b724b,
  timberDark: 0x4c3624,
  woodWeathered: 0x8b6c4c,
  roofSlate: 0x4d6273,
  roofSlateLight: 0x607687,
  roofClay: 0xb96846,
  roofClayDark: 0x965035,
  brick: 0xa66147,
  awningTeal: 0x5c9693,
  awningCoral: 0xc96850,
  iron: 0x3b4046,
  brass: 0xc99c4a,
  brassBright: 0xdfb462,
  glassDark: 0x4b6370,
  glassReflect: 0x9fc8d6,
  glowAmber: 0xffc663,
  boatBlue: 0x385c78,
  bread: 0xd4964c,
  apple: 0xc73c32,
  foliageApple: 0x5f8545,
  foliagePine: 0x38614a,
  foliageMarsh: 0x6e8554,
  deadWood: 0x5c5043,
  moss: 0x6c8750,
  sailCream: 0xf0e7d1,
  creamLighthouse: 0xe8e1d2,
  tealStripe: 0x4f7f87,
  rope: 0xb4966a,
  flowerYellow: 0xf0c954,
  flowerPink: 0xd97d87,
};
