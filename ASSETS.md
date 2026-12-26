# Assets Inventory

Phase 1 & Phase 2 use **no external art, models, textures, or audio files**. All visuals are procedural greybox geometry, vertex colors, and runtime canvas textures. Images in `reference_image/` are never loaded by the app — see [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md).

## Procedural Assets

| Asset                                                 | Generator                                      | Usage                                                                                                                          |
| ----------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Hollowmere Island terrain (`112×112`, vertex-colored) | `src/world/IslandWorld.ts`                     | Single-draw-call heightfield + Rapier trimesh                                                                                  |
| Greybox landmarks & buildings (batched)               | `src/world/IslandWorld.ts`                     | Pier, boats, well, cottages, bakery, windmill+sails, shed, chapel+mirrors, lighthouse+keeper's cottage, lamps, barriers, gates |
| Instanced scatter sets                                | `src/world/IslandWorld.ts` + `islandLayout.ts` | Apple trees, pines, dead marsh trees, rocks, reeds, fences, boardwalk decks, stepping stones                                   |
| Top-down island map backdrop                          | `src/debug/TopDownMap.ts`                      | Cached 2D canvas elevation map                                                                                                 |
| 1 m × 1 m greybox grid & signage (Phase 1)            | `src/world/gridTexture.ts`                     | Switchable Phase 1 test course                                                                                                 |
| Mira placeholder capsule                              | `src/player/PlayerVisual.ts`                   | Decoupled `1.35 m` capsule + facing visor + chest beacon + foot shadow ring                                                    |

## Runtime Libraries

- `three@0.188.0` (MIT)
- `@dimforge/rapier3d-compat@0.21.0` (Apache-2.0)
