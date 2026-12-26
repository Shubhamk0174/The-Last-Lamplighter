import * as THREE from 'three';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { cloneGameConfig, type GameConfig } from '../config/gameConfig';
import { DebugPanel } from '../debug/DebugPanel';
import type { InputEventMap } from '../input/actions';
import { InputManager } from '../input/InputManager';
import { PhysicsDebugRenderer } from '../physics/PhysicsDebugRenderer';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { PlayerController, type PlayerTelemetry } from '../player/PlayerController';
import { PlayerVisual } from '../player/PlayerVisual';
import { TestCourse } from '../world/TestCourse';
import { EventBus } from './EventBus';
import { FixedStepLoop } from './FixedStepLoop';

export interface GameUiElements {
  canvas: HTMLCanvasElement;
  playOverlay: HTMLElement;
  playButton: HTMLButtonElement;
  hudHint: HTMLElement;
  debugContainer: HTMLElement;
}

export interface GameDebugSnapshot {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  player: PlayerTelemetry;
  cameraDistance: number;
  cameraYawRad: number;
  cameraPitchRad: number;
  pointerLocked: boolean;
  playing: boolean;
  stepCount: number;
}

declare global {
  interface Window {
    __GAME_DEBUG__?: () => GameDebugSnapshot;
  }
}

/**
 * Top-level orchestrator for Phase 1. Wires rendering, physics, input, player,
 * camera, test course, debug panel, fixed-step loop, and clean disposal.
 */
export class Game {
  private readonly config: GameConfig;
  private readonly ui: GameUiElements;
  private readonly events = new EventBus<InputEventMap>();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly physics: PhysicsWorld;
  private readonly physicsDebug: PhysicsDebugRenderer;
  private readonly testCourse: TestCourse;
  private readonly player: PlayerController;
  private readonly playerVisual: PlayerVisual;
  private readonly camera: ThirdPersonCamera;
  private readonly input: InputManager;
  private readonly debugPanel: DebugPanel;
  private readonly loop: FixedStepLoop;

  private readonly onResizeBound: () => void;
  private readonly onPlayClickBound: () => void;
  private readonly onCanvasClickBound: () => void;
  private readonly onContextLostBound: (event: Event) => void;
  private readonly unsubscribeEvents: (() => void)[] = [];

  private playing = false;
  private keepPlayingOnUnlock = false;
  private smoothedFps = 60;
  private lastFrameTimeMs = 16.67;
  private disposed = false;

