import { describe, expect, it } from 'vitest';
import {
  CHAPEL_INITIAL_ANGLES,
  CHAPEL_SOLVED_ANGLES,
  computeChapelBeams,
  findMarshStoneUnderPlayer,
  getNextSafeMarshStone,
  HINT_DELAY_SEC,
  HintTimer,
  MARSH_STONE_PUZZLE,
  rotateMirror,
} from '../../src/puzzles/puzzleLogic';

describe('puzzleLogic', () => {
  it('routes Chapel 4-mirror beams (M0 Sanctuary + M1..M3) from scrambled state to solved state', () => {
    const start = computeChapelBeams(CHAPEL_INITIAL_ANGLES);
    expect(start.entryLit).toBe(true);
    expect(start.m0ToM1).toBe(false);
    expect(start.m1ToM2).toBe(false);
    expect(start.solved).toBe(false);

    // Rotate Sanctuary Mirror M0 inside the ruin from 2 -> 3 -> 0 (sends moonbeam out doorway to M1)
    let angles = rotateMirror(CHAPEL_INITIAL_ANGLES, 0);
    angles = rotateMirror(angles, 0);
    expect(computeChapelBeams(angles).m0ToM1).toBe(true);
    expect(computeChapelBeams(angles).m1ToM2).toBe(false);

    // Rotate mirror 1 from 1 -> 2 -> 3 -> 0 (passes to M2)
    angles = rotateMirror(angles, 1);
    angles = rotateMirror(angles, 1);
    angles = rotateMirror(angles, 1);
    expect(computeChapelBeams(angles).m1ToM2).toBe(true);
    expect(computeChapelBeams(angles).m2ToM3).toBe(false);

    // Rotate mirror 2 from 2 -> 3 -> 0
    angles = rotateMirror(angles, 2);
    angles = rotateMirror(angles, 2);
    expect(computeChapelBeams(angles).m2ToM3).toBe(true);
    expect(computeChapelBeams(angles).solved).toBe(false);

    // Rotate mirror 3 from 1 -> 2 -> 3 -> 0
    angles = rotateMirror(angles, 3);
    angles = rotateMirror(angles, 3);
    angles = rotateMirror(angles, 3);
    expect(angles).toEqual(CHAPEL_SOLVED_ANGLES);
    const solved = computeChapelBeams(angles);
    expect(solved.m3ToL4).toBe(true);
    expect(solved.solved).toBe(true);
  });

  it('distinguishes safe marsh moth stones from sinking wrong stones', () => {
    expect(MARSH_STONE_PUZZLE.length).toBe(7);
    const firstSafe = findMarshStoneUnderPlayer(38.2, 0.2, 7.2);
    expect(firstSafe?.safe).toBe(true);
    expect(firstSafe?.index).toBe(0);

    const firstWrong = findMarshStoneUnderPlayer(40.2, 0.2, 5.2);
    expect(firstWrong?.safe).toBe(false);
    expect(firstWrong?.checkpoint).toEqual({ x: 35.0, y: 0.62, z: 4.8 });

    expect(findMarshStoneUnderPlayer(0, 0.2, 0)).toBeNull();
    expect(findMarshStoneUnderPlayer(38.2, 4.0, 7.2)).toBeNull();

    expect(getNextSafeMarshStone(-1)?.index).toBe(0);
    expect(getNextSafeMarshStone(0)?.index).toBe(2);
    expect(getNextSafeMarshStone(6)).toBeNull();
  });

  it('fires the gentle hint once after 60 s without progress and resets cleanly', () => {
    const timer = new HintTimer();
    expect(timer.tick(30, true)).toBe(false);
    expect(timer.tick(29.5, true)).toBe(false);
    expect(timer.tick(1.0, false)).toBe(false); // paused while inactive
    expect(timer.tick(1.0, true)).toBe(true);
    expect(timer.hasFired).toBe(true);
    expect(timer.tick(HINT_DELAY_SEC, true)).toBe(false); // fires only once

    timer.reset();
    expect(timer.hasFired).toBe(false);
    expect(timer.elapsed).toBe(0);
  });
});
