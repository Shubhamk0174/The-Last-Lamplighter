# Known Issues & Hand-Test Notes

## Known Issues / Limitations

- **Hardware GPU 60 fps not yet measured:** Headless Chromium tests ran under CPU SwiftShader WebGL (~13–14 fps). Scene complexity is well under budget (`34–58` draw calls, `~36–38k` triangles across the entire island), so verify steady `60 fps` at 1080p on your desktop GPU.
- **Full path walk times not manually timed in real-time browser:** Unit tests verify exact polyline lengths and slopes at `2.2 m/s` (`dock → square` in `15–25 s`, full loop in `2.5–3.5 min`, slopes `< 30°`), and automated tests verified zone landings + dock water respawn. Manually walking every path, shortcut, and marsh stepping stone with the built-in **Path Timer** is recommended.
- **Art style inconsistencies in `reference_image/`:** See [docs/ART_REFERENCE.md](./docs/ART_REFERENCE.md) for the two competing styles (faceted low-poly vs hand-inked), two Mira turnarounds, windmill/mirror/boardwalk/boat mismatches, and missing references to resolve before Phase 4.
- **Compat WASM bundle size:** `@dimforge/rapier3d-compat@0.21.0` inlines WASM as base64 into a single ~4.98 MB minified JS chunk (~1.83 MB gzip). Acceptable for greybox phases.
- **TypeScript 6.0.3 pin:** `typescript@7.1.2` is currently latest on npm, while `typescript-eslint@8.77.0` requires `<6.1.0`.
- **Simple barrier visuals & natural boundary tuning:** Fog barriers are currently translucent rectangular curtains; flanking rocks can be tightened if any clever jump slips around a corner.

## Manual Verification Checklist

1. Confirm steady `60 fps` at 1080p with debug panel (`` ` ``) showing `34–58` draw calls and `~36–38k` triangles.
2. Start at Dock (`1`), start the **Path Timer**, walk to Village Square (`2`), and confirm measured time is `15–25 s`.
3. Use `Next Step` / lamp toggles to unlock `B2`–`B6`, `S1` (`L3`), and `S2` (`L4`); confirm barriers hide/disable and lamp halos + lighthouse rotating beam illuminate.
4. Walk the full main loop (`1 → 2 → 3 → 4 → 5 → 6 → 2`) with the **Path Timer** and verify `2.5–3.5 min`, smooth slopes, no stuck corners, and no camera clipping behind cottages, trees, chapel walls, or lighthouse.
5. Walk off the Dock pier and Marsh boardwalk/stepping stones into deep water and verify the short dark fade respawns Mira on solid ground (not on a stepping stone).
6. Open the **Top-Down Map (`M`)** and verify zone labels, Mira's directional arrow, barriers, lamps, and shortcuts update live.
7. Test **Switch to Test Course** (and back to **Island**) via the debug panel to confirm clean transitions and zero console errors.
