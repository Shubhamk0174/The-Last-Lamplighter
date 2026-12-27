import * as THREE from 'three';
import { AudioSystem } from '../audio/AudioSystem';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { cloneGameConfig, type GameConfig } from '../config/gameConfig';
import { DebugPanel, type WorldMode } from '../debug/DebugPanel';
import { TopDownMap } from '../debug/TopDownMap';
import type { InputEventMap } from '../input/actions';
import { InputManager } from '../input/InputManager';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { PhysicsDebugRenderer } from '../physics/PhysicsDebugRenderer';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { PlayerController, type PlayerTelemetry } from '../player/PlayerController';
import { PlayerVisual } from '../player/PlayerVisual';
import { ChapelBeamVisual } from '../puzzles/ChapelBeamVisual';
import { MarshPuzzleVisual } from '../puzzles/MarshPuzzleVisual';
import {
  CHAPEL_INITIAL_ANGLES,
  CHAPEL_SOLVED_ANGLES,
  computeChapelBeams,
  findMarshStoneUnderPlayer,
  getNextSafeMarshStone,
  HintTimer,
  rotateMirror,
} from '../puzzles/puzzleLogic';
import { DialogueSystem, type DialogueUiElements } from '../story/DialogueSystem';
import { EndingOverlay, type EndingUiElements } from '../story/EndingOverlay';
import { MemoryOverlay, type MemoryId } from '../story/MemoryOverlay';
import {
  selectBramDialogueId,
  selectNilaDialogueId,
  selectPipDialogueId,
  type StoryFlagKey,
  type StoryFlags,
} from '../story/storyFlags';
import { StoryState } from '../story/StoryState';
import {
  DEEP_WATER_RESPAWN_Y,
  ISLAND_LAMPS,
  ISLAND_STRUCTURES,
  ISLAND_ZONES,
  sampleIslandHeight,
  type LampId,
  type ShortcutId,
  type ZoneId,
} from '../world/islandLayout';
import { IslandState } from '../world/IslandState';
import { IslandWorld } from '../world/IslandWorld';
import { NpcManager, type NpcId } from '../world/NpcManager';
import { createCrankHandleProxy, type CrankHandleProxyHandle } from '../world/proxies/crankHandleProxy';
import { createLampPoleProxy, type LampPoleProxyHandle } from '../world/proxies/lampPoleProxy';
import { TestCourse } from '../world/TestCourse';
import { EventBus } from './EventBus';
import { FixedStepLoop } from './FixedStepLoop';
import { createDefaultPuzzleState, SaveSystem, type PuzzleSaveState } from './SaveSystem';

export interface GameUiElements {
  canvas: HTMLCanvasElement;
  playOverlay: HTMLElement;
  continueButton: HTMLButtonElement;
  playButton: HTMLButtonElement;
  newGameConfirm: HTMLElement;
  confirmNewYes: HTMLButtonElement;
  confirmNewNo: HTMLButtonElement;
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
  memory: {
    root: HTMLElement;
    title: HTMLElement;
    figure: HTMLElement;
    line: HTMLElement;
    closing: HTMLElement;
  };
  ending: EndingUiElements;
  pause: {
    root: HTMLElement;
    sensitivityInput: HTMLInputElement;
    invertYCheckbox: HTMLInputElement;
    volumeInput: HTMLInputElement;
    textSpeedInput: HTMLInputElement;
    resumeBtn: HTMLButtonElement;
    checkpointBtn: HTMLButtonElement;
  };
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
  memoryOpen: boolean;
  hasSave: boolean;
  chapter: 1 | 2 | 3 | 4 | 5;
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
  private readonly storyState = new StoryState();
  private readonly saveSystem = new SaveSystem();
  private readonly audio = new AudioSystem();
  private readonly interaction: InteractionSystem;
  private readonly dialogue: DialogueSystem;
  private readonly memory: MemoryOverlay;
  private readonly ending: EndingOverlay;
  private readonly loop: FixedStepLoop;
  private puzzleState: PuzzleSaveState = createDefaultPuzzleState();
  private footstepAccum = 0;
  private lastLitCount = 0;
  private lastBarrierCount = 1;
  private hasStartedOnce = false;

  private physics: PhysicsWorld;
  private player: PlayerController;
  private camera: ThirdPersonCamera;
  private islandWorld: IslandWorld | null = null;
  private npcManager: NpcManager | null = null;
  private lampPoleProxy: LampPoleProxyHandle | null = null;
  private crankHandleProxy: CrankHandleProxyHandle | null = null;
  private chapelBeams: ChapelBeamVisual | null = null;
  private marshVisual: MarshPuzzleVisual | null = null;
  private readonly orchardHintTimer = new HintTimer();
  private readonly marshHintTimer = new HintTimer();
  private readonly chapelHintTimer = new HintTimer();
  private marshResetCooldownSec = 0;
  private testCourse: TestCourse | null = null;
  private worldMode: WorldMode = 'island';

