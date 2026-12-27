import * as THREE from 'three';
import { MARSH_STONE_PUZZLE } from './puzzleLogic';

interface StonePadState {
  index: number;
  x: number;
  z: number;
  safe: boolean;
  wobbleTimer: number;
}

/**
 * Lantern-proximity moth rune reveal for Sagar Taal Marsh stepping stones:
 * Instead of spoiling the entire path from afar, safe stones gently illuminate their
 * carved amber moth runes as Meera approaches carrying Hari Dada's lamp pole (`<= 5.4 m`).
 * Batched into a single `THREE.InstancedMesh` additive glow draw call!
 */
export class MarshPuzzleVisual {
  private readonly group = new THREE.Group();
  private readonly pads: StonePadState[] = [];
  private readonly ringGeom: THREE.BufferGeometry;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly inst: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly visitedSafe = new Set<number>();
  private elapsed = 0;
  private playerX = 0;
  private playerZ = 0;
  private hasLampPole = false;

  constructor(scene: THREE.Scene) {
    this.group.name = 'MarshStoneGlyphs';
    this.ringGeom = new THREE.RingGeometry(0.36, 0.52, 18);
    this.ringGeom.rotateX(-Math.PI * 0.5);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.inst = new THREE.InstancedMesh(this.ringGeom, this.ringMat, MARSH_STONE_PUZZLE.length);
    this.inst.name = 'MarshStoneGlyphsInstanced';
    this.inst.frustumCulled = false;

    MARSH_STONE_PUZZLE.forEach((stone, i) => {
      this.dummy.position.set(stone.x, 0.22, stone.z);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.inst.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setRGB(0, 0, 0);
      this.inst.setColorAt(i, this.tmpColor);
      this.pads.push({
        index: stone.index,
        x: stone.x,
        z: stone.z,
        safe: stone.safe,
        wobbleTimer: 0,
      });
    });
    this.inst.instanceMatrix.needsUpdate = true;
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;
    this.group.add(this.inst);

    scene.add(this.group);
  }

  /** Marks every safe stone up to `checkpointIndex` as awakened amber breadcrumbs. */
  setNextSafeStone(nextIndex: number): void {
    this.visitedSafe.clear();
    for (const stone of MARSH_STONE_PUZZLE) {
      if (stone.safe && stone.index < nextIndex) {
        this.visitedSafe.add(stone.index);
      }
    }
  }

  markSafeVisited(stoneIndex: number): void {
    this.visitedSafe.add(stoneIndex);
  }

  setProximityState(playerX: number, playerZ: number, hasLampPole: boolean): void {
    this.playerX = playerX;
    this.playerZ = playerZ;
    this.hasLampPole = hasLampPole;
  }

  triggerStoneWobble(stoneIndex: number): void {
    const pad = this.pads.find((p) => p.index === stoneIndex);
    if (pad) pad.wobbleTimer = 0.75;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.elapsed += dt;
    // Close lantern reveal so the path isn't spoiled from the shore!
    const revealRadius = this.hasLampPole ? 3.8 : 2.1;

    for (let i = 0; i < this.pads.length; i += 1) {
      const pad = this.pads[i];
      if (!pad) continue;
      const dist = Math.hypot(this.playerX - pad.x, this.playerZ - pad.z);
      const proximity = Math.max(0, Math.min(1, 1 - (dist - 1.1) / revealRadius));

      let y = 0.22;
      if (pad.wobbleTimer > 0) {
        pad.wobbleTimer = Math.max(0, pad.wobbleTimer - dt);
        y = 0.22 - Math.sin(pad.wobbleTimer * 18) * 0.08;
      }

      let s = 1.0;
      if (!pad.safe) {
        // Sinking stones show only a faint mossy ripple right underfoot
        const alpha = proximity * (pad.wobbleTimer > 0 ? 0.42 : 0.14);
        this.tmpColor.setHex(0x62807a).multiplyScalar(alpha);
      } else if (this.visitedSafe.has(pad.index)) {
        // Awakened safe stones stay gently illuminated as earned golden breadcrumbs
        const pulse = 0.85 + Math.sin(this.elapsed * 3.2 + pad.index) * 0.15;
        this.tmpColor.setHex(0xffcb66).multiplyScalar(0.58 * pulse);
        s = 1.0 + Math.sin(this.elapsed * 3.2 + pad.index) * 0.04;
      } else {
        const pulse = 0.82 + Math.sin(this.elapsed * 4.0 + pad.index) * 0.18;
        this.tmpColor.setHex(0xffcb66).multiplyScalar(proximity * 0.72 * pulse);
        s = 1.0 + proximity * 0.06;
      }

      this.dummy.position.set(pad.x, y, pad.z);
      this.dummy.scale.set(s, s, 1);
      this.dummy.updateMatrix();
      this.inst.setMatrixAt(i, this.dummy.matrix);
      this.inst.setColorAt(i, this.tmpColor);
    }
    this.inst.instanceMatrix.needsUpdate = true;
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.group.parent?.remove(this.group);
    this.ringGeom.dispose();
    this.ringMat.dispose();
  }
}
