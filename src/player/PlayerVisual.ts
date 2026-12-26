import * as THREE from 'three';
import type { GameConfig } from '../config/gameConfig';
import type { InterpolatedTransform } from './PlayerController';

/**
 * Decoupled visual representation of Mira (capsule placeholder for Phase 1).
 * Swapping in a GLB character later only requires replacing the child mesh inside `root`.
 */
export class PlayerVisual {
  readonly root: THREE.Group;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly visorMaterial: THREE.MeshStandardMaterial;
  private readonly baseMaterialColor = new THREE.Color(0xe69f48);
  private readonly slideMaterialColor = new THREE.Color(0xd9624c);
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene, config: GameConfig) {
    this.root = new THREE.Group();
    this.root.name = 'PlayerVisual';

    const radius = config.player.radius;
    const cylinderLength = Math.max(0.1, config.player.totalHeight - radius * 2);

    const capsuleGeom = new THREE.CapsuleGeometry(radius, cylinderLength, 8, 16);
    this.geometries.push(capsuleGeom);
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: this.baseMaterialColor.clone(),
      roughness: 0.65,
      metalness: 0.05,
    });

    const capsuleMesh = new THREE.Mesh(capsuleGeom, this.bodyMaterial);
    capsuleMesh.position.y = config.player.totalHeight * 0.5;
    capsuleMesh.castShadow = true;
    capsuleMesh.receiveShadow = true;
    this.root.add(capsuleMesh);

    // Facing indicator on local -Z (forward) so yaw orientation reads clearly.
    const visorGeom = new THREE.BoxGeometry(radius * 1.15, 0.14, 0.18);
    this.geometries.push(visorGeom);
    this.visorMaterial = new THREE.MeshStandardMaterial({
      color: 0x243440,
      roughness: 0.4,
      metalness: 0.2,
    });
    const visorMesh = new THREE.Mesh(visorGeom, this.visorMaterial);
    visorMesh.position.set(0, config.player.totalHeight - 0.3, -radius * 0.78);
    visorMesh.castShadow = true;
    this.root.add(visorMesh);

    // Small lantern-like chest badge indicating Mira's apprentice theme in greybox form.
    const badgeGeom = new THREE.OctahedronGeometry(0.08, 0);
    this.geometries.push(badgeGeom);
    const badgeMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffb347,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    });
    this.visorMaterialList.push(badgeMat);
    const badgeMesh = new THREE.Mesh(badgeGeom, badgeMat);
    badgeMesh.position.set(0, config.player.totalHeight * 0.62, -radius * 0.96);
    this.root.add(badgeMesh);

    // Soft grounded shadow disc directly at feet level for clear landing readability over gaps.
    const feetRingGeom = new THREE.RingGeometry(radius * 0.85, radius * 1.05, 24);
    feetRingGeom.rotateX(-Math.PI * 0.5);
    this.geometries.push(feetRingGeom);
    const feetRingMat = new THREE.MeshBasicMaterial({
      color: 0x1a2229,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.extraMaterials.push(feetRingMat);
    const feetRing = new THREE.Mesh(feetRingGeom, feetRingMat);
    feetRing.position.y = 0.01;
    this.root.add(feetRing);

    scene.add(this.root);
  }

  private readonly visorMaterialList: THREE.MeshStandardMaterial[] = [];
  private readonly extraMaterials: THREE.Material[] = [];

  sync(transform: InterpolatedTransform, sliding: boolean): void {
    this.root.position.set(transform.position.x, transform.position.y, transform.position.z);
    this.root.rotation.set(0, transform.yawRad, 0);
    this.bodyMaterial.color.copy(sliding ? this.slideMaterialColor : this.baseMaterialColor);
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.bodyMaterial.dispose();
    this.visorMaterial.dispose();
    for (const mat of this.visorMaterialList) {
      mat.dispose();
    }
    for (const mat of this.extraMaterials) {
      mat.dispose();
    }
  }
}
