# The Last Lamplighter

A third-person, story-driven 3D exploration game built with Three.js, TypeScript, Vite, and Rapier3D (`KinematicCharacterController`).

**Current State (Step 0 — Stabilising before Phase 3):** Hollowmere Island features 6 sealed zones, 5 great lamps, fog barriers `B2`–`B6`, unlockable shortcuts `S1`–`S2`, 33 Blender-authored GLBs via `IslandGlbLibrary`, Mira's articulated procedural proxy (`miraCharacter.ts` + `leatherSatchel.ts`), continuous natural boundary walls, deep-water respawn fade, a top-down map, free camera, and a live switcher back to the Phase 1 test course. 4 rigged NPC GLBs (`CHAR_BAKER`, `CHAR_BOY`, `CHAR_FERRYMAN`, `CHAR_KEEPER_GHOST`) are committed and awaiting Phase 3 placement.

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in a desktop browser with WebGL2 support.

## Scripts

| Command             | Purpose                                                   |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Start Vite dev server                                     |
| `npm run build`     | Production build to `dist/`                               |
| `npm run preview`   | Preview built `dist/` bundle                              |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`)                  |
| `npm run lint`      | ESLint (strict type-checked + Prettier compat)            |
| `npm run format`    | Format with Prettier                                      |
| `npm test`          | Run Vitest unit tests                                     |
| `npm run test:e2e`  | Run Playwright E2E specs (Hollowmere Island + TestCourse) |

## Controls

| Input                        | Action                                                    |
| ---------------------------- | --------------------------------------------------------- |
| `W` `A` `S` `D` / Arrow keys | Move relative to camera                                   |
| `Shift`                      | Run (`4.5 m/s`; walk is `2.2 m/s`)                        |
| `Space`                      | Jump (`~0.8 m`, `120 ms` coyote time & jump buffer)       |
| `Mouse`                      | Orbit camera (pointer lock)                               |
| `Scroll`                     | Zoom camera (`2.5 m` – `6.0 m`)                           |
| `M`                          | Toggle top-down Hollowmere Island map                     |
| `F`                          | Toggle free camera (fly & inspect)                        |
| `1` – `6`                    | Teleport to zone 1 (Dock) – 6 (Lighthouse Hill) _(debug)_ |
| `` ` `` (backquote)          | Toggle debug panel (lamps, barriers, timer, world switch) |
| `Esc`                        | Release pointer lock / pause overlay                      |

## Docs

- [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) — Concept, zones, progression, phases
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Technical architecture & batching
- [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md) — Full 45-image reference inventory & notes
- [docs/SCRIPT.md](./docs/SCRIPT.md) — Draft Phase 3 dialogue & memories script
- [ASSETS.md](./ASSETS.md) — Active GLBs, kept procedural proxies, NPC GLBs
- [ISSUES.md](./ISSUES.md) — Baseline metrics, known issues & verification checklist
