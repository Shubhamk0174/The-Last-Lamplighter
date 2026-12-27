import * as THREE from 'three';
import type { ChapelBeamStatus } from './puzzleLogic';

interface BeamSegment {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

/**
 * Renders glowing amber light beam segments between the Chapel doorway shaft,
 * the 3 rotating mirrors (`M1`, `M2`, `M3`), and Great Lamp `L4`.
 */
export class ChapelBeamVisual {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly entryBeam: BeamSegment;
  private readonly beam12: BeamSegment;
  private readonly beam23: BeamSegment;
  private readonly beam3L4: BeamSegment;
  private readonly rings: THREE.Mesh[] = [];
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'ChapelMirrorBeams';

    const doorSky = new THREE.Vector3(28.0, 9.6, -24.8);
    const m1 = new THREE.Vector3(22.8, 6.25, -24.8);
    const m2 = new THREE.Vector3(33.2, 6.25, -24.8);
    const m3 = new THREE.Vector3(28.0, 6.25, -33.2);
    const l4 = new THREE.Vector3(31.2, 7.6, -21.2);

    this.entryBeam = this.createBeam(doorSky, m1, 0.085);
    this.beam12 = this.createBeam(m1, m2, 0.11);
    this.beam23 = this.createBeam(m2, m3, 0.11);
    this.beam3L4 = this.createBeam(m3, l4, 0.13);

    // Subtle ground highlight rings around the 3 rotatable mirrors
    const ringGeom = new THREE.RingGeometry(0.68, 0.84, 24);
    ringGeom.rotateX(-Math.PI * 0.5);
    this.geometries.push(ringGeom);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffcf70,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(ringMat);

    for (const pos of [
      new THREE.Vector3(22.8, 4.86, -24.8),
      new THREE.Vector3(33.2, 4.86, -24.8),
      new THREE.Vector3(28.0, 4.86, -33.2),
    ]) {
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.position.copy(pos);
      this.group.add(ring);
      this.rings.push(ring);
    }

    scene.add(this.group);
  }

  setStatus(status: ChapelBeamStatus): void {
    this.entryBeam.mesh.visible = status.entryLit;
    this.beam12.mesh.visible = status.m1ToM2;
    this.beam23.mesh.visible = status.m2ToM3;
    this.beam3L4.mesh.visible = status.m3ToL4;
  }

  setRingsVisible(visible: boolean): void {
    for (const r of this.rings) {
      r.visible = visible;
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    const pulse = 0.72 + Math.sin(this.elapsed * 4.0) * 0.14;
    this.entryBeam.mat.opacity = 0.32 + Math.sin(this.elapsed * 2.6) * 0.06;
    this.beam12.mat.opacity = pulse;
    this.beam23.mat.opacity = pulse;
    this.beam3L4.mat.opacity = Math.min(0.95, pulse + 0.12);
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  private createBeam(from: THREE.Vector3, to: THREE.Vector3, radius: number): BeamSegment {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const geom = new THREE.CylinderGeometry(radius, radius, len, 8, 1, true);
    this.geometries.push(geom);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd275,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(mat);

    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.group.add(mesh);
    return { mesh, mat };
  }
}
