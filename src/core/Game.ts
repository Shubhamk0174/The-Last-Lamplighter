import * as THREE from 'three';
import { AudioSystem } from '../audio/AudioSystem';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera';
import { cloneGameConfig, type GameConfig } from '../config/gameConfig';
import { DebugPanel, type WorldMode } from '../debug/DebugPanel';
import { TopDownMap } from '../debug/TopDownMap';
import type { InputEventMap } from '../input/actions';
import { InputManager } from '../input/InputManager';
import { TouchControls } from '../input/TouchControls';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { DeviceShell } from '../platform/DeviceShell';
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
import {
  selectGovindDialogueId,
  selectKaranDialogueId,
  selectKavitaDialogueId,
  type StoryFlagKey,
  type StoryFlags,
} from '../story/storyFlags';
import { StoryState } from '../story/StoryState';
import {
  DEEP_WATER_RESPAWN_Y,
  ISLAND_LAMPS,
  ISLAND_STRUCTURES,
  ISLAND_ZONES,
  sampleCoastRadius,
  sampleIslandHeight,
  type LampId,
  type ShortcutId,
  type ZoneId,
} from '../world/islandLayout';
import { IslandState } from '../world/IslandState';
import { IslandWorld } from '../world/IslandWorld';
import { NpcManager, type NpcId } from '../world/NpcManager';
import {
  createCrankHandleProxy,
  type CrankHandleProxyHandle,
} from '../world/proxies/crankHandleProxy';
import { createLampPoleProxy, type LampPoleProxyHandle } from '../world/proxies/lampPoleProxy';
import {
  createStoryPickupProxy,
  type StoryPickupProxyHandle,
} from '../world/proxies/storyPickupProxy';
import { SoulAscensionVfx } from '../world/SoulAscensionVfx';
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
  chapterBadge: HTMLElement;
  objectiveText: HTMLElement;
  interactPrompt: HTMLElement;
  interactLabel: HTMLElement;
  dialogue: DialogueUiElements;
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
  touchControls: HTMLElement;
  mobileGate: {
    root: HTMLElement;
    title: HTMLElement;
    text: HTMLElement;
    resumeBtn: HTMLButtonElement;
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
  atmosphereProgress: number;
}

declare global {
  interface Window {
    __GAME_DEBUG__?: () => GameDebugSnapshot;
  }
}

