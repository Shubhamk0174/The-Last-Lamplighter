import { describe, expect, it } from 'vitest';
import {
  createDefaultPuzzleState,
  LEGACY_SAVE_STORAGE_KEY,
  SAVE_SCHEMA_VERSION,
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

describe('SaveSystem (v2)', () => {
  it('saves and reloads valid v2 state cleanly and clears legacy v1 saves', () => {
    const storage = createMemoryStorage();
    storage.setItem(LEGACY_SAVE_STORAGE_KEY, JSON.stringify({ version: 1, flags: {} }));
    const saves = new SaveSystem(storage);
    expect(saves.hasSave()).toBe(false);
    expect(storage.getItem(LEGACY_SAVE_STORAGE_KEY)).toBeNull();

    const flags = createInitialStoryFlags();
    flags.met_govind = true;
    flags.gate_B2_open = true;
    flags.has_hearth_ember = true;
    flags.lit_L1 = true;

    const ok = saves.save({
      flags,
      player: { x: 2.5, y: 1.62, z: 27.5, yawRad: 0.4 },
      puzzles: { chapelMirrors: [1, 2, 3, 0], marshCheckpointIndex: 2 },
    });
    expect(ok).toBe(true);
    expect(saves.hasSave()).toBe(true);

    const loaded = saves.load();
    expect(loaded?.version).toBe(SAVE_SCHEMA_VERSION);
    expect(loaded?.flags.lit_L1).toBe(true);
    expect(loaded?.flags.has_hearth_ember).toBe(true);
    expect(loaded?.player.x).toBeCloseTo(2.5);
    expect(loaded?.puzzles.chapelMirrors).toEqual([1, 2, 3, 0]);
    expect(loaded?.puzzles.marshCheckpointIndex).toBe(2);

    saves.clear();
    expect(saves.hasSave()).toBe(false);
  });

  it('rejects corrupt JSON, legacy v1 versions, bad flag types, and out-of-bounds positions', () => {
    const storage = createMemoryStorage();
    const saves = new SaveSystem(storage);

    storage.setItem(SAVE_STORAGE_KEY, '{corrupt json');
    expect(saves.load()).toBeNull();

    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ version: 1, flags: {}, player: { x: 0, y: 1, z: 0, yawRad: 0 } }),
    );
    expect(saves.load()).toBeNull();

    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        version: SAVE_SCHEMA_VERSION,
        flags: { met_govind: 'yes' },
        player: { x: 0, y: 1, z: 0, yawRad: 0 },
      }),
    );
    expect(saves.load()).toBeNull();

    expect(
      validateSaveData({
        version: SAVE_SCHEMA_VERSION,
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
