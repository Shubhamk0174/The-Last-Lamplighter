import * as THREE from 'three';
import type { ChapelBeamStatus } from './puzzleLogic';

interface DualBeam {
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  sheath: THREE.Mesh;
  sheathMat: THREE.MeshBasicMaterial;
  baseCoreOpacity: number;
  baseSheathOpacity: number;
}

/**
 * Renders the Chapel Ruins light puzzle beams:
 *  - Celestial moon/sun shaft pouring through the roofless ruin onto the interior Sanctuary Mirror (M0)
 *  - Reflected beam shooting straight out the open Gothic doorway from M0 -> M1
 *  - Courtyard alignment beams M1 -> M2 -> M3 -> L4 glass lantern core
 * All rays clear solid stone walls, altar, doorway jambs, and L4's pole cleanly.
 */
export class ChapelBeamVisual {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly skyToM0: DualBeam;
  private readonly m0ToM1: DualBeam;
  private readonly beam12: DualBeam;
  private readonly beam23: DualBeam;
  private readonly beam3L4: DualBeam;
  private readonly sourceRing: THREE.Mesh;
  private readonly courtyardRings: THREE.InstancedMesh;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'ChapelMirrorBeams';

    const m0 = new THREE.Vector3(28.0, 6.58, -29.8); // inside ruin, flush floor 5.08 + 1.50
    // Align shaft straight to infinity / the glowing Moon orb soaring above the roofless nave!
    const moonDir = new THREE.Vector3(0.22, 0.74, -0.63).normalize();
    const sky = m0.clone().addScaledVector(moonDir, 270);
    const m1 = new THREE.Vector3(28.0, 6.26, -20.4); // open courtyard straight out doorway
    const m2 = new THREE.Vector3(22.6, 6.26, -23.4); // courtyard west
    const m3 = new THREE.Vector3(33.0, 6.26, -23.2); // courtyard east (beam M2->M3 passes 2.1m north of L4)
    const l4 = new THREE.Vector3(31.2, 7.75, -21.2); // exact L4 glass emissive core

    this.skyToM0 = this.createDualBeam(sky, m0, 0.055, 0.24, 0xf2f8ff, 0xbedeff, 0.48, 0.16);
    this.m0ToM1 = this.createDualBeam(m0, m1, 0.038, 0.11, 0xfff3d4, 0xe8f2ff, 0.78, 0.26);
    this.beam12 = this.createDualBeam(m1, m2, 0.038, 0.10, 0xffefbe, 0xffcf70, 0.85, 0.28);
    this.beam23 = this.createDualBeam(m2, m3, 0.038, 0.10, 0xffefbe, 0xffcf70, 0.85, 0.28);
    this.beam3L4 = this.createDualBeam(m3, l4, 0.044, 0.115, 0xfff4c8, 0xffd070, 0.92, 0.34);

    // Subtle ground highlight rings around the 3 rotatable courtyard mirrors + silver ring at M0
    const ringGeom = new THREE.RingGeometry(0.68, 0.84, 24);
    ringGeom.rotateX(-Math.PI * 0.5);
    this.geometries.push(ringGeom);

    const sourceRingMat = new THREE.MeshBasicMaterial({
      color: 0xd8ecff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sourceRing = new THREE.Mesh(ringGeom, sourceRingMat);
    this.sourceRing.position.set(28.0, 5.13, -29.8);
    this.group.add(this.sourceRing);
    this.materials.push(sourceRingMat);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffcf70,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.materials.push(ringMat);

    const ringPositions = [
      new THREE.Vector3(28.0, 4.86, -20.4),
      new THREE.Vector3(22.6, 4.86, -23.4),
      new THREE.Vector3(33.0, 4.86, -23.2),
    ];
    this.courtyardRings = new THREE.InstancedMesh(ringGeom, ringMat, ringPositions.length);
    const dummy = new THREE.Object3D();
    ringPositions.forEach((pos, idx) => {
      dummy.position.copy(pos);
      dummy.updateMatrix();
      this.courtyardRings.setMatrixAt(idx, dummy.matrix);
    });
    this.courtyardRings.instanceMatrix.needsUpdate = true;
    this.group.add(this.courtyardRings);

    scene.add(this.group);
  }

  /** Allows Phase 3 AtmosphereController to shift the sky shaft from moonlight to sunrise gold. */
  setCelestialColor(coreHex: number, sheathHex: number): void {
    this.skyToM0.coreMat.color.setHex(coreHex);
    this.skyToM0.sheathMat.color.setHex(sheathHex);
  }

  setStatus(status: ChapelBeamStatus): void {
    this.setBeamVisible(this.skyToM0, status.entryLit);
    this.setBeamVisible(this.m0ToM1, status.m0ToM1);
    this.setBeamVisible(this.beam12, status.m1ToM2);
    this.setBeamVisible(this.beam23, status.m2ToM3);
    this.setBeamVisible(this.beam3L4, status.m3ToL4);
  }

  setRingsVisible(visible: boolean): void {
    this.sourceRing.visible = visible;
    this.courtyardRings.visible = visible;
  }

  setMorningHidden(hidden: boolean): void {
    this.group.visible = !hidden;
  }

  update(dt: number): void {
    this.elapsed += dt;
    const pulse = 0.88 + Math.sin(this.elapsed * 3.6) * 0.12;
    const skyPulse = 0.90 + Math.sin(this.elapsed * 2.2) * 0.10;
    this.applyPulse(this.skyToM0, skyPulse);
    this.applyPulse(this.m0ToM1, skyPulse * 0.96);
    this.applyPulse(this.beam12, pulse);
    this.applyPulse(this.beam23, pulse);
    this.applyPulse(this.beam3L4, Math.min(1.05, pulse * 1.06));
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }

  private setBeamVisible(beam: DualBeam, visible: boolean): void {
    beam.core.visible = visible;
    beam.sheath.visible = visible;
  }

  private applyPulse(beam: DualBeam, factor: number): void {
    beam.coreMat.opacity = Math.min(1, beam.baseCoreOpacity * factor);
    beam.sheathMat.opacity = Math.min(0.65, beam.baseSheathOpacity * factor);
  }

  private createDualBeam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    coreRadius: number,
    sheathRadius: number,
    coreHex: number,
    sheathHex: number,
    baseCoreOpacity: number,
    baseSheathOpacity: number,
  ): DualBeam {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    const mid = from.clone().addScaledVector(dir, 0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );

    const coreGeom = new THREE.CylinderGeometry(coreRadius, coreRadius, len, 8, 1, true);
    const sheathGeom = new THREE.CylinderGeometry(sheathRadius, sheathRadius, len, 8, 1, true);
    this.geometries.push(coreGeom, sheathGeom);

    const coreMat = new THREE.MeshBasicMaterial({
      color: coreHex,
      transparent: true,
      opacity: baseCoreOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sheathMat = new THREE.MeshBasicMaterial({
      color: sheathHex,
      transparent: true,
      opacity: baseSheathOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(coreMat, sheathMat);

    const core = new THREE.Mesh(coreGeom, coreMat);
    core.position.copy(mid);
    core.quaternion.copy(quat);

    const sheath = new THREE.Mesh(sheathGeom, sheathMat);
    sheath.position.copy(mid);
    sheath.quaternion.copy(quat);

    this.group.add(sheath, core);
    return { core, coreMat, sheath, sheathMat, baseCoreOpacity, baseSheathOpacity };
  }
}
