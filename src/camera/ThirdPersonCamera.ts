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

  // Free Camera state (zero collision clamping, flies anywhere on the island).
  private freeCam = false;
  private freeCamSpeed = 12.0;
  private freeYaw = 0;
  private freePitch = 0;
  private readonly freePos = new THREE.Vector3();
  private readonly freeForward = new THREE.Vector3();
  private readonly freeRight = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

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
      this.freeCamSpeed = clamp(this.freeCamSpeed * (input.zoomDelta < 0 ? 1.2 : 1 / 1.2), 2.0, 42.0);
    }

    const cosP = Math.cos(this.freePitch);
    this.freeForward.set(
      -Math.sin(this.freeYaw) * cosP,
      Math.sin(this.freePitch),
      -Math.cos(this.freeYaw) * cosP,
    ).normalize();
    this.freeRight.crossVectors(this.freeForward, this.worldUp).normalize();

    const speed = this.freeCamSpeed * (input.fast ? 2.6 : 1.0);
    this.freePos.addScaledVector(this.freeForward, input.moveY * speed * frameDt);
    this.freePos.addScaledVector(this.freeRight, input.moveX * speed * frameDt);
    this.freePos.y += input.moveUp * speed * frameDt;

    this.camera.position.copy(this.freePos);
    const lookTarget = this.freeForward.clone().add(this.freePos);
    this.camera.lookAt(lookTarget);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = Math.max(0.01, aspect);
    this.camera.updateProjectionMatrix();
  }

  snapToTarget(feetPos: { x: number; y: number; z: number }): void {
    this.smoothedPivot.set(feetPos.x, feetPos.y + this.config.camera.pivotHeight, feetPos.z);
    this.pivotInitialized = true;
    this.applyTransform();
  }

  update(
    frameDt: number,
    targetFeetPos: { x: number; y: number; z: number },
    input: Pick<InputSnapshot, 'lookDeltaX' | 'lookDeltaY' | 'zoomDelta'>,
  ): void {
    const c = this.config.camera;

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
    return {
      x: Math.sin(this.yawRad) * cosPitch,
      y: Math.sin(this.pitchRad),
      z: Math.cos(this.yawRad) * cosPitch,
    };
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
