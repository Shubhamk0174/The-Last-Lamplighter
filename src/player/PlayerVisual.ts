import * as THREE from 'three';
import { createMiraCharacter } from '../assets/batch1/miraCharacter';
import type { AssetHandle } from '../assets/types';
import type { GameConfig } from '../config/gameConfig';
import type { InterpolatedTransform } from './PlayerController';

export interface PlayerVisualState {
  sliding: boolean;
  horizontalSpeed?: number;
  grounded?: boolean;
  velocityY?: number;
  dt?: number;
}

/**
 * Decoupled visual representation of Mira using the approved procedural proxy
 * (`src/assets/batch1/miraCharacter.ts` + `leatherSatchel.ts` hip satchel).
 *
 * `miraCharacter.ts` faces +Z in local space; `PlayerController` uses yaw 0 facing -Z,
 * so the model pivot is rotated by PI around Y.
 */
export class PlayerVisual {
  readonly root: THREE.Group;
  private readonly modelPivot: THREE.Group;
  private readonly mira: AssetHandle;
  private readonly feetRingGeom: THREE.BufferGeometry;
  private readonly feetRingMat: THREE.MeshBasicMaterial;

  private readonly leftLeg: THREE.Object3D | null;
  private readonly rightLeg: THREE.Object3D | null;
  private readonly leftArm: THREE.Object3D | null;
  private readonly rightArm: THREE.Object3D | null;
  private readonly head: THREE.Object3D | null;
  private readonly lanternSwing: THREE.Object3D | null;

  private readonly baseLeftArmRot = { x: 0, z: 0.44 };
  private readonly baseRightArmRot = { x: -0.46, z: -0.32 };

  private gaitPhase = 0;
  private blendMove = 0;
  private blendRun = 0;
  private blendAir = 0;