  private constructor(ui: GameUiElements, physics: PhysicsWorld, config: GameConfig) {
    this.ui = ui;
    this.config = config;
    this.physics = physics;

    this.renderer = new THREE.WebGLRenderer({
      canvas: ui.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, config.renderer.maxPixelRatio),
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    // PCFShadowMap replaces deprecated PCFSoftShadowMap (deprecated since Three r186).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();

    this.testCourse = new TestCourse(this.scene, this.physics, this.config);
    this.physicsDebug = new PhysicsDebugRenderer(this.scene);

    this.player = new PlayerController(this.physics, this.config);
    this.playerVisual = new PlayerVisual(this.scene, this.config);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera = new ThirdPersonCamera(this.config, this.physics, this.player.collider, aspect);
    this.camera.snapToTarget(this.config.player.spawnPosition);

    // Sync initial visual transform before first frame renders.
    const initialTransform = this.player.getInterpolatedTransform(1);
    this.playerVisual.sync(initialTransform, false);

    this.input = new InputManager(ui.canvas, this.events);
    this.input.setActive(false);

    this.debugPanel = new DebugPanel(ui.debugContainer, this.config, {
      onToggleWireframe: (enabled) => {
        this.physicsDebug.setVisible(enabled);
      },
      onConfigChanged: () => {
        this.player.syncControllerSettings();
      },
    });

    this.unsubscribeEvents.push(
      this.events.on('toggleDebug', () => {
        this.debugPanel.toggle();
        if (this.debugPanel.isVisible && this.input.isPointerLocked) {
          // Release pointer lock so debug sliders/toggles are clickable without pausing the scene.
          this.keepPlayingOnUnlock = true;
          this.input.exitPointerLock();
        }
      }),
      this.events.on('pointerLockChanged', (locked) => {
        if (locked) {
          this.keepPlayingOnUnlock = false;
          return;
        }
        if (this.keepPlayingOnUnlock) {
          this.keepPlayingOnUnlock = false;
          return;
        }
        if (this.playing) {
          // Esc released pointer lock: pause smoothly and show overlay again.
          this.setPlaying(false);
        }
      }),
    );

    this.onResizeBound = () => {
      this.handleResize();
    };
    this.onPlayClickBound = () => {
      this.setPlaying(true);
      this.input.requestPointerLock();
      this.ui.canvas.focus();
    };
    this.onCanvasClickBound = () => {
      if (this.playing && !this.input.isPointerLocked && !this.debugPanel.isVisible) {
        this.input.requestPointerLock();
      }
    };
    this.onContextLostBound = (event) => {
      event.preventDefault();
      this.loop.stop();
    };

    window.addEventListener('resize', this.onResizeBound);
    this.ui.playButton.addEventListener('click', this.onPlayClickBound);
    this.ui.canvas.addEventListener('click', this.onCanvasClickBound);
    this.ui.canvas.addEventListener('webglcontextlost', this.onContextLostBound);

    this.loop = new FixedStepLoop({
      fixedStepHz: this.config.physics.fixedStepHz,
      maxFrameDeltaSec: this.config.physics.maxFrameDeltaSec,
      maxSubStepsPerFrame: this.config.physics.maxSubStepsPerFrame,
      onFixedUpdate: (fixedDt) => {
        this.fixedUpdate(fixedDt);
      },
      onRender: (alpha, clampedDt, rawDt) => {
        this.render(alpha, clampedDt, rawDt);
      },
    });

    // Minimal read-only telemetry accessor for automated Playwright tests.
    window.__GAME_DEBUG__ = () => this.getDebugSnapshot();
  }

  static async create(ui: GameUiElements): Promise<Game> {
    const config = cloneGameConfig();
    const physics = await PhysicsWorld.create(config);
    return new Game(ui, physics, config);
  }

  start(): void {
    this.ui.playOverlay.classList.remove('hidden');
    this.ui.hudHint.classList.remove('hidden');
    // Render one immediate frame so the test course shows crisply behind the overlay.
    this.renderer.render(this.scene, this.camera.camera);
    this.loop.start();
  }

  getDebugSnapshot(): GameDebugSnapshot {
    return {
      fps: this.smoothedFps,
      frameTimeMs: this.lastFrameTimeMs,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      player: this.player.getTelemetry(),
      cameraDistance: this.camera.distance,
      cameraYawRad: this.camera.yaw,
      cameraPitchRad: this.camera.pitch,
      pointerLocked: this.input.isPointerLocked,
      playing: this.playing,
      stepCount: this.loop.stepCount,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.loop.stop();
    if (window.__GAME_DEBUG__) {
      delete window.__GAME_DEBUG__;
    }

    window.removeEventListener('resize', this.onResizeBound);
    this.ui.playButton.removeEventListener('click', this.onPlayClickBound);
    this.ui.canvas.removeEventListener('click', this.onCanvasClickBound);
    this.ui.canvas.removeEventListener('webglcontextlost', this.onContextLostBound);

    for (const unsubscribe of this.unsubscribeEvents) {
      unsubscribe();
    }
    this.unsubscribeEvents.length = 0;
    this.events.clear();

    this.debugPanel.dispose();
    this.input.dispose();
    this.playerVisual.dispose();
    this.player.dispose();
    this.physicsDebug.dispose();
    this.testCourse.dispose();
    this.physics.dispose();
    this.renderer.dispose();
  }

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    this.input.setActive(playing);
    this.ui.playOverlay.classList.toggle('hidden', playing);
    if (!playing) {
      this.loop.resetAccumulator();
    }
  }

  private handleResize(): void {
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.config.renderer.maxPixelRatio),
    );
    this.renderer.setSize(width, height, false);
    this.camera.setAspect(width / height);
  }

  private fixedUpdate(fixedDt: number): void {
    const tickInput = this.input.consumeFixedTickInput();
    this.player.fixedUpdate(fixedDt, tickInput, this.camera.yaw);
    this.physics.step(fixedDt);
  }

  private render(alpha: number, clampedDt: number, rawDt: number): void {
    const transform = this.player.getInterpolatedTransform(alpha);
    const playerTelemetry = this.player.getTelemetry();
    this.playerVisual.sync(transform, playerTelemetry.sliding);

    const cameraInput = this.input.consumeCameraInput();
    this.camera.update(clampedDt, transform.position, cameraInput);

    this.physicsDebug.update(this.physics);
    this.renderer.render(this.scene, this.camera.camera);

    if (rawDt > 1e-5) {
      const instantFps = Math.min(240, 1 / rawDt);
      this.smoothedFps = this.smoothedFps * 0.9 + instantFps * 0.1;
      this.lastFrameTimeMs = rawDt * 1000;
    }

    this.debugPanel.update(
      {
        fps: this.smoothedFps,
        frameTimeMs: this.lastFrameTimeMs,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        player: playerTelemetry,
        cameraDistance: this.camera.distance,
      },
      performance.now(),
    );
  }
}
