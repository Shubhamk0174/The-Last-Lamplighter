# Known Issues & Hand-Test Notes

## Known Issues / Limitations

- **Pointer lock in sandboxed / headless environments:** Headless Chromium may reject or ignore `requestPointerLock()` unless triggered by a real user gesture in a normal desktop window. Keyboard movement, jumping, and debug panel work regardless; mouse orbit requires manual testing in a regular desktop browser.
- **Large compat WASM bundle size:** `@dimforge/rapier3d-compat@0.21.0` inlines its WebAssembly binary as base64, producing a single ~4.9 MB minified JS chunk (~1.8 MB gzip). Acceptable for Phase 1; later phases can switch to dynamic import or split vendor chunks (or `@dimforge/rapier3d` with Vite WASM plugin) to speed initial paint.
- **TypeScript 6.0.3 pin:** `typescript@7.1.2` is currently latest on npm, but `typescript-eslint@8.77.0` requires `typescript >=4.8.4 <6.1.0`. Revisit once `typescript-eslint` adds native TS 7 support.
- **Unlit camera-facing sign edge case:** Signboards are readable on both front and back faces, with no collision volume, so players can walk straight past them at ramp/stair entrances.
- **No mid-air animation or lantern sway yet:** Deferred to later phases when Mira's GLB model is added.

## Manual Verification Checklist

1. Walk/run (`WASD`, Arrows, `Shift`) in all directions including diagonals; verify speed matches `2.2` / `4.5 m/s` in the debug panel and diagonals are not faster.
2. Orbit camera with mouse, zoom with scroll wheel (`2.5–6.0 m`), press `Esc` to verify pointer lock releases cleanly and click to resume.
3. Walk up & down the `20°`, `35°`, and `45°` ramps — verify no bounce/jitter going downhill.
4. Walk into the `60°` ramp — verify Mira slides down cleanly without climbing or getting stuck.
5. Walk up & down `0.15 m` and `0.30 m` stairs — verify smooth autostep and downhill snap.
6. Try walking into the `0.50 m` ledge — verify it blocks autostep and jumping clears it cleanly.
7. Test the `1.0 m`, `1.6 m`, and `2.2 m` gaps, plus coyote time / jump buffer feel.
8. Traverse the `0.60 m` narrow path and `1.85 m` low tunnel — verify head collision on jump and camera pull-in/ease-out with zero clipping.
9. Turn sharply inside the tight corners maze — verify no wall sticking and no camera clipping behind walls.
10. Walk into the respawn pit (`y < -8 m`) — verify respawn returns Mira to the last safe grounded spot on the rim.
11. Toggle `` ` `` debug panel, enable physics wireframe (check colliders match visuals), tweak live sliders, and test Reset Tuning Defaults.
12. Test on a 120/144 Hz display (or resize browser window & switch tabs briefly) to verify smooth interpolation and no delta-spike teleporting.
