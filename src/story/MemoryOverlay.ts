export type MemoryId = 'mem_01_voice' | 'mem_02_trade' | 'mem_03_first_fog' | 'mem_04_promise';

export interface MemoryLine {
  speaker?: string;
  text: string;
}

export interface MemoryDefinition {
  id: MemoryId;
  title: string;
  tintColor: string;
  glowColor: string;
  /** Which silhouette pair to display — replaceable with video/cutscene later. */
  sceneKind: 'post' | 'sparrow' | 'fog' | 'lighthouse';
  lines: MemoryLine[];
  closing: string;
}

export const MEMORY_DEFINITIONS: Record<MemoryId, MemoryDefinition> = {
  mem_01_voice: {
    id: 'mem_01_voice',
    title: 'Memory I · The Harbor Wind',
    tintColor: '#23190f',
    glowColor: '#ffb852',
    sceneKind: 'post',
    lines: [
      { speaker: 'Elian', text: 'Keep the wick trimmed low in a harbor wind, Mira.' },
      { speaker: 'Elian', text: 'Too bright blinds your feet. Too dim lets the dark lean close.' },
    ],
    closing: 'You remember the weight of his coat on your shoulders.',
  },
  mem_02_trade: {
    id: 'mem_02_trade',
    title: 'Memory II · Learning the Flame',
    tintColor: '#211c11',
    glowColor: '#ffd478',
    sceneKind: 'sparrow',
    lines: [
      { speaker: 'Elian', text: "Don't strike the match toward the gusts. Cup it like a sparrow." },
      { speaker: 'Elian', text: "Good. Now the orchard won't forget its own spring." },
    ],
    closing: 'You remember laughing when the wind blew your hood over your eyes.',
  },
  mem_03_first_fog: {
    id: 'mem_03_first_fog',
    title: 'Memory III · Before Dawn',
    tintColor: '#111b24',
    glowColor: '#98c4dc',
    sceneKind: 'fog',
    lines: [
      { speaker: 'Elian', text: 'It crawled off the deep water before dawn, Mira. Quiet as spilled milk.' },
      { speaker: 'Elian', text: "By sunrise, Bram forgot his oar knot. I couldn't let it reach your room." },
    ],
    closing: 'You remember him latching the shutters tighter than usual.',
  },
  mem_04_promise: {
    id: 'mem_04_promise',
    title: 'Memory IV · His Promise',
    tintColor: '#1f1824',
    glowColor: '#f5b963',
    sceneKind: 'lighthouse',
    lines: [
      { speaker: 'Elian', text: "The lighthouse can't hold the tide empty. Someone has to stand inside the glass." },
      { speaker: 'Elian', text: "You're still small, Mira. Let me hold the fog back until you're tall enough to climb." },
    ],
    closing: "He didn't vanish. He stayed.",
  },
};

function buildSilhouetteSvg(sceneKind: MemoryDefinition['sceneKind'], glowColor: string): string {
  switch (sceneKind) {
    case 'post':
      return `<svg viewBox="0 0 360 150" aria-hidden="true">
        <defs><radialGradient id="mg" cx="50%" cy="38%" r="48%"><stop offset="0%" stop-color="${glowColor}" stop-opacity="0.7"/><stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="180" cy="54" r="70" fill="url(#mg)"/>
        <rect x="176" y="42" width="8" height="100" rx="2" fill="#0d0b09"/>
        <polygon points="168,42 192,42 186,28 174,28" fill="#0d0b09"/>
        <rect x="173" y="42" width="14" height="18" rx="3" fill="${glowColor}" opacity="0.95"/>
        <ellipse cx="145" cy="142" rx="18" ry="6" fill="#090706"/>
        <path d="M138,142 L138,90 Q138,76 146,76 Q154,76 154,90 L156,142 Z" fill="#0b0907"/>
        <circle cx="146" cy="65" r="10" fill="#0b0907"/>
        <path d="M210,142 L212,102 Q212,92 219,92 Q226,92 226,102 L228,142 Z" fill="#0b0907"/>
        <circle cx="219" cy="84" r="7.5" fill="#0b0907"/>
      </svg>`;
    case 'sparrow':
      return `<svg viewBox="0 0 360 150" aria-hidden="true">
        <defs><radialGradient id="mg2" cx="50%" cy="55%" r="42%"><stop offset="0%" stop-color="${glowColor}" stop-opacity="0.85"/><stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="180" cy="82" r="56" fill="url(#mg2)"/>
        <circle cx="180" cy="82" r="9" fill="#fff2be"/>
        <path d="M126,144 L132,96 Q142,76 156,82 L168,94 L152,144 Z" fill="#0b0907"/>
        <circle cx="146" cy="68" r="10" fill="#0b0907"/>
        <path d="M226,144 L220,104 Q212,88 202,94 L192,100 L204,144 Z" fill="#0b0907"/>
        <circle cx="210" cy="86" r="8" fill="#0b0907"/>
      </svg>`;
    case 'fog':
      return `<svg viewBox="0 0 360 150" aria-hidden="true">
        <defs><radialGradient id="mg3" cx="50%" cy="48%" r="55%"><stop offset="0%" stop-color="${glowColor}" stop-opacity="0.6"/><stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="180" cy="70" r="80" fill="url(#mg3)"/>
        <path d="M0,115 Q90,92 180,108 T360,102 L360,150 L0,150 Z" fill="#b7cedb" opacity="0.24"/>
        <path d="M0,126 Q100,108 210,122 T360,118 L360,150 L0,150 Z" fill="#c9dce6" opacity="0.32"/>
        <path d="M174,144 L174,88 Q174,76 180,76 Q186,76 186,88 L186,144 Z" fill="#0a0f14"/>
        <circle cx="180" cy="65" r="8.5" fill="#0a0f14"/>
        <circle cx="195" cy="96" r="6" fill="#ffcf78"/>
      </svg>`;
    case 'lighthouse':
      return `<svg viewBox="0 0 360 150" aria-hidden="true">
        <defs><radialGradient id="mg4" cx="50%" cy="32%" r="52%"><stop offset="0%" stop-color="${glowColor}" stop-opacity="0.82"/><stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/></radialGradient></defs>
        <polygon points="180,36 30,10 30,68" fill="${glowColor}" opacity="0.18"/>
        <polygon points="180,36 330,10 330,68" fill="${glowColor}" opacity="0.18"/>
        <circle cx="180" cy="36" r="64" fill="url(#mg4)"/>
        <polygon points="164,142 172,46 188,46 196,142" fill="#0e0c10"/>
        <rect x="171" y="28" width="18" height="18" rx="2" fill="${glowColor}"/>
        <polygon points="166,28 194,28 180,14" fill="#0e0c10"/>
        <path d="M175,46 L175,34 Q180,30 185,34 L185,46 Z" fill="#181216" opacity="0.78"/>
      </svg>`;
  }
}

