import RAPIER from '@dimforge/rapier3d-compat';
import type { GameConfig } from '../config/gameConfig';

export interface BoxColliderSpec {
  halfExtents: { x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
  rotationEuler?: { x: number; y: number; z: number };
  /** Explicit unit quaternion (overrides rotationEuler when both order-sensitive yaw & pitch matter). */
  rotationQuat?: { x: number; y: number; z: number; w: number };
  friction?: number;
}

export interface SphereCastResult {
  distance: number;
  normal: { x: number; y: number; z: number };
  point: { x: number; y: number; z: number };
}

function eulerXYZToQuat(rx: number, ry: number, rz: number): RAPIER.Quaternion {
  const cx = Math.cos(rx * 0.5);
  const sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5);
  const sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5);
  const sz = Math.sin(rz * 0.5);

  return new RAPIER.Quaternion(
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  );
}

/**
 * Thin wrapper around the Rapier3D compat WASM world.
 * Centralizes initialization, static geometry helpers, shape-casts, and disposal.
 */
export class PhysicsWorld {
  readonly world: RAPIER.World;
  private readonly probeSphereByRadius = new Map<number, RAPIER.Ball>();
  private disposed = false;

  private constructor(config: GameConfig) {
    this.world = new RAPIER.World({ x: 0, y: -config.physics.gravity, z: 0 });
    this.world.timestep = 1 / config.physics.fixedStepHz;
  }

  static async create(config: GameConfig): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(config);
  }

  step(fixedDt: number): void {
    if (this.disposed) return;
    this.world.timestep = fixedDt;
    this.world.step();
  }

  createStaticBox(spec: BoxColliderSpec): RAPIER.Collider {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      spec.position.x,
      spec.position.y,
      spec.position.z,
    );
    if (spec.rotationQuat) {
      bodyDesc.setRotation(
        new RAPIER.Quaternion(
          spec.rotationQuat.x,
          spec.rotationQuat.y,
          spec.rotationQuat.z,
          spec.rotationQuat.w,
        ),
      );
    } else if (spec.rotationEuler) {
      const q = eulerXYZToQuat(spec.rotationEuler.x, spec.rotationEuler.y, spec.rotationEuler.z);
      bodyDesc.setRotation(q);
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      spec.halfExtents.x,
      spec.halfExtents.y,
      spec.halfExtents.z,
    ).setFriction(spec.friction ?? 0.6);
    return this.world.createCollider(colliderDesc, body);
  }

  createStaticTrimesh(vertices: Float32Array, indices: Uint32Array): RAPIER.Collider {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const colliderDesc = RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.6);
    return this.world.createCollider(colliderDesc, body);
  }

  createStaticCylinder(
    radius: number,
    halfHeight: number,
    position: { x: number; y: number; z: number },
  ): RAPIER.Collider {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(position.x, position.y, position.z),
    );
    const colliderDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius).setFriction(0.5);
    return this.world.createCollider(colliderDesc, body);
  }

  createKinematicCapsule(
    radius: number,
    cylinderHalfHeight: number,
    position: { x: number; y: number; z: number },
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      position.x,
      position.y + cylinderHalfHeight + radius,
      position.z,
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.capsule(cylinderHalfHeight, radius);
    const collider = this.world.createCollider(colliderDesc, body);
    return { body, collider };
  }

  createCharacterController(offset: number): RAPIER.KinematicCharacterController {
    return this.world.createCharacterController(offset);
  }

  removeCharacterController(controller: RAPIER.KinematicCharacterController): void {
    if (this.disposed) return;
    this.world.removeCharacterController(controller);
  }

  /**
   * Sweeps a sphere from `origin` along unit direction `direction` up to `maxDistance`.
   * Excludes `excludeCollider` and sensors. Used by the third-person camera to avoid clipping.
   */
  castSphere(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
    radius: number,
    excludeCollider?: RAPIER.Collider,
  ): SphereCastResult | null {
    if (this.disposed || maxDistance <= 0) return null;

    let shape = this.probeSphereByRadius.get(radius);
    if (!shape) {
      shape = new RAPIER.Ball(radius);
      this.probeSphereByRadius.set(radius, shape);
    }

    const hit = this.world.castShape(
      origin,
      { x: 0, y: 0, z: 0, w: 1 },
      direction,
      shape,
      0,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      excludeCollider,
    );

    if (!hit) return null;

    return {
      distance: hit.time_of_impact,
      normal: { x: hit.normal1.x, y: hit.normal1.y, z: hit.normal1.z },
      point: { x: hit.witness1.x, y: hit.witness1.y, z: hit.witness1.z },
    };
  }

  /**
   * Casts a ray from `origin` along unit direction `direction` up to `maxDistance`.
   * Returns the closest non-sensor hit distance (or null if clear).
   */
  castRay(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
    excludeCollider?: RAPIER.Collider,
  ): { distance: number; colliderHandle: number } | null {
    if (this.disposed || maxDistance <= 0) return null;
    const ray = new RAPIER.Ray(origin, direction);
    const hit = this.world.castRay(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      excludeCollider,
    );
    if (!hit) return null;
    return { distance: hit.timeOfImpact, colliderHandle: hit.collider.handle };
  }

  /** Casts a ray and also returns the hit surface normal (used to distinguish steps from slopes). */
  castRayWithNormal(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
    excludeCollider?: RAPIER.Collider,
  ): { distance: number; normal: { x: number; y: number; z: number } } | null {
    if (this.disposed || maxDistance <= 0) return null;
    const ray = new RAPIER.Ray(origin, direction);
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      excludeCollider,
    );
    if (!hit) return null;
    return {
      distance: hit.timeOfImpact,
      normal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
    };
  }

  debugRender(): RAPIER.DebugRenderBuffers {
    return this.world.debugRender();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.probeSphereByRadius.clear();
    this.world.free();
  }
}
