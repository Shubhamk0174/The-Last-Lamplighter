import { describe, expect, it } from 'vitest';
import { IslandState } from '../../src/world/IslandState';

describe('IslandState', () => {
  it('starts with only zone 1 (dock) open and all lamps/shortcuts locked', () => {
    const state = new IslandState();
    expect(state.isBarrierOpen('dock')).toBe(true);
    expect(state.isBarrierOpen('village')).toBe(false);
    expect(state.isBarrierOpen('orchard')).toBe(false);
    expect(state.isBarrierOpen('marsh')).toBe(false);
    expect(state.isBarrierOpen('chapel')).toBe(false);
    expect(state.isBarrierOpen('lighthouse')).toBe(false);
    expect(state.isShortcutOpen('S1')).toBe(false);
    expect(state.isShortcutOpen('S2')).toBe(false);
    expect(state.getSnapshot().litLamps).toEqual([]);
  });

  it('unlocks barriers and shortcuts in strict order via advanceProgression', () => {
    const state = new IslandState();

    // 0 -> 1: open Village (B2)
    state.advanceProgression();
    expect(state.isBarrierOpen('village')).toBe(true);
    expect(state.isLampLit('L1')).toBe(false);

    // 1 -> 2: light L1, open Orchard (B3)
    state.advanceProgression();
    expect(state.isLampLit('L1')).toBe(true);
    expect(state.isBarrierOpen('orchard')).toBe(true);

    // 2 -> 3: light L2, open Marsh (B4)
    state.advanceProgression();
    expect(state.isLampLit('L2')).toBe(true);
    expect(state.isBarrierOpen('marsh')).toBe(true);
    expect(state.isShortcutOpen('S1')).toBe(false);

    // 3 -> 4: light L3, open Chapel (B5) + Shortcut S1
    state.advanceProgression();
    expect(state.isLampLit('L3')).toBe(true);
    expect(state.isBarrierOpen('chapel')).toBe(true);
    expect(state.isShortcutOpen('S1')).toBe(true);
    expect(state.isShortcutOpen('S2')).toBe(false);

    // 4 -> 5: light L4, open Lighthouse (B6) + Shortcut S2
    state.advanceProgression();
    expect(state.isLampLit('L4')).toBe(true);
    expect(state.isBarrierOpen('lighthouse')).toBe(true);
    expect(state.isShortcutOpen('S2')).toBe(true);

    // 5 -> 6: light L5
    state.advanceProgression();
    expect(state.isLampLit('L5')).toBe(true);
    expect(state.step).toBe(6);
  });

  it('detects zone transitions and tracks safe respawn points per zone', () => {
    const state = new IslandState();

    const fallbackSafe = state.getActiveSafePoint();
    expect(fallbackSafe.z).toBeGreaterThan(45);

    const dock = state.updatePlayerZone(0, 50);
    expect(dock?.id).toBe('dock');
    // Same zone should return null (no duplicate banner trigger).
    expect(state.updatePlayerZone(0, 49)).toBeNull();

    const village = state.updatePlayerZone(0, 25);
    expect(village?.id).toBe('village');
    expect(state.getActiveSafePoint().z).toBeCloseTo(27.5, 1);

    const lh = state.updatePlayerZone(-5, -45);
    expect(lh?.id).toBe('lighthouse');
    expect(state.getActiveSafePoint().y).toBeGreaterThan(11.5);
  });

  it('supports unlockAll and resetProgression cleanly', () => {
    const state = new IslandState();
    state.unlockAll();
    expect(state.getSnapshot().litLamps).toHaveLength(5);
    expect(state.isShortcutOpen('S1')).toBe(true);
    expect(state.isShortcutOpen('S2')).toBe(true);

    state.resetProgression();
    expect(state.step).toBe(0);
    expect(state.getSnapshot().litLamps).toEqual([]);
    expect(state.isBarrierOpen('dock')).toBe(true);
    expect(state.isBarrierOpen('village')).toBe(false);
    expect(state.isShortcutOpen('S1')).toBe(false);
  });
});
