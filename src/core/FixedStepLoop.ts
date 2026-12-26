export interface FixedStepLoopOptions {
  /** Fixed physics tick rate in Hz (e.g. 60). */
  fixedStepHz: number;
  /** Maximum accepted frame delta in seconds before clamping. */
  maxFrameDeltaSec: number;
  /** Maximum number of fixed substeps run during a single frame. */
  maxSubStepsPerFrame: number;
  /** Called once per fixed physics step with constant dt = 1 / fixedStepHz. */
  onFixedUpdate: (fixedDt: number) => void;
  /** Called once per frame after substeps with interpolation alpha in [0, 1). */
  onRender: (alpha: number, clampedFrameDt: number, rawFrameDt: number) => void;
}

/**
 * Accumulator-based fixed-timestep loop with frame delta clamping and
 * interpolation factor output for smooth rendering on high-refresh displays.
 *
 * The `advanceFrame` method is pure relative to time inputs so unit tests can
 * drive it deterministically at 30, 60, and 144 fps without a browser.
 */
export class FixedStepLoop {
  private readonly fixedDt: number;
  private readonly maxFrameDeltaSec: number;
  private readonly maxSubStepsPerFrame: number;
  private readonly onFixedUpdate: (fixedDt: number) => void;
  private readonly onRender: (alpha: number, clampedFrameDt: number, rawFrameDt: number) => void;

  private accumulator = 0;
  private lastTimestampMs: number | null = null;
  private rafId: number | null = null;
  private running = false;
  private totalSteps = 0;

  constructor(options: FixedStepLoopOptions) {
    this.fixedDt = 1 / options.fixedStepHz;
    this.maxFrameDeltaSec = options.maxFrameDeltaSec;
    this.maxSubStepsPerFrame = options.maxSubStepsPerFrame;
    this.onFixedUpdate = options.onFixedUpdate;
    this.onRender = options.onRender;
  }

  get fixedDeltaSec(): number {
    return this.fixedDt;
  }

  get stepCount(): number {
    return this.totalSteps;
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = null;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestampMs = null;
  }

  resetAccumulator(): void {
    this.accumulator = 0;
    this.lastTimestampMs = null;
  }

  /**
   * Advances the simulation by a raw frame duration in seconds.
   * Returns how many fixed steps ran and the resulting interpolation alpha.
   */
  advanceFrame(rawFrameDtSec: number): { stepsRun: number; alpha: number; clampedDt: number } {
    const safeRawDt = Number.isFinite(rawFrameDtSec) && rawFrameDtSec > 0 ? rawFrameDtSec : 0;
    const clampedDt = Math.min(safeRawDt, this.maxFrameDeltaSec);
    this.accumulator += clampedDt;

    let stepsRun = 0;
    const epsilon = 1e-9;
    while (this.accumulator + epsilon >= this.fixedDt && stepsRun < this.maxSubStepsPerFrame) {
      this.onFixedUpdate(this.fixedDt);
      this.accumulator = Math.max(0, this.accumulator - this.fixedDt);
      stepsRun += 1;
      this.totalSteps += 1;
    }

    // Drop excess backlog if we hit the substep cap (spiral-of-death guard).
    if (stepsRun === this.maxSubStepsPerFrame && this.accumulator >= this.fixedDt) {
      this.accumulator %= this.fixedDt;
    }

    const alpha = Math.min(1, Math.max(0, this.accumulator / this.fixedDt));
    this.onRender(alpha, clampedDt, safeRawDt);
    return { stepsRun, alpha, clampedDt };
  }

  private readonly tick = (timestampMs: number): void => {
    if (!this.running) return;
    const rawDt =
      this.lastTimestampMs === null ? 0 : (timestampMs - this.lastTimestampMs) / 1000;
    this.lastTimestampMs = timestampMs;

    this.advanceFrame(rawDt);
    if (this.isActive()) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private isActive(): boolean {
    return this.running;
  }
}
