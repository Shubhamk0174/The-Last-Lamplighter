import * as THREE from 'three';
import type { PhysicsWorld } from './PhysicsWorld';

/**
 * Renders Rapier's debug wireframe buffers as a Three.js LineSegments mesh.
 * Toggled from the debug panel so collision geometry can be visually verified.
 */
export class PhysicsDebugRenderer {
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.LineBasicMaterial;
  private readonly lines: THREE.LineSegments;
  private visible = false;

  constructor(scene: THREE.Scene) {
    this.geometry = new THREE.BufferGeometry();
    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthTest: true,
    });
    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.visible = false;
    this.lines.frustumCulled = false;
    this.lines.name = 'PhysicsDebugWireframe';
    scene.add(this.lines);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.lines.visible = visible;
  }

  update(physics: PhysicsWorld): void {
    if (!this.visible) return;

    const buffers = physics.debugRender();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(buffers.vertices, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 4));
    this.geometry.computeBoundingSphere();
  }

  dispose(): void {
    this.lines.parent?.remove(this.lines);
    this.geometry.dispose();
    this.material.dispose();
  }
}
