import { DEFAULT_GAME_CONFIG, type GameConfig } from '../config/gameConfig';
import type { PlayerTelemetry } from '../player/PlayerController';
import { ALL_STORY_FLAG_KEYS, type StoryFlagKey, type StoryFlags } from '../story/storyFlags';
import type { LampId } from '../world/islandLayout';

export type WorldMode = 'island' | 'test-course';

export interface DebugStatsSnapshot {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  player: PlayerTelemetry;
  cameraDistance: number;
  worldMode: WorldMode;
  zoneName: string;
  progressionStep: number;
  litLamps: LampId[];
  pathTimerSec: number;
  pathTimerRunning: boolean;
  freeCamActive: boolean;
  storyFlags?: StoryFlags;
}

export interface DebugPanelCallbacks {
  onToggleWireframe: (enabled: boolean) => void;
  onConfigChanged: () => void;
  onToggleMap: () => void;
  onToggleFreeCam: () => void;
  onSwitchWorld: () => void;
  onTeleportZone: (index: number) => void;
  onAdvanceProgression: () => void;
  onUnlockAll: () => void;
  onResetProgression: () => void;
  onToggleLamp: (lampId: LampId, lit: boolean) => void;
  onTogglePathTimer: () => void;
  onResetPathTimer: () => void;
  onJumpChapter: (chapter: 1 | 2 | 3 | 4 | 5) => void;
  onToggleFlag: (flag: StoryFlagKey, value: boolean) => void;
  onSolveCurrentPuzzle: () => void;
  onResetSave: () => void;
  onSetAtmosphere: (progress: number | null) => void;
  onLockDevMode: () => void;
}

interface SliderSpec {
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  get: () => number;
  set: (value: number) => void;
  format: (value: number) => string;
}

/**
 * Lightweight vanilla-DOM debug overlay toggled with the backquote (`) key.
 * Displays live renderer/player telemetry, physics wireframe toggle, and tuning sliders.
 */
export class DebugPanel {
  private readonly container: HTMLElement;
  private readonly config: GameConfig;
  private readonly callbacks: DebugPanelCallbacks;

  private readonly valueNodes = new Map<string, HTMLElement>();
  private readonly sliderInputs: {
    input: HTMLInputElement;
    readout: HTMLElement;
    spec: SliderSpec;
  }[] = [];
  private readonly disposers: (() => void)[] = [];
  private visible = false;
  private wireframeEnabled = false;
  private invertYCheckbox: HTMLInputElement | null = null;
  private freeCamBtn: HTMLButtonElement | null = null;
  private switchWorldBtn: HTMLButtonElement | null = null;
  private timerToggleBtn: HTMLButtonElement | null = null;
  private atmoSlider: HTMLInputElement | null = null;
  private atmoReadout: HTMLElement | null = null;
  private readonly lampCheckboxes = new Map<LampId, HTMLInputElement>();
  private readonly flagCheckboxes = new Map<StoryFlagKey, HTMLInputElement>();
  private lastUiRefreshMs = 0;

