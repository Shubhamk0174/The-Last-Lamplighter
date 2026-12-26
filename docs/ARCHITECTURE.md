# Architecture — Phase 1

## Folder Layout

```text
src/
├── config/gameConfig.ts        # Single typed source of all tuning numbers
├── core/
│   ├── EventBus.ts             # Strongly typed pub/sub event bus
│   ├── FixedStepLoop.ts        # 60 Hz accumulator, delta clamp, render alpha
│   └── Game.ts                 # Lifecycle orchestration & full disposal
├── input/
│   ├── actions.ts              # Semantic action snapshots & event map
│   └── InputManager.ts         # DOM events -> actions, pointer lock handling
├── physics/
│   ├── PhysicsWorld.ts         # Rapier3D compat WASM init, helpers, shape-cast
│   └── PhysicsDebugRenderer.ts # Live Rapier wireframe overlay
├── player/
│   ├── movementMath.ts         # Pure math helpers (unit-tested)
│   ├── PlayerController.ts     # KinematicCharacterController, coyote/buffer, respawn
│   └── PlayerVisual.ts         # Decoupled capsule mesh (GLB-swappable)
├── camera/
│   └── ThirdPersonCamera.ts    # Orbit, zoom, damping, sphere-cast pull-in/ease-out
├── world/
│   ├── gridTexture.ts          # Procedural 1 m grid & signage CanvasTextures
│   └── TestCourse.ts           # Greybox course, colliders, lights, fog
├── debug/
│   └── DebugPanel.ts           # Backquote telemetry overlay & live config sliders
└── main.ts                     # WebGL2 check, loading/error UI, bootstrap
```

## Simulation & Rendering Loop

- **Fixed 60 Hz physics step** (`FixedStepLoop`) with accumulator and clamped frame delta (`maxFrameDeltaSec = 0.1 s`, `maxSubStepsPerFrame = 6`) so tab switches cannot trigger a spiral of death.
- **Frame-rate-independent rendering** interpolates `prevFeetPos`/`currFeetPos` and `prevYawRad`/`currYawRad` using `alpha = accumulator / fixedDt` for smooth motion on 120/144 Hz screens.
- Camera follow, zoom, and collision easing use exponential damping (`1 - Math.exp(-rate * dt)`).

## Physics & Movement Separation

- `PlayerController` owns only the Rapier kinematic capsule body (`radius = 0.25 m`, `totalHeight = 1.35 m`) and `KinematicCharacterController`.
- `PlayerVisual` is a pure Three.js `Group` driven solely by interpolated `{ position, yawRad }` transforms so a GLB model can drop in later without touching physics code.
- Pure movement/jump equations live in `movementMath.ts` with zero DOM or WASM dependencies for fast unit testing.
- Steep slope sliding (> 45°) augments Rapier's `minSlopeSlideAngle` with an explicit downhill tangent acceleration to prevent snagging on steep ramps like the 60° wedge.

## Camera Collision Avoidance

- Each frame casts a `0.20 m` sphere (`world.castShape`) from the player pivot along the camera boom vector up to the damped zoom distance, excluding the player collider and sensors.
- On obstruction, distance pulls in rapidly and hard-caps below `hit.distance - padding` so the camera never clips geometry even for a single frame.
- When cleared, distance eases out smoothly (`collisionEaseOutDamping = 6`).

## Resource Disposal

- `Game.dispose()` stops `requestAnimationFrame`, removes all DOM/window listeners, clears the `EventBus`, disposes Three.js geometries, materials, textures, and lights, removes the character controller, frees the Rapier WASM `World`, and calls `renderer.dispose()`.
- Uses `THREE.PCFShadowMap` (r186+ replacement for deprecated `PCFSoftShadowMap`).

## Read-Only Telemetry Hook

- `window.__GAME_DEBUG__()` exposes a read-only snapshot (position, velocity, grounded, sliding, slope, camera distance, draw calls, triangles, step count) for automated Playwright checks and is deleted on `dispose()`.
