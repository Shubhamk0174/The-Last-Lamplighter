import * as THREE from 'three';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { cloneGameConfig, type GameConfig } from '../config/gameConfig';
import { DebugPanel, type WorldMode } from '../debug/DebugPanel';
import { TopDownMap } from '../debug/TopDownMap';
import type { InputEventMap } from '../input/actions';
import { InputManager } from '../input/InputManager';
import { PhysicsDebugRenderer } from '../physics/PhysicsDebugRenderer';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { PlayerController, type PlayerTelemetry } from '../player/PlayerController';
import { PlayerVisual } from '../player/PlayerVisual';
import { InteractionSystem } from '../interaction/InteractionSystem';
import {
  DialogueSystem,
  type DialogueUiElements,
} from '../story/DialogueSystem';
import {
  createInitialStoryFlags,
  deriveObjectiveText,
  selectBramDialogueId,
  selectNilaDialogueId,
  selectPipDialogueId,
  type StoryFlags,
} from '../story/storyFlags';
import {
  DEEP_WATER_RESPAWN_Y,
  ISLAND_LAMPS,
  ISLAND_ZONES,
  type LampId,
  type ShortcutId,
  type ZoneId,
} from '../world/islandLayout';
import { IslandState } from '../world/IslandState';
import { IslandWorld } from '../world/IslandWorld';
import { NpcManager, type NpcId } from '../world/NpcManager';
import { createLampPoleProxy, type LampPoleProxyHandle } from '../world/proxies/lampPoleProxy';
import { TestCourse } from '../world/TestCourse';
import { EventBus } from './EventBus';
import { FixedStepLoop } from './FixedStepLoop';

export interface GameUiElements {
  canvas: HTMLCanvasElement;
  playOverlay: HTMLElement;
  playButton: HTMLButtonElement;
  hudHint: HTMLElement;
  debugContainer: HTMLElement;
  mapOverlay: HTMLElement;
  zoneBanner: HTMLElement;
  zoneBannerTitle: HTMLElement;
  zoneBannerSubtitle: HTMLElement;
  respawnFade: HTMLElement;
  objectiveHud: HTMLElement;
  objectiveText: HTMLElement;
  interactPrompt: HTMLElement;
  interactLabel: HTMLElement;
  dialogue: DialogueUiElements;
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
  cameraPos: { x: number; y: number; z: number };
  freeCam: boolean;
  pointerLocked: boolean;
  playing: boolean;
  stepCount: number;
  worldMode: WorldMode;
  currentZone: ZoneId | null;
  litLamps: LampId[];
  openBarriers: ZoneId[];
  openShortcuts: ShortcutId[];
  progressionStep: number;
  pathTimerSec: number;
  glbsLoaded: boolean;
  dialogueOpen: boolean;
  dialogueNodeId: string | null;
  interactTarget: string | null;
  storyFlags: StoryFlags;
  objective: string;
}

declare global {
  interface Window {
    __GAME_DEBUG__?: () => GameDebugSnapshot;
  }
}

/**
 * Top-level orchestrator for Phase 1 & 2. Supports cleanly switching between
 * Hollowmere Island (default) and the Phase 1 greybox Test Course.
 */
export class Game {
  private readonly config: GameConfig;
  private readonly ui: GameUiElements;
  private readonly events = new EventBus<InputEventMap>();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly physicsDebug: PhysicsDebugRenderer;
  private readonly playerVisual: PlayerVisual;
  private readonly input: InputManager;
  private readonly debugPanel: DebugPanel;
  private readonly topDownMap: TopDownMap;
  private readonly islandState = new IslandState();
  private readonly storyFlags: StoryFlags = createInitialStoryFlags();
  private readonly interaction: InteractionSystem;
  private readonly dialogue: DialogueSystem;
  private readonly loop: FixedStepLoop;

  private physics: PhysicsWorld;
  private player: PlayerController;
  private camera: ThirdPersonCamera;
  private islandWorld: IslandWorld | null = null;
  private npcManager: NpcManager | null = null;
  private lampPoleProxy: LampPoleProxyHandle | null = null;
  private testCourse: TestCourse | null = null;
  private worldMode: WorldMode = 'island';

  private readonly onResizeBound: () => void;
  private readonly onPlayClickBound: () => void;
  private readonly onCanvasClickBound: () => void;
  private readonly onContextLostBound: (event: Event) => void;
  private readonly unsubscribeEvents: (() => void)[] = [];

