export interface PhysicsConfig {
  /** Fixed simulation frequency in Hz. */
  fixedStepHz: number;
  /** Maximum frame delta accepted before clamping (seconds). */
  maxFrameDeltaSec: number;
  /** Gravity magnitude in m/s^2 (positive downward scalar). */
  gravity: number;
  /** Extra gravity multiplier applied while descending for crisp jumps. */
  fallGravityMultiplier: number;
  /** Skin/offset kept between the kinematic character capsule and geometry (meters). */
  characterOffset: number;
  /** Maximum number of physics substeps per render frame. */
  maxSubStepsPerFrame: number;
}

export interface PlayerConfig {
  /** Mira's total capsule height in meters. */
  totalHeight: number;
  /** Capsule radius in meters. */
  radius: number;
  /** Walk speed in m/s. */
  walkSpeed: number;
  /** Run speed (while holding run) in m/s. */
  runSpeed: number;
  /** Ground acceleration in m/s^2. */
  groundAcceleration: number;
  /** Ground deceleration in m/s^2. */
  groundDeceleration: number;
  /** Air acceleration in m/s^2. */
  airAcceleration: number;
  /** Air deceleration in m/s^2. */
  airDeceleration: number;
  /** Facing yaw turn speed in rad/s (exponential smoothing rate). */
  turnRate: number;
  /** Desired apex height of a jump in meters. */
  jumpHeight: number;
  /** Grace period after leaving ground during which jumping still succeeds (seconds). */
  coyoteTimeSec: number;
  /** Time before landing during which a jump press is remembered (seconds). */
  jumpBufferSec: number;
  /** Maximum walkable slope angle in degrees. */
  maxSlopeClimbAngleDeg: number;
  /** Minimum slope angle at which the character begins sliding downhill (degrees). */
  minSlopeSlideAngleDeg: number;
  /** Maximum automatic step height in meters. */
  autostepMaxHeight: number;
  /** Minimum clear width required on top of a step in meters. */
  autostepMinWidth: number;
  /** Maximum distance downward to snap to ground while descending slopes/stairs (meters). */
  snapToGroundDistance: number;
  /** Downhill acceleration added on slopes steeper than minSlopeSlideAngleDeg (m/s^2). */
  slopeSlideAcceleration: number;
  /** Maximum downhill slide speed (m/s). */
  slopeSlideMaxSpeed: number;
  /** World Y threshold below which the player respawns at the last safe point. */
  respawnFallY: number;
  /** Horizontal safety margin for recording safe points (ticks grounded before saving). */
  safePointGroundedTicks: number;
  /** Initial spawn position in meters. */
  spawnPosition: { x: number; y: number; z: number };
  /** Minimum upward normal Y to consider a hit a walkable ground plane during jump checks. */
  minGroundedNormalY: number;
  /** Small downward probe velocity (m/s) used when grounded to keep contact crisp. */
  groundedStickVelocity: number;
}

export interface CameraConfig {
  /** Field of view in degrees. */
  fovDeg: number;
  /** Near clipping plane in meters. */
  near: number;
  /** Far clipping plane in meters. */
  far: number;
  /** Vertical pivot height above player feet in meters. */
  pivotHeight: number;
  /** Initial horizontal distance from pivot in meters. */
  defaultDistance: number;
  /** Minimum scroll zoom distance in meters. */
  minDistance: number;
  /** Maximum scroll zoom distance in meters. */
  maxDistance: number;
  /** Zoom meters changed per wheel step. */
  zoomStep: number;
  /** Starting yaw angle in radians (0 looks down -Z). */
  initialYawRad: number;
  /** Starting pitch angle in radians (positive tilts camera upward looking down). */
  initialPitchRad: number;
  /** Lowest allowed pitch angle in radians (looking up). */
  minPitchRad: number;
  /** Highest allowed pitch angle in radians (looking down). */
  maxPitchRad: number;
  /** Mouse look sensitivity in radians per pixel. */
  mouseSensitivity: number;
  /** Invert vertical mouse look. */
  invertY: boolean;
  /** Exponential damping rate for pivot position follow (1/s). */
  followDamping: number;
  /** Exponential damping rate for zoom distance changes (1/s). */
  zoomDamping: number;
  /** Exponential damping rate when pulling camera in toward an obstacle (1/s). */
  collisionPullInDamping: number;
  /** Exponential damping rate when easing camera back out after clearing an obstacle (1/s). */
  collisionEaseOutDamping: number;
  /** Radius of the sphere shape-cast used for camera collision avoidance (meters). */
  collisionSphereRadius: number;
  /** Extra padding kept between the camera and the hit surface (meters). */
  collisionPadding: number;
  /** Minimum distance allowed when pushed in by geometry (meters). */
  collisionMinDistance: number;
}

