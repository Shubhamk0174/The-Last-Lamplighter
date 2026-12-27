# The Last Lamplighter

A third-person, story-driven 3D exploration game built with Three.js, TypeScript, Vite, and Rapier3D (`KinematicCharacterController`).

**Current State (Phase 7 Complete):** Fully playable on desktop and mobile landscape from the 2D lighthouse loading screen and first-time opening story through all 5 chapters to the unified sequential finale (Hari Dada ascends peacefully into golden motes, then sunrise breaks as the stranded *kotia* ship sails home, returning straight into sunlit morning free roam). Features Sagar Deep's 6 sealed zones, the 5 Great Lamps (*Panch Deepam*: *Aangan*, *Bagicha*, *Taal*, *Aastha*, *Usha*), fog barriers `B2`–`B6`, unlockable shortcuts `S1`–`S2`, 44 Blender-authored full-detail GLBs, 4 rigged NPCs (`Govind Kaka`, `Kavita Didi`, `Karan`, `Hari Dada`), guide moth `Jugnu`, Meera's articulated procedural character (`miraCharacter.ts` + `leatherSatchel.ts`), framed parchment dialogue UI with `en-IN` copy and build-time JSON validation, single-action `E` interaction with raycast LOS, illustrated *Sagar Deep Coastal Chart* map (`M`), dynamic CC0 ambient soundtrack & distance-attenuated ocean waves, responsive mobile floating joystick & touch controls with landscape/fullscreen resume gate, versioned `localStorage` autosave (`SAVE_SCHEMA_VERSION = 2`), and zero-degradation performance (`52–159` DC / `156k–294k` tris across all 6 zones).

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in a browser with WebGL2 support. On desktop, Play/Continue requests optional fullscreen; on phones, gameplay runs in landscape fullscreen with a Resume gate if exited or rotated.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server (validates `dialogue.json`) |
| `npm run build` | Production build to `dist/` (validates `dialogue.json`) |
| `npm run preview` | Preview built `dist/` bundle |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint (strict type-checked + Prettier compat) |
| `npm run format` | Format with Prettier |
| `npm run format:check` | Check Prettier formatting |
| `npm test` | Run Vitest unit tests (54 tests across 13 suites) |
| `npm run test:e2e` | Run Playwright E2E specs (island, movement, story endings) |

## Controls

### Desktop

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / Arrow keys | Move relative to camera |
| `Shift` | Run (`6.8 m/s`; walk is `3.6 m/s`) |
| `Space` | Jump (`~0.8 m`, `120 ms` coyote time & jump buffer) |
| `E` | Interact / Advance dialogue / Skip event camera |
| `1` / `2` (in dialogue) | Pick dialogue choice |
| `Mouse` | Orbit camera (pointer lock auto-restored after overlays) |
| `Scroll` | Zoom camera (`2.5 m` – `6.0 m`) |
| `M` | Toggle illustrated Sagar Deep coastal chart map |
| `Esc` | Close map / skip event camera / Pause menu |

### Mobile (Landscape)

| Gesture | Action |
| --- | --- |
| Drag left side | Floating analog joystick (walk `0–3.6 m/s`) |
| Tap `Run` | Toggle sprint (`6.8 m/s`) |
| Drag right side | Camera look with flick inertia |
| Two-finger pinch (right side) | Zoom camera |
| Tap `Jump` / context pill | Jump / Interact (`Talk`, `Light`, `Rotate`, `Turn`, `Read`, `Take`) |
| Top-right chips | Recenter camera, Map, Pause |

## Docs

- [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md) — Concept, zones, progression, phases
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Technical architecture & batching
- [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md) — Full 45-image reference inventory & notes
- [docs/SCRIPT.md](./docs/SCRIPT.md) — Complete `en-IN` dialogue & finale script
- [docs/REBUILD_PLAN.md](./docs/REBUILD_PLAN.md) — Completed phased rebuild log (Phases 0–7)
- [ASSETS.md](./ASSETS.md) — Active GLBs, kept procedural proxies, NPC GLBs
- [ISSUES.md](./ISSUES.md) — Final Phase 7 metrics & manual release checklist
- [public/assets/audio/LICENSES.md](./public/assets/audio/LICENSES.md) — CC0 audio attribution
