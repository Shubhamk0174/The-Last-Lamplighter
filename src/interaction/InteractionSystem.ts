import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type RAPIER from '@dimforge/rapier3d-compat';

export interface InteractableDef {
  id: string;
  label: string;
  position: { x: number; y: number; z: number };
  /** Maximum interaction radius in meters (default 3.0 m). */
  radius?: number;
  /** Optional collider handle belonging to the target itself so LOS ray hits don't self-block. */
  colliderHandle?: number;
  /** Optional target focus point when framing the dialogue camera. */
  cameraFocusHeight?: number;
  /** Return false to temporarily hide/disable this interactable. */
  isAvailable?: () => boolean;
  onInteract: () => void;
}

/**
 * Single-action (`E`) interaction system:
 * - Scores nearby available targets by distance + player facing alignment
 * - Verifies line-of-sight with a Rapier raycast so interactions never pass through walls
 * - Renders a clean floating brass-styled HTML prompt badge for the best active target
 */
export class InteractionSystem {
  private readonly promptEl: HTMLElement;
  private readonly labelEl: HTMLElement;
  private readonly interactables = new Map<string, InteractableDef>();
  private activeTarget: InteractableDef | null = null;
  private suppressed = false;

  constructor(promptEl: HTMLElement, labelEl: HTMLElement) {
    this.promptEl = promptEl;
    this.labelEl = labelEl;
    this.promptEl.classList.add('hidden');
  }

  register(def: InteractableDef): void {
    this.interactables.set(def.id, def);
  }

  unregister(id: string): void {
    this.interactables.delete(id);
    if (this.activeTarget?.id === id) {
      this.activeTarget = null;
      this.promptEl.classList.add('hidden');
    }
  }

  clear(): void {
    this.interactables.clear();
    this.activeTarget = null;
    this.promptEl.classList.add('hidden');
  }

  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) {
      this.promptEl.classList.add('hidden');
    }
  }

  get currentTarget(): InteractableDef | null {
    return this.suppressed ? null : this.activeTarget;
  }

  update(
    playerFeetPos: { x: number; y: number; z: number },
    playerYawRad: number,
    physics: PhysicsWorld,
    playerCollider: RAPIER.Collider,
  ): void {
    if (this.suppressed) {
      this.activeTarget = null;
      this.promptEl.classList.add('hidden');
      return;
    }

    // PlayerController yaw 0 faces -Z: forward = (-sin(yaw), -cos(yaw)).
    const fwdX = -Math.sin(playerYawRad);
    const fwdZ = -Math.cos(playerYawRad);
    const eyeOrigin = {
      x: playerFeetPos.x,
      y: playerFeetPos.y + 0.95,
      z: playerFeetPos.z,
    };

    let best: InteractableDef | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const def of this.interactables.values()) {
      if (def.isAvailable && !def.isAvailable()) continue;
      const radius = def.radius ?? 3.1;
      const dx = def.position.x - playerFeetPos.x;
      const dy = def.position.y - playerFeetPos.y;
      const dz = def.position.z - playerFeetPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > radius || Math.abs(dy) > 2.4) continue;

      const inv = dist > 1e-4 ? 1 / dist : 0;
      const dot = dist > 0.25 ? fwdX * (dx * inv) + fwdZ * (dz * inv) : 1;
      // Reject targets directly behind Mira when not immediately touching them.
      if (dist > 1.25 && dot < -0.15) continue;

      // Verify line-of-sight via Rapier raycast so interactions never fire through walls.
      const targetAim = {
        x: def.position.x,
        y: def.position.y + (def.cameraFocusHeight ?? 0.9),
        z: def.position.z,
      };
      const rx = targetAim.x - eyeOrigin.x;
      const ry = targetAim.y - eyeOrigin.y;
      const rz = targetAim.z - eyeOrigin.z;
      const rLen = Math.hypot(rx, ry, rz);
      if (rLen > 0.35) {
        const hit = physics.castRay(
          eyeOrigin,
          { x: rx / rLen, y: ry / rLen, z: rz / rLen },
          rLen - 0.18,
          playerCollider,
        );
        if (hit && hit.colliderHandle !== def.colliderHandle && hit.distance < rLen - 0.65) {
          continue;
        }
      }

      // Lower score is better: prioritize distance while rewarding facing alignment.
      const facingPenalty = (1 - Math.max(-1, Math.min(1, dot))) * 0.95;
      const score = dist + facingPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = def;
      }
    }

    this.activeTarget = best;
    if (best) {
      this.labelEl.textContent = best.label;
      this.promptEl.classList.remove('hidden');
    } else {
      this.promptEl.classList.add('hidden');
    }
  }

  triggerActive(): boolean {
    if (this.suppressed || !this.activeTarget) return false;
    this.activeTarget.onInteract();
    return true;
  }
}
