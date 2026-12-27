import RAPIER from '@dimforge/rapier3d-compat';
import type { GameConfig } from '../config/gameConfig';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { InputSnapshot } from '../input/actions';
import {
  computeCameraRelativeDirection,
  computeDownhillTangent,
  computeJumpVelocity,
  computeSlopeAngleDeg,
  dampAngleRad,
  degToRad,
  integrateVerticalMotion,
  lerpAngleRad,
  lerpVec3,
  stepHorizontalVelocity,
  stepJumpTimers,
  type JumpTimingState,
  type Vec2,
  type Vec3,
} from './movementMath';

export interface PlayerTelemetry {
  position: Vec3;
  velocity: Vec3;
  horizontalSpeed: number;
  grounded: boolean;
  sliding: boolean;
  slopeAngleDeg: number;
  yawRad: number;
  respawnCount: number;
}

export interface InterpolatedTransform {
  /** World-space position of Mira's feet. */
  position: Vec3;
  /** Facing yaw in radians (0 faces -Z). */
  yawRad: number;
}

/**
 * Drives the kinematic capsule body using Rapier's KinematicCharacterController.
 * Completely independent of the visual mesh so a GLB character can replace it later.
 */
export class PlayerController {
  private readonly config: GameConfig;
  private readonly physics: PhysicsWorld;
  private readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  readonly capsuleCenterOffsetY: number;

  private prevFeetPos: Vec3;
  private currFeetPos: Vec3;
  private prevYawRad = 0;
  private currYawRad = 0;

  private horizontalVelocity: Vec2 = { x: 0, z: 0 };
  private slideVelocity: Vec3 = { x: 0, y: 0, z: 0 };
  private verticalVelocity = 0;

  private jumpTiming: JumpTimingState = { coyoteTimer: 0, jumpBufferTimer: 0 };
  private grounded = false;
  private sliding = false;
  private slopeAngleDeg = 0;
  private groundedSafeTicks = 0;
  private lastSafePos: Vec3;
  private respawnCount = 0;
  private respawnThresholdY: number;
  private isUnsafeCollider: ((collider: RAPIER.Collider) => boolean) | null = null;
  private onRespawnCallback: (() => void) | null = null;
  private customSafePointGetter: (() => Vec3) | null = null;

  constructor(physics: PhysicsWorld, config: GameConfig) {
    this.physics = physics;
    this.config = config;

    const radius = config.player.radius;
    const cylinderHalfHeight = Math.max(0.05, config.player.totalHeight * 0.5 - radius);
    this.capsuleCenterOffsetY = cylinderHalfHeight + radius;

    const { body, collider } = physics.createKinematicCapsule(
      radius,
      cylinderHalfHeight,
      config.player.spawnPosition,
    );
    this.body = body;
    this.collider = collider;

    this.controller = physics.createCharacterController(config.physics.characterOffset);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setSlideEnabled(true);
    this.controller.setNormalNudgeFactor(0.001);
    this.syncControllerSettings();

    const spawn = { ...config.player.spawnPosition };
    this.prevFeetPos = { ...spawn };
    this.currFeetPos = { ...spawn };
    this.lastSafePos = { ...spawn };
    this.respawnThresholdY = config.player.respawnFallY;
  }

  configureWorldHooks(hooks: {
    respawnThresholdY: number;
    isUnsafeCollider?: (collider: RAPIER.Collider) => boolean;
    getFallbackSafePoint?: () => Vec3;
    onRespawn?: () => void;
  }): void {
    this.respawnThresholdY = hooks.respawnThresholdY;
    this.isUnsafeCollider = hooks.isUnsafeCollider ?? null;
    this.customSafePointGetter = hooks.getFallbackSafePoint ?? null;
    this.onRespawnCallback = hooks.onRespawn ?? null;
  }

  teleportTo(feetPos: Vec3, yawRad?: number): void {
    const bodyPos = {
      x: feetPos.x,
      y: feetPos.y + this.capsuleCenterOffsetY,
      z: feetPos.z,
    };
    this.body.setTranslation(bodyPos, true);
    this.body.setNextKinematicTranslation(bodyPos);
    this.physics.world.propagateModifiedBodyPositionsToColliders();

    this.prevFeetPos = { ...feetPos };
    this.currFeetPos = { ...feetPos };
    this.lastSafePos = { ...feetPos };
    if (yawRad !== undefined) {
      this.prevYawRad = yawRad;
      this.currYawRad = yawRad;
    }
    this.horizontalVelocity = { x: 0, z: 0 };
    this.slideVelocity = { x: 0, y: 0, z: 0 };
    this.verticalVelocity = 0;
    this.jumpTiming = { coyoteTimer: 0, jumpBufferTimer: 0 };
    this.grounded = false;
    this.sliding = false;
    this.slopeAngleDeg = 0;
    this.groundedSafeTicks = 0;
  }

