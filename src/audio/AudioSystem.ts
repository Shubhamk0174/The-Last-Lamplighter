export type AudioEvent =
  | 'footstep'
  | 'uiClick'
  | 'dialogueOpen'
  | 'dialogueAdvance'
  | 'pickup'
  | 'oilSplash'
  | 'gearTurn'
  | 'mirrorRatchet'
  | 'lampLit'
  | 'barrierOpen'
  | 'memoryStart'
  | 'ascension'
  | 'harbourBell'
  | 'puzzleStep'
  | 'puzzleSolved'
  | 'wrongStep';

export type FootstepSurface = 'wood' | 'stone' | 'grass';

interface WebAudioLoop {
  srcUrl: string;
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  gain: GainNode;
  loading: boolean;
  targetGain: number;
  currentScheduled: number;
}

/**
 * Low-latency, crackle-free mobile Web Audio engine for The Last Lamplighter:
 *  - Uses `latencyHint: 'playback'` and native hardware sample rate so mobile Android/iOS
 *    audio buffers never underrun during heavy WebGL frames.
 *  - Streams/decodes ambient loops into sample-accurate `AudioBufferSourceNode`s with
 *    hardware-smoothed `GainNode.setTargetAtTime()` crossfades (eliminating HTMLAudioElement
 *    80 ms `volume` zipper clicks, iOS read-only `.volume` bugs, and multi-decoder contention).
 *  - Lazy-loads `dawn_theme.mp3` only once dawn approaches (`atmosphereProgress >= 0.55`).
 *  - Protects headroom with a soft `DynamicsCompressorNode` limiter and disconnects every
 *    finished one-shot SFX node immediately to prevent zombie graph buildup.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private nightLoop: WebAudioLoop | null = null;
  private dawnLoop: WebAudioLoop | null = null;
  private wavesLoop: WebAudioLoop | null = null;

  private unlocked = false;
  private disposed = false;
  private volume = 0.25;
  private muted = false;
  private atmosphereProgress = 0;
  private shoreProximity = 1.0;
  private lastFootstepMs = 0;
  private lastRatchetMs = 0;
  private readonly onResumeGestureBound: () => void;
  private readonly onVisibilityBound: () => void;

  constructor() {
    this.onResumeGestureBound = () => {
      if (this.unlocked && this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    };
    this.onVisibilityBound = () => {
      if (!document.hidden && this.unlocked && this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    };
  }

  get currentVolume(): number {
    return this.volume;
  }

  setVolume(volume: number): void {
    const next = Math.max(0, Math.min(1, volume));
    if (Math.abs(next - this.volume) < 0.002) return;
    this.volume = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.035,
      );
    }
  }

  setAtmosphereMood(progress: number, _l5Lit: boolean): void {
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(clamped - this.atmosphereProgress) < 0.008) return;
    this.atmosphereProgress = clamped;
    this.updateTrackTargets();
    if (this.unlocked && this.dawnLoop && clamped >= 0.55) {
      this.ensureLoopLoaded(this.dawnLoop);
    }
  }

  /** Scales coastal ocean wave loudness cleanly by distance to shoreline (0 = silent inland, 1 = shore). */
  setShoreProximity(proximity: number): void {
    const clamped = Math.max(0, Math.min(1, proximity));
    if (Math.abs(clamped - this.shoreProximity) < 0.015) return;
    this.shoreProximity = clamped;
    this.updateTrackTargets();
  }

  unlock(): void {
    if (this.disposed) return;
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      this.syncLoopPlayback();
      return;
    }
    this.unlocked = true;

    try {
      const win = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const Ctx: typeof AudioContext | undefined =
        typeof AudioContext !== 'undefined' ? AudioContext : win.webkitAudioContext;
      if (!Ctx) return;

      try {
        // Larger playback buffer stops mobile Android/iOS crackling when frames spike >10 ms.
        this.ctx = new Ctx({ latencyHint: 'playback' });
      } catch {
        this.ctx = new Ctx();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }

      // Soft safety limiter prevents stacked footsteps/chimes/music from clipping past 0 dBFS.
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.006;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.85;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;

      this.musicBus.connect(this.masterGain);
      this.sfxBus.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5);
      this.initMusicLoops();

      window.addEventListener('pointerdown', this.onResumeGestureBound, { passive: true });
      window.addEventListener('touchstart', this.onResumeGestureBound, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibilityBound);
    } catch {
      this.ctx = null;
    }
  }

  playFootstep(surface: FootstepSurface): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.volume <= 0.001) return;
    if (this.ctx.state === 'suspended') return;
    const nowMs = performance.now();
    if (nowMs - this.lastFootstepMs < 110) return;
    this.lastFootstepMs = nowMs;

    const t = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    if (surface === 'wood') {
      this.tone(118 * jitter, 62 * jitter, 0.075, 'triangle', 0.055, t);
      this.noiseBurst(390 * jitter, 0.045, 0.016, t);
    } else if (surface === 'stone') {
      this.tone(240 * jitter, 98 * jitter, 0.04, 'triangle', 0.038, t);
      this.noiseBurst(1400 * jitter, 0.03, 0.02, t);
    } else {
      this.noiseBurst(760 * jitter, 0.06, 0.022, t);
    }
  }

  play(event: AudioEvent): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.volume <= 0.001) return;
    if (this.ctx.state === 'suspended') return;

    const t = this.ctx.currentTime;
    switch (event) {
      case 'uiClick':
        this.tone(520, 440, 0.055, 'triangle', 0.075, t);
        break;
      case 'dialogueOpen':
        this.tone(330, 440, 0.11, 'sine', 0.075, t);
        break;
      case 'dialogueAdvance':
        this.tone(392, 466, 0.045, 'triangle', 0.042, t);
        break;
      case 'footstep':
        this.playFootstep('stone');
        break;
      case 'pickup':
        this.tone(440.0, 440.0, 0.16, 'sine', 0.1, t);
        this.tone(523.25, 523.25, 0.18, 'sine', 0.095, t + 0.08);
        this.tone(659.25, 659.25, 0.28, 'sine', 0.085, t + 0.16);
        break;
      case 'oilSplash':
        this.noiseBurst(620, 0.18, 0.045, t);
        this.tone(290, 195, 0.14, 'sine', 0.045, t + 0.04);
        break;
      case 'gearTurn':
        this.tone(160, 118, 0.12, 'triangle', 0.055, t);
        this.tone(220, 175, 0.15, 'triangle', 0.06, t + 0.12);
        this.tone(293.66, 268, 0.2, 'triangle', 0.052, t + 0.25);
        break;
      case 'mirrorRatchet': {
        const nowMs = performance.now();
        if (nowMs - this.lastRatchetMs < 90) return;
        this.lastRatchetMs = nowMs;
        this.tone(420, 520, 0.055, 'triangle', 0.065, t);
        this.noiseBurst(1600, 0.035, 0.022, t + 0.02);
        break;
      }
      case 'lampLit':
        this.tone(220.0, 220.0, 1.5, 'sine', 0.105, t);
        this.tone(293.66, 293.66, 1.45, 'sine', 0.085, t + 0.06);
        this.tone(440.0, 440.0, 1.6, 'sine', 0.075, t + 0.14);
        this.tone(659.25, 659.25, 1.4, 'triangle', 0.045, t + 0.22);
        break;
      case 'barrierOpen':
        this.tone(146.83, 220.0, 0.62, 'sine', 0.09, t);
        this.noiseBurst(420, 0.44, 0.032, t);
        break;
      case 'memoryStart':
        this.tone(220, 220, 1.4, 'sine', 0.075, t);
        break;
      case 'ascension':
        [261.63, 329.63, 392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
          this.tone(freq, freq * 1.012, 2.5, 'sine', 0.065 - i * 0.006, t + i * 0.28);
        });
        break;
      case 'harbourBell':
        this.tone(293.66, 292.0, 2.3, 'sine', 0.09, t);
        this.tone(587.33, 584.0, 1.5, 'triangle', 0.035, t);
        break;
      case 'puzzleStep':
        this.tone(330, 392, 0.085, 'triangle', 0.075, t);
        break;
      case 'puzzleSolved':
        this.tone(293.66, 293.66, 0.28, 'sine', 0.095, t);
        this.tone(369.99, 369.99, 0.32, 'sine', 0.088, t + 0.12);
        this.tone(440.0, 440.0, 0.65, 'sine', 0.082, t + 0.24);
        break;
      case 'wrongStep':
        this.noiseBurst(820, 0.26, 0.07, t);
        this.tone(155, 98, 0.28, 'triangle', 0.07, t);
        break;
    }
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('pointerdown', this.onResumeGestureBound);
    window.removeEventListener('touchstart', this.onResumeGestureBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);

    for (const loop of [this.nightLoop, this.dawnLoop, this.wavesLoop]) {
      if (!loop) continue;
      this.stopLoopSource(loop);
      loop.gain.disconnect();
      loop.buffer = null;
    }
    this.nightLoop = null;
    this.dawnLoop = null;
    this.wavesLoop = null;
    this.musicBus?.disconnect();
    this.sfxBus?.disconnect();
    this.masterGain?.disconnect();
    this.compressor?.disconnect();
    this.musicBus = null;
    this.sfxBus = null;
    this.masterGain = null;
    this.compressor = null;
    this.noiseBuffer = null;

    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }

  private initMusicLoops(): void {
    const ctx = this.ctx;
    const musicBus = this.musicBus;
    if (!ctx || !musicBus) return;
    const makeLoop = (srcUrl: string): WebAudioLoop => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(musicBus);
      return {
        srcUrl,
        buffer: null,
        source: null,
        gain,
        loading: false,
        targetGain: 0,
        currentScheduled: -1,
      };
    };

    this.nightLoop = makeLoop('./assets/audio/night_mystery.mp3');
    this.dawnLoop = makeLoop('./assets/audio/dawn_theme.mp3');
    this.wavesLoop = makeLoop('./assets/audio/ocean_waves.mp3');

    this.updateTrackTargets();
    this.ensureLoopLoaded(this.nightLoop);
    this.ensureLoopLoaded(this.wavesLoop);
    if (this.atmosphereProgress >= 0.55) {
      this.ensureLoopLoaded(this.dawnLoop);
    }
  }

  private ensureLoopLoaded(loop: WebAudioLoop): void {
    if (!this.ctx || this.disposed || loop.buffer || loop.loading) return;
    loop.loading = true;
    void fetch(loop.srcUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((arr) => {
        if (this.disposed || !this.ctx) return null;
        return this.ctx.decodeAudioData(arr);
      })
      .then((decoded) => {
        if (!decoded || this.disposed) return;
        loop.buffer = decoded;
        this.syncLoopPlayback();
      })
      .catch(() => {
        // Keep game running silently if audio fails to load or decode.
      })
      .finally(() => {
        loop.loading = false;
      });
  }

  private updateTrackTargets(): void {
    const dawnBlend = Math.max(0, Math.min(1, (this.atmosphereProgress - 0.78) / 0.18));
    if (this.nightLoop) {
      this.nightLoop.targetGain = 0.44 * (1 - dawnBlend);
    }
    if (this.dawnLoop) {
      this.dawnLoop.targetGain = 0.48 * dawnBlend;
    }
    if (this.wavesLoop) {
      const baseWave = 0.24 + dawnBlend * 0.06;
      this.wavesLoop.targetGain = baseWave * this.shoreProximity * this.shoreProximity;
    }
    this.syncLoopPlayback();
  }

  private syncLoopPlayback(): void {
    if (!this.ctx || this.disposed) return;
    const now = this.ctx.currentTime;
    for (const loop of [this.nightLoop, this.dawnLoop, this.wavesLoop]) {
      if (!loop) continue;
      if (Math.abs(loop.targetGain - loop.currentScheduled) > 0.002) {
        loop.currentScheduled = loop.targetGain;
        loop.gain.gain.cancelScheduledValues(now);
        loop.gain.gain.setTargetAtTime(loop.targetGain, now, loop.targetGain > 0.002 ? 0.35 : 0.45);
      }

      if (loop.buffer && !loop.source && loop.targetGain > 0.002) {
        const src = this.ctx.createBufferSource();
        src.buffer = loop.buffer;
        src.loop = true;
        src.connect(loop.gain);
        src.start(now);
        loop.source = src;
      }
    }
  }

  private stopLoopSource(loop: WebAudioLoop): void {
    if (!loop.source) return;
    const src = loop.source;
    loop.source = null;
    try {
      src.stop();
    } catch {
      // Ignore already-stopped source errors.
    }
    src.disconnect();
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.036 * white) / 1.036;
      data[i] = Math.max(-1, Math.min(1, last * 2.8));
    }
    return buffer;
  }

  private noiseBurst(
    filterFreq: number,
    durationSec: number,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const t0 = Math.max(this.ctx.currentTime, startTime);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = 1.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    const maxOffset = Math.max(0, this.noiseBuffer.duration - durationSec - 0.05);
    src.start(t0, Math.random() * maxOffset, durationSec + 0.03);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const t0 = Math.max(this.ctx.currentTime, startTime);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.08, durationSec * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  }
}
