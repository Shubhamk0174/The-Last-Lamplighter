export type StoryFlagKey =
  | 'met_bram'
  | 'gate_B2_open'
  | 'met_nila'
  | 'has_lamp_pole'
  | 'lit_L1'
  | 'seen_mem_1'
  | 'met_pip'
  | 'has_crank_handle'
  | 'windmill_turned'
  | 'lit_L2'
  | 'seen_mem_2'
  | 'lit_L3'
  | 'seen_mem_3'
  | 'chapel_puzzle_solved'
  | 'lit_L4'
  | 'seen_mem_4'
  | 'lit_L5'
  | 'met_elian';

export type EndingChoice = 'none' | 'home' | 'rest';

export interface StoryFlags {
  met_bram: boolean;
  gate_B2_open: boolean;
  met_nila: boolean;
  has_lamp_pole: boolean;
  lit_L1: boolean;
  seen_mem_1: boolean;
  met_pip: boolean;
  has_crank_handle: boolean;
  windmill_turned: boolean;
  lit_L2: boolean;
  seen_mem_2: boolean;
  lit_L3: boolean;
  seen_mem_3: boolean;
  chapel_puzzle_solved: boolean;
  lit_L4: boolean;
  seen_mem_4: boolean;
  lit_L5: boolean;
  met_elian: boolean;
  ending_chosen: EndingChoice;
}

export const ALL_STORY_FLAG_KEYS: readonly StoryFlagKey[] = [
  'met_bram',
  'gate_B2_open',
  'met_nila',
  'has_lamp_pole',
  'lit_L1',
  'seen_mem_1',
  'met_pip',
  'has_crank_handle',
  'windmill_turned',
  'lit_L2',
  'seen_mem_2',
  'lit_L3',
  'seen_mem_3',
  'chapel_puzzle_solved',
  'lit_L4',
  'seen_mem_4',
  'lit_L5',
  'met_elian',
] as const;

export const VALID_FLAG_SET: ReadonlySet<string> = new Set<string>([
  ...ALL_STORY_FLAG_KEYS,
  'ending_chosen',
]);

export function createInitialStoryFlags(): StoryFlags {
  return {
    met_bram: false,
    gate_B2_open: false,
    met_nila: false,
    has_lamp_pole: false,
    lit_L1: false,
    seen_mem_1: false,
    met_pip: false,
    has_crank_handle: false,
    windmill_turned: false,
    lit_L2: false,
    seen_mem_2: false,
    lit_L3: false,
    seen_mem_3: false,
    chapel_puzzle_solved: false,
    lit_L4: false,
    seen_mem_4: false,
    lit_L5: false,
    met_elian: false,
    ending_chosen: 'none',
  };
}

export function applyFlagChanges(
  flags: StoryFlags,
  changes: Partial<Record<keyof StoryFlags, boolean | EndingChoice>>,
): void {
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'ending_chosen') {
      if (value === 'none' || value === 'home' || value === 'rest') {
        flags.ending_chosen = value;
      }
      continue;
    }
    if (ALL_STORY_FLAG_KEYS.includes(key as StoryFlagKey) && typeof value === 'boolean') {
      flags[key as StoryFlagKey] = value;
    }
  }
}

export function checkFlagConditions(
  flags: StoryFlags,
  requires?: readonly StoryFlagKey[],
  forbids?: readonly StoryFlagKey[],
): boolean {
  if (requires) {
    for (const k of requires) {
      if (!flags[k]) return false;
    }
  }
  if (forbids) {
    for (const k of forbids) {
      if (flags[k]) return false;
    }
  }
  return true;
}

export function deriveChapter(flags: StoryFlags): 1 | 2 | 3 | 4 | 5 {
  if (flags.lit_L4) return 5;
  if (flags.lit_L3) return 4;
  if (flags.lit_L2) return 3;
  if (flags.lit_L1) return 2;
  return 1;
}

export function deriveObjectiveText(flags: StoryFlags): string {
  if (flags.ending_chosen !== 'none') return 'Hollowmere remembers.';
  if (flags.lit_L5) return 'Speak with Elian at the lighthouse';
  if (flags.lit_L4) return 'Climb to Lighthouse Hill and light L5';
  if (flags.chapel_puzzle_solved) return 'Light the Chapel Lamp (L4)';
  if (flags.lit_L3) return 'Align the 3 chapel mirrors to reach L4';
  if (flags.lit_L2) return 'Follow Wick across the marsh to light L3';
  if (flags.windmill_turned) return 'Light the Orchard Lamp (L2)';
  if (flags.has_crank_handle) return 'Turn the windmill crank in the orchard';
  if (flags.lit_L1) return 'Find the missing crank handle in the orchard';
  if (flags.has_lamp_pole) return 'Light the Village Bell Lamp (L1)';
  if (flags.met_nila) return "Take Elian's lamp pole by the well";
  if (flags.met_bram) return 'Walk up to the square and speak with Nila';
  return 'Speak with Bram on the dock';
}

export function selectBramDialogueId(flags: StoryFlags): string {
  if (flags.lit_L5) return 'dlg_bram_dock_after_L5';
  if (flags.lit_L3) return 'dlg_bram_dock_after_L3';
  if (flags.lit_L1) return 'dlg_bram_dock_after_L1';
  if (flags.met_bram) return 'dlg_bram_dock_reminder';
  return 'dlg_bram_dock_intro';
}

export function selectNilaDialogueId(flags: StoryFlags): string {
  if (flags.lit_L4) return 'dlg_nila_after_L4';
  if (flags.lit_L2) return 'dlg_nila_after_L2';
  if (flags.lit_L1) return 'dlg_nila_after_L1';
  if (flags.has_lamp_pole) return 'dlg_nila_reminder_L1';
  if (flags.met_nila) return 'dlg_nila_reminder_pole';
  return 'dlg_nila_square_intro';
}

export function selectPipDialogueId(flags: StoryFlags): string {
  if (flags.lit_L2) return 'dlg_pip_after_L2';
  if (flags.met_pip) return 'dlg_pip_encouraged';
  return 'dlg_pip_orchard_intro';
}
