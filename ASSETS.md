# Assets Inventory

Phase 1 uses **no external art, models, or audio assets**. All visuals are procedural greybox geometry and runtime canvas textures.

## Procedural Assets

| Asset                          | Generator                                        | Usage                                                                                  |
| ------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| 1 m × 1 m greybox grid texture | `src/world/gridTexture.ts` (`createGridTexture`) | Flat ground slabs                                                                      |
| Station signage textures       | `src/world/gridTexture.ts` (`createSignTexture`) | Labels for ramps, stairs, ledge, gaps, narrow path, tunnel, tight corners, respawn pit |
| Mira placeholder capsule       | `src/player/PlayerVisual.ts`                     | Decoupled `1.35 m` capsule + facing visor + chest beacon + foot shadow ring            |

## Runtime Libraries

- `three@0.188.0` (MIT)
- `@dimforge/rapier3d-compat@0.21.0` (Apache-2.0)
