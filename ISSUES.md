# Known Issues & Hand-Test Notes

## Final Phase 7 Measured Metrics (1280×720, Full-Detail Un-Decimated GLBs)

All 6 zones pass the strict `< 200` draw calls and `< 300,000` triangles budgets using 100% original un-decimated Blender GLBs (zero mesh degradation):

| Zone (view) | Draw Calls | Triangles | Budget Target |
| --- | ---: | ---: | --- |
| Harbour Dock | 159 | 272,650 | `< 200` DC, `< 300k` tris |
| Village Square | 134 | 294,470 | `< 200` DC, `< 300k` tris |
| Orchard & Windmill | 101 | 232,478 | `< 200` DC, `< 300k` tris |
| Sagar Taal Marsh | 97 | 230,652 | `< 200` DC, `< 300k` tris |
| Aastha Chapel Ruins | 94 | 165,718 | `< 200` DC, `< 300k` tris |
| Lighthouse Hill | 75 | 156,000 | `< 200` DC, `< 300k` tris |

## Automated Verification Status (Phase 7)

- `npm run typecheck` — `0` errors
- `npm run lint` — `0` errors
- `npm test` — `13` test files, `54` tests passed (including `stepClimb.test.ts`, `barrierSealing.test.ts`, `worldCollisionParity.test.ts`, `dialogueValidator.test.ts`)
- `npm run build` — succeeded (`dist/`)
- `npm run test:e2e` — `3/3` Playwright E2E specs passed (`island.spec.ts`, `movement.spec.ts`, `story_endings.spec.ts`), `0` console/page errors

## Known Notes / Platform Limitations

- **iOS Safari element fullscreen:** iOS Safari does not expose the element Fullscreen API on phones, so the mobile Resume gate enforces **landscape orientation** on iOS Safari while enforcing **landscape + fullscreen** on Android Chrome and other Fullscreen-capable mobile browsers.
- **Desktop GPU verification:** Automated Playwright checks ran under headless ANGLE/SwiftShader; run a quick visual/frame-rate pass on your target laptop GPU and physical phone to fine-tune look sensitivity or volume to taste.
- **Developer tools hidden by default:** Debug Panel, Free Camera, Zone Teleports, and the Asset Studio link are locked/hidden for regular players and unlock only via a hidden keyboard shortcut.
- **Minor scenic note:** Two small coastal cliff boulders sit slightly proud on the steep Lighthouse flank when viewed from Chapel Ruins.
- **Compat WASM bundle size:** `@dimforge/rapier3d-compat@0.21.0` inlines WASM into the main JS chunk (`~4.67 MB` raw / `~1.77 MB` gzip).
- **TypeScript 6.0.3 pin:** `typescript-eslint@8.77.0` requires `< 6.1.0`.
- **Vite native config loader warning:** Vite emits a non-fatal warning about extensionless imports in `vite.config.ts` and `src/story/dialogueValidator.ts`; left unchanged so strict `tsc --noEmit` passes cleanly.

## Manual Release Verification Checklist

1. Confirm smooth `60 fps` on your desktop GPU and physical phone (landscape).
2. **Fresh Start:** Verify clean 2D lighthouse loading screen → first-time-only 3-beat opening story → clean title screen (no dev/debug UI visible).
3. **Chapter 1:** Talk to Govind Kaka on the dock → pick up Hari Dada's lamp pole & hearth ember → light *Aangan Lamp (L1)*.
4. **Chapter 2:** Collect crank handle + gear oil → turn windmill crank → mist clears → light *Bagicha Lamp (L2)*.
5. **Chapter 3:** Cross *Sagar Taal Marsh* stones (verify fireflies all night) → read torn log page → retrieve reed wick → light *Taal Lamp (L3)*.
6. **Chapter 4:** Walk smoothly up the Chapel ruin steps (no jump required) → rotate Sanctuary Mirror `M0` + Courtyard Mirrors `M1`–`M3` → light *Aastha Lamp (L4)*.
7. **Chapter 5 & Unified Finale:** Turn brass heart valve → light *Usha Lamp (L5)* → speak with Hari Dada → watch ascension into golden motes → watch slow sunrise & arriving *kotia* ship → return to sunlit morning free roam.
8. **Reload Persistence:** Reload after completion (or mid-finale) and verify returning players skip the opening story and resume cleanly with zero stuck transition.
9. **Mobile Controls:** Test floating left joystick (walk `3.6 m/s`), `Run` toggle (`6.8 m/s`), right swipe camera, pinch-to-zoom, clean `Talk`/`Light`/`Rotate` action pill, exiting fullscreen/rotating to portrait (shows Resume gate), and tapping Resume.
