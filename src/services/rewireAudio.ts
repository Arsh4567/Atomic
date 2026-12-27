/**
 * Premium synthesized Web Audio API sound engine for the Rewire 3D world.
 * Zero external audio assets required, 0ms latency, works offline, and stays
 * lightweight on mobile devices.
 */

export type RewireSfx =
  | 'portal'
  | 'chapter'
  | 'dopamine'
  | 'flip'
  | 'synapse'
  | 'wave'
  | 'lock'
  | 'tick';

interface AudioRuntime {
  ctx: AudioContext;
  master: GainNode;
  droneGain: GainNode | null;
  droneOscs: OscillatorNode[];
  lfo: OscillatorNode | null;
}

class RewireAudioEngine {
  private runtime: AudioRuntime | null = null;
  private enabled = true;
  private ambientActive = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isAmbientActive(): boolean {
    return this.ambientActive && this.enabled;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    if (!this.runtime) return;
    const now = this.runtime.ctx.currentTime;
    this.runtime.master.gain.cancelScheduledValues(now);
    this.runtime.master.gain.setTargetAtTime(next ? 0.85 : 0.0001, now, 0.06);
    if (!next) {
      this.stopAmbient();
    }
  }

  public toggleEnabled(): boolean {
    const next = !this.enabled;
    this.setEnabled(next);
    if (next) {
      this.play('tick');
    }
    return next;
  }

  private ensureContext(): AudioRuntime | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.runtime) {
      try {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = this.enabled ? 0.85 : 0.0001;
        master.connect(ctx.destination);
        this.runtime = {
          ctx,
          master,
          droneGain: null,
          droneOscs: [],
          lfo: null,
        };
      } catch {
        return null;
      }
    }

    if (this.runtime.ctx.state === 'suspended') {
      void this.runtime.ctx.resume().catch(() => {});
    }
    return this.runtime;
  }

  public startAmbient(): void {
    if (!this.enabled) return;
    const rt = this.ensureContext();
    if (!rt || this.ambientActive) return;

    try {
      const { ctx, master } = rt;
      const now = ctx.currentTime;

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.0001, now);
      droneGain.gain.exponentialRampToValueAtTime(0.075, now + 1.4);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, now);
      filter.Q.setValueAtTime(1.4, now);

      // Slow cosmic breathing LFO on the filter cutoff
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, now);
      lfoDepth.gain.setValueAtTime(95, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start(now);

      // Warm A-minor / fifth space pad (55Hz, 110Hz, 164.81Hz, 220.4Hz detuned)
      const freqs = [55, 110, 164.81, 220.45];
      const types: OscillatorType[] = ['sine', 'triangle', 'sine', 'sine'];
      const gains = [0.55, 0.22, 0.16, 0.08];
      const oscs: OscillatorNode[] = [];

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = types[idx];
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(gains[idx], now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        oscs.push(osc);
      });

      filter.connect(droneGain);
      droneGain.connect(master);

      rt.droneGain = droneGain;
      rt.droneOscs = oscs;
      rt.lfo = lfo;
      this.ambientActive = true;
    } catch {
      this.ambientActive = false;
    }
  }

  public stopAmbient(): void {
    const rt = this.runtime;
    if (!rt || !this.ambientActive) return;

    try {
      const now = rt.ctx.currentTime;
      if (rt.droneGain) {
        rt.droneGain.gain.cancelScheduledValues(now);
        rt.droneGain.gain.setTargetAtTime(0.0001, now, 0.12);
      }
      const oscs = rt.droneOscs;
      const lfo = rt.lfo;
      setTimeout(() => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore already stopped
          }
        });
        if (lfo) {
          try {
            lfo.stop();
            lfo.disconnect();
          } catch {
            // ignore
          }
        }
      }, 420);
    } catch {
      // ignore
    }

    rt.droneGain = null;
    rt.droneOscs = [];
    rt.lfo = null;
    this.ambientActive = false;
  }

  public dispose(): void {
    this.stopAmbient();
  }

  private playFilteredNoise(
    rt: AudioRuntime,
    duration: number,
    startFreq: number,
    endFreq: number,
    peakGain: number
  ): void {
    const { ctx, master } = rt;
    const now = ctx.currentTime;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  private playTone(
    rt: AudioRuntime,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    delay = 0
  ): void {
    const { ctx, master } = rt;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.04, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(master);

    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  public play(sfx: RewireSfx): void {
    if (!this.enabled) return;
    const rt = this.ensureContext();
    if (!rt) return;

    try {
      switch (sfx) {
        case 'portal': {
          // Deep sub-bass portal drop + rising celestial fifth shimmer
          this.playTone(rt, 92, 46, 0.75, 'sine', 0.26, 0);
          this.playFilteredNoise(rt, 0.55, 180, 1400, 0.08);
          this.playTone(rt, 220, 440, 0.45, 'triangle', 0.09, 0.06);
          this.playTone(rt, 329.63, 659.25, 0.52, 'sine', 0.08, 0.12);
          this.playTone(rt, 880, 880, 0.65, 'sine', 0.055, 0.22);
          break;
        }
        case 'chapter': {
          // Smooth directional whoosh + glass fifth chime
          this.playFilteredNoise(rt, 0.26, 320, 1150, 0.055);
          this.playTone(rt, 392, 587.33, 0.24, 'sine', 0.075, 0.02);
          this.playTone(rt, 783.99, 783.99, 0.34, 'sine', 0.045, 0.08);
          break;
        }
        case 'dopamine': {
          // Rising electric anticipation surge + sharp spark
          this.playTone(rt, 180, 740, 0.34, 'sawtooth', 0.055, 0);
          this.playTone(rt, 360, 1120, 0.28, 'triangle', 0.075, 0.05);
          this.playTone(rt, 1480, 620, 0.38, 'sine', 0.05, 0.26);
          break;
        }
        case 'flip': {
          // Magnetic 3D card swoosh + crisp crystal click
          this.playFilteredNoise(rt, 0.18, 450, 1800, 0.065);
          this.playTone(rt, 520, 780, 0.12, 'triangle', 0.075, 0.02);
          break;
        }
        case 'synapse': {
          // Crisp neural spark + glowing harmonic bloom
          this.playTone(rt, 587.33, 880, 0.16, 'triangle', 0.085, 0);
          this.playTone(rt, 1174.66, 1174.66, 0.32, 'sine', 0.06, 0.05);
          this.playTone(rt, 1760, 1760, 0.28, 'sine', 0.03, 0.1);
          break;
        }
        case 'wave': {
          // Oceanic resonant swell
          this.playFilteredNoise(rt, 0.42, 220, 880, 0.05);
          this.playTone(rt, 261.63, 392, 0.36, 'sine', 0.07, 0.02);
          break;
        }
        case 'lock': {
          // Triumphant neural chord lock-in (A major9 shimmer)
          this.playTone(rt, 110, 110, 0.75, 'sine', 0.2, 0);
          this.playTone(rt, 440, 440, 0.65, 'triangle', 0.085, 0.03);
          this.playTone(rt, 554.37, 554.37, 0.65, 'sine', 0.075, 0.09);
          this.playTone(rt, 659.25, 659.25, 0.7, 'sine', 0.075, 0.15);
          this.playTone(rt, 987.77, 987.77, 0.85, 'sine', 0.055, 0.22);
          break;
        }
        case 'tick': {
          // Subtle tactile crystal tap
          this.playTone(rt, 840, 620, 0.055, 'sine', 0.055, 0);
          break;
        }
      }
    } catch {
      // Never interrupt UI flow if audio fails
    }
  }
}

export const rewireAudio = new RewireAudioEngine();
