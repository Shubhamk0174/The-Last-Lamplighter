# Game Design — The Last Lamplighter

## Concept

A third-person, story-driven 3D exploration game for desktop browsers (keyboard and mouse).

- **Protagonist:** Mira, a 12-year-old apprentice lamplighter (`1.35 m` tall).
- **Setting:** A small foggy island (~120 × 120 m).
- **Goal:** Relight five great lamps across the island.
- **Tone & Style:** Quiet, atmospheric, stylized low-poly look.
- **Combat:** None.

## Development Phases

1. **Movement Foundation (current):** Greybox test course, capsule character (`1.35 m` tall, `0.25 m` radius), Rapier `KinematicCharacterController`, third-person orbit camera with collision avoidance, debug panel, and tests.
2. **World Greybox** _(not started)_
3. **Interaction, Dialogue, Quests, Save** _(not started)_
4. **Vertical Slice with Final Art** _(not started)_
5. **World Art** _(not started)_
6. **Story and Audio** _(not started)_
7. **Polish and Release** _(not started)_

## Phase 1 Movement Pillars

- Predictable, grounded feel with smooth acceleration/deceleration and camera-relative movement (normalized diagonals).
- Crisp jumping (~0.8 m apex) aided by 120 ms coyote time, 120 ms jump buffering, and heavier gravity while falling.
- Honest terrain rules: climb slopes up to 45°, slide decisively on steeper slopes, automatically step up 0.30 m stairs, snap cleanly to ground walking downhill.
- Forgiving exploration: falling below the world respawns Mira at her last safe grounded point.
- Camera never clips walls or ground: sphere shape-cast pulls in immediately on obstruction and eases out gently when clear.
