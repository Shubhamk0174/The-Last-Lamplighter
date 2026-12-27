import { describe, expect, it } from 'vitest';
import rawDialogue from '../../src/data/dialogue.json';
import { validateDialogueFile, type DialogueFile } from '../../src/story/dialogueValidator';

describe('dialogueValidator', () => {
  it('accepts src/data/dialogue.json with zero errors and zero dead nodes', () => {
    const result = validateDialogueFile(rawDialogue);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('uses Indian Sagar Deep names and en-IN spellings with zero legacy names', () => {
    const serialized = JSON.stringify(rawDialogue);
    for (const legacy of ['Bram', 'Nila', 'Pip', 'Elian', 'Wick', 'Hollowmere', 'Mira']) {
      expect(serialized, `legacy name "${legacy}" removed`).not.toContain(legacy);
    }
    for (const name of [
      'Govind Kaka',
      'Kavita Didi',
      'Karan',
      'Hari Dada',
      'Meera',
      'Jugnu',
      'Sagar Deep',
    ]) {
      expect(serialized, `expected "${name}" present`).toContain(name);
    }
  });

  it('flags missing dialogue IDs, unreachable nodes, and unknown flags', () => {
    const broken: DialogueFile = {
      entryPoints: ['start'],
      nodes: {
        start: {
          speaker: 'Govind Kaka',
          text: 'Namaste.',
          next: 'does_not_exist',
          setFlags: { unknown_flag: true } as unknown as NonNullable<
            DialogueFile['nodes'][string]['setFlags']
          >,
        },
        orphan: {
          speaker: 'Kavita Didi',
          text: 'Never reached.',
        },
      },
    };
    const result = validateDialogueFile(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('does_not_exist'))).toBe(true);
    expect(result.errors.some((e) => e.includes('unknown_flag'))).toBe(true);
    expect(result.errors.some((e) => e.includes('orphan'))).toBe(true);
  });
});