  private playing = false;
  private keepPlayingOnUnlock = false;
  private smoothedFps = 60;
  private lastFrameTimeMs = 16.67;
  private pathTimerSec = 0;
  private pathTimerRunning = false;
  private zoneBannerTimerId: number | null = null;
  private respawnFadeTimerId: number | null = null;
  private disposed = false;

  private constructor(
    ui: GameUiElements,
    physics: PhysicsWorld,
    config: GameConfig,
    initialMode: WorldMode,
  ) {
    this.ui = ui;
    this.config = config;
    this.physics = physics;
    this.worldMode = initialMode;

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
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    // PCFShadowMap replaces deprecated PCFSoftShadowMap (deprecated since Three r186).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.physicsDebug = new PhysicsDebugRenderer(this.scene);
    this.playerVisual = new PlayerVisual(this.scene, this.config);

    this.interaction = new InteractionSystem(ui.interactPrompt, ui.interactLabel);
    this.dialogue = new DialogueSystem(ui.dialogue, {
      getFlags: () => this.storyFlags,
      onFlagsChanged: () => {
        this.applyStoryFlagsToWorld();
      },
      onOpen: () => {
        this.input.setDialogueMode(true);
        this.interaction.setSuppressed(true);
        this.ui.hudHint.classList.add('hidden');
        if (this.input.isPointerLocked) {
          this.keepPlayingOnUnlock = true;
          this.input.exitPointerLock();
        }
      },
      onClose: () => {
        this.input.setDialogueMode(false);
        this.interaction.setSuppressed(false);
        this.ui.hudHint.classList.remove('hidden');
        this.npcManager?.setTalking(null);
        this.camera.setDialogueFocus(null);
      },
    });

    // Construct active world, player, and camera.
    const built = this.mountWorldObjects(this.worldMode, this.physics);
    this.player = built.player;
    this.camera = built.camera;

    this.input = new InputManager(ui.canvas, this.events);
    this.input.setActive(false);

    this.topDownMap = new TopDownMap(ui.mapOverlay);
    this.applyStoryFlagsToWorld();

    this.debugPanel = new DebugPanel(ui.debugContainer, this.config, {
      onToggleWireframe: (enabled) => {
        this.physicsDebug.setVisible(enabled);
      },
      onConfigChanged: () => {
        this.player.syncControllerSettings();
      },
      onToggleMap: () => {
        this.toggleMap();
      },
      onToggleFreeCam: () => {
        this.toggleFreeCam();
      },
      onSwitchWorld: () => {
        void this.switchWorld(this.worldMode === 'island' ? 'test-course' : 'island');
      },
      onTeleportZone: (index) => {
        this.teleportToZone(index);
      },
      onAdvanceProgression: () => {
        this.islandState.advanceProgression();
        this.islandWorld?.syncState(this.islandState);
      },
      onUnlockAll: () => {
        this.islandState.unlockAll();
        this.islandWorld?.syncState(this.islandState);
      },
      onResetProgression: () => {
        this.islandState.resetProgression();
        this.islandWorld?.syncState(this.islandState);
      },
      onToggleLamp: (lampId, lit) => {
        this.islandState.setLampLit(lampId, lit);
        this.islandWorld?.syncState(this.islandState);
      },
      onTogglePathTimer: () => {
        this.pathTimerRunning = !this.pathTimerRunning;
      },
      onResetPathTimer: () => {
        this.pathTimerSec = 0;
        this.pathTimerRunning = false;
      },
    });

    this.unsubscribeEvents.push(
      this.events.on('toggleDebug', () => {
        this.debugPanel.toggle();
        if (this.debugPanel.isVisible && this.input.isPointerLocked) {
          this.keepPlayingOnUnlock = true;
          this.input.exitPointerLock();
        }
      }),
      this.events.on('toggleMap', () => {
        this.toggleMap();
      }),
      this.events.on('toggleFreeCam', () => {
        this.toggleFreeCam();
      }),
      this.events.on('interact', () => {
        if (!this.dialogue.isOpen) {
          this.interaction.triggerActive();
        }
      }),
      this.events.on('dialogueAdvance', () => {
        this.dialogue.advance();
      }),
      this.events.on('dialogueChoice', (idx) => {
        this.dialogue.chooseIndex(idx);
      }),
      this.events.on('dialogueNav', (delta) => {
        this.dialogue.moveChoiceSelection(delta);
      }),
      this.events.on('teleportZone', (index) => {
        this.teleportToZone(index);
      }),
      this.events.on('pointerLockChanged', (locked) => {
        if (locked) {
          if (this.debugPanel.isVisible || this.topDownMap.isVisible || this.camera.isFreeCam) {
            // Guard against async pointer-lock grant arriving after debug/map/free-cam opened.
            this.keepPlayingOnUnlock = true;
            this.input.exitPointerLock();
            return;
          }
          this.keepPlayingOnUnlock = false;
          return;
        }
        if (this.keepPlayingOnUnlock) {
          this.keepPlayingOnUnlock = false;
          return;
        }
        if (this.playing && !this.camera.isFreeCam) {
          this.setPlaying(false);
        }
      }),
    );

    this.onResizeBound = () => {
      this.handleResize();
    };
    this.onPlayClickBound = () => {
      this.setPlaying(true);
      if (!this.debugPanel.isVisible && !this.topDownMap.isVisible) {
        this.input.requestPointerLock();
      }
      this.ui.canvas.focus();
    };
    this.onCanvasClickBound = () => {
      if (
        this.playing &&
        !this.input.isPointerLocked &&
        !this.debugPanel.isVisible &&
        !this.topDownMap.isVisible &&
        !this.camera.isFreeCam
      ) {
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

    window.__GAME_DEBUG__ = () => this.getDebugSnapshot();
  }

  static async create(ui: GameUiElements, initialMode: WorldMode = 'island'): Promise<Game> {
    const config = cloneGameConfig();
    const physics = await PhysicsWorld.create(config);
    return new Game(ui, physics, config, initialMode);
  }

  start(): void {
    this.ui.playOverlay.classList.remove('hidden');
    this.ui.hudHint.classList.remove('hidden');
    this.ui.objectiveHud.classList.remove('hidden');
    this.renderer.render(this.scene, this.camera.camera);
    this.loop.start();
  }

  async switchWorld(mode: WorldMode): Promise<void> {
    if (this.disposed || this.worldMode === mode) return;

    this.loop.stop();
    this.topDownMap.setVisible(false);
    this.dialogue.close();
    this.interaction.clear();

    // Dispose old world & physics cleanly before creating the next one.
    this.npcManager?.dispose();
    this.npcManager = null;
    this.lampPoleProxy?.dispose();
    this.lampPoleProxy = null;
    this.player.dispose();
    this.islandWorld?.dispose();
    this.islandWorld = null;
    this.testCourse?.dispose();
    this.testCourse = null;
    this.physics.dispose();

    this.worldMode = mode;
    this.physics = await PhysicsWorld.create(this.config);
    const built = this.mountWorldObjects(mode, this.physics);
    this.player = built.player;
    this.camera = built.camera;

    this.renderer.render(this.scene, this.camera.camera);
    this.loop.resetAccumulator();
    this.loop.start();
  }

  getDebugSnapshot(): GameDebugSnapshot {
    const stateSnap = this.islandState.getSnapshot();
    return {
      fps: this.smoothedFps,
      frameTimeMs: this.lastFrameTimeMs,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      player: this.player.getTelemetry(),
      cameraDistance: this.camera.distance,
      cameraYawRad: this.camera.yaw,
      cameraPitchRad: this.camera.pitch,
      cameraPos: {
        x: this.camera.camera.position.x,
        y: this.camera.camera.position.y,
        z: this.camera.camera.position.z,
      },
      freeCam: this.camera.isFreeCam,
      pointerLocked: this.input.isPointerLocked,
      playing: this.playing,
      stepCount: this.loop.stepCount,
      worldMode: this.worldMode,
      currentZone: stateSnap.currentZone?.id ?? null,
      litLamps: stateSnap.litLamps,
      openBarriers: stateSnap.openBarriers,
      openShortcuts: stateSnap.openShortcuts,
      progressionStep: stateSnap.progressionStep,
      pathTimerSec: this.pathTimerSec,
      glbsLoaded: this.islandWorld?.isGlbLoaded ?? false,
      dialogueOpen: this.dialogue.isOpen,
      dialogueNodeId: this.dialogue.currentNodeId,
      interactTarget: this.interaction.currentTarget?.id ?? null,
      storyFlags: { ...this.storyFlags },
      objective: deriveObjectiveText(this.storyFlags),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.loop.stop();
    if (this.zoneBannerTimerId !== null) window.clearTimeout(this.zoneBannerTimerId);
    if (this.respawnFadeTimerId !== null) window.clearTimeout(this.respawnFadeTimerId);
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

    this.topDownMap.dispose();
    this.debugPanel.dispose();
    this.input.dispose();
    this.interaction.clear();
    this.npcManager?.dispose();
    this.lampPoleProxy?.dispose();
    this.playerVisual.dispose();
    this.player.dispose();
    this.physicsDebug.dispose();
    this.islandWorld?.dispose();
    this.testCourse?.dispose();
    this.physics.dispose();
    this.renderer.dispose();
  }

  private mountWorldObjects(
    mode: WorldMode,
    physics: PhysicsWorld,
  ): { player: PlayerController; camera: ThirdPersonCamera } {
    if (mode === 'island') {
      this.islandWorld = new IslandWorld(this.scene, physics, this.config);
      this.islandWorld.syncState(this.islandState);
      void this.islandWorld.loadGlbAssets();

      this.npcManager = new NpcManager(this.scene, physics, this.islandWorld.unsafeColliders);
      void this.npcManager.loadAll();

      // Elian's lamp pole pickup resting beside the Village Square well.
      this.lampPoleProxy = createLampPoleProxy(this.scene, 1.35, 1.6, 25.0);
      this.registerChapter1Interactables();

      this.config.player.spawnPosition = { x: 0, y: 0.72, z: 54 };
    } else {
      this.testCourse = new TestCourse(this.scene, physics, this.config);
      this.config.player.spawnPosition = { x: 0, y: 0.05, z: 0 };
    }

    const player = new PlayerController(physics, this.config);
    if (mode === 'island') {
      const worldRef = this.islandWorld;
      player.configureWorldHooks({
        respawnThresholdY: DEEP_WATER_RESPAWN_Y,
        isUnsafeCollider: (collider) => worldRef?.isUnsafeCollider(collider) ?? false,
        getFallbackSafePoint: () => this.islandState.getActiveSafePoint(),
        onRespawn: () => {
          this.triggerRespawnFade();
        },
      });
      this.islandState.updatePlayerZone(
        this.config.player.spawnPosition.x,
        this.config.player.spawnPosition.z,
      );
    } else {
      player.configureWorldHooks({
        respawnThresholdY: this.config.player.respawnFallY,
        onRespawn: () => {
          this.triggerRespawnFade();
        },
      });
    }

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camera = new ThirdPersonCamera(this.config, physics, player.collider, aspect);
    camera.snapToTarget(this.config.player.spawnPosition);
    this.playerVisual.sync(player.getInterpolatedTransform(1), false);
    return { player, camera };
  }

  private toggleMap(): void {
    if (this.worldMode !== 'island') return;
    this.topDownMap.toggle();
    if (this.topDownMap.isVisible && this.input.isPointerLocked) {
      this.keepPlayingOnUnlock = true;
      this.input.exitPointerLock();
    }
  }

  private toggleFreeCam(): void {
    const active = this.camera.toggleFreeCam();
    this.input.setFreeCamLookEnabled(active);
    if (active && this.input.isPointerLocked) {
      // Release pointer lock cleanly when entering Free Cam so the OS cursor never gets trapped!
      this.keepPlayingOnUnlock = true;
      this.input.exitPointerLock();
    }
    this.showZoneBanner(
      active ? 'Free Camera ON' : 'Free Camera OFF',
      active ? 'WASD fly · E/Space up · Q/C down · Drag/Mouse look · Scroll speed · F exit' : 'Returned to Mira',
    );
  }

  private teleportToZone(index: number): void {
    if (this.worldMode !== 'island') return;
    const zone = ISLAND_ZONES.find((z) => z.index === index);
    if (!zone) return;
    this.player.teleportTo(zone.safePoint, 0);
    this.camera.snapToTarget(zone.safePoint);
    this.playerVisual.sync(this.player.getInterpolatedTransform(1), false);
    const entered = this.islandState.updatePlayerZone(zone.safePoint.x, zone.safePoint.z);
    if (entered) {
      this.showZoneBanner(entered.name, entered.subtitle);
    } else {
      this.showZoneBanner(zone.name, zone.subtitle);
    }
  }

  private showZoneBanner(title: string, subtitle: string): void {
    this.ui.zoneBannerTitle.textContent = title;
    this.ui.zoneBannerSubtitle.textContent = subtitle;
    this.ui.zoneBanner.classList.remove('hidden');
    this.ui.zoneBanner.classList.add('visible');

    if (this.zoneBannerTimerId !== null) {
      window.clearTimeout(this.zoneBannerTimerId);
    }
    this.zoneBannerTimerId = window.setTimeout(() => {
      this.ui.zoneBanner.classList.remove('visible');
      this.zoneBannerTimerId = null;
    }, 3200);
  }

  private triggerRespawnFade(): void {
    this.ui.respawnFade.classList.add('active');
    if (this.respawnFadeTimerId !== null) {
      window.clearTimeout(this.respawnFadeTimerId);
    }
    this.respawnFadeTimerId = window.setTimeout(() => {
      this.ui.respawnFade.classList.remove('active');
      this.respawnFadeTimerId = null;
    }, 260);
  }

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    this.input.setActive(playing);
    this.ui.playOverlay.classList.toggle('hidden', playing);
    this.interaction.setSuppressed(!playing || this.camera.isFreeCam || this.dialogue.isOpen);
    if (!playing) {
      this.loop.resetAccumulator();
    }
  }

  private startNpcDialogue(npcId: NpcId, dialogueId: string): void {
    const info = this.npcManager?.getInfo(npcId);
    if (!info) return;
    this.npcManager?.setTalking(npcId);
    this.camera.setDialogueFocus({
      x: info.position.x,
      y: info.position.y + info.cameraFocusHeight,
      z: info.position.z,
    });
    this.dialogue.start(dialogueId);
  }

  private registerChapter1Interactables(): void {
    this.interaction.clear();

    const registerNpc = (id: NpcId, label: string, getDialogueId: () => string): void => {
      const info = this.npcManager?.getInfo(id);
      if (!info) return;
      this.interaction.register({
        id: `npc-${id}`,
        label,
        position: info.position,
        radius: 3.4,
        colliderHandle: info.colliderHandle,
        cameraFocusHeight: info.cameraFocusHeight,
        isAvailable: () => this.npcManager?.getInfo(id)?.visible ?? false,
        onInteract: () => {
          this.startNpcDialogue(id, getDialogueId());
        },
      });
    };

    registerNpc('bram', 'Talk to Bram', () => selectBramDialogueId(this.storyFlags));
    registerNpc('nila', 'Talk to Nila', () => selectNilaDialogueId(this.storyFlags));
    registerNpc('pip', 'Talk to Pip', () => selectPipDialogueId(this.storyFlags));
    registerNpc('elian', 'Speak with Elian', () => 'dlg_elian_lighthouse_intro');

    // Elian's lamp pole pickup resting against the Village Square well.
    this.interaction.register({
      id: 'pickup-lamp-pole',
      label: "Take Elian's Lamp Pole",
      position: { x: 1.35, y: 1.6, z: 25.0 },
      radius: 2.8,
      cameraFocusHeight: 0.9,
      isAvailable: () => this.storyFlags.met_nila && !this.storyFlags.has_lamp_pole,
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 1.35, y: 2.4, z: 25.0 });
        this.dialogue.start('dlg_pole_pickup');
      },
    });

