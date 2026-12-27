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
 * Decoupled visual representation of Meera using the approved procedural proxy
 * (`src/assets/batch1/miraCharacter.ts` + `leatherSatchel.ts` hip satchel).
 *
 * Seats boot soles flush against terrain (compensating for Rapier's `characterOffset`),
 * keeps a soft solid contact shadow directly underneath her feet, and matches stride
 * cadence to horizontal velocity so she feels solidly planted instead of floating.
 */
export class PlayerVisual {
  readonly root: THREE.Group;
  private readonly modelPivot: THREE.Group;
  private readonly mira: AssetHandle;
  private readonly groundShadowMesh: THREE.Mesh;
  private readonly groundShadowGeom: THREE.PlaneGeometry;
  private readonly groundShadowMat: THREE.MeshBasicMaterial;
  private readonly groundShadowTex: THREE.CanvasTexture | null;
  private readonly footGroundOffsetY: number;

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
  private smoothedLanternX = 0;

  constructor(scene: THREE.Scene, config: GameConfig) {
    this.root = new THREE.Group();
    this.root.name = 'PlayerVisual';

    // Compensate for Rapier's capsule skin offset so Meera's boot soles sit flush on ground!
    this.footGroundOffsetY = -config.physics.characterOffset;

    this.modelPivot = new THREE.Group();
    this.modelPivot.name = 'MiraProxyPivot';
    this.modelPivot.position.y = this.footGroundOffsetY;
    // miraCharacter faces +Z; flip to match PlayerController's -Z forward convention.
    this.modelPivot.rotation.y = Math.PI;
    this.root.add(this.modelPivot);

    this.mira = createMiraCharacter();
    this.mira.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        // Prevent coarse directional shadow-map texels (~6.6 cm/px) from causing
        // shimmering self-shadow acne bands across Meera's low-poly coat while moving.
        obj.receiveShadow = false;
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

    // Soft solid radial contact shadow directly beneath her boots (grounds her cleanly day & night).
    const shCanvas = document.createElement('canvas');
    shCanvas.width = 64;
    shCanvas.height = 64;
    const sCtx = shCanvas.getContext('2d');
    let shTex: THREE.CanvasTexture | null = null;
    if (sCtx) {
      const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0.0, 'rgba(6, 10, 14, 0.72)');
      grad.addColorStop(0.55, 'rgba(8, 12, 18, 0.36)');
      grad.addColorStop(1.0, 'rgba(8, 12, 18, 0.0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 64, 64);
      shTex = new THREE.CanvasTexture(shCanvas);
    }
    this.groundShadowTex = shTex;

    const diameter = config.player.radius * 3.1;
    this.groundShadowGeom = new THREE.PlaneGeometry(diameter, diameter);
    this.groundShadowGeom.rotateX(-Math.PI * 0.5);
    this.groundShadowMat = new THREE.MeshBasicMaterial({
      map: shTex,
      color: 0x0b1116,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.groundShadowMesh = new THREE.Mesh(this.groundShadowGeom, this.groundShadowMat);
    this.groundShadowMesh.position.y = this.footGroundOffsetY + 0.012;
    this.root.add(this.groundShadowMesh);

    scene.add(this.root);
  }

  /** Whether Meera holds the shepherd's-crook lantern staff. */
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

    // Smooth animation state weights (matched to faster 3.6 m/s walk & 6.8 m/s run)
    const targetMove = grounded && speed > 0.14 ? 1 : 0;
    const targetRun = grounded && speed > 4.2 ? 1 : 0;
    const targetAir = !grounded ? 1 : 0;
    const lerpRate = Math.min(1, dt * 11);

    this.blendMove += (targetMove - this.blendMove) * lerpRate;
    this.blendRun += (targetRun - this.blendRun) * lerpRate;
    this.blendAir += (targetAir - this.blendAir) * Math.min(1, dt * 14);

    // Advance underlying idle breathing & lantern flicker
    this.mira.update?.(dt);

    // Stride cadence scaled directly to actual world speed so boots grip ground without skating!
    const speedNorm = Math.min(1.4, Math.max(0.55, speed / 3.6));
    const cadence = THREE.MathUtils.lerp(9.6, 14.8, this.blendRun) * (0.68 + 0.32 * speedNorm);
    if (this.blendMove > 0.02) {
      this.gaitPhase += dt * cadence * this.blendMove;
    }

    const strideSin = Math.sin(this.gaitPhase);
    const strideCos = Math.cos(this.gaitPhase);

    // Controlled leg swing keeps boots planted cleanly and never pokes through the yellow coat hem!
    const legSwing = THREE.MathUtils.lerp(0.38, 0.54, this.blendRun) * this.blendMove;
    const armSwing = THREE.MathUtils.lerp(0.24, 0.42, this.blendRun) * this.blendMove;
    const dipAmp = THREE.MathUtils.lerp(0.012, 0.022, this.blendRun) * this.blendMove;

    // Legs
    if (this.leftLeg && this.rightLeg) {
      const groundL = strideSin * legSwing;
      const groundR = -strideSin * legSwing;
      const airL = vy > 0.4 ? -0.38 : 0.22;
      const airR = vy > 0.4 ? 0.28 : -0.3;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(groundL, airL, this.blendAir);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(groundR, airR, this.blendAir);
    }

    // Arms (right hand holds the shepherd's-crook staff so keep its swing steady)
    if (this.leftArm) {
      const groundLeftX = -strideSin * armSwing;
      const airLeftX = -0.32;
      const airLeftZ = 0.72;
      this.leftArm.rotation.x = THREE.MathUtils.lerp(
        this.baseLeftArmRot.x + groundLeftX,
        airLeftX,
        this.blendAir,
      );
      this.leftArm.rotation.z = THREE.MathUtils.lerp(
        this.baseLeftArmRot.z + Math.max(0, strideCos) * 0.04 * this.blendMove,
        airLeftZ,
        this.blendAir,
      );
    }
    if (this.rightArm) {
      const groundRightX = this.baseRightArmRot.x + strideSin * armSwing * 0.24;
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        groundRightX,
        this.baseRightArmRot.x - 0.14,
        this.blendAir,
      );
      this.rightArm.rotation.z = THREE.MathUtils.lerp(
        this.baseRightArmRot.z,
        this.baseRightArmRot.z - 0.1,
        this.blendAir,
      );
    }

    // Subtle downward weight settle on step contact — never bounces BOTH feet up into the air!
    const stepDipY = -Math.abs(strideSin) * dipAmp * (1 - this.blendAir);
    this.modelPivot.position.y = this.footGroundOffsetY + stepDipY;

    const forwardLean = sliding ? -0.16 : 0.03 * this.blendMove + 0.055 * this.blendRun;
    const airTilt = this.blendAir * THREE.MathUtils.clamp(vy * -0.02, -0.1, 0.1);
    this.modelPivot.rotation.x = THREE.MathUtils.lerp(
      this.modelPivot.rotation.x,
      forwardLean + airTilt,
      Math.min(1, dt * 11),
    );

    if (this.head) {
      this.head.rotation.x = -forwardLean * 0.45;
    }

    // Smoothly shrink/soften ground contact shadow while airborne
    const shScale = THREE.MathUtils.lerp(1.0, 0.72, this.blendAir);
    this.groundShadowMesh.scale.set(shScale, 1, shScale);
    this.groundShadowMat.opacity = THREE.MathUtils.lerp(0.8, 0.34, this.blendAir);

    // Damped lantern inertia swing without jitter
    if (this.lanternSwing) {
      const targetLanternX = strideCos * 0.11 * this.blendMove - vy * 0.03 * this.blendAir;
      this.smoothedLanternX += (targetLanternX - this.smoothedLanternX) * Math.min(1, dt * 10);
      this.lanternSwing.rotation.x = this.smoothedLanternX;
    }
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    this.mira.dispose();
    this.groundShadowGeom.dispose();
    this.groundShadowMat.dispose();
    this.groundShadowTex?.dispose();
  }
}
