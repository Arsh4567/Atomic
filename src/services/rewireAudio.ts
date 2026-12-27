/**
 * Cinema-grade Web Audio API sound design engine for Rewire.
 * Uses a stereo feedback reverb bus, warm analog sub-bass, tactile mechanical
 * clicks, and continuous hold-tension risers (zero cartoon synth beeps).
 */

export type RewireSfx =
  | 'portal'
  | 'chapter'
  | 'dopamine'
  | 'flip'
  | 'synapse'
  | 'wave'
  | 'lock'
  | 'tick'
  | 'crash';

interface TensionNodes {
  osc: OscillatorNode;
  sub: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface AudioRuntime {
  ctx: AudioContext;
  master: GainNode;
  reverbSend: GainNode;
  droneGain: GainNode | null;
  droneOscs: OscillatorNode[];
  lfo: OscillatorNode | null;
  tension: TensionNodes | null;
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
    this.runtime.master.gain.setTargetAtTime(next ? 0.88 : 0.0001, now, 0.06);
    if (!next) {
      this.stopTension(false);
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
        master.gain.value = this.enabled ? 0.88 : 0.0001;
        master.connect(ctx.destination);

        // Lush cinema echo/reverb bus (low-passed feedback delay)
        const reverbSend = ctx.createGain();
        reverbSend.gain.value = 0.34;
        const delay = ctx.createDelay(1.0);
        delay.delayTime.value = 0.29;
        const fb = ctx.createGain();
        fb.gain.value = 0.38;
        const damp = ctx.createBiquadFilter();
        damp.type = 'lowpass';
        damp.frequency.value = 1400;

        reverbSend.connect(delay);
        delay.connect(damp);
        damp.connect(fb);
        fb.connect(delay);
        damp.connect(master);

        this.runtime = {
          ctx,
          master,
          reverbSend,
          droneGain: null,
          droneOscs: [],
          lfo: null,
          tension: null,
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
      droneGain.gain.exponentialRampToValueAtTime(0.068, now + 1.8);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      filter.Q.setValueAtTime(1.1, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.09, now);
      lfoDepth.gain.setValueAtTime(75, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start(now);

      // Deep dark cinema D-minor / fifth sub-pad (36.7Hz, 73.4Hz, 110Hz, 146.8Hz)
      const freqs = [36.71, 73.42, 110.0, 146.83];
      const gains = [0.42, 0.34, 0.16, 0.08];
      const oscs: OscillatorNode[] = [];

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 1 ? 'triangle' : 'sine';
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
        rt.droneGain.gain.setTargetAtTime(0.0001, now, 0.14);
      }
      const oscs = rt.droneOscs;
      const lfo = rt.lfo;
      setTimeout(() => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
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
      }, 460);
    } catch {
      // ignore
    }

    rt.droneGain = null;
    rt.droneOscs = [];
    rt.lfo = null;
    this.ambientActive = false;
  }

  /** Continuous tactile tension riser for Hold-to-Chase (Act II) & Hold-to-Rewire (Act V). */
  public startTension(mode: 'chase' | 'forge' = 'chase'): void {
    if (!this.enabled) return;
    const rt = this.ensureContext();
    if (!rt) return;
    this.stopTension(false);

    try {
      const { ctx, master, reverbSend } = rt;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = mode === 'chase' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(mode === 'chase' ? 110 : 146.83, now);
      sub.type = 'sine';
      sub.frequency.setValueAtTime(mode === 'chase' ? 55 : 73.42, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);
      filter.Q.setValueAtTime(3.2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.12);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      gain.connect(reverbSend);

      osc.start(now);
      sub.start(now);

      rt.tension = { osc, sub, filter, gain };
    } catch {
      // ignore
    }
  }

  public updateTension(level: number, mode: 'chase' | 'forge' = 'chase'): void {
    const rt = this.runtime;
    if (!rt?.tension || !this.enabled) return;
    const clamped = Math.max(0, Math.min(1, level));
    const now = rt.ctx.currentTime;

    const baseFreq = mode === 'chase' ? 110 : 146.83;
    const targetFreq = mode === 'chase' ? baseFreq * (1 + clamped * 1.45) : baseFreq * (1 + clamped * 0.5);
    const targetCutoff = 180 + clamped * (mode === 'chase' ? 1650 : 1200);

    rt.tension.osc.frequency.setTargetAtTime(targetFreq, now, 0.04);
    rt.tension.filter.frequency.setTargetAtTime(targetCutoff, now, 0.04);
    rt.tension.gain.gain.setTargetAtTime(0.06 + clamped * 0.075, now, 0.04);
  }