  private readonly onResizeBound: () => void;
  private readonly onContinueClickBound: () => void;
  private readonly onPlayClickBound: () => void;
  private readonly onConfirmNewYesBound: () => void;
  private readonly onConfirmNewNoBound: () => void;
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
    this.memory = new MemoryOverlay(
      ui.memory.root,
      ui.memory.title,
      ui.memory.figure,
      ui.memory.line,
      ui.memory.closing,
    );
    this.ending = new EndingOverlay(ui.ending, {
      onFreeRoam: () => {
        this.setPlaying(true);
        this.ui.canvas.focus();
      },
      onPlayAgain: () => {
        this.startNewGame();
        this.setPlaying(true);
        this.ui.canvas.focus();
      },
    });
    this.dialogue = new DialogueSystem(ui.dialogue, {
      getFlags: () => this.storyState.mutableFlags,
      onFlagsChanged: (changes) => {
        if ('has_lamp_pole' in changes || 'has_crank_handle' in changes) {
          this.audio.play('pickup');
        }
        this.applyStoryFlagsToWorld();
        this.autosave();
      },
      onOpen: () => {
        this.audio.play('dialogueOpen');
        this.input.setDialogueMode(true);
        this.interaction.setSuppressed(true);
        this.ui.hudHint.classList.add('hidden');
        if (this.input.isPointerLocked) {
          this.keepPlayingOnUnlock = true;
          this.input.exitPointerLock();
        }
      },
      onClose: (lastNodeId) => {
        this.input.setDialogueMode(false);
        this.interaction.setSuppressed(false);
        this.ui.hudHint.classList.remove('hidden');
        this.npcManager?.setTalking(null);
        this.camera.setDialogueFocus(null);
        if (lastNodeId === 'dlg_lamp_L1_lit_2') {
          this.triggerMemory('mem_01_voice');
        } else if (lastNodeId === 'dlg_lamp_L2_lit') {
          this.triggerMemory('mem_02_trade');
        } else if (lastNodeId === 'dlg_lamp_L3_lit') {
          this.triggerMemory('mem_03_first_fog');
        } else if (lastNodeId === 'dlg_lamp_L4_lit') {
          this.triggerMemory('mem_04_promise');
        } else if (lastNodeId === 'ending_bring_home_2') {
          this.showEnding('home');
        } else if (lastNodeId === 'ending_let_rest_2') {
          this.showEnding('rest');
        }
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
      onJumpChapter: (chapter) => {
        this.jumpToChapter(chapter);
      },
      onToggleFlag: (flag: StoryFlagKey, value: boolean) => {
        this.storyState.setFlags({ [flag]: value });
        this.applyStoryFlagsToWorld();
        this.autosave();
      },
      onSolveCurrentPuzzle: () => {
        this.solveCurrentPuzzle();
      },
      onResetSave: () => {
        this.startNewGame();
        this.showZoneBanner('Save Reset', 'Returned to Chapter 1 · Dock');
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
      this.events.on('togglePause', () => {
        if (!this.hasStartedOnce || this.ending.isOpen || this.memory.isOpen) return;
        this.setPlaying(!this.playing);
      }),
      this.events.on('interact', () => {
        if (this.memory.isOpen) {
          this.memory.advance();
          return;
        }
        if (!this.dialogue.isOpen) {
          this.interaction.triggerActive();
        }
      }),
      this.events.on('dialogueAdvance', () => {
        if (this.memory.isOpen) {
          this.memory.advance();
          return;
        }
        this.audio.play('dialogueAdvance');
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
    this.onContinueClickBound = () => {
      this.audio.unlock();
      this.audio.play('uiClick');
      if (!this.hasStartedOnce) {
        this.loadSavedProgress();
        this.hasStartedOnce = true;
      }
      this.ui.newGameConfirm.classList.add('hidden');
      this.setPlaying(true);
      if (!this.debugPanel.isVisible && !this.topDownMap.isVisible) {
        this.input.requestPointerLock();
      }
      this.ui.canvas.focus();
    };
    this.onPlayClickBound = () => {
      this.audio.unlock();
      this.audio.play('uiClick');
      if (!this.hasStartedOnce && this.saveSystem.hasSave()) {
        this.ui.newGameConfirm.classList.remove('hidden');
        return;
      }
      if (!this.hasStartedOnce) {
        this.hasStartedOnce = true;
        this.autosave();
      }
      this.ui.newGameConfirm.classList.add('hidden');
      this.setPlaying(true);
      if (!this.debugPanel.isVisible && !this.topDownMap.isVisible) {
        this.input.requestPointerLock();
      }
      this.ui.canvas.focus();
    };
    this.onConfirmNewYesBound = () => {
      this.audio.unlock();
      this.audio.play('uiClick');
      this.startNewGame();
      this.hasStartedOnce = true;
      this.ui.newGameConfirm.classList.add('hidden');
      this.setPlaying(true);
      if (!this.debugPanel.isVisible && !this.topDownMap.isVisible) {
        this.input.requestPointerLock();
      }
      this.ui.canvas.focus();
    };
    this.onConfirmNewNoBound = () => {
      this.audio.play('uiClick');
      this.ui.newGameConfirm.classList.add('hidden');
    };
    this.onCanvasClickBound = () => {
      this.audio.unlock();
      if (
        this.playing &&
        !this.input.isPointerLocked &&
        !this.debugPanel.isVisible &&
        !this.topDownMap.isVisible &&
        !this.camera.isFreeCam &&
        !this.dialogue.isOpen &&
        !this.memory.isOpen
      ) {
        this.input.requestPointerLock();
      }
    };
    this.onContextLostBound = (event) => {
      event.preventDefault();
      this.loop.stop();
    };

    window.addEventListener('resize', this.onResizeBound);
    this.ui.continueButton.addEventListener('click', this.onContinueClickBound);
    this.ui.playButton.addEventListener('click', this.onPlayClickBound);
    this.ui.confirmNewYes.addEventListener('click', this.onConfirmNewYesBound);
    this.ui.confirmNewNo.addEventListener('click', this.onConfirmNewNoBound);
    this.ui.canvas.addEventListener('click', this.onCanvasClickBound);
    this.ui.canvas.addEventListener('webglcontextlost', this.onContextLostBound);

    // Pause menu controls wiring
    this.ui.pause.sensitivityInput.value = String(this.config.camera.mouseSensitivity);
    this.ui.pause.invertYCheckbox.checked = this.config.camera.invertY;
    this.ui.pause.volumeInput.value = String(this.audio.currentVolume);
    this.ui.pause.sensitivityInput.addEventListener('input', () => {
      this.config.camera.mouseSensitivity = Number(this.ui.pause.sensitivityInput.value);
    });
    this.ui.pause.invertYCheckbox.addEventListener('change', () => {
      this.config.camera.invertY = this.ui.pause.invertYCheckbox.checked;
    });
    this.ui.pause.volumeInput.addEventListener('input', () => {
      this.audio.unlock();
      this.audio.setVolume(Number(this.ui.pause.volumeInput.value));
    });
    this.ui.pause.textSpeedInput.addEventListener('input', () => {
      this.dialogue.setTextSpeed(Number(this.ui.pause.textSpeedInput.value));
    });
    this.ui.pause.resumeBtn.addEventListener('click', () => {
      this.audio.play('uiClick');
      this.setPlaying(true);
      this.input.requestPointerLock();
      this.ui.canvas.focus();
    });
    this.ui.pause.checkpointBtn.addEventListener('click', () => {
      this.audio.play('uiClick');
      const safe = this.islandState.getActiveSafePoint();
      this.player.teleportTo(safe);
      this.camera.snapToTarget(safe);
      this.triggerRespawnFade();
      this.setPlaying(true);
      this.ui.canvas.focus();
    });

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
    this.refreshTitleButtons();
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
    this.crankHandleProxy?.dispose();
    this.crankHandleProxy = null;
    this.chapelBeams?.dispose();
    this.chapelBeams = null;
    this.marshVisual?.dispose();
    this.marshVisual = null;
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
      memoryOpen: this.memory.isOpen,
      hasSave: this.saveSystem.hasSave(),
      chapter: this.storyState.derive().chapter,
      interactTarget: this.interaction.currentTarget?.id ?? null,
      storyFlags: this.storyState.snapshot,
      objective: this.storyState.derive().objective,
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
    this.ui.continueButton.removeEventListener('click', this.onContinueClickBound);
    this.ui.playButton.removeEventListener('click', this.onPlayClickBound);
    this.ui.confirmNewYes.removeEventListener('click', this.onConfirmNewYesBound);
    this.ui.confirmNewNo.removeEventListener('click', this.onConfirmNewNoBound);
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
    this.audio.dispose();
    this.memory.close();
    this.interaction.clear();
    this.npcManager?.dispose();
    this.lampPoleProxy?.dispose();
    this.crankHandleProxy?.dispose();
    this.chapelBeams?.dispose();
    this.marshVisual?.dispose();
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

      // Missing windmill crank handle tucked beside the Orchard Shed crates (Chapter 2).
      const crankGroundY = sampleIslandHeight(-24.5, 0.25);
      this.crankHandleProxy = createCrankHandleProxy(this.scene, -24.5, crankGroundY, 0.25);

      // Chapel 3-mirror light beam visual (Chapter 4) & Marsh stone moth-glyph pads (Chapter 3).
      this.chapelBeams = new ChapelBeamVisual(this.scene);
      this.marshVisual = new MarshPuzzleVisual(this.scene);

      this.registerWorldInteractables();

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

  private refreshTitleButtons(): void {
    const hasSave = this.saveSystem.hasSave();
    this.ui.continueButton.classList.toggle('hidden', !hasSave || this.hasStartedOnce);
    this.ui.playButton.textContent = this.hasStartedOnce
      ? 'Resume'
      : hasSave
        ? 'New Game'
        : 'Click to Play';
  }

  private autosave(): void {
    if (this.worldMode !== 'island') return;
    const t = this.player.getTelemetry();
    this.saveSystem.save({
      flags: this.storyState.snapshot,
      player: {
        x: t.position.x,
        y: t.position.y,
        z: t.position.z,
        yawRad: t.yawRad,
      },
      puzzles: this.puzzleState,
    });
  }

  private loadSavedProgress(): boolean {
    const saved = this.saveSystem.load();
    if (!saved) return false;
    this.storyState.replaceAll(saved.flags);
    this.puzzleState = {
      chapelMirrors: [...saved.puzzles.chapelMirrors] as [number, number, number],
      marshCheckpointIndex: saved.puzzles.marshCheckpointIndex,
    };
    this.player.teleportTo(
      { x: saved.player.x, y: saved.player.y, z: saved.player.z },
      saved.player.yawRad,
    );
    this.camera.snapToTarget(saved.player);
    this.islandState.updatePlayerZone(saved.player.x, saved.player.z);
    this.applyStoryFlagsToWorld();
    return true;
  }

  private startNewGame(): void {
    this.saveSystem.clear();
    this.storyState.reset();
    this.puzzleState = createDefaultPuzzleState();
    this.islandState.resetProgression();
    this.resetCurrentPuzzles();
    this.player.teleportTo(this.config.player.spawnPosition, 0);
    this.camera.snapToTarget(this.config.player.spawnPosition);
    this.islandState.updatePlayerZone(
      this.config.player.spawnPosition.x,
      this.config.player.spawnPosition.z,
    );
    this.lastLitCount = 0;
    this.lastBarrierCount = 1;
    this.applyStoryFlagsToWorld();
    this.autosave();
  }

  private triggerMemory(id: MemoryId): void {
    this.audio.play('memoryStart');
    this.input.setDialogueMode(true);
    this.interaction.setSuppressed(true);
    this.ui.hudHint.classList.add('hidden');
    void this.memory.play(id).then(() => {
      this.input.setDialogueMode(this.dialogue.isOpen);
      this.interaction.setSuppressed(this.dialogue.isOpen);
      if (!this.dialogue.isOpen) {
        this.ui.hudHint.classList.remove('hidden');
      }
      this.autosave();
    });
  }

  private showEnding(choice: 'home' | 'rest'): void {
    this.audio.play('memoryStart');
    this.playing = false;
    this.input.setActive(false);
    this.interaction.setSuppressed(true);
    this.ui.hudHint.classList.add('hidden');
    this.ending.show(choice);
    this.autosave();
  }

  private jumpToChapter(chapter: 1 | 2 | 3 | 4 | 5): void {
    this.dialogue.close();
    this.memory.close();
    this.ending.close();
    this.storyState.jumpToChapter(chapter);
    if (chapter <= 4) {
      this.puzzleState.chapelMirrors = [...CHAPEL_INITIAL_ANGLES] as [number, number, number];
    } else {
      this.puzzleState.chapelMirrors = [...CHAPEL_SOLVED_ANGLES] as [number, number, number];
    }
    const zoneIndexByChapter: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 1,
      2: 3,
      3: 4,
      4: 5,
      5: 6,
    };
    this.applyStoryFlagsToWorld();
    this.teleportToZone(zoneIndexByChapter[chapter]);
    this.autosave();
  }

  private solveCurrentPuzzle(): void {
    const ch = this.storyState.derive().chapter;
    if (ch === 2) {
      this.storyState.setFlags({ has_crank_handle: true, windmill_turned: true });
      this.orchardHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.showZoneBanner('Windmill Solved', 'The orchard mist clears. Light L2!');
    } else if (ch === 3) {
      this.puzzleState.marshCheckpointIndex = 6;
      this.marshHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.player.teleportTo({ x: 35.0, y: 0.62, z: 4.8 });
      this.camera.snapToTarget({ x: 35.0, y: 0.62, z: 4.8 });
      this.showZoneBanner('Marsh Crossed', 'Placed at the hub deck beside L3.');
    } else if (ch === 4) {
      this.puzzleState.chapelMirrors = [...CHAPEL_SOLVED_ANGLES] as [number, number, number];
      this.storyState.setFlags({ chapel_puzzle_solved: true });
      this.chapelHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.showZoneBanner('Mirrors Aligned', 'Light beam reaches L4!');
    } else {
      this.showZoneBanner('Debug', `No active puzzle in Chapter ${ch}.`);
    }
    this.applyStoryFlagsToWorld();
    this.autosave();
  }

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    this.input.setActive(playing);
    if (playing) {
      this.ui.playOverlay.classList.add('hidden');
      this.ui.pause.root.classList.add('hidden');
      this.ui.hudHint.classList.remove('hidden');
    } else if (this.hasStartedOnce && !this.ending.isOpen && !this.memory.isOpen) {
      this.ui.pause.sensitivityInput.value = String(this.config.camera.mouseSensitivity);
      this.ui.pause.invertYCheckbox.checked = this.config.camera.invertY;
      this.ui.pause.root.classList.remove('hidden');
      this.loop.resetAccumulator();
    } else if (!this.ending.isOpen && !this.memory.isOpen) {
      this.refreshTitleButtons();
      this.ui.playOverlay.classList.remove('hidden');
      this.loop.resetAccumulator();
    }
    this.interaction.setSuppressed(
      !playing ||
        this.camera.isFreeCam ||
        this.dialogue.isOpen ||
        this.memory.isOpen ||
        this.ending.isOpen,
    );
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

  private registerWorldInteractables(): void {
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

    registerNpc('bram', 'Talk to Bram', () => selectBramDialogueId(this.storyState.mutableFlags));
    registerNpc('nila', 'Talk to Nila', () => selectNilaDialogueId(this.storyState.mutableFlags));
    registerNpc('pip', 'Talk to Pip', () => selectPipDialogueId(this.storyState.mutableFlags));
    registerNpc('elian', 'Speak with Elian', () => 'dlg_elian_lighthouse_intro');

    // Ch 1: Elian's lamp pole pickup resting against the Village Square well.
    this.interaction.register({
      id: 'pickup-lamp-pole',
      label: "Take Elian's Lamp Pole",
      position: { x: 1.35, y: 1.6, z: 25.0 },
      radius: 2.8,
      cameraFocusHeight: 0.9,
      isAvailable: () =>
        this.storyState.getFlag('met_nila') && !this.storyState.getFlag('has_lamp_pole'),
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 1.35, y: 2.4, z: 25.0 });
        this.dialogue.start('dlg_pole_pickup');
      },
    });

    // Ch 1: Great Lamp L1 (Village Square Bell Lamp).
    const l1 = ISLAND_LAMPS.find((l) => l.id === 'L1');
    if (l1) {
      const l1Col = this.islandWorld?.getColliderHandle('L1');
      this.interaction.register({
        id: 'lamp-L1',
        label: 'Light Bell Lamp (L1)',
        position: l1.position,
        radius: 3.4,
        ...(l1Col !== undefined ? { colliderHandle: l1Col } : {}),
        cameraFocusHeight: 2.1,
        isAvailable: () => !this.storyState.getFlag('lit_L1'),
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: l1.position.x,
            y: l1.position.y + 2.3,
            z: l1.position.z,
          });
          if (!this.storyState.getFlag('has_lamp_pole')) {
            this.dialogue.start('dlg_lamp_L1_need_pole');
          } else {
            this.dialogue.start('dlg_lamp_L1_lit');
          }
        },
      });
    }