    // Great Lamp L1 (Village Square Bell Lamp).
    const l1 = ISLAND_LAMPS.find((l) => l.id === 'L1');
    if (l1) {
      this.interaction.register({
        id: 'lamp-L1',
        label: 'Light Bell Lamp (L1)',
        position: l1.position,
        radius: 3.4,
        cameraFocusHeight: 2.1,
        isAvailable: () => !this.storyFlags.lit_L1,
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: l1.position.x,
            y: l1.position.y + 2.3,
            z: l1.position.z,
          });
          if (!this.storyFlags.has_lamp_pole) {
            this.dialogue.start('dlg_lamp_L1_need_pole');
          } else {
            this.dialogue.start('dlg_lamp_L1_lit');
          }
        },
      });
    }
  }

  private applyStoryFlagsToWorld(): void {
    // Objective HUD derived strictly from typed StoryFlags.
    this.ui.objectiveText.textContent = deriveObjectiveText(this.storyFlags);

    // Lamp pole pickup visibility vs Mira carrying the staff.
    this.lampPoleProxy?.setVisible(!this.storyFlags.has_lamp_pole);
    this.playerVisual.setStaffVisible(this.storyFlags.has_lamp_pole);

    // Barriers & Great Lamps derived from flags.
    this.islandState.setBarrierOpen('village', this.storyFlags.gate_B2_open);
    this.islandState.setLampLit('L1', this.storyFlags.lit_L1);
    this.islandState.setLampLit('L2', this.storyFlags.lit_L2);
    this.islandState.setLampLit('L3', this.storyFlags.lit_L3);
    this.islandState.setLampLit('L4', this.storyFlags.lit_L4);
    this.islandState.setLampLit('L5', this.storyFlags.lit_L5);
    this.islandWorld?.syncState(this.islandState);

    // Elian appears on Lighthouse summit once L5 is lit.
    this.npcManager?.setVisible('elian', this.storyFlags.lit_L5);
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
    const tickInput =
      this.camera.isFreeCam || this.dialogue.isOpen
        ? { moveX: 0, moveY: 0, run: false, jumpHeld: false, jumpPressed: false }
        : this.input.consumeFixedTickInput();
    this.player.fixedUpdate(fixedDt, tickInput, this.camera.yaw);
    this.physics.step(fixedDt);

    if (this.worldMode === 'island') {
      const pos = this.player.getTelemetry().position;
      const entered = this.islandState.updatePlayerZone(pos.x, pos.z);
      if (entered) {
        this.showZoneBanner(entered.name, entered.subtitle);
      }
    }

    if (this.pathTimerRunning && this.playing) {
      this.pathTimerSec += fixedDt;
    }
  }

  private render(alpha: number, clampedDt: number, rawDt: number): void {
    const transform = this.player.getInterpolatedTransform(alpha);
    const playerTelemetry = this.player.getTelemetry();
    this.playerVisual.sync(transform, {
      sliding: playerTelemetry.sliding,
      horizontalSpeed: playerTelemetry.horizontalSpeed,
      grounded: playerTelemetry.grounded,
      velocityY: playerTelemetry.velocity.y,
      dt: clampedDt,
    });

    if (this.camera.isFreeCam) {
      const freeInput = this.input.consumeFreeCamInput();
      this.camera.updateFreeCam(clampedDt, freeInput);
    } else {
      const cameraInput = this.input.consumeCameraInput();
      this.camera.update(clampedDt, transform.position, cameraInput);
    }

    this.islandWorld?.update(clampedDt);
    this.npcManager?.update(clampedDt, playerTelemetry.position);
    this.lampPoleProxy?.update(clampedDt);
    this.dialogue.update(clampedDt);

    if (this.worldMode === 'island' && this.playing && !this.camera.isFreeCam && !this.dialogue.isOpen) {
      this.interaction.update(
        playerTelemetry.position,
        playerTelemetry.yawRad,
        this.physics,
        this.player.collider,
      );
    } else {
      this.interaction.setSuppressed(true);
      if (this.playing && !this.camera.isFreeCam && !this.dialogue.isOpen) {
        this.interaction.setSuppressed(false);
      }
    }

    this.physicsDebug.update(this.physics);
    this.renderer.render(this.scene, this.camera.camera);

    if (this.worldMode === 'island') {
      this.topDownMap.render(playerTelemetry.position, playerTelemetry.yawRad, this.islandState);
    }

    if (rawDt > 1e-5) {
      const instantFps = Math.min(240, 1 / rawDt);
      this.smoothedFps = this.smoothedFps * 0.9 + instantFps * 0.1;
      this.lastFrameTimeMs = rawDt * 1000;
    }

    const activeZone =
      this.worldMode === 'island' ? (this.islandState.activeZone?.name ?? '—') : 'Test Course';
    const stateSnap = this.islandState.getSnapshot();

    this.debugPanel.update(
      {
        fps: this.smoothedFps,
        frameTimeMs: this.lastFrameTimeMs,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        player: playerTelemetry,
        cameraDistance: this.camera.distance,
        worldMode: this.worldMode,
        zoneName: activeZone,
        progressionStep: stateSnap.progressionStep,
        litLamps: stateSnap.litLamps,
        pathTimerSec: this.pathTimerSec,
        pathTimerRunning: this.pathTimerRunning,
        freeCamActive: this.camera.isFreeCam,
      },
      performance.now(),
    );
  }
}
