import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { GameConfig } from '../config/gameConfig';
import type { FreeCamInputSnapshot, InputSnapshot } from '../input/actions';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { clamp, dampScalar } from '../player/movementMath';

/**
 * Third-person orbit camera with pointer-lock look, scroll zoom,
 * frame-rate-independent damping, and Rapier sphere shape-cast collision avoidance.
 * Pulls in immediately/quickly against walls or ground and eases back out slowly.
 */
export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly config: GameConfig;
  private readonly physics: PhysicsWorld;
  private readonly excludeCollider: RAPIER.Collider;

  private yawRad: number;
  private pitchRad: number;
  private targetDistance: number;
  private smoothedDesiredDistance: number;
  private currentDistance: number;
  private readonly smoothedPivot = new THREE.Vector3();
  private pivotInitialized = false;
  private dialogueFocusTarget: { x: number; y: number; z: number } | null = null;
  private cinematicPose: {
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
  } | null = null;
  private readonly dialogueLookAt = new THREE.Vector3();
  private readonly dialogueCamGoal = new THREE.Vector3();

  // Free Camera state (zero collision clamping, flies anywhere on the island).
  private freeCam = false;
  private freeCamSpeed = 12.0;
  private freeYaw = 0;
  private freePitch = 0;
  private readonly freePos = new THREE.Vector3();
  private readonly freeForward = new THREE.Vector3();
  private readonly freeRight = new THREE.Vector3();
  private readonly freeLookTarget = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly boomDir = { x: 0, y: 0, z: 1 };

  constructor(
    config: GameConfig,
    physics: PhysicsWorld,
    excludeCollider: RAPIER.Collider,
    aspect: number,
  ) {
    this.config = config;
    this.physics = physics;
    this.excludeCollider = excludeCollider;

    const c = config.camera;
    this.camera = new THREE.PerspectiveCamera(c.fovDeg, aspect, c.near, c.far);
    this.yawRad = c.initialYawRad;
    this.pitchRad = c.initialPitchRad;
    this.targetDistance = clamp(c.defaultDistance, c.minDistance, c.maxDistance);
    this.smoothedDesiredDistance = this.targetDistance;
    this.currentDistance = this.targetDistance;
  }

  get yaw(): number {
    return this.yawRad;
  }

  get pitch(): number {
    return this.pitchRad;
  }

  get distance(): number {
    return this.currentDistance;
  }

  get isFreeCam(): boolean {
    return this.freeCam;
  }

  get freeCamMoveSpeed(): number {
    return this.freeCamSpeed;
  }

  toggleFreeCam(): boolean {
    this.setFreeCam(!this.freeCam);
    return this.freeCam;
  }

  setFreeCam(enabled: boolean): void {
    if (this.freeCam === enabled) return;
    this.freeCam = enabled;
    if (enabled) {
      this.freePos.copy(this.camera.position);
      const lookDir = new THREE.Vector3();
      this.camera.getWorldDirection(lookDir);
      this.freeYaw = Math.atan2(-lookDir.x, -lookDir.z);
      this.freePitch = clamp(Math.asin(clamp(lookDir.y, -0.99, 0.99)), -1.48, 1.48);
    }
  }

  /** Updates Free Camera flight using WASD + Space/E (up) + Q/C (down) + Shift (boost) + mouse look. */
  updateFreeCam(frameDt: number, input: FreeCamInputSnapshot): void {
    const c = this.config.camera;
    const ySign = c.invertY ? 1 : -1;
    this.freeYaw -= input.lookDeltaX * c.mouseSensitivity * 1.15;
    this.freePitch = clamp(
      this.freePitch + input.lookDeltaY * c.mouseSensitivity * 1.15 * ySign,
      -1.48,
      1.48,
    );

    if (input.zoomDelta !== 0) {
      // Scroll up (negative deltaY) speeds up, scroll down slows down.
      this.freeCamSpeed = clamp(
        this.freeCamSpeed * (input.zoomDelta < 0 ? 1.2 : 1 / 1.2),
        2.0,
        42.0,
      );
    }

    const cosP = Math.cos(this.freePitch);
    this.freeForward
      .set(-Math.sin(this.freeYaw) * cosP, Math.sin(this.freePitch), -Math.cos(this.freeYaw) * cosP)
      .normalize();
    this.freeRight.crossVectors(this.freeForward, this.worldUp).normalize();

    const speed = this.freeCamSpeed * (input.fast ? 2.6 : 1.0);
    this.freePos.addScaledVector(this.freeForward, input.moveY * speed * frameDt);
    this.freePos.addScaledVector(this.freeRight, input.moveX * speed * frameDt);
    this.freePos.y += input.moveUp * speed * frameDt;

    this.camera.position.copy(this.freePos);
    this.freeLookTarget.copy(this.freeForward).add(this.freePos);
    this.camera.lookAt(this.freeLookTarget);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.01, aspect);
    this.camera.updateProjectionMatrix();
  }

  setDialogueFocus(target: { x: number; y: number; z: number } | null): void {
    const wasActive = this.dialogueFocusTarget !== null;
    this.dialogueFocusTarget = target ? { ...target } : null;
    if (wasActive && !target) {
      // Restore normal follow distance cleanly so exiting dialogue never leaves camera inside Mira's head.
      this.currentDistance = Math.max(this.currentDistance, Math.min(this.targetDistance, 3.2));
      this.pivotInitialized = false;
    }
  }

  snapToTarget(feetPos: { x: number; y: number; z: number }): void {
    this.smoothedPivot.set(feetPos.x, feetPos.y + this.config.camera.pivotHeight, feetPos.z);
    this.pivotInitialized = true;
    this.applyTransform();
  }

  /** Aligns camera yaw behind the character facing angle with a comfortable pitch. */
  recenterBehindYaw(yawRad: number): void {
    this.yawRad = yawRad;
    this.pitchRad = this.config.camera.initialPitchRad;
  }

  setCinematicPose(
    pos: { x: number; y: number; z: number } | null,
    lookAt?: { x: number; y: number; z: number },
  ): void {
    if (!pos || !lookAt) {
      this.cinematicPose = null;
      return;
    }
    if (!this.cinematicPose) {
      this.cinematicPose = {
        pos: new THREE.Vector3(pos.x, pos.y, pos.z),
        lookAt: new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z),
      };
    } else {
      this.cinematicPose.pos.set(pos.x, pos.y, pos.z);
      this.cinematicPose.lookAt.set(lookAt.x, lookAt.y, lookAt.z);
    }
  }

  update(
    frameDt: number,
    targetFeetPos: { x: number; y: number; z: number },
    input: Pick<InputSnapshot, 'lookDeltaX' | 'lookDeltaY' | 'zoomDelta'>,
  ): void {
    if (this.cinematicPose) {
      const k = Math.min(1, frameDt * 3.4);
      this.camera.position.lerp(this.cinematicPose.pos, k);
      this.smoothedPivot.lerp(this.cinematicPose.lookAt, k);
      this.camera.lookAt(this.smoothedPivot);
      return;
    }
    const c = this.config.camera;

    // Gentle side-angle framing between Mira and speaker while talking.
    if (this.dialogueFocusTarget) {
      const f = this.dialogueFocusTarget;
      const midX = (targetFeetPos.x + f.x) * 0.5;
      const midY = (targetFeetPos.y + 1.0 + f.y) * 0.5;
      const midZ = (targetFeetPos.z + f.z) * 0.5;
      const dx = f.x - targetFeetPos.x;
      const dz = f.z - targetFeetPos.z;
      const d = Math.hypot(dx, dz) || 1;
      // Offset perpendicular to speaker line so both Mira & speaker read cleanly above dialogue box.
      const sideX = -dz / d;
      const sideZ = dx / d;
      this.dialogueCamGoal.set(
        midX + sideX * 2.45 - (dx / d) * 1.15,
        midY + 0.55,
        midZ + sideZ * 2.45 - (dz / d) * 1.15,
      );
      this.dialogueLookAt.set(midX, midY - 0.12, midZ);
      // Avoid parking dialogue camera behind stalls/walls by sphere-casting from midpoint to goal.
      const gx = this.dialogueCamGoal.x - this.dialogueLookAt.x;
      const gy = this.dialogueCamGoal.y - this.dialogueLookAt.y;
      const gz = this.dialogueCamGoal.z - this.dialogueLookAt.z;
      const gLen = Math.hypot(gx, gy, gz);
      if (gLen > 0.25) {
        const hit = this.physics.castSphere(
          { x: this.dialogueLookAt.x, y: this.dialogueLookAt.y, z: this.dialogueLookAt.z },
          { x: gx / gLen, y: gy / gLen, z: gz / gLen },
          gLen,
          c.collisionSphereRadius,
          this.excludeCollider,
        );
        if (hit && hit.distance > 0.8) {
          const safe = Math.max(0.8, hit.distance - c.collisionPadding);
          const ratio = safe / gLen;
          this.dialogueCamGoal.set(
            this.dialogueLookAt.x + gx * ratio,
            this.dialogueLookAt.y + gy * ratio,
            this.dialogueLookAt.z + gz * ratio,
          );
        }
      }
      const t = Math.min(1, frameDt * 5.2);
      this.camera.position.lerp(this.dialogueCamGoal, t);
      this.smoothedPivot.lerp(this.dialogueLookAt, t);
      this.camera.lookAt(this.smoothedPivot);
      return;
    }

    // Update orbit angles from mouse delta.
    const ySign = c.invertY ? -1 : 1;
    this.yawRad -= input.lookDeltaX * c.mouseSensitivity;
    this.pitchRad = clamp(
      this.pitchRad + input.lookDeltaY * c.mouseSensitivity * ySign,
      c.minPitchRad,
      c.maxPitchRad,
    );

    // Update desired zoom distance (clamped strictly to [minDistance, maxDistance]).
    if (input.zoomDelta !== 0) {
      this.targetDistance = clamp(
        this.targetDistance + input.zoomDelta * c.zoomStep,
        c.minDistance,
        c.maxDistance,
      );
    }

    this.smoothedDesiredDistance = dampScalar(
      this.smoothedDesiredDistance,
      this.targetDistance,
      c.zoomDamping,
      frameDt,
    );

    // Smoothly follow target pivot position.
    const desiredPivotX = targetFeetPos.x;
    const desiredPivotY = targetFeetPos.y + c.pivotHeight;
    const desiredPivotZ = targetFeetPos.z;

    if (!this.pivotInitialized) {
      this.smoothedPivot.set(desiredPivotX, desiredPivotY, desiredPivotZ);
      this.pivotInitialized = true;
    } else {
      this.smoothedPivot.x = dampScalar(
        this.smoothedPivot.x,
        desiredPivotX,
        c.followDamping,
        frameDt,
      );
      this.smoothedPivot.y = dampScalar(
        this.smoothedPivot.y,
        desiredPivotY,
        c.followDamping,
        frameDt,
      );
      this.smoothedPivot.z = dampScalar(
        this.smoothedPivot.z,
        desiredPivotZ,
        c.followDamping,
        frameDt,
      );
    }

    // Compute unit vector from pivot outward to camera position.
    const dir = this.computeBoomDirection();

    // Shape-cast a sphere outward along the boom to prevent wall/ground clipping.
    const castHit = this.physics.castSphere(
      { x: this.smoothedPivot.x, y: this.smoothedPivot.y, z: this.smoothedPivot.z },
      dir,
      this.smoothedDesiredDistance,
      c.collisionSphereRadius,
      this.excludeCollider,
    );

    const safeDistance = castHit
      ? clamp(
          Math.min(castHit.distance - c.collisionPadding, castHit.distance * 0.95),
          0.2,
          this.smoothedDesiredDistance,
        )
      : this.smoothedDesiredDistance;

    if (safeDistance < this.currentDistance) {
      // Pull in rapidly AND hard-cap at safeDistance so camera never clips even for one frame.
      const damped = dampScalar(
        this.currentDistance,
        safeDistance,
        c.collisionPullInDamping,
        frameDt,
      );
      this.currentDistance = Math.min(damped, safeDistance);
    } else {
      // Ease back out smoothly once obstruction clears.
      this.currentDistance = dampScalar(
        this.currentDistance,
        safeDistance,
        c.collisionEaseOutDamping,
        frameDt,
      );
    }

    this.applyTransform(dir);
  }

  private computeBoomDirection(): { x: number; y: number; z: number } {
    const cosPitch = Math.cos(this.pitchRad);
    this.boomDir.x = Math.sin(this.yawRad) * cosPitch;
    this.boomDir.y = Math.sin(this.pitchRad);
    this.boomDir.z = Math.cos(this.yawRad) * cosPitch;
    return this.boomDir;
  }

  private applyTransform(dir = this.computeBoomDirection()): void {
    this.camera.position.set(
      this.smoothedPivot.x + dir.x * this.currentDistance,
      this.smoothedPivot.y + dir.y * this.currentDistance,
      this.smoothedPivot.z + dir.z * this.currentDistance,
    );
    this.camera.lookAt(this.smoothedPivot);
  }
}
