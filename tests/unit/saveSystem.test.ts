import { describe, expect, it } from 'vitest';
import {
  createDefaultPuzzleState,
  SAVE_STORAGE_KEY,
  SaveSystem,
  validateSaveData,
  type StorageLike,
} from '../../src/core/SaveSystem';
import { createInitialStoryFlags } from '../../src/story/storyFlags';

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('SaveSystem', () => {
  it('saves and reloads valid v1 state cleanly', () => {
    const storage = createMemoryStorage();
    const saves = new SaveSystem(storage);
    expect(saves.hasSave()).toBe(false);

    const flags = createInitialStoryFlags();
    flags.met_bram = true;
    flags.gate_B2_open = true;
    flags.lit_L1 = true;

    const ok = saves.save({
      flags,
      player: { x: 2.5, y: 1.62, z: 27.5, yawRad: 0.4 },
      puzzles: { chapelMirrors: [2, 3, 0], marshCheckpointIndex: 2 },
    });
    expect(ok).toBe(true);
    expect(saves.hasSave()).toBe(true);

    const loaded = saves.load();
    expect(loaded).not.toBeNull();
    expect(loaded?.flags.lit_L1).toBe(true);
    expect(loaded?.player.x).toBeCloseTo(2.5);
    expect(loaded?.puzzles.chapelMirrors).toEqual([2, 3, 0]);
    expect(loaded?.puzzles.marshCheckpointIndex).toBe(2);

    saves.clear();
    expect(saves.hasSave()).toBe(false);
  });

  it('rejects corrupt JSON, wrong versions, bad flag types, and out-of-bounds positions', () => {
    const storage = createMemoryStorage();
    const saves = new SaveSystem(storage);

    storage.setItem(SAVE_STORAGE_KEY, '{corrupt json');
    expect(saves.load()).toBeNull();

    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ version: 99, flags: {}, player: { x: 0, y: 1, z: 0, yawRad: 0 } }));
    expect(saves.load()).toBeNull();

    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ version: 1, flags: { met_bram: 'yes' }, player: { x: 0, y: 1, z: 0, yawRad: 0 } }),
    );
    expect(saves.load()).toBeNull();

    expect(
      validateSaveData({
        version: 1,
        flags: {},
        player: { x: 999, y: 1, z: 0, yawRad: 0 },
        puzzles: createDefaultPuzzleState(),
      }),
    ).toBeNull();
  });

  it('survives missing storage without throwing', () => {
    const saves = new SaveSystem(null);
    expect(saves.hasSave()).toBe(false);
    expect(saves.load()).toBeNull();
    expect(
      saves.save({
        flags: createInitialStoryFlags(),
        player: { x: 0, y: 1, z: 0, yawRad: 0 },
        puzzles: createDefaultPuzzleState(),
      }),
    ).toBe(false);
    expect(() => {
      saves.clear();
    }).not.toThrow();
  });
});
