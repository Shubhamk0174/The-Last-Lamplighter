# Art Reference Inventory — Hollowmere Island

> **Folder note:** On disk the folder is named `reference_image/` (singular), containing **45 PNG files**. In Phase 2 (World Greybox), these images are used **only for scale, footprint, silhouette, and layout** — none are loaded as game textures or modeled as final art.

## Global Style / Continuity Findings

Before listing every file, three cross-cutting inconsistencies affect future art phases:

1. **Two competing visual styles:**
   - **Faceted / low-poly** (matches `GAME_DESIGN.md` "stylized low-poly look"): `Apple_tree_with_red_apples_05f3d464.png`, `Baker_character_turnaround_sheet_2fd22ef0.png`, `Boardwalk_winding_through_dark_m…_b1a54075.png`, `Dead_marsh_tree_asset_1f0d3674.png`, `Pine_tree_game_asset_ef3478db.png`, `Moth_with_amber_glow_c41d1619.png`, `Rocks_in_three_sizes_92cd4538.png`, and the `Girl_exploring_*` / `Girl_climbing_*` chapter scenes.
   - **Hand-inked chunky storybook / outlined 2D-3D**: most building and prop turnaround sheets (`3D_cottage`, `Bakery_cottage`, `Boardwalk_and_footbridge`, `Chapel_lamp`, `Chapel_mirror`, `Chapel_ruins`, `Dock_prop_set`, `Iron_lamp`, `Lantern_on_wooden_pole`, `Leaning_marsh_lamp`, `Lighthouse_game_asset_views`, `Lighthouse_lamp`, `Mossy_stone`, `Small_wooden_rowboat`, `Village_great_lamp`, `Village_prop_set`, `Weathered_plank_pier`, `Windmill_3D`, `Windmill_crank`, `Worn_leather_satchel`, `Boy_character`, `Character_turnaround_sheet_of_fe…`).
   - Phase 4+ should standardize on one shader/outline decision (flat-shaded low-poly vs painted ink outlines).
2. **Protagonist (Mira) continuity:** Two turnaround sheets disagree on legwear and scarf (`71e6e9ca`: dark leggings + unfringed scarf; `dccf24b0`: bare legs + fringed scarf). In-world concept art uses the dark-leggings + fringed-scarf combo! Also `71e6e9ca`/`dccf24b0` show Mira empty-handed without the lantern staff, whereas chapter art shows her carrying a tall wooden shepherd's crook staff with a hanging lantern (`Lantern_on_wooden_pole_e0d6bd87.png` differs slightly — wrapped leather grip vs curved iron hook).
3. **Architecture & prop mismatches:**
   - **Roof colours:** `3D_cottage_game_asset_46a45411.png` has slate-blue shingles; `Dock_and_village_square_concept_652bc5ac.png` shows mixed brown/terracotta/slate roofs; `Island_game_environment_concept_art_9609b680.png` shows thatch + terracotta + slate roofs.
   - **Windmill silhouette:** `Windmill_3D_game_asset_be8e7f08.png` is stone cylinder + wooden balcony + terracotta conical roof (4 cream cloth sails); `Girl_exploring_foggy_orchard_wit…_24b58912.png` depicts an all-timber shingled windmill; `Orchard_with_apple_trees_windmill_d85f75fa.png` shows a hybrid stone-base / wood-top mill with an extra shed.
   - **Chapel mirrors:** `Chapel_mirror_on_stone_pedestal_cfb3fb2f.png` is a **round brass crank mirror on an octagonal stone pedestal**; `Girl_exploring_stone_chapel_ruins_e396bfa6.png` shows **4–5 tall rectangular leaning/standing mirror frames** (some elevated on arches), conflicting with the spec's 3 rotating-mirror spots.
   - **Marsh boardwalk:** `Boardwalk_and_footbridge_3D_asset_22a614e6.png` is an arched footbridge with **rope railings**; `Boardwalk_winding_through_dark_m…_b1a54075.png` is a flat winding boardwalk with **rigid wooden post-and-rail fences**; `Girl_exploring_marshland_with_lamp_3aa4b714.png` is flat curving boardwalk with **rope railings**.
   - **Dock boats:** Spec mentions a **ferry boat** at Dock `(0, 50)`, while `Small_wooden_rowboat_with_oars_3b1b6cfa.png` is a **small wooden rowboat** (~3–4 m) with oars and bow lantern (and `Dock_and_village_square_concept_652bc5ac.png` shows 2 rowboats; `Island_game_environment_concept_art_9609b680.png` shows 3).
   - **Island naming in concept art:** Chapter title overlays read **"Hollowmere Island"**; `GAME_DESIGN.md` does not yet record the island's name.

