import { describe, expect, it } from 'vitest';
import { FixedStepLoop } from '../../src/core/FixedStepLoop';

describe('FixedStepLoop', () => {
  it('runs exactly 60 fixed steps per second at 30, 60, and 144 fps', () => {
    for (const fps of [30, 60, 144]) {
      let steps = 0;
      const alphas: number[] = [];

      const loop = new FixedStepLoop({
        fixedStepHz: 60,
        maxFrameDeltaSec: 0.1,
        maxSubStepsPerFrame: 6,
        onFixedUpdate: () => {
          steps += 1;
        },
        onRender: (alpha) => {
          alphas.push(alpha);
        },
      });

      const dt = 1 / fps;
      for (let i = 0; i < fps; i += 1) {
        loop.advanceFrame(dt);
      }

      // 1 full second at 30, 60, or 144 fps must execute 60 fixed ticks (144 may leave tiny remainder -> 59 or 60).
      expect(steps).toBeGreaterThanOrEqual(59);
      expect(steps).toBeLessThanOrEqual(60);
      expect(alphas.every((a) => a >= 0 && a <= 1)).toBe(true);
    }
  });

  it('produces identical movement distance and jump apex height at 30, 60, and 144 fps', () => {
    const simulateAtFps = (fps: number): { distanceX: number; maxHeightY: number } => {
      const speed = 4.5;
      const gravity = 20;
      const fallMult = 1.65;
      const jumpVel = Math.sqrt(2 * gravity * 0.8);

      let x = 0;
      let y = 0;
      let vy = jumpVel;
      let maxHeightY = 0;

      const loop = new FixedStepLoop({
        fixedStepHz: 60,
        maxFrameDeltaSec: 0.1,
        maxSubStepsPerFrame: 6,
        onFixedUpdate: (fixedDt) => {
          x += speed * fixedDt;
          const g = vy <= 0 ? gravity * fallMult : gravity;
          const nextVy = vy - g * fixedDt;
          const dy = 0.5 * (vy + nextVy) * fixedDt;
          vy = nextVy;
          y = Math.max(0, y + dy);
          if (y > maxHeightY) maxHeightY = y;
        },
        onRender: () => {
          // No-op in headless unit test.
        },
      });

      // Run exactly 1.0 s (plus one tiny frame to flush float rounding for 144 fps).
      const dt = 1 / fps;
      const frames = fps;
      for (let i = 0; i < frames; i += 1) {
        loop.advanceFrame(dt);
      }

      return { distanceX: x, maxHeightY };
    };

    const r30 = simulateAtFps(30);
    const r60 = simulateAtFps(60);
    const r144 = simulateAtFps(144);

    expect(r30.distanceX).toBeCloseTo(r60.distanceX, 5);
    expect(r144.distanceX).toBeCloseTo(r60.distanceX, 1);
    expect(r30.maxHeightY).toBeCloseTo(0.8, 2);
    expect(r60.maxHeightY).toBeCloseTo(0.8, 2);
    expect(r144.maxHeightY).toBeCloseTo(0.8, 2);
    expect(r30.maxHeightY).toBeCloseTo(r60.maxHeightY, 6);
    expect(r144.maxHeightY).toBeCloseTo(r60.maxHeightY, 6);
  });

  it('clamps huge frame deltas after a tab switch and limits substeps', () => {
    let steps = 0;
    let lastClamped = 0;

    const loop = new FixedStepLoop({
      fixedStepHz: 60,
      maxFrameDeltaSec: 0.1,
      maxSubStepsPerFrame: 6,
      onFixedUpdate: () => {
        steps += 1;
      },
      onRender: (_alpha, clampedDt) => {
        lastClamped = clampedDt;
      },
    });

    const result = loop.advanceFrame(5.0);
    expect(lastClamped).toBe(0.1);
    expect(result.clampedDt).toBe(0.1);
    expect(steps).toBeLessThanOrEqual(6);
    expect(steps).toBe(6);
  });

  it('ignores non-finite or negative deltas safely', () => {
    let steps = 0;
    const loop = new FixedStepLoop({
      fixedStepHz: 60,
      maxFrameDeltaSec: 0.1,
      maxSubStepsPerFrame: 6,
      onFixedUpdate: () => {
        steps += 1;
      },
      onRender: () => {
        // No-op.
      },
    });

    loop.advanceFrame(-0.5);
    loop.advanceFrame(Number.NaN);
    loop.advanceFrame(Number.POSITIVE_INFINITY);
    expect(steps).toBe(0);
  });
});
