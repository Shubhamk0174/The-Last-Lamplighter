export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function radToDeg(radians: number): number {
  return (radians * 180) / Math.PI;
}

/**
 * Converts a 2D input vector (moveX = right, moveY = forward) into a world-space
 * horizontal direction relative to the camera yaw (0 looks down -Z).
 * Diagonal input is normalized so it is never faster than cardinal input.
 */
export function computeCameraRelativeDirection(
  moveX: number,
  moveY: number,
  cameraYawRad: number,
): Vec2 {
  const sinYaw = Math.sin(cameraYawRad);
  const cosYaw = Math.cos(cameraYawRad);

  // Forward (-Z rotated by yaw around +Y) and Right (+X rotated by yaw around +Y).
  const forwardX = -sinYaw;
  const forwardZ = -cosYaw;
  const rightX = cosYaw;
  const rightZ = -sinYaw;

  const worldX = rightX * moveX + forwardX * moveY;
  const worldZ = rightZ * moveX + forwardZ * moveY;
  const lengthSq = worldX * worldX + worldZ * worldZ;

  if (lengthSq <= 1e-12) {
    return { x: 0, z: 0 };
  }

  const invLength = 1 / Math.sqrt(lengthSq);
  return { x: worldX * invLength, z: worldZ * invLength };
}

/**
 * Moves current 2D velocity linearly toward target velocity by at most `maxDelta`.
 */
export function moveTowardsVec2(current: Vec2, target: Vec2, maxDelta: number): Vec2 {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  const distSq = dx * dx + dz * dz;
  if (distSq <= maxDelta * maxDelta || distSq <= 1e-12) {
    return { x: target.x, z: target.z };
  }
  const scale = maxDelta / Math.sqrt(distSq);
  return { x: current.x + dx * scale, z: current.z + dz * scale };
}

/**
 * Advances horizontal velocity toward the desired speed along `direction`,
 * applying acceleration when input is present and deceleration when stopping.
 */
export function stepHorizontalVelocity(
  current: Vec2,
  direction: Vec2,
  targetSpeed: number,
  acceleration: number,
  deceleration: number,
  dt: number,
): Vec2 {
  const hasInput = direction.x * direction.x + direction.z * direction.z > 1e-6;
  const target: Vec2 = hasInput
    ? { x: direction.x * targetSpeed, z: direction.z * targetSpeed }
    : { x: 0, z: 0 };
  const rate = hasInput ? acceleration : deceleration;
  return moveTowardsVec2(current, target, Math.max(0, rate * dt));
}

/**
 * Computes the shortest signed angle from `fromRad` to `toRad` in [-PI, PI].
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let delta = (toRad - fromRad) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/**
 * Frame-rate-independent exponential smoothing for yaw angles.
 */
export function dampAngleRad(fromRad: number, toRad: number, rate: number, dt: number): number {
  if (dt <= 0) return fromRad;
  const alpha = 1 - Math.exp(-Math.max(0, rate) * dt);
  return fromRad + shortestAngleDelta(fromRad, toRad) * alpha;
}

/**
 * Frame-rate-independent exponential smoothing for scalars.
 */
export function dampScalar(current: number, target: number, rate: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-Math.max(0, rate) * dt);
  return current + (target - current) * alpha;
}

/**
 * Computes the initial upward jump velocity required to reach `jumpHeight` meters
 * under downward gravity `gravity` (positive m/s^2).
 */
export function computeJumpVelocity(gravity: number, jumpHeight: number): number {
  if (gravity <= 0 || jumpHeight <= 0) return 0;
  return Math.sqrt(2 * gravity * jumpHeight);
}

export interface VerticalStepParams {
  velocityY: number;
  gravity: number;
  fallGravityMultiplier: number;
  dt: number;
}

/**
 * Integrates one fixed tick of vertical motion using asymmetric gravity
 * (heavier while falling) and trapezoidal displacement so discrete jump apex
 * height matches the analytic target closely across timesteps.
 */
export function integrateVerticalMotion(params: VerticalStepParams): {
  nextVelocityY: number;
  deltaY: number;
} {
  const effectiveGravity =
    params.velocityY <= 0 ? params.gravity * params.fallGravityMultiplier : params.gravity;
  const nextVelocityY = params.velocityY - effectiveGravity * params.dt;
  const deltaY = 0.5 * (params.velocityY + nextVelocityY) * params.dt;
  return { nextVelocityY, deltaY };
}

export interface JumpTimingState {
  coyoteTimer: number;
  jumpBufferTimer: number;
}

export interface JumpTimingInput {
  grounded: boolean;
  jumpPressed: boolean;
  coyoteTimeSec: number;
  jumpBufferSec: number;
  dt: number;
}

/**
 * Updates coyote-time and jump-buffer timers and reports whether a jump should fire.
 */
export function stepJumpTimers(
  state: JumpTimingState,
  input: JumpTimingInput,
): { shouldJump: boolean; nextState: JumpTimingState } {
  const coyoteTimer = input.grounded
    ? input.coyoteTimeSec
    : Math.max(0, state.coyoteTimer - input.dt);

  const jumpBufferTimer = input.jumpPressed
    ? input.jumpBufferSec
    : Math.max(0, state.jumpBufferTimer - input.dt);

  if (coyoteTimer > 0 && jumpBufferTimer > 0) {
    return {
      shouldJump: true,
      nextState: { coyoteTimer: 0, jumpBufferTimer: 0 },
    };
  }

  return {
    shouldJump: false,
    nextState: { coyoteTimer, jumpBufferTimer },
  };
}

/**
 * Returns the angle between a surface normal and world +Y in degrees.
 */
export function computeSlopeAngleDeg(normalY: number): number {
  return radToDeg(Math.acos(clamp(normalY, -1, 1)));
}

/**
 * Projects world down (0, -1, 0) onto the tangent plane of a slope normal.
 * Returns a unit vector pointing straight downhill along the surface.
 */
export function computeDownhillTangent(normal: Vec3): Vec3 {
  // down = (0, -1, 0); dot(down, normal) = -normal.y
  const dot = -normal.y;
  const tx = -dot * normal.x;
  const ty = -1 - dot * normal.y;
  const tz = -dot * normal.z;
  const lengthSq = tx * tx + ty * ty + tz * tz;
  if (lengthSq <= 1e-12) {
    return { x: 0, y: 0, z: 0 };
  }
  const invLen = 1 / Math.sqrt(lengthSq);
  return { x: tx * invLen, z: tz * invLen, y: ty * invLen };
}

/**
 * Computes linear interpolation between two 3D vectors.
 */
export function lerpVec3(a: Vec3, b: Vec3, alpha: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
  };
}

/**
 * Interpolates between two yaw angles using shortest arc.
 */
export function lerpAngleRad(a: number, b: number, alpha: number): number {
  return a + shortestAngleDelta(a, b) * alpha;
}
