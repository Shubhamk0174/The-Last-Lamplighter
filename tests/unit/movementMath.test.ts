import { describe, expect, it } from 'vitest';
import {
  computeCameraRelativeDirection,
  computeDownhillTangent,
  computeSlopeAngleDeg,
  dampAngleRad,
  dampScalar,
  shortestAngleDelta,
  stepHorizontalVelocity,
} from '../../src/player/movementMath';

describe('movementMath', () => {
  it('computes camera-relative forward and right vectors at yaw 0', () => {
    const fwd = computeCameraRelativeDirection(0, 1, 0);
    expect(fwd.x).toBeCloseTo(0, 6);
    expect(fwd.z).toBeCloseTo(-1, 6);

    const right = computeCameraRelativeDirection(1, 0, 0);
    expect(right.x).toBeCloseTo(1, 6);
    expect(right.z).toBeCloseTo(0, 6);
  });

  it('normalizes diagonal input so diagonal movement is not faster', () => {
    const diag = computeCameraRelativeDirection(1, 1, 0.73);
    const len = Math.hypot(diag.x, diag.z);
    expect(len).toBeCloseTo(1, 6);
  });

  it('rotates movement relative to camera yaw', () => {
    // At yaw = +PI/2, camera looks toward -X.
    const fwd = computeCameraRelativeDirection(0, 1, Math.PI * 0.5);
    expect(fwd.x).toBeCloseTo(-1, 6);
    expect(fwd.z).toBeCloseTo(0, 6);
  });

  it('accelerates smoothly toward target speed and decelerates cleanly to zero', () => {
    const dt = 1 / 60;
    let vel = { x: 0, z: 0 };
    vel = stepHorizontalVelocity(vel, { x: 0, z: -1 }, 4.5, 24, 28, dt);
    expect(vel.z).toBeCloseTo(-0.4, 5);

    for (let i = 0; i < 30; i += 1) {
      vel = stepHorizontalVelocity(vel, { x: 0, z: -1 }, 4.5, 24, 28, dt);
    }
    expect(vel.z).toBeCloseTo(-4.5, 5);

    // Release input -> decelerates to 0.
    vel = stepHorizontalVelocity(vel, { x: 0, z: 0 }, 0, 24, 28, dt);
    expect(vel.z).toBeGreaterThan(-4.5);
    expect(vel.z).toBeLessThan(0);

    for (let i = 0; i < 30; i += 1) {
      vel = stepHorizontalVelocity(vel, { x: 0, z: 0 }, 0, 24, 28, dt);
    }
    expect(vel.x).toBeCloseTo(0, 6);
    expect(vel.z).toBeCloseTo(0, 6);
  });

  it('turns angles along the shortest wrapped arc', () => {
    const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
    expect(delta).toBeCloseTo(0.2, 6);

    const next = dampAngleRad(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
    expect(next).toBeGreaterThan(Math.PI - 0.1);
  });

  it('is frame-rate-independent for exponential scalar damping', () => {
    let a = 0;
    for (let i = 0; i < 60; i += 1) {
      a = dampScalar(a, 10, 6, 1 / 60);
    }
    let b = 0;
    for (let i = 0; i < 144; i += 1) {
      b = dampScalar(b, 10, 6, 1 / 144);
    }
    expect(a).toBeCloseTo(b, 5);
  });

  it('computes slope angles and downhill tangent correctly', () => {
    expect(computeSlopeAngleDeg(1)).toBeCloseTo(0, 6);
    expect(computeSlopeAngleDeg(Math.SQRT1_2)).toBeCloseTo(45, 5);
    expect(computeSlopeAngleDeg(0.5)).toBeCloseTo(60, 5);

    const angle = (60 * Math.PI) / 180;
    const normal = { x: 0, y: Math.cos(angle), z: Math.sin(angle) };
    const downhill = computeDownhillTangent(normal);
    expect(Math.hypot(downhill.x, downhill.y, downhill.z)).toBeCloseTo(1, 6);
    expect(downhill.y).toBeLessThan(0);
    expect(downhill.z).toBeGreaterThan(0);
    // Tangent must be orthogonal to surface normal.
    const dot = downhill.x * normal.x + downhill.y * normal.y + downhill.z * normal.z;
    expect(dot).toBeCloseTo(0, 6);
  });
});
