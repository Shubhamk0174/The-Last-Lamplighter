# Hollowmere Island — Analysis, Story Redesign & Phased Rebuild Plan

> **Purpose:** Complete engineering, asset, collision, atmosphere, and narrative plan for upgrading **The Last Lamplighter** from a rough Phase 3 build into a cohesive, high-quality, playable game.  
> **Execution Rule:** Work is grouped into **5 Layers (A–E)** and **8 Gated Phases (Phase 0 → Phase 7)**. **No phase starts until the previous phase is completed, verified, and explicitly approved.**

---

## 1. Executive Audit — What Is Currently Broken

A forensic audit of `src/`, `public/assets/models/` (38 GLBs + `README.md`), `tools/blender/`, `docs/`, and live layout math revealed five root-cause problem areas:

| #   | Category                    | Verified Findings in Current Repo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Poor / Missing Assets**   | `crankHandleProxy.ts` (bare box + floating L-bar) and `lampPoleProxy.ts` (5-primitive crook) are crude temporary proxies with no colliders and are absent from Asset Studio. `PROP_WINDMILL_CRANK.glb` already shows an attached hand crank _and_ flywheel handle even before Mira finds the missing handle! `registry.ts` is missing **11 active GLBs** (`BLD_ORCHARD_SHED`, `BLD_KEEPER_COTTAGE`, `PROP_WELL`, `PROP_CRATE`, `PROP_BARREL`, `PROP_BENCH`, `PROP_FENCE`, `PROP_SIGNPOST`, `PROP_BREAD_STALL`, plus the 2 pickup items) and still flags finished GLBs as `glb-todo` / `proxy`.                                                                                                                                                                                                                                                                                                   |
| 2   | **Pass-Through & Clipping** | Pickups have **no colliders**; `STRUCT_FOOTBRIDGE` uses a flat `y = 0.60 m` box under an arched deck (Mira sinks up to `0.36 m`); `marsh-hub-deck` uses a `4.8 × 4.8 m` square collider under an octagonal `2.85 m` radius deck (fall through planks on cardinal sides, invisible floor on diagonals); boardwalk & hub have **no rope-rail/piling colliders**; `FogBarrier_B2..B6` and `ShortcutGate_S1/S2` stone gate piers have **no colliders**; `BLD_BAKERY`, `BLD_ORCHARD_SHED`, `BLD_COTTAGE`, and `BLD_KEEPER_COTTAGE` have undersized main colliders (`0.36–0.60 m` short); `mountInstancedNatureGlbs()` skips steep-slope trees _after_ colliders were already spawned (invisible phantom trunks); `orchard-shed` clips into the crank crate (`0.60 m`); `lighthouse-tower` clips into `keeper-cottage` (`0.38 m` true overlap); `chapel-mirror-3` overlaps the stone altar (`0.06 m`). |
| 3   | **Wrong Atmosphere**        | `IslandWorld.ts` renders a **bright sunny afternoon** (`#8ec4e6` sky, sun intensity `2.2`, sparse haze `0.0036`) — directly contradicting the dark misty night mystery and sunrise payoff. Also `lighthouseBeam` sits at `lhY + 14.3 m`, which is **`1.06 m` above** the actual `Spin_FresnelLens` height (`15.05 × 0.88 = 13.24 m`)!                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 4   | **Broken Story & Flow**     | Current script uses a "memory loss fog" plot instead of the **curse of the darkened lighthouse / soul drawing energy from the 5 lamps → freed to heaven → sunrise** arc. Five nodes in `dialogue.json` (`dlg_pip_marsh_intro`, `dlg_crank_hint`, `dlg_marsh_stone_wrong`, `dlg_marsh_hint`, `dlg_chapel_mirror_hint`) are **dead / never called** in `Game.ts`. `ChapelBeamVisual.ts` shoots beams **straight through solid stone Chapel walls**. Lighting lamps produces almost no ceremony, world shift, or visual payoff. Ending hides the 3D world behind a static dark card instead of showing a live sunrise. `index.html` still displays _"Phase 2 · Hollowmere Island Greybox"_.                                                                                                                                                                                                         |
| 5   | **Performance Over Budget** | Per `ISSUES.md` (1280×720 SwiftShader baseline): Village Square `234` DC / `576,904` tris; Orchard `180` DC / `554,098` tris; Marsh `199` DC / `551,030` tris; Chapel `151` DC / `542,350` tris — exceeding the `< 200` DC and `< 300k` tris target budget. `PROP_MOTH_STONE.glb` alone is `1,091 KB` for just `640` triangles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**Toolchain Verified:** **Blender 5.3** is installed locally at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, enabling genuine high-craft GLB rebuilds matching the existing low-poly vertex-color aesthetic alongside Three.js procedural FX shaders.

---

## 2. Architectural Layers

Every task belongs to one of five clean layers:

| Layer | Name                                          | Scope                                                                                                                                                                                                           |
| ----- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A** | **Blender 3D Assets, Proxies & Asset Studio** | Rebuild broken/crude assets, create missing story props, optimize heavy GLBs, sync `src/assets/registry.ts` & `assets.html`.                                                                                    |
| **B** | **World Placement, Physics & Collision**      | Zero pass-throughs, zero overlaps, zero phantom/invisible forcefields, exact visual-to-collider parity, preserved BFS barrier sealing.                                                                          |
| **C** | **Atmosphere, Lighting & Night-to-Sunrise**   | Dynamic midnight → twilight → golden sunrise sky dome shader, progressive mist dissipation, energy streams from lamps to Lighthouse, glowing windows, particles, exact Fresnel beam anchor.                     |
| **D** | **Story, Dialogue, Puzzles & Game Feel**      | Rewritten 5-chapter storyline (_The Curse of the Darkened Tide_), rich multi-step tasks per chapter, fixed puzzles, zero dead dialogue nodes, real-time Soul Ascension & Sunrise climax, Chapter/Lamp/Item HUD. |
| **E** | **Audio, Performance Optimization & QA**      | Layered Web Audio soundscape (night waves/wind/foghorn → dawn bells/birds), `< 200` DC / `< 300k` tris budget pass, unit + Playwright E2E + Asset Studio turnaround verification.                               |

---

## 3. Improved Story & Chapter Flow Specification

### Title & Premise — _The Last Lamplighter: The Night of Sagar Deep_

_(Cultural & Language Direction: Warm coastal Indian flavour, authentic Indian names, and natural Indian English — `en-IN` — spellings such as `harbour`, `colour`, `honour`, `centre`, `traveller`, `fulfil`, `towards`, `grey`, `recognise`, `realise`.)_

| Role (Asset ID)                         | Former Name | New Name        | Notes                                                                    |
| --------------------------------------- | ----------- | --------------- | ------------------------------------------------------------------------ |
| Island                                  | Hollowmere  | **Sagar Deep**  | Literally _"Lamp of the Sea"_ (internal code IDs kept stable)            |
| Protagonist (`CHAR_MIRA`)               | Mira        | **Meera**       | Kept existing procedural `miraCharacter.ts` as confirmed                 |
| Amber Guide Moth (`CRIT_AMBER_MOTH`)    | Wick        | **Jugnu**       | Glowing firefly/moth messenger; never speaks                             |
| Ferryman (`CHAR_FERRYMAN`)              | Bram        | **Govind Kaka** | Veteran dock boatman watching stranded ships beyond the reef             |
| Baker (`CHAR_BAKER`)                    | Nila        | **Kavita Didi** | Village baker tending the dimming hearth oven                            |
| Village Boy (`CHAR_BOY`)                | Pip         | **Karan**       | Curious boy near the orchard shed who warns of the marsh                 |
| Lighthouse Spirit (`CHAR_KEEPER_GHOST`) | Elian       | **Hari Dada**   | Devoted keeper's soul, bound to the dark tower & freed to heaven at Dawn |