  public stopTension(playCrashDrop = false): void {
    const rt = this.runtime;
    if (!rt?.tension) return;
    const t = rt.tension;
    rt.tension = null;

    try {
      const now = rt.ctx.currentTime;
      t.gain.gain.cancelScheduledValues(now);
      t.gain.gain.setTargetAtTime(0.0001, now, 0.05);
      setTimeout(() => {
        try {
          t.osc.stop();
          t.sub.stop();
          t.osc.disconnect();
          t.sub.disconnect();
        } catch {
          // ignore
        }
      }, 220);

      if (playCrashDrop) {
        this.play('crash');
      }
    } catch {
      // ignore
    }
  }

  public dispose(): void {
    this.stopTension(false);
    this.stopAmbient();
  }

  private playFilteredNoise(
    rt: AudioRuntime,
    duration: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    wet = true
  ): void {
    const { ctx, master, reverbSend } = rt;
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
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + duration * 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    if (wet) gain.connect(reverbSend);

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
    delay = 0,
    wet = true
  ): void {
    const { ctx, master, reverbSend } = rt;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.045, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(master);
    if (wet) gain.connect(reverbSend);

    osc.start(start);
    osc.stop(start + duration + 0.04);
  }

  public play(sfx: RewireSfx): void {
    if (!this.enabled) return;
    const rt = this.ensureContext();
    if (!rt) return;

    try {
      switch (sfx) {
        case 'portal': {
          // Deep Nolan-style sub-bass drop + warm obsidian fifth swell
          this.playTone(rt, 73.42, 36.71, 1.1, 'sine', 0.3, 0, false);
          this.playFilteredNoise(rt, 0.7, 140, 920, 0.055, true);
          this.playTone(rt, 146.83, 146.83, 0.9, 'triangle', 0.075, 0.06, true);
          this.playTone(rt, 220.0, 220.0, 1.0, 'sine', 0.065, 0.14, true);
          this.playTone(rt, 440.0, 440.0, 1.1, 'sine', 0.035, 0.22, true);
          break;
        }
        case 'chapter': {
          // Airy film cut swoosh + soft felt harmonic
          this.playFilteredNoise(rt, 0.28, 240, 820, 0.04, true);
          this.playTone(rt, 293.66, 293.66, 0.48, 'sine', 0.055, 0.02, true);
          this.playTone(rt, 440.0, 440.0, 0.56, 'sine', 0.038, 0.08, true);
          break;
        }
        case 'dopamine': {
          this.playTone(rt, 146.83, 440, 0.38, 'triangle', 0.065, 0, true);
          break;
        }
        case 'crash': {
          // Hollow downward sub-drop representing post-habit emptiness
          this.playTone(rt, 118, 42, 0.58, 'sine', 0.22, 0, false);
          this.playFilteredNoise(rt, 0.32, 620, 140, 0.045, true);
          break;
        }
        case 'flip':
        case 'tick': {
          // Tactile Leica-shutter micro-click (14ms filtered impulse + tiny wooden resonance)
          this.playFilteredNoise(rt, 0.028, 1200, 2600, 0.06, false);
          this.playTone(rt, 340, 180, 0.04, 'sine', 0.045, 0, false);
          break;
        }
        case 'synapse': {
          // Crisp glass harmonic pluck
          this.playTone(rt, 440, 440, 0.42, 'sine', 0.06, 0, true);
          this.playTone(rt, 659.25, 659.25, 0.52, 'sine', 0.035, 0.04, true);
          break;
        }
        case 'wave': {
          this.playFilteredNoise(rt, 0.45, 180, 680, 0.04, true);
          break;
        }
        case 'lock': {
          // Vast warm D-major-9 cinema bloom when forging the new wire
          this.playTone(rt, 73.42, 73.42, 1.35, 'sine', 0.24, 0, false);
          this.playTone(rt, 293.66, 293.66, 1.15, 'triangle', 0.075, 0.03, true);
          this.playTone(rt, 369.99, 369.99, 1.15, 'sine', 0.065, 0.1, true);
          this.playTone(rt, 440.0, 440.0, 1.2, 'sine', 0.06, 0.16, true);
          this.playTone(rt, 659.25, 659.25, 1.35, 'sine', 0.045, 0.24, true);
          break;
        }
      }
    } catch {
      // Never block UI interaction
    }
  }
}

export const rewireAudio = new RewireAudioEngine();
