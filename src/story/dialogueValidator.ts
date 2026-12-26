import { VALID_FLAG_SET, type EndingChoice, type StoryFlagKey } from './storyFlags';

export interface DialogueChoice {
  label: string;
  next: string | null;
  requires?: StoryFlagKey[];
  forbids?: StoryFlagKey[];
  setFlags?: Partial<Record<StoryFlagKey | 'ending_chosen', boolean | EndingChoice>>;
}

export interface DialogueNode {
  speaker: string;
  speakerRole?: string;
  portraitColor?: string;
  text: string;
  next?: string | null;
  requires?: StoryFlagKey[];
  forbids?: StoryFlagKey[];
  setFlags?: Partial<Record<StoryFlagKey | 'ending_chosen', boolean | EndingChoice>>;
  choices?: DialogueChoice[];
}

export interface DialogueFile {
  entryPoints: string[];
  nodes: Record<string, DialogueNode>;
}

export interface DialogueValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates dialogue JSON strictly:
 * - Every entry point exists in `nodes`
 * - Every `next` and choice `next` points to an existing node (or `null`)
 * - Every flag referenced in `requires`, `forbids`, or `setFlags` is a known story flag
 * - Every node in `nodes` is reachable from `entryPoints`
 */
export function validateDialogueFile(data: DialogueFile): DialogueValidationResult {
  const errors: string[] = [];
  const nodeIds = new Set(Object.keys(data.nodes));

  const checkFlags = (context: string, flagList?: string[], flagMap?: Record<string, unknown>): void => {
    if (flagList) {
      for (const f of flagList) {
        if (!VALID_FLAG_SET.has(f)) {
          errors.push(`[${context}] Unknown flag in condition: "${f}"`);
        }
      }
    }
    if (flagMap) {
      for (const f of Object.keys(flagMap)) {
        if (!VALID_FLAG_SET.has(f)) {
          errors.push(`[${context}] Unknown flag in setFlags: "${f}"`);
        }
      }
    }
  };

  for (const entry of data.entryPoints) {
    if (!nodeIds.has(entry)) {
      errors.push(`[entryPoints] Missing dialogue node: "${entry}"`);
    }
  }

  for (const [id, node] of Object.entries(data.nodes)) {
    if (!node.speaker || node.speaker.trim().length === 0) {
      errors.push(`[${id}] Missing speaker name`);
    }
    if (!node.text || node.text.trim().length === 0) {
      errors.push(`[${id}] Missing dialogue text`);
    }
    checkFlags(id, node.requires, node.setFlags);
    checkFlags(id, node.forbids);

    if (typeof node.next === 'string' && !nodeIds.has(node.next)) {
      errors.push(`[${id}] Missing next target: "${node.next}"`);
    }
    if (node.choices) {
      for (const [ci, choice] of node.choices.entries()) {
        if (typeof choice.next === 'string' && !nodeIds.has(choice.next)) {
          errors.push(`[${id}.choices[${ci}]] Missing target: "${choice.next}"`);
        }
        checkFlags(`${id}.choices[${ci}]`, choice.requires, choice.setFlags);
        checkFlags(`${id}.choices[${ci}]`, choice.forbids);
      }
    }
  }

  // BFS reachability from declared entryPoints
  const visited = new Set<string>();
  const queue: string[] = data.entryPoints.filter((id) => nodeIds.has(id));
  for (const id of queue) visited.add(id);

  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i];
    if (!id) continue;
    const node = data.nodes[id];
    if (!node) continue;

    if (typeof node.next === 'string' && nodeIds.has(node.next) && !visited.has(node.next)) {
      visited.add(node.next);
      queue.push(node.next);
    }
    if (node.choices) {
      for (const choice of node.choices) {
        if (typeof choice.next === 'string' && nodeIds.has(choice.next) && !visited.has(choice.next)) {
          visited.add(choice.next);
          queue.push(choice.next);
        }
      }
    }
  }

  for (const id of nodeIds) {
    if (!visited.has(id)) {
      errors.push(`[${id}] Unreachable dialogue node (not reachable from entryPoints)`);
    }
  }

  return { valid: errors.length === 0, errors };
}
