import { describe, expect, it } from 'vitest';
import { cloneGameConfig } from '../../src/config/gameConfig';
import { PhysicsWorld } from '../../src/physics/PhysicsWorld';
import { PlayerController } from '../../src/player/PlayerController';

describe('step climbing, flush-ledge jumping & steep slopes', () => {
  it('walks smoothly up the two 0.20 m Chapel ruin entrance steps without jumping or sliding', async () => {
    const cfg = cloneGameConfig();
    cfg.player.spawnPosition = { x: 28, y: 4.82, z: -23.5 };
    const phys = await PhysicsWorld.create(cfg);
    // Flat courtyard ground (top y = 4.80)
    phys.createStaticBox({
      halfExtents: { x: 10, y: 0.5, z: 10 },
      position: { x: 28, y: 4.3, z: -25 },
    });
    // Chapel floor slab (top y = 5.20, front edge z = -25.70) & lower step (top y = 5.00, z in [-25.72, -25.24])
    phys.createStaticBox({
      halfExtents: { x: 4.65, y: 0.2, z: 5.44 },
      position: { x: 28, y: 5.0, z: -31.14 },
    });
    phys.createStaticBox({
      halfExtents: { x: 1.62, y: 0.1, z: 0.24 },
      position: { x: 28, y: 4.9, z: -25.48 },
    });

    const player = new PlayerController(phys, cfg);
    let sawSlide = false;
    for (let i = 0; i < 75; i += 1) {
      player.fixedUpdate(
        1 / 60,
        { moveX: 0, moveY: 1, run: false, jumpHeld: false, jumpPressed: false },
        0,
      );
      phys.step(1 / 60);
      if (player.getTelemetry().sliding) sawSlide = true;
    }

    const end = player.getTelemetry();
    expect(sawSlide).toBe(false);
    expect(end.position.y).toBeGreaterThan(5.18);
    expect(end.position.z).toBeLessThan(-26.2);
    phys.dispose();
  });

  it('clears a 0.40 m vertical ledge when jumping while pressed flush against it', async () => {
    const cfg = cloneGameConfig();
    cfg.player.spawnPosition = { x: 0, y: 0.02, z: 1.5 };
    const phys = await PhysicsWorld.create(cfg);
    phys.createStaticBox({
      halfExtents: { x: 10, y: 0.5, z: 10 },
      position: { x: 0, y: -0.5, z: 0 },
    });
    // Solid 0.40 m high ledge with NO intermediate step (front edge z = 0)
    phys.createStaticBox({
      halfExtents: { x: 4, y: 0.2, z: 3 },
      position: { x: 0, y: 0.2, z: -3 },
    });

    const player = new PlayerController(phys, cfg);
    // Walk until pressed flush against the ledge (z ≈ 0.27).
    for (let i = 0; i < 60; i += 1) {
      player.fixedUpdate(
        1 / 60,
        { moveX: 0, moveY: 1, run: false, jumpHeld: false, jumpPressed: false },
        0,
      );
      phys.step(1 / 60);
    }
    expect(player.getTelemetry().position.z).toBeGreaterThan(0.2);

    // Jump while continuing to push forward!
    for (let i = 0; i < 45; i += 1) {
      player.fixedUpdate(
        1 / 60,
        { moveX: 0, moveY: 1, run: false, jumpHeld: false, jumpPressed: i === 0 },
        0,
      );
      phys.step(1 / 60);
    }

    const end = player.getTelemetry();
    expect(end.position.y).toBeGreaterThan(0.38);
    expect(end.position.z).toBeLessThan(-0.3);
    phys.dispose();
  });

  it('still slides down a real 60-degree steep slope', async () => {
    const cfg = cloneGameConfig();
    cfg.player.spawnPosition = { x: 0, y: 2.5, z: 0 };
    const phys = await PhysicsWorld.create(cfg);
    phys.createStaticBox({
      halfExtents: { x: 10, y: 0.5, z: 10 },
      position: { x: 0, y: -0.5, z: 0 },
    });
    const angle = (60 * Math.PI) / 180;
    phys.createStaticBox({
      halfExtents: { x: 4, y: 0.2, z: 4 },
      position: { x: 0, y: 2.0, z: 0 },
      rotationEuler: { x: angle, y: 0, z: 0 },
    });

    const player = new PlayerController(phys, cfg);
    let sawSlide = false;
    for (let i = 0; i < 40; i += 1) {
      player.fixedUpdate(
        1 / 60,
        { moveX: 0, moveY: 0, run: false, jumpHeld: false, jumpPressed: false },
        0,
      );
      phys.step(1 / 60);
      if (player.getTelemetry().sliding) sawSlide = true;
    }

    expect(sawSlide).toBe(true);
    phys.dispose();
  });
});
