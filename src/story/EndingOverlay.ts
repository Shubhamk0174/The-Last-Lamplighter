import type { EndingChoice } from './storyFlags';

export interface EndingUiElements {
  root: HTMLElement;
  badge: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  epilogue: HTMLElement;
  freeRoamBtn: HTMLButtonElement;
  playAgainBtn: HTMLButtonElement;
}

const ENDINGS: Record<
  Exclude<EndingChoice, 'none'>,
  { badge: string; title: string; body: string; epilogue: string; bg: string }
> = {
  home: {
    badge: 'Ending · One',
    title: 'The Light Kept Home',
    body: 'His outline flickers pale and thin beside your coat. Yet his hand sits warm on the brass pole.',
    epilogue:
      'In the square, Nila lays an extra mug on the sill. Neither of you says whose it is, though everyone remembers.',
    bg: 'radial-gradient(ellipse at 50% 35%, rgba(245, 192, 92, 0.25) 0%, rgba(28, 22, 16, 0.96) 65%, #0a0908 100%)',
  },
  rest: {
    badge: 'Ending · Two',
    title: 'The Quiet Morning',
    body: 'He turns into slow golden dust that climbs the beam and settles across the calm bay.',
    epilogue:
      'The fog drifts far out past the buoy. On the pier, Wick curls quietly on the warm brass cage.',
    bg: 'radial-gradient(ellipse at 50% 35%, rgba(140, 194, 224, 0.24) 0%, rgba(16, 24, 32, 0.96) 65%, #080c10 100%)',
  },
};

/**
 * Displays either of the two equal ending title cards without framing either choice
 * as "right" or "wrong".
 */
export class EndingOverlay {
  private readonly ui: EndingUiElements;
  private open = false;

  constructor(
    ui: EndingUiElements,
    callbacks: { onFreeRoam: () => void; onPlayAgain: () => void },
  ) {
    this.ui = ui;
    this.ui.root.classList.add('hidden');
    this.ui.freeRoamBtn.addEventListener('click', () => {
      this.close();
      callbacks.onFreeRoam();
    });
    this.ui.playAgainBtn.addEventListener('click', () => {
      this.close();
      callbacks.onPlayAgain();
    });
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(choice: Exclude<EndingChoice, 'none'>): void {
    const def = ENDINGS[choice];
    this.ui.root.style.background = def.bg;
    this.ui.badge.textContent = def.badge;
    this.ui.title.textContent = def.title;
    this.ui.body.textContent = def.body;
    this.ui.epilogue.textContent = def.epilogue;
    this.open = true;
    this.ui.root.classList.remove('hidden');
    this.ui.root.classList.add('visible');
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.ui.root.classList.remove('visible');
    this.ui.root.classList.add('hidden');
  }
}