/**
 * Replaceable memory vignette player (fade + silhouettes + text).
 * Returns a Promise that resolves once the player finishes or skips the memory so
 * future cinematic cutscenes can drop straight into the same `play(id)` interface.
 */
export class MemoryOverlay {
  private readonly root: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly figureEl: HTMLElement;
  private readonly lineEl: HTMLElement;
  private readonly closingEl: HTMLElement;
  private active = false;
  private stepIndex = 0;
  private activeDef: MemoryDefinition | null = null;
  private resolveActive: (() => void) | null = null;

  constructor(
    root: HTMLElement,
    titleEl: HTMLElement,
    figureEl: HTMLElement,
    lineEl: HTMLElement,
    closingEl: HTMLElement,
  ) {
    this.root = root;
    this.titleEl = titleEl;
    this.figureEl = figureEl;
    this.lineEl = lineEl;
    this.closingEl = closingEl;
    this.root.classList.add('hidden');
    this.root.addEventListener('click', () => {
      this.advance();
    });
  }

  get isOpen(): boolean {
    return this.active;
  }

  play(id: MemoryId): Promise<void> {
    const def = MEMORY_DEFINITIONS[id];
    if (this.active && this.resolveActive) {
      this.resolveActive();
    }
    this.active = true;
    this.activeDef = def;
    this.stepIndex = 0;
    this.root.style.background = `radial-gradient(ellipse at 50% 42%, ${def.glowColor}26 0%, ${def.tintColor}f5 68%, #090b0f 100%)`;
    this.titleEl.textContent = def.title;
    this.figureEl.innerHTML = buildSilhouetteSvg(def.sceneKind, def.glowColor);
    this.closingEl.textContent = '';
    this.closingEl.classList.add('hidden');
    this.renderStep();
    this.root.classList.remove('hidden');
    this.root.classList.add('visible');

    return new Promise((resolve) => {
      this.resolveActive = resolve;
    });
  }

  advance(): void {
    if (!this.active || !this.activeDef) return;
    this.stepIndex += 1;
    if (this.stepIndex > this.activeDef.lines.length) {
      this.close();
      return;
    }
    this.renderStep();
  }

  close(): void {
    if (!this.active) return;
    this.active = false;
    this.activeDef = null;
    this.root.classList.remove('visible');
    this.root.classList.add('hidden');
    const resolver = this.resolveActive;
    this.resolveActive = null;
    resolver?.();
  }

  private renderStep(): void {
    if (!this.activeDef) return;
    if (this.stepIndex < this.activeDef.lines.length) {
      const line = this.activeDef.lines[this.stepIndex];
      this.lineEl.textContent = line
        ? line.speaker
          ? `${line.speaker}: “${line.text}”`
          : line.text
        : '';
      this.closingEl.classList.add('hidden');
    } else {
      this.closingEl.textContent = this.activeDef.closing;
      this.closingEl.classList.remove('hidden');
    }
  }
}
