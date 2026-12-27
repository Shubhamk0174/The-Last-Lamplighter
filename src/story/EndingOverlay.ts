export interface EndingUiElements {
  root: HTMLElement;
  badge: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  epilogue: HTMLElement;
  freeRoamBtn: HTMLButtonElement;
  playAgainBtn: HTMLButtonElement;
}

const DAWN_ENDING = {
  badge: 'The Last Lamplighter',
  title: 'Morning Returns',
  body: "Hari Dada's watch is over. His spirit is free, and daylight is back on the water.",
  epilogue: 'The harbour boat clears the headland and comes home.',
};

/**
 * Displays the single unified epilogue card as a lightweight translucent banner
 * over the live sunlit 3D world so the sunrise sky & returning ship stay in full view.
 */
export class EndingOverlay {
  private readonly ui: EndingUiElements;
  private open = false;
  private autoHideTimerId: number | null = null;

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

  show(autoHideMs?: number): void {
    if (this.autoHideTimerId !== null) {
      window.clearTimeout(this.autoHideTimerId);
      this.autoHideTimerId = null;
    }
    this.ui.badge.textContent = DAWN_ENDING.badge;
    this.ui.title.textContent = DAWN_ENDING.title;
    this.ui.body.textContent = DAWN_ENDING.body;
    this.ui.epilogue.textContent = DAWN_ENDING.epilogue;
    this.open = true;
    this.ui.root.classList.remove('hidden');
    // Force a reflow so transition animates smoothly from opacity 0 -> 1.
    this.ui.root.getBoundingClientRect();
    this.ui.root.classList.add('visible');

    if (autoHideMs && autoHideMs > 0) {
      this.autoHideTimerId = window.setTimeout(() => {
        this.autoHideTimerId = null;
        this.close();
      }, autoHideMs);
    }
  }

  close(): void {
    if (this.autoHideTimerId !== null) {
      window.clearTimeout(this.autoHideTimerId);
      this.autoHideTimerId = null;
    }
    if (!this.open) return;
    this.open = false;
    this.ui.root.classList.remove('visible');
    this.ui.root.classList.add('hidden');
  }
}
