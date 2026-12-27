import {
  ALL_STORY_FLAG_KEYS,
  createInitialStoryFlags,
  type EndingChoice,
  type StoryFlags,
} from '../story/storyFlags';

export const SAVE_STORAGE_KEY = 'last_lamplighter_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

export interface PuzzleSaveState {
  /** Rotations (0..3 quarter turns) for Chapel mirrors M1, M2, M3. */
  chapelMirrors: [number, number, number];
  /** Index of the last safe marsh stone reached (-1 = bank). */
  marshCheckpointIndex: number;
}

export interface SaveDataV1 {
  version: typeof SAVE_SCHEMA_VERSION;
  savedAtIso: string;
  flags: StoryFlags;
  player: {
    x: number;
    y: number;
    z: number;
    yawRad: number;
  };
  puzzles: PuzzleSaveState;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createDefaultPuzzleState(): PuzzleSaveState {
  return {
    chapelMirrors: [1, 2, 1],
    marshCheckpointIndex: -1,
  };
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isEndingChoice(v: unknown): v is EndingChoice {
  return v === 'none' || v === 'home' || v === 'rest';
}

/**
 * Strictly validates an arbitrary parsed JSON value into a safe `SaveDataV1`.
 * Returns `null` if corrupt, wrong schema version, or missing required fields.
 */
export function validateSaveData(raw: unknown): SaveDataV1 | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj['version'] !== SAVE_SCHEMA_VERSION) return null;

  const savedAtIso = typeof obj['savedAtIso'] === 'string' ? obj['savedAtIso'] : new Date().toISOString();

  // Validate story flags (all known booleans default safely if individually absent, must be bool if present).
  const rawFlags = obj['flags'];
  if (!rawFlags || typeof rawFlags !== 'object') return null;
  const rf = rawFlags as Record<string, unknown>;
  const flags = createInitialStoryFlags();
  for (const key of ALL_STORY_FLAG_KEYS) {
    const val = rf[key];
    if (val === undefined) continue;
    if (typeof val !== 'boolean') return null;
    flags[key] = val;
  }
  if (rf['ending_chosen'] !== undefined) {
    if (!isEndingChoice(rf['ending_chosen'])) return null;
    flags.ending_chosen = rf['ending_chosen'];
  }

  // Validate player transform strictly within Hollowmere world bounds.
  const rawPlayer = obj['player'];
  if (!rawPlayer || typeof rawPlayer !== 'object') return null;
  const rp = rawPlayer as Record<string, unknown>;
  if (
    !isFiniteNumber(rp['x']) ||
    !isFiniteNumber(rp['y']) ||
    !isFiniteNumber(rp['z']) ||
    !isFiniteNumber(rp['yawRad'])
  ) {
    return null;
  }
  if (Math.abs(rp['x']) > 80 || Math.abs(rp['z']) > 80 || rp['y'] < -5 || rp['y'] > 40) {
    return null;
  }

  // Validate puzzle state gracefully with defaults.
  const puzzles = createDefaultPuzzleState();
  const rawPuzzles = obj['puzzles'];
  if (rawPuzzles && typeof rawPuzzles === 'object') {
    const rpu = rawPuzzles as Record<string, unknown>;
    const mirrors = rpu['chapelMirrors'];
    if (Array.isArray(mirrors) && mirrors.length === 3) {
      const m0: unknown = mirrors[0];
      const m1: unknown = mirrors[1];
      const m2: unknown = mirrors[2];
      if (isFiniteNumber(m0) && isFiniteNumber(m1) && isFiniteNumber(m2)) {
        puzzles.chapelMirrors = [
          ((Math.round(m0) % 4) + 4) % 4,
          ((Math.round(m1) % 4) + 4) % 4,
          ((Math.round(m2) % 4) + 4) % 4,
        ];
      }
    }
    if (isFiniteNumber(rpu['marshCheckpointIndex'])) {
      puzzles.marshCheckpointIndex = Math.max(-1, Math.min(10, Math.round(rpu['marshCheckpointIndex'])));
    }
  }

  return {
    version: SAVE_SCHEMA_VERSION,
    savedAtIso,
    flags,
    player: { x: rp['x'], y: rp['y'], z: rp['z'], yawRad: rp['yawRad'] },
    puzzles,
  };
}

/**
 * Versioned, corrupt-resilient localStorage autosave manager.
 */
export class SaveSystem {
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
      return;
    }
    try {
      this.storage = typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      this.storage = null;
    }
  }

  hasSave(): boolean {
    return this.load() !== null;
  }

  load(): SaveDataV1 | null {
    if (!this.storage) return null;
    try {
      const text = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!text) return null;
      const parsed: unknown = JSON.parse(text);
      return validateSaveData(parsed);
    } catch {
      return null;
    }
  }

  save(data: Omit<SaveDataV1, 'version' | 'savedAtIso'>): boolean {
    if (!this.storage) return false;
    const payload: SaveDataV1 = {
      version: SAVE_SCHEMA_VERSION,
      savedAtIso: new Date().toISOString(),
      flags: { ...data.flags },
      player: { ...data.player },
      puzzles: {
        chapelMirrors: [...data.puzzles.chapelMirrors] as [number, number, number],
        marshCheckpointIndex: data.puzzles.marshCheckpointIndex,
      },
    };
    try {
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  clear(): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors in restricted environments.
    }
  }
}
