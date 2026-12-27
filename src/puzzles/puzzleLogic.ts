/**
 * Pure, unit-tested state & math helpers for Stage C puzzles:
 *  - Chapter 2: Orchard windmill crank (pickup -> turn -> clear mist -> light L2)
 *  - Chapter 3: Hollowmere Marsh stepping-stone path (safe moth stones vs sinking stones)
 *  - Chapter 4: Chapel Ruins 3-mirror light beam (quarter-turn alignment -> light L4)
 *  - Shared 60 s no-progress hint timer
 */

export const HINT_DELAY_SEC = 60;

/**
 * Tracks idle time without puzzle progress so a gentle hint triggers once after 60 s.
 */
export class HintTimer {
  private elapsedSec = 0;
  private shown = false;

  reset(): void {
    this.elapsedSec = 0;
    this.shown = false;
  }

  tick(dt: number, active: boolean): boolean {
    if (!active || this.shown) return false;
    this.elapsedSec += Math.max(0, dt);
    if (this.elapsedSec >= HINT_DELAY_SEC) {
      this.shown = true;
      return true;
    }
    return false;
  }

  get elapsed(): number {
    return this.elapsedSec;
  }

  get hasFired(): boolean {
    return this.shown;
  }
}

// -----------------------------------------------------------------------------
// Chapter 4 — Chapel 4-Mirror Beam Logic (M0 Sanctuary + M1..M3 Courtyard)
// -----------------------------------------------------------------------------

export type MirrorAngles = [number, number, number, number];

/**
 * Canonical solved quarter-turn states for ALL 4 rotatable brass mirrors:
 *  - M0 (28.0, -29.8): interior Sanctuary Mirror under the roofless nave; catches moon/infinity shaft -> out doorway to M1
 *  - M1 (28.0, -20.4): courtyard south of doorway, reflects beam from M0 west to M2
 *  - M2 (22.6, -23.4): courtyard west, reflects beam from M1 east behind L4 to M3
 *  - M3 (33.0, -23.2): courtyard east, reflects beam from M2 into L4 glass lantern core
 */
export const CHAPEL_SOLVED_ANGLES: MirrorAngles = [0, 0, 0, 0];
export const CHAPEL_INITIAL_ANGLES: MirrorAngles = [2, 1, 2, 1];

export interface ChapelBeamStatus {
  /** Celestial light from the moon / infinity always falls down onto M0 inside the ruin. */
  entryLit: boolean;
  /** M0 -> M1 beam segment energized out through the Gothic doorway. */
  m0ToM1: boolean;
  /** M1 -> M2 beam segment energized. */
  m1ToM2: boolean;
  /** M2 -> M3 beam segment energized. */
  m2ToM3: boolean;
  /** M3 -> L4 beam segment energized (puzzle solved!). */
  m3ToL4: boolean;
  solved: boolean;
}

export function normalizeQuarterTurn(angle: number): number {
  return ((Math.round(angle) % 4) + 4) % 4;
}

export function rotateMirror(angles: MirrorAngles, index: 0 | 1 | 2 | 3): MirrorAngles {
  const next: MirrorAngles = [angles[0], angles[1], angles[2], angles[3]];
  next[index] = normalizeQuarterTurn(next[index] + 1);
  return next;
}

export function computeChapelBeams(angles: MirrorAngles): ChapelBeamStatus {
  const m0 = normalizeQuarterTurn(angles[0]);
  const m1 = normalizeQuarterTurn(angles[1]);
  const m2 = normalizeQuarterTurn(angles[2]);
  const m3 = normalizeQuarterTurn(angles[3]);

  const m0ToM1 = m0 === CHAPEL_SOLVED_ANGLES[0];
  const m1ToM2 = m0ToM1 && m1 === CHAPEL_SOLVED_ANGLES[1];
  const m2ToM3 = m1ToM2 && m2 === CHAPEL_SOLVED_ANGLES[2];
  const m3ToL4 = m2ToM3 && m3 === CHAPEL_SOLVED_ANGLES[3];

  return {
    entryLit: true,
    m0ToM1,
    m1ToM2,
    m2ToM3,
    m3ToL4,
    solved: m3ToL4,
  };
}

// -----------------------------------------------------------------------------
// Chapter 3 — Hollowmere Marsh Stepping Stone Logic
// -----------------------------------------------------------------------------

export interface MarshStoneDef {
  index: number;
  x: number;
  z: number;
  /** Safe stones carry the carved amber moth rune and support Mira's weight. */
  safe: boolean;
  /** Safe checkpoint coordinate returned to if a player slips off a wrong stone. */
  checkpoint: { x: number; y: number; z: number };
}

/**
 * Matches `STEPPING_STONES` in `islandLayout.ts` so visual moth pads, physics cylinders,
 * and wrong-step respawn checkpoints never drift out of sync.
 */
export const MARSH_STONE_PUZZLE: readonly MarshStoneDef[] = [
  { index: 0, x: 38.2, z: 7.2, safe: true, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 1, x: 40.2, z: 5.2, safe: false, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 2, x: 40.6, z: 2.6, safe: true, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 3, x: 39.2, z: 0.2, safe: false, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 4, x: 37.8, z: -2.0, safe: true, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 5, x: 37.0, z: -4.6, safe: false, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
  { index: 6, x: 36.6, z: -7.2, safe: true, checkpoint: { x: 35.0, y: 0.62, z: 4.8 } },
] as const;

export function findMarshStoneUnderPlayer(
  x: number,
  y: number,
  z: number,
): MarshStoneDef | null {
  // Stepping stones top surface sits at ~y = 0.20 m.
  if (y < -0.25 || y > 0.72) return null;
  for (const stone of MARSH_STONE_PUZZLE) {
    if (Math.hypot(x - stone.x, z - stone.z) <= 0.85) {
      return stone;
    }
  }
  return null;
}

export function getNextSafeMarshStone(currentCheckpointIndex: number): MarshStoneDef | null {
  for (const stone of MARSH_STONE_PUZZLE) {
    if (stone.safe && stone.index > currentCheckpointIndex) {
      return stone;
    }
  }
  return null;
}
