import './styles.css';
import { Game } from './core/Game';
import { SaveSystem } from './core/SaveSystem';
import { IntroPrologue } from './story/IntroPrologue';

function isWebGL2Available(): boolean {
  try {
    // Probe on a disposable offscreen canvas so #game-canvas context attributes
    // (such as mobile `antialias: false`) are never prematurely locked in.
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2', {
      alpha: false,
      depth: true,
      stencil: false,
    });
    return Boolean(context);
  } catch {
    return false;
  }
}

function getRequiredElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required DOM element #${id}`);
  }
  return element;
}

async function bootstrap(): Promise<void> {
  const canvas = getRequiredElement('game-canvas') as HTMLCanvasElement;
  const loadingOverlay = getRequiredElement('loading-overlay');
  const introOverlay = getRequiredElement('intro-overlay');
  const introLine = getRequiredElement('intro-line');
  const introDots = getRequiredElement('intro-dots');
  const introSkip = getRequiredElement('intro-skip') as HTMLButtonElement;
  const playOverlay = getRequiredElement('play-overlay');
  const continueButton = getRequiredElement('continue-button') as HTMLButtonElement;
  const playButton = getRequiredElement('play-button') as HTMLButtonElement;
  const newGameConfirm = getRequiredElement('new-game-confirm');
  const confirmNewYes = getRequiredElement('confirm-new-yes') as HTMLButtonElement;
  const confirmNewNo = getRequiredElement('confirm-new-no') as HTMLButtonElement;
  const errorOverlay = getRequiredElement('error-overlay');
  const errorMessage = getRequiredElement('error-message');
  const hudHint = getRequiredElement('hud-hint');
  const debugContainer = getRequiredElement('debug-panel');
  const mapOverlay = getRequiredElement('map-overlay');
  const zoneBanner = getRequiredElement('zone-banner');
  const zoneBannerTitle = getRequiredElement('zone-banner-title');
  const zoneBannerSubtitle = getRequiredElement('zone-banner-subtitle');
  const respawnFade = getRequiredElement('respawn-fade');
  const objectiveHud = getRequiredElement('objective-hud');
  const chapterBadge = getRequiredElement('chapter-badge');
  const objectiveText = getRequiredElement('objective-text');
  const interactPrompt = getRequiredElement('interact-prompt');
  const interactLabel = getRequiredElement('interact-label');
  const dialogueBox = getRequiredElement('dialogue-box');
  const dlgMedallion = getRequiredElement('dlg-medallion');
  const dlgSpeaker = getRequiredElement('dlg-speaker');
  const dlgRole = getRequiredElement('dlg-role');
  const dlgText = getRequiredElement('dlg-text');
  const dlgChoices = getRequiredElement('dlg-choices');
  const dlgContinue = getRequiredElement('dlg-continue');
  const endingOverlay = getRequiredElement('ending-overlay');
  const endingBadge = getRequiredElement('ending-badge');
  const endingTitle = getRequiredElement('ending-title');
  const endingBody = getRequiredElement('ending-body');
  const endingEpilogue = getRequiredElement('ending-epilogue');
  const endingFreeRoam = getRequiredElement('ending-free-roam') as HTMLButtonElement;
  const endingPlayAgain = getRequiredElement('ending-play-again') as HTMLButtonElement;
  const pauseOverlay = getRequiredElement('pause-overlay');
  const pauseSensitivity = getRequiredElement('pause-sensitivity') as HTMLInputElement;
  const pauseInvertY = getRequiredElement('pause-invert-y') as HTMLInputElement;
  const pauseVolume = getRequiredElement('pause-volume') as HTMLInputElement;
  const pauseTextSpeed = getRequiredElement('pause-text-speed') as HTMLInputElement;
  const pauseResume = getRequiredElement('pause-resume') as HTMLButtonElement;
  const pauseCheckpoint = getRequiredElement('pause-checkpoint') as HTMLButtonElement;
  const touchControls = getRequiredElement('touch-controls');
  const mobileGateRoot = getRequiredElement('mobile-gate-overlay');
  const mobileGateTitle = getRequiredElement('mobile-gate-title');
  const mobileGateText = getRequiredElement('mobile-gate-text');
  const mobileGateResume = getRequiredElement('mobile-gate-resume') as HTMLButtonElement;

  const showError = (message: string): void => {
    loadingOverlay.classList.add('hidden');
    playOverlay.classList.add('hidden');
    errorMessage.textContent = message;
    errorOverlay.classList.remove('hidden');
  };

  if (!isWebGL2Available()) {
    showError(
      'WebGL2 is not available in this browser or device. Please enable hardware acceleration or use a current desktop browser.',
    );
    return;
  }

  try {
    const game = await Game.create(
      {
        canvas,
        playOverlay,
        continueButton,
        playButton,
        newGameConfirm,
        confirmNewYes,
        confirmNewNo,
        hudHint,
        debugContainer,
        mapOverlay,
        zoneBanner,
        zoneBannerTitle,
        zoneBannerSubtitle,
        respawnFade,
        objectiveHud,
        chapterBadge,
        objectiveText,
        interactPrompt,
        interactLabel,
        dialogue: {
          root: dialogueBox,
          medallion: dlgMedallion,
          speakerName: dlgSpeaker,
          speakerRole: dlgRole,
          text: dlgText,
          choices: dlgChoices,
          continueHint: dlgContinue,
        },
        ending: {
          root: endingOverlay,
          badge: endingBadge,
          title: endingTitle,
          body: endingBody,
          epilogue: endingEpilogue,
          freeRoamBtn: endingFreeRoam,
          playAgainBtn: endingPlayAgain,
        },
        pause: {
          root: pauseOverlay,
          sensitivityInput: pauseSensitivity,
          invertYCheckbox: pauseInvertY,
          volumeInput: pauseVolume,
          textSpeedInput: pauseTextSpeed,
          resumeBtn: pauseResume,
          checkpointBtn: pauseCheckpoint,
        },
        touchControls,
        mobileGate: {
          root: mobileGateRoot,
          title: mobileGateTitle,
          text: mobileGateText,
          resumeBtn: mobileGateResume,
        },
      },
      'island',
    );

    const cleanup = (): void => {
      game.dispose();
    };
    window.addEventListener('beforeunload', cleanup, { once: true });

    const isReturningPlayer = new SaveSystem().hasSave();
    game.start();
    if (!isReturningPlayer) {
      // First-time players see the opening story before the Start Game screen.
      playOverlay.classList.add('hidden');
    }
    // Fade loading screen cleanly first; on upright phones prompt landscape from the start.
    loadingOverlay.classList.add('fade-out');
    window.setTimeout(() => {
      loadingOverlay.classList.add('hidden');
      game.ensureStartupOrientation(() => {
        if (!isReturningPlayer) {
          const intro = new IntroPrologue(introOverlay, introLine, introDots, introSkip);
          intro.play(() => {
            playOverlay.classList.remove('hidden');
          });
        } else {
          playOverlay.classList.remove('hidden');
        }
      });
    }, 560);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    showError(`Failed to initialize game: ${message}`);
  }
}

void bootstrap();