## Complete 45-File Inventory

### Characters & Creature (7 files)
| File | Shows | Asset ID | Style / Consistency Notes |
| --- | --- | --- | --- |
| `Character_turnaround_sheet_of_girl_71e6e9ca.png` | Mira turnaround (front/side/back), yellow raincoat, teal scarf, brown leggings, boots, satchel | `CHAR_MIRA_A` | Smooth painterly low-poly. Dark leggings, unfringed scarf. Missing lantern staff. |
| `Character_turnaround_sheet_of_girl_dccf24b0.png` | Mira turnaround variant (front/side/back), bare legs, fringed teal scarf, slightly brighter yellow coat | `CHAR_MIRA_B` | **Inconsistency** with `CHAR_MIRA_A` (bare legs vs leggings, fringed vs plain scarf). Pick one canonical version. |
| `Baker_character_turnaround_sheet_2fd22ef0.png` | Adult female baker turnaround, cream shirt, rust apron, tied bun, pocket notepad | `CHAR_BAKER` | Clearly faceted low-poly (matches target style well). Proportions ~1.65 m relative to Mira (`1.35 m`). |
| `Boy_character_turnaround_sheet_49b37c04.png` | Village boy turnaround, green flat cap, striped knit sweater, patched shorts, mismatched socks | `CHAR_BOY` | Inked/illustrated style (differs from Baker's faceted low-poly). Roughly Mira's height. |
| `Character_turnaround_sheet_of_fe…_0b79ff3b.png` | Older bearded ferryman turnaround, knit beanie, teal turtleneck, navy coat, leather messenger bag | `CHAR_FERRYMAN` | Inked/illustrated style, slightly hunched silhouette (~1.75 m). |
| `Elderly_man_character_turnaround…_02b70966.png` | Ghostly/spectral elderly man with round glasses, hooded coat, satchel | `CHAR_KEEPER_GHOST` | Translucent cyan-violet spirit FX. Role not named in Phase 1 docs (presumably former lighthouse keeper). |
| `Moth_with_amber_glow_c41d1619.png` | Small faceted amber moth creature (front/side/3-4) | `CRIT_AMBER_MOTH` | Clean faceted low-poly with warm glow. Appears as guide spirit in chapter scenes. Size ambiguous relative to Mira (shown ~0.4–0.6 m wingspan in scenes). |

### Buildings & Major Landmarks (7 files)
| File | Shows | Asset ID | Style / Consistency Notes |
| --- | --- | --- | --- |
| `3D_cottage_game_asset_46a45411.png` | Half-timbered stone cottage, slate-blue shingle roof, round gable window, side chimney | `BLD_COTTAGE` | Inked style; footprint ~6×7 m, height ~6 m. Slate roof differs from concept art's mixed brown/thatch roofs. |
| `Bakery_cottage_game_asset_1046da15.png` | Bakery cottage with striped awning, bread window, attached domed brick bread oven & firewood | `BLD_BAKERY` | Inked style; footprint ~7×7 m (+1.8 m oven annex on right). Terracotta roof. |
| `Windmill_3D_game_asset_be8e7f08.png` | Tapered stone windmill, wooden wrap-around balcony, terracotta cone roof, 4-blade cloth sails + separate sail view | `BLD_WINDMILL` | Inked style; footprint ~6×6 m, tower ~10 m, sail tip ~12 m. Differs from wood-clad mill in `24b58912`. |
| `Chapel_ruins_3D_model_0ebd6b22.png` | Ruined roofless stone chapel, arched doorway, circular rose opening, ivy-draped double-arch side wall | `BLD_CHAPEL_RUINS` | Inked style; footprint ~9×12 m, peak ~8.5 m. Much smaller/simpler than the grand vaulted interior in `e396bfa6`. |
| `Lighthouse_game_asset_views_77c669db.png` | Tapered cream lighthouse tower with teal band, stone base, wooden door, gallery rail, lantern room | `BLD_LIGHTHOUSE` | Inked style; base ~5 m Ø, height ~16–18 m. Missing the attached keeper's cottage shown in `9609b680` and `f7410a26`. |
| `Weathered_plank_pier_on_posts_e95b02dd.png` | Modular wooden pier deck on thick posts with rope coils, rings, cleat, and ladder | `STRUCT_PIER` | Inked style; width ~2.8–3.2 m, section length ~6 m. Matches dock layout well. |
| `Boardwalk_and_footbridge_3D_asset_22a614e6.png` | Arched wooden footbridge with rope-linked posts | `STRUCT_FOOTBRIDGE` | Inked style; width ~2.0–2.2 m. Conflicts with flat rigid-rail boardwalk in `b1a54075`. |

### Five Great Lamps & Hero Props (8 files)
| File | Shows | Asset ID | Style / Consistency Notes |
| --- | --- | --- | --- |
| `Village_great_lamp_asset_a21c57ac.png` | Stone-base iron post lamp with hanging brass bell (unlit & lit views) | `LAMP_L1_VILLAGE` | Inked style; height ~3.4–3.8 m. Clear silhouette for Village Square (L1). |
| `Iron_lamp_game_asset_design_95a0afbb.png` | Vine-wrapped iron lamp with apple finial & hanging apple charm (unlit & lit) | `LAMP_L2_ORCHARD` | Inked style; height ~3.4–3.8 m. Matches Orchard theme (L2). |
| `Leaning_marsh_lamp_game_asset_e0f23398.png` | Crooked/leaning iron lamp anchored in mossy rock with cattails (unlit & lit) | `LAMP_L3_MARSH` | Inked style; height ~3.2–3.6 m. Matches Marsh theme (L3). |
| `Chapel_lamp_game_asset_913cd977.png` | Gothic pointed-arch iron lamp frame on carved stone plinth (unlit & lit) | `LAMP_L4_CHAPEL` | Inked style; height ~3.5–4.0 m. Matches Chapel theme (L4). |
| `Lighthouse_lamp_3D_game_asset_b9bbdf22.png` | Large brass-framed Fresnel-style spherical lantern on stone pedestal with crank & valves (unlit & lit) | `LAMP_L5_LIGHTHOUSE` | Inked style; height ~2.8–3.2 m inside lantern room. Scale relative to room unclear. |
| `Windmill_crank_on_wooden_frame_6e84b3ce.png` | Hand-cranked spoked iron wheel & double gear mechanism on wooden A-frame | `PROP_WINDMILL_CRANK` | Inked style; ~1.4 m tall (easy to read beside Mira at 1.35 m). |
| `Chapel_mirror_on_stone_pedestal_cfb3fb2f.png` | Rotating round brass mirror on octagonal Gothic stone pedestal with side hand-crank | `PROP_CHAPEL_MIRROR` | Inked style; ~1.7–2.0 m tall. **Differs** from tall rectangular frames in `e396bfa6`. |
| `Lantern_on_wooden_pole_e0d6bd87.png` | Wooden lantern pole with leather wrap & curved brass hanging bracket | `PROP_PATH_LANTERN` | Inked style; ~2.8 m tall as path lamp (distinct from Mira's handheld crook staff). |

### Props, Foliage & Terrain (9 files)
| File | Shows | Asset ID | Style / Consistency Notes |
| --- | --- | --- | --- |
| `Apple_tree_with_red_apples_05f3d464.png` | Faceted low-poly apple tree with gnarled trunk and red apples | `NAT_TREE_APPLE` | Clean low-poly! Height ~4.5–5.5 m, canopy ~4.5 m Ø. |
| `Pine_tree_game_asset_ef3478db.png` | Stylized layered evergreen pine tree | `NAT_TREE_PINE` | Low-poly/stylized hybrid! Height ~6–9 m, base ~3.5 m Ø. |
| `Dead_marsh_tree_asset_1f0d3674.png` | Gnarled leafless dead tree with hanging moss & shelf fungi | `NAT_TREE_MARSH` | Low-poly/stylized; height ~5.5–7 m. Great spooky silhouette for Marsh perimeter. |
| `Rocks_in_three_sizes_92cd4538.png` | Moss-topped faceted boulder cluster (small, medium, large) | `NAT_ROCK_SET` | Clean low-poly. Heights ~0.6 m, 1.2 m, 2.2 m (scalable for cliffs). |
| `Grass_tufts_and_plants_asset_20c6586e.png` | Clump of cattails/reeds, grassy tuft, bush, small white/yellow flowers | `NAT_FOLIAGE_MARSH` | Stylized flat-shaded; cattails ~1.4 m tall. |
| `Small_wooden_rowboat_with_oars_3b1b6cfa.png` | Blue-hulled wooden rowboat with two oars and bow lantern post | `PROP_ROWBOAT` | Inked style; ~3.8 m long × 1.5 m wide. Spec says "ferry boat" (may want larger ferry silhouette later). |
| `Dock_prop_set_objects_6ad04b82.png` | Mooring bollard with coiled rope, striped fishing floats, net, wicker basket | `PROP_SET_DOCK` | Inked style; decorative dock dressing. |
| `Village_prop_set_3D_models_ce59eaf8.png` | 7-piece set: wooden rail fence, crate, barrel, bench, stone well w/ roof, signpost, bread market stall | `PROP_SET_VILLAGE` | Inked style. Well ~2.0 m Ø × 2.8 m tall; fence segment ~2.2 m × 1.0 m tall. |
| `Mossy_stone_with_carved_moth_1c4a249a.png` | Flat circular mossy stone pad with glowing cyan carved moth emblem | `PROP_MOTH_STONE` | Inked style; ~1.4–1.8 m Ø, step height ~0.2 m. Could serve as safe point / checkpoint / shrine marker — role not yet specified in docs! |
| `Worn_leather_satchel_with_buckle_436ddb23.png` | Embossed leather satchel with lantern icon & brass buckle | `PROP_SATCHEL` | Hero prop for Mira (worn on shoulder). |

*(Note: 10 items in Props, Foliage & Terrain above = 7 + 7 + 8 + 10 = 32 assets + 13 UI/Environment/Concept below = **45 files total**.)*

### UI & Environment / Chapter Concepts (13 files)
| File | Shows | Asset ID | Layout / Reference Notes |
| --- | --- | --- | --- |
| `Game_dialogue_box_UI_sheet_f5ee1c9f.png` | Parchment + brass dialogue frame, portrait ring, 5 icon buttons (star, hand, `!`, blank, gear), UI lantern icons (unlit/lit) | `UI_DIALOGUE_SHEET` | Deferred to Phase 3. Clean warm brass/wood palette. |
| `Island_game_environment_concept_art_9609b680.png` | Full bird's-eye island map: dock south, village center-south, orchard+windmill west, marsh+boardwalk east, chapel NE, lighthouse N, central pond | `CONCEPT_ISLAND_MAP` | **Primary layout reference for Phase 2.** Shows attached keeper's cottage on lighthouse hill, central pond, garden plots, perimeter cliffs/beaches. |
| `Dock_and_village_square_concept_652bc5ac.png` | Isometric dock + village square: well centered, bakery w/ oven on right, 3 cottages around square, wooden stairs to pier, 2 rowboats | `CONCEPT_DOCK_SQUARE` | Strong footprint guide for Zones 1 & 2. |
| `Orchard_with_apple_trees_windmill_d85f75fa.png` | Sunny orchard path between fenced apple tree rows leading up to windmill + small wooden shed + apple crates | `CONCEPT_ORCHARD` | **Time-of-day/mood note:** bright warm daylight vs foggy cool mood in `24b58912`. Includes extra barn/shed not in zone list. |
| `Boardwalk_winding_through_dark_m…_b1a54075.png` | Foggy marshland with S-curving flat wooden boardwalk (rigid railings), path lanterns, lily pads, mossy boulders, dead trees | `CONCEPT_MARSH_BOARDWALK` | Strong S-curve silhouette for Zone 4 marsh boardwalk! |
| `Ruined_stone_chapel_at_dusk_4589b393.png` | Dusk exterior of ruined chapel with bell gable, broken timber roof truss, altar candles, low stone perimeter wall, gravestones | `CONCEPT_CHAPEL_EXT` | Shows bell gable + low yard wall + gravestones (not in `Chapel_ruins_3D_model_0ebd6b22.png`). |
| `Lighthouse_hill_game_environment_f7410a26.png` | Cliffside winding stone stair trail ascending to fenced lighthouse plateau with attached keeper's cottage | `CONCEPT_LIGHTHOUSE_HILL` | Strong vertical silhouette for Zone 6 (~12 m cliff rise + switchback path + summit fence). |
| `Mira_holding_lamp_facing_island_a49f033c.png` | Title/intro composition: Mira holding wooden lamp staff overlooking foggy cliff island & lighthouse beam | `KEYART_TITLE` | Confirms lighthouse visibility as a beacon across water/island. |
| `Girl_exploring_foggy_dock_765f54cd.png` | "Chapter 1: Hollowmere Island" — Mira walking up pier into foggy village square, lighthouse visible through mist on left | `CONCEPT_CH1_DOCK` | Confirms **lighthouse sightline directly from the dock!** |
| `Girl_exploring_foggy_orchard_wit…_24b58912.png` | "Chapter 2: Hollowmere Island" — Foggy apple orchard looking up at wooden windmill | `CONCEPT_CH2_ORCHARD` | Shows low-poly aesthetic & moody mist. |
| `Girl_exploring_marshland_with_lamp_3aa4b714.png` | Foggy marsh crossing on rope-railed curved boardwalk with guiding amber moth | `CONCEPT_CH3_MARSH` | Matches chapter order (Marsh = Zone 4 / L3). |
| `Girl_exploring_stone_chapel_ruins_e396bfa6.png` | "Chapter 4: The Mirrors of Hollowmere" — Grand vaulted chapel interior with sunbeams bouncing across tall mirrors | `CONCEPT_CH4_CHAPEL` | Much grander scale than exterior `0ebd6b22`. Shows 4–5 rectangular mirrors vs 3 pedestal mirrors in spec. |
| `Girl_climbing_cliffside_toward_l…_e4437266.png` | "Chapter 5: Lighthouse Hill" — Night cliffside stair path with rope posts leading to lighthouse | `CONCEPT_CH5_LIGHTHOUSE` | Strong night/dusk readability with warm path lamps & rope posts. |

## Missing or Unclear (Not Invented)
- **No reference for fog barriers** (visual look, color, or boundary shape — in Phase 2 we will use clean translucent greybox fog walls labeled with their lamp requirement).
- **No reference for the 2 shortcuts** (exact visual gate/bridge/door style).
- **No reference for marsh stepping stones** (exact size/count — `Rocks_in_three_sizes` and `Mossy_stone` are closest; Phase 2 uses simple flat cylinder/box pads wide enough for fair jumping).
- **No reference for a larger ferry boat** (only small 3.8 m rowboats exist — Phase 2 uses a greybox ferry hull slightly larger than a rowboat, ~6×2.4 m, beside the pier).
- **No reference for the orchard shed** shown in `Orchard_with_apple_trees_windmill_d85f75fa.png` or the **lighthouse keeper's cottage** shown in `9609b680` / `f7410a26` (we can reserve greybox footprints for them only if approved — flagging below in questions).
- **Exact role of `PROP_MOTH_STONE` (`1c4a249a`)** is undocumented (checkpoint / lore plaque / mirror pad?).
- **Exact role of `CHAR_BOY`, `CHAR_BAKER`, `CHAR_FERRYMAN`, `CHAR_KEEPER_GHOST`** is undocumented (Phase 3 dialogue/quests).
- **No water shader / shoreline foam / skybox sheet** — Phase 2 uses a simple untextured water plane + soft fog.
- **No audio references** (deferred to Phase 6).
- **No exact world dimensions on any sheet** — all footprints in Phase 2 are derived from Mira's `1.35 m` canonical height and gameplay path-width rules (`≥ 2 m` paths, `≤ 30°` slopes, `≤ 0.30 m` steps).