  constructor(scene: THREE.Scene, config: GameConfig) {
    this.root = new THREE.Group();
    this.root.name = 'PlayerVisual';

    this.modelPivot = new THREE.Group();
    this.modelPivot.name = 'MiraProxyPivot';
    // mircaCharacter faces +Z; flip to match PlayerController's -Z forward convention.
    this.modelPivot.rotation.y = Math.PI;
    this.root.add(this.modelPivot);

    this.mira = createMiraCharacter();
    this.mira.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    this.modelPivot.add(this.mira.group);

    this.leftLeg = this.mira.group.getObjectByName('LeftLeg') ?? null;
    this.rightLeg = this.mira.group.getObjectByName('RightLeg') ?? null;
    this.leftArm = this.mira.group.getObjectByName('LeftArm') ?? null;
    this.rightArm = this.mira.group.getObjectByName('RightArm') ?? null;
    this.head = this.mira.group.getObjectByName('Head') ?? null;
    this.lanternSwing = this.mira.group.getObjectByName('LanternSwing') ?? null;

    if (this.leftArm) {
      this.baseLeftArmRot.x = this.leftArm.rotation.x;
      this.baseLeftArmRot.z = this.leftArm.rotation.z;
    }
    if (this.rightArm) {
      this.baseRightArmRot.x = this.rightArm.rotation.x;
      this.baseRightArmRot.z = this.rightArm.rotation.z;
    }

    // Soft grounded shadow disc directly at feet level for clear landing readability over gaps.
    const radius = config.player.radius;
    this.feetRingGeom = new THREE.RingGeometry(radius * 0.72, radius * 0.98, 24);
    this.feetRingGeom.rotateX(-Math.PI * 0.5);
    this.feetRingMat = new THREE.MeshBasicMaterial({
      color: 0x1a2229,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const feetRing = new THREE.Mesh(this.feetRingGeom, this.feetRingMat);
    feetRing.position.y = 0.012;
    this.root.add(feetRing);

    scene.add(this.root);
  }

  /**
   * Whether the player holds the lantern staff (Chapter 1 starts with it after pickup, or always
   * visible if not specified).
   */
  setStaffVisible(visible: boolean): void {
    const staff = this.mira.group.getObjectByName('LanternStaff');
    if (staff) staff.visible = visible;
  }

  setLanternLit(lit: boolean): void {
    this.mira.setLit?.(lit);
  }

  sync(transform: InterpolatedTransform, state: boolean | PlayerVisualState): void {
    this.root.position.set(transform.position.x, transform.position.y, transform.position.z);
    this.root.rotation.set(0, transform.yawRad, 0);

    const sliding = typeof state === 'boolean' ? state : state.sliding;
    const speed = typeof state === 'boolean' ? 0 : (state.horizontalSpeed ?? 0);
    const grounded = typeof state === 'boolean' ? true : (state.grounded ?? true);
    const vy = typeof state === 'boolean' ? 0 : (state.velocityY ?? 0);
    const dt = typeof state === 'boolean' ? 1 / 60 : Math.min(0.05, Math.max(0, state.dt ?? 1 / 60));

    // Smooth animation state weights
    const targetMove = grounded && speed > 0.15 ? 1 : 0;
    const targetRun = grounded && speed > 2.85 ? 1 : 0;
    const targetAir = !grounded ? 1 : 0;
    const lerpRate = Math.min(1, dt * 10);

    this.blendMove += (targetMove - this.blendMove) * lerpRate;
    this.blendRun += (targetRun - this.blendRun) * lerpRate;
    this.blendAir += (targetAir - this.blendAir) * Math.min(1, dt * 12);

    // Advance underlying idle breathing & lantern flicker
    this.mira.update?.(dt);

    // Advance gait phase proportional to speed
    const cadence = THREE.MathUtils.lerp(4.6, 8.8, this.blendRun) * Math.min(1.3, Math.max(0.55, speed / 2.2));
    if (this.blendMove > 0.02) {
      this.gaitPhase += dt * cadence * this.blendMove;
    }

    const strideSin = Math.sin(this.gaitPhase);
    const strideCos = Math.cos(this.gaitPhase);

    // Walk/run stride amplitudes
    const legSwing = THREE.MathUtils.lerp(0.42, 0.72, this.blendRun) * this.blendMove;
    const armSwing = THREE.MathUtils.lerp(0.28, 0.56, this.blendRun) * this.blendMove;
    const bobAmp = THREE.MathUtils.lerp(0.028, 0.055, this.blendRun) * this.blendMove;

    // Legs
    if (this.leftLeg && this.rightLeg) {
      const groundL = strideSin * legSwing;
      const groundR = -strideSin * legSwing;
      const airL = vy > 0.4 ? -0.45 : 0.25;
      const airR = vy > 0.4 ? 0.32 : -0.35;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(groundL, airL, this.blendAir);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(groundR, airR, this.blendAir);
    }

    // Arms (right hand holds the shepherd's-crook staff so keep its swing subtle)
    if (this.leftArm) {
      const groundLeftX = -strideSin * armSwing;
      const airLeftX = -0.35;
      const airLeftZ = 0.78;
      this.leftArm.rotation.x = THREE.MathUtils.lerp(
        this.baseLeftArmRot.x + groundLeftX,
        airLeftX,
        this.blendAir,
      );
      this.leftArm.rotation.z = THREE.MathUtils.lerp(
        this.baseLeftArmRot.z + Math.max(0, strideCos) * 0.05 * this.blendMove,
        airLeftZ,
        this.blendAir,
      );
    }
    if (this.rightArm) {
      const groundRightX = this.baseRightArmRot.x + strideSin * armSwing * 0.32;
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        groundRightX,
        this.baseRightArmRot.x - 0.18,
        this.blendAir,
      );
      this.rightArm.rotation.z = THREE.MathUtils.lerp(
        this.baseRightArmRot.z,
        this.baseRightArmRot.z - 0.14,
        this.blendAir,
      );
    }

    // Body bob, lean forward when running, lean back when sliding
    const bobY = Math.abs(strideCos) * bobAmp * (1 - this.blendAir);
    this.modelPivot.position.y = bobY;
    const forwardLean = sliding ? -0.18 : 0.05 * this.blendMove + 0.09 * this.blendRun;
    const airTilt = this.blendAir * THREE.MathUtils.clamp(vy * -0.025, -0.12, 0.12);
    this.modelPivot.rotation.x = THREE.MathUtils.lerp(
      this.modelPivot.rotation.x,
      forwardLean + airTilt,
      Math.min(1, dt * 10),
    );

    // Extra subtle head pitch stabilization during movement
    if (this.head) {
      this.head.rotation.x = -forwardLean * 0.45;
    }

    // Dynamic lantern inertia swing on top of idle sway
    if (this.lanternSwing) {
      this.lanternSwing.rotation.x += (strideCos * 0.16 * this.blendMove - vy * 0.04 * this.blendAir);
    }
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.mira.dispose();
    this.feetRingGeom.dispose();
    this.feetRingMat.dispose();
  }
}
