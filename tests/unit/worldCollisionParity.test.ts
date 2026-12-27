import { describe, expect, it } from 'vitest';
import {
  BOARDWALK_POINTS,
  buildInstancedClusters,
  ISLAND_BOUNDARY_WALLS,
  ISLAND_LAMPS,
  ISLAND_STRUCTURES,
  ISLAND_ZONES,
  sampleIslandHeight,
} from '../../src/world/islandLayout';
import { NPC_PLACEMENTS } from '../../src/world/NpcManager';

function getStruct(id: string) {
  const s = ISLAND_STRUCTURES.find((item) => item.id === id);
  if (!s) throw new Error(`Missing structure: ${id}`);
  return s;
}

describe('world layout & collision parity (Phase 2)', () => {
  it('keeps hero buildings seated on flat terrain pads with no corner overhang', () => {
    const padChecks: { id: string; halfX: number; halfZ: number; maxDrop: number }[] = [
      { id: 'lighthouse-tower', halfX: 2.8, halfZ: 2.8, maxDrop: 0.08 },
      { id: 'lighthouse-keeper-cottage', halfX: 2.4, halfZ: 2.6, maxDrop: 0.08 },
      { id: 'orchard-windmill', halfX: 3.0, halfZ: 3.0, maxDrop: 0.08 },
      { id: 'orchard-crank', halfX: 0.65, halfZ: 0.48, maxDrop: 0.08 },
      { id: 'orchard-shed', halfX: 2.6, halfZ: 2.3, maxDrop: 0.08 },
      { id: 'chapel-ruins', halfX: 4.7, halfZ: 5.5, maxDrop: 0.08 },
      { id: 'village-bakery', halfX: 2.8, halfZ: 2.8, maxDrop: 0.08 },
      { id: 'village-cottage-1', halfX: 2.75, halfZ: 2.9, maxDrop: 0.08 },
      { id: 'village-cottage-2', halfX: 2.75, halfZ: 2.9, maxDrop: 0.08 },
      { id: 'village-cottage-3', halfX: 2.75, halfZ: 2.9, maxDrop: 0.08 },
    ];

    for (const check of padChecks) {
      const s = getStruct(check.id);
      const c = Math.cos(s.yawRad);
      const sn = Math.sin(s.yawRad);
      const centerH = sampleIslandHeight(s.position.x, s.position.z);
      expect(Math.abs(centerH - s.position.y), `${check.id} center height`).toBeLessThanOrEqual(
        check.maxDrop,
      );
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lx = sx * check.halfX;
          const lz = sz * check.halfZ;
          const wx = s.position.x + lx * c + lz * sn;
          const wz = s.position.z - lx * sn + lz * c;
          const cornerH = sampleIslandHeight(wx, wz);
          expect(
            Math.abs(cornerH - s.position.y),
            `${check.id} corner (${sx},${sz}) at (${wx.toFixed(2)}, ${wz.toFixed(2)})`,
          ).toBeLessThanOrEqual(check.maxDrop);
        }
      }
    }
  });

  it('separates lighthouse tower, keeper cottage, orchard props, and NPCs with no overlaps', () => {
    const lh = getStruct('lighthouse-tower');
    const kc = getStruct('lighthouse-keeper-cottage');
    const lhToKc = Math.hypot(lh.position.x - kc.position.x, lh.position.z - kc.position.z);
    // Tower r=2.82 + cottage halfX=2.38 = 5.20 -> require > 0.6 m clear walking gap
    expect(lhToKc).toBeGreaterThanOrEqual(5.8);

    const wm = getStruct('orchard-windmill');
    const crank = getStruct('orchard-crank');
    const wmToCrank = Math.hypot(wm.position.x - crank.position.x, wm.position.z - crank.position.z);
    expect(wmToCrank).toBeGreaterThanOrEqual(3.66 + 0.3);

    const shed = getStruct('orchard-shed');
    const crankCrate = { x: -22.6, z: 1.35 };
    const shedToCrate = Math.hypot(shed.position.x - crankCrate.x, shed.position.z - crankCrate.z);
    expect(shedToCrate).toBeGreaterThanOrEqual(3.2);

    const pip = NPC_PLACEMENTS.find((n) => n.id === 'pip');
    expect(pip).toBeDefined();
    if (pip) {
      const pipToShed = Math.hypot(shed.position.x - pip.position.x, shed.position.z - pip.position.z);
      expect(pipToShed).toBeGreaterThanOrEqual(3.6);
      const pipToCrate = Math.hypot(crankCrate.x - pip.position.x, crankCrate.z - pip.position.z);
      expect(pipToCrate).toBeGreaterThanOrEqual(2.0);
    }

    const elian = NPC_PLACEMENTS.find((n) => n.id === 'elian');
    expect(elian).toBeDefined();
    if (elian) {
      const eToLh = Math.hypot(lh.position.x - elian.position.x, lh.position.z - elian.position.z);
      expect(eToLh).toBeGreaterThanOrEqual(2.82 + 0.8);
      const eToKc = Math.hypot(kc.position.x - elian.position.x, kc.position.z - elian.position.z);
      expect(eToKc).toBeGreaterThanOrEqual(3.5);
    }

    // Well vs lamp pole leans cleanly on rim without sinking inside solid well cylinder
    const well = getStruct('village-well');
    const poleToWell = Math.hypot(1.12 - well.position.x, 25.0 - well.position.z);
    expect(poleToWell).toBeGreaterThanOrEqual(0.84 + 0.14);
  });

  it('places Sanctuary Mirror M0 inside the ruin nave and M1..M3 cleanly in the open front courtyard', () => {
    const chapel = getStruct('chapel-ruins');
    const frontWallZ = chapel.position.z + 4.92; // -26.08
    const altarFrontZ = chapel.position.z - 2.66; // -33.66
    const l4 = ISLAND_LAMPS.find((l) => l.id === 'L4');
    expect(l4).toBeDefined();

    // Sanctuary Mirror M0 must stand inside the roofless nave clear of altar and front wall
    const m0 = getStruct('chapel-mirror-0');
    expect(m0.position.z).toBeLessThan(frontWallZ - 2.5);
    expect(m0.position.z).toBeGreaterThan(altarFrontZ + 2.0);
    expect(Math.abs(m0.position.x - chapel.position.x)).toBeLessThan(1.5);

    const m1 = getStruct('chapel-mirror-1');
    // Ray M0 -> M1 must cross doorway plane inside clear jamb width [27.12..28.88]
    const tDoor = (frontWallZ - m0.position.z) / (m1.position.z - m0.position.z);
    const doorX = m0.position.x + (m1.position.x - m0.position.x) * tDoor;
    expect(doorX).toBeGreaterThan(27.3);
    expect(doorX).toBeLessThan(28.7);

    const safe = ISLAND_ZONES.find((z) => z.id === 'chapel')?.safePoint;
    for (const id of ['chapel-mirror-1', 'chapel-mirror-2', 'chapel-mirror-3']) {
      const m = getStruct(id);
      // Must sit south of the front ruined wall (open courtyard sightline, zero wall clipping)
      expect(m.position.z, `${id} south of front wall`).toBeGreaterThanOrEqual(frontWallZ + 2.0);
      // Must remain on flat Chapel courtyard pad
      expect(Math.abs(sampleIslandHeight(m.position.x, m.position.z) - 4.8)).toBeLessThanOrEqual(0.08);
      // Clear of Great Lamp L4
      if (l4) {
        const distL4 = Math.hypot(m.position.x - l4.position.x, m.position.z - l4.position.z);
        expect(distL4, `${id} clear of L4`).toBeGreaterThanOrEqual(2.0);
      }
      // Clear of Chapel safePoint spawn
      if (safe) {
        expect(Math.hypot(m.position.x - safe.x, m.position.z - safe.z), `${id} clear of safePoint`).toBeGreaterThanOrEqual(2.0);
      }
    }
  });

  it('keeps natural boundary wall heights jump-proof without sky-high invisible walls', () => {
    for (const wall of ISLAND_BOUNDARY_WALLS) {
      expect(wall.height, `${wall.id} min height`).toBeGreaterThanOrEqual(1.8);
      expect(wall.height, `${wall.id} max natural height`).toBeLessThanOrEqual(2.6);
    }
  });

  it('keeps marsh footbridge endpoints and hub deck centred on boardwalk coordinates', () => {
    const fbA = BOARDWALK_POINTS[0];
    const fbB = BOARDWALK_POINTS[1];
    expect(fbA).toBeDefined();
    expect(fbB).toBeDefined();
    if (fbA && fbB) {
      const span = Math.hypot(fbB.x - fbA.x, fbB.z - fbA.z);
      expect(span).toBeGreaterThan(4.0);
      expect(span).toBeLessThan(5.4);
    }
    const hub = getStruct('marsh-hub-deck');
    const l3 = ISLAND_LAMPS.find((l) => l.id === 'L3');
    expect(l3).toBeDefined();
    if (l3) {
      expect(Math.hypot(l3.position.x - hub.position.x, l3.position.z - hub.position.z)).toBeLessThan(0.5);
    }
  });

  it('keeps every zone safePoint inside its triggerRadius and orchard trees clear of shed/NPC/crate', () => {
    for (const z of ISLAND_ZONES) {
      const dist = Math.hypot(z.safePoint.x - z.center.x, z.safePoint.z - z.center.z);
      expect(dist, `${z.id} safePoint inside triggerRadius`).toBeLessThanOrEqual(z.triggerRadius);
    }

    const shed = getStruct('orchard-shed');
    const appleCluster = buildInstancedClusters().find((c) => c.kind === 'apple');
    expect(appleCluster).toBeDefined();
    for (const tree of appleCluster?.instances ?? []) {
      const distShed = Math.hypot(tree.position.x - shed.position.x, tree.position.z - shed.position.z);
      expect(distShed, `apple tree clear of orchard-shed`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('places Phase 5 story pickups cleanly outside solid walls and atop altar/deck', () => {
    const bakery = getStruct('village-bakery');
    const hearthEmber = { x: 8.6, z: 26.55 };
    // Clear of Bakery south oven annex edge (z = 25.99) and Kavita Didi (4.4, 27.6)
    expect(hearthEmber.z).toBeGreaterThan(25.99 + 0.45);
    expect(Math.hypot(hearthEmber.x - bakery.position.x, hearthEmber.z - bakery.position.z)).toBeGreaterThan(3.5);

    const gearOil = { x: -25.1, z: 1.45 };
    const crankCrate = { x: -22.6, z: 1.35 };
    // Clear of shed south face (0.76) and crank crate (-22.6, 1.35)
    expect(gearOil.z).toBeGreaterThan(0.76 + 0.45);
    expect(Math.hypot(gearOil.x - crankCrate.x, gearOil.z - crankCrate.z)).toBeGreaterThan(2.0);

    // Torn log page rests inside octagonal marsh hub deck (r=2.85) clear of L3
    const hub = getStruct('marsh-hub-deck');
    const logPage = { x: 33.75, z: 5.55 };
    expect(Math.hypot(logPage.x - hub.position.x, logPage.z - hub.position.z)).toBeLessThan(2.4);

    // Chapel altar Keeper's logbook sits inside nave behind M0
    const m0 = getStruct('chapel-mirror-0');
    const logbook = { x: 28.0, z: -34.18 };
    expect(logbook.z).toBeLessThan(m0.position.z - 3.0);
  });
});
