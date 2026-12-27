import type { EventBus } from '../core/EventBus';
import type { FreeCamInputSnapshot, InputEventMap, InputSnapshot } from './actions';

const MOVE_FORWARD_KEYS = new Set(['KeyW', 'ArrowUp']);
const MOVE_BACKWARD_KEYS = new Set(['KeyS', 'ArrowDown']);
const MOVE_LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const MOVE_RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const MOVE_UP_KEYS = new Set(['Space', 'KeyE']);
const MOVE_DOWN_KEYS = new Set(['KeyQ', 'KeyC']);
const RUN_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const JUMP_KEYS = new Set(['Space']);
const DEBUG_TOGGLE_KEYS = new Set(['Backquote']);
const MAP_TOGGLE_KEYS = new Set(['KeyM']);
const FREE_CAM_TOGGLE_KEYS = new Set(['KeyF']);
const INTERACT_KEYS = new Set(['KeyE']);
const DIALOGUE_ADVANCE_KEYS = new Set(['KeyE', 'Space', 'Enter']);
const TELEPORT_KEYS: Record<string, number> = {
  Digit1: 1,
  Digit2: 2,
  Digit3: 3,
  Digit4: 4,
  Digit5: 5,
  Digit6: 6,
};

const PREVENT_DEFAULT_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Backquote',
]);

/**
 * Translates raw DOM keyboard, mouse, wheel, and pointer-lock events into
 * semantic gameplay actions and queued edge-triggered deltas.
 */
export class InputManager {
  private readonly targetElement: HTMLElement;
  private readonly events: EventBus<InputEventMap>;

  private readonly heldKeys = new Set<string>();
  private jumpQueued = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private zoomDelta = 0;
  private pointerLocked = false;
  private mouseDragging = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private freeCamLookEnabled = false;
  private dialogueMode = false;
  private devMode = false;
  private devTapTimes: number[] = [];
  private active = true;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchRun = false;

  /** Tracks mouse drag fallback if pointer lock is blocked in a test environment. */
  private readonly onKeyDownBound: (event: KeyboardEvent) => void;
  private readonly onKeyUpBound: (event: KeyboardEvent) => void;
  private readonly onMouseDownBound: (event: MouseEvent) => void;
  private readonly onMouseUpBound: () => void;
  private readonly onMouseMoveBound: (event: MouseEvent) => void;
  private readonly onWheelBound: (event: WheelEvent) => void;
  private readonly onPointerLockChangeBound: () => void;
  private readonly onPointerLockErrorBound: () => void;
  private readonly onWindowBlurBound: () => void;
  private readonly onVisibilityChangeBound: () => void;

