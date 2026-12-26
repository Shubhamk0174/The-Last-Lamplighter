# Game Design — The Last Lamplighter

## Concept

A third-person, story-driven 3D exploration game for desktop browsers (keyboard and mouse).

- **Protagonist:** Mira, a 12-year-old apprentice lamplighter (`1.35 m` tall).
- **Setting:** **Hollowmere Island**, a small foggy island (~120 × 120 m) surrounded by water.
- **Goal:** Relight five great lamps across the island.
- **Tone & Style:** Quiet, atmospheric, stylized low-poly look.
- **Combat:** None.

## Development Phases

1. **Movement Foundation (complete):** Greybox test course, `1.35 m` capsule controller, third-person orbit camera with sphere shape-cast collision, debug panel, unit & E2E tests.
2. **World Greybox (complete):** Full untextured Hollowmere Island with 6 zones, typed layout data, instanced props, static mesh batching, fog barriers, 2 shortcuts, deep-water respawn fade, top-down map, and debug progression controls.
3. **Interaction, Dialogue, Quests, Save** _(not started)_
4. **Vertical Slice with Final Art** _(not started)_
5. **World Art** _(not started)_
6. **Story and Audio** _(not started)_
7. **Polish and Release** _(not started)_

## Hollowmere Island Zones & Progression

| #   | Zone               | Center `(x, z)` | Elevation                             | Great Lamp          | Barrier / Unlock     |
| --- | ------------------ | --------------- | ------------------------------------- | ------------------- | -------------------- |
| 1   | Dock               | `(0, 50)`       | `+0.6 m` pier                         | —                   | Open at start        |
| 2   | Village Square     | `(0, 25)`       | `+1.6 m`                              | `L1` (Bell Lamp)    | `B2` (opens Step 1)  |
| 3   | Orchard & Windmill | `(-35, 0)`      | `+1.8 m` / `+4.6 m` mill rise         | `L2` (Vine Lamp)    | `B3` (opens w/ `L1`) |
| 4   | Hollowmere Marsh   | `(35, 5)`       | `+0.5 m` boardwalk / `-1.3 m` pockets | `L3` (Marsh Lamp)   | `B4` (opens w/ `L2`) |
| 5   | Chapel Ruins       | `(28, -30)`     | `+4.8 m`                              | `L4` (Gothic Lamp)  | `B5` (opens w/ `L3`) |
| 6   | Lighthouse Hill    | `(-5, -45)`     | `+12.0 m` (`28 m` peak)               | `L5` (Fresnel Lamp) | `B6` (opens w/ `L4`) |

- **Shortcut `S1` (Village ↔ Chapel Spine):** unlocks when **`L3`** is lit.
- **Shortcut `S2` (Orchard ↔ Lighthouse switchback):** unlocks when **`L4`** is lit.
- **Pacing (verified by unit tests at `2.2 m/s`):** Dock → Village Square `15–25 s`; full main loop `2.5–3.5 min`. All main paths are `≥ 2.4 m` wide with slopes strictly `< 30°`.
