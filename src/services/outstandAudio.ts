/**
 * Procedural Web Audio sound engine for Outstand.
 * Zero external audio assets: works offline, unlocks safely on first user gesture,
 * and respects a persisted mute toggle.
 */

const MUTE_KEY = 'elohabit_outstand_sfx_muted';

class OutstandAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private lastTickAt = 0;

  constructor() {
    this.muted = this.readMuted();
  }

  private readMuted(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      if (next) window.localStorage.setItem(MUTE_KEY, '1');
      else window.localStorage.removeItem(MUTE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playPoke();
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Call inside pointer/key handlers so Web Audio unlocks cleanly across browsers. */
  unlock(): void {
    this.ensureContext();
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 2.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish filtered noise for lush clouds and wind swooshes
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.06) * 0.9;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = 'sine'
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  /** Lush billowing cloud rush + warm sub-air swell (Clash of Clans reveal feel). */
  playCloudWhoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(0.9, t);
      filter.frequency.setValueAtTime(220, t);
      filter.frequency.exponentialRampToValueAtTime(760, t + 0.45);
      filter.frequency.exponentialRampToValueAtTime(340, t + 1.15);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.34);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 1.25);

      // Subtle warm golden rising pad under clouds
      this.playTone(ctx, 196, 261.63, t + 0.08, 0.9, 0.032, 'sine');
      this.playTone(ctx, 293.66, 392, t + 0.14, 0.95, 0.022, 'triangle');
    } catch {
      // Safe no-op
    }
  }

  /** Shimmering pentatonic harp burst when Outstand emerges from the clouds. */
  playRevealChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      notes.forEach((freq, i) => {
        const at = t + i * 0.055;
        this.playTone(ctx, freq, freq * 1.003, at, 0.55, 0.048 - i * 0.005, 'sine');
        this.playTone(ctx, freq * 2, freq * 2, at, 0.25, 0.012, 'triangle');
      });
    } catch {
      // Safe no-op
    }
  }

  /** Crisp directional air swoosh + soft feather lift when flying left <-> right. */
  playFlightSwoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.8, t);
      filter.frequency.setValueAtTime(340, t);
      filter.frequency.exponentialRampToValueAtTime(1250, t + 0.22);
      filter.frequency.exponentialRampToValueAtTime(420, t + 0.5);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.55);

      // Tiny bright wing-lift harmonic
      this.playTone(ctx, 440, 680, t + 0.04, 0.22, 0.018, 'sine');
    } catch {
      // Safe no-op
    }
  }

  /** Soft organic murmur blip synchronized to typing cadence. */
  playVoiceTick(stepIndex = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickAt < 62) return;
    this.lastTickAt = nowMs;
    try {
      const t = ctx.currentTime;
      const scale = [392, 440, 493.88, 523.25, 587.33, 659.25];
      const base = scale[(stepIndex + Math.floor(Math.random() * 3)) % scale.length];
      this.playTone(ctx, base, base * 1.07, t, 0.055, 0.014, 'sine');
    } catch {
      // Safe no-op
    }
  }

  /** Playful upward bird-chirp when tapped. */
  playPoke(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.playTone(ctx, 640, 1080, t, 0.09, 0.055, 'sine');
      this.playTone(ctx, 880, 1320, t + 0.075, 0.11, 0.045, 'triangle');
    } catch {
      // Safe no-op
    }
  }

  /** Comical ruffled-feather double chirp when poked repeatedly. */
  playGrumpy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.playTone(ctx, 320, 210, t, 0.11, 0.05, 'sawtooth');
      this.playTone(ctx, 270, 175, t + 0.115, 0.14, 0.045, 'triangle');
    } catch {
      // Safe no-op
    }
  }

  /** Gentle inquisitive two-note chirp when nudging off-page / idle. */
  playNudge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.playTone(ctx, 523.25, 587.33, t, 0.11, 0.032, 'sine');
      this.playTone(ctx, 659.25, 783.99, t + 0.11, 0.16, 0.036, 'sine');
    } catch {
      // Safe no-op
    }
  }

  /** Warm cozy ding when returning to a step's page. */
  playArrival(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.playTone(ctx, 587.33, 587.33, t, 0.22, 0.042, 'sine');
      this.playTone(ctx, 880, 880, t + 0.07, 0.34, 0.048, 'sine');
    } catch {
      // Safe no-op
    }
  }

  /** Crisp step transition chime. */
  playStepAdvance(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.playTone(ctx, 523.25, 523.25, t, 0.18, 0.04, 'sine');
      this.playTone(ctx, 783.99, 783.99, t + 0.065, 0.28, 0.044, 'triangle');
    } catch {
      // Safe no-op
    }
  }

  /** Glorious golden major-9th sparkle cascade on tutorial completion. */
  playCelebration(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 1975.53];
      chord.forEach((f, idx) => {
        this.playTone(ctx, f, f * 1.005, t + idx * 0.06, 0.72, 0.048 - idx * 0.004, 'sine');
      });
    } catch {
      // Safe no-op
    }
  }
}

export const outstandAudio = new OutstandAudioEngine();
