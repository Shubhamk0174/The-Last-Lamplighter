import {
  ISLAND_SHORTCUT_GATES,
  ISLAND_ZONES,
  type LampId,
  type ShortcutId,
  type ZoneDef,
  type ZoneId,
} from './islandLayout';

const LAMP_ORDER: LampId[] = ['L1', 'L2', 'L3', 'L4', 'L5'];

/**
 * Ordered zone barrier progression:
 * - Step 0 (start): Zone 1 (Dock) open; fog barriers B2..B6 active.
 * - Step 1: Open B2 (Village Square).
 * - Step 2: Light L1 → open B3 (Orchard & Windmill).
 * - Step 3: Light L2 → open B4 (Marsh).
 * - Step 4: Light L3 → open B5 (Chapel Ruins) + Shortcut S1.
 * - Step 5: Light L4 → open B6 (Lighthouse Hill) + Shortcut S2.
 * - Step 6: Light L5 (Island restored).
 */
export interface IslandStateSnapshot {
  currentZone: ZoneDef | null;
  litLamps: LampId[];
  openBarriers: ZoneId[];
  openShortcuts: ShortcutId[];
  progressionStep: number;
}

export class IslandState {
  private readonly litLamps = new Set<LampId>();
  private readonly openBarriers = new Set<ZoneId>(['dock']);
  private readonly openShortcuts = new Set<ShortcutId>();
  private currentZone: ZoneDef | null = null;
  private progressionStep = 0;

  get activeZone(): ZoneDef | null {
    return this.currentZone;
  }

  get step(): number {
    return this.progressionStep;
  }

  isLampLit(lampId: LampId): boolean {
    return this.litLamps.has(lampId);
  }

  isBarrierOpen(zoneId: ZoneId): boolean {
    return this.openBarriers.has(zoneId);
  }

  isShortcutOpen(shortcutId: ShortcutId): boolean {
    return this.openShortcuts.has(shortcutId);
  }

  setLampLit(lampId: LampId, lit: boolean): void {
    if (lit) {
      this.litLamps.add(lampId);
      // Automatically open next zone barrier and matching shortcut gates.
      const nextZoneByLamp: Partial<Record<LampId, ZoneId>> = {
        L1: 'orchard',
        L2: 'marsh',
        L3: 'chapel',
        L4: 'lighthouse',
      };
      const nextZone = nextZoneByLamp[lampId];
      if (nextZone) {
        this.openBarriers.add(nextZone);
      }
      // Lighting a lamp also ensures its own zone is open.
      const ownZone = ISLAND_ZONES.find((z) => z.lampId === lampId);
      if (ownZone) {
        this.openBarriers.add(ownZone.id);
      }
      for (const gate of ISLAND_SHORTCUT_GATES) {
        if (gate.unlocksWithLamp === lampId) {
          this.openShortcuts.add(gate.id);
        }
      }
    } else {
      this.litLamps.delete(lampId);
      for (const gate of ISLAND_SHORTCUT_GATES) {
        if (gate.unlocksWithLamp === lampId) {
          this.openShortcuts.delete(gate.id);
        }
      }
    }
    this.syncProgressionStep();
  }

  setBarrierOpen(zoneId: ZoneId, open: boolean): void {
    if (zoneId === 'dock') return; // Zone 1 is always open.
    if (open) {
      this.openBarriers.add(zoneId);
    } else {
      this.openBarriers.delete(zoneId);
    }
    this.syncProgressionStep();
  }

  setShortcutOpen(shortcutId: ShortcutId, open: boolean): void {
    if (open) {
      this.openShortcuts.add(shortcutId);
    } else {
      this.openShortcuts.delete(shortcutId);
    }
  }

  /**
   * Advances chapter progression by one ordered step (0..6):
   * 0->1 opens Village (B2), 1->2 lights L1 + opens B3, ..., 5->6 lights L5.
   */
  advanceProgression(): void {
    switch (this.progressionStep) {
      case 0:
        this.openBarriers.add('village');
        this.progressionStep = 1;
        break;
      case 1:
        this.setLampLit('L1', true);
        this.progressionStep = 2;
        break;
      case 2:
        this.setLampLit('L2', true);
        this.progressionStep = 3;
        break;
      case 3:
        this.setLampLit('L3', true);
        this.progressionStep = 4;
        break;
      case 4:
        this.setLampLit('L4', true);
        this.progressionStep = 5;
        break;
      case 5:
        this.setLampLit('L5', true);
        this.progressionStep = 6;
        break;
      default:
        break;
    }
  }

  unlockAll(): void {
    for (const zone of ISLAND_ZONES) {
      this.openBarriers.add(zone.id);
    }
    for (const lamp of LAMP_ORDER) {
      this.litLamps.add(lamp);
    }
    for (const gate of ISLAND_SHORTCUT_GATES) {
      this.openShortcuts.add(gate.id);
    }
    this.progressionStep = 6;
  }

  resetProgression(): void {
    this.litLamps.clear();
    this.openBarriers.clear();
    this.openBarriers.add('dock');
    this.openShortcuts.clear();
    this.progressionStep = 0;
  }

  /**
   * Evaluates which zone trigger contains (x, z). Returns the entered ZoneDef
   * only when transitioning into a new zone (null if unchanged or outside zones).
   */
  updatePlayerZone(x: number, z: number): ZoneDef | null {
    let best: ZoneDef | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const zone of ISLAND_ZONES) {
      const dist = Math.hypot(x - zone.center.x, z - zone.center.z);
      if (dist <= zone.triggerRadius && dist < bestDist) {
        best = zone;
        bestDist = dist;
      }
    }

    if (best && best.id !== this.currentZone?.id) {
      this.currentZone = best;
      return best;
    }

    return null;
  }

  /**
   * Returns the canonical safe respawn point for the current zone (or Dock fallback).
   */
  getActiveSafePoint(): { x: number; y: number; z: number } {
    const zone = this.currentZone ?? ISLAND_ZONES[0];
    return zone ? { ...zone.safePoint } : { x: 0, y: 0.85, z: 52 };
  }

  getSnapshot(): IslandStateSnapshot {
    return {
      currentZone: this.currentZone,
      litLamps: LAMP_ORDER.filter((id) => this.litLamps.has(id)),
      openBarriers: ISLAND_ZONES.filter((z) => this.openBarriers.has(z.id)).map((z) => z.id),
      openShortcuts: ISLAND_SHORTCUT_GATES.filter((g) => this.openShortcuts.has(g.id)).map(
        (g) => g.id,
      ),
      progressionStep: this.progressionStep,
    };
  }

  private syncProgressionStep(): void {
    if (this.litLamps.has('L5')) this.progressionStep = 6;
    else if (this.litLamps.has('L4')) this.progressionStep = 5;
    else if (this.litLamps.has('L3')) this.progressionStep = 4;
    else if (this.litLamps.has('L2')) this.progressionStep = 3;
    else if (this.litLamps.has('L1')) this.progressionStep = 2;
    else if (this.openBarriers.has('village')) this.progressionStep = 1;
    else this.progressionStep = 0;
  }
}