  constructor(container: HTMLElement, config: GameConfig, callbacks: DebugPanelCallbacks) {
    this.container = container;
    this.config = config;
    this.callbacks = callbacks;

    this.buildDom();
    this.setVisible(false);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  toggle(): void {
    this.setVisible(!this.visible);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.classList.toggle('hidden', !visible);
  }

  update(stats: DebugStatsSnapshot, nowMs: number): void {
    if (!this.visible) return;
    // Throttle DOM text writes to ~15 Hz to avoid adding debug overhead to frame time.
    if (nowMs - this.lastUiRefreshMs < 65) return;
    this.lastUiRefreshMs = nowMs;

    this.setStat('fps', stats.fps.toFixed(0));
    this.setStat('frameTime', `${stats.frameTimeMs.toFixed(2)} ms`);
    this.setStat('drawCalls', String(stats.drawCalls));
    this.setStat('triangles', String(stats.triangles));
    this.setStat('speed', `${stats.player.horizontalSpeed.toFixed(2)} m/s`);
    this.setStat('grounded', stats.player.grounded ? 'yes' : 'no');
    this.setStat('sliding', stats.player.sliding ? 'yes' : 'no');
    this.setStat('slope', `${stats.player.slopeAngleDeg.toFixed(1)}°`);
    this.setStat(
      'pos',
      `${stats.player.position.x.toFixed(2)}, ${stats.player.position.y.toFixed(2)}, ${stats.player.position.z.toFixed(2)}`,
    );
    this.setStat('zone', stats.zoneName);
    this.setStat('step', `${stats.progressionStep} / 6`);
    this.setStat('timer', `${stats.pathTimerSec.toFixed(1)} s`);
    this.setStat('camDist', `${stats.cameraDistance.toFixed(2)} m`);
    this.setStat('respawns', String(stats.player.respawnCount));

    if (this.switchWorldBtn) {
      this.switchWorldBtn.textContent =
        stats.worldMode === 'island' ? 'Switch to Test Course' : 'Switch to Island';
    }
    if (this.freeCamBtn) {
      this.freeCamBtn.textContent = stats.freeCamActive ? 'Free Camera (ON)' : 'Free Camera (F)';
    }
    if (this.timerToggleBtn) {
      this.timerToggleBtn.textContent = stats.pathTimerRunning ? 'Stop Timer' : 'Start Timer';
    }
    for (const [lampId, checkbox] of this.lampCheckboxes) {
      checkbox.checked = stats.litLamps.includes(lampId);
    }
    if (stats.storyFlags) {
      for (const [key, checkbox] of this.flagCheckboxes) {
        checkbox.checked = stats.storyFlags[key];
      }
    }
  }

  dispose(): void {
    for (const disposeFn of this.disposers) {
      disposeFn();
    }
    this.disposers.length = 0;
    this.valueNodes.clear();
    this.sliderInputs.length = 0;
    this.lampCheckboxes.clear();
    this.flagCheckboxes.clear();
    this.container.innerHTML = '';
  }

  private setStat(key: string, value: string): void {
    const node = this.valueNodes.get(key);
    if (node) node.textContent = value;
  }

  private buildDom(): void {
    this.container.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'debug-header';
    const title = document.createElement('span');
    title.textContent = 'DEBUG PANEL (`)';
    const lockBtn = this.createActionButton('Hide Dev', () => {
      this.callbacks.onLockDevMode();
    });
    lockBtn.style.width = 'auto';
    lockBtn.style.marginTop = '0';
    lockBtn.style.padding = '2px 8px';
    header.append(title, lockBtn);
    this.container.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'debug-grid';
    const rows: [string, string][] = [
      ['fps', 'FPS'],
      ['frameTime', 'Frame Time'],
      ['drawCalls', 'Draw Calls'],
      ['triangles', 'Triangles'],
      ['speed', 'Player Speed'],
      ['grounded', 'Grounded'],
      ['sliding', 'Sliding'],
      ['slope', 'Slope Angle'],
      ['pos', 'Position (m)'],
      ['zone', 'Zone'],
      ['step', 'Progress Step'],
      ['timer', 'Path Timer'],
      ['camDist', 'Camera Dist'],
      ['respawns', 'Respawns'],
    ];

    for (const [key, labelText] of rows) {
      const label = document.createElement('div');
      label.className = 'debug-label';
      label.textContent = labelText;

      const value = document.createElement('div');
      value.className = 'debug-value';
      value.textContent = '—';
      this.valueNodes.set(key, value);

      grid.appendChild(label);
      grid.appendChild(value);
    }
    this.container.appendChild(grid);

    // Toggles section.
    const togglesSection = document.createElement('div');
    togglesSection.className = 'debug-section';
    const togglesTitle = document.createElement('div');
    togglesTitle.className = 'debug-section-title';
    togglesTitle.textContent = 'Toggles';
    togglesSection.appendChild(togglesTitle);

    togglesSection.appendChild(
      this.createToggle('Physics Wireframe', this.wireframeEnabled, (checked) => {
        this.wireframeEnabled = checked;
        this.callbacks.onToggleWireframe(checked);
      }),
    );

    const invertRow = this.createToggle(
      'Invert Camera Y',
      this.config.camera.invertY,
      (checked) => {
        this.config.camera.invertY = checked;
        this.callbacks.onConfigChanged();
      },
    );
    this.invertYCheckbox = invertRow.querySelector('input');
    togglesSection.appendChild(invertRow);

    this.container.appendChild(togglesSection);

    // Phase 2: World, Map, Teleport, Lamps & Path Timer controls.
    const worldSection = document.createElement('div');
    worldSection.className = 'debug-section';
    const worldTitle = document.createElement('div');
    worldTitle.className = 'debug-section-title';
    worldTitle.textContent = 'World & Progression';
    worldSection.appendChild(worldTitle);

    const worldRow = document.createElement('div');
    worldRow.className = 'debug-btn-row';
    const mapBtn = this.createActionButton('Top-Down Map (M)', () => {
      this.callbacks.onToggleMap();
    });
    this.freeCamBtn = this.createActionButton('Free Camera (F)', () => {
      this.callbacks.onToggleFreeCam();
    });
    this.switchWorldBtn = this.createActionButton('Switch to Test Course', () => {
      this.callbacks.onSwitchWorld();
    });
    worldRow.append(mapBtn, this.freeCamBtn, this.switchWorldBtn);
    worldSection.appendChild(worldRow);

    worldSection.appendChild(
      this.createActionButton('Open Asset Studio', () => {
        window.open('./assets.html', '_blank', 'noopener');
      }),
    );

    const tpRow = document.createElement('div');
    tpRow.className = 'debug-btn-row';
    for (let i = 1; i <= 6; i += 1) {
      const btn = this.createActionButton(String(i), () => {
        this.callbacks.onTeleportZone(i);
      });
      tpRow.appendChild(btn);
    }
    worldSection.appendChild(tpRow);

    const progRow = document.createElement('div');
    progRow.className = 'debug-btn-row';
    progRow.appendChild(
      this.createActionButton('Next Step', () => {
        this.callbacks.onAdvanceProgression();
      }),
    );
    progRow.appendChild(
      this.createActionButton('Unlock All', () => {
        this.callbacks.onUnlockAll();
      }),
    );
    progRow.appendChild(
      this.createActionButton('Reset', () => {
        this.callbacks.onResetProgression();
      }),
    );
    worldSection.appendChild(progRow);

    const lampIds: LampId[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
    for (const lampId of lampIds) {
      const row = this.createToggle(`Lamp ${lampId}`, false, (checked) => {
        this.callbacks.onToggleLamp(lampId, checked);
      });
      const input = row.querySelector('input');
      if (input) {
        this.lampCheckboxes.set(lampId, input);
      }
      worldSection.appendChild(row);
    }

    const timerRow = document.createElement('div');
    timerRow.className = 'debug-btn-row';
    this.timerToggleBtn = this.createActionButton('Start Timer', () => {
      this.callbacks.onTogglePathTimer();
    });
    timerRow.appendChild(this.timerToggleBtn);
    timerRow.appendChild(
      this.createActionButton('Reset Timer', () => {
        this.callbacks.onResetPathTimer();
      }),
    );
    worldSection.appendChild(timerRow);

    this.container.appendChild(worldSection);

    // Phase 3: Story Chapter Jump, Puzzle Solver, Save Reset & Live Flags editor.
    const storySection = document.createElement('div');
    storySection.className = 'debug-section';
    const storyTitle = document.createElement('div');
    storyTitle.className = 'debug-section-title';
    storyTitle.textContent = 'Story & Puzzles';
    storySection.appendChild(storyTitle);

    const chapterRow = document.createElement('div');
    chapterRow.className = 'debug-btn-row';
    for (const ch of [1, 2, 3, 4, 5] as const) {
      chapterRow.appendChild(
        this.createActionButton(`C${ch}`, () => {
          this.callbacks.onJumpChapter(ch);
        }),
      );
    }
    storySection.appendChild(chapterRow);

    const puzzleRow = document.createElement('div');
    puzzleRow.className = 'debug-btn-row';
    puzzleRow.appendChild(
      this.createActionButton('Solve Puzzle', () => {
        this.callbacks.onSolveCurrentPuzzle();
      }),
    );
    puzzleRow.appendChild(
      this.createActionButton('Reset Save', () => {
        this.callbacks.onResetSave();
      }),
    );
    storySection.appendChild(puzzleRow);

    // Phase 3: Atmosphere override slider & presets (Night -> Twilight -> Sunrise)
    const atmoLabel = document.createElement('div');
    atmoLabel.className = 'debug-section-title';
    atmoLabel.style.marginTop = '8px';
    atmoLabel.textContent = 'Atmosphere (Night → Sunrise)';
    storySection.appendChild(atmoLabel);

    const atmoRow = document.createElement('div');
    atmoRow.className = 'debug-slider-row';
    const atmoInput = document.createElement('input');
    atmoInput.type = 'range';
    atmoInput.min = '0';
    atmoInput.max = '1';
    atmoInput.step = '0.01';
    atmoInput.value = '0';
    const atmoOut = document.createElement('span');
    atmoOut.className = 'debug-value';
    atmoOut.textContent = 'Auto';
    const onAtmoInput = (): void => {
      const val = Number(atmoInput.value);
      atmoOut.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onSetAtmosphere(val);
    };
    atmoInput.addEventListener('input', onAtmoInput);
    this.disposers.push(() => {
      atmoInput.removeEventListener('input', onAtmoInput);
    });
    atmoRow.append(atmoInput, atmoOut);
    this.atmoSlider = atmoInput;
    this.atmoReadout = atmoOut;
    storySection.appendChild(atmoRow);

    const atmoPresetRow = document.createElement('div');
    atmoPresetRow.className = 'debug-btn-row';
    const presets: [string, number | null][] = [
      ['Auto', null],
      ['Night', 0.0],
      ['L2', 0.4],
      ['Twil', 0.8],
      ['Sun', 1.0],
    ];
    for (const [label, val] of presets) {
      atmoPresetRow.appendChild(
        this.createActionButton(label, () => {
          if (this.atmoSlider && this.atmoReadout) {
            if (val === null) {
              this.atmoReadout.textContent = 'Auto';
            } else {
              this.atmoSlider.value = String(val);
              this.atmoReadout.textContent = `${Math.round(val * 100)}%`;
            }
          }
          this.callbacks.onSetAtmosphere(val);
        }),
      );
    }
    storySection.appendChild(atmoPresetRow);

    const flagGrid = document.createElement('div');
    flagGrid.className = 'debug-flag-grid';
    for (const key of ALL_STORY_FLAG_KEYS) {
      const lbl = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      const handler = (): void => {
        this.callbacks.onToggleFlag(key, cb.checked);
      };
      cb.addEventListener('change', handler);
      this.disposers.push(() => {
        cb.removeEventListener('change', handler);
      });
      const txt = document.createElement('span');
      txt.textContent = key;
      lbl.append(cb, txt);
      flagGrid.appendChild(lbl);
      this.flagCheckboxes.set(key, cb);
    }
    storySection.appendChild(flagGrid);
    this.container.appendChild(storySection);

    // Live tuning sliders section.
    const slidersSection = document.createElement('div');
    slidersSection.className = 'debug-section';
    const slidersTitle = document.createElement('div');
    slidersTitle.className = 'debug-section-title';
    slidersTitle.textContent = 'Live Tuning';
    slidersSection.appendChild(slidersTitle);

    const specs: SliderSpec[] = [
      {
        label: 'Walk Speed',
        min: 0.5,
        max: 6,
        step: 0.1,
        unit: 'm/s',
        get: () => this.config.player.walkSpeed,
        set: (v) => {
          this.config.player.walkSpeed = v;
        },
        format: (v) => v.toFixed(1),
      },
      {
        label: 'Run Speed',
        min: 1.5,
        max: 10,
        step: 0.1,
        unit: 'm/s',
        get: () => this.config.player.runSpeed,
        set: (v) => {
          this.config.player.runSpeed = v;
        },
        format: (v) => v.toFixed(1),
      },
      {
        label: 'Jump Height',
        min: 0.3,
        max: 2.0,
        step: 0.05,
        unit: 'm',
        get: () => this.config.player.jumpHeight,
        set: (v) => {
          this.config.player.jumpHeight = v;
        },
        format: (v) => v.toFixed(2),
      },
      {
        label: 'Gravity',
        min: 8,
        max: 40,
        step: 0.5,
        unit: 'm/s²',
        get: () => this.config.physics.gravity,
        set: (v) => {
          this.config.physics.gravity = v;
        },
        format: (v) => v.toFixed(1),
      },
      {
        label: 'Fall Gravity Mult',
        min: 1.0,
        max: 3.0,
        step: 0.05,
        unit: '×',
        get: () => this.config.physics.fallGravityMultiplier,
        set: (v) => {
          this.config.physics.fallGravityMultiplier = v;
        },
        format: (v) => v.toFixed(2),
      },
      {
        label: 'Coyote Time',
        min: 0,
        max: 0.3,
        step: 0.01,
        unit: 's',
        get: () => this.config.player.coyoteTimeSec,
        set: (v) => {
          this.config.player.coyoteTimeSec = v;
        },
        format: (v) => `${Math.round(v * 1000)} ms`,
      },
      {
        label: 'Jump Buffer',
        min: 0,
        max: 0.3,
        step: 0.01,
        unit: 's',
        get: () => this.config.player.jumpBufferSec,
        set: (v) => {
          this.config.player.jumpBufferSec = v;
        },
        format: (v) => `${Math.round(v * 1000)} ms`,
      },
      {
        label: 'Max Slope Climb',
        min: 20,
        max: 70,
        step: 1,
        unit: '°',
        get: () => this.config.player.maxSlopeClimbAngleDeg,
        set: (v) => {
          this.config.player.maxSlopeClimbAngleDeg = v;
          this.config.player.minSlopeSlideAngleDeg = v;
        },
        format: (v) => `${v.toFixed(0)}°`,
      },
      {
        label: 'Autostep Height',
        min: 0.05,
        max: 0.6,
        step: 0.05,
        unit: 'm',
        get: () => this.config.player.autostepMaxHeight,
        set: (v) => {
          this.config.player.autostepMaxHeight = v;
        },
        format: (v) => v.toFixed(2),
      },
      {
        label: 'Snap To Ground',
        min: 0,
        max: 0.8,
        step: 0.05,
        unit: 'm',
        get: () => this.config.player.snapToGroundDistance,
        set: (v) => {
          this.config.player.snapToGroundDistance = v;
        },
        format: (v) => v.toFixed(2),
      },
      {
        label: 'Mouse Sensitivity',
        min: 0.0005,
        max: 0.006,
        step: 0.0001,
        unit: '',
        get: () => this.config.camera.mouseSensitivity,
        set: (v) => {
          this.config.camera.mouseSensitivity = v;
        },
        format: (v) => v.toFixed(4),
      },
    ];

    for (const spec of specs) {
      slidersSection.appendChild(this.createSlider(spec));
    }

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'debug-reset-btn';
    resetBtn.textContent = 'Reset Tuning Defaults';
    const onReset = (): void => {
      this.resetDefaults();
    };
    resetBtn.addEventListener('click', onReset);
    this.disposers.push(() => {
      resetBtn.removeEventListener('click', onReset);
    });
    slidersSection.appendChild(resetBtn);

    this.container.appendChild(slidersSection);
  }

  private createActionButton(text: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'debug-reset-btn';
    btn.textContent = text;
    btn.addEventListener('click', onClick);
    this.disposers.push(() => {
      btn.removeEventListener('click', onClick);
    });
    return btn;
  }

  private createToggle(
    labelText: string,
    initial: boolean,
    onChange: (checked: boolean) => void,
  ): HTMLElement {
    const label = document.createElement('label');
    label.className = 'debug-toggle';

    const span = document.createElement('span');
    span.className = 'debug-label';
    span.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = initial;
    const handler = (): void => {
      onChange(input.checked);
    };
    input.addEventListener('change', handler);
    this.disposers.push(() => {
      input.removeEventListener('change', handler);
    });

    label.appendChild(span);
    label.appendChild(input);
    return label;
  }

  private createSlider(spec: SliderSpec): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'debug-slider';

    const labelRow = document.createElement('div');
    labelRow.className = 'debug-slider-label';

    const nameSpan = document.createElement('span');
    nameSpan.textContent = spec.label;

    const val = spec.get();
    const readout = document.createElement('span');
    readout.textContent =
      spec.unit && !spec.format(val).endsWith(spec.unit)
        ? `${spec.format(val)} ${spec.unit}`
        : spec.format(val);

    labelRow.appendChild(nameSpan);
    labelRow.appendChild(readout);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(val);

    const onInput = (): void => {
      const numeric = Number(input.value);
      spec.set(numeric);
      const formatted = spec.format(numeric);
      readout.textContent =
        spec.unit && !formatted.endsWith(spec.unit) ? `${formatted} ${spec.unit}` : formatted;
      this.callbacks.onConfigChanged();
    };
    input.addEventListener('input', onInput);
    this.disposers.push(() => {
      input.removeEventListener('input', onInput);
    });

    this.sliderInputs.push({ input, readout, spec });

    wrap.appendChild(labelRow);
    wrap.appendChild(input);
    return wrap;
  }

  private resetDefaults(): void {
    Object.assign(this.config.physics, DEFAULT_GAME_CONFIG.physics);
    Object.assign(this.config.player, {
      ...DEFAULT_GAME_CONFIG.player,
      spawnPosition: { ...DEFAULT_GAME_CONFIG.player.spawnPosition },
    });
    Object.assign(this.config.camera, DEFAULT_GAME_CONFIG.camera);

    for (const entry of this.sliderInputs) {
      const val = entry.spec.get();
      entry.input.value = String(val);
      const formatted = entry.spec.format(val);
      entry.readout.textContent =
        entry.spec.unit && !formatted.endsWith(entry.spec.unit)
          ? `${formatted} ${entry.spec.unit}`
          : formatted;
    }

    if (this.invertYCheckbox) {
      this.invertYCheckbox.checked = this.config.camera.invertY;
    }

    this.callbacks.onConfigChanged();
  }
}
