import rawDialogue from '../data/dialogue.json';
import type { DialogueChoice, DialogueFile, DialogueNode } from './dialogueValidator';
import {
  applyFlagChanges,
  checkFlagConditions,
  type EndingChoice,
  type StoryFlagKey,
  type StoryFlags,
} from './storyFlags';

const DIALOGUE_DATA = rawDialogue as DialogueFile;

export interface DialogueCallbacks {
  getFlags: () => StoryFlags;
  onFlagsChanged: (changes: Partial<Record<StoryFlagKey | 'ending_chosen', boolean | EndingChoice>>) => void;
  onOpen: (nodeId: string, speaker: string) => void;
  onClose: (lastNodeId: string) => void;
}

export interface DialogueUiElements {
  root: HTMLElement;
  medallion: HTMLElement;
  speakerName: HTMLElement;
  speakerRole: HTMLElement;
  text: HTMLElement;
  choices: HTMLElement;
  continueHint: HTMLElement;
}

/**
 * Typewriter HTML/CSS dialogue runner styled after `Game_dialogue_box_UI_sheet_f5ee1c9f.png`.
 * Supports skip-to-end, advance, branching choices, and flag conditions/mutations.
 */
export class DialogueSystem {
  private readonly ui: DialogueUiElements;
  private readonly callbacks: DialogueCallbacks;

  private activeNodeId: string | null = null;
  private activeNode: DialogueNode | null = null;
  private activeChoices: DialogueChoice[] = [];
  private selectedChoiceIndex = 0;

  private fullText = '';
  private visibleChars = 0;
  private charAccum = 0;
  private charsPerSec = 46;
  private isTyping = false;

  constructor(ui: DialogueUiElements, callbacks: DialogueCallbacks) {
    this.ui = ui;
    this.callbacks = callbacks;
    this.ui.root.classList.add('hidden');
    this.ui.root.addEventListener('click', (event) => {
      if ((event.target as HTMLElement | null)?.closest('.dlg-choice-btn')) return;
      this.advance();
    });
  }

  get isOpen(): boolean {
    return this.activeNode !== null;
  }

  get currentNodeId(): string | null {
    return this.activeNodeId;
  }

  setTextSpeed(charsPerSec: number): void {
    this.charsPerSec = Math.max(12, Math.min(200, charsPerSec));
  }

  start(nodeId: string): boolean {
    const node = DIALOGUE_DATA.nodes[nodeId];
    if (!node) {
      console.warn(`[DialogueSystem] Unknown dialogue node: "${nodeId}"`);
      return false;
    }

    const wasClosed = !this.isOpen;
    this.showNode(nodeId, node);
    if (wasClosed) {
      this.callbacks.onOpen(nodeId, node.speaker);
    }
    return true;
  }

  update(dt: number): void {
    if (!this.isOpen || !this.isTyping) return;
    this.charAccum += dt * this.charsPerSec;
    const nextCount = Math.min(this.fullText.length, Math.floor(this.charAccum));
    if (nextCount > this.visibleChars) {
      this.visibleChars = nextCount;
      this.ui.text.textContent = this.fullText.slice(0, this.visibleChars);
      if (this.visibleChars >= this.fullText.length) {
        this.finishTyping();
      }
    }
  }

  /** Called when pressing E, Space, Enter, or clicking the box. */
  advance(): void {
    if (!this.activeNode || !this.activeNodeId) return;

    if (this.isTyping) {
      this.visibleChars = this.fullText.length;
      this.ui.text.textContent = this.fullText;
      this.finishTyping();
      return;
    }

    if (this.activeChoices.length > 0) {
      this.chooseIndex(this.selectedChoiceIndex);
      return;
    }

    const nextId = this.activeNode.next ?? null;
    if (nextId && DIALOGUE_DATA.nodes[nextId]) {
      this.showNode(nextId, DIALOGUE_DATA.nodes[nextId]);
    } else {
      this.close();
    }
  }

  chooseIndex(index: number): void {
    const choice = this.activeChoices[index];
    if (!choice) return;

    if (choice.setFlags) {
      const flags = this.callbacks.getFlags();
      applyFlagChanges(flags, choice.setFlags);
      this.callbacks.onFlagsChanged(choice.setFlags);
    }

    const nextNode = choice.next ? DIALOGUE_DATA.nodes[choice.next] : undefined;
    if (choice.next && nextNode) {
      this.showNode(choice.next, nextNode);
    } else {
      this.close();
    }
  }

  moveChoiceSelection(delta: number): void {
    if (this.activeChoices.length === 0 || this.isTyping) return;
    const n = this.activeChoices.length;
    this.selectedChoiceIndex = (this.selectedChoiceIndex + delta + n) % n;
    this.renderChoiceHighlight();
  }

  close(): void {
    const lastId = this.activeNodeId ?? '';
    this.activeNodeId = null;
    this.activeNode = null;
    this.activeChoices = [];
    this.isTyping = false;
    this.ui.choices.innerHTML = '';
    this.ui.root.classList.add('hidden');
    if (lastId) {
      this.callbacks.onClose(lastId);
    }
  }

  private showNode(nodeId: string, node: DialogueNode): void {
    this.activeNodeId = nodeId;
    this.activeNode = node;

    const flags = this.callbacks.getFlags();
    if (node.setFlags) {
      applyFlagChanges(flags, node.setFlags);
      this.callbacks.onFlagsChanged(node.setFlags);
    }

    this.ui.speakerName.textContent = node.speaker;
    this.ui.speakerRole.textContent = node.speakerRole ?? '';
    this.ui.medallion.style.background = node.portraitColor
      ? `radial-gradient(circle at 35% 30%, #f5ebd1 0%, ${node.portraitColor} 68%, #4b3928 100%)`
      : '#e7d5ad';
    const initial = node.speaker.trim().charAt(0).toUpperCase();
    this.ui.medallion.textContent = initial || '•';

    this.fullText = node.text;
    this.visibleChars = 0;
    this.charAccum = 0;
    this.isTyping = true;
    this.ui.text.textContent = '';

    this.activeChoices = (node.choices ?? []).filter((ch) =>
      checkFlagConditions(flags, ch.requires, ch.forbids),
    );
    this.selectedChoiceIndex = 0;
    this.ui.choices.innerHTML = '';
    this.ui.choices.classList.add('hidden');
    this.ui.continueHint.classList.add('hidden');
    this.ui.root.classList.remove('hidden');
  }

  private finishTyping(): void {
    this.isTyping = false;
    if (this.activeChoices.length > 0) {
      this.ui.choices.innerHTML = '';
      this.activeChoices.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dlg-choice-btn';
        btn.textContent = `${idx + 1}. ${choice.label}`;
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          this.chooseIndex(idx);
        });
        btn.addEventListener('mouseenter', () => {
          this.selectedChoiceIndex = idx;
          this.renderChoiceHighlight();
        });
        this.ui.choices.appendChild(btn);
      });
      this.renderChoiceHighlight();
      this.ui.choices.classList.remove('hidden');
      this.ui.continueHint.classList.add('hidden');
    } else {
      this.ui.continueHint.classList.remove('hidden');
    }
  }

  private renderChoiceHighlight(): void {
    const buttons = this.ui.choices.querySelectorAll('.dlg-choice-btn');
    buttons.forEach((btn, idx) => {
      btn.classList.toggle('selected', idx === this.selectedChoiceIndex);
    });
  }
}
