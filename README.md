# The Last Lamplighter

A third-person, story-driven 3D exploration game built with Three.js, TypeScript, Vite, and Rapier3D (`KinematicCharacterController`).

**Current State (Phase 3 Complete — Game Systems):** Fully playable from the title screen through all 5 chapters to either equal ending (*The Light Kept Home* / *The Quiet Morning*). Features Hollowmere Island's 6 sealed zones, 5 Great Lamps, fog barriers `B2`–`B6`, unlockable shortcuts `S1`–`S2`, multi-type natural boundaries, 33 Blender-authored GLBs, 4 rigged NPCs (`Bram`, `Nila`, `Pip`, `Elian`), guiding moth `Wick`, Mira's articulated procedural proxy (`miraCharacter.ts` + `leatherSatchel.ts`), carved-wood/parchment dialogue UI with build-time JSON validation, single-action `E` interaction with raycast LOS, resettable puzzles for Chapters 2–4 with 60 s hints, replaceable memory vignette overlays, versioned `localStorage` autosave (`Continue` + in-page `New Game` confirm), pause menu with live settings, Web Audio placeholder hooks, and full debug chapter/flag/puzzle controls.

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in a desktop browser with WebGL2 support.

## Scripts

| Command             | Purpose                                                   |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Start Vite dev server (validates `dialogue.json`)         |
| `npm run build`     | Production build to `dist/` (validates `dialogue.json`)   |
| `npm run preview`   | Preview built `dist/` bundle                              |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`)                  |
| `npm run lint`      | ESLint (strict type-checked + Prettier compat)            |
| `npm run format`    | Format with Prettier                                      |
| `npm test`          | Run Vitest unit tests (43 tests across 11 suites)         |
| `npm run test:e2e`  | Run Playwright E2E specs (island, movement, story endings)|

## Controls

| Input                        | Action                                                    |
| ---------------------------- | --------------------------------------------------------- |
| `W` `A` `S` `D` / Arrow keys | Move relative to camera                                   |
| `Shift`                      | Run (`4.5 m/s`; walk is `2.2 m/s`)                        |
| `Space`                      | Jump (`~0.8 m`, `120 ms` coyote time & jump buffer)       |
| `E`                          | Interact / Advance dialogue / Advance memory              |
| `1` / `2` (in dialogue)      | Pick dialogue choice                                      |
| `Mouse`                      | Orbit camera (pointer lock)                               |
| `Scroll`                     | Zoom camera (`2.5 m` – `6.0 m`)                           |
| `M`                          | Toggle top-down Hollowmere Island map                     |
| `F`                          | Toggle free camera (fly & inspect)                        |
| `1` – `6`                    | Teleport to zone 1 (Dock) – 6 (Lighthouse Hill) _(debug)_ |
| `` ` `` (backquote)          | Toggle debug panel (chapters, flags, solve, reset save)   |
| `Esc`                        | Pause menu (resume, settings, restart from checkpoint)    |

## Docs

- [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) — Concept, zones, progression, phases
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Technical architecture & batching
- [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md) — Full 45-image reference inventory & notes
- [docs/SCRIPT.md](./docs/SCRIPT.md) — Complete Phase 3 dialogue & memory script
- [ASSETS.md](./ASSETS.md) — Active GLBs, kept procedural proxies, NPC GLBs
- [ISSUES.md](./ISSUES.md) — Latest metrics, known issues & verification checklist
