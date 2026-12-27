# Known Issues & Hand-Test Notes

## Latest Measured Metrics (1280×720, Headless Chromium SwiftShader — NOT a real GPU)

- **Mira idle vibration:** Fixed (`0.000000 m` Y spread across 15 consecutive Dock frames; `camY` spread `0.00003 m`).
- **Pre-Stage C snapshot with 33 GLBs + Mira + multi-type boundary assets:**

| Zone (view) | Draw Calls | Triangles | Budget Target |
| --- | ---: | ---: | --- |
| Village Square | 234 | 576,904 | `< 200` DC, `< 300k` tris |
| Orchard & Windmill | 180 | 554,098 | — |
| Hollowmere Marsh | 199 | 551,030 | — |
| Chapel Ruins | 151 | 542,350 | — |

## Known Issues / Limitations

- **Hardware GPU 60 fps not yet verified:** All browser checks ran under CPU SwiftShader WebGL, not a real desktop GPU.
- **Draw calls & triangles still over target budget:** Current scene sits at `~151–234` draw calls (Dock was `~292` before boundary polish) and `~542k–576k` triangles vs `< 200` DC / `< 300k` tris. A dedicated mesh/LOD/instancing optimization pass is still needed (so [island.spec.ts](./tests/e2e/island.spec.ts)'s `drawCalls < 200` assertion will fail until then).
- **Stage C & Stage D Playwright visual/E2E runs pending clean host CPU:** `npm run typecheck`, `npm run lint`, `npm test` (`43/43`), and `npm run build` all pass with zero errors. Stage A and Stage B Playwright runs passed with zero console errors; during Stage C and D, headless SwiftShader timed out while two existing `chrome.exe` processes consumed heavy host CPU (`383 s` and `324 s` CPU time). Re-run `tests/e2e/story_endings.spec.ts` when host CPU is free.
- **Compat WASM bundle size:** `@dimforge/rapier3d-compat@0.21.0` inlines WASM into a single ~4.57 MB minified JS chunk (~1.74 MB gzip).
- **TypeScript 6.0.3 pin:** `typescript-eslint@8.77.0` requires `< 6.1.0`.
- **Vite native config loader warning:** Vite prints a non-fatal warning about extensionless imports in `vite.config.ts` / `dialogueValidator.ts`; left extensionless so strict `tsc --noEmit` passes cleanly without modifying `tsconfig.json`.

## Manual Verification Checklist (End-to-End Phase 3)

1. Confirm steady `60 fps` at 1080p on your desktop GPU with debug panel (`` ` ``).
2. **Chapter 1:** Start New Game → talk to Bram (Dock) → B2 opens → walk to Square → talk to Nila → pick up Elian's lamp pole by the well → light `L1` → view `mem_01_voice` → B3 opens.
3. **Chapter 2:** Enter Orchard (`3` or walk) → pick up the crank handle on the crate outside the Orchard Shed (`-24.5, y, 0.25`) → turn `PROP_WINDMILL_CRANK` (sails begin spinning) → light `L2` → view `mem_02_trade` → B4 opens.
4. **Chapter 3:** Enter Marsh (`4` or walk) → verify amber-ringed safe stones save progress while wrong stones fade Mira back to the hub post → light `L3` → view `mem_03_first_fog` → B5 + `S1` open.
5. **Chapter 4:** Enter Chapel (`5` or walk) → read Moth Stone → rotate all 3 brass mirrors until amber beam reaches `L4` → light `L4` → view `mem_04_promise` (truth reveal) → B6 + `S2` open.
6. **Chapter 5:** Climb Lighthouse Hill (`6` or walk) → light `L5` → Elian appears → test **both endings** (`Come home with me.` → *The Light Kept Home*, and `You can rest now.` → *The Quiet Morning*).
7. **Pause & Save:** Press `Esc` to verify sensitivity, invert-Y, volume, text speed, and `Restart from Checkpoint`. Reload mid-puzzle and confirm `Continue` restores exact mirror angles, checkpoint, and story flags.
8. **Debug:** Open `` ` `` and test `C1`–`C5` jumps, live flag checkboxes, `Solve Puzzle`, and `Reset Save`.
