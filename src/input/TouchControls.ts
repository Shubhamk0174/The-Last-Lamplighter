export interface TouchControlCallbacks {
  onJump: () => void;
  onInteract: () => void;
  onToggleMap: () => void;
  onTogglePause: () => void;
  onLookDelta: (dx: number, dy: number) => void;
}

/**
 * Lightweight, thumb-friendly virtual controls for landscape phone play.
 * Left pad controls analog movement (pushes past 78% to run); right area drags camera;
 * contextual Interact button lights up when a target is nearby.
 */
export class TouchControls {
  readonly root: HTMLElement;
  private readonly joyBase: HTMLElement;
  private readonly joyKnob: HTMLElement;
  private readonly lookZone: HTMLElement;
  private readonly interactBtn: HTMLButtonElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly mapBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly callbacks: TouchControlCallbacks;

  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private joyRadius = 46;
  private moveX = 0;
  private moveY = 0;
  private running = false;

  private lookPointerId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  private visible = false;

  constructor(root: HTMLElement, callbacks: TouchControlCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = '';
    this.lookZone = document.createElement('div');
    this.lookZone.className = 'touch-look-zone';

    this.joyBase = document.createElement('div');
    this.joyBase.className = 'touch-joy-base';
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'touch-joy-knob';
    this.joyBase.appendChild(this.joyKnob);

    const actions = document.createElement('div');
    actions.className = 'touch-actions';

    this.interactBtn = document.createElement('button');
    this.interactBtn.type = 'button';
    this.interactBtn.className = 'touch-btn touch-interact';
    this.interactBtn.setAttribute('aria-label', 'Interact');
    this.interactBtn.textContent = 'E';

    this.jumpBtn = document.createElement('button');
    this.jumpBtn.type = 'button';
    this.jumpBtn.className = 'touch-btn touch-jump';
    this.jumpBtn.setAttribute('aria-label', 'Jump');
    this.jumpBtn.textContent = 'Jump';

    actions.append(this.interactBtn, this.jumpBtn);

    const topRight = document.createElement('div');
    topRight.className = 'touch-top-right';

    this.mapBtn = document.createElement('button');
    this.mapBtn.type = 'button';
    this.mapBtn.className = 'touch-chip';
    this.mapBtn.setAttribute('aria-label', 'Map');
    this.mapBtn.textContent = 'Map';

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'touch-chip';
    this.pauseBtn.setAttribute('aria-label', 'Pause');
    this.pauseBtn.textContent = 'Pause';

    topRight.append(this.mapBtn, this.pauseBtn);

    this.root.append(this.lookZone, this.joyBase, actions, topRight);
    this.bindEvents();
  }

  get moveState(): { moveX: number; moveY: number; run: boolean } {
    return { moveX: this.moveX, moveY: this.moveY, run: this.running };
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetJoystick();
      this.lookPointerId = null;
    }
  }

  setInteractAvailable(available: boolean): void {
    this.interactBtn.classList.toggle('active', available);
    this.interactBtn.disabled = !available;
  }

  private resetJoystick(): void {
    this.joyPointerId = null;
    this.moveX = 0;
    this.moveY = 0;
    this.running = false;
    this.joyKnob.style.transform = 'translate(-50%, -50%)';
    this.joyBase.classList.remove('active');
  }

  private updateJoystick(clientX: number, clientY: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const maxR = this.joyRadius;
    const clamped = Math.min(dist, maxR);
    const nx = dist > 1e-4 ? dx / dist : 0;
    const ny = dist > 1e-4 ? dy / dist : 0;
    const mag = clamped / maxR;

    const deadzone = 0.14;
    if (mag < deadzone) {
      this.moveX = 0;
      this.moveY = 0;
      this.running = false;
    } else {
      const scaled = (mag - deadzone) / (1 - deadzone);
      this.moveX = nx * scaled;
      // Screen +Y is down; game moveY +1 is forward.
      this.moveY = -ny * scaled;
      this.running = mag > 0.78;
    }

    this.joyKnob.style.transform = `translate(calc(-50% + ${nx * clamped}px), calc(-50% + ${ny * clamped}px))`;
  }

  private bindEvents(): void {
    this.joyBase.addEventListener('pointerdown', (event) => {
      if (!this.visible || this.joyPointerId !== null) return;
      event.preventDefault();
      this.joyPointerId = event.pointerId;
      this.joyBase.setPointerCapture(event.pointerId);
      const rect = this.joyBase.getBoundingClientRect();
      this.joyCenterX = rect.left + rect.width * 0.5;
      this.joyCenterY = rect.top + rect.height * 0.5;
      this.joyRadius = Math.max(36, rect.width * 0.42);
      this.joyBase.classList.add('active');
      this.updateJoystick(event.clientX, event.clientY);
    });
    this.joyBase.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.joyPointerId) return;
      event.preventDefault();
      this.updateJoystick(event.clientX, event.clientY);
    });
    const endJoy = (event: PointerEvent): void => {
      if (event.pointerId !== this.joyPointerId) return;
      this.resetJoystick();
    };
    this.joyBase.addEventListener('pointerup', endJoy);
    this.joyBase.addEventListener('pointercancel', endJoy);

    this.lookZone.addEventListener('pointerdown', (event) => {
      if (!this.visible || this.lookPointerId !== null) return;
      event.preventDefault();
      this.lookPointerId = event.pointerId;
      this.lookZone.setPointerCapture(event.pointerId);
      this.lastLookX = event.clientX;
      this.lastLookY = event.clientY;
    });
    this.lookZone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.lookPointerId) return;
      event.preventDefault();
      const dx = event.clientX - this.lastLookX;
      const dy = event.clientY - this.lastLookY;
      this.lastLookX = event.clientX;
      this.lastLookY = event.clientY;
      // Slight touch sensitivity multiplier for comfortable thumb camera sweeps.
      this.callbacks.onLookDelta(dx * 1.45, dy * 1.2);
    });
    const endLook = (event: PointerEvent): void => {
      if (event.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    this.lookZone.addEventListener('pointerup', endLook);
    this.lookZone.addEventListener('pointercancel', endLook);

    this.jumpBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.callbacks.onJump();
    });
    this.interactBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.interactBtn.disabled) {
        this.callbacks.onInteract();
      }
    });
    this.mapBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.callbacks.onToggleMap();
    });
    this.pauseBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.callbacks.onTogglePause();
    });
  }

  dispose(): void {
    this.root.innerHTML = '';
  }
}
