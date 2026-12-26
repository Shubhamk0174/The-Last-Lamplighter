import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CONFIG } from '../../src/config/gameConfig';
import {
  BOARDWALK_POINTS,
  buildInstancedClusters,
  computeMaxPathSlopeDeg,
  computePathLength,
  ISLAND_LAMPS,
  ISLAND_PATHS,
  ISLAND_SHORTCUT_GATES,
  ISLAND_STRUCTURES,
  ISLAND_WORLD_HALF_SIZE,
  ISLAND_ZONES,
  sampleIslandHeight,
  WATER_LEVEL_Y,
} from '../../src/world/islandLayout';

describe('islandLayout', () => {
  it('defines 6 uniquely identified zones, 5 lamps, and 2 shortcuts', () => {
    expect(ISLAND_ZONES).toHaveLength(6);
    expect(new Set(ISLAND_ZONES.map((z) => z.id)).size).toBe(6);
    expect(new Set(ISLAND_ZONES.map((z) => z.index)).size).toBe(6);

    expect(ISLAND_LAMPS).toHaveLength(5);
    expect(new Set(ISLAND_LAMPS.map((l) => l.id)).size).toBe(5);

    expect(ISLAND_SHORTCUT_GATES).toHaveLength(2);
    expect(new Set(ISLAND_SHORTCUT_GATES.map((g) => g.id)).size).toBe(2);

    expect(new Set(ISLAND_STRUCTURES.map((s) => s.id)).size).toBe(ISLAND_STRUCTURES.length);
  });

  it('keeps zones 2..6 gated by fog barriers while zone 1 (dock) is open', () => {
    const dock = ISLAND_ZONES.find((z) => z.id === 'dock');
    expect(dock?.barrier).toBeUndefined();

    for (const zone of ISLAND_ZONES) {
      if (zone.id !== 'dock') {
        expect(zone.barrier).toBeDefined();
      }
    }
  });

  it('keeps all paths at least 2 m wide and main path slopes strictly under 30 degrees', () => {
    for (const path of ISLAND_PATHS) {
      expect(path.width).toBeGreaterThanOrEqual(2.0);
      expect(path.waypoints.length).toBeGreaterThanOrEqual(2);
      const maxSlope = computeMaxPathSlopeDeg(path.waypoints);
      if (path.category === 'main' || path.category === 'loop-return') {
        expect(maxSlope).toBeLessThan(30);
      }
    }
  });

  it('matches pacing budgets at configured walk speed (dock->square 15-25 s, loop 2.5-3.5 min)', () => {
    const walkSpeed = DEFAULT_GAME_CONFIG.player.walkSpeed;
    const dockToVillage = ISLAND_PATHS.find((p) => p.id === 'dock-to-village');
    expect(dockToVillage).toBeDefined();

    // Include walking from pier tip (0, 56) to start of graded ramp (0, 45).
    const pierLength = 11;
    const dockWalkTime =
      (pierLength + computePathLength(dockToVillage?.waypoints ?? [])) / walkSpeed;
    expect(dockWalkTime).toBeGreaterThanOrEqual(15);
    expect(dockWalkTime).toBeLessThanOrEqual(25);

    const loopPaths = ISLAND_PATHS.filter(
      (p) => p.category === 'main' || p.category === 'loop-return',
    );
    let boardwalkLength = 0;
    for (let i = 0; i < BOARDWALK_POINTS.length - 1; i += 1) {
      const a = BOARDWALK_POINTS[i];
      const b = BOARDWALK_POINTS[i + 1];
      if (!a || !b) continue;
      boardwalkLength += Math.hypot(b.x - a.x, b.z - a.z);
    }
    const totalLoopLen =
      pierLength +
      boardwalkLength +
      loopPaths.reduce((sum, p) => sum + computePathLength(p.waypoints), 0);
    const loopMinutes = totalLoopLen / walkSpeed / 60;
    expect(loopMinutes).toBeGreaterThanOrEqual(2.5);
    expect(loopMinutes).toBeLessThanOrEqual(3.5);
  });

  it('keeps safe points inside island bounds and above water', () => {
    for (const zone of ISLAND_ZONES) {
      expect(Math.abs(zone.safePoint.x)).toBeLessThan(ISLAND_WORLD_HALF_SIZE);
      expect(Math.abs(zone.safePoint.z)).toBeLessThan(ISLAND_WORLD_HALF_SIZE);
      expect(zone.safePoint.y).toBeGreaterThan(WATER_LEVEL_Y + 0.5);
    }
  });

  it('generates valid finite heights with ~12 m lighthouse hill and deep surrounding ocean', () => {
    const lhHeight = sampleIslandHeight(-5, -45);
    expect(lhHeight).toBeGreaterThanOrEqual(11.5);
    expect(lhHeight).toBeLessThanOrEqual(12.5);

    const oceanHeight = sampleIslandHeight(68, 0);
    expect(oceanHeight).toBeLessThan(WATER_LEVEL_Y - 1.5);

    const clusters = buildInstancedClusters();
    expect(clusters.length).toBeGreaterThanOrEqual(5);
    for (const cluster of clusters) {
      expect(cluster.assetId.length).toBeGreaterThan(0);
      expect(cluster.instances.length).toBeGreaterThan(0);
      for (const inst of cluster.instances) {
        expect(Number.isFinite(inst.position.y)).toBe(true);
      }
    }
  });
});