/**
 * Top-level orchestrator for Sagar Deep. Supports cleanly switching between
 * Sagar Deep Island (default) and the Phase 1 greybox Test Course.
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
  private readonly shell: DeviceShell;
  private readonly touchControls: TouchControls;
  private readonly debugPanel: DebugPanel;
  private readonly topDownMap: TopDownMap;
  private readonly islandState = new IslandState();
  private readonly storyState = new StoryState();
  private readonly saveSystem = new SaveSystem();
  private readonly audio = new AudioSystem();
  private readonly interaction: InteractionSystem;
  private readonly dialogue: DialogueSystem;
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
  private lampPoleCollider: { setEnabled: (enabled: boolean) => void } | null = null;
  private crankHandleProxy: CrankHandleProxyHandle | null = null;
  private hearthEmberProxy: StoryPickupProxyHandle | null = null;
  private gearOilProxy: StoryPickupProxyHandle | null = null;
  private marshLogPageProxy: StoryPickupProxyHandle | null = null;
  private marshWickProxy: StoryPickupProxyHandle | null = null;
  private chapelLogbookProxy: StoryPickupProxyHandle | null = null;
  private soulAscensionVfx: SoulAscensionVfx | null = null;
  private chapelBeams: ChapelBeamVisual | null = null;
  private marshVisual: MarshPuzzleVisual | null = null;
  private readonly orchardHintTimer = new HintTimer();
  private readonly marshHintTimer = new HintTimer();
  private readonly chapelHintTimer = new HintTimer();
  private marshResetCooldownSec = 0;
  private finalePhase: 'idle' | 'ascension' | 'sunrise' | 'done' = 'idle';
  private finaleElapsedSec = 0;
  private activeEventCam: {
    fromPos: { x: number; y: number; z: number };
    toPos: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
    elapsed: number;
    duration: number;
  } | null = null;
  private testCourse: TestCourse | null = null;
  private worldMode: WorldMode = 'island';

  private readonly onResizeBound: () => void;
  private readonly onContinueClickBound: () => void;
  private readonly onPlayClickBound: () => void;
  private readonly onConfirmNewYesBound: () => void;
  private readonly onConfirmNewNoBound: () => void;
  private readonly onCanvasClickBound: () => void;
  private readonly onContextLostBound: (event: Event) => void;
  private readonly onMobileGateResumeBound: () => void;
  private readonly unsubscribeEvents: (() => void)[] = [];
  private mobileGateActive = false;
  private pausedByMobileGate = false;
  private startupOrientationCb: (() => void) | null = null;

  private playing = false;
  private devMode = false;
  private keepPlayingOnUnlock = false;
  private smoothedFps = 60;
  private lastFrameTimeMs = 16.67;
  private pathTimerSec = 0;
  private pathTimerRunning = false;
  private zoneBannerTimerId: number | null = null;
  private respawnFadeTimerId: number | null = null;
  private lastShadowAtmo = -1;
  private lastShadowGlbsLoaded = false;
  private lastShadowLampCount = -1;
  private readonly lastShadowPlayerPos = { x: 999, y: 999, z: 999 };
  private shadowMoveCooldown = 0;
  private mobileDpr = 1.5;
  private mobileMaxDpr = 1.5;
  private dprEvalWarmupSec = 2.5;
  private dprEvalAccumSec = 0;
  private dprEvalFrames = 0;
  private disposed = false;

  private constructor(
    ui: GameUiElements,
    physics: PhysicsWorld,
    config: GameConfig,
    initialMode: WorldMode,
    shell: DeviceShell,
  ) {
    this.ui = ui;
    this.config = config;
    this.physics = physics;
    this.worldMode = initialMode;
    this.shell = shell;
    if (shell.isMobile) {
      document.body.classList.add('is-mobile');
      // On high-PPI phones (400+ PPI), disabling hardware MSAA and capping shadow map to
      // 1024 cuts TBDR bandwidth 30-50% while preserving 100% of handcrafted assets & detail.
      this.config.renderer.shadowMapSize = 1024;
      this.config.physics.maxSubStepsPerFrame = 3;
      this.mobileMaxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.mobileDpr = this.mobileMaxDpr;
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas: ui.canvas,
      antialias: !shell.isMobile,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    // PCFShadowMap replaces deprecated PCFSoftShadowMap (deprecated since Three r186).
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Cache directional shadow map between static frames (zero asset degradation, ~50% fewer tris/frame!).
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    this.physicsDebug = new PhysicsDebugRenderer(this.scene);
    this.playerVisual = new PlayerVisual(this.scene, this.config);

    this.interaction = new InteractionSystem(ui.interactPrompt, ui.interactLabel);
    this.ending = new EndingOverlay(ui.ending, {
      onFreeRoam: () => {
        this.finalePhase = 'idle';
        this.camera.setCinematicPose(null);
        this.camera.snapToTarget(this.player.getTelemetry().position);
        this.ui.objectiveHud.classList.remove('hidden');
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
        if ('has_oil_flask' in changes) {
          this.audio.play('oilSplash');
        } else if (
          'has_lamp_pole' in changes ||
          'has_hearth_ember' in changes ||
          'has_crank_handle' in changes
        ) {
          this.audio.play('pickup');
        } else if ('windmill_turned' in changes || 'turned_L5_valve' in changes) {
          this.audio.play('gearTurn');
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
        if (lastNodeId === 'dlg_govind_dock_intro') {
          this.islandWorld?.triggerMistShowcase('village');
          this.startEventCamera(
            { x: 5.5, y: 4.1, z: 43.5 },
            { x: 7.4, y: 3.6, z: 41.2 },
            { x: 10.6, y: 2.7, z: 34.8 },
            2.1,
          );
          this.showZoneBanner('Village Gate', 'The harbour mist lifts.');
        } else if (lastNodeId === 'dlg_lamp_L1_lit') {
          this.storyState.setFlags({ seen_mem_1: true });
          this.autosave();
          this.islandWorld?.triggerLampShowcase('L1');
          this.islandWorld?.triggerMistShowcase('orchard');
          this.showZoneBanner('Aangan Lamp', 'The mist clears towards the orchard.');
          this.startEventCamera(
            { x: 1.5, y: 4.3, z: 29.6 },
            { x: 0.4, y: 4.8, z: 30.8 },
            { x: 3.5, y: 4.2, z: 22.8 },
            2.5,
          );
        } else if (lastNodeId === 'dlg_windmill_turned') {
          this.islandWorld?.triggerWindmillShowcase();
          this.showZoneBanner('Orchard Windmill', 'The sails catch the breeze.');
          this.startEventCamera(
            { x: -27.5, y: 6.2, z: 6.5 },
            { x: -25.8, y: 7.0, z: 8.2 },
            { x: -37.2, y: 8.4, z: -2.8 },
            2.6,
          );
        } else if (lastNodeId === 'dlg_lamp_L2_lit') {
          this.storyState.setFlags({ seen_mem_2: true });
          this.autosave();
          this.islandWorld?.triggerLampShowcase('L2');
          this.islandWorld?.triggerMistShowcase('marsh');
          this.showZoneBanner('Bagicha Lamp', 'The marsh path opens east.');
          this.startEventCamera(
            { x: -24.5, y: 4.2, z: 10.8 },
            { x: -23.0, y: 4.9, z: 12.2 },
            { x: -28.4, y: 4.5, z: 5.6 },
            2.5,
          );
        } else if (lastNodeId === 'dlg_lamp_L3_lit') {
          this.storyState.setFlags({ seen_mem_3: true });
          this.autosave();
          this.islandWorld?.triggerLampShowcase('L3');
          this.islandWorld?.triggerMistShowcase('chapel');
          this.showZoneBanner('Taal Lamp', 'The hill path to the chapel clears.');
          this.startEventCamera(
            { x: 30.8, y: 3.1, z: 11.4 },
            { x: 29.5, y: 3.8, z: 12.8 },
            { x: 35.2, y: 3.0, z: 4.8 },
            2.5,
          );
        } else if (lastNodeId === 'dlg_lamp_L4_lit') {
          this.storyState.setFlags({ seen_mem_4: true });
          this.autosave();
          this.islandWorld?.triggerLampShowcase('L4');
          this.islandWorld?.triggerMistShowcase('lighthouse');
          this.showZoneBanner('Aastha Lamp', 'The lantern tower stirs above.');
          this.startEventCamera(
            { x: 26.8, y: 7.8, z: -14.8 },
            { x: 25.0, y: 8.4, z: -13.2 },
            { x: 31.2, y: 7.5, z: -21.2 },
            2.5,
          );
        } else if (lastNodeId === 'dlg_L5_valve_turned') {
          this.islandWorld?.triggerSparkPulse({ x: -7.7, y: 12.8, z: -41.64 }, 0xffdc78);
          this.startEventCamera(
            { x: -5.4, y: 14.0, z: -38.4 },
            { x: -4.8, y: 14.3, z: -37.8 },
            { x: -8.2, y: 13.4, z: -41.6 },
            1.6,
          );
        } else if (lastNodeId === 'dlg_lamp_L5_lit') {
          this.islandWorld?.triggerLampShowcase('L5');
          this.applyStoryFlagsToWorld();
          this.showZoneBanner('Usha Lamp', 'Hari Dada awaits by the lighthouse door.');
          this.startEventCamera(
            { x: -1.8, y: 14.3, z: -36.8 },
            { x: -1.2, y: 14.0, z: -37.8 },
            { x: -4.5, y: 13.4, z: -42.5 },
            2.6,
          );
        } else if (lastNodeId === 'dlg_hari_blessing_2') {
          this.startFinaleSequence();
        } else {
          this.restoreGameplayPointerLock();
        }
      },
    });

    // Construct active world, player, and camera.
    const built = this.mountWorldObjects(this.worldMode, this.physics);
    this.player = built.player;
    this.camera = built.camera;

    this.input = new InputManager(ui.canvas, this.events);
    this.input.setActive(false);

    this.touchControls = new TouchControls(ui.touchControls, {
      onJump: () => {
        this.input.queueJump();
      },
      onInteract: () => {
        if (!this.dialogue.isOpen && !this.activeEventCam) {
          this.interaction.triggerActive();
        }
      },
      onSkipEvent: () => {
        if (this.activeEventCam) {
          this.endEventCamera();
        }
      },
      onToggleMap: () => {
        this.toggleMap();
      },
      onTogglePause: () => {
        if (this.topDownMap.isVisible) {
          this.setMapVisible(false);
          return;
        }
        if (!this.hasStartedOnce || this.finalePhase !== 'idle') return;
        this.setPlaying(!this.playing);
      },
      onRecenterCamera: () => {
        if (!this.dialogue.isOpen && !this.activeEventCam && !this.camera.isFreeCam) {
          this.camera.recenterBehindYaw(this.player.getTelemetry().yawRad);
        }
      },
      onLookDelta: (dx, dy) => {
        this.input.addLookDelta(dx, dy);
      },
      onZoomDelta: (delta) => {
        this.input.addZoomDelta(delta);
      },
    });
    this.unsubscribeEvents.push(
      this.shell.onEnvironmentChange(() => {
        this.handleEnvironmentChange();
      }),
      this.shell.onTouchDetected(() => {
        document.body.classList.add('is-mobile');
        this.mobileMaxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.mobileDpr = Math.min(this.mobileDpr, this.mobileMaxDpr);
        this.handleResize();
        if (this.input.isPointerLocked) {
          this.keepPlayingOnUnlock = true;
          this.input.exitPointerLock();
        }
        this.handleEnvironmentChange();
      }),
    );

    this.topDownMap = new TopDownMap(ui.mapOverlay, {
      onCloseRequested: () => {
        this.setMapVisible(false);
      },
    });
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
        this.islandWorld?.syncState(this.islandState, false);
      },
      onUnlockAll: () => {
        this.islandState.unlockAll();
        this.islandWorld?.syncState(this.islandState, true);
      },
      onResetProgression: () => {
        this.islandState.resetProgression();
        this.islandWorld?.syncState(this.islandState, true);
      },
      onToggleLamp: (lampId, lit) => {
        this.islandState.setLampLit(lampId, lit);
        this.islandWorld?.syncState(this.islandState, false);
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
        this.showZoneBanner('Save cleared', 'Back at Harbour Dock.');
      },
      onSetAtmosphere: (progress) => {
        this.islandWorld?.setAtmosphereOverride(progress, true);
        if (progress !== null) {
          this.islandWorld?.setShipSunriseProgress(Math.max(0, (progress - 0.82) / 0.18));
        } else {
          this.islandWorld?.setShipSunriseProgress(0);
        }
      },
      onLockDevMode: () => {
        this.setDevMode(false);
      },
    });

    this.unsubscribeEvents.push(
      this.events.on('toggleDevMode', () => {
        this.setDevMode(!this.devMode);
      }),
      this.events.on('toggleDebug', () => {
        if (!this.devMode) return;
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
        if (!this.devMode) return;
        this.toggleFreeCam();
      }),
      this.events.on('togglePause', () => {
        if (this.topDownMap.isVisible) {
          this.setMapVisible(false);
          return;
        }
        if (this.activeEventCam) {
          this.endEventCamera();
          return;
        }
        if (!this.hasStartedOnce || this.finalePhase !== 'idle') return;
        this.setPlaying(!this.playing);
      }),
      this.events.on('interact', () => {
        if (this.activeEventCam) {
          this.endEventCamera();
          return;
        }
        if (!this.dialogue.isOpen) {
          this.interaction.triggerActive();
        }
      }),
      this.events.on('dialogueAdvance', () => {
        if (this.activeEventCam) {
          this.endEventCamera();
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
        if (!this.devMode) return;
        this.teleportToZone(index);
      }),
      this.events.on('pointerLockChanged', (locked) => {
        if (locked) {
          if (
            this.debugPanel.isVisible ||
            this.topDownMap.isVisible ||
            this.camera.isFreeCam ||
            this.dialogue.isOpen ||
            this.activeEventCam !== null
          ) {
            // Guard against async pointer-lock grant arriving after debug/map/dialogue/free-cam opened.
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
        if (this.playing && !this.camera.isFreeCam && !this.shell.isMobile) {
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
      if (this.finalePhase === 'idle') {
        this.beginPlayAfterPlatformMode();
      } else {
        this.enterFullscreenForPlatform();
        this.ui.playOverlay.classList.add('hidden');
        this.ui.pause.root.classList.add('hidden');
      }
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
      this.beginPlayAfterPlatformMode();
    };
    this.onConfirmNewYesBound = () => {
      this.audio.unlock();
      this.audio.play('uiClick');
      this.startNewGame();
      this.hasStartedOnce = true;
      this.ui.newGameConfirm.classList.add('hidden');
      this.beginPlayAfterPlatformMode();
    };
    this.onConfirmNewNoBound = () => {
      this.audio.play('uiClick');
      this.ui.newGameConfirm.classList.add('hidden');
    };
    this.onCanvasClickBound = () => {
      this.audio.unlock();
      if (
        !this.shell.isMobile &&
        this.playing &&
        !this.input.isPointerLocked &&
        !this.debugPanel.isVisible &&
        !this.topDownMap.isVisible &&
        !this.camera.isFreeCam &&
        !this.dialogue.isOpen &&
        !this.activeEventCam
      ) {
        this.input.requestPointerLock();
      }
    };
    this.onMobileGateResumeBound = () => {
      this.audio.unlock();
      this.audio.play('uiClick');
      void this.shell.enterMobilePlayMode().finally(() => {
        window.setTimeout(() => {
          this.handleResize();
          this.handleEnvironmentChange();
        }, 280);
      });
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
    this.ui.mobileGate.resumeBtn.addEventListener('click', this.onMobileGateResumeBound);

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
      if (this.shell.isMobile) {
        this.beginPlayAfterPlatformMode();
        return;
      }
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
    const shell = new DeviceShell();
    if (shell.isMobile) {
      config.physics.maxSubStepsPerFrame = 3;
      config.renderer.shadowMapSize = 1024;
    }
    const physics = await PhysicsWorld.create(config);
    return new Game(ui, physics, config, initialMode, shell);
  }

  start(): void {
    this.refreshTitleButtons();
    this.ui.playOverlay.classList.remove('hidden');
    this.ui.hudHint.classList.add('hidden');
    this.ui.objectiveHud.classList.add('hidden');
    this.renderer.render(this.scene, this.camera.camera);
    this.loop.start();
  }

  /**
   * On phones opened upright in portrait, prompts landscape + fullscreen immediately after
   * loading before showing the opening story or Title Screen. Desktop runs `onReady` right away.
   */
  ensureStartupOrientation(onReady: () => void): void {
    if (!this.shell.isMobile || !this.shell.isPortrait()) {
      onReady();
      return;
    }
    this.startupOrientationCb = onReady;
    this.ui.playOverlay.classList.add('hidden');
    this.ui.mobileGate.title.textContent = 'Play in landscape';
    this.ui.mobileGate.text.textContent =
      'Rotate your phone sideways or tap below to start in landscape full screen.';
    this.ui.mobileGate.resumeBtn.textContent = 'Enter landscape';
    this.mobileGateActive = true;
    this.ui.mobileGate.root.classList.remove('hidden');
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
    this.lampPoleCollider = null;
    this.crankHandleProxy?.dispose();
    this.crankHandleProxy = null;
    this.hearthEmberProxy?.dispose();
    this.hearthEmberProxy = null;
    this.gearOilProxy?.dispose();
    this.gearOilProxy = null;
    this.marshLogPageProxy?.dispose();
    this.marshLogPageProxy = null;
    this.chapelLogbookProxy?.dispose();
    this.chapelLogbookProxy = null;
    this.soulAscensionVfx?.dispose();
    this.soulAscensionVfx = null;
    this.finalePhase = 'idle';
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
      memoryOpen: false,
      hasSave: this.saveSystem.hasSave(),
      chapter: this.storyState.derive().chapter,
      interactTarget: this.interaction.currentTarget?.id ?? null,
      storyFlags: this.storyState.snapshot,
      objective: this.storyState.derive().objective,
      atmosphereProgress: this.islandWorld?.getAtmosphereState()?.progress ?? 0,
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
    this.ui.mobileGate.resumeBtn.removeEventListener('click', this.onMobileGateResumeBound);
    document.body.classList.remove('dev-mode');

    for (const unsubscribe of this.unsubscribeEvents) {
      unsubscribe();
    }
    this.unsubscribeEvents.length = 0;
    this.events.clear();

    this.topDownMap.dispose();
    this.touchControls.dispose();
    this.debugPanel.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.ending.close();
    this.interaction.clear();
    this.npcManager?.dispose();
    this.lampPoleProxy?.dispose();
    this.lampPoleCollider = null;
    this.crankHandleProxy?.dispose();
    this.hearthEmberProxy?.dispose();
    this.gearOilProxy?.dispose();
    this.marshLogPageProxy?.dispose();
    this.marshWickProxy?.dispose();
    this.chapelLogbookProxy?.dispose();
    this.soulAscensionVfx?.dispose();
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
      void this.islandWorld.loadGlbAssets(() => {
        if (this.disposed) return;
        // Precompile all shaders once behind startup fade so mobile never hitches mid-walk!
        this.renderer.compile(this.scene, this.camera.camera);
        this.renderer.shadowMap.needsUpdate = true;
      });

      this.npcManager = new NpcManager(this.scene, physics, this.islandWorld.unsafeColliders);
      void this.npcManager.loadAll();

      // Hari Dada's lamp pole pickup leaning cleanly against the Village Square well rim.
      this.lampPoleProxy = createLampPoleProxy(this.scene, 1.12, 1.6, 25.0);
      const poleCol = physics.createStaticCylinder(0.14, 0.92, { x: 1.12, y: 1.6 + 0.92, z: 25.0 });
      this.islandWorld.unsafeColliders.add(poleCol.handle);
      this.lampPoleCollider = poleCol;

      // Missing windmill crank handle on slatted apple crate clear of the Orchard Shed (Chapter 2).
      const crankX = -22.6;
      const crankZ = 1.35;
      const crankGroundY = sampleIslandHeight(crankX, crankZ);
      this.crankHandleProxy = createCrankHandleProxy(this.scene, crankX, crankGroundY, crankZ);
      const crateCol = physics.createStaticBox({
        halfExtents: { x: 0.38, y: 0.25, z: 0.31 },
        position: { x: crankX, y: crankGroundY + 0.25, z: crankZ },
      });
      this.islandWorld.unsafeColliders.add(crateCol.handle);

      // Ch 1: Bakery brick oven Hearth Ember brass flask pickup.
      this.hearthEmberProxy = createStoryPickupProxy(this.scene, {
        name: 'HearthEmberPickup',
        glbUrl: './assets/models/PROP_OIL_FLASK.glb',
        position: { x: 8.6, y: 1.6, z: 26.55 },
        ringColor: 0xff8c42,
        ringRadius: 0.42,
        bobAmp: 0.04,
        spinSpeed: 0.7,
        emissiveTintHex: 0xff6e24,
        emissiveIntensity: 2.0,
      });

      // Ch 2: Orchard shed Gear Oil brass flask pickup.
      const oilY = sampleIslandHeight(-25.1, 1.45);
      this.gearOilProxy = createStoryPickupProxy(this.scene, {
        name: 'GearOilPickup',
        glbUrl: './assets/models/PROP_OIL_FLASK.glb',
        position: { x: -25.1, y: oilY, z: 1.45 },
        ringColor: 0xffcf60,
        ringRadius: 0.42,
        bobAmp: 0.04,
        spinSpeed: 0.55,
        emissiveTintHex: 0xffc84a,
        emissiveIntensity: 1.8,
      });

      // Ch 3: Torn Log Page lying flat on the octagonal Marsh hub deck (y = 0.60).
      this.marshLogPageProxy = createStoryPickupProxy(this.scene, {
        name: 'MarshLogPagePickup',
        glbUrl: './assets/models/PROP_LOG_PAGE.glb',
        position: { x: 33.75, y: 0.605, z: 5.55 },
        yawRad: 0.55,
        scale: 1.6,
        ringColor: 0xffe09a,
        ringRadius: 0.36,
        bobAmp: 0,
        spinSpeed: 0,
      });

      // Ch 3: Sacred Reed Wick brass flask waiting at the far north stepping stone (#6).
      this.marshWickProxy = createStoryPickupProxy(this.scene, {
        name: 'MarshWickPickup',
        glbUrl: './assets/models/PROP_OIL_FLASK.glb',
        position: { x: 36.6, y: 0.22, z: -7.2 },
        ringColor: 0xffd070,
        ringRadius: 0.44,
        bobAmp: 0.05,
        spinSpeed: 0.8,
        emissiveTintHex: 0xffc04c,
        emissiveIntensity: 2.2,
      });

      // Ch 4: Keeper's Final Logbook resting flush on the carved stone Chapel altar.
      this.chapelLogbookProxy = createStoryPickupProxy(this.scene, {
        name: 'ChapelLogbookPickup',
        glbUrl: './assets/models/PROP_KEEPERS_LOGBOOK.glb',
        position: { x: 28.0, y: 5.94, z: -34.18 },
        yawRad: 0,
        scale: 1.25,
        ringColor: 0xa6e0ff,
        ringRadius: 0.46,
        bobAmp: 0,
        spinSpeed: 0,
      });

      // Beat 1 Finale: Hari Dada rising golden spirit motes VFX.
      this.soulAscensionVfx = new SoulAscensionVfx(this.scene);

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

  private beginPlayAfterPlatformMode(): void {
    this.ui.playOverlay.classList.add('hidden');
    this.ui.pause.root.classList.add('hidden');
    if (!this.shell.isMobile) {
      // Laptop / desktop: enter optional fullscreen nicely without forcing it back if exited.
      void this.shell.requestFullscreen();
      this.setPlaying(true);
      if (!this.debugPanel.isVisible && !this.topDownMap.isVisible) {
        this.input.requestPointerLock();
      }
      this.ui.canvas.focus();
      return;
    }

    // Mobile: request fullscreen + landscape lock inside the tap gesture FIRST and wait briefly
    // for orientation to settle so controls never flash and disappear in portrait mode.
    this.pausedByMobileGate = true;
    void this.shell.enterMobilePlayMode().finally(() => {
      window.setTimeout(() => {
        this.handleResize();
        this.handleEnvironmentChange();
        if (!this.shell.needsMobileGate() && this.finalePhase === 'idle') {
          this.pausedByMobileGate = false;
          this.setPlaying(true);
          this.ui.canvas.focus();
        }
      }, 280);
    });
  }

  private enterFullscreenForPlatform(): void {
    if (this.shell.isMobile) {
      void this.shell.enterMobilePlayMode();
    } else {
      // Laptop / desktop: enter fullscreen nicely on Play/Continue without forcing it back if exited.
      void this.shell.requestFullscreen();
    }
  }

  private handleEnvironmentChange(): void {
    this.handleResize();
    if (!this.shell.isMobile) {
      this.mobileGateActive = false;
      this.pausedByMobileGate = false;
      this.ui.mobileGate.root.classList.add('hidden');
      return;
    }

    // Startup portrait gate (before opening story / Title Screen).
    if (!this.hasStartedOnce) {
      if (this.startupOrientationCb) {
        if (!this.shell.isPortrait()) {
          const cb = this.startupOrientationCb;
          this.startupOrientationCb = null;
          this.mobileGateActive = false;
          this.ui.mobileGate.root.classList.add('hidden');
          this.ui.mobileGate.resumeBtn.textContent = 'Resume';
          cb();
        }
      } else {
        this.mobileGateActive = false;
        this.ui.mobileGate.root.classList.add('hidden');
      }
      return;
    }

    if (this.shell.needsMobileGate()) {
      const portrait = this.shell.isPortrait();
      this.ui.mobileGate.title.textContent = portrait
        ? 'Turn phone sideways'
        : 'Resume full screen';
      this.ui.mobileGate.text.textContent = portrait
        ? 'The Last Lamplighter is played in landscape. Rotate your phone and tap Resume.'
        : 'Tap Resume to return to landscape full screen and continue playing.';
      this.ui.mobileGate.resumeBtn.textContent = 'Resume';
      this.mobileGateActive = true;
      this.ui.mobileGate.root.classList.remove('hidden');
      if (this.playing) {
        this.pausedByMobileGate = true;
        this.playing = false;
        this.input.setActive(false);
        this.touchControls.setVisible(false);
        this.interaction.setSuppressed(true);
      }
      this.ui.pause.root.classList.add('hidden');
    } else {
      const wasGated = this.mobileGateActive || this.pausedByMobileGate;
      this.mobileGateActive = false;
      this.ui.mobileGate.root.classList.add('hidden');
      if (wasGated && this.pausedByMobileGate && this.finalePhase === 'idle') {
        this.pausedByMobileGate = false;
        this.setPlaying(true);
        this.ui.canvas.focus();
      }
    }
  }

  private restoreGameplayPointerLock(): void {
    if (
      !this.shell.isMobile &&
      this.playing &&
      !this.debugPanel.isVisible &&
      !this.topDownMap.isVisible &&
      !this.camera.isFreeCam &&
      !this.dialogue.isOpen &&
      !this.activeEventCam
    ) {
      this.input.requestPointerLock();
      this.ui.canvas.focus();
    }
  }

  private setMapVisible(visible: boolean): void {
    if (this.worldMode !== 'island' && visible) return;
    this.topDownMap.setVisible(visible);
    if (visible) {
      if (this.input.isPointerLocked) {
        this.keepPlayingOnUnlock = true;
        this.input.exitPointerLock();
      }
    } else {
      this.restoreGameplayPointerLock();
    }
  }

  private toggleMap(): void {
    this.setMapVisible(!this.topDownMap.isVisible);
  }

  private setDevMode(enabled: boolean): void {
    this.devMode = enabled;
    this.input.setDevMode(enabled);
    document.body.classList.toggle('dev-mode', enabled);
    if (enabled) {
      this.debugPanel.setVisible(true);
      if (this.input.isPointerLocked) {
        this.keepPlayingOnUnlock = true;
        this.input.exitPointerLock();
      }
    } else {
      if (this.debugPanel.isVisible) {
        this.debugPanel.setVisible(false);
      }
      if (this.camera.isFreeCam) {
        this.camera.setFreeCam(false);
        this.input.setFreeCamLookEnabled(false);
      }
    }
    this.showZoneBanner(
      enabled ? 'Developer mode ON' : 'Developer mode OFF',
      enabled ? '` Debug · F Free Cam · 1–6 Zones · Asset Studio' : 'Debug tools hidden',
    );
  }

  private toggleFreeCam(): void {
    const active = this.camera.toggleFreeCam();
    this.input.setFreeCamLookEnabled(active);
    if (active && this.input.isPointerLocked) {
      // Release pointer lock cleanly when entering Free Cam so the OS cursor never gets trapped!
      this.keepPlayingOnUnlock = true;
      this.input.exitPointerLock();
    }
    // Also guard legacy Free Cam banner string
    this.showZoneBanner(
      active ? 'Free Camera ON' : 'Free Camera OFF',
      active
        ? 'WASD fly · E/Space up · Q/C down · Drag/Mouse look · Scroll speed · F exit'
        : 'Returned to Meera',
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
    this.ui.playButton.textContent = this.hasStartedOnce ? 'Resume' : hasSave ? 'New Game' : 'Play';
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
    this.finalePhase = 'idle';
    this.finaleElapsedSec = 0;
    this.soulAscensionVfx?.stop();
    this.camera.setCinematicPose(null);
    this.ending.close();

    this.storyState.replaceAll(saved.flags);
    this.puzzleState = {
      chapelMirrors: [...saved.puzzles.chapelMirrors] as [number, number, number, number],
      marshCheckpointIndex: saved.puzzles.marshCheckpointIndex,
    };
    this.player.teleportTo(
      { x: saved.player.x, y: saved.player.y, z: saved.player.z },
      saved.player.yawRad,
    );
    this.camera.snapToTarget(saved.player);
    this.islandState.updatePlayerZone(saved.player.x, saved.player.z);

    // Sync counters BEFORE applying flags so continuing never triggers phantom lamp/barrier SFX.
    const view = this.storyState.derive();
    this.lastLitCount = view.litLamps.length;
    this.lastBarrierCount = view.openBarriers.length;
    this.applyStoryFlagsToWorld(true);

    if (saved.flags.sunrise_complete || saved.flags.ending_chosen === 'dawn') {
      // Completed Morning Free Roam: snap straight to finished daylight with ship docked & beams cleared.
      this.islandWorld?.setAtmosphereOverride(1.0, true);
      this.islandWorld?.setShipSunriseProgress(1.0);
      this.islandWorld?.setEnergyStreamsHidden(true);
      this.chapelBeams?.setMorningHidden(true);
      this.npcManager?.setVisible('elian', false);
      this.renderer.shadowMap.needsUpdate = true;
    } else if (saved.flags.soul_freed) {
      // Reloaded mid-finale (after Beat 1 saved): smoothly resume Beat 2 sunrise & ship arrival!
      this.finalePhase = 'sunrise';
      this.finaleElapsedSec = 0;
      this.playing = false;
      this.input.setActive(false);
      this.interaction.setSuppressed(true);
      this.ui.hudHint.classList.add('hidden');
      this.ui.objectiveHud.classList.add('hidden');
      this.npcManager?.setVisible('elian', false);
      this.islandWorld?.setAtmosphereOverride(0.86, true);
      this.islandWorld?.setShipSunriseProgress(0);
    } else {
      this.islandWorld?.setAtmosphereOverride(null, true);
      this.islandWorld?.setShipSunriseProgress(0);
      this.islandWorld?.setEnergyStreamsHidden(false);
      this.renderer.shadowMap.needsUpdate = true;
    }
    return true;
  }

  private startNewGame(): void {
    this.saveSystem.clear();
    this.finalePhase = 'idle';
    this.finaleElapsedSec = 0;
    this.soulAscensionVfx?.stop();
    this.camera.setCinematicPose(null);
    this.islandWorld?.setAtmosphereOverride(null, true);
    this.islandWorld?.setEnergyStreamsHidden(false);
    this.islandWorld?.setShipSunriseProgress(0);
    this.npcManager?.setOpacity('elian', 1);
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
    this.activeEventCam = null;
    this.applyStoryFlagsToWorld(true);
    this.autosave();
  }

  private startEventCamera(
    fromPos: { x: number; y: number; z: number },
    toPos: { x: number; y: number; z: number },
    lookAt: { x: number; y: number; z: number },
    duration: number,
  ): void {
    if (this.finalePhase !== 'idle') return;
    this.activeEventCam = { fromPos, toPos, lookAt, elapsed: 0, duration };
    this.interaction.setSuppressed(true);
    this.camera.setCinematicPose(fromPos, lookAt);
  }

  private endEventCamera(): void {
    if (!this.activeEventCam) return;
    this.activeEventCam = null;
    this.camera.setCinematicPose(null);
    this.interaction.setSuppressed(!this.playing || this.camera.isFreeCam || this.dialogue.isOpen);
    this.restoreGameplayPointerLock();
  }

  private startFinaleSequence(): void {
    if (this.finalePhase !== 'idle') return;
    this.finalePhase = 'ascension';
    this.finaleElapsedSec = 0;
    this.playing = false;
    this.input.setActive(false);
    this.interaction.setSuppressed(true);
    this.ui.hudHint.classList.add('hidden');
    this.ui.objectiveHud.classList.add('hidden');
    // Hold twilight sky (0.86) during Beat 1 — sunrise starts ONLY AFTER Hari Dada ascends!
    this.islandWorld?.setAtmosphereOverride(0.86, false);
    this.islandWorld?.setShipSunriseProgress(0);
    this.npcManager?.setVisible('elian', true);
    this.npcManager?.setOpacity('elian', 1);
    this.soulAscensionVfx?.start({ x: -4.5, y: 12.0, z: -42.5 });
    this.audio.play('ascension');
    this.autosave();
  }

  private showEnding(): void {
    this.finalePhase = 'idle';
    this.finaleElapsedSec = 0;
    this.storyState.setFlags({ soul_freed: true, sunrise_complete: true, ending_chosen: 'dawn' });
    this.applyStoryFlagsToWorld();
    this.islandWorld?.setAtmosphereOverride(1.0, true);
    this.islandWorld?.setEnergyStreamsHidden(true);
    this.islandWorld?.setShipSunriseProgress(1.0);
    this.chapelBeams?.setMorningHidden(true);
    this.npcManager?.setVisible('elian', false);
    this.renderer.shadowMap.needsUpdate = true;
    this.audio.play('harbourBell');
    // Immediately hand control back to Meera with a brief auto-dismissing epilogue toast!
    this.camera.setCinematicPose(null);
    this.camera.snapToTarget(this.player.getTelemetry().position);
    this.setPlaying(true);
    this.ui.canvas.focus();
    this.ending.show(4500);
    this.autosave();
  }

  private jumpToChapter(chapter: 1 | 2 | 3 | 4 | 5): void {
    this.dialogue.close();
    this.activeEventCam = null;
    this.camera.setCinematicPose(null);
    this.ending.close();
    this.storyState.jumpToChapter(chapter);
    if (chapter <= 4) {
      this.puzzleState.chapelMirrors = [...CHAPEL_INITIAL_ANGLES] as [
        number,
        number,
        number,
        number,
      ];
    } else {
      this.puzzleState.chapelMirrors = [...CHAPEL_SOLVED_ANGLES] as [
        number,
        number,
        number,
        number,
      ];
    }
    if (chapter <= 3) {
      this.islandWorld?.setEnergyStreamsHidden(false);
    }
    const zoneIndexByChapter: Record<1 | 2 | 3 | 4 | 5, number> = {
      1: 1,
      2: 3,
      3: 4,
      4: 5,
      5: 6,
    };
    this.applyStoryFlagsToWorld(true);
    this.teleportToZone(zoneIndexByChapter[chapter]);
    this.autosave();
  }

  private solveCurrentPuzzle(): void {
    const ch = this.storyState.derive().chapter;
    if (ch === 2) {
      this.storyState.setFlags({
        has_crank_handle: true,
        has_oil_flask: true,
        windmill_turned: true,
      });
      this.orchardHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.showZoneBanner('Windmill Solved', 'The orchard mist clears. Light Bagicha Lamp (L2)!');
    } else if (ch === 3) {
      this.storyState.setFlags({ read_marsh_log_page: true, has_marsh_wick: true });
      this.puzzleState.marshCheckpointIndex = 6;
      this.marshHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.player.teleportTo({ x: 35.0, y: 0.62, z: 4.8 });
      this.camera.snapToTarget({ x: 35.0, y: 0.62, z: 4.8 });
      this.showZoneBanner('Marsh Crossed', 'Placed at the hub deck with Sacred Reed Wick.');
    } else if (ch === 4) {
      this.puzzleState.chapelMirrors = [...CHAPEL_SOLVED_ANGLES] as [
        number,
        number,
        number,
        number,
      ];
      this.storyState.setFlags({ chapel_puzzle_solved: true });
      this.chapelHintTimer.reset();
      this.audio.play('puzzleSolved');
      this.showZoneBanner('Mirrors Aligned', 'Moonlight beam reaches Aastha Lamp (L4)!');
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
      this.ui.objectiveHud.classList.remove('hidden');
    } else if (this.hasStartedOnce && !this.activeEventCam) {
      this.ui.pause.sensitivityInput.value = String(this.config.camera.mouseSensitivity);
      this.ui.pause.invertYCheckbox.checked = this.config.camera.invertY;
      this.ui.pause.root.classList.remove('hidden');
      this.loop.resetAccumulator();
    } else if (!this.activeEventCam) {
      this.refreshTitleButtons();
      this.ui.playOverlay.classList.remove('hidden');
      this.loop.resetAccumulator();
    }
    this.interaction.setSuppressed(
      !playing || this.camera.isFreeCam || this.dialogue.isOpen || this.activeEventCam !== null,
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

    registerNpc('bram', 'Talk to Govind Kaka', () =>
      selectGovindDialogueId(this.storyState.mutableFlags),
    );
    registerNpc('nila', 'Talk to Kavita Didi', () =>
      selectKavitaDialogueId(this.storyState.mutableFlags),
    );
    registerNpc('pip', 'Talk to Karan', () => selectKaranDialogueId(this.storyState.mutableFlags));
    registerNpc('elian', 'Speak with Hari Dada', () => 'dlg_hari_farewell');

    // Ch 1: Hari Dada's lamp pole pickup leaning against the Village Square well.
    this.interaction.register({
      id: 'pickup-lamp-pole',
      label: "Take Hari Dada's Lamp Pole",
      position: { x: 1.12, y: 1.6, z: 25.0 },
      radius: 2.8,
      cameraFocusHeight: 0.9,
      isAvailable: () =>
        this.storyState.getFlag('met_kavita') && !this.storyState.getFlag('has_lamp_pole'),
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 1.12, y: 2.4, z: 25.0 });
        this.dialogue.start('dlg_pole_pickup');
      },
    });

    // Ch 1: Optional dead harbour buoy notice on pier edge (slim radius so pier centre reaches Govind Kaka cleanly).
    this.interaction.register({
      id: 'dock-buoy-notice',
      label: 'Inspect Harbour Buoy Lantern',
      position: { x: -1.05, y: 0.7, z: 48.2 },
      radius: 1.65,
      cameraFocusHeight: 0.8,
      onInteract: () => {
        this.camera.setDialogueFocus({ x: -1.05, y: 1.4, z: 48.2 });
        this.dialogue.start('dlg_harbour_notice');
      },
    });

    // Ch 1: Bakery brick oven Hearth Ember brass flask pickup.
    this.interaction.register({
      id: 'pickup-hearth-ember',
      label: 'Gather Hearth Ember',
      position: { x: 8.6, y: 1.6, z: 26.55 },
      radius: 2.8,
      cameraFocusHeight: 0.8,
      isAvailable: () =>
        this.storyState.getFlag('met_kavita') && !this.storyState.getFlag('has_hearth_ember'),
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 8.6, y: 2.2, z: 26.55 });
        this.dialogue.start('dlg_ember_pickup');
      },
    });

    // Ch 1: Great Lamp L1 (Aangan Lamp — requires both Lamp Pole & Hearth Ember).
    const l1 = ISLAND_LAMPS.find((l) => l.id === 'L1');
    if (l1) {
      const l1Col = this.islandWorld?.getColliderHandle('L1');
      this.interaction.register({
        id: 'lamp-L1',
        label: 'Light Aangan Lamp',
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
          if (
            !this.storyState.getFlag('has_lamp_pole') ||
            !this.storyState.getFlag('has_hearth_ember')
          ) {
            this.dialogue.start('dlg_lamp_L1_need_items');
          } else {
            this.dialogue.start('dlg_lamp_L1_lit');
          }
        },
      });
    }

    // Ch 2: Missing Windmill Crank Handle pickup beside the Orchard Shed.
    const crankPos = this.crankHandleProxy?.position ?? { x: -22.6, y: 1.85, z: 1.35 };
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

    // Ch 2: Orchard Shed Gear Oil flask pickup.
    const oilY = sampleIslandHeight(-25.1, 1.45);
    this.interaction.register({
      id: 'pickup-gear-oil',
      label: 'Take Gear Oil Flask',
      position: { x: -25.1, y: oilY, z: 1.45 },
      radius: 2.8,
      cameraFocusHeight: 0.7,
      isAvailable: () => !this.storyState.getFlag('has_oil_flask'),
      onInteract: () => {
        this.orchardHintTimer.reset();
        this.camera.setDialogueFocus({ x: -25.1, y: oilY + 0.6, z: 1.45 });
        this.dialogue.start('dlg_oil_found');
      },
    });

    // Ch 2: Orchard Windmill Crank Frame (`PROP_WINDMILL_CRANK` — requires handle + gear oil!).
    const wmCrank = ISLAND_STRUCTURES.find((s) => s.id === 'orchard-crank');
    if (wmCrank) {
      const crankCol = this.islandWorld?.getColliderHandle('orchard-crank');
      this.interaction.register({
        id: 'orchard-crank',
        label: 'Oil & Turn Windmill Crank',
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
          if (
            !this.storyState.getFlag('has_crank_handle') ||
            !this.storyState.getFlag('has_oil_flask')
          ) {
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
        label: 'Light Bagicha Lamp',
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

    // Ch 3: Karan's marsh bridge warning note at footbridge entry.
    this.interaction.register({
      id: 'marsh-warning-note',
      label: "Read Karan's Bridge Warning",
      position: { x: 19.6, y: 0.72, z: 9.5 },
      radius: 3.0,
      cameraFocusHeight: 0.9,
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 19.6, y: 1.4, z: 9.5 });
        this.dialogue.start('dlg_Karan_marsh_intro');
      },
    });

    // Ch 3: Torn Log Page lying on the octagonal Marsh hub deck.
    this.interaction.register({
      id: 'marsh-log-page',
      label: 'Read Torn Log Page',
      position: { x: 33.75, y: 0.61, z: 5.55 },
      radius: 2.6,
      cameraFocusHeight: 0.7,
      isAvailable: () => !this.storyState.getFlag('read_marsh_log_page'),
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 33.75, y: 1.1, z: 5.55 });
        this.dialogue.start('dlg_marsh_log_page');
      },
    });

    // Ch 3: Sacred Reed Wick pickup on the far north stepping stone (#6).
    this.interaction.register({
      id: 'marsh-reed-wick',
      label: 'Take Sacred Reed Wick',
      position: { x: 36.6, y: 0.22, z: -7.2 },
      radius: 2.8,
      cameraFocusHeight: 0.7,
      isAvailable: () =>
        !this.storyState.getFlag('has_marsh_wick') && !this.storyState.getFlag('lit_L3'),
      onInteract: () => {
        this.marshHintTimer.reset();
        this.camera.setDialogueFocus({ x: 36.6, y: 0.85, z: -7.2 });
        this.dialogue.start('dlg_marsh_wick_found');
      },
    });

    // Ch 3: Great Lamp L3 (Leaning Marsh Lamp — requires torn log page + Sacred Reed Wick!).
    const l3 = ISLAND_LAMPS.find((l) => l.id === 'L3');
    if (l3) {
      const l3Col = this.islandWorld?.getColliderHandle('L3');
      this.interaction.register({
        id: 'lamp-L3',
        label: 'Light Taal Lamp',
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
          if (
            !this.storyState.getFlag('read_marsh_log_page') ||
            !this.storyState.getFlag('has_marsh_wick')
          ) {
            this.dialogue.start('dlg_lamp_L3_need_wick');
          } else {
            this.dialogue.start('dlg_lamp_L3_lit');
          }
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

    // Ch 4: Keeper's Final Logbook resting atop the carved stone Chapel altar.
    this.interaction.register({
      id: 'chapel-keepers-logbook',
      label: "Read Keeper's Logbook",
      position: { x: 28.0, y: 5.94, z: -34.18 },
      radius: 2.9,
      cameraFocusHeight: 0.7,
      onInteract: () => {
        this.camera.setDialogueFocus({ x: 28.0, y: 6.4, z: -34.18 });
        this.dialogue.start('dlg_chapel_logbook');
      },
    });

    // Ch 4: ALL 4 Rotatable Chapel Mirrors (Sanctuary M0 inside ruin + Courtyard M1..M3).
    const mirrorDefs: readonly { id: string; label: string; index: 0 | 1 | 2 | 3 }[] = [
      { id: 'chapel-mirror-0', label: 'Rotate Sanctuary Mirror', index: 0 },
      { id: 'chapel-mirror-1', label: 'Rotate Mirror 1', index: 1 },
      { id: 'chapel-mirror-2', label: 'Rotate Mirror 2', index: 2 },
      { id: 'chapel-mirror-3', label: 'Rotate Mirror 3', index: 3 },
    ];
    for (const def of mirrorDefs) {
      const mStruct = ISLAND_STRUCTURES.find((s) => s.id === def.id);
      if (!mStruct) continue;
      const mCol = this.islandWorld?.getColliderHandle(def.id);
      this.interaction.register({
        id: def.id,
        label: def.label,
        position: mStruct.position,
        radius: 3.4,
        ...(mCol !== undefined ? { colliderHandle: mCol } : {}),
        cameraFocusHeight: 1.4,
        isAvailable: () => !this.storyState.getFlag('lit_L4'),
        onInteract: () => {
          this.rotateChapelMirror(def.index);
        },
      });
    }

    // Ch 4: Great Lamp L4 (Chapel Gothic Lamp).
    const l4 = ISLAND_LAMPS.find((l) => l.id === 'L4');
    if (l4) {
      const l4Col = this.islandWorld?.getColliderHandle('L4');
      this.interaction.register({
        id: 'lamp-L4',
        label: 'Light Aastha Lamp',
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

    // Ch 5: Interactive brass heart valve (`Spin_ValveWheel`) on Usha Lamp (L5).
    this.interaction.register({
      id: 'lamp-L5-valve',
      label: 'Turn Brass Heart Valve',
      position: { x: -7.7, y: 12.58, z: -41.64 },
      radius: 3.1,
      cameraFocusHeight: 0.9,
      isAvailable: () =>
        !this.storyState.getFlag('turned_L5_valve') && !this.storyState.getFlag('lit_L5'),
      onInteract: () => {
        this.audio.play('puzzleSolved');
        this.camera.setDialogueFocus({ x: -7.7, y: 12.9, z: -41.64 });
        this.dialogue.start('dlg_L5_valve_turned');
      },
    });

    // Ch 5: Great Lamp L5 (Usha Lamp — requires turning the brass heart valve first!).
    const l5 = ISLAND_LAMPS.find((l) => l.id === 'L5');
    if (l5) {
      const l5Col = this.islandWorld?.getColliderHandle('L5');
      this.interaction.register({
        id: 'lamp-L5',
        label: 'Light Usha Lamp',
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
          if (!this.storyState.getFlag('turned_L5_valve')) {
            this.dialogue.start('dlg_L5_need_valve');
          } else {
            this.dialogue.start('dlg_lamp_L5_lit');
          }
        },
      });
    }
  }

  private rotateChapelMirror(index: 0 | 1 | 2 | 3): void {
    this.chapelHintTimer.reset();
    this.puzzleState.chapelMirrors = rotateMirror(this.puzzleState.chapelMirrors, index);
    const beam = computeChapelBeams(this.puzzleState.chapelMirrors);
    this.islandWorld?.setChapelMirrorAngles(this.puzzleState.chapelMirrors);
    this.chapelBeams?.setStatus(beam);

    if (beam.solved && !this.storyState.getFlag('chapel_puzzle_solved')) {
      this.audio.play('puzzleSolved');
      this.storyState.setFlags({ chapel_puzzle_solved: true });
      this.showZoneBanner('Beam connected', 'Aastha Lamp is ready to light.');
      this.islandWorld?.triggerSparkPulse({ x: 31.2, y: 7.4, z: -21.2 }, 0xc8ebff);
      this.startEventCamera(
        { x: 25.4, y: 8.6, z: -14.2 },
        { x: 26.8, y: 8.2, z: -15.6 },
        { x: 31.2, y: 7.2, z: -21.2 },
        1.9,
      );
    } else {
      this.audio.play('mirrorRatchet');
    }
    this.applyStoryFlagsToWorld();
    this.autosave();
  }

  private resetCurrentPuzzles(): void {
    this.puzzleState.chapelMirrors = [...CHAPEL_INITIAL_ANGLES] as [number, number, number, number];
    this.puzzleState.marshCheckpointIndex = -1;
    this.orchardHintTimer.reset();
    this.marshHintTimer.reset();
    this.chapelHintTimer.reset();
    this.applyStoryFlagsToWorld();
  }

  private applyStoryFlagsToWorld(instant = false): void {
    const view = this.storyState.derive();

    // Minimal top-left HUD: chapter name and next instruction only.
    this.ui.chapterBadge.textContent = view.chapterTitle;
    this.ui.objectiveText.textContent = view.objective;

    // Lamp pole pickup visibility vs Mira carrying the staff (disable collider once picked up!).
    this.lampPoleProxy?.setVisible(!view.staffVisible);
    this.lampPoleCollider?.setEnabled(!view.staffVisible);
    this.playerVisual.setStaffVisible(view.staffVisible);

    // Ch 1 & 2: Pickups & windmill crank/oil visuals.
    this.hearthEmberProxy?.setVisible(
      this.storyState.getFlag('met_kavita') && !this.storyState.getFlag('has_hearth_ember'),
    );
    this.crankHandleProxy?.setVisible(!this.storyState.getFlag('has_crank_handle'));
    this.gearOilProxy?.setVisible(!this.storyState.getFlag('has_oil_flask'));
    this.marshLogPageProxy?.setVisible(!this.storyState.getFlag('read_marsh_log_page'));
    this.marshWickProxy?.setVisible(
      !this.storyState.getFlag('has_marsh_wick') && !this.storyState.getFlag('lit_L3'),
    );
    this.islandWorld?.setWindmillTurned(this.storyState.getFlag('windmill_turned'), instant);
    this.islandWorld?.setL5ValveTurned(this.storyState.getFlag('turned_L5_valve'));
    this.islandWorld?.setLighthouseHeartbeat(
      this.storyState.getFlag('lit_L4') && !this.storyState.getFlag('lit_L5'),
    );
    this.islandWorld?.setEnergyStreamsHidden(this.storyState.getFlag('sunrise_complete'));

    // Ch 3: Marsh stepping-stone rings & next safe stone highlight.
    const nextStone = getNextSafeMarshStone(this.puzzleState.marshCheckpointIndex);
    this.marshVisual?.setVisible(!this.storyState.getFlag('lit_L3'));
    this.marshVisual?.setNextSafeStone(nextStone?.index ?? 0);

    // Ch 4: Chapel mirrors & live beam status.
    const beam = computeChapelBeams(this.puzzleState.chapelMirrors);
    this.islandWorld?.setChapelMirrorAngles(this.puzzleState.chapelMirrors);
    this.chapelBeams?.setStatus(beam);
    this.chapelBeams?.setRingsVisible(!this.storyState.getFlag('lit_L4'));
    this.chapelBeams?.setMorningHidden(this.storyState.getFlag('sunrise_complete'));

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
    this.islandWorld?.syncState(this.islandState, instant);
    this.islandWorld?.setWickTarget(view.jugnuTarget);

    // Play placeholder sound cues when lamps ignite or barriers open.
    if (view.litLamps.length > this.lastLitCount) {
      this.audio.play('lampLit');
    } else if (view.openBarriers.length > this.lastBarrierCount) {
      this.audio.play('barrierOpen');
    }
    this.lastLitCount = view.litLamps.length;
    this.lastBarrierCount = view.openBarriers.length;

    // Hari Dada appears on Lighthouse summit as soon as Usha Lamp (L5) is lit.
    // Only guard hiding him while dialogue or Beat 1 ascension dissolve is still running!
    if (view.hariVisible && this.finalePhase === 'idle') {
      this.npcManager?.setVisible('elian', true);
      this.npcManager?.setOpacity('elian', 1);
    } else if (!view.hariVisible && this.finalePhase === 'idle' && !this.dialogue.isOpen) {
      this.npcManager?.setVisible('elian', false);
      this.npcManager?.setOpacity('elian', 0);
    }
  }

  private getTargetPixelRatio(): number {
    if (this.shell.isMobile) {
      return this.mobileDpr;
    }
    return Math.min(window.devicePixelRatio || 1, this.config.renderer.maxPixelRatio);
  }

  private handleResize(): void {
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(width, height, false);
    this.camera.setAspect(width / height);
  }

  private fixedUpdate(fixedDt: number): void {
    if (this.shell.isMobile) {
      const move = this.touchControls.moveState;
      this.input.setTouchMovement(move.moveX, move.moveY, move.run);
    }
    const tickInput =
      this.camera.isFreeCam || this.dialogue.isOpen || this.activeEventCam !== null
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

    if (this.shell.isMobile) {
      this.touchControls.update(clampedDt);
    }
    if (this.camera.isFreeCam) {
      const freeInput = this.input.consumeFreeCamInput();
      this.camera.updateFreeCam(clampedDt, freeInput);
    } else {
      const cameraInput = this.input.consumeCameraInput();
      this.camera.update(clampedDt, transform.position, cameraInput);
    }

    this.islandWorld?.update(clampedDt, playerTelemetry.position);
    const atmo = this.islandWorld?.getAtmosphereState();
    if (atmo) {
      this.chapelBeams?.setCelestialColor(atmo.chapelCoreHex, atmo.chapelSheathHex);
      this.audio.setAtmosphereMood(atmo.progress, this.storyState.getFlag('lit_L5'));
    }
    if (this.worldMode === 'island') {
      const px = playerTelemetry.position.x;
      const pz = playerTelemetry.position.z;
      const onPier = pz >= 43.0 && Math.abs(px) < 12.0;
      const distFromShore = onPier
        ? 0
        : Math.max(0, sampleCoastRadius(Math.atan2(pz, px)) - Math.hypot(px, pz));
      // Smoothly silence ocean waves once > 22 m inland; full gentle shore wash within 5 m of sea.
      const tShore = Math.max(0, Math.min(1, (distFromShore - 5.0) / 17.0));
      const shoreProx = 1.0 - tShore * tShore * (3.0 - 2.0 * tShore);
      this.audio.setShoreProximity(shoreProx);
    } else {
      this.audio.setShoreProximity(0);
    }
    this.npcManager?.update(clampedDt, playerTelemetry.position);
    this.lampPoleProxy?.update(clampedDt);
    this.crankHandleProxy?.update(clampedDt);
    this.hearthEmberProxy?.update(clampedDt);
    this.gearOilProxy?.update(clampedDt);
    this.marshLogPageProxy?.update(clampedDt);
    this.marshWickProxy?.update(clampedDt);
    this.chapelLogbookProxy?.update(clampedDt);
    this.chapelBeams?.update(clampedDt);
    this.marshVisual?.setProximityState(
      playerTelemetry.position.x,
      playerTelemetry.position.z,
      this.storyState.getFlag('has_lamp_pole'),
    );
    this.marshVisual?.update(clampedDt);
    this.dialogue.update(clampedDt);

    // Brief skippable in-world event showcase camera (lamp ignite, windmill wake, mist clear, beam connect)
    if (this.activeEventCam) {
      const ev = this.activeEventCam;
      ev.elapsed += clampedDt;
      const p = Math.min(1, ev.elapsed / ev.duration);
      const ease = p * p * (3 - 2 * p);
      this.camera.setCinematicPose(
        {
          x: ev.fromPos.x + (ev.toPos.x - ev.fromPos.x) * ease,
          y: ev.fromPos.y + (ev.toPos.y - ev.fromPos.y) * ease,
          z: ev.fromPos.z + (ev.toPos.z - ev.fromPos.z) * ease,
        },
        ev.lookAt,
      );
      if (p >= 1) {
        this.endEventCamera();
      }
    }

    // Sequential Finale Cutscene: Beat 1 (Hari Dada Ascension ~5 s) -> Beat 2 (Slow Sunrise & Ship ~9.5 s) -> Epilogue
    if (this.finalePhase === 'ascension') {
      this.finaleElapsedSec += clampedDt;
      const aProgress = Math.min(1, this.finaleElapsedSec / 5.0);
      // Dissolve Hari Dada gracefully into golden rising motes over the first 2.6 s
      this.npcManager?.setOpacity('elian', Math.max(0, 1 - this.finaleElapsedSec / 2.6));
      this.camera.setCinematicPose(
        { x: -1.1, y: 13.6 + aProgress * 1.4, z: -35.8 - aProgress * 0.4 },
        { x: -4.5, y: 13.2 + aProgress * 6.2, z: -42.5 },
      );
      const finished = this.soulAscensionVfx?.update(clampedDt) ?? true;
      if (finished) {
        this.storyState.setFlags({ soul_freed: true });
        this.npcManager?.setVisible('elian', false);
        this.finalePhase = 'sunrise';
        this.finaleElapsedSec = 0;
        this.autosave();
      }
    } else if (this.finalePhase === 'sunrise') {
      this.finaleElapsedSec += clampedDt;
      const sProgress = Math.min(1, this.finaleElapsedSec / 9.5);
      const ease = sProgress * sProgress * (3 - 2 * sProgress);
      // Slow sunrise sky melt (0.86 -> 1.00) + stranded harbour ship gliding across the cove!
      this.islandWorld?.setAtmosphereOverride(0.86 + ease * 0.14, true);
      this.islandWorld?.setShipSunriseProgress(ease);
      // Sweep cleanly from south-west across the Dock cove framing the arriving kotia ship, pier, Lighthouse & rising sun
      this.camera.setCinematicPose(
        { x: -18.0 + ease * 6.0, y: 12.5 - ease * 2.7, z: 88.0 - ease * 9.0 },
        { x: 12.0 - ease * 7.0, y: 4.0 + ease * 1.2, z: 56.0 - ease * 12.0 },
      );
      if (sProgress >= 1) {
        this.showEnding();
      }
    }

    // Ch 3: Marsh stepping-stone check (wrong stone fades Mira back to last safe checkpoint!)
    if (this.marshResetCooldownSec > 0) {
      this.marshResetCooldownSec -= clampedDt;
    }
    if (
      this.worldMode === 'island' &&
      this.playing &&
      !this.dialogue.isOpen &&
      !this.activeEventCam &&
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
          this.marshVisual?.markSafeVisited(stone.index);
          if (stone.index > this.puzzleState.marshCheckpointIndex) {
            this.puzzleState.marshCheckpointIndex = stone.index;
            this.marshHintTimer.reset();
            this.autosave();
          }
        } else {
          this.audio.play('wrongStep');
          this.marshVisual?.triggerStoneWobble(stone.index);
          this.marshResetCooldownSec = 1.0;
          this.triggerRespawnFade();
          this.player.teleportTo(stone.checkpoint);
          this.camera.snapToTarget(stone.checkpoint);
          if (!this.storyState.getFlag('seen_marsh_wrong_once')) {
            this.dialogue.start('dlg_marsh_stone_wrong');
          } else {
            this.showZoneBanner('Slippery moss', 'Back on the dry deck.');
          }
        }
      }
    }

    // 60 s no-progress gentle hints (never block movement!)
    const activeZoneId = this.islandState.activeZone?.id ?? null;
    const hintActive =
      this.playing && !this.dialogue.isOpen && !this.activeEventCam && !this.camera.isFreeCam;
    if (
      this.orchardHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'orchard' && !this.storyState.getFlag('has_crank_handle'),
      )
    ) {
      this.showZoneBanner('Orchard shed', 'Check the crates along the east lane.');
    }
    if (
      this.marshHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'marsh' && !this.storyState.getFlag('lit_L3'),
      )
    ) {
      this.showZoneBanner('Marsh stones', 'Only the carved stones hold weight.');
    }
    if (
      this.chapelHintTimer.tick(
        clampedDt,
        hintActive && activeZoneId === 'chapel' && !this.storyState.getFlag('chapel_puzzle_solved'),
      )
    ) {
      this.showZoneBanner(
        'Chapel mirrors',
        'Aim the ruin mirror out the doorway, then turn the three outside.',
      );
    }

    // Surface-aware footsteps paced by Meera's movement speed (wood pier/boardwalk, stone plaza/chapel, grass).
    if (
      this.playing &&
      !this.dialogue.isOpen &&
      !this.activeEventCam &&
      !this.camera.isFreeCam &&
      playerTelemetry.grounded &&
      playerTelemetry.horizontalSpeed > 0.6
    ) {
      this.footstepAccum += clampedDt * (playerTelemetry.horizontalSpeed > 4.2 ? 3.5 : 2.3);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        const px = playerTelemetry.position.x;
        const pz = playerTelemetry.position.z;
        const isPier = pz > 44.0 && Math.abs(px) < 5.5;
        const isBoardwalk = px > 19.0 && px < 38.0 && pz > -10.5 && pz < 10.5;
        const isPlaza = Math.hypot(px, pz - 25) < 7.2 || Math.hypot(px - 28, pz + 31) < 6.0;
        this.audio.playFootstep(isPier || isBoardwalk ? 'wood' : isPlaza ? 'stone' : 'grass');
      }
    } else {
      this.footstepAccum = 0;
    }

    if (
      this.worldMode === 'island' &&
      this.playing &&
      !this.camera.isFreeCam &&
      !this.dialogue.isOpen &&
      !this.activeEventCam &&
      !this.ending.isOpen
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
    if (this.shell.isMobile) {
      const baseVisible =
        this.playing &&
        !this.mobileGateActive &&
        !this.dialogue.isOpen &&
        !this.topDownMap.isVisible &&
        this.finalePhase === 'idle';
      const skipOnly = Boolean(this.activeEventCam);
      this.touchControls.setVisible(baseVisible, skipOnly);
      this.touchControls.setInteractTarget(
        skipOnly ? null : (this.interaction.currentTarget?.label ?? null),
      );
    }

    this.physicsDebug.update(this.physics);
    // Refresh directional shadow map only when world/lighting changes or Meera travels
    // (0.90 m / 0.45 s on mobile where her instant 60 fps contact shadow keeps feet grounded,
    // 0.45 m / 0.18 s on desktop — zero redundant full-island shadow passes!).
    const curAtmo = atmo?.progress ?? 0;
    const curGlbs = this.islandWorld?.isGlbLoaded ?? false;
    const curLamps = this.islandState.getSnapshot().litLamps.length;
    const pMoved = Math.hypot(
      playerTelemetry.position.x - this.lastShadowPlayerPos.x,
      playerTelemetry.position.z - this.lastShadowPlayerPos.z,
    );
    const minMove = this.shell.isMobile ? 0.9 : 0.45;
    const minCooldown = this.shell.isMobile ? 0.45 : 0.18;
    const atmoDelta = this.shell.isMobile ? 0.03 : 0.015;
    this.shadowMoveCooldown = Math.max(0, this.shadowMoveCooldown - clampedDt);
    if (
      curGlbs !== this.lastShadowGlbsLoaded ||
      curLamps !== this.lastShadowLampCount ||
      Math.abs(curAtmo - this.lastShadowAtmo) > atmoDelta ||
      (pMoved > minMove && this.shadowMoveCooldown <= 0)
    ) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadowGlbsLoaded = curGlbs;
      this.lastShadowLampCount = curLamps;
      this.lastShadowAtmo = curAtmo;
      this.lastShadowPlayerPos.x = playerTelemetry.position.x;
      this.lastShadowPlayerPos.y = playerTelemetry.position.y;
      this.lastShadowPlayerPos.z = playerTelemetry.position.z;
      this.shadowMoveCooldown = minCooldown;
    }
    this.renderer.render(this.scene, this.camera.camera);

    // Gentle adaptive DPR governor on mobile: protects fill-rate only if sustained FPS drops < 38,
    // and climbs straight back up to crisp 1.5x whenever the phone sustains >= 54 fps.
    if (
      this.shell.isMobile &&
      this.playing &&
      !this.dialogue.isOpen &&
      !this.topDownMap.isVisible &&
      this.finalePhase === 'idle' &&
      rawDt > 1e-4 &&
      rawDt < 0.25
    ) {
      if (this.dprEvalWarmupSec > 0) {
        this.dprEvalWarmupSec -= rawDt;
      } else {
        this.dprEvalAccumSec += rawDt;
        this.dprEvalFrames += 1;
        if (this.dprEvalAccumSec >= 2.0) {
          const avgFps = this.dprEvalFrames / this.dprEvalAccumSec;
          this.dprEvalAccumSec = 0;
          this.dprEvalFrames = 0;
          let nextDpr = this.mobileDpr;
          if (avgFps < 38 && this.mobileDpr > 1.0) {
            nextDpr = Math.max(1.0, Math.round((this.mobileDpr - 0.15) * 100) / 100);
          } else if (avgFps >= 54 && this.mobileDpr < this.mobileMaxDpr) {
            nextDpr = Math.min(this.mobileMaxDpr, Math.round((this.mobileDpr + 0.15) * 100) / 100);
          }
          if (nextDpr !== this.mobileDpr) {
            this.mobileDpr = nextDpr;
            this.handleResize();
          }
        }
      }
    }

    if (this.worldMode === 'island') {
      const storyView = this.storyState.derive();
      this.topDownMap.render(playerTelemetry.position, playerTelemetry.yawRad, this.islandState, {
        objectiveTarget: storyView.jugnuTarget,
        sunriseComplete: this.storyState.getFlag('sunrise_complete'),
        showObjective: !this.storyState.getFlag('sunrise_complete'),
      });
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
