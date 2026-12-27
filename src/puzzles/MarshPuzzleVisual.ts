import * as THREE from 'three';
import { MARSH_STONE_PUZZLE } from './puzzleLogic';

interface StonePadVisual {
  index: number;
  safe: boolean;
  ring: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

/**
 * Adds subtle amber moth-glyph rings over the marsh stepping stones so players
 * can visually distinguish safe carved stones from sinking mossy stones while
 * Wick guides them across.
 */
export class MarshPuzzleVisual {
  private readonly group = new THREE.Group();
  private readonly pads: StonePadVisual[] = [];
  private readonly ringGeom: THREE.BufferGeometry;
  private nextSafeIndex = 0;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'MarshStoneGlyphs';
    this.ringGeom = new THREE.RingGeometry(0.42, 0.56, 18);
    this.ringGeom.rotateX(-Math.PI * 0.5);

    for (const stone of MARSH_STONE_PUZZLE) {
      const mat = new THREE.MeshBasicMaterial({
        color: stone.safe ? 0xffcb66 : 0x5c7c72,
        transparent: true,
        opacity: stone.safe ? 0.35 : 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeom, mat);
      ring.position.set(stone.x, 0.22, stone.z);
      this.group.add(ring);
      this.pads.push({ index: stone.index, safe: stone.safe, ring, mat });
    }

    scene.add(this.group);
  }

  setNextSafeStone(index: number): void {
    this.nextSafeIndex = index;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.elapsed += dt;
    for (const pad of this.pads) {
      if (!pad.safe) {
        pad.mat.opacity = 0.08;
        continue;
      }
      if (pad.index === this.nextSafeIndex) {
        pad.mat.opacity = 0.52 + Math.sin(this.elapsed * 3.8) * 0.24;
        const s = 1.0 + Math.sin(this.elapsed * 3.8) * 0.08;
        pad.ring.scale.set(s, s, 1);
      } else {
        pad.mat.opacity = 0.24;
        pad.ring.scale.set(1, 1, 1);
      }
    }
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    this.ringGeom.dispose();
    for (const p of this.pads) p.mat.dispose();
  }
}
