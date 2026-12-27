# Assets Inventory

Hollowmere Island loads **33 Blender-authored GLBs** via `IslandGlbLibrary` (`src/world/islandGlbLoader.ts`), keeps **4 rigged NPC GLBs** ready for Phase 3 placement, and intentionally keeps **Mira** and her **leather satchel** as procedural TypeScript proxies. Images in `reference_image/` are never loaded by the app — see [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md).

## Procedural Proxies (Kept Intentionally)

| Asset                         | Generator                                | Usage                                                                                               |
| ----------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Mira (`1.35 m`, articulated)  | `src/assets/batch1/miraCharacter.ts`     | Active player visual via `src/player/PlayerVisual.ts` (idle, walk, run, jump, lantern sway)         |
| Leather Satchel (hip-mounted) | `src/assets/batch1/leatherSatchel.ts`    | Mounted inside `miraCharacter.ts` on Mira's left hip                                                |
| Moth Stone (fallback/studio)  | `src/assets/batch1/mothStone.ts`         | Studio preview helper (`PROP_MOTH_STONE.glb` is used on the island)                                 |
| Island terrain & water        | `src/world/IslandWorld.ts`               | Single-draw-call `96×96` vertex-colored heightfield + Rapier trimesh + animated ocean plane         |
| Natural boundary assets       | `src/world/boundaryAssets.ts`            | Multi-type sealed boundaries: harbor wooden fences, dry-stone orchard walls, hedgerows, marsh double-rail fences + reeds, cliff rock ridges |
| Marsh boardwalk & stones      | `src/world/IslandWorld.ts`               | Timber lake bridge, octagonal hub deck, catenary ropes, mossy stepping stones                       |
| Procedural fallbacks          | `src/world/assets/*.ts`                  | Instant greybox silhouettes shown only until GLBs finish loading                                    |
| Top-down island map backdrop  | `src/debug/TopDownMap.ts`                | Cached 2D canvas elevation map                                                                      |
| 1 m × 1 m greybox grid (Ph 1) | `src/world/gridTexture.ts`               | Switchable Phase 1 test course                                                                      |

> Note: `tools/blender/build_mira.py` is committed for reference only — **`CHAR_MIRA.glb` is intentionally not built or loaded.**

## Active Island GLBs (33 loaded via `IslandGlbLibrary`)

- **Buildings (7):** `BLD_COTTAGE`, `BLD_BAKERY`, `BLD_WINDMILL`, `BLD_CHAPEL_RUINS`, `BLD_LIGHTHOUSE`, `BLD_ORCHARD_SHED`, `BLD_KEEPER_COTTAGE`
- **Structures (2):** `STRUCT_PIER`, `STRUCT_FOOTBRIDGE`
- **Props (13):** `PROP_ROWBOAT`, `PROP_WINDMILL_CRANK`, `PROP_CHAPEL_MIRROR`, `PROP_PATH_LANTERN`, `PROP_MOTH_STONE`, `PROP_SET_DOCK`, `PROP_FENCE`, `PROP_CRATE`, `PROP_BARREL`, `PROP_BENCH`, `PROP_WELL`, `PROP_SIGNPOST`, `PROP_BREAD_STALL`
- **Great Lamps (5):** `LAMP_L1_VILLAGE`, `LAMP_L2_ORCHARD`, `LAMP_L3_MARSH`, `LAMP_L4_CHAPEL`, `LAMP_L5_LIGHTHOUSE`
- **Nature (5):** `NAT_TREE_APPLE`, `NAT_TREE_PINE`, `NAT_TREE_MARSH`, `NAT_ROCK_SET`, `NAT_FOLIAGE_MARSH`
- **Creature (1):** `CRIT_AMBER_MOTH` (Wick — guide moth, clip `Flutter`)

## Placed Rigged NPC GLBs (4 active via `NpcManager`)

All four include clips `Idle`, `Walk`, `Run`, `Jump`, `Talk` (blending `Idle`/`Talk` and facing Mira):

- `public/assets/models/CHAR_BAKER.glb` — Nila (Village Square, open cobblestones near bakery)
- `public/assets/models/CHAR_BOY.glb` — Pip (Orchard near shed)
- `public/assets/models/CHAR_FERRYMAN.glb` — Bram (Dock pier)
- `public/assets/models/CHAR_KEEPER_GHOST.glb` — Elian (Lighthouse Hill, appears once `L5` is lit)

## Other Model Folder Files

- `PROP_SET_VILLAGE.glb` exists in `public/assets/models/` (individual split village props are loaded instead).

## Phase 3 Simple Item Proxies

- **Elian's Lamp Pole pickup (`src/world/proxies/lampPoleProxy.ts`):** Active — leaning beside the Village Square well until picked up in Chapter 1 (`has_lamp_pole`).
- **Windmill Crank Handle pickup (`src/world/proxies/crankHandleProxy.ts`):** Active — wooden crate & iron L-handle tucked beside the Orchard Shed (`-24.5, y, 0.25`) until picked up in Chapter 2 (`has_crank_handle`).

## Runtime Libraries

- `three@0.188.0` (MIT)
- `@dimforge/rapier3d-compat@0.21.0` (Apache-2.0)