  /** Re-applies live config values (called when debug panel sliders change). */
  syncControllerSettings(): void {
    const p = this.config.player;
    this.controller.setOffset(this.config.physics.characterOffset);
    this.controller.setMaxSlopeClimbAngle(degToRad(p.maxSlopeClimbAngleDeg));
    this.controller.setMinSlopeSlideAngle(degToRad(p.minSlopeSlideAngleDeg));
    this.controller.enableAutostep(p.autostepMaxHeight, p.autostepMinWidth, false);
    this.controller.enableSnapToGround(p.snapToGroundDistance);
  }

  fixedUpdate(
    fixedDt: number,
    input: Pick<InputSnapshot, 'moveX' | 'moveY' | 'run' | 'jumpHeld' | 'jumpPressed'>,
    cameraYawRad: number,
  ): void {
    const p = this.config.player;
    const phys = this.config.physics;

    // Record previous state for render interpolation.
    this.prevFeetPos = { ...this.currFeetPos };
    this.prevYawRad = this.currYawRad;

    const desiredDir = computeCameraRelativeDirection(input.moveX, input.moveY, cameraYawRad);
    const hasMoveInput = desiredDir.x * desiredDir.x + desiredDir.z * desiredDir.z > 1e-6;
    const inputMag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const targetSpeed = hasMoveInput
      ? (input.run ? p.runSpeed : p.walkSpeed) * (inputMag > 0 ? inputMag : 1)
      : 0;

    const canControlGround = this.grounded && !this.sliding;
    this.horizontalVelocity = stepHorizontalVelocity(
      this.horizontalVelocity,
      desiredDir,
      targetSpeed,
      canControlGround ? p.groundAcceleration : p.airAcceleration,
      canControlGround ? p.groundDeceleration : p.airDeceleration,
      fixedDt,
    );

    // Smoothly turn character toward movement direction when moving.
    if (hasMoveInput) {
      const targetYaw = Math.atan2(-desiredDir.x, -desiredDir.z);
      this.currYawRad = dampAngleRad(this.currYawRad, targetYaw, p.turnRate, fixedDt);
    }

    // Update coyote time & jump buffer (disallow jumping while sliding down steep slopes).
    const jumpResult = stepJumpTimers(this.jumpTiming, {
      grounded: this.grounded && !this.sliding,
      jumpPressed: input.jumpPressed,
      coyoteTimeSec: p.coyoteTimeSec,
      jumpBufferSec: p.jumpBufferSec,
      dt: fixedDt,
    });
    this.jumpTiming = jumpResult.nextState;

    let jumpedThisTick = false;
    if (jumpResult.shouldJump) {
      this.verticalVelocity = computeJumpVelocity(phys.gravity, p.jumpHeight);
      this.grounded = false;
      this.sliding = false;
      this.slideVelocity = { x: 0, y: 0, z: 0 };
      this.groundedSafeTicks = 0;
      jumpedThisTick = true;
    }

    // Only snap downward while grounded or descending — keeping snapToGround active during the
    // upward arc of a jump pulls the capsule back down onto the floor when pressed against a ledge.
    if (jumpedThisTick || this.verticalVelocity > 0) {
      this.controller.disableSnapToGround();
    } else {
      this.controller.enableSnapToGround(p.snapToGroundDistance);
    }

    // Vertical integration with stronger gravity when falling.
    // When grounded and completely idle, avoid slamming downward into flat box colliders every tick
    // (which causes micro vertical ping-pong between characterOffset and normalNudgeFactor).
    const idleOnFlatGround =
      this.grounded && !this.sliding && !hasMoveInput && !jumpedThisTick && this.slopeAngleDeg < 2;
    let deltaY: number;
    if (idleOnFlatGround) {
      this.verticalVelocity = -0.05;
      deltaY = -0.05 * fixedDt;
    } else {
      const verticalStep = integrateVerticalMotion({
        velocityY: this.verticalVelocity,
        gravity: phys.gravity,
        fallGravityMultiplier: phys.fallGravityMultiplier,
        dt: fixedDt,
      });
      this.verticalVelocity = verticalStep.nextVelocityY;
      deltaY = verticalStep.deltaY;
    }

    const desiredDelta: Vec3 = {
      x: (this.horizontalVelocity.x + this.slideVelocity.x) * fixedDt,
      y: deltaY + this.slideVelocity.y * fixedDt,
      z: (this.horizontalVelocity.z + this.slideVelocity.z) * fixedDt,
    };

    // Solve move-and-slide against world geometry using Rapier's KinematicCharacterController.
    this.controller.computeColliderMovement(
      this.collider,
      desiredDelta,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    );

    const corrected = this.controller.computedMovement();
    const rawBodyPos = this.body.translation();
    const nextBodyPos: Vec3 = {
      x: rawBodyPos.x + corrected.x,
      y: rawBodyPos.y + corrected.y,
      z: rawBodyPos.z + corrected.z,
    };
    this.body.setNextKinematicTranslation(nextBodyPos);

    this.currFeetPos = {
      x: nextBodyPos.x,
      y: nextBodyPos.y - this.capsuleCenterOffsetY,
      z: nextBodyPos.z,
    };

    // Analyze floor/slope contacts from the controller's collision list.
    const contactAnalysis = this.inspectContacts();
    const controllerGrounded = !jumpedThisTick && this.controller.computedGrounded();
    const isSteppingUp =
      contactAnalysis.hitSteepSlope &&
      this.isWalkableStepEdge(contactAnalysis.steepSlopeNormal, this.prevFeetPos.y);

    if (contactAnalysis.hitSteepSlope && !jumpedThisTick && !isSteppingUp) {
      this.sliding = true;
      this.grounded = false;
      this.slopeAngleDeg = contactAnalysis.steepSlopeAngleDeg;
      const downhill = computeDownhillTangent(contactAnalysis.steepSlopeNormal);
      this.slideVelocity = {
        x: this.slideVelocity.x + downhill.x * p.slopeSlideAcceleration * fixedDt,
        y: this.slideVelocity.y + downhill.y * p.slopeSlideAcceleration * fixedDt,
        z: this.slideVelocity.z + downhill.z * p.slopeSlideAcceleration * fixedDt,
      };
      const slideSpeed = Math.hypot(
        this.slideVelocity.x,
        this.slideVelocity.y,
        this.slideVelocity.z,
      );
      if (slideSpeed > p.slopeSlideMaxSpeed) {
        const scale = p.slopeSlideMaxSpeed / slideSpeed;
        this.slideVelocity.x *= scale;
        this.slideVelocity.y *= scale;
        this.slideVelocity.z *= scale;
      }
      // Damp player input pushing straight up the steep slope.
      this.horizontalVelocity = {
        x: this.horizontalVelocity.x * 0.5,
        z: this.horizontalVelocity.z * 0.5,
      };
      if (this.verticalVelocity < 0) {
        this.verticalVelocity = p.groundedStickVelocity;
      }
      this.groundedSafeTicks = 0;
    } else if (controllerGrounded) {
      this.grounded = true;
      this.sliding = false;
      this.slideVelocity = { x: 0, y: 0, z: 0 };
      this.slopeAngleDeg = contactAnalysis.walkableSlopeAngleDeg;
      this.verticalVelocity = p.groundedStickVelocity;

      // Record safe respawn point only on clearly walkable, stable surfaces.
      if (this.slopeAngleDeg <= p.maxSlopeClimbAngleDeg - 2 && !contactAnalysis.standingOnUnsafe) {
        this.groundedSafeTicks += 1;
        if (this.groundedSafeTicks >= p.safePointGroundedTicks) {
          this.lastSafePos = { ...this.currFeetPos };
        }
      } else {
        this.groundedSafeTicks = 0;
      }
    } else {
      this.grounded = false;
      this.sliding = false;
      this.slopeAngleDeg = 0;
      this.groundedSafeTicks = 0;
      // Decay residual slide momentum smoothly in air.
      const airSlideDecay = Math.exp(-3 * fixedDt);
      this.slideVelocity.x *= airSlideDecay;
      this.slideVelocity.y *= airSlideDecay;
      this.slideVelocity.z *= airSlideDecay;

      // Cancel upward velocity immediately if bonking head on a ceiling (e.g. tunnel).
      if (contactAnalysis.hitCeiling && this.verticalVelocity > 0) {
        this.verticalVelocity = 0;
      }
    }

    // Respawn if fallen below world/deep-water threshold.
    if (this.currFeetPos.y < this.respawnThresholdY) {
      this.respawn();
    }
  }

