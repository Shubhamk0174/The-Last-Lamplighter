export type StoryFlagKey =
  | 'met_govind'
  | 'gate_B2_open'
  | 'met_kavita'
  | 'has_lamp_pole'
  | 'has_hearth_ember'
  | 'lit_L1'
  | 'seen_mem_1'
  | 'met_Karan'
  | 'has_crank_handle'
  | 'has_oil_flask'
  | 'windmill_turned'
  | 'lit_L2'
  | 'seen_mem_2'
  | 'seen_marsh_intro'
  | 'seen_marsh_wrong_once'
  | 'read_marsh_log_page'
  | 'has_marsh_wick'
  | 'lit_L3'
  | 'seen_mem_3'
  | 'read_chapel_logbook'
  | 'chapel_puzzle_solved'
  | 'lit_L4'
  | 'seen_mem_4'
  | 'turned_L5_valve'
  | 'lit_L5'
  | 'met_hari'
  | 'soul_freed'
  | 'sunrise_complete';

export type EndingChoice = 'none' | 'dawn';

export interface StoryFlags {
  met_govind: boolean;
  gate_B2_open: boolean;
  met_kavita: boolean;
  has_lamp_pole: boolean;
  has_hearth_ember: boolean;
  lit_L1: boolean;
  seen_mem_1: boolean;
  met_Karan: boolean;
  has_crank_handle: boolean;
  has_oil_flask: boolean;
  windmill_turned: boolean;
  lit_L2: boolean;
  seen_mem_2: boolean;
  seen_marsh_intro: boolean;
  seen_marsh_wrong_once: boolean;
  read_marsh_log_page: boolean;
  has_marsh_wick: boolean;
  lit_L3: boolean;
  seen_mem_3: boolean;
  read_chapel_logbook: boolean;
  chapel_puzzle_solved: boolean;
  lit_L4: boolean;
  seen_mem_4: boolean;
  turned_L5_valve: boolean;
  lit_L5: boolean;
  met_hari: boolean;
  soul_freed: boolean;
  sunrise_complete: boolean;
  ending_chosen: EndingChoice;
}

export const ALL_STORY_FLAG_KEYS: readonly StoryFlagKey[] = [
  'met_govind',
  'gate_B2_open',
  'met_kavita',
  'has_lamp_pole',
  'has_hearth_ember',
  'lit_L1',
  'seen_mem_1',
  'met_Karan',
  'has_crank_handle',
  'has_oil_flask',
  'windmill_turned',
  'lit_L2',
  'seen_mem_2',
  'seen_marsh_intro',
  'seen_marsh_wrong_once',
  'read_marsh_log_page',
  'has_marsh_wick',
  'lit_L3',
  'seen_mem_3',
  'read_chapel_logbook',
  'chapel_puzzle_solved',
  'lit_L4',
  'seen_mem_4',
  'turned_L5_valve',
  'lit_L5',
  'met_hari',
  'soul_freed',
  'sunrise_complete',
] as const;

export const VALID_FLAG_SET: ReadonlySet<string> = new Set<string>([
  ...ALL_STORY_FLAG_KEYS,
  'ending_chosen',
]);

export function createInitialStoryFlags(): StoryFlags {
  return {
    met_govind: false,
    gate_B2_open: false,
    met_kavita: false,
    has_lamp_pole: false,
    has_hearth_ember: false,
    lit_L1: false,
    seen_mem_1: false,
    met_Karan: false,
    has_crank_handle: false,
    has_oil_flask: false,
    windmill_turned: false,
    lit_L2: false,
    seen_mem_2: false,
    seen_marsh_intro: false,
    seen_marsh_wrong_once: false,
    read_marsh_log_page: false,
    has_marsh_wick: false,
    lit_L3: false,
    seen_mem_3: false,
    read_chapel_logbook: false,
    chapel_puzzle_solved: false,
    lit_L4: false,
    seen_mem_4: false,
    turned_L5_valve: false,
    lit_L5: false,
    met_hari: false,
    soul_freed: false,
    sunrise_complete: false,
    ending_chosen: 'none',
  };
}