For generations, **Sagar Deep Lighthouse** guided every ship safely past the jagged reefs. It was tended by **Hari Dada**, a devoted keeper whose faithful soul remained bound to the tower after a great gale seven years ago — drawing warmth and vitality from the island's **Five Great Lamps (_Panch Deepam_)**, each holding a fragment of the island's heart:

1. **L1 · Aangan Lamp** _(Hearth · Village Square Bell Lamp)_
2. **L2 · Bagicha Lamp** _(Harvest · Orchard Vine Lamp)_
3. **L3 · Taal Lamp** _(Stillness · Marsh Lamp)_
4. **L4 · Aastha Lamp** _(Faith · Chapel Gothic Lamp)_
5. **L5 · Usha Lamp** _(Dawn · Lighthouse Fresnel Heart Lamp)_

**What happened:** Days ago, a cold **Shadow Tide** crept ashore and snuffed out the Great Lamps one by one. Cut off from their energy, Hari Dada's spirit withered inside the dark lantern room, the Lighthouse went black, ships became stranded offshore beyond the reefs, and an unnatural **misty endless night** froze over Sagar Deep. The villagers know a kindly soul used to keep the tower glowing, but no one knows what happened to him — only that each night grows colder and darker.

**Meera's Journey:** Arriving on the last night boat with only an apprentice's dim ember, Meera follows **Jugnu** (Hari Dada's tiny amber moth messenger) across the darkened island. Each chapter blends **investigation, physical repair/preparation, an environmental puzzle, a lamp ignition ceremony, and a luminous story echo**. Every lit lamp pushes back night and mist and fires a **golden energy stream** across the sky into the dark Lighthouse tower. When the fifth lamp burns and the Lighthouse awakens, Hari Dada's strength returns — he thanks Meera from the heart, **is freed from the curse and ascends peacefully to heaven first, and then slowly the sun rises over Sagar Deep**, breaking the curse forever as the stranded harbour ship sails safely home.

### Night → Dawn → Sunrise Atmosphere Arc

| Stage             | Trigger                         | Sky & Horizon                                                                                                                                  | Mist Density (`FogExp2`)     | World Lighting & Life                                                                                                                                                                           |
| ----------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0 · Night**     | Game start                      | Midnight indigo (`#0b1424`), stars, moon                                                                                                       | `0.0175` (thick harbor mist) | Cool moonlight, glowing dock/Mira lantern, distant lost ship foghorn                                                                                                                            |
| **1 · Hearth**    | `L1` lit                        | Deep slate-navy (`#101d32`)                                                                                                                    | `0.0145`                     | Village cottage & bakery windows ignite warm amber; Energy Stream 1 → Lighthouse                                                                                                                |
| **2 · Harvest**   | `L2` lit                        | Midnight blue (`#16243b`)                                                                                                                      | `0.0120`                     | Orchard fog sweeps away; golden fireflies wake; Stream 2 → Lighthouse                                                                                                                           |
| **3 · Stillness** | `L3` lit                        | Pre-dawn indigo (`#1e2e49`)                                                                                                                    | `0.0098`                     | Marsh reeds glow softly; cool mist thins; Stream 3 → Lighthouse                                                                                                                                 |
| **4 · Faith**     | `L4` lit                        | Astronomical twilight (`#2e3352`, faint east rose)                                                                                             | `0.0075`                     | Chapel arches warm; Lighthouse pulses once like a heartbeat; Stream 4 → Lighthouse                                                                                                              |
| **5 · Sunrise**   | `L5` lit → Farewell → Ascension | **Sequential:** first indigo twilight while Hari Dada ascends to heaven; **then slowly** rose-apricot (`#f09c72`) → golden morning (`#8ec4e6`) | `0.0075` → `0.0024`          | Hari Dada dissolves into rising golden motes; only then sun crests eastern horizon; Lighthouse eases into calm sweep; stranded harbour ship glides into the cove; joyful bells & morning birds! |

### Chapter-by-Chapter Playable Task Flow

#### Chapter 1 · The Darkened Harbor _(Dock → Village Square)_

- **Opening Hook:** Start on the misty midnight pier (`0, 0.72, 54`). Distant ship foghorn echoes offshore; the stranded ship's faint mast lantern blinks beyond the dark water; the dead Lighthouse looms on the cliff.
- **Task 1 — Speak with Bram (Dock):** Bram warns that ships have been trapped past the buoy since the Lighthouse went dark days ago, and whispers that the keeper's soul stopped answering. He opens Harbor Gate `B2` and points toward Wick and Village Square.
- **Task 2 — Inspect the Harbor Notice / Dead Buoy Lantern _(optional lore beat)_:** Reinforces that the cold mist snuffs ordinary flames on contact.
- **Task 3 — Speak with Nila (Village Square):** Her bakery hearth is nearly out. She explains that the Lighthouse soul draws its strength from the Five Great Lamps, points to **Elian's apprentice Lamp Pole** beside the well, and says Mira needs a **live hearth ember** from the brick oven to wake `L1`.
- **Task 4 — Acquire Lamp Pole & Hearth Ember:** Pick up `PROP_LAMP_POLE.glb` (wellside) and gather a **Hearth Ember** (`PROP_OIL_FLASK.glb` / oven spark) from Nila's bakery oven annex. _(Mira now visibly carries the lit pole!)_
- **Task 5 — Ignite `L1` (Village Bell Lamp):** Multi-beat ignition ceremony — flame burst, bronze bell toll, warm cottage windows flicker on, mist retreats, **Energy Stream 1** arcs up to the Lighthouse!
- **Echo I (_The First Watch_):** Brief warm vignette showing Elian tending the village lamps during peaceful nights before the Shadow Tide.
- **Unlocks:** Orchard Gate `B3` dissolves; sky shifts to Stage 1.

#### Chapter 2 · The Silent Sails _(Orchard & Windmill)_

- **Task 1 — Meet Pip (Orchard):** Shivering beside the shed, Pip explains that cold mist froze the windmill sails days ago, choking `L2` so badly sparks die immediately. He tells Mira the miller hid a spare handle in the apple crates and mentions needing oil for the rusted iron teeth.
- **Task 2 — Find the Missing Handle & Gear Oil:** Collect **`PROP_CRANK_HANDLE.glb`** (rebuilt Blender prop on a clean, non-clipping apple crate plinth beside the shed) and **`PROP_OIL_FLASK.glb`** (near Pip / shed lean-to shelf).
- **Task 3 — Repair & Turn the Windmill:** Interact with `PROP_WINDMILL_CRANK.glb` — previously showing a **visibly empty square shaft**! Installing the handle visibly mounts the crank onto the shaft, gears oil & mesh with mechanical clanks, and the windmill's canvas sails begin turning — sweeping away the thick **3D mist banks** covering `L2`!
- **Task 4 — Ignite `L2` (Orchard Vine Lamp):** Fireflies awaken across the orchard, **Energy Stream 2** arcs to the Lighthouse, Pip celebrates warmth returning.
- **Echo II (_The Keeper's Bond_):** Reveals Elian's soul stayed behind voluntarily to nourish the lamps — the Shadow Tide wasn't his doing; something broke the circuit.
- **Unlocks:** Marsh Gate `B4` dissolves; sky shifts to Stage 2.

#### Chapter 3 · Whispers in the Reeds _(Hollowmere Marsh)_

- **Task 1 — Heed Pip's Marsh Warning:** Wire up the currently **unused** `dlg_pip_marsh_intro` (Pip moves to / calls from the arched footbridge entrance, or a readable warning lantern sign + voice line) explaining that dark water swallowed the sinking stones and only **Wick** knows the safe Moth Stones.
- **Task 2 — Follow Wick Across the Stepping Stones _(Upgraded Puzzle)_:** Replace always-on glowing neon rings with **diegetic lantern-proximity runes** — the carved amber moth sigil illuminates softly _only_ as Wick hovers over it or Mira draws close with her lamp pole! Wrong moss stones wobble, splash, trigger `dlg_marsh_stone_wrong` on first slip, and safely return Mira to the latest checkpoint stone.
- **Task 3 — Recover the Torn Log Page _(Hub Deck Discovery)_:** On the octagonal hub deck around `L3`, pick up **`PROP_KEEPERS_LOGBOOK.glb` (Torn Page)** pinned beside the leaning lamp post — reveals the first real clue about how the Shadow Tide extinguished the circuit starting at the Chapel!
- **Task 4 — Ignite `L3` (Leaning Marsh Lamp):** Teal mist parts over the lake, reeds shimmer warmly, **Energy Stream 3** shoots up to the Lighthouse.
- **Echo III (_The Night the Light Broke_):** Shows the storm-dark Shadow Tide sweeping in from deep water and snuffing the lamps one by one, trapping Elian inside the cold glass.
- **Unlocks:** Chapel Gate `B5` **AND** Village↔Chapel Shortcut `S1` open; sky shifts to Stage 3.

#### Chapter 4 · The Shattered Beam _(Chapel Ruins — Mystery Revealed)_

- **Task 1 — Read the Ancient Moth Stone & Keeper's Final Logbook:** Examine `PROP_MOTH_STONE.glb` at the trail fork and the leather-bound **`PROP_KEEPERS_LOGBOOK.glb`** on the Chapel's carved stone altar — confirms that the soul inside the Lighthouse cannot rest or depart until all five flames reunite.
- **Task 2 — Realign the Three Brass Mirrors _(Fixed True-LOS Puzzle)_:** Light enters cleanly through the **Chapel doorway / rose-window courtyard axis** — **zero beams clipping through solid stone walls**! Each mirror physically turns to bisect its incoming/outgoing ray, clicking with crisp brass ratchet audio and shimmering dust motes along active beams until starlight/moonlight concentrates into `L4`.
- **Task 3 — Ignite `L4` (Chapel Gothic Lamp):** Stone arches blaze gold, **Energy Stream 4** hits the darkened Lighthouse lantern room — causing the tower glass to **pulse once like a waking heartbeat**!
- **Echo IV (_The Curse & The Vow_ — Full Truth):** Elian bound his own spirit to Hollowmere's light to shield the harbor after the great storm. When the Shadow Tide starved the lamps, he was trapped in fading darkness — waiting for a new lamplighter to free him.
- **Unlocks:** Lighthouse Gate `B6` **AND** Orchard↔Lighthouse Switchback Shortcut `S2` open; sky shifts to Stage 4 (pre-dawn twilight glow on the eastern horizon).

#### Chapter 5 · Dawn of Hollowmere _(Lighthouse Hill — Climax, Ascension & Sunrise)_

- **Task 1 — Ascend Under the Converging Sky:** Walk the cliffside stone steps with all **4 golden energy ribbons** streaming overhead into the summit tower.
- **Task 2 — Turn the Brass Heart Valve & Ignite `L5`:** Approach `LAMP_L5_LIGHTHOUSE.glb` beside the tower. Interactive **2-step climax**: turn the brass valve wheel (`Spin_ValveWheel`) to open the fuel line, then touch Mira's lamp pole to the Fresnel wick!
- **Task 3 — The Lighthouse Awakens:** Shockwave of golden light clears the summit haze; the Fresnel beam erupts cleanly from the **exact `Spin_FresnelLens` height (`lhY + 13.24 m`)** and sweeps out across the dark bay; **Energy Stream 5** completes the circuit!
- **Task 4 — Farewell to Hari Dada (`CHAR_KEEPER_GHOST`):** Hari Dada materialises gently before the lit tower — faint at first, then radiant cyan-gold as his strength returns. Heartfelt conversation thanking Meera for restoring the lamps and breaking the curse holding him in the dark. _(One unified ending — no branching endings.)_
- **Task 5 — Live 3D Soul Ascension, _Then_ Slow Sunrise _(Sequential, One Unified Ending!)_:**
  - **Beat 1 · Soul Ascends to Heaven (`~5 s`):** Hari Dada bows peacefully, gives his blessing, and dissolves into rising golden spirit motes climbing smoothly into heaven.
  - **Beat 2 · Slow Sunrise Breaks (`~10 s`):** **Only after Hari Dada has ascended**, the camera sweeps gently over the bay as indigo twilight melts slowly into soft rose-apricot and **radiant morning gold**. Mist dissolves across the sea, ocean turns sunlit azure, the lighthouse settles into a calm daytime sweep, and the **stranded harbour ship (`PROP_HARBOR_SHIP.glb`) glides safely past the reef buoy** toward the dock with joyful bells & a warm foghorn!
  - Gentle translucent Epilogue banner (_"Ending · The Dawn of Sagar Deep"_) fades in over the live sunlit world with **Explore Morning Island** and **Play Again**.
- **Post-Sunrise Free Roam:** Meera stays in sunlit morning Sagar Deep! Govind Kaka, Kavita Didi, and Karan all share warm post-curse lines celebrating the dawn and returning ships.

### Dead / Broken Dialogue Bugs Eliminated

- Wires or retires all 5 currently unused `dialogue.json` nodes: `dlg_pip_marsh_intro`, `dlg_crank_hint`, `dlg_marsh_stone_wrong`, `dlg_marsh_hint`, `dlg_chapel_mirror_hint`.
- Upgrades `SaveSystem` to `SAVE_SCHEMA_VERSION = 2` (with clean migration notice / fallback if v1 save exists).
- Fixes `index.html` title subtitle and `package.json` description.

---

## 4. Asset Audit Matrix (Rebuild / Fix / New / Asset Studio)

> **Build Tool Rule:** Use **Blender 5.3** (`tools/blender/*.py` → GLB) for all sculpted/hero 3D props matching our low-poly vertex-color style. Use **Three.js code/shaders** strictly for dynamic atmospheric effects (sky, mist, energy ribbons, fireflies, water, particle bursts). **Every single active asset must be registered in `src/assets/registry.ts` and inspectable in Asset Studio (`assets.html`).**

| Asset ID                                                                    | Current Status                                   | Action Required                                                                                                                                      | Built With              | Studio Status                      |
| --------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------- |
| `PROP_CRANK_HANDLE`                                                         | Crude `crankHandleProxy.ts` cube + bar           | **Rebuild** detailed iron socket + curved forged arm + turned wood grip + twine wrap + proper apple-crate plinth                                     | **Blender 5.3**         | Add to Studio                      |
| `PROP_LAMP_POLE`                                                            | Crude `lampPoleProxy.ts` 5-primitive stick       | **Rebuild** matching `PROP_PATH_LANTERN` / Mira's staff: ash shaft, wrapped leather grip, iron collars, brass cage + ember                           | **Blender 5.3**         | Add to Studio                      |
| `PROP_WINDMILL_CRANK`                                                       | Shows handles already attached before Ch 2!      | **Rebuild/Split** detachable `Handle_Installed` node (hidden when `has_crank_handle=false`, reveals visibly on install!) + empty square shaft socket | **Blender 5.3**         | Update Studio                      |
| `PROP_OIL_FLASK` _(new)_                                                    | Does not exist                                   | **Build** brass-collared oil flask / hearth-ember tin for Ch 1 oven spark & Ch 2 windmill gear oil                                                   | **Blender 5.3**         | Add to Studio                      |
| `PROP_KEEPERS_LOGBOOK` _(new)_                                              | Does not exist                                   | **Build** worn leather-bound keeper's logbook & brass clasp (used on Chapel altar + torn page clue on Marsh hub)                                     | **Blender 5.3**         | Add to Studio                      |
| `PROP_HARBOR_SHIP` _(new)_                                                  | Does not exist                                   | **Build** stylized low-poly coastal schooner/merchant vessel with glowing mast lantern (waits offshore in mist, sails in at sunrise!)                | **Blender 5.3**         | Add to Studio                      |
| `BLD_LIGHTHOUSE`                                                            | Beam offset `1.06 m` too high; lantern glow dark | Keep GLB; verify lantern glass emissive state vs `L5`, fix Three.js beam anchor to exact `Spin_FresnelLens` (`lhY + 13.24 m`)                        | **Code + verify GLB**   | Update status                      |
| `PROP_MOTH_STONE`                                                           | `1,091 KB` for `640` tris (bloated)              | **Optimize** embedded texture/export to `< 120 KB` while preserving crisp cyan Luna-moth glow                                                        | **Blender 5.3**         | Fix status → `glb`                 |
| `BLD_ORCHARD_SHED`                                                          | Active GLB, **missing** from Studio              | Add to `ASSET_REGISTRY` with accurate tri/DC/height budgets & reference check                                                                        | Registry only           | Add to Studio                      |
| `BLD_KEEPER_COTTAGE`                                                        | Active GLB, **missing** from Studio              | Add to `ASSET_REGISTRY` with accurate budgets & check placement clearance                                                                            | Registry only           | Add to Studio                      |
| `PROP_WELL`, `CRATE`, `BARREL`, `BENCH`, `FENCE`, `SIGNPOST`, `BREAD_STALL` | 7 active split GLBs, **missing** from Studio     | Register all 7 individually in `ASSET_REGISTRY` (mark unused `PROP_SET_VILLAGE` as archived/kit reference)                                           | Registry only           | Add to Studio                      |
| `BLD_BAKERY`, `BLD_COTTAGE`                                                 | Windows lack night-lit emissive toggle           | Add emissive window material/toggle (or small warm window pane overlay meshes) that light up when `L1` ignites!                                      | **Blender 5.3 or Code** | Update status                      |
| `PROP_CHAPEL_MIRROR`                                                        | Orientation/reflection mismatch                  | Align glass normal & verify base rotation so physical reflection bisects incoming/outgoing beam rays cleanly                                         | **Code + verify GLB**   | Update status                      |
| `CHAR_MIRA`                                                                 | Procedural `miraCharacter.ts` (kept)             | Update `registry.ts` status/notes cleanly (optional: polish lantern-hold pose when carrying `PROP_LAMP_POLE`)                                        | Code (keep)             | Fix status → `proxy` (intentional) |
| All existing 33 GLBs                                                        | Marked `glb-todo` in `registry.ts`               | Sync every asset's `status`, `triBudget`, `maxDrawCalls`, and `targetHeightMeters` to match actual built GLBs                                        | Registry only           | Sync all                           |

---

## 5. Collision & Pass-Through Audit Matrix

Every single pass-through, clipping, floating, or phantom-collider issue verified in the current codebase:

| #   | Object / Zone                                 | Current Defect (Verified)                                                                                                                              | Exact Fix (Phase 2)                                                                                                                                                                                                                  |
| --- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `crankHandleProxy` (`-24.5, y, 0.25`)         | **Zero collider** AND clips **`0.60 m` into front of `BLD_ORCHARD_SHED`**                                                                              | Move crate forward/aside (e.g. `(-22.2, y, 0.45)`, verify clearance) + add solid box collider                                                                                                                                        |
| 2   | `lampPoleProxy` (`1.35, 1.6, 25.0`)           | **Zero collider**                                                                                                                                      | Seat leaning cleanly against `PROP_WELL` stone rim (`r=0.84 m`) + add slim cylinder/box collider                                                                                                                                     |
| 3   | `STRUCT_FOOTBRIDGE` (`21.75, 0.08, 9.25`)     | Visual deck arches up to `~0.96 m` while collider is a flat `y = 0.60 m` box (**sinks `0.36 m`**)                                                      | Replace flat box with 5-segment sloped/arched ramp trimesh or convex chord boxes matching exact deck arch                                                                                                                            |
| 4   | `MarshLakeBridge` boardwalk (`[1]..[8]`)      | **Zero rope-rail / piling colliders** (walk right off planks through ropes/posts)                                                                      | Add thin solid side-rail box colliders aligned to every non-hub boardwalk span (leave entry openings!)                                                                                                                               |
| 5   | `marsh-hub-deck` (`35.0, 0.3, 4.8`)           | `4.8 × 4.8 m` square collider under `2.85 m` octagonal visual deck (**fall through cardinals, invisible air on diagonals, walk through posts**)        | Replace with exact `8`-sided convex/cylinder deck collider (`r=2.85 m`, top `y=0.60 m`) + rail/piling colliders leaving SW & N openings clear                                                                                        |
| 6   | `FogBarrier_B2..B6` stone gate piers          | **Zero colliders** (walk straight through carved pillars when barrier opens)                                                                           | Add solid static box colliders matching every left/right pier (`0.86 × h × 0.86 m`)                                                                                                                                                  |
| 7   | `ShortcutGate_S1`, `S2` stone gate posts      | **Zero colliders** (walk straight through stone posts when gate opens)                                                                                 | Add solid static box colliders matching left/right posts (`0.50 × h × 0.50 m`)                                                                                                                                                       |
| 8   | `BLD_BAKERY` (`scale 0.80`)                   | GLB `[-2.85..+3.99, -2.82..+3.10]` vs collider `[-2.42..+2.42]` (**missing `0.43 m -X`, `0.40 m -Z`, `0.26 m +Z`**)                                    | Expand collider to exact wall/plinth footprint + brick oven annex + bread counter overhang                                                                                                                                           |
| 9   | `BLD_ORCHARD_SHED` (`scale 1.0`)              | GLB `[-2.59..+3.09, -2.29..+2.32]` vs collider `[-2.02..+2.02, -1.72..+1.72]` (**missing `0.57–0.60 m`**)                                              | Match collider boxes tightly to shed body + lean-to footprint                                                                                                                                                                        |
| 10  | `BLD_COTTAGE` (`scale 0.84`)                  | GLB `[-2.78..+2.78, -2.96..+2.96]` vs collider `[-2.42..+2.42, -2.58..+2.58]` (**missing `0.36–0.38 m`**)                                              | Expand collider boxes tightly to stone plinth/wall bounds                                                                                                                                                                            |
| 11  | `BLD_KEEPER_COTTAGE` (`scale 0.86`)           | GLB `[-2.43..+2.43, -2.61..+2.65]` vs collider `[-1.95..+1.95, -2.15..+2.15]` (**missing `0.48–0.50 m`**)                                              | Expand collider boxes AND shift position slightly east/south to remove `0.38 m` clip with Lighthouse                                                                                                                                 |
| 12  | `lighthouse-tower` ↔ `keeper-cottage`         | **Real `0.38 m` overlap** (`dist 4.90 m < 2.85 + 2.43 = 5.28 m`)                                                                                       | Shift `keeper-cottage` out to clean `>= 0.6 m` gap on Lighthouse plateau (verify summit flat pad!)                                                                                                                                   |
| 13  | `orchard-shed` ↔ `pip` (`-26.8, -0.6`)        | `0.60 m` AABB overlap at shed corner                                                                                                                   | Move Pip slightly clear (`~(-27.6, 1.85, 0.8)`) facing lane & player                                                                                                                                                                 |
| 14  | `chapel-mirror-3` ↔ interior stone altar      | **Real `0.06 m` overlap** (`mirror-3` back `-33.70` vs altar front `-33.64`)                                                                           | Reposition `M1/M2/M3` cleanly inside/outside Chapel courtyard as part of the true-LOS mirror puzzle                                                                                                                                  |
| 15  | `PROP_SIGNPOST` (`5.8, 1.6, 29.2`)            | Only `0.14 m` post collider; arrow boards at Mira's head height (`1.18–1.46 m`) pass through                                                           | Add slim arrow-panel box collider (or raise sign slightly above `1.55 m` head clearance)                                                                                                                                             |
| 16  | `dock-ferry` (`PROP_ROWBOAT × 1.42`)          | Slightly undersized collider (`1.42 × 2.75` vs visual `1.49 × 2.93`)                                                                                   | Match collider exactly to scaled hull bounds                                                                                                                                                                                         |
| 17  | Steep-slope instanced trees                   | `buildInstancedClusters()` adds tree trunk colliders **before** `mountInstancedNatureGlbs()` skips `maxDiff > 1.2` (**invisible phantom tree trunks**) | Move collider creation into a single shared filtered placement list so **visuals and colliders are 1:1**                                                                                                                             |
| 18  | `ISLAND_BOUNDARY_WALLS` (`boundaryAssets.ts`) | Low `1.15–1.5 m` visual fences/hedges backed by **`3.4–4.0 m` invisible vertical walls** (`wall-pond-seam` has no visual at all)                       | Raise/dress visual barriers coherently (stacked boulders, bramble hedges, taller timber palisades, visible reed/rock reef at pond seam) and match collider heights naturally (`~1.8–2.2 m` jump-proof, no giant invisible air walls) |
| 19  | `PROP_PATH_LANTERN` (6 instances)             | Only `0.14 m` base cylinder collider; bracket + lantern overhangs `0.60 m`                                                                             | Add clean upper lantern head collider (or raise hook slightly if walk-under intended; keep consistent)                                                                                                                               |
| 20  | `BLD_CHAPEL_RUINS` buttresses/walls           | Outer stone plinth edges slightly exceed side-wall colliders; `chapel-mirror-1/2` sit very tight (`0.1–0.17 m` AABB)                                   | Tighten wall & corner-buttress collider offsets against scaled `BLD_CHAPEL_RUINS.glb` while keeping `2.54 m` portal wide open                                                                                                        |

---

## 6. Phased Execution Roadmap (Gated)

> **How we work:** I execute **one phase at a time**. At the end of each phase, I deliver its verification evidence (build/tests, Asset Studio turnarounds, screenshots/metrics) and **stop to wait for your approval** before moving to the next phase.

---

### Phase 0 · Baseline Alignment & Script Lock _(COMPLETE)_

**Layers:** Prep (All) · **Status:** ✅ Completed.

- **Verified Baseline:** `npm run typecheck`, `npm run lint`, `npm test` (`43/43` across 11 suites), and `npm run build` all pass cleanly.
- **Updated Docs & Copy:** `index.html` (`lang="en-IN"`, _"The Night of Sagar Deep"_), `package.json`, `docs/GAME_DESIGN.md`, and complete `en-IN` `docs/SCRIPT.md` with Indian cast, _Panch Deepam_ lamps, zero dead nodes, and unified sequential Ascension → Sunrise ending.
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 1**.

---

### Phase 1 · Hero Pickups, Broken Asset Rebuilds & Asset Studio Sync _(COMPLETE)_

**Layers:** Layer A (Blender 5.3 + Asset Studio) · **Status:** ✅ Completed & visually verified in Asset Studio.

- **Built & Visually Verified GLBs (zero errors, zero NaNs, grounded cleanly):**
  - `PROP_CRANK_HANDLE.glb` (`1,784` tris, `IdleFloat`) — slatted apple crate + forged steel square socket, brass collar, twine-wrapped wooden grip (`crankHandleProxy.ts` now loads this GLB and hides only `Pickup_Crank` on pickup).
  - `PROP_LAMP_POLE.glb` (`916` tris, `IdleSway`) — ash shepherd's-crook pole, helical leather grip, brass S-scroll bracket & swaying diya cage (`lampPoleProxy.ts` now loads this GLB).
  - `PROP_WINDMILL_CRANK.glb` (`2,384` tris, `CrankTurn`) — upgraded with an empty square iron shaft boss + brass collar so hiding `Spin_HandCrank` in Phase 2 reveals the missing handle slot!
  - `PROP_OIL_FLASK.glb` (`692` tris) — coastal Indian brass _kalash/surahi_ oil & hearth-ember flask with copper band & amber sight-glass jewel.
  - `PROP_KEEPERS_LOGBOOK.glb` (`500` tris) & `PROP_LOG_PAGE.glb` (`216` tris) — open leather journal on oak stand + curled parchment clue with glowing wax seal.
  - `PROP_HARBOR_SHIP.glb` (`1,338` tris, `3` DC, `IdleBob`) — seamless lofted wooden _kotia_-inspired vessel with teal/ochre stripes, billowing curved sails, saffron pennants & glowing mast/bow lanterns.
  - `PROP_MOTH_STONE.glb` (`640` tris, `1` DC) — reduced from **`1,091 KB` → `348 KB`** (68% smaller) with crisp cyan moth runes.
  - `BLD_COTTAGE`, `BLD_BAKERY`, `BLD_ORCHARD_SHED`, `BLD_KEEPER_COTTAGE` — all upgraded with dedicated **`WindowGlow`** emissive material slots ready for Phase 3 night-to-dawn lighting.
- **Asset Studio Sync:** Registered all 11 previously missing active GLBs + all 6 new/rebuilt GLBs + Batch 8 in `src/assets/registry.ts` and `src/assets/types.ts` with Indian names (`Sagar Deep`, `Meera`, `Jugnu`, `Govind Kaka`, `Kavita Didi`, `Karan`, `Hari Dada`, _Panch Deepam_) and accurate statuses.
- **Checks:** `npm run typecheck`, `npm run lint`, `npm test` (`43/43`), `npm run build` all pass; 4-view Asset Studio turnarounds captured for all 8 hero/new props with `0` console errors.
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 2**.

---

### Phase 2 · Zero Pass-Through, Placement & Collision Integrity Pass _(COMPLETE)_

**Layers:** Layer B (World & Physics) · **Status:** ✅ Completed & visually verified (with Rapier physics wireframes).

- **Fixed Collision, Placement & Overlap Issues:**
  - Added missing static colliders for `PROP_CRANK_HANDLE` slatted crate, `PROP_LAMP_POLE` (disabled on pickup & reset cleanly in `switchWorld`/`dispose`), `FogBarrier` stone piers, `ShortcutGate` posts, boardwalk/hub pilings & rope rails, `PROP_SIGNPOST` arrow boards, and `PROP_PATH_LANTERN` overhanging lantern heads.
  - Added explicit `rotationQuat` (`Q_y * Q_x`) support in `PhysicsWorld.ts` so `STRUCT_FOOTBRIDGE`'s 5 contiguous pitched ramp segments follow the real plank arch profile (`y_local = 0.50 + 0.37*(1-t²)`) without rolling sideways.
  - Replaced square `marsh-hub-deck` collider with exact cylindrical deck (`r = 2.85 m`, top flush `y = 0.60 m`) + rail colliders on the 6 closed octagon edges (SW & N entries open).
  - Tightened `BLD_BAKERY`, `BLD_ORCHARD_SHED`, `BLD_COTTAGE`, `BLD_KEEPER_COTTAGE`, `BLD_CHAPEL_RUINS`, and `dock-ferry` colliders to exact scaled GLB bounds.
  - Resolved real world overlaps: `crank-handle-crate` moved to `(-22.6, y, 1.35)`, `pip` moved to `(-27.8, 1.85, 1.15)`, `orchard` apple tree `(-26, 1)` moved to `(-25, 4.5)` (caught visually clipping the Orchard Shed doorway!), `keeper-cottage` moved to `(-0.3, 12.0, -45.2)`, `elian` moved to `(-4.5, 12.0, -42.5)`, `chapel-mirror-1/2/3` moved into the open front courtyard, `PROP_BREAD_STALL` nudged to `(5.4, 1.6, 24.7)`, and `marsh.triggerRadius` bumped `16 → 18` so Marsh teleport lands inside `marsh`.
  - Unified `shouldSkipNatureInstance()` between visual and physics passes to eliminate phantom steep-slope tree colliders.
  - Lowered `ISLAND_BOUNDARY_WALLS` to natural jump-proof heights (`1.85–2.5 m`), dressed `wall-pond-seam` with visible boulders & reeds, aligned `dock-fence`, `orchard-wall`, `hedgerow`, and triple-rail `marsh-barricade` posts/rails visually.
  - Wired exact `node.name === 'Spin_HandCrank'` visibility hook (`setWindmillTurned`) so `PROP_WINDMILL_CRANK` shows an empty square iron shaft boss until the crank handle is installed.
- **Checks & Verification:**
  - `npm run typecheck`, `npm run lint`, `npm test` (**49/49** across 12 suites, including new `tests/unit/worldCollisionParity.test.ts` + `barrierSealing.test.ts`), and `npm run build` all exited `0`.
  - Playwright 6-zone + Rapier wireframe captures passed with **`0` console/page errors** (all 6 zones grounded, `marsh` teleport reports `zone=marsh`, Orchard Shed doorway clear, footbridge wireframe flush along arch, Chapel courtyard mirrors clear of wall & altar).
  - _Phase 6 telemetry note (baseline before optimization):_ Dock `351 DC / 635,706 tris`, Village `272 / 614,140`, Orchard `196 / 586,540`, Marsh `219 / 579,892`, Chapel `171 / 571,042`, Lighthouse `156 / 557,276`.
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 3**.

---

### Phase 3 · Night-to-Sunrise Atmosphere & Visual World Engine _(COMPLETE)_

**Layers:** Layer C (Lighting, Shaders & VFX) · **Status:** ✅ Completed & visually verified across 8 stages (`0` console/page errors).

- **Built & Verified:**
  - **`src/world/AtmosphereController.ts`**: Dynamic sky dome shader progressing smoothly from misty midnight indigo (pinpoint circular twinkling starfield + glowing moon orb framed behind the Lighthouse) → clearing slate → pre-dawn dusty rose twilight → golden sunrise & coastal morning (rising eastern sun orb, ocean/cloud mood tints, `FogExp2` `0.0148 → 0.0024`, fog-matched barrier curtains so night barriers never glow flat white).
  - **Dynamic `WindowGlow` & Lanterns**: All 4 building GLBs (`BLD_COTTAGE`, `BLD_BAKERY`, `BLD_ORCHARD_SHED`, `BLD_KEEPER_COTTAGE`) + porch lanterns + `PROP_PATH_LANTERN` + `HarborShip_Lantern` glow warmly with gentle flicker and dim gracefully in bright morning light.
  - **Chapel celestial shaft sync**: `ChapelBeamVisual.setCelestialColor()` shifts the Sanctuary Mirror sky shaft live from cool silver moonlight → warm sunrise gold.
  - **`src/world/EnergyStreams.ts`**: 5 graceful curved golden spirit ribbons with flowing shader pulses and traveling motes arcing from each lit Great Lamp `L1..L5` directly into `Spin_FresnelLens` (`-6.2, 25.104, -47.2`), softening cleanly in daylight.
  - **Volumetric Lighthouse Fresnel Beam**: Fixed anchor in `IslandWorld.ts` from `lhY + 14.3` to exact **`lhY + 13.244 m`** (`Spin_FresnelLens`), upgraded to dual opposing distance-faded additive shader cones.
  - **`src/world/WorldVfx.ts`**: Drifting Orchard mist banks over `L2` (disperse eastward when `windmillTurned`), 88 waking fireflies (after `L2`, fade in morning), and golden ring + spark ignition bursts on lamp lighting.
  - **Offshore `PROP_HARBOR_SHIP.glb`**: Mounted bobbing in the southern sea haze with glowing cabin/mast lanterns and `setShipSunriseProgress(0..1)` glide into Dock cove.
  - **Debug Atmosphere Override**: Added slider + presets (`Auto`, `Night`, `L2`, `Twil`, `Sun`) in `DebugPanel.ts` and `atmosphereProgress` in `__GAME_DEBUG__`.
- **Checks & Evidence:** `npm run typecheck`, `npm run lint`, `npm test` (**49/49** across 12 suites), `npm run build` all exited `0`; 8-stage Playwright visual checks passed with `0` console/page errors.
- _Phase 6 telemetry note:_ Dock `387 DC / 641,388 tris` (baseline logged for Phase 6 optimization pass).
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 4**.

---

### Phase 4 · Rewritten Story Graph, Dialogue System & Diegetic UI _(COMPLETE)_

**Layers:** Layer D (Narrative & UI) · **Status:** ✅ Completed & visually verified (`0` console/page errors).

- **Implemented & Verified:**
  - **`src/story/storyFlags.ts`, `src/story/StoryState.ts`, `src/data/dialogue.json`**: Full rewritten **Sagar Deep** `en-IN` story graph with Indian coastal cast (`Govind Kaka`, `Kavita Didi`, `Karan`, `Hari Dada`, `Meera`, `Jugnu`), _Panch Deepam_ lamps (`Aangan`, `Bagicha`, `Taal`, `Aastha`, `Usha`), task flags (`has_hearth_ember`, `has_oil_flask`, `read_marsh_log_page`, `read_chapel_logbook`, `turned_L5_valve`, `soul_freed`, `sunrise_complete`), unified `ending_chosen: 'dawn'`, and **zero dead/unreachable nodes** (`dialogueValidator` + new legacy-name guard test).
  - **`src/story/MemoryOverlay.ts`**: Rewritten 4 Echoes (_The First Watch_, _The Keeper's Bond_, _The Night the Light Broke_, _The Curse & The Vow_).
  - **`src/core/SaveSystem.ts`**: Upgraded to **`SAVE_SCHEMA_VERSION = 2`** (`last_lamplighter_save_v2`) with automatic clearing of stale v1 saves.
  - **Diegetic HUD & Translucent Epilogue (`index.html`, `src/styles.css`, `src/story/EndingOverlay.ts`, `src/core/Game.ts`, `src/main.ts`)**: Added **Chapter Badge**, **5-Lamp _Panch Deepam_ meter**, **Key Item Pouch** pills, spotless Title Screen (HUD hidden until Play), and translucent **`Morning Returns`** epilogue banner pinned at the bottom so the live sunlit 3D world remains visible behind it.
  - **Synced Labels & Tests:** Updated `NpcManager.ts`, `islandLayout.ts`, `IslandWorld.ts`, `tests/unit/storyState.test.ts`, `tests/unit/dialogueValidator.test.ts`, `tests/unit/saveSystem.test.ts`, `tests/e2e/story_endings.spec.ts`, and `tests/e2e/island.spec.ts`.
- **Checks & Evidence:** `npm run typecheck`, `npm run lint`, `npm test` (**50/50** across 12 suites), `npm run build` all exit `0`; 4 UI Playwright captures (`0` console/page errors) verified Title Screen, Govind Kaka `en-IN` dialogue, Ch 3 `2/5` golden pips + pouch pill, and translucent `Morning Returns` epilogue over golden sunrise.
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 5**.

---

### Phase 5 · Chapter Puzzles, Gameplay Mechanics & Live Sunrise Finale _(COMPLETE)_

**Layers:** Layer D (Gameplay Integration) · **Status:** ✅ Completed & visually verified (`0` console/page errors).

- **Implemented & Verified:**
  - **Reusable GLB Pickup Loader (`src/world/proxies/storyPickupProxy.ts`)**: Loads `PROP_OIL_FLASK.glb`, `PROP_LOG_PAGE.glb`, and `PROP_KEEPERS_LOGBOOK.glb` with soft pulsing ground halos.
  - **Ch 1 Integration:** Added optional Harbour Buoy notice (`dlg_harbour_notice`) + Bakery brick oven **Hearth Ember** (`PROP_OIL_FLASK.glb` at `(8.6, 1.6, 26.55)`); `Aangan Lamp (L1)` now requires both `has_lamp_pole && has_hearth_ember`.
  - **Ch 2 Integration:** Added Orchard Shed **Gear Oil** flask (`PROP_OIL_FLASK.glb` at `(-25.1, y, 1.45)`); `orchard-crank` now requires both `has_crank_handle && has_oil_flask`, mounts `Spin_HandCrank` visibly on `PROP_WINDMILL_CRANK`, spins gears/sails, and clears the Orchard mist banks before lighting `Bagicha Lamp (L2)`.
  - **Ch 3 Integration:** Added Karan's Bridge Warning (`dlg_Karan_marsh_intro`), upgraded **`MarshPuzzleVisual.ts`** with **lantern-proximity moth rune reveal** (`5.6 m` with lamp pole vs `2.8 m` without) + sinking-stone wobble dip + first-slip `dlg_marsh_stone_wrong`, and placed `PROP_LOG_PAGE.glb` flush on the octagonal Marsh hub deck (`(33.75, 0.605, 5.55)`).
  - **Ch 4 Integration:** Placed `PROP_KEEPERS_LOGBOOK.glb` flush atop the carved stone Chapel altar (`(28.0, 5.94, -34.18)`) behind Sanctuary Mirror `M0` + Lighthouse **heartbeat pulse** on `L5` glass once `lit_L4 && !lit_L5`.
  - **Ch 5 Climax & Strictly Sequential Finale (`src/world/SoulAscensionVfx.ts`, `ThirdPersonCamera.ts`, `NpcManager.ts`, `Game.ts`):**
    - Interactive `LAMP_L5` **Brass Heart Valve** (`Spin_ValveWheel` smoothly spins via `IslandWorld.setL5ValveTurned`) required before igniting `Usha Lamp (L5)`.
    - **Beat 1 · Hari Dada Ascension (`5.0 s`, twilight held at `0.86`):** `NpcManager.setOpacity` dissolves Hari Dada peacefully into 120 spiraling rising golden spirit motes ascending into heaven while the cinematic camera tilts gracefully upward.
    - **Beat 2 · Slow Sunrise & Ship Arrival (`9.5 s`, begins strictly AFTER Beat 1 ends):** Wide camera sweep frames **Sagar Deep**, all 5 golden ribbons, the rising eastern sun, and `PROP_HARBOR_SHIP.glb` gliding safely into Dock cove as `AtmosphereController` melts `0.86 → 1.00`.
    - Displays translucent **`Morning Returns`** epilogue banner over the live sunlit view; **Explore Morning Island** releases the cinematic camera for Morning Free Roam.
- **Checks & Evidence:** `npm run typecheck`, `npm run lint`, `npm test` (**51/51** across 12 suites, including Phase 5 pickup placement assertions in `worldCollisionParity.test.ts`), and `npm run build` all exited `0`. Live Playwright captures verified `02_ch2_gear_oil_and_crank.png`, `03_finale_beat1_ascension.png` (`atmo=0.81, soul_freed=true, sunrise=false`), and `04_finale_beat2_sunrise.png` (`atmo=0.87 -> 1.00`).
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 6**.

---

### Phase 6 · Layered Web Audio Soundscape & Zero-Degradation Optimization _(COMPLETE)_

**Layers:** Layer E (Audio + Performance) · **Status:** ✅ Completed & visually verified (`0` console/page errors; **100% original un-decimated GLBs** preserved; all 6 zones strictly `< 200` DC and `< 300k` tris).

- **Web Audio Ambient & SFX Engine (`src/audio/AudioSystem.ts`):**
  - Dynamic mood-crossfading soundscape: dual-LFO ocean surf, coastal breeze, night crickets (`atmo < 0.72`), periodic distant lost ship foghorn (stops once `Usha Lamp (L5)` lights!), and morning coastal birds (`atmo > 0.84`).
  - Surface-aware footsteps (`wood` pier/boardwalk, `stone` plaza/chapel, `grass`) + tactile SFX: `oilSplash`, `gearTurn`, `mirrorRatchet`, temple-bell `lampLit`, celestial `ascension` chord for Hari Dada's freedom, `harbourBell`, and wet splash `wrongStep`.
- **Zero-Degradation Performance Optimization (100% Original Full-Quality Assets Restored!):**
  - Restored all 16 previously decimated GLBs (`BLD_*`, `NAT_*`, `PROP_CHAPEL_MIRROR`, `PROP_FENCE`, `STRUCT_FOOTBRIDGE`, `STRUCT_PIER`) back to 100% original handcrafted geometry while preserving Phase 1 `WindowGlow` slots and shaft/rune upgrades; removed Blender decimation scripts.
  - Replaced destructive mesh decimation with **zero-loss GPU architecture**:
    - **Cached directional shadow map** (`renderer.shadowMap.autoUpdate = false` in `Game.ts`, invalidated cleanly on GLB load, lamp change, atmosphere shift `> 0.015`, or Meera moving `> 0.18 m`).
    - **4-quadrant spatial static batching** (`IslandWorld.ts`, with `computeBoundingSphere()`) + **4-quadrant spatial `InstancedMesh` splitting** (`islandGlbLoader.ts`) so Three.js hardware frustum culling skips off-screen buildings, trees, rocks, reeds, and fences.
    - **Fog-distance culling** for far-side occluded boulders, marsh reeds/trees, Chapel mirrors, garden beds, distant lamps `L3..L5`, and the Orchard NPC (`pip`) while keeping every hero landmark, cottage, bakery, windmill, lighthouse, and shoreline tree visible.
    - Removed unused `IdleSway` clips on static buildings, stopped `Door_Front` from blocking batching, batched `WindowGlow`/`PorchGlow`/`PathLanternGlow` into 3 single draw calls, batched barrier/shortcut stone piers, collapsed multi-part boats/mirrors/harbour ship, and instanced Chapel courtyard rings + Marsh stone rune rings (alpha-blended for SwiftShader stability).
- **Before / After Telemetry (All 6 Zones — 100% Un-decimated Assets):**

| Zone           |        Before Phase 6 |    Final Zero-Degradation |                   Reduction |
| -------------- | --------------------: | ------------------------: | --------------------------: |
| **Dock**       | 404 DC / 644,168 tris | **158 DC / 270,736 tris** | **−60.9% DC / −58.0% tris** |
| **Village**    | 321 DC / 622,282 tris | **135 DC / 294,610 tris** | **−57.9% DC / −52.6% tris** |
| **Orchard**    | 220 DC / 591,374 tris |  **97 DC / 232,092 tris** | **−55.9% DC / −60.8% tris** |
| **Marsh**      | 254 DC / 587,208 tris |  **92 DC / 229,350 tris** | **−63.8% DC / −60.9% tris** |
| **Chapel**     | 210 DC / 578,576 tris |  **72 DC / 164,220 tris** | **−65.7% DC / −71.6% tris** |
| **Lighthouse** | 166 DC / 561,284 tris |  **52 DC / 146,988 tris** | **−68.7% DC / −73.8% tris** |

- **Checks & Evidence:** `npm run typecheck`, `npm run lint`, `npm test` (**51/51** across 12 suites), `npm run build` all exited `0`. All 6 restored zone screenshots verified clean (`ERRORS: 0 []`).
- **Gate / Done Criteria:** Ready for user approval to begin **Phase 7**.

---

### Phase 7 · Full QA Verification, E2E Suite & Release Polish _(COMPLETE)_

**Layers:** Layer E (Verification & Docs) · **Status:** ✅ Completed & verified (`0` console/page errors; all unit, build, and E2E suites green).

- **Polish & Hidden Developer Mode:**
  - Gated all dev/debug tools behind a secret keyboard shortcut: hides the Title Screen `Asset Studio` link, disables `` ` `` (Debug Panel), `F` (Free Camera), and `1`–`6` (Zone Teleports) until unlocked, adds `Open Asset Studio` inside the Debug Panel, and keeps read-only telemetry for Playwright verification.
  - Deleted unused `src/story/MemoryOverlay.ts`, tightened pier buoy interact radius (`2.5 → 1.65 m`), hid `lamp-L5-valve` once `lit_L5` is lit, and suppressed `#interact-prompt` while `#ending-overlay` is visible so nothing overlaps the `Morning Returns` toast.
  - Completed post-Phase-6 player polish: CC0 audio + distance-attenuated ocean waves, faster walk/run (`3.6 / 6.8 m/s`), clean 2D lighthouse loading screen, first-time-only opening story, minimal top-left HUD, framed parchment dialogue box with auto pointer-lock restore, illustrated *Sagar Deep Coastal Chart* map, Meera coat-flicker/shadow-acne fix, mobile landscape/fullscreen shell with floating joystick & touch controls, Chapel ruin step collider + `PlayerController` `snapToGround` & step-corner fixes (`stepClimb.test.ts`).
- **Automated Verification:**
  - `npm run typecheck` — `0` errors
  - `npm run lint` — `0` errors
  - `npm test` — `13` files / `54` tests passed
  - `npm run build` — succeeded (`dist/`)
  - `npm run test:e2e` — `3/3` Playwright specs passed (`island.spec.ts` enforces `< 200` DC & `< 300k` tris + hidden dev gate, `movement.spec.ts`, `story_endings.spec.ts` verifies Ch 5 → Ascension → Sunrise → reload persistence)
- **Final Telemetry (100% Un-decimated GLBs):** Dock `159 DC / 272,650 tris`, Village `134 DC / 294,470 tris`, Orchard `101 DC / 232,478 tris`, Marsh `97 DC / 230,652 tris`, Chapel `94 DC / 165,718 tris`, Lighthouse `75 DC / 156,000 tris`.
- **Docs Synced:** `README.md`, `ASSETS.md`, `ISSUES.md`, and `docs/REBUILD_PLAN.md` updated to Phase 7 Complete.

---

## 7. Confirmed Design Decisions (Locked in Phase 0)

1. **Meera's 3D Model (`CHAR_MIRA`):** ✅ **Keep existing [miraCharacter.ts](../src/assets/batch1/miraCharacter.ts) as is.**
2. **Chapel Mirror Puzzle:** ✅ **Open front courtyard & portal sightline** — route beams cleanly outside/through the doorway archway with zero solid-wall clipping.
3. **Ending Structure:** ✅ **One single unified ending (sequential):** First **Hari Dada** thanks Meera and ascends peacefully to heaven; **only after he ascends** does the sun slowly rise over Sagar Deep and break the curse.
4. **Save Format:** ✅ **Bump to `SAVE_SCHEMA_VERSION = 2`** (clean fresh start for the redesigned story; safely resets legacy v1 saves).
5. **Cultural Flavour & Language:** ✅ **Indian coastal taste & `en-IN` (Indian English)** — authentic names (_Sagar Deep_, _Meera_, _Jugnu_, _Govind Kaka_, _Kavita Didi_, _Karan_, _Hari Dada_, _Panch Deepam_: _Aangan, Bagicha, Taal, Aastha, Usha_) and natural `en-IN` spellings (`harbour`, `colour`, `honour`, `centre`, `traveller`, `fulfil`, `towards`, `grey`, `recognise`, `realise`).
