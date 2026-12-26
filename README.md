# The Last Lamplighter

**Phase 2: World Greybox (Hollowmere Island)** — a ~120 × 120 m stylized low-poly greybox island built with Three.js, TypeScript, Vite, and Rapier3D (`KinematicCharacterController`), featuring 6 zones, 5 great lamps, fog barriers, 2 unlockable shortcuts, instanced foliage/rocks, a top-down map view, zone banners, deep-water respawn fade, and a live switcher back to the Phase 1 test course.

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
| Mouse                        | Orbit camera (pointer lock)                               |
| Scroll wheel                 | Zoom camera (`2.5 m` – `6.0 m`)                           |
| `M`                          | Toggle top-down Hollowmere Island map                     |
| `1` – `6`                    | Teleport to zone 1 (Dock) – 6 (Lighthouse Hill) _(debug)_ |
| `` ` `` (backquote)          | Toggle debug panel (lamps, barriers, timer, world switch) |
| `Esc`                        | Release pointer lock / pause overlay                      |

## Docs

- [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) — Concept, zones, progression, phases
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Technical architecture & batching
- [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md) — Full 45-image reference inventory & notes
- [ASSETS.md](./ASSETS.md) — Procedural & library asset inventory
- [ISSUES.md](./ISSUES.md) — Known issues & manual verification checklist