export function applyFlagChanges(
  flags: StoryFlags,
  changes: Partial<Record<keyof StoryFlags, boolean | EndingChoice>>,
): void {
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'ending_chosen') {
      if (value === 'none' || value === 'dawn') {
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

export const CHAPTER_TITLES: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'The Darkened Harbour',
  2: 'The Silent Sails',
  3: 'Across the Reeds',
  4: 'The Broken Beam',
  5: 'First Light',
};

export function deriveObjectiveText(flags: StoryFlags): string {
  if (flags.sunrise_complete || flags.ending_chosen === 'dawn') {
    return 'Morning has returned to Sagar Deep';
  }
  if (flags.soul_freed) return 'Dawn is coming to Sagar Deep';
  if (flags.lit_L5) return 'Speak with Hari Dada at the lighthouse';
  if (flags.turned_L5_valve) return 'Light Usha Lamp';
  if (flags.lit_L4) return 'Open the brass valve and light Usha Lamp';
  if (flags.chapel_puzzle_solved) return 'Light Aastha Lamp';
  if (flags.lit_L3) return 'Align the chapel mirrors to light Aastha Lamp';
  if (flags.lit_L2 && flags.has_marsh_wick && flags.read_marsh_log_page) {
    return 'Bring the reed wick back to Taal Lamp';
  }
  if (flags.lit_L2 && flags.read_marsh_log_page) {
    return 'Cross the marsh stones for the reed wick';
  }
  if (flags.lit_L2) return 'Read the torn page on the marsh deck';
  if (flags.windmill_turned) return 'Light Bagicha Lamp';
  if (flags.has_crank_handle && flags.has_oil_flask) return 'Oil and turn the windmill crank';
  if (flags.has_crank_handle) return 'Find the gear oil by the orchard shed';
  if (flags.has_oil_flask) return 'Find the crank handle on the apple crate';
  if (flags.lit_L1) return 'Look for the crank handle and oil in the orchard';
  if (flags.has_lamp_pole && flags.has_hearth_ember) return 'Light Aangan Lamp in the square';
  if (flags.has_lamp_pole) return "Take an ember from Kavita Didi's oven";
  if (flags.met_kavita) return "Pick up Hari Dada's lamp pole by the well";
  if (flags.met_govind) return 'Meet Kavita Didi in the village square';
  return 'Speak with Govind Kaka on the dock';
}

export function selectGovindDialogueId(flags: StoryFlags): string {
  if (flags.sunrise_complete) return 'dlg_govind_dock_after_sunrise';
  if (flags.lit_L3) return 'dlg_govind_dock_after_L3';
  if (flags.lit_L1) return 'dlg_govind_dock_after_L1';
  if (flags.met_govind) return 'dlg_govind_dock_reminder';
  return 'dlg_govind_dock_intro';
}

export function selectKavitaDialogueId(flags: StoryFlags): string {
  if (flags.sunrise_complete) return 'dlg_kavita_after_sunrise';
  if (flags.lit_L4) return 'dlg_kavita_after_L4';
  if (flags.lit_L2) return 'dlg_kavita_after_L2';
  if (flags.lit_L1) return 'dlg_kavita_after_L1';
  if (flags.has_lamp_pole && flags.has_hearth_ember) return 'dlg_kavita_reminder_L1';
  if (flags.has_lamp_pole) return 'dlg_kavita_reminder_ember';
  if (flags.met_kavita) return 'dlg_kavita_reminder_pole';
  return 'dlg_kavita_square_intro';
}

export function selectKaranDialogueId(flags: StoryFlags): string {
  if (flags.sunrise_complete) return 'dlg_Karan_after_sunrise';
  if (flags.lit_L2) return 'dlg_Karan_after_L2';
  if (flags.met_Karan) return 'dlg_Karan_reminder';
  return 'dlg_Karan_orchard_intro';
}
