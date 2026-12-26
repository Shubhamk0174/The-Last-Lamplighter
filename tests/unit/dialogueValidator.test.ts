import { describe, expect, it } from 'vitest';
import rawDialogue from '../../src/data/dialogue.json';
import { validateDialogueFile, type DialogueFile } from '../../src/story/dialogueValidator';

describe('dialogueValidator', () => {
  it('accepts src/data/dialogue.json with zero errors', () => {
    const result = validateDialogueFile(rawDialogue as DialogueFile);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('flags missing dialogue IDs, unreachable nodes, and unknown flags', () => {
    const broken: DialogueFile = {
      entryPoints: ['start'],
      nodes: {
        start: {
          speaker: 'Bram',
          text: 'Hi.',
          next: 'does_not_exist',
          setFlags: { unknown_flag: true } as unknown as NonNullable<
            DialogueFile['nodes'][string]['setFlags']
          >,
        },
        orphan: {
          speaker: 'Nila',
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