export interface RendererConfig {
  /** Cap for window.devicePixelRatio. */
  maxPixelRatio: number;
  /** Shadow map resolution (square pixels). */
  shadowMapSize: number;
  /** Fog start distance in meters. */
  fogNear: number;
  /** Fog end distance in meters. */
  fogFar: number;
  /** Background / fog color (hex). */
  skyColor: number;
  /** Hemisphere sky light color (hex). */
  hemiSkyColor: number;
  /** Hemisphere ground bounce color (hex). */
  hemiGroundColor: number;
  /** Hemisphere light intensity. */
  hemiIntensity: number;
  /** Key directional sun light color (hex). */
  sunColor: number;
  /** Key directional sun light intensity. */
  sunIntensity: number;
}

export interface GameConfig {
  physics: PhysicsConfig;
  player: PlayerConfig;
  camera: CameraConfig;
  renderer: RendererConfig;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  physics: {
    fixedStepHz: 60,
    maxFrameDeltaSec: 0.1,
    gravity: 20,
    fallGravityMultiplier: 1.65,
    characterOffset: 0.02,
    maxSubStepsPerFrame: 6,
  },
  player: {
    totalHeight: 1.35,
    radius: 0.25,
    walkSpeed: 2.2,
    runSpeed: 4.5,
    groundAcceleration: 24,
    groundDeceleration: 28,
    airAcceleration: 10,
    airDeceleration: 2.5,
    turnRate: 14,
    jumpHeight: 0.8,
    coyoteTimeSec: 0.12,
    jumpBufferSec: 0.12,
    maxSlopeClimbAngleDeg: 45,
    minSlopeSlideAngleDeg: 45,
    autostepMaxHeight: 0.3,
    autostepMinWidth: 0.15,
    snapToGroundDistance: 0.35,
    slopeSlideAcceleration: 18,
    slopeSlideMaxSpeed: 9,
    respawnFallY: -8,
    safePointGroundedTicks: 10,
    spawnPosition: { x: 0, y: 0.05, z: 0 },
    minGroundedNormalY: Math.cos((45 * Math.PI) / 180) - 0.01,
    groundedStickVelocity: -1.5,
  },
  camera: {
    fovDeg: 58,
    near: 0.1,
    far: 200,
    pivotHeight: 1.05,
    defaultDistance: 4.0,
    minDistance: 2.5,
    maxDistance: 6.0,
    zoomStep: 0.35,
    initialYawRad: 0,
    initialPitchRad: 0.28,
    minPitchRad: -0.45,
    maxPitchRad: 1.25,
    mouseSensitivity: 0.0024,
    invertY: false,
    followDamping: 16,
    zoomDamping: 12,
    collisionPullInDamping: 35,
    collisionEaseOutDamping: 6,
    collisionSphereRadius: 0.2,
    collisionPadding: 0.08,
    collisionMinDistance: 0.65,
  },
  renderer: {
    maxPixelRatio: 2,
    shadowMapSize: 2048,
    fogNear: 28,
    fogFar: 95,
    skyColor: 0xc9d6df,
    hemiSkyColor: 0xe6f0f7,
    hemiGroundColor: 0x6f7368,
    hemiIntensity: 1.15,
    sunColor: 0xfff5e4,
    sunIntensity: 2.2,
  },
};

export function cloneGameConfig(source: GameConfig = DEFAULT_GAME_CONFIG): GameConfig {
  return {
    physics: { ...source.physics },
    player: {
      ...source.player,
      spawnPosition: { ...source.player.spawnPosition },
    },
    camera: { ...source.camera },
    renderer: { ...source.renderer },
  };
}
