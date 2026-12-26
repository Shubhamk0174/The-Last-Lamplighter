# Architecture — Phase 2

## Folder Layout

```text
src/
├── config/gameConfig.ts        # Single typed source of all tuning numbers
├── core/
│   ├── EventBus.ts             # Strongly typed pub/sub event bus
│   ├── FixedStepLoop.ts        # 60 Hz accumulator, delta clamp, render alpha
│   └── Game.ts                 # Orchestration, world switcher, respawn fade, disposal
├── input/
│   ├── actions.ts              # Semantic action snapshots & event map
│   └── InputManager.ts         # DOM events -> actions, pointer lock, M / 1–6 / `
├── physics/
│   ├── PhysicsWorld.ts         # Rapier3D compat WASM world, boxes/cylinders/trimesh
│   └── PhysicsDebugRenderer.ts # Live Rapier wireframe overlay
├── player/
│   ├── movementMath.ts         # Pure math helpers (unit-tested)
│   ├── PlayerController.ts     # KinematicCharacterController, safe-surface filtering, teleport
│   └── PlayerVisual.ts         # Decoupled capsule mesh (GLB-swappable)
├── camera/
│   └── ThirdPersonCamera.ts    # Orbit, zoom, damping, sphere-cast pull-in/ease-out
├── world/
│   ├── islandLayout.ts         # Typed data model, heightfield, paths, structures, scatter
│   ├── IslandState.ts          # Zone triggers, ordered lamps, fog barriers, shortcuts
│   ├── IslandWorld.ts          # Greybox island builder, InstancedMesh, static batching
│   ├── gridTexture.ts          # Phase 1 procedural 1 m grid & signage textures
│   └── TestCourse.ts           # Phase 1 greybox test course (switchable in debug)
├── debug/
│   ├── DebugPanel.ts           # Telemetry, wireframe, sliders, lamps, timer, teleports
│   └── TopDownMap.ts           # Offscreen-baked 2D map with live player arrow & labels
└── main.ts                     # WebGL2 check, loading/error UI, bootstrap
```

## Island Data & Physics Parity

- `sampleIslandHeight(x, z)` in `islandLayout.ts` drives **both** the `112 × 112` Three.js terrain mesh and the Rapier `trimesh` collider identically — zero visual/physics mismatch.
- Every structure/prop stores an `assetId` matching `docs/ART_REFERENCE.md` for future GLB swaps without changing gameplay or collision code.
- Repeated trees, rocks, fences, reeds, boardwalk segments, and stepping stones use `THREE.InstancedMesh`.
- Static non-animated greybox structures are merged into a single vertex-colored `BufferGeometry` (`IslandStructuresBatched`) at build time via `mergeGeometries`, keeping draw calls at **34–58** across the whole island (target `< 200`). Note: the emissive filter checks `mat.emissive.getHex() !== 0` (not `emissiveIntensity > 0`, which defaults to `1` in Three.js).
- Unstable surfaces (stepping stones, rocks, lamp bases, roofs) register in `unsafeColliderHandles` so `PlayerController` never saves a respawn safe point on them.
- Falling below `DEEP_WATER_RESPAWN_Y` (`-1.05 m`) triggers a smooth dark fade overlay and returns Mira to the current zone's canonical safe point.

## Pointer Lock & Debug/Map Overlays

- Opening the Debug Panel (`` ` ``) or Top-Down Map (`M`) releases pointer lock **without** pausing the scene so buttons/sliders remain immediately interactive.
- Inside `pointerLockChanged`, if a browser grants pointer lock asynchronously while either overlay is already visible, it is immediately released again to eliminate race conditions.

## World Switching & Disposal

- Switching between **Hollowmere Island** and the **Phase 1 Test Course** cleanly stops the loop, disposes the active player controller, world meshes/materials/geometries/lights, and frees the Rapier WASM `World` before initializing the target world.
