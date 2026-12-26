# Known Issues & Hand-Test Notes

## Latest Measurements (after vibration fix & multi-type boundary assets, 1280×720 SwiftShader — NOT a real GPU)

Mira idle Y spread on Dock verified across 15 consecutive animation frames: **`0.000000 m`** (`0.72096` steady, `camY` spread `0.00003 m`).

| Zone (view) | Draw Calls | Triangles | Budget Target |
| --- | ---: | ---: | --- |
| Village Square | 234 | 576,904 | `< 200` DC, `< 300k` tris |
| Orchard & Windmill | 180 | 554,098 | — |
| Hollowmere Marsh | 199 | 551,030 | — |
| Chapel Ruins | 151 | 542,350 | — |

> **Hardware GPU 60 fps not yet measured.** Both draw calls and visible triangles currently exceed `< 200` DC / `< 300k` tris (zero console errors). The multi-type boundary assets (`PROP_FENCE`, `NAT_ROCK_SET`, dry-stone walls, hedgerows, double-rail marsh fences) are grounded and airtight; optimization pass is queued for Phase 3.

## Known Issues / Limitations

- **Failing pacing unit test (`tests/unit/islandLayout.test.ts`):** Test asserts `dock → square` takes `15–25 s` and full loop takes `2.5–3.5 min`, **but hardcoded `walkSpeed = 6`** in commit `2c446e9` (whereas `DEFAULT_GAME_CONFIG.player.walkSpeed` is **`2.2 m/s`** and `runSpeed` is **`4.5 m/s`**).
  - At `6 m/s`: `dock → square` = **`7.23 s`** (FAIL), loop = **`0.95 min`** (FAIL).
  - At actual `2.2 m/s`: `dock → square` = **`19.7 s`** (PASS), loop = **`2.59 min`** without boardwalk / **`2.83 min`** with boardwalk (PASS).
  - Left untouched pending user decision (fix test constant to read `gameConfig.walkSpeed`, OR lengthen & wind the pier-to-square path if `6 m/s` is actually desired).
- **Playwright E2E `island.spec.ts` fails draw-call budget:** Asserts `drawCalls < 200`, currently sees `298` on Dock once the 33 GLBs + animated subtrees + Mira proxy are mounted.
- **3 pre-existing ESLint errors in `src/world/IslandWorld.ts`:** Lines `1767`, `1795`, `2288` (`@typescript-eslint/no-unsafe-*`). Not introduced by Step 0.
- **Natural boundary wall art needs polish:** `NaturalBoundaryWalls` seals all locked zones airtight in physics and BFS reachability (`tests/unit/barrierSealing.test.ts`), and `B3` was re-aligned (`(-15.6, 3.1, 17.4)`). Visually, the `rock-hedge` blocks in front of the cottages on `dock` read boxy/lintel-like and can be softened into organic cliff banks / shrub rows during art polish.
- **Draw call & triangle budget overrun:** `IslandGlbLibrary` loads 33 GLBs (`125k` unique tris single-copy, `~464k` rendered across instanced trees/props/terrain/walls). Animated GLB nodes and Mira's articulated rig groups remain un-batched. Needs instancing/LOD/frustum culling/batching pass before Phase 3/4 Definition of Done.
- **Compat WASM bundle size:** `@dimforge/rapier3d-compat@0.21.0` inlines WASM as base64 into a single ~4.5 MB minified JS chunk (~1.7 MB gzip).
- **TypeScript 6.0.3 pin:** `typescript-eslint@8.77.0` requires `< 6.1.0`.
- **Art style inconsistencies in `reference_image/`:** See [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md).

## Manual Verification Checklist

1. Measure steady `60 fps` at 1080p on a real desktop GPU with debug panel (`` ` ``).
2. Confirm Mira proxy (`miraCharacter.ts` + `leatherSatchel.ts`) animates smoothly through idle, walk, run, and jump (no yellow capsule).
3. Test walking against every closed barrier (`B2`–`B6`) and shortcut (`S1`, `S2`) — verify no route around on open grass or by jumping.
4. Walk `Dock → Village Square` and the full loop using the **Path Timer** (`2.2 m/s` walk vs `4.5 m/s` run).
5. Open the **Top-Down Map (`M`)** and verify zone labels, Mira's directional arrow, barriers, lamps, and shortcuts update live.
6. Test **Switch to Test Course** (and back to **Island**) via the debug panel.
