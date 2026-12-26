import { describe, expect, it } from 'vitest';
import {
  BOARDWALK_POINTS,
  DEEP_WATER_RESPAWN_Y,
  ISLAND_BOUNDARY_WALLS,
  ISLAND_LAMPS,
  ISLAND_SHORTCUT_GATES,
  ISLAND_ZONES,
  sampleIslandHeight,
  type ShortcutId,
  type ZoneId,
} from '../../src/world/islandLayout';
import { IslandState } from '../../src/world/IslandState';

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function isBlockedByWall(x: number, z: number, halfPad: number): boolean {
  for (const wall of ISLAND_BOUNDARY_WALLS) {
    const r = wall.thickness * 0.5 + halfPad;
    for (let i = 0; i < wall.points.length - 1; i += 1) {
      const a = wall.points[i];
      const b = wall.points[i + 1];
      if (!a || !b) continue;
      if (distToSegment(x, z, a[0], a[1], b[0], b[1]) <= r) return true;
    }
  }
  return false;
}

function isBlockedByGate(
  x: number,
  z: number,
  gate: { position: { x: number; z: number }; yawRad: number; width: number; depth: number },
): boolean {
  const dx = x - gate.position.x;
  const dz = z - gate.position.z;
  const c = Math.cos(gate.yawRad);
  const s = Math.sin(gate.yawRad);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= gate.width * 0.5 + 0.35 && Math.abs(lz) <= gate.depth * 0.5 + 0.55;
}

function isOnBoardwalk(x: number, z: number): boolean {
  for (let i = 0; i < BOARDWALK_POINTS.length - 1; i += 1) {
    const a = BOARDWALK_POINTS[i];
    const b = BOARDWALK_POINTS[i + 1];
    if (!a || !b) continue;
    if (distToSegment(x, z, a.x, a.z, b.x, b.z) <= 1.25) return true;
  }
  return Math.hypot(x - 35, z - 4.8) <= 2.9;
}

function reachableZonesForState(state: IslandState): Set<ZoneId> {
  const half = 64;
  const size = half * 2;
  const visited = new Uint8Array(size * size);

  const isWalkable = (ix: number, iz: number): boolean => {
    const x = ix - half;
    const z = iz - half;
    if (!isOnBoardwalk(x, z) && sampleIslandHeight(x, z) < DEEP_WATER_RESPAWN_Y) return false;
    if (isBlockedByWall(x, z, 0.05)) return false;

    for (const zone of ISLAND_ZONES) {
      if (zone.barrier && !state.isBarrierOpen(zone.id) && isBlockedByGate(x, z, zone.barrier)) {
        return false;
      }
    }
    for (const gate of ISLAND_SHORTCUT_GATES) {
      if (!state.isShortcutOpen(gate.id) && isBlockedByGate(x, z, gate)) {
        return false;
      }
    }
    return true;
  };

  // Start on solid Dock approach just north of pier edge (0, 45).
  const startX = half;
  const startZ = 45 + half;
  const queue: number[] = [startX, startZ];
  visited[startZ + startX * size] = 1;

  for (let head = 0; head < queue.length; head += 2) {
    const cx = queue[head] ?? 0;
    const cz = queue[head + 1] ?? 0;
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
      const idx = nz + nx * size;
      if (visited[idx] || !isWalkable(nx, nz)) continue;
      visited[idx] = 1;
      queue.push(nx, nz);
    }
  }

  const reached = new Set<ZoneId>();
  for (const zone of ISLAND_ZONES) {
    const tx = Math.round(zone.id === 'dock' ? 0 : zone.id === 'marsh' ? 35 : zone.safePoint.x);
    const tz = Math.round(zone.id === 'dock' ? 45 : zone.id === 'marsh' ? 4.8 : zone.safePoint.z);
    for (let ox = -1; ox <= 1; ox += 1) {
      for (let oz = -1; oz <= 1; oz += 1) {
        const idx = tz + oz + half + (tx + ox + half) * size;
        if (visited[idx]) {
          reached.add(zone.id);
        }
      }
    }
  }
  return reached;
}

describe('barrier sealing & story reachability', () => {
  it('seals every locked zone continuously across all progression steps 0..6', () => {
    const expectedByStep: ZoneId[][] = [
      ['dock'],
      ['dock', 'village'],
      ['dock', 'village', 'orchard'],
      ['dock', 'village', 'orchard', 'marsh'],
      ['dock', 'village', 'orchard', 'marsh', 'chapel'],
      ['dock', 'village', 'orchard', 'marsh', 'chapel', 'lighthouse'],
      ['dock', 'village', 'orchard', 'marsh', 'chapel', 'lighthouse'],
    ];

    const state = new IslandState();
    for (let step = 0; step <= 6; step += 1) {
      expect(state.step).toBe(step);
      const reached = reachableZonesForState(state);
      const expected = expectedByStep[step] ?? [];
      expect([...reached].sort()).toEqual([...expected].sort());
      state.advanceProgression();
    }
  });

  it('prevents bypassing locked barriers via shortcut gates when shortcuts remain closed', () => {
    const closedShortcuts: ShortcutId[] = [];
    const state = new IslandState();
    state.setBarrierOpen('village', true);
    state.setLampLit('L1', true);
    state.setLampLit('L2', true);
    for (const sc of closedShortcuts) state.setShortcutOpen(sc, false);
    const reached = reachableZonesForState(state);
    expect(reached.has('chapel')).toBe(false);
    expect(reached.has('lighthouse')).toBe(false);
  });

  it('keeps all boundary walls tall enough to prevent jumping over (> 1.5 m) and clear of Great Lamps', () => {
    expect(ISLAND_BOUNDARY_WALLS.length).toBeGreaterThanOrEqual(10);
    for (const wall of ISLAND_BOUNDARY_WALLS) {
      expect(wall.height).toBeGreaterThanOrEqual(1.8);
      expect(wall.thickness).toBeGreaterThanOrEqual(1.5);
    }
    for (const lamp of ISLAND_LAMPS) {
      expect(isBlockedByWall(lamp.position.x, lamp.position.z, 2.0)).toBe(false);
    }
  });
});
