/**
 * High-level semantic input state consumed by gameplay systems.
 * Gameplay never inspects raw keyboard codes directly.
 */
export interface InputSnapshot {
  /** Normalized-or-clamped movement X (-1 left, +1 right). */
  moveX: number;
  /** Normalized-or-clamped movement Y (-1 back, +1 forward). */
  moveY: number;
  /** Continuous run modifier (Shift held). */
  run: boolean;
  /** Continuous jump hold state. */
  jumpHeld: boolean;
  /** Edge-triggered jump press queued since the previous fixed tick. */
  jumpPressed: boolean;
  /** Accumulated mouse look delta X (pixels) since previous frame. */
  lookDeltaX: number;
  /** Accumulated mouse look delta Y (pixels) since previous frame. */
  lookDeltaY: number;
  /** Accumulated wheel zoom steps since previous frame (positive zooms out). */
  zoomDelta: number;
  /** Whether pointer lock is currently active for mouse orbit. */
  pointerLocked: boolean;
}

export interface FreeCamInputSnapshot {
  moveX: number;
  moveY: number;
  moveUp: number;
  fast: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  zoomDelta: number;
}

export interface InputEventMap {
  toggleDevMode: undefined;
  toggleDebug: undefined;
  toggleMap: undefined;
  toggleFreeCam: undefined;
  togglePause: undefined;
  interact: undefined;
  dialogueAdvance: undefined;
  dialogueChoice: number;
  dialogueNav: number;
  teleportZone: number;
  pointerLockChanged: boolean;
  userPlayRequested: undefined;
}
