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

interface StreamingTrack {
  el: HTMLAudioElement;
  currentGain: number;
  targetGain: number;
}

/**
 * Hybrid audio engine for Sagar Deep:
 *  - Real CC0 recorded/composed background music & shoreline ambience (`./assets/audio/*.mp3`)
 *    crossfaded smoothly between Night (`Ambient Relaxing Loop`) and Dawn (`First Light Particles`),
 *    layered softly over shoreline ocean waves (`ocean_waves.mp3`) strictly near the coast.
 *  - Clean, lightweight Web Audio foley strictly for brief interactive SFX (clicks, chimes, steps).
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private nightTrack: StreamingTrack | null = null;
  private dawnTrack: StreamingTrack | null = null;
  private wavesTrack: StreamingTrack | null = null;
  private fadeTimerId: number | null = null;

  private unlocked = false;
  private volume = 0.25;
  private muted = false;
  private atmosphereProgress = 0;
  private shoreProximity = 1.0;

  get currentVolume(): number {
    return this.volume;
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
    this.applyTrackVolumesImmediate();
  }

  setAtmosphereMood(progress: number, _l5Lit: boolean): void {
    this.atmosphereProgress = Math.max(0, Math.min(1, progress));
    this.updateTrackTargets();
  }

  /** Scales real coastal ocean wave loudness cleanly by distance to shoreline (0 = inland silent, 1 = shore/pier). */
  setShoreProximity(proximity: number): void {
    this.shoreProximity = Math.max(0, Math.min(1, proximity));
    this.updateTrackTargets();
  }

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      this.ensureTracksPlaying();
      return;
    }
    this.unlocked = true;

    try {
      const win = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const Ctx: typeof AudioContext | undefined =
        typeof AudioContext !== 'undefined' ? AudioContext : win.webkitAudioContext;
      if (Ctx) {
        this.ctx = new Ctx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 1.5);
      }
    } catch {
      this.ctx = null;
    }

    this.initMusicTracks();
    this.updateTrackTargets();
    this.ensureTracksPlaying();
  }

  playFootstep(surface: FootstepSurface): void {
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0.001) return;
    if (this.ctx.state === 'suspended') return;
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
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0.001) return;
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
      case 'mirrorRatchet':
        this.tone(420, 520, 0.055, 'triangle', 0.065, t);
        this.noiseBurst(1600, 0.035, 0.022, t + 0.02);
        break;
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
    if (this.fadeTimerId !== null) {
      window.clearInterval(this.fadeTimerId);
      this.fadeTimerId = null;
    }
    for (const tr of [this.nightTrack, this.dawnTrack, this.wavesTrack]) {
      if (!tr) continue;
      try {
        tr.el.pause();
        tr.el.src = '';
      } catch {
        // Ignore teardown errors
      }
    }
    this.nightTrack = null;
    this.dawnTrack = null;
    this.wavesTrack = null;
    this.noiseBuffer = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private initMusicTracks(): void {
    const makeTrack = (src: string): StreamingTrack => {
      const el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      return { el, currentGain: 0, targetGain: 0 };
    };

    this.nightTrack = makeTrack('./assets/audio/night_mystery.mp3');
    this.dawnTrack = makeTrack('./assets/audio/dawn_theme.mp3');
    this.wavesTrack = makeTrack('./assets/audio/ocean_waves.mp3');

    // Smooth crossfade loop (handles night -> dawn mood shifts cleanly!)
    this.fadeTimerId = window.setInterval(() => {
      const step = 0.05;
      for (const tr of [this.nightTrack, this.dawnTrack, this.wavesTrack]) {
        if (!tr) continue;
        tr.currentGain += (tr.targetGain - tr.currentGain) * step;
        if (Math.abs(tr.targetGain - tr.currentGain) < 0.002) {
          tr.currentGain = tr.targetGain;
        }
        const effective = this.muted ? 0 : Math.max(0, Math.min(1, tr.currentGain * this.volume));
        tr.el.volume = effective;
        if (effective > 0.003 && tr.el.paused && this.unlocked) {
          void tr.el.play().catch(() => undefined);
        } else if (effective <= 0.001 && !tr.el.paused) {
          tr.el.pause();
        }
      }
    }, 80);
  }

  private updateTrackTargets(): void {
    const dawnBlend = Math.max(0, Math.min(1, (this.atmosphereProgress - 0.78) / 0.18));
    if (this.nightTrack) {
      this.nightTrack.targetGain = 0.42 * (1 - dawnBlend);
    }
    if (this.dawnTrack) {
      this.dawnTrack.targetGain = 0.46 * dawnBlend;
    }
    if (this.wavesTrack) {
      // Audible strictly near the shoreline/pier; fades down to silence inland.
      const baseWave = 0.24 + dawnBlend * 0.06;
      this.wavesTrack.targetGain = baseWave * this.shoreProximity * this.shoreProximity;
    }
  }

  private applyTrackVolumesImmediate(): void {
    for (const tr of [this.nightTrack, this.dawnTrack, this.wavesTrack]) {
      if (!tr) continue;
      tr.el.volume = this.muted ? 0 : Math.max(0, Math.min(1, tr.currentGain * this.volume));
    }
  }

  private ensureTracksPlaying(): void {
    for (const tr of [this.nightTrack, this.dawnTrack, this.wavesTrack]) {
      if (!tr || tr.targetGain <= 0.003) continue;
      if (tr.el.paused) {
        void tr.el.play().catch(() => undefined);
      }
    }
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

  private noiseBurst(filterFreq: number, durationSec: number, peakGain: number, startTime: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.value = 1.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime, Math.random() * 0.8, durationSec + 0.04);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.08, durationSec * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.04);
  }
}
