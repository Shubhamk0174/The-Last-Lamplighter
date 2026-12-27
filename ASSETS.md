# Assets Inventory — Sagar Deep (_The Last Lamplighter_)

Sagar Deep loads Blender-authored GLBs from `public/assets/models/` (**44 GLBs total**: 33 island GLBs + 4 rigged NPC GLBs + 6 Phase 1 story/finale GLBs + 1 archived combined reference sheet `PROP_SET_VILLAGE.glb`), and intentionally keeps **Meera** (`miraCharacter.ts`) and her **leather satchel** (`leatherSatchel.ts`) as procedural TypeScript proxies (confirmed in Phase 0). Every active GLB and kept proxy is registered inside **Asset Studio (`assets.html`)** via `src/assets/registry.ts`.

## Procedural Proxies (Kept Intentionally)

| Asset                         | Generator                             | Usage                                                                                                                                       |
| ----------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Meera (`1.35 m`, articulated) | `src/assets/batch1/miraCharacter.ts`  | Active player visual via `src/player/PlayerVisual.ts` (idle, walk, run, jump, lantern sway)                                                 |
| Leather Satchel (hip-mounted) | `src/assets/batch1/leatherSatchel.ts` | Mounted inside `miraCharacter.ts` on Meera's left hip                                                                                       |
| Moth Stone (Studio fallback)  | `src/assets/batch1/mothStone.ts`      | Studio preview helper (`PROP_MOTH_STONE.glb` is used on the island)                                                                         |
| Island terrain & water        | `src/world/IslandWorld.ts`            | Single-draw-call `96×96` vertex-colored heightfield + Rapier trimesh + animated ocean plane                                                 |
| Natural boundary assets       | `src/world/boundaryAssets.ts`         | Multi-type sealed boundaries: harbor wooden fences, dry-stone orchard walls, hedgerows, marsh double-rail fences + reeds, cliff rock ridges |
| Marsh boardwalk & stones      | `src/world/IslandWorld.ts`            | Timber lake bridge, octagonal hub deck, catenary ropes, mossy stepping stones                                                               |
| Procedural fallbacks          | `src/world/assets/*.ts`               | Instant greybox silhouettes shown only until GLBs finish loading                                                                            |

## Active Island GLBs (33 via `IslandGlbLibrary`)

- **Buildings (7):** `BLD_COTTAGE`, `BLD_BAKERY`, `BLD_ORCHARD_SHED`, `BLD_KEEPER_COTTAGE` _(all 4 upgraded in Phase 1 with dedicated `WindowGlow` emissive material slots)_, `BLD_WINDMILL`, `BLD_CHAPEL_RUINS`, `BLD_LIGHTHOUSE`
- **Structures (2):** `STRUCT_PIER`, `STRUCT_FOOTBRIDGE`
- **Props (13):** `PROP_ROWBOAT`, `PROP_WINDMILL_CRANK` _(upgraded in Phase 1 with empty square iron shaft boss + detachable `Spin_HandCrank`)_, `PROP_CHAPEL_MIRROR`, `PROP_PATH_LANTERN`, `PROP_MOTH_STONE` _(optimised in Phase 1 from `1,091 KB` → `348 KB`)_, `PROP_SET_DOCK`, `PROP_FENCE`, `PROP_CRATE`, `PROP_BARREL`, `PROP_BENCH`, `PROP_WELL`, `PROP_SIGNPOST`, `PROP_BREAD_STALL`
- **Great Lamps — _Panch Deepam_ (5):** `LAMP_L1_VILLAGE` (_Aangan_), `LAMP_L2_ORCHARD` (_Bagicha_), `LAMP_L3_MARSH` (_Taal_), `LAMP_L4_CHAPEL` (_Aastha_), `LAMP_L5_LIGHTHOUSE` (_Usha_)
- **Nature (5):** `NAT_TREE_APPLE`, `NAT_TREE_PINE`, `NAT_TREE_MARSH`, `NAT_ROCK_SET`, `NAT_FOLIAGE_MARSH`
- **Creature (1):** `CRIT_AMBER_MOTH` (**Jugnu** — guide moth, clip `Flutter`)

## Placed Rigged NPC GLBs (4 via `NpcManager`)

All four include clips `Idle`, `Walk`, `Run`, `Jump`, `Talk`:

- `CHAR_FERRYMAN.glb` — **Govind Kaka** (Dock pier)
- `CHAR_BAKER.glb` — **Kavita Didi** (Village Square near bakery)
- `CHAR_BOY.glb` — **Karan** (Orchard near shed)
- `CHAR_KEEPER_GHOST.glb` — **Hari Dada** (Lighthouse Hill, appears once `L5` is lit)

## Phase 1 Story & Finale GLBs (`tools/blender/build_story_props.py`)

| Asset ID                   |   Size |  Tris | Animations  | Usage                                                                                                        |
| -------------------------- | -----: | ----: | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `PROP_CRANK_HANDLE.glb`    | 147 KB | 1,800 | `IdleFloat` | Slatted orchard apple crate + forged crank handle (`Pickup_Crank` hides on pickup via `crankHandleProxy.ts`) |
| `PROP_LAMP_POLE.glb`       |  79 KB |   916 | `IdleSway`  | Hari Dada's ash wood lamp pole & brass diya cage (loaded via `lampPoleProxy.ts`)                             |
| `PROP_OIL_FLASK.glb`       |  57 KB |   692 | —           | Coastal brass kalash oil & hearth-ember flask (Ch 1 ember, Ch 2 gear oil, Ch 3 reed wick)                   |
| `PROP_KEEPERS_LOGBOOK.glb` |  42 KB |   500 | —           | Open leather maritime journal on oak stand (Chapel altar, Ch 4)                                             |
| `PROP_LOG_PAGE.glb`        |  18 KB |   216 | —           | Curled parchment log page with glowing wax seal (Marsh hub deck, Ch 3)                                      |
| `PROP_HARBOR_SHIP.glb`     | 143 KB | 1,720 | `IdleBob`   | Coastal Indian kotia-inspired vessel with mast lanterns (offshore → sunrise arrival, Ch 5 finale)           |

## Audio Assets (CC0, `public/assets/audio/`)

- `night_mystery.mp3` (`0.38 MB`) — *Ambient Relaxing Loop* by isaiah658 (CC0, crossfades with dawn theme)
- `dawn_theme.mp3` (`2.12 MB`) — *First Light Particles* by yoiyami (CC0, plays from twilight through morning)
- `ocean_waves.mp3` (`0.55 MB`) — *Sea and river wave sounds* (`VistulaShort.mp3`) by RandomMind (CC0, trimmed `48 s`, low-passed, distance-attenuated by shore proximity)
- Full attribution and source links: [public/assets/audio/LICENSES.md](./public/assets/audio/LICENSES.md)

## Archive / Kit GLBs

- `PROP_SET_VILLAGE.glb` — Combined reference set (individual split GLBs above are active in-game).