  constructor(targetElement: HTMLElement, events: EventBus<InputEventMap>) {
    this.targetElement = targetElement;
    this.events = events;

    this.onKeyDownBound = (event) => {
      this.handleKeyDown(event);
    };
    this.onKeyUpBound = (event) => {
      this.handleKeyUp(event);
    };
    this.onMouseDownBound = (event) => {
      if (event.button !== 0) return;
      this.mouseDragging = true;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
    };
    this.onMouseUpBound = () => {
      this.mouseDragging = false;
    };
    this.onMouseMoveBound = (event) => {
      this.handleMouseMove(event);
    };
    this.onWheelBound = (event) => {
      this.handleWheel(event);
    };
    this.onPointerLockChangeBound = () => {
      this.handlePointerLockChange();
    };
    this.onPointerLockErrorBound = () => {
      this.mouseDragging = false;
      this.pointerLocked = document.pointerLockElement === this.targetElement;
    };
    this.onWindowBlurBound = () => {
      this.clearHeldKeys();
      this.mouseDragging = false;
    };
    this.onVisibilityChangeBound = () => {
      if (document.hidden) {
        this.clearHeldKeys();
        this.mouseDragging = false;
      }
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    this.targetElement.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    this.targetElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.addEventListener('pointerlockerror', this.onPointerLockErrorBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
  }

  get isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  setFreeCamLookEnabled(enabled: boolean): void {
    this.freeCamLookEnabled = enabled;
    if (!enabled) this.mouseDragging = false;
  }

  setDialogueMode(enabled: boolean): void {
    this.dialogueMode = enabled;
    if (enabled) {
      this.clearHeldKeys();
      this.jumpQueued = false;
    }
  }

  setDevMode(enabled: boolean): void {
    this.devMode = enabled;
    this.devTapTimes = [];
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.clearHeldKeys();
      this.jumpQueued = false;
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      this.zoomDelta = 0;
    }
  }

  requestPointerLock(): void {
    if (document.pointerLockElement === this.targetElement) return;
    try {
      const result: unknown = this.targetElement.requestPointerLock();
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Some headless or sandboxed browsers reject pointer lock silently.
        });
      }
    } catch {
      // Ignore pointer lock rejection; gameplay still accepts keyboard input.
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  setTouchMovement(moveX: number, moveY: number, run: boolean): void {
    this.touchMoveX = moveX;
    this.touchMoveY = moveY;
    this.touchRun = run;
  }

  queueJump(): void {
    if (!this.active || this.dialogueMode) return;
    this.jumpQueued = true;
  }

  addLookDelta(dx: number, dy: number): void {
    if (!this.active || this.dialogueMode) return;
    const maxDelta = 250;
    this.lookDeltaX += Math.max(-maxDelta, Math.min(maxDelta, dx));
    this.lookDeltaY += Math.max(-maxDelta, Math.min(maxDelta, dy));
  }

  addZoomDelta(delta: number): void {
    if (!this.active || this.dialogueMode) return;
    this.zoomDelta += Math.max(-4, Math.min(4, delta));
  }

  /** Reads continuous movement/action state and consumes edge-triggered jump press. */
  consumeFixedTickInput(): Pick<
    InputSnapshot,
    'moveX' | 'moveY' | 'run' | 'jumpHeld' | 'jumpPressed'
  > {
    if (!this.active) {
      return { moveX: 0, moveY: 0, run: false, jumpHeld: false, jumpPressed: false };
    }

    const forward = this.isAnyHeld(MOVE_FORWARD_KEYS) ? 1 : 0;
    const backward = this.isAnyHeld(MOVE_BACKWARD_KEYS) ? 1 : 0;
    const right = this.isAnyHeld(MOVE_RIGHT_KEYS) ? 1 : 0;
    const left = this.isAnyHeld(MOVE_LEFT_KEYS) ? 1 : 0;

    const jumpPressed = this.jumpQueued;
    this.jumpQueued = false;

    const keyX = right - left;
    const keyY = forward - backward;
    const useTouch =
      keyX === 0 &&
      keyY === 0 &&
      (Math.abs(this.touchMoveX) > 0.01 || Math.abs(this.touchMoveY) > 0.01);

    return {
      moveX: useTouch ? this.touchMoveX : keyX,
      moveY: useTouch ? this.touchMoveY : keyY,
      run: useTouch ? this.touchRun : this.isAnyHeld(RUN_KEYS),
      jumpHeld: this.isAnyHeld(JUMP_KEYS),
      jumpPressed,
    };
  }

  /** Reads and clears per-render-frame camera look and zoom deltas. */
  consumeCameraInput(): Pick<
    InputSnapshot,
    'lookDeltaX' | 'lookDeltaY' | 'zoomDelta' | 'pointerLocked'
  > {
    const snapshot = {
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      zoomDelta: this.zoomDelta,
      pointerLocked: this.pointerLocked,
    };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.zoomDelta = 0;
    return snapshot;
  }

  /** Reads full 3D fly-camera input (active even while paused/unlocked if Free Cam is toggled). */
  consumeFreeCamInput(): FreeCamInputSnapshot {
    const forward = this.isAnyHeld(MOVE_FORWARD_KEYS) ? 1 : 0;
    const backward = this.isAnyHeld(MOVE_BACKWARD_KEYS) ? 1 : 0;
    const right = this.isAnyHeld(MOVE_RIGHT_KEYS) ? 1 : 0;
    const left = this.isAnyHeld(MOVE_LEFT_KEYS) ? 1 : 0;
    const up = this.isAnyHeld(MOVE_UP_KEYS) ? 1 : 0;
    const down = this.isAnyHeld(MOVE_DOWN_KEYS) ? 1 : 0;
    const snapshot: FreeCamInputSnapshot = {
      moveX: right - left,
      moveY: forward - backward,
      moveUp: up - down,
      fast: this.isAnyHeld(RUN_KEYS),
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      zoomDelta: this.zoomDelta,
    };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.zoomDelta = 0;
    return snapshot;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.targetElement.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    this.targetElement.removeEventListener('wheel', this.onWheelBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.removeEventListener('pointerlockerror', this.onPointerLockErrorBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    this.clearHeldKeys();
  }

  private clearHeldKeys(): void {
    this.heldKeys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchRun = false;
  }

  private isAnyHeld(keys: Set<string>): boolean {
    for (const code of keys) {
      if (this.heldKeys.has(code)) return true;
    }
    return false;
  }

  private isTypingInFormField(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  private handleKeyDown(event: KeyboardEvent): void {
    // Secret developer-mode triggers (hidden from players):
    // 1) Triple-press backquote (`) within 1.2 s (works on every keyboard with zero OS conflicts).
    // 2) Secondary shortcut: Ctrl + Shift + Alt + D.
    if (
      event.ctrlKey &&
      event.shiftKey &&
      event.altKey &&
      (event.code === 'KeyD' || event.key.toLowerCase() === 'd') &&
      !event.repeat
    ) {
      event.preventDefault();
      this.events.emit('toggleDevMode', undefined);
      return;
    }

    if (event.code === 'Escape' && !event.repeat && !this.dialogueMode) {
      event.preventDefault();
      this.events.emit('togglePause', undefined);
      return;
    }

    if (DEBUG_TOGGLE_KEYS.has(event.code) && !this.isTypingInFormField(event.target)) {
      if (!event.repeat) {
        event.preventDefault();
        if (this.devMode) {
          this.events.emit('toggleDebug', undefined);
        } else {
          const now = performance.now();
          this.devTapTimes = this.devTapTimes.filter((t) => now - t < 1200);
          this.devTapTimes.push(now);
          if (this.devTapTimes.length >= 3) {
            this.devTapTimes = [];
            this.events.emit('toggleDevMode', undefined);
          }
        }
      }
      return;
    }

    if (this.isTypingInFormField(event.target)) {
      return;
    }

    if (this.dialogueMode) {
      if (event.repeat) return;
      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        this.events.emit('dialogueNav', -1);
        return;
      }
      if (event.code === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        this.events.emit('dialogueNav', 1);
        return;
      }
      if (event.code === 'Digit1' || event.code === 'Digit2') {
        event.preventDefault();
        this.events.emit('dialogueChoice', event.code === 'Digit1' ? 0 : 1);
        return;
      }
      if (DIALOGUE_ADVANCE_KEYS.has(event.code)) {
        event.preventDefault();
        this.events.emit('dialogueAdvance', undefined);
      }
      return;
    }

    if (MAP_TOGGLE_KEYS.has(event.code) && !event.repeat) {
      event.preventDefault();
      this.events.emit('toggleMap', undefined);
      return;
    }

    if (this.devMode && FREE_CAM_TOGGLE_KEYS.has(event.code) && !event.repeat) {
      event.preventDefault();
      this.events.emit('toggleFreeCam', undefined);
      return;
    }

    if (INTERACT_KEYS.has(event.code) && !event.repeat && this.active && !this.freeCamLookEnabled) {
      event.preventDefault();
      this.events.emit('interact', undefined);
      return;
    }

    const teleportIdx = TELEPORT_KEYS[event.code];
    if (this.devMode && teleportIdx !== undefined && !event.repeat) {
      event.preventDefault();
      this.events.emit('teleportZone', teleportIdx);
      return;
    }

    if (PREVENT_DEFAULT_KEYS.has(event.code)) {
      event.preventDefault();
    }

    if (JUMP_KEYS.has(event.code) && !event.repeat && this.active) {
      this.jumpQueued = true;
    }

    this.heldKeys.add(event.code);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.heldKeys.delete(event.code);
  }

  private handleMouseMove(event: MouseEvent): void {
    const maxDelta = 250;
    if (this.pointerLocked && this.active) {
      // Guard against occasional giant jump spikes reported on pointer lock entry.
      const dx = Math.max(-maxDelta, Math.min(maxDelta, event.movementX));
      const dy = Math.max(-maxDelta, Math.min(maxDelta, event.movementY));
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
      return;
    }
    if (this.freeCamLookEnabled && this.mouseDragging) {
      const dx = Math.max(-maxDelta, Math.min(maxDelta, event.clientX - this.lastDragX));
      const dy = Math.max(-maxDelta, Math.min(maxDelta, event.clientY - this.lastDragY));
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  }

  private handleWheel(event: WheelEvent): void {
    if (!this.active && !this.freeCamLookEnabled) return;
    event.preventDefault();
    const normalized = Math.sign(event.deltaY);
    if (normalized !== 0) {
      this.zoomDelta += normalized;
    }
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.targetElement;
    this.mouseDragging = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.events.emit('pointerLockChanged', this.pointerLocked);
  }
}
