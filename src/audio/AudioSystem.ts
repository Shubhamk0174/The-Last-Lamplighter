export type AudioEvent =
  | 'footstep'
  | 'uiClick'
  | 'dialogueOpen'
  | 'dialogueAdvance'
  | 'pickup'
  | 'lampLit'
  | 'barrierOpen'
  | 'memoryStart'
  | 'puzzleStep'
  | 'puzzleSolved'
  | 'wrongStep';

/**
 * Lightweight event-hooked Web Audio placeholder synthesizer.
 * Zero external audio assets needed; respects master volume and browser autoplay policy.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.5;
  private muted = false;

  get currentVolume(): number {
    return this.volume;
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    try {
      const win = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const Ctx: typeof AudioContext | undefined =
        typeof AudioContext !== 'undefined' ? AudioContext : win.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  play(event: AudioEvent): void {
    if (!this.ctx || !this.masterGain || this.muted || this.volume <= 0.001) return;
    if (this.ctx.state === 'suspended') return;

    const t = this.ctx.currentTime;
    switch (event) {
      case 'uiClick':
        this.tone(520, 440, 0.055, 'triangle', 0.09, t);
        break;
      case 'dialogueOpen':
        this.tone(330, 440, 0.11, 'sine', 0.11, t);
        break;
      case 'dialogueAdvance':
        this.tone(410, 480, 0.045, 'triangle', 0.06, t);
        break;
      case 'footstep':
        this.tone(110 + Math.random() * 25, 65, 0.04, 'triangle', 0.045, t);
        break;
      case 'pickup':
        this.tone(523.25, 523.25, 0.11, 'sine', 0.13, t);
        this.tone(659.25, 659.25, 0.14, 'sine', 0.12, t + 0.09);
        this.tone(783.99, 783.99, 0.24, 'sine', 0.1, t + 0.18);
        break;
      case 'lampLit':
        this.tone(261.63, 261.63, 0.9, 'sine', 0.12, t);
        this.tone(329.63, 329.63, 0.95, 'sine', 0.1, t + 0.06);
        this.tone(392.0, 392.0, 1.0, 'sine', 0.1, t + 0.12);
        this.tone(523.25, 523.25, 1.2, 'triangle', 0.08, t + 0.2);
        break;
      case 'barrierOpen':
        this.tone(196, 293.66, 0.45, 'sine', 0.11, t);
        break;
      case 'memoryStart':
        this.tone(220, 220, 1.4, 'sine', 0.09, t);
        this.tone(329.63, 329.63, 1.5, 'sine', 0.08, t + 0.15);
        this.tone(440, 440, 1.6, 'sine', 0.07, t + 0.3);
        break;
      case 'puzzleStep':
        this.tone(360, 420, 0.09, 'triangle', 0.1, t);
        break;
      case 'puzzleSolved':
        this.tone(392, 392, 0.22, 'sine', 0.12, t);
        this.tone(493.88, 493.88, 0.26, 'sine', 0.12, t + 0.12);
        this.tone(587.33, 587.33, 0.45, 'sine', 0.11, t + 0.24);
        break;
      case 'wrongStep':
        this.tone(185, 130, 0.24, 'sawtooth', 0.065, t);
        break;
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.masterGain = null;
    }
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
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }
}