  respawn(): void {
    const safe = this.customSafePointGetter ? this.customSafePointGetter() : this.lastSafePos;
    this.teleportTo(safe);
    this.respawnCount += 1;
    this.onRespawnCallback?.();
  }

  getInterpolatedTransform(alpha: number): InterpolatedTransform {
    return {
      position: lerpVec3(this.prevFeetPos, this.currFeetPos, alpha),
      yawRad: lerpAngleRad(this.prevYawRad, this.currYawRad, alpha),
    };
  }

  getTelemetry(): PlayerTelemetry {
    const vx = this.horizontalVelocity.x + this.slideVelocity.x;
    const vz = this.horizontalVelocity.z + this.slideVelocity.z;
    const vy = this.grounded ? 0 : this.verticalVelocity + this.slideVelocity.y;
    return {
      position: { ...this.currFeetPos },
      velocity: { x: vx, y: vy, z: vz },
      horizontalSpeed: Math.hypot(vx, vz),
      grounded: this.grounded,
      sliding: this.sliding,
      slopeAngleDeg: this.slopeAngleDeg,
      yawRad: this.currYawRad,
      respawnCount: this.respawnCount,
    };
  }

  dispose(): void {
    this.physics.removeCharacterController(this.controller);
  }

  /**
   * Rounded capsule bottoms grazing a sharp stair/curb corner report tilted normals (45–80°).
   * Probe downward just past the contact rim: if there is a flat walkable top within
   * `autostepMaxHeight`, treat it as a step riser rather than a steep cliff slope.
   */
  private isWalkableStepEdge(steepNormal: Vec3, baseFeetY: number): boolean {
    const hLen = Math.hypot(steepNormal.x, steepNormal.z);
    if (hLen < 0.05) return false;
    const p = this.config.player;
    const probeAhead = p.radius + 0.06;
    const originY = baseFeetY + p.autostepMaxHeight + 0.08;
    const maxDist = p.autostepMaxHeight + 0.1;
    const hit = this.physics.castRayWithNormal(
      {
        x: this.prevFeetPos.x - (steepNormal.x / hLen) * probeAhead,
        y: originY,
        z: this.prevFeetPos.z - (steepNormal.z / hLen) * probeAhead,
      },
      { x: 0, y: -1, z: 0 },
      maxDist,
      this.collider,
    );
    if (!hit || hit.distance <= 0.01) return false;
    if (hit.normal.y < p.minGroundedNormalY) return false;
    const stepTopY = originY - hit.distance;
    return stepTopY > baseFeetY + 0.01 && stepTopY - baseFeetY <= p.autostepMaxHeight + 0.03;
  }

