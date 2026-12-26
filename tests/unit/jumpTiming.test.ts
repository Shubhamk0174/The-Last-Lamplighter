import { describe, expect, it } from 'vitest';
import {
  computeJumpVelocity,
  integrateVerticalMotion,
  stepJumpTimers,
} from '../../src/player/movementMath';

describe('jump timing and physics', () => {
  it('reaches the target jump height of 0.8 m accurately', () => {
    const gravity = 20;
    const fallMult = 1.65;
    const dt = 1 / 60;
    const targetHeight = 0.8;

    let y = 0;
    let vy = computeJumpVelocity(gravity, targetHeight);
    let maxY = 0;

    for (let i = 0; i < 60; i += 1) {
      const step = integrateVerticalMotion({
        velocityY: vy,
        gravity,
        fallGravityMultiplier: fallMult,
        dt,
      });
      vy = step.nextVelocityY;
      y += step.deltaY;
      if (y > maxY) maxY = y;
      if (y <= 0 && i > 0) break;
    }

    expect(maxY).toBeCloseTo(targetHeight, 2);
  });

  it('uses stronger gravity when falling than when rising', () => {
    const dt = 1 / 60;
    const rising = integrateVerticalMotion({
      velocityY: 2,
      gravity: 20,
      fallGravityMultiplier: 1.65,
      dt,
    });
    const falling = integrateVerticalMotion({
      velocityY: -2,
      gravity: 20,
      fallGravityMultiplier: 1.65,
      dt,
    });

    const risingAccel = Math.abs(rising.nextVelocityY - 2) / dt;
    const fallingAccel = Math.abs(falling.nextVelocityY - -2) / dt;
    expect(risingAccel).toBeCloseTo(20, 4);
    expect(fallingAccel).toBeCloseTo(33, 4);
  });

  it('allows jumping during coyote time (120 ms) after leaving a ledge', () => {
    const dt = 0.02;
    let state = { coyoteTimer: 0, jumpBufferTimer: 0 };

    // Grounded tick fills coyote timer.
    state = stepJumpTimers(state, {
      grounded: true,
      jumpPressed: false,
      coyoteTimeSec: 0.12,
      jumpBufferSec: 0.12,
      dt,
    }).nextState;

    // 100 ms airborne -> still inside 120 ms coyote window.
    for (let i = 0; i < 4; i += 1) {
      const res = stepJumpTimers(state, {
        grounded: false,
        jumpPressed: false,
        coyoteTimeSec: 0.12,
        jumpBufferSec: 0.12,
        dt,
      });
      expect(res.shouldJump).toBe(false);
      state = res.nextState;
    }

    const jumped = stepJumpTimers(state, {
      grounded: false,
      jumpPressed: true,
      coyoteTimeSec: 0.12,
      jumpBufferSec: 0.12,
      dt,
    });
    expect(jumped.shouldJump).toBe(true);
    expect(jumped.nextState.coyoteTimer).toBe(0);
    expect(jumped.nextState.jumpBufferTimer).toBe(0);
  });

  it('rejects jumping after coyote time expires', () => {
    const dt = 0.05;
    let state = { coyoteTimer: 0.12, jumpBufferTimer: 0 };

    for (let i = 0; i < 3; i += 1) {
      state = stepJumpTimers(state, {
        grounded: false,
        jumpPressed: false,
        coyoteTimeSec: 0.12,
        jumpBufferSec: 0.12,
        dt,
      }).nextState;
    }

    const res = stepJumpTimers(state, {
      grounded: false,
      jumpPressed: true,
      coyoteTimeSec: 0.12,
      jumpBufferSec: 0.12,
      dt,
    });
    expect(res.shouldJump).toBe(false);
  });

  it('buffers a jump pressed shortly before landing (120 ms)', () => {
    const dt = 0.02;
    let state = { coyoteTimer: 0, jumpBufferTimer: 0 };

    // Press jump while falling, 80 ms before landing.
    const pressed = stepJumpTimers(state, {
      grounded: false,
      jumpPressed: true,
      coyoteTimeSec: 0.12,
      jumpBufferSec: 0.12,
      dt,
    });
    expect(pressed.shouldJump).toBe(false);
    state = pressed.nextState;

    for (let i = 0; i < 3; i += 1) {
      state = stepJumpTimers(state, {
        grounded: false,
        jumpPressed: false,
        coyoteTimeSec: 0.12,
        jumpBufferSec: 0.12,
        dt,
      }).nextState;
    }

    // Touch ground -> buffered jump fires immediately.
    const landed = stepJumpTimers(state, {
      grounded: true,
      jumpPressed: false,
      coyoteTimeSec: 0.12,
      jumpBufferSec: 0.12,
      dt,
    });
    expect(landed.shouldJump).toBe(true);
  });
});
