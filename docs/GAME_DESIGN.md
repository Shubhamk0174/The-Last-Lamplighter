# Game Design — The Last Lamplighter (_The Night of Sagar Deep_)

> **Language & Cultural Direction:** Natural **Indian English (`en-IN`)** spellings (`harbour`, `colour`, `honour`, `centre`, `traveller`, `fulfil`, `towards`, `grey`, `recognise`, `realise`) and warm coastal Indian character/place naming throughout.

## Concept

A third-person, story-driven 3D exploration mystery built for desktop browsers (keyboard and mouse).

- **Protagonist:** **Meera**, a 12-year-old apprentice lamplighter (`1.35 m` tall — keeping the existing procedural `miraCharacter.ts`).
- **Guide Spirit:** **Jugnu** (amber moth messenger — never speaks).
- **Setting:** **Sagar Deep** (_"Lamp of the Sea"_), a misty coastal island (~120 × 120 m) surrounded by dark water.
- **Premise:** For years, the kindly soul of old keeper **Hari Dada** kept the lighthouse glowing by drawing energy from the island's **Five Great Lamps (_Panch Deepam_)**. Days ago, a cold Shadow Tide snuffed out the lamps one by one. Cut off from their warmth, Hari Dada withered inside the dark tower, ships became stranded offshore, and perpetual misty night blanketed Sagar Deep.
- **Goal:** Solve each district's restoration task, relight all five Great Lamps, free **Hari Dada** so he ascends peacefully to heaven, and **watch the sun slowly rise over Sagar Deep** — one unified, heartfelt ending.
- **Tone & Style:** Quiet, atmospheric, stylized low-poly look shifting dynamically from **misty midnight → indigo twilight → golden sunrise**.
- **Combat:** None.

## Cast

| Character       | Asset ID                   | Location                 | Role                                                           |
| --------------- | -------------------------- | ------------------------ | -------------------------------------------------------------- |
| **Meera**       | `CHAR_MIRA` _(procedural)_ | Player                   | 12-year-old apprentice lamplighter                             |
| **Jugnu**       | `CRIT_AMBER_MOTH`          | Follows objective        | Amber guide moth carrying Hari Dada's last spark               |
| **Govind Kaka** | `CHAR_FERRYMAN`            | Dock pier                | Veteran boatman watching stranded ships beyond the reef        |
| **Kavita Didi** | `CHAR_BAKER`               | Village Square           | Village baker tending the dimming hearth oven                  |
| **Karan**       | `CHAR_BOY`                 | Orchard / Marsh entrance | Curious boy who knows about the spare crank and sinking stones |
| **Hari Dada**   | `CHAR_KEEPER_GHOST`        | Lighthouse Hill          | Devoted keeper's soul, freed to heaven once `L5` ignites       |

## Sagar Deep Zones & Progression

| #   | Zone                   | Center `(x, z)` | Elevation                             | Great Lamp                        | Barrier / Unlock             |
| --- | ---------------------- | --------------- | ------------------------------------- | --------------------------------- | ---------------------------- |
| 1   | **Dock**               | `(0, 50)`       | `+0.6 m` pier                         | —                                 | Open at start                |
| 2   | **Village Square**     | `(0, 25)`       | `+1.6 m`                              | `L1` **Aangan Lamp** (_Hearth_)   | `B2` (opens via Govind Kaka) |
| 3   | **Orchard & Windmill** | `(-35, 0)`      | `+1.8 m` / `+4.6 m` mill rise         | `L2` **Bagicha Lamp** (_Harvest_) | `B3` (opens w/ `L1`)         |
| 4   | **Sagar Taal Marsh**   | `(35, 5)`       | `+0.5 m` boardwalk / `-1.3 m` pockets | `L3` **Taal Lamp** (_Stillness_)  | `B4` (opens w/ `L2`)         |
| 5   | **Chapel Ruins**       | `(28, -30)`     | `+4.8 m`                              | `L4` **Aastha Lamp** (_Faith_)    | `B5` (opens w/ `L3`)         |
| 6   | **Lighthouse Hill**    | `(-5, -45)`     | `+12.0 m` (`28 m` peak)               | `L5` **Usha Lamp** (_Dawn_)       | `B6` (opens w/ `L4`)         |

- **Shortcut `S1` (Village ↔ Chapel Spine):** unlocks when **`L3`** is lit.
- **Shortcut `S2` (Orchard ↔ Lighthouse Switchback):** unlocks when **`L4`** is lit.
- **Pacing (verified by unit tests at `2.2 m/s`):** Dock → Village Square `15–25 s`; full main loop `2.5–3.5 min`. All main paths are `≥ 2.4 m` wide with slopes strictly `< 30°`.

## Unified Ending (Sequential)

1. Once `L5` (_Usha Lamp_) ignites via the brass heart valve and Meera's pole, the Lighthouse beam erupts cleanly across the bay.
2. **Hari Dada** appears radiant, thanks Meera with warmth, and **ascends peacefully to heaven** in a pillar of golden motes.
3. **Only after Hari Dada ascends**, the curse breaks and **the sun slowly rises** across Sagar Deep — dissolving the mist, turning the sky golden-blue, and guiding the stranded harbour ship safely home.
4. Meera remains on sunlit morning Sagar Deep for post-sunrise free roam with joyful villager lines.

## Active Rebuild Roadmap (see [REBUILD_PLAN.md](./REBUILD_PLAN.md))

- **Phase 0 (current):** Baseline checks, doc alignment, locked decisions & `en-IN` [SCRIPT.md](./SCRIPT.md).
- **Phase 1:** Blender 5.3 hero pickups, broken asset rebuilds, new story props & full Asset Studio sync.
- **Phase 2:** Zero pass-through, overlap & collision parity pass.
- **Phase 3:** Dynamic Night → Twilight → Golden Sunrise engine, 5 energy streams & Fresnel beam fix.
- **Phase 4:** Rewritten `en-IN` story graph, zero dead dialogue nodes, `SaveSystem` v2 & diegetic HUD.
- **Phase 5:** Chapter 1–5 puzzle upgrades, valve + `L5` climax, Soul Ascension → slow Sunrise sequence.
- **Phase 6:** Layered Web Audio soundscape & `< 200` DC / `< 300k` tris optimization.
- **Phase 7:** Full QA verification, Playwright E2E suite, Asset Studio turnarounds & release polish.