  private inspectContacts(): {
    walkableSlopeAngleDeg: number;
    hitSteepSlope: boolean;
    steepSlopeAngleDeg: number;
    steepSlopeNormal: Vec3;
    hitCeiling: boolean;
    standingOnUnsafe: boolean;
  } {
    const count = this.controller.numComputedCollisions();
    const maxClimbDeg = this.config.player.maxSlopeClimbAngleDeg;

    let walkableSlopeAngleDeg = 0;
    let foundWalkable = false;
    let hitSteepSlope = false;
    let steepSlopeAngleDeg = 0;
    let steepSlopeNormal: Vec3 = { x: 0, y: 1, z: 0 };
    let hitCeiling = false;
    let standingOnUnsafe = false;

    for (let i = 0; i < count; i += 1) {
      const collision = this.controller.computedCollision(i);
      if (!collision) continue;

      const n = collision.normal1;
      if (n.y < -0.5) {
        hitCeiling = true;
        continue;
      }

      // Ignore nearly vertical walls (normal.y close to 0).
      if (n.y < 0.05) continue;

      if (collision.collider && this.isUnsafeCollider?.(collision.collider)) {
        standingOnUnsafe = true;
      }

      const angleDeg = computeSlopeAngleDeg(n.y);
      if (angleDeg <= maxClimbDeg + 0.5) {
        if (!foundWalkable || angleDeg < walkableSlopeAngleDeg) {
          walkableSlopeAngleDeg = angleDeg;
          foundWalkable = true;
        }
      } else if (angleDeg > maxClimbDeg + 0.5 && angleDeg < 88) {
        hitSteepSlope = true;
        if (angleDeg > steepSlopeAngleDeg) {
          steepSlopeAngleDeg = angleDeg;
          steepSlopeNormal = { x: n.x, y: n.y, z: n.z };
        }
      }
    }

    // If standing solidly on a walkable surface, don't trigger a steep slide from brushing a ramp edge.
    if (foundWalkable && walkableSlopeAngleDeg <= maxClimbDeg - 1) {
      hitSteepSlope = false;
    }

    return {
      walkableSlopeAngleDeg,
      hitSteepSlope,
      steepSlopeAngleDeg,
      steepSlopeNormal,
      hitCeiling,
      standingOnUnsafe,
    };
  }
}
