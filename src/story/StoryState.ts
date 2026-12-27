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
  CHAPTER_TITLES,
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

export interface KeyItemBadge {
  id: 'pole' | 'ember' | 'crank' | 'oil' | 'wick' | 'log';
  label: string;
}

export interface DerivedStoryView {
  chapter: 1 | 2 | 3 | 4 | 5;
  chapterTitle: string;
  objective: string;
  litLamps: LampId[];
  openBarriers: ZoneId[];
  openShortcuts: ShortcutId[];
  jugnuTarget: WorldPoint;
  hariVisible: boolean;
  staffVisible: boolean;
  carriedItems: KeyItemBadge[];
}

const LAMP_POS = (id: LampId): WorldPoint => {
  const l = ISLAND_LAMPS.find((item) => item.id === id);
  return l
    ? { x: l.position.x, y: l.position.y + l.height + 0.5, z: l.position.z }
    : { x: 0, y: 3, z: 25 };
};

/**
 * Computes the single active objective landmark position that Jugnu (the amber guide moth)
 * leads Meera towards and hovers beside.
 */
export function deriveJugnuTarget(flags: StoryFlags): WorldPoint {
  if (flags.sunrise_complete) return { x: 0.9, y: 2.3, z: 47.4 }; // Pier by Govind Kaka & returning ship
  if (flags.lit_L5) return { x: -4.5, y: 14.0, z: -42.5 }; // Hari Dada on Lighthouse Hill
  if (flags.lit_L4 && !flags.turned_L5_valve) return { x: -7.7, y: 13.0, z: -41.64 }; // L5 brass heart valve
  if (flags.lit_L4) return LAMP_POS('L5');
  if (flags.chapel_puzzle_solved) return LAMP_POS('L4');
  if (flags.lit_L3) return { x: 28.0, y: 7.0, z: -29.8 }; // Chapel interior Sanctuary Mirror (M0)
  if (flags.lit_L2 && flags.has_marsh_wick && flags.read_marsh_log_page) return LAMP_POS('L3');
  if (flags.lit_L2 && flags.read_marsh_log_page) return { x: 36.6, y: 1.5, z: -7.2 }; // Sacred Reed Wick at far stone #6
  if (flags.lit_L2) return { x: 33.75, y: 1.5, z: 5.55 }; // Torn Log Page on marsh hub deck
  if (flags.windmill_turned) return LAMP_POS('L2');
  if (flags.has_crank_handle && flags.has_oil_flask) return { x: -34.8, y: 6.2, z: -1.6 }; // Windmill crank
  if (flags.has_crank_handle) return { x: -25.1, y: 3.1, z: 1.45 }; // Shed oil flask
  if (flags.lit_L1) return { x: -22.6, y: 3.4, z: 1.35 }; // Orchard shed apple crate (crank pickup)
  if (flags.has_lamp_pole && flags.has_hearth_ember) return LAMP_POS('L1');
  if (flags.has_lamp_pole) return { x: 8.6, y: 3.0, z: 26.55 }; // Bakery brick oven (hearth ember)
  if (flags.met_kavita) return { x: 1.12, y: 3.1, z: 25.0 }; // Well lamp pole pickup
  if (flags.met_govind) return { x: 4.4, y: 3.4, z: 27.6 }; // Kavita Didi in Village Square
  return { x: 0.9, y: 2.5, z: 47.4 }; // Govind Kaka on Dock pier
}

/**
 * Single typed source of truth for Sagar Deep story progression.
 * Objectives, NPC dialogue choices, barriers, shortcuts, lamps, Hari Dada visibility,
 * HUD item pouch, and Jugnu's guide target all derive from these flags.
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
      f.met_govind = true;
      f.gate_B2_open = true;
      f.met_kavita = true;
      f.has_lamp_pole = true;
      f.has_hearth_ember = true;
      f.lit_L1 = true;
      f.seen_mem_1 = true;
    }
    if (chapter >= 3) {
      f.met_Karan = true;
      f.has_crank_handle = true;
      f.has_oil_flask = true;
      f.windmill_turned = true;
      f.lit_L2 = true;
      f.seen_mem_2 = true;
    }
    if (chapter >= 4) {
      f.seen_marsh_intro = true;
      f.read_marsh_log_page = true;
      f.has_marsh_wick = true;
      f.lit_L3 = true;
      f.seen_mem_3 = true;
    }
    if (chapter >= 5) {
      f.read_chapel_logbook = true;
      f.chapel_puzzle_solved = true;
      f.lit_L4 = true;
      f.seen_mem_4 = true;
    }
    this.flags = f;
    this.notify();
  }

  derive(): DerivedStoryView {
    const f = this.flags;
    const chapter = deriveChapter(f);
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

    const carriedItems: KeyItemBadge[] = [];
    if (f.has_lamp_pole) carriedItems.push({ id: 'pole', label: 'Lamp Pole' });
    if (f.has_hearth_ember && !f.lit_L1) carriedItems.push({ id: 'ember', label: 'Hearth Ember' });
    if (f.has_crank_handle && !f.windmill_turned)
      carriedItems.push({ id: 'crank', label: 'Crank Handle' });
    if (f.has_oil_flask && !f.windmill_turned) carriedItems.push({ id: 'oil', label: 'Gear Oil' });
    if (f.has_marsh_wick && !f.lit_L3) carriedItems.push({ id: 'wick', label: 'Reed Wick' });
    if (f.read_marsh_log_page || f.read_chapel_logbook) {
      carriedItems.push({ id: 'log', label: 'Log Notes' });
    }

    const validZones = new Set<ZoneId>(ISLAND_ZONES.map((z) => z.id));

    return {
      chapter,
      chapterTitle: CHAPTER_TITLES[chapter],
      objective: deriveObjectiveText(f),
      litLamps,
      openBarriers: openBarriers.filter((z) => validZones.has(z)),
      openShortcuts,
      jugnuTarget: deriveJugnuTarget(f),
      hariVisible: f.lit_L5 && !f.soul_freed,
      staffVisible: f.has_lamp_pole,
      carriedItems,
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
