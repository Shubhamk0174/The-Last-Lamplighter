# The Last Lamplighter

Phase 1: **Movement Foundation** — a greybox 3D test course built with Three.js, TypeScript, Vite, and Rapier3D (`KinematicCharacterController`) to nail Mira's movement feel and third-person camera before starting world building.

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in a desktop browser with WebGL2 support.

## Scripts

| Command             | Purpose                                            |
| ------------------- | -------------------------------------------------- |
| `npm run dev`       | Start Vite dev server                              |
| `npm run build`     | Production build to `dist/`                        |
| `npm run preview`   | Preview built `dist/` bundle                       |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`)           |
| `npm run lint`      | ESLint (strict type-checked + Prettier compat)     |
| `npm run format`    | Format with Prettier                               |
| `npm test`          | Run Vitest unit tests                              |
| `npm run test:e2e`  | Run Playwright E2E test against production preview |

## Controls

| Input                        | Action                                          |
| ---------------------------- | ----------------------------------------------- |
| `W` `A` `S` `D` / Arrow keys | Move relative to camera                         |
| `Shift`                      | Run (4.5 m/s; walk is 2.2 m/s)                  |
| `Space`                      | Jump (~0.8 m, 120 ms coyote time & jump buffer) |
| Mouse                        | Orbit camera (pointer lock)                     |
| Scroll wheel                 | Zoom camera (2.5 m – 6.0 m)                     |
| `` ` `` (backquote)          | Toggle debug panel & live tuning sliders        |
| `Esc`                        | Release pointer lock / pause overlay            |

## Docs

- [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) — Concept, character, phases
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Technical architecture & data flow
- [ASSETS.md](./ASSETS.md) — Third-party & procedural asset inventory
- [ISSUES.md](./ISSUES.md) — Known issues & items to verify by hand
