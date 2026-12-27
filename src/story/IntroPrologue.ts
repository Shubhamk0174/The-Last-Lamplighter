const PROLOGUE_LINES: readonly string[] = [
  "For generations, the island's lighthouse kept every boat off the black rocks.",
  'Then the mist rolled in, and the five village lamps went dark one by one.',
  'Now the keeper is gone, his spirit bound to the tower, waiting for someone to strike the first match.',
];

const BEAT_DURATION_MS = 4000;

/**
 * Brief, skippable opening story sequence displayed softly over the live
 * moonlit harbour before revealing the Start Game screen.
 */
export class IntroPrologue {
  private readonly root: HTMLElement;
  private readonly lineEl: HTMLElement;
  private readonly dots: HTMLElement[];
  private readonly skipBtn: HTMLButtonElement;

  private index = 0;
  private timerId: number | null = null;
  private swapTimerId: number | null = null;
  private finished = false;
  private onComplete: (() => void) | null = null;

  private readonly onClickBound: (event: MouseEvent) => void;
  private readonly onSkipBound: (event: MouseEvent) => void;
  private readonly onKeyBound: (event: KeyboardEvent) => void;

  constructor(
    root: HTMLElement,
    lineEl: HTMLElement,
    dotsContainer: HTMLElement,
    skipBtn: HTMLButtonElement,
  ) {
    this.root = root;
    this.lineEl = lineEl;
    this.skipBtn = skipBtn;

    dotsContainer.innerHTML = '';
    this.dots = PROLOGUE_LINES.map(() => {
      const dot = document.createElement('span');
      dot.className = 'intro-dot';
      dotsContainer.appendChild(dot);
      return dot;
    });

    this.onClickBound = () => {
      this.advance();
    };
    this.onSkipBound = (event) => {
      event.stopPropagation();
      this.finish();
    };
    this.onKeyBound = (event) => {
      if (this.finished) return;
      if (event.code === 'Escape') {
        event.preventDefault();
        this.finish();
      } else if (event.code === 'KeyE' || event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        this.advance();
      }
    };
  }

  play(onComplete: () => void): void {
    this.finished = false;
    this.index = 0;
    this.onComplete = onComplete;

    this.root.addEventListener('click', this.onClickBound);
    this.skipBtn.addEventListener('click', this.onSkipBound);
    window.addEventListener('keydown', this.onKeyBound);

    this.root.classList.remove('hidden', 'fade-out');
    this.showLine(0, false);
    this.scheduleNext();
  }

  private showLine(idx: number, animateSwap: boolean): void {
    const text = PROLOGUE_LINES[idx] ?? '';
    this.dots.forEach((d, i) => {
      d.classList.toggle('active', i === idx);
    });
    if (!animateSwap) {
      this.lineEl.textContent = text;
      this.lineEl.classList.add('visible');
      return;
    }
    this.lineEl.classList.remove('visible');
    if (this.swapTimerId !== null) window.clearTimeout(this.swapTimerId);
    this.swapTimerId = window.setTimeout(() => {
      this.lineEl.textContent = text;
      this.lineEl.classList.add('visible');
      this.swapTimerId = null;
    }, 340);
  }

  private scheduleNext(): void {
    if (this.timerId !== null) window.clearTimeout(this.timerId);
    this.timerId = window.setTimeout(() => {
      this.advance();
    }, BEAT_DURATION_MS);
  }

  private advance(): void {
    if (this.finished) return;
    if (this.index + 1 >= PROLOGUE_LINES.length) {
      this.finish();
      return;
    }
    this.index += 1;
    this.showLine(this.index, true);
    this.scheduleNext();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.swapTimerId !== null) {
      window.clearTimeout(this.swapTimerId);
      this.swapTimerId = null;
    }
    this.root.removeEventListener('click', this.onClickBound);
    this.skipBtn.removeEventListener('click', this.onSkipBound);
    window.removeEventListener('keydown', this.onKeyBound);

    this.root.classList.add('fade-out');
    window.setTimeout(() => {
      this.root.classList.add('hidden');
      this.onComplete?.();
      this.onComplete = null;
    }, 620);
  }
}
