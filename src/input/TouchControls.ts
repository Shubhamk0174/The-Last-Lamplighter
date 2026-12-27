export interface TouchControlCallbacks {
  onJump: () => void;
  onInteract: () => void;
  onSkipEvent: () => void;
  onToggleMap: () => void;
  onTogglePause: () => void;
  onRecenterCamera: () => void;
  onLookDelta: (dx: number, dy: number) => void;
  onZoomDelta: (delta: number) => void;
}

const MAX_JOY_RADIUS = 50;
const JOY_DEADZONE = 0.14;
const JOY_FOLLOW_SLACK = 1.05;
const LOOK_SENS_X = 2.15;
const LOOK_SENS_Y = 1.65;
const INERTIA_DECAY = 10.5;
const PINCH_ZOOM_STEP_PX = 42;

const ICON_JUMP = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/><path d="M8 19h8" stroke-opacity="0.55"/></svg>`;
const ICON_SPRINT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="15" cy="5.5" r="2"/><path d="M7.5 13l4-2 2.5 2.5 3.5-1"/><path d="M11.5 11l-1.5 4.5-3 3"/><path d="M13 14.5l2.5 3.5v3"/><path d="M3.5 10h3.5M2.5 14h2.5" stroke-opacity="0.55"/></svg>`;
const ICON_MAP = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/></svg>`;
const ICON_PAUSE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M8 6v12M16 6v12"/></svg>`;
const ICON_RECENTER = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>`;

function vibrate(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Unsupported or blocked (e.g. iOS Safari or user preference).
  }
}

function safeCapturePointer(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Synthetic or already-released pointer IDs may reject capture on some engines.
  }
}

/** Shortens desktop interaction labels into clean thumb-button labels. */
export function compactInteractLabel(rawLabel: string): string {
  const lower = rawLabel.toLowerCase();
  if (lower.startsWith('speak') || lower.startsWith('talk')) return 'Talk';
  if (lower.startsWith('light')) return 'Light';
  if (lower.startsWith('rotate')) return 'Rotate';
  if (lower.startsWith('turn')) return 'Turn';
  if (lower.startsWith('read') || lower.startsWith('inspect')) return 'Read';
  if (lower.startsWith('pick') || lower.startsWith('take') || lower.startsWith('collect')) {
    return 'Take';
  }
  const firstWord = rawLabel.trim().split(/\s+/)[0];
  return firstWord && firstWord.length <= 9 ? firstWord : 'Use';
}

/**
 * Ergonomic landscape touch controls for third-person mobile exploration:
 * - Floating dynamic left-zone virtual joystick with radial deadzone, response curve,
 *   thumb-follow anchor, glowing sprint rim (hysteresis), and subtle directional wedge.
 * - Full right-zone invisible camera swipe pad with multi-touch isolation, flick inertia,
 *   and two-finger pinch-to-zoom.
 * - Thumb-arc action buttons (Jump, Sprint toggle, contextual Interact with action label),
 *   compact top-right Map / Recenter / Pause chips, and an event-camera Skip pill.
 */
export class TouchControls {
  readonly root: HTMLElement;
  private readonly joyZone: HTMLElement;
  private readonly joyBase: HTMLElement;
  private readonly joyArc: HTMLElement;
  private readonly joyKnob: HTMLElement;
  private readonly lookZone: HTMLElement;
  private readonly actionsEl: HTMLElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly interactText: HTMLElement;
  private readonly sprintBtn: HTMLButtonElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly topRightEl: HTMLElement;
  private readonly recenterBtn: HTMLButtonElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly callbacks: TouchControlCallbacks;

  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private moveX = 0;
  private moveY = 0;
  private sprintLocked = false;

  private readonly lookPointers = new Map<number, { x: number; y: number }>();
  private primaryLookId: number | null = null;
  private lastLookTime = 0;
  private lookVelX = 0;
  private lookVelY = 0;
  private pinchBaseDist: number | null = null;
  private pinchAccumPx = 0;

  private visible = false;
  private skipOnly = false;
  private lastLabel = '';

  private readonly onBlurBound: () => void;
  private readonly onVisChangeBound: () => void;

  constructor(root: HTMLElement, callbacks: TouchControlCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = '';

    // Left movement zone: floating joystick spawns wherever the thumb lands.
    this.joyZone = document.createElement('div');
    this.joyZone.className = 'touch-joy-zone';

    this.joyBase = document.createElement('div');
    this.joyBase.className = 'touch-joy-base';

    this.joyArc = document.createElement('div');
    this.joyArc.className = 'touch-joy-arc';

    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'touch-joy-knob';

    this.joyBase.append(this.joyArc, this.joyKnob);
    this.joyZone.append(this.joyBase);

    // Right look zone: clean swipe-to-look + two-finger pinch-to-zoom.
    this.lookZone = document.createElement('div');
    this.lookZone.className = 'touch-look-zone';

    // Ergonomic right-thumb arc: contextual Interact above, Sprint + Jump along lower arc.
    this.actionsEl = document.createElement('div');
    this.actionsEl.className = 'touch-actions';

    this.interactBtn = document.createElement('button');
    this.interactBtn.type = 'button';
    this.interactBtn.className = 'touch-btn touch-interact';
    this.interactBtn.setAttribute('aria-label', 'Interact');
    this.interactBtn.disabled = true;
    this.interactText = document.createElement('span');
    this.interactText.className = 'touch-interact-label';
    this.interactText.textContent = 'Act';
    this.interactBtn.append(this.interactText);

    this.sprintBtn = document.createElement('button');
    this.sprintBtn.type = 'button';
    this.sprintBtn.className = 'touch-btn touch-sprint';
    this.sprintBtn.setAttribute('aria-label', 'Toggle sprint');
    this.sprintBtn.setAttribute('aria-pressed', 'false');
    this.sprintBtn.innerHTML = `${ICON_SPRINT}<span class="touch-sub-label">Run</span>`;

    this.jumpBtn = document.createElement('button');
    this.jumpBtn.type = 'button';
    this.jumpBtn.className = 'touch-btn touch-jump';
    this.jumpBtn.setAttribute('aria-label', 'Jump');
    this.jumpBtn.innerHTML = `${ICON_JUMP}<span class="touch-sub-label">Jump</span>`;

    this.actionsEl.append(this.interactBtn, this.sprintBtn, this.jumpBtn);

    // Top-right non-urgent controls: Recenter, Map, Pause.
    this.topRightEl = document.createElement('div');
    this.topRightEl.className = 'touch-top-right';

    this.recenterBtn = document.createElement('button');
    this.recenterBtn.type = 'button';
    this.recenterBtn.className = 'touch-chip touch-chip-icon';
    this.recenterBtn.setAttribute('aria-label', 'Recenter camera');
    this.recenterBtn.innerHTML = ICON_RECENTER;

    this.mapBtn = document.createElement('button');
    this.mapBtn.type = 'button';
    this.mapBtn.className = 'touch-chip';
    this.mapBtn.setAttribute('aria-label', 'Map');
    this.mapBtn.innerHTML = `${ICON_MAP}<span>Map</span>`;

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'touch-chip';
    this.pauseBtn.setAttribute('aria-label', 'Pause');
    this.pauseBtn.innerHTML = `${ICON_PAUSE}<span>Pause</span>`;

    this.topRightEl.append(this.recenterBtn, this.mapBtn, this.pauseBtn);

    // Event-camera Skip button (shown alone while showcase camera runs on mobile).
    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'touch-skip-btn hidden';
    this.skipBtn.setAttribute('aria-label', 'Skip scene');
    this.skipBtn.textContent = 'Skip';

    this.root.append(this.joyZone, this.lookZone, this.actionsEl, this.topRightEl, this.skipBtn);

    this.onBlurBound = () => {
      this.resetAllInputs();
    };
    this.onVisChangeBound = () => {
      if (document.hidden) {
        this.resetAllInputs();
      }
    };
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisChangeBound);
    this.bindEvents();
  }

  get moveState(): { moveX: number; moveY: number; run: boolean } {
    const moving = Math.hypot(this.moveX, this.moveY) > 0.05;
    return {
      moveX: this.moveX,
      moveY: this.moveY,
      run: moving && this.sprintLocked,
    };
  }

  setVisible(visible: boolean, skipOnly = false): void {
    const changed = visible !== this.visible || skipOnly !== this.skipOnly;
    this.visible = visible;
    this.skipOnly = skipOnly;
    this.root.classList.toggle('hidden', !visible);

    const showPlayControls = visible && !skipOnly;
    this.joyZone.classList.toggle('hidden', !showPlayControls);
    this.lookZone.classList.toggle('hidden', !showPlayControls);
    this.actionsEl.classList.toggle('hidden', !showPlayControls);
    this.topRightEl.classList.toggle('hidden', !showPlayControls);
    this.skipBtn.classList.toggle('hidden', !(visible && skipOnly));

    if (changed && !showPlayControls) {
      this.resetAllInputs();
    }
  }

  setInteractTarget(label: string | null): void {
    const available = Boolean(label);
    this.interactBtn.classList.toggle('active', available);
    this.interactBtn.disabled = !available;
    if (label && label !== this.lastLabel) {
      this.lastLabel = label;
      const short = compactInteractLabel(label);
      this.interactText.textContent = short;
      this.interactBtn.setAttribute('aria-label', label);
    } else if (!label && this.lastLabel !== '') {
      this.lastLabel = '';
      this.interactText.textContent = 'Act';
      this.interactBtn.setAttribute('aria-label', 'Interact');
    }
  }

  /** Applies subtle velocity damping after a quick camera flick. Called once per render frame. */
  update(dt: number): void {
    if (!this.visible || this.skipOnly || this.lookPointers.size > 0) return;
    if (Math.abs(this.lookVelX) < 0.3 && Math.abs(this.lookVelY) < 0.3) {
      this.lookVelX = 0;
      this.lookVelY = 0;
      return;
    }
    this.callbacks.onLookDelta(this.lookVelX * dt, this.lookVelY * dt);
    const damp = Math.exp(-INERTIA_DECAY * dt);
    this.lookVelX *= damp;
    this.lookVelY *= damp;
  }

  resetAllInputs(): void {
    this.resetJoystick();
    this.lookPointers.clear();
    this.primaryLookId = null;
    this.pinchBaseDist = null;
    this.pinchAccumPx = 0;
    this.lookVelX = 0;
    this.lookVelY = 0;
  }

  private resetJoystick(): void {
    this.joyPointerId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.joyBase.classList.remove('active', 'sprinting');
    // Return smoothly to CSS resting anchor position.
    this.joyBase.style.left = '';
    this.joyBase.style.top = '';
    this.joyBase.style.bottom = '';
    this.joyBase.style.transform = '';
    this.joyArc.style.opacity = '0';
    this.joyKnob.style.transform = 'translate(-50%, -50%)';
  }

  private placeJoyBaseAt(clientX: number, clientY: number): void {
    const zoneRect = this.joyZone.getBoundingClientRect();
    const half = this.joyBase.offsetWidth * 0.5 || 58;
    const minX = half + 8;
    const maxX = Math.max(minX, zoneRect.width - half - 8);
    const minY = half + 8;
    const maxY = Math.max(minY, zoneRect.height - half - 8);
    const localX = Math.max(minX, Math.min(maxX, clientX - zoneRect.left));
    const localY = Math.max(minY, Math.min(maxY, clientY - zoneRect.top));
    this.joyOriginX = zoneRect.left + localX;
    this.joyOriginY = zoneRect.top + localY;
    this.joyBase.style.left = `${localX}px`;
    this.joyBase.style.top = `${localY}px`;
    this.joyBase.style.bottom = 'auto';
    this.joyBase.style.transform = 'translate(-50%, -50%)';
  }

  private updateJoystick(clientX: number, clientY: number): void {
    let dx = clientX - this.joyOriginX;
    let dy = clientY - this.joyOriginY;
    let dist = Math.hypot(dx, dy);

    // Thumb-follow: slide anchor subtly behind thumb when over-dragging far past the ring.
    const followThreshold = MAX_JOY_RADIUS * JOY_FOLLOW_SLACK;
    if (dist > followThreshold) {
      const pull = dist - followThreshold;
      const nx = dx / dist;
      const ny = dy / dist;
      this.placeJoyBaseAt(this.joyOriginX + nx * pull, this.joyOriginY + ny * pull);
      dx = clientX - this.joyOriginX;
      dy = clientY - this.joyOriginY;
      dist = Math.hypot(dx, dy);
    }

    const clamped = Math.min(dist, MAX_JOY_RADIUS);
    const nx = dist > 1e-4 ? dx / dist : 0;
    const ny = dist > 1e-4 ? dy / dist : 0;
    const mag = clamped / MAX_JOY_RADIUS;

    if (mag < JOY_DEADZONE) {
      this.moveX = 0;
      this.moveY = 0;
      this.joyArc.style.opacity = '0';
    } else {
      const scaled = (mag - JOY_DEADZONE) / (1 - JOY_DEADZONE);
      // Gentle power curve gives precise slow walking near center while keeping full rim responsive.
      const curved = Math.pow(scaled, 1.28);
      this.moveX = nx * curved;
      this.moveY = -ny * curved;

      const angleDeg = (Math.atan2(ny, nx) * 180) / Math.PI + 90;
      this.joyArc.style.opacity = String(0.35 + scaled * 0.65);
      this.joyArc.style.transform = `rotate(${angleDeg}deg)`;
    }

    this.joyBase.classList.toggle('sprinting', this.sprintLocked && mag >= JOY_DEADZONE);
    this.joyKnob.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
  }

  private getPinchDistance(): number | null {
    if (this.lookPointers.size < 2) return null;
    const iter = this.lookPointers.values();
    const a = iter.next().value;
    const b = iter.next().value;
    if (!a || !b) return null;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private bindEvents(): void {
    // Dynamic floating joystick bound across the entire left thumb zone.
    this.joyZone.addEventListener('pointerdown', (event) => {
      if (!this.visible || this.skipOnly || this.joyPointerId !== null) return;
      event.preventDefault();
      this.joyPointerId = event.pointerId;
      safeCapturePointer(this.joyZone, event.pointerId);
      this.placeJoyBaseAt(event.clientX, event.clientY);
      this.joyBase.classList.add('active');
      this.updateJoystick(event.clientX, event.clientY);
    });
    this.joyZone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.joyPointerId) return;
      event.preventDefault();
      this.updateJoystick(event.clientX, event.clientY);
    });
    const endJoy = (event: PointerEvent): void => {
      if (event.pointerId !== this.joyPointerId) return;
      this.resetJoystick();
    };
    this.joyZone.addEventListener('pointerup', endJoy);
    this.joyZone.addEventListener('pointercancel', endJoy);
    // Prevent iOS Safari / Android WebView elastic scrolling while dragging joystick.
    this.joyZone.addEventListener(
      'touchmove',
      (event) => {
        if (this.visible && !this.skipOnly) event.preventDefault();
      },
      { passive: false },
    );

    // Right swipe-to-look + two-finger pinch-to-zoom.
    this.lookZone.addEventListener('pointerdown', (event) => {
      if (!this.visible || this.skipOnly) return;
      event.preventDefault();
      safeCapturePointer(this.lookZone, event.pointerId);
      this.lookPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.lookVelX = 0;
      this.lookVelY = 0;
      if (this.lookPointers.size === 1) {
        this.primaryLookId = event.pointerId;
        this.lastLookTime = performance.now();
      } else if (this.lookPointers.size === 2) {
        this.pinchBaseDist = this.getPinchDistance();
        this.pinchAccumPx = 0;
      }
    });
    this.lookZone.addEventListener('pointermove', (event) => {
      const prev = this.lookPointers.get(event.pointerId);
      if (!prev) return;
      event.preventDefault();
      const dx = event.clientX - prev.x;
      const dy = event.clientY - prev.y;
      prev.x = event.clientX;
      prev.y = event.clientY;

      if (this.lookPointers.size >= 2) {
        const dist = this.getPinchDistance();
        if (dist !== null && this.pinchBaseDist !== null) {
          this.pinchAccumPx += dist - this.pinchBaseDist;
          this.pinchBaseDist = dist;
          if (Math.abs(this.pinchAccumPx) >= PINCH_ZOOM_STEP_PX) {
            const steps = Math.trunc(this.pinchAccumPx / PINCH_ZOOM_STEP_PX);
            this.pinchAccumPx -= steps * PINCH_ZOOM_STEP_PX;
            // Pinching outward (positive delta) zooms in (negative zoomDelta).
            this.callbacks.onZoomDelta(-steps);
          }
        }
        return;
      }

      if (event.pointerId !== this.primaryLookId) return;
      const scaledX = dx * LOOK_SENS_X;
      const scaledY = dy * LOOK_SENS_Y;
      this.callbacks.onLookDelta(scaledX, scaledY);

      const now = performance.now();
      const dtSec = Math.max(0.008, (now - this.lastLookTime) / 1000);
      this.lastLookTime = now;
      const instX = Math.max(-900, Math.min(900, scaledX / dtSec));
      const instY = Math.max(-600, Math.min(600, scaledY / dtSec));
      this.lookVelX = this.lookVelX * 0.45 + instX * 0.55;
      this.lookVelY = this.lookVelY * 0.45 + instY * 0.55;
    });
    const endLook = (event: PointerEvent): void => {
      if (!this.lookPointers.has(event.pointerId)) return;
      this.lookPointers.delete(event.pointerId);
      if (this.lookPointers.size < 2) {
        this.pinchBaseDist = null;
        this.pinchAccumPx = 0;
      }
      if (event.pointerId === this.primaryLookId) {
        const nextEntry = this.lookPointers.keys().next();
        this.primaryLookId = nextEntry.done ? null : nextEntry.value;
        if (this.primaryLookId === null && performance.now() - this.lastLookTime > 90) {
          this.lookVelX = 0;
          this.lookVelY = 0;
        }
      }
    };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);
    // Prevent iOS Safari / Android WebView pinch-zoom or bounce while looking around.
    this.lookZone.addEventListener(
      'touchmove',
      (event) => {
        if (this.visible && !this.skipOnly) event.preventDefault();
      },
      { passive: false },
    );

    this.jumpBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      vibrate(10);
      this.jumpBtn.classList.add('pressed');
      this.callbacks.onJump();
    });
    const releaseJump = (): void => {
      this.jumpBtn.classList.remove('pressed');
    };
    this.jumpBtn.addEventListener('pointerup', releaseJump);
    this.jumpBtn.addEventListener('pointercancel', releaseJump);
    this.jumpBtn.addEventListener('pointerleave', releaseJump);

    this.sprintBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.sprintLocked = !this.sprintLocked;
      this.sprintBtn.classList.toggle('active', this.sprintLocked);
      this.sprintBtn.setAttribute('aria-pressed', String(this.sprintLocked));
      const moving = Math.hypot(this.moveX, this.moveY) > 0.05;
      this.joyBase.classList.toggle('sprinting', this.sprintLocked && moving);
      vibrate(8);
    });

    this.interactBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.interactBtn.disabled) {
        vibrate(12);
        this.interactBtn.classList.add('pressed');
        this.callbacks.onInteract();
      }
    });
    const releaseInteract = (): void => {
      this.interactBtn.classList.remove('pressed');
    };
    this.interactBtn.addEventListener('pointerup', releaseInteract);
    this.interactBtn.addEventListener('pointercancel', releaseInteract);
    this.interactBtn.addEventListener('pointerleave', releaseInteract);

    this.recenterBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      vibrate(6);
      this.callbacks.onRecenterCamera();
    });
    this.mapBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      vibrate(6);
      this.callbacks.onToggleMap();
    });
    this.pauseBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      vibrate(6);
      this.callbacks.onTogglePause();
    });
    this.skipBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      vibrate(6);
      this.callbacks.onSkipEvent();
    });
  }

  dispose(): void {
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisChangeBound);
    this.root.innerHTML = '';
  }
}