    // Ch 2: Missing Windmill Crank Handle pickup beside the Orchard Shed.
    const crankPos = this.crankHandleProxy?.position ?? { x: -24.5, y: 1.85, z: 0.25 };
    this.interaction.register({
      id: 'pickup-crank-handle',
      label: 'Take Windmill Crank Handle',
      position: crankPos,
      radius: 3.2,
      cameraFocusHeight: 0.7,
      isAvailable: () => !this.storyState.getFlag('has_crank_handle'),
      onInteract: () => {
        this.orchardHintTimer.reset();
        this.camera.setDialogueFocus({ x: crankPos.x, y: crankPos.y + 0.7, z: crankPos.z });
        this.dialogue.start('dlg_crank_found');
      },
    });

    // Ch 2: Orchard Windmill Crank Frame (`PROP_WINDMILL_CRANK`).
    const wmCrank = ISLAND_STRUCTURES.find((s) => s.id === 'orchard-crank');
    if (wmCrank) {
      const crankCol = this.islandWorld?.getColliderHandle('orchard-crank');
      this.interaction.register({
        id: 'orchard-crank',
        label: 'Turn Windmill Crank',
        position: wmCrank.position,
        radius: 3.4,
        ...(crankCol !== undefined ? { colliderHandle: crankCol } : {}),
        cameraFocusHeight: 1.1,
        isAvailable: () => !this.storyState.getFlag('windmill_turned'),
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: wmCrank.position.x,
            y: wmCrank.position.y + 1.0,
            z: wmCrank.position.z,
          });
          if (!this.storyState.getFlag('has_crank_handle')) {
            this.dialogue.start('dlg_crank_missing');
          } else {
            this.orchardHintTimer.reset();
            this.audio.play('puzzleSolved');
            this.dialogue.start('dlg_windmill_turned');
          }
        },
      });
    }

    // Ch 2: Great Lamp L2 (Orchard Vine Lamp).
    const l2 = ISLAND_LAMPS.find((l) => l.id === 'L2');
    if (l2) {
      const l2Col = this.islandWorld?.getColliderHandle('L2');
      this.interaction.register({
        id: 'lamp-L2',
        label: 'Light Orchard Lamp (L2)',
        position: l2.position,
        radius: 3.4,
        ...(l2Col !== undefined ? { colliderHandle: l2Col } : {}),
        cameraFocusHeight: 2.1,
        isAvailable: () => !this.storyState.getFlag('lit_L2'),
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: l2.position.x,
            y: l2.position.y + 2.3,
            z: l2.position.z,
          });
          if (!this.storyState.getFlag('windmill_turned')) {
            this.dialogue.start('dlg_lamp_L2_need_windmill');
          } else {
            this.orchardHintTimer.reset();
            this.dialogue.start('dlg_lamp_L2_lit');
          }
        },
      });
    }

    // Ch 3: Great Lamp L3 (Leaning Marsh Lamp).
    const l3 = ISLAND_LAMPS.find((l) => l.id === 'L3');
    if (l3) {
      const l3Col = this.islandWorld?.getColliderHandle('L3');
      this.interaction.register({
        id: 'lamp-L3',
        label: 'Light Marsh Lamp (L3)',
        position: l3.position,
        radius: 3.6,
        ...(l3Col !== undefined ? { colliderHandle: l3Col } : {}),
        cameraFocusHeight: 2.0,
        isAvailable: () => !this.storyState.getFlag('lit_L3'),
        onInteract: () => {
          this.marshHintTimer.reset();
          this.camera.setDialogueFocus({
            x: l3.position.x,
            y: l3.position.y + 2.1,
            z: l3.position.z,
          });
          this.dialogue.start('dlg_lamp_L3_lit');
        },
      });
    }

    // Ch 4: Ancient Moth Stone inscription at the Chapel fork.
    this.interaction.register({
      id: 'chapel-moth-stone',
      label: 'Read Moth Stone',
      position: { x: 13.5, y: sampleIslandHeight(13.5, -31.8), z: -31.8 },
      radius: 3.0,
      cameraFocusHeight: 0.6,
      onInteract: () => {
        const y = sampleIslandHeight(13.5, -31.8);
        this.camera.setDialogueFocus({ x: 13.5, y: y + 0.5, z: -31.8 });
        this.dialogue.start('dlg_chapel_inscription');
      },
    });

    // Ch 4: 3 Rotatable Chapel Mirrors (`PROP_CHAPEL_MIRROR`).
    const mirrorIds = ['chapel-mirror-1', 'chapel-mirror-2', 'chapel-mirror-3'] as const;
    mirrorIds.forEach((structId, idx) => {
      const mStruct = ISLAND_STRUCTURES.find((s) => s.id === structId);
      if (!mStruct) return;
      const mirrorIndex = idx as 0 | 1 | 2;
      const mCol = this.islandWorld?.getColliderHandle(structId);
      this.interaction.register({
        id: structId,
        label: `Rotate Mirror ${idx + 1}`,
        position: mStruct.position,
        radius: 3.4,
        ...(mCol !== undefined ? { colliderHandle: mCol } : {}),
        cameraFocusHeight: 1.4,
        isAvailable: () => !this.storyState.getFlag('lit_L4'),
        onInteract: () => {
          this.rotateChapelMirror(mirrorIndex);
        },
      });
    });

    // Ch 4: Great Lamp L4 (Chapel Gothic Lamp).
    const l4 = ISLAND_LAMPS.find((l) => l.id === 'L4');
    if (l4) {
      const l4Col = this.islandWorld?.getColliderHandle('L4');
      this.interaction.register({
        id: 'lamp-L4',
        label: 'Light Chapel Lamp (L4)',
        position: l4.position,
        radius: 3.6,
        ...(l4Col !== undefined ? { colliderHandle: l4Col } : {}),
        cameraFocusHeight: 2.2,
        isAvailable: () => !this.storyState.getFlag('lit_L4'),
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: l4.position.x,
            y: l4.position.y + 2.3,
            z: l4.position.z,
          });
          if (!this.storyState.getFlag('chapel_puzzle_solved')) {
            this.dialogue.start('dlg_lamp_L4_need_mirrors');
          } else {
            this.chapelHintTimer.reset();
            this.dialogue.start('dlg_lamp_L4_lit');
          }
        },
      });
    }

    // Ch 5: Great Lamp L5 (Lighthouse Fresnel Lamp) — pre-wired for Stage D!
    const l5 = ISLAND_LAMPS.find((l) => l.id === 'L5');
    if (l5) {
      const l5Col = this.islandWorld?.getColliderHandle('L5');
      this.interaction.register({
        id: 'lamp-L5',
        label: 'Light Lighthouse Lamp (L5)',
        position: l5.position,
        radius: 4.0,
        ...(l5Col !== undefined ? { colliderHandle: l5Col } : {}),
        cameraFocusHeight: 2.4,
        isAvailable: () => !this.storyState.getFlag('lit_L5'),
        onInteract: () => {
          this.camera.setDialogueFocus({
            x: l5.position.x,
            y: l5.position.y + 2.5,
            z: l5.position.z,
          });
          this.dialogue.start('dlg_lamp_L5_lit');
        },
      });
    }
  }

  private rotateChapelMirror(index: 0 | 1 | 2): void {
    this.chapelHintTimer.reset();
    this.puzzleState.chapelMirrors = rotateMirror(this.puzzleState.chapelMirrors, index);
    const beam = computeChapelBeams(this.puzzleState.chapelMirrors);
    this.islandWorld?.setChapelMirrorAngles(this.puzzleState.chapelMirrors);
    this.chapelBeams?.setStatus(beam);

    if (beam.solved && !this.storyState.getFlag('chapel_puzzle_solved')) {
      this.audio.play('puzzleSolved');
      this.storyState.setFlags({ chapel_puzzle_solved: true });
      this.showZoneBanner('Light Beam Connected', 'The Chapel Lamp (L4) is ready to light!');
    } else {
      this.audio.play('puzzleStep');
    }
    this.applyStoryFlagsToWorld();
    this.autosave();
  }

  private resetCurrentPuzzles(): void {
    this.puzzleState.chapelMirrors = [...CHAPEL_INITIAL_ANGLES] as [number, number, number];
    this.puzzleState.marshCheckpointIndex = -1;
    this.orchardHintTimer.reset();
    this.marshHintTimer.reset();
    this.chapelHintTimer.reset();
    this.applyStoryFlagsToWorld();
  }

  private applyStoryFlagsToWorld(): void {
    const view = this.storyState.derive();

    // Objective HUD derived strictly from typed StoryState.
    this.ui.objectiveText.textContent = view.objective;

    // Lamp pole pickup visibility vs Mira carrying the staff.
    this.lampPoleProxy?.setVisible(!view.staffVisible);
    this.playerVisual.setStaffVisible(view.staffVisible);

    // Ch 2: Crank handle pickup & windmill sails.
    this.crankHandleProxy?.setVisible(!this.storyState.getFlag('has_crank_handle'));
    this.islandWorld?.setWindmillTurned(this.storyState.getFlag('windmill_turned'));

    // Ch 3: Marsh stepping-stone rings & next safe stone highlight.
    const nextStone = getNextSafeMarshStone(this.puzzleState.marshCheckpointIndex);
    this.marshVisual?.setVisible(!this.storyState.getFlag('lit_L3'));
    this.marshVisual?.setNextSafeStone(nextStone?.index ?? 0);

    // Ch 4: Chapel mirrors & live beam status.
    const beam = computeChapelBeams(this.puzzleState.chapelMirrors);
    this.islandWorld?.setChapelMirrorAngles(this.puzzleState.chapelMirrors);
    this.chapelBeams?.setStatus(beam);
    this.chapelBeams?.setRingsVisible(!this.storyState.getFlag('lit_L4'));

    // Barriers, shortcuts & Great Lamps derived from StoryState.
    for (const z of ISLAND_ZONES) {
      if (z.id !== 'dock') {
        this.islandState.setBarrierOpen(z.id, view.openBarriers.includes(z.id));
      }
    }
    const allLampIds: LampId[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
    for (const id of allLampIds) {
      this.islandState.setLampLit(id, view.litLamps.includes(id));
    }
    this.islandWorld?.syncState(this.islandState);
    this.islandWorld?.setWickTarget(view.wickTarget);

    // Play placeholder sound cues when lamps ignite or barriers open.
    if (view.litLamps.length > this.lastLitCount) {
      this.audio.play('lampLit');
    } else if (view.openBarriers.length > this.lastBarrierCount) {
      this.audio.play('barrierOpen');
    }
    this.lastLitCount = view.litLamps.length;
    this.lastBarrierCount = view.openBarriers.length;

    // Elian appears on Lighthouse summit once L5 is lit.
    this.npcManager?.setVisible('elian', view.elianVisible);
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
      this.camera.isFreeCam || this.dialogue.isOpen || this.memory.isOpen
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

    this.islandWorld?.update(clampedDt, playerTelemetry.position);
    this.npcManager?.update(clampedDt, playerTelemetry.position);
    this.lampPoleProxy?.update(clampedDt);
    this.crankHandleProxy?.update(clampedDt);
    this.chapelBeams?.update(clampedDt);
    this.marshVisual?.update(clampedDt);
    this.dialogue.update(clampedDt);

    // Ch 3: Marsh stepping-stone check (wrong stone fades Mira back to last safe checkpoint!)
    if (this.marshResetCooldownSec > 0) {
      this.marshResetCooldownSec -= clampedDt;
    }
    if (
      this.worldMode === 'island' &&
      this.playing &&
      !this.dialogue.isOpen &&
      !this.memory.isOpen &&
      !this.storyState.getFlag('lit_L3') &&
      this.marshResetCooldownSec <= 0
    ) {
      const stone = findMarshStoneUnderPlayer(
        playerTelemetry.position.x,
        playerTelemetry.position.y,
        playerTelemetry.position.z,
      );
      if (stone && playerTelemetry.grounded) {
        if (stone.safe) {
          if (stone.index > this.puzzleState.marshCheckpointIndex) {
            this.puzzleState.marshCheckpointIndex = stone.index;
            const nextSafe = getNextSafeMarshStone(stone.index);
            this.marshVisual?.setNextSafeStone(nextSafe?.index ?? stone.index);
            this.marshHintTimer.reset();
            this.autosave();
          }
        } else {
          this.audio.play('wrongStep');
          this.marshResetCooldownSec = 1.0;
          this.triggerRespawnFade();
          this.player.teleportTo(stone.checkpoint);
          this.camera.snapToTarget(stone.checkpoint);
          this.showZoneBanner('Slippery Moss', 'Returned to the safe marsh post.');
        }
      }
    }

    // 60 s no-progress gentle hints (never block movement!)
    const activeZoneId = this.islandState.activeZone?.id ?? null;
    const hintActive = this.playing && !this.dialogue.isOpen && !this.memory.isOpen && !this.camera.isFreeCam;
    if (
      this.orchardHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'orchard' && !this.storyState.getFlag('has_crank_handle'),
      )
    ) {
      this.showZoneBanner('Gentle Hint', 'Something metallic glints beside the orchard shed crates.');
    }
    if (
      this.marshHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'marsh' && !this.storyState.getFlag('lit_L3'),
      )
    ) {
      this.showZoneBanner('Gentle Hint', 'Only the amber-ringed moth stones hold weight.');
    }
    if (
      this.chapelHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'chapel' && !this.storyState.getFlag('chapel_puzzle_solved'),
      )
    ) {
      this.showZoneBanner('Gentle Hint', 'Rotate the three brass mirrors to carry the beam to L4.');
    }

    // Subtle placeholder footstep clicks paced by Mira's movement speed.
    if (
      this.playing &&
      !this.dialogue.isOpen &&
      !this.memory.isOpen &&
      !this.camera.isFreeCam &&
      playerTelemetry.grounded &&
      playerTelemetry.horizontalSpeed > 0.6
    ) {
      this.footstepAccum += clampedDt * (playerTelemetry.horizontalSpeed > 2.9 ? 3.2 : 1.9);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        this.audio.play('footstep');
      }
    } else {
      this.footstepAccum = 0;
    }

    if (
      this.worldMode === 'island' &&
      this.playing &&
      !this.camera.isFreeCam &&
      !this.dialogue.isOpen &&
      !this.memory.isOpen
    ) {
      this.interaction.update(
        playerTelemetry.position,
        playerTelemetry.yawRad,
        this.physics,
        this.player.collider,
      );
    } else {
      this.interaction.setSuppressed(true);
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
        storyFlags: this.storyState.snapshot,
      },
      performance.now(),
    );
  }
}
