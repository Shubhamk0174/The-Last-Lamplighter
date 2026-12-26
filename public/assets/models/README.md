# GLB Drop-In Models Folder

Place optimized game-ready `.glb` files in this folder named **exactly** by Asset ID:

```text
public/assets/models/<ASSET_ID>.glb
```

As soon as a `.glb` exists here, the **Asset Studio** (`http://localhost:5173/assets.html`) automatically detects it, shows a green **`GLB`** badge, audits triangles/draw calls/textures/grounding/animations, and displays it side-by-side against its reference PNG from `reference_image/`.

You can also **drag and drop any `.glb` / `.gltf`** straight onto the Asset Studio viewport to inspect it before saving it here!

## Conventions (Required Before Game Integration)

- **Origin / Pivot:** Ground-centered (`X = 0, Z = 0, minY = 0.00 m`).
- **Forward direction:** **`+Z`** (standard glTF / Blender forward export).
- **Scale:** Real meters (canonical **Mira = `1.35 m`** tall to crown of head).
- **Textures:** Embedded PNG/WebP (`≤ 1024×1024` for props/NPCs, `≤ 2048×2048` for hero landmarks), PBR metallic-roughness.
- **Optimization:** Clean manifold topology, decimated/retopologized to budget, ideally `1–4` draw calls per static prop/building.
- **Animations (Characters / Creature / Windmill):** Embed named glTF clips (`Idle`, `Walk`, `Run`, `Jump` for characters; `Spin` optional for windmill sails).

## Complete Asset Drop-In Table

| Batch | Filename                  | Target Height | Tri Budget | Reference PNG(s)                                                  |
| ----- | ------------------------- | ------------- | ---------: | ----------------------------------------------------------------- |
| 1     | `CHAR_MIRA.glb`           | `1.35 m`      |    `8,000` | `Character_turnaround_sheet_of_girl_71e6e9ca.png`, `dccf24b0.png` |
| 1     | `PROP_SATCHEL.glb`        | `0.38 m`      |    `3,000` | `Worn_leather_satchel_with_buckle_436ddb23.png`                   |
| 1     | `PROP_MOTH_STONE.glb`     | `0.24 m`      |    `2,500` | `Mossy_stone_with_carved_moth_1c4a249a.png`                       |
| 2     | `BLD_COTTAGE.glb`         | `6.0 m`       |    `8,000` | `3D_cottage_game_asset_46a45411.png`                              |
| 2     | `BLD_BAKERY.glb`          | `6.5 m`       |    `9,000` | `Bakery_cottage_game_asset_1046da15.png`                          |
| 2     | `STRUCT_PIER.glb`         | `1.6 m`       |    `3,000` | `Weathered_plank_pier_on_posts_e95b02dd.png`                      |
| 2     | `PROP_ROWBOAT.glb`        | `1.4 m`       |    `4,000` | `Small_wooden_rowboat_with_oars_3b1b6cfa.png`                     |
| 3     | `BLD_WINDMILL.glb`        | `12.0 m`      |   `10,000` | `Windmill_3D_game_asset_be8e7f08.png`                             |
| 3     | `BLD_CHAPEL_RUINS.glb`    | `8.5 m`       |   `12,000` | `Chapel_ruins_3D_model_0ebd6b22.png`                              |
| 3     | `BLD_LIGHTHOUSE.glb`      | `17.0 m`      |   `10,000` | `Lighthouse_game_asset_views_77c669db.png`                        |
| 4     | `LAMP_L1_VILLAGE.glb`     | `3.6 m`       |    `3,000` | `Village_great_lamp_asset_a21c57ac.png`                           |
| 4     | `LAMP_L2_ORCHARD.glb`     | `3.6 m`       |    `3,000` | `Iron_lamp_game_asset_design_95a0afbb.png`                        |
| 4     | `LAMP_L3_MARSH.glb`       | `3.4 m`       |    `3,000` | `Leaning_marsh_lamp_game_asset_e0f23398.png`                      |
| 4     | `LAMP_L4_CHAPEL.glb`      | `3.8 m`       |    `3,000` | `Chapel_lamp_game_asset_913cd977.png`                             |
| 4     | `LAMP_L5_LIGHTHOUSE.glb`  | `3.0 m`       |    `4,000` | `Lighthouse_lamp_3D_game_asset_b9bbdf22.png`                      |
| 5     | `PROP_WINDMILL_CRANK.glb` | `1.4 m`       |    `3,000` | `Windmill_crank_on_wooden_frame_6e84b3ce.png`                     |
| 5     | `PROP_CHAPEL_MIRROR.glb`  | `1.9 m`       |    `3,000` | `Chapel_mirror_on_stone_pedestal_cfb3fb2f.png`                    |
| 5     | `PROP_PATH_LANTERN.glb`   | `2.8 m`       |    `1,800` | `Lantern_on_wooden_pole_e0d6bd87.png`                             |
| 5     | `STRUCT_FOOTBRIDGE.glb`   | `1.8 m`       |    `3,500` | `Boardwalk_and_footbridge_3D_asset_22a614e6.png`                  |
| 5     | `PROP_SET_DOCK.glb`       | `1.2 m`       |    `3,000` | `Dock_prop_set_objects_6ad04b82.png`                              |
| 5     | `PROP_SET_VILLAGE.glb`    | `2.8 m`       |    `5,000` | `Village_prop_set_3D_models_ce59eaf8.png`                         |
| 6     | `NAT_TREE_APPLE.glb`      | `5.0 m`       |    `3,000` | `Apple_tree_with_red_apples_05f3d464.png`                         |
| 6     | `NAT_TREE_PINE.glb`       | `7.5 m`       |    `2,500` | `Pine_tree_game_asset_ef3478db.png`                               |
| 6     | `NAT_TREE_MARSH.glb`      | `6.2 m`       |    `3,000` | `Dead_marsh_tree_asset_1f0d3674.png`                              |
| 6     | `NAT_ROCK_SET.glb`        | `2.2 m`       |    `2,000` | `Rocks_in_three_sizes_92cd4538.png`                               |
| 6     | `NAT_FOLIAGE_MARSH.glb`   | `1.4 m`       |    `1,500` | `Grass_tufts_and_plants_asset_20c6586e.png`                       |
| 7     | `CRIT_AMBER_MOTH.glb`     | `0.5 m`       |    `1,500` | `Moth_with_amber_glow_c41d1619.png`                               |
| 7     | `CHAR_BAKER.glb`          | `1.65 m`      |    `6,500` | `Baker_character_turnaround_sheet_2fd22ef0.png`                   |
| 7     | `CHAR_BOY.glb`            | `1.30 m`      |    `6,000` | `Boy_character_turnaround_sheet_49b37c04.png`                     |
| 7     | `CHAR_FERRYMAN.glb`       | `1.75 m`      |    `6,500` | `Character_turnaround_sheet_of_fe…_0b79ff3b.png`                  |
| 7     | `CHAR_KEEPER_GHOST.glb`   | `1.72 m`      |    `6,500` | `Elderly_man_character_turnaround…_02b70966.png`                  |
