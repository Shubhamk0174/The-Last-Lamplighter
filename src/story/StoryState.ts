import {
  ISLAND_LAMPS,
  ISLAND_SHORTCUT_GATES,
  ISLAND_ZONES,
  type LampId,
  type ShortcutId,
  type ZoneId,
} from '../world/islandLayout';
import {
  applyFlagChanges,
  createInitialStoryFlags,
  deriveChapter,
  deriveObjectiveText,
  type EndingChoice,
  type StoryFlagKey,
  type StoryFlags,
} from './storyFlags';

export interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

export interface DerivedStoryView {
  chapter: 1 | 2 | 3 | 4 | 5;
  objective: string;
  litLamps: LampId[];
  openBarriers: ZoneId[];
  openShortcuts: ShortcutId[];
  wickTarget: WorldPoint;
  elianVisible: boolean;
  staffVisible: boolean;
}

const LAMP_POS = (id: LampId): WorldPoint => {
  const l = ISLAND_LAMPS.find((item) => item.id === id);
  return l ? { x: l.position.x, y: l.position.y + l.height + 0.5, z: l.position.z } : { x: 0, y: 3, z: 25 };
};

/**
 * Computes the single active objective landmark position that Wick (the amber guide moth)
 * leads Mira toward and waits beside.
 */
export function deriveWickTarget(flags: StoryFlags): WorldPoint {
  if (flags.lit_L5) return { x: -4.2, y: 14.0, z: -43.5 }; // Elian on Lighthouse Hill
  if (flags.lit_L4) return LAMP_POS('L5');
  if (flags.chapel_puzzle_solved) return LAMP_POS('L4');
  if (flags.lit_L3) return { x: 22.8, y: 6.9, z: -24.8 }; // Chapel Mirror 1
  if (flags.lit_L2) return LAMP_POS('L3');
  if (flags.windmill_turned) return LAMP_POS('L2');
  if (flags.has_crank_handle) return { x: -34.8, y: 6.2, z: -1.6 }; // Windmill crank
  if (flags.lit_L1) return { x: -24.5, y: 3.4, z: -0.2 }; // Orchard shed crates (crank pickup)
  if (flags.has_lamp_pole) return LAMP_POS('L1');
  if (flags.met_nila) return { x: 1.35, y: 3.1, z: 25.0 }; // Well lamp pole pickup
  if (flags.met_bram) return { x: 4.4, y: 3.4, z: 27.6 }; // Nila in Village Square
  return { x: 0.9, y: 2.5, z: 47.4 }; // Bram on Dock pier
}

/**
 * Single typed source of truth for story progression.
 * Objectives, NPC dialogue choices, barriers, shortcuts, lamps, Elian visibility,
 * and Wick's guide target ALL derive from these flags.
 */
export class StoryState {
  private flags: StoryFlags;
  private readonly listeners = new Set<(view: DerivedStoryView, flags: StoryFlags) => void>();

  constructor(initial?: Partial<StoryFlags>) {
    this.flags = createInitialStoryFlags();
    if (initial) {
      applyFlagChanges(this.flags, initial);
    }
  }

  get snapshot(): StoryFlags {
    return { ...this.flags };
  }

  get mutableFlags(): StoryFlags {
    return this.flags;
  }

  subscribe(listener: (view: DerivedStoryView, flags: StoryFlags) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getFlag(key: StoryFlagKey): boolean {
    return this.flags[key];
  }

  getEnding(): EndingChoice {
    return this.flags.ending_chosen;
  }

  setFlags(changes: Partial<Record<StoryFlagKey | 'ending_chosen', boolean | EndingChoice>>): void {
    applyFlagChanges(this.flags, changes);
    this.notify();
  }

  replaceAll(next: StoryFlags): void {
    this.flags = { ...next };
    this.notify();
  }

  reset(): void {
    this.flags = createInitialStoryFlags();
    this.notify();
  }

  /**
   * Builds canonical story flags for jumping straight to any chapter (1..5).
   * Used by the debug panel and automated verification.
   */
  jumpToChapter(chapter: 1 | 2 | 3 | 4 | 5): void {
    const f = createInitialStoryFlags();
    if (chapter >= 2) {
      f.met_bram = true;
      f.gate_B2_open = true;
      f.met_nila = true;
      f.has_lamp_pole = true;
      f.lit_L1 = true;
      f.seen_mem_1 = true;
    }
    if (chapter >= 3) {
      f.met_pip = true;
      f.has_crank_handle = true;
      f.windmill_turned = true;
      f.lit_L2 = true;
      f.seen_mem_2 = true;
    }
    if (chapter >= 4) {
      f.lit_L3 = true;
      f.seen_mem_3 = true;
    }
    if (chapter >= 5) {
      f.chapel_puzzle_solved = true;
      f.lit_L4 = true;
      f.seen_mem_4 = true;
    }
    this.flags = f;
    this.notify();
  }

  derive(): DerivedStoryView {
    const f = this.flags;
    const litLamps: LampId[] = [];
    if (f.lit_L1) litLamps.push('L1');
    if (f.lit_L2) litLamps.push('L2');
    if (f.lit_L3) litLamps.push('L3');
    if (f.lit_L4) litLamps.push('L4');
    if (f.lit_L5) litLamps.push('L5');

    const openBarriers: ZoneId[] = ['dock'];
    if (f.gate_B2_open || f.lit_L1) openBarriers.push('village');
    if (f.lit_L1) openBarriers.push('orchard');
    if (f.lit_L2) openBarriers.push('marsh');
    if (f.lit_L3) openBarriers.push('chapel');
    if (f.lit_L4) openBarriers.push('lighthouse');

    const openShortcuts: ShortcutId[] = [];
    for (const gate of ISLAND_SHORTCUT_GATES) {
      if (litLamps.includes(gate.unlocksWithLamp)) {
        openShortcuts.push(gate.id);
      }
    }

    // Sanity check against ISLAND_ZONES ordering
    const validZones = new Set<ZoneId>(ISLAND_ZONES.map((z) => z.id));

    return {
      chapter: deriveChapter(f),
      objective: deriveObjectiveText(f),
      litLamps,
      openBarriers: openBarriers.filter((z) => validZones.has(z)),
      openShortcuts,
      wickTarget: deriveWickTarget(f),
      elianVisible: f.lit_L5,
      staffVisible: f.has_lamp_pole,
    };
  }

  private notify(): void {
    const view = this.derive();
    const snap = this.snapshot;
    for (const fn of this.listeners) {
      fn(view, snap);
    }
  }
}
