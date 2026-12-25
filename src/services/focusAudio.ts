/**
 * Zero-dependency Web Audio API Focus Synthesizer.
 * Generates Brown Noise, Pink Noise, Beta-Modulated Focus Pulse (14–18 Hz AM),
 * 40 Hz Gamma binaural bed, NSDR theta drone, and singing-bowl transition chimes.
 * Strictly offline-capable with clean unlock() and disconnect()/close() lifecycle.
 */

import type { FocusAudioIntensity, FocusSoundPreset } from '../types';

export type FocusChimeKind = 'start' | 'micro_rest' | 'complete' | 'return';
export type SoundscapeMode = Exclude<FocusSoundPreset, 'none'> | 'nsdr_theta';

const INTENSITY_CONFIG: Record<
  FocusAudioIntensity,
  { modFreq: number; modDepth: number; label: string }
> = {
  low: { modFreq: 14, modDepth: 0.16, label: 'Low (14 Hz)' },
  medium: { modFreq: 16, modDepth: 0.28, label: 'Medium (16 Hz)' },
  adhd_boost: { modFreq: 18, modDepth: 0.42, label: 'ADHD-Boost (18 Hz)' },
};

export function getBetaIntensityMeta(intensity: FocusAudioIntensity) {
  return INTENSITY_CONFIG[intensity];
}

function createNoiseBuffer(
  ctx: AudioContext,
  type: 'brown' | 'pink',
  seconds = 4
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const output = buffer.getChannelData(0);

  if (type === 'brown') {
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = output[i];
      output[i] *= 3.2; // Normalize perceived warmth
    }
    return buffer;
  }

  // Paul Kellet refined pink noise filter
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
    b6 = white * 0.115926;
  }
  return buffer;
}

export class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: AudioScheduledSourceNode[] = [];
  private lfoOsc: OscillatorNode | null = null;
  private lfoDepthGain: GainNode | null = null;
  private carrierOffsetGain: GainNode | null = null;
  private currentMode: SoundscapeMode | 'none' = 'none';
  private volume = 0.45;
  private intensity: FocusAudioIntensity = 'medium';
  private noiseBufferCache = new Map<string, AudioBuffer>();

  private getNoiseBuffer(ctx: AudioContext, type: 'brown' | 'pink', seconds = 4): AudioBuffer {
    const key = `${ctx.sampleRate}:${type}:${seconds}`;
    const existing = this.noiseBufferCache.get(key);
    if (existing) return existing;
    const buffer = createNoiseBuffer(ctx, type, seconds);
    this.noiseBufferCache.set(key, buffer);
    return buffer;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
        this.noiseBufferCache.clear();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0001;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Will unlock cleanly on next direct gesture
        });
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /** Unlock AudioContext inside a user click/tap handler. */
  unlock(): void {
    this.ensureContext();
  }

  getActiveMode(): SoundscapeMode | 'none' {
    return this.currentMode;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.45));
    if (this.ctx && this.masterGain && this.currentMode !== 'none') {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volume * 0.45), now, 0.08);
    }
  }

  setIntensity(intensity: FocusAudioIntensity): void {
    this.intensity = intensity;
    if (this.ctx && this.lfoOsc && this.lfoDepthGain && this.carrierOffsetGain) {
      const cfg = INTENSITY_CONFIG[intensity];
      const now = this.ctx.currentTime;
      this.lfoOsc.frequency.setTargetAtTime(cfg.modFreq, now, 0.15);
      this.lfoDepthGain.gain.setTargetAtTime(cfg.modDepth * 0.5, now, 0.15);
      this.carrierOffsetGain.gain.setTargetAtTime(1 - cfg.modDepth * 0.5, now, 0.15);
    }
  }

  startSoundscape(mode: SoundscapeMode | 'none', volume?: number, intensity?: FocusAudioIntensity): void {
    if (typeof volume === 'number' && Number.isFinite(volume)) {
      this.volume = Math.max(0, Math.min(1, volume));
    }
    if (intensity) this.intensity = intensity;

    if (mode === 'none') {
      this.stopSoundscape();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.disconnectActiveGraph();
    this.currentMode = mode;

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, now);
    bus.connect(this.masterGain);
    this.activeNodes.push(bus);

    if (mode === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx, 'brown', 4);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      src.connect(filter);
      filter.connect(bus);
      src.start(now);
      this.activeSources.push(src);
      this.activeNodes.push(filter);
    } else if (mode === 'pink') {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx, 'pink', 4);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2600;
      src.connect(filter);
      filter.connect(bus);
      src.start(now);
      this.activeSources.push(src);
      this.activeNodes.push(filter);
    } else if (mode === 'beta_pulse') {
      // Smooth beta-band amplitude-modulated warm harmonic pad + soft pink bed
      const cfg = INTENSITY_CONFIG[this.intensity];
      const modNode = ctx.createGain();
      modNode.gain.setValueAtTime(1 - cfg.modDepth * 0.5, now);
      modNode.connect(bus);
      this.carrierOffsetGain = modNode;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = cfg.modFreq;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = cfg.modDepth * 0.5;
      lfo.connect(lfoDepth);
      lfoDepth.connect(modNode.gain);
      lfo.start(now);
      this.lfoOsc = lfo;
      this.lfoDepthGain = lfoDepth;
      this.activeSources.push(lfo);
      this.activeNodes.push(lfoDepth, modNode);

      // Filtered pink masking carrier
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx, 'pink', 4);
      noise.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 440;
      nFilter.Q.value = 0.65;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.6;
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(modNode);
      noise.start(now);
      this.activeSources.push(noise);
      this.activeNodes.push(nFilter, nGain);

      // Warm harmonic drone (A2 + E3 subtle sine pad)
      for (const p of [
        { freq: 110, gain: 0.085 },
        { freq: 164.81, gain: 0.045 },
      ]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = p.freq;
        const g = ctx.createGain();
        g.gain.value = p.gain;
        osc.connect(g);
        g.connect(modNode);
        osc.start(now);
        this.activeSources.push(osc);
        this.activeNodes.push(g);
      }
    } else if (mode === 'gamma_40hz' || mode === 'nsdr_theta') {
      // Binaural stereo pair (requires headphones) + gentle filtered pink wash
      const leftFreq = mode === 'gamma_40hz' ? 200 : 136.1;
      const rightFreq = mode === 'gamma_40hz' ? 240 : 142.1; // 40 Hz gamma or 6 Hz theta
      const toneVol = mode === 'gamma_40hz' ? 0.06 : 0.085;

      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = leftFreq;
      oscR.frequency.value = rightFreq;

      const panL = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      const panR = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      const gainL = ctx.createGain();
      const gainR = ctx.createGain();
      gainL.gain.value = toneVol;
      gainR.gain.value = toneVol;

      if (panL && panR) {
        panL.pan.value = -0.85;
        panR.pan.value = 0.85;
        oscL.connect(gainL);
        gainL.connect(panL);
        panL.connect(bus);
        oscR.connect(gainR);
        gainR.connect(panR);
        panR.connect(bus);
        this.activeNodes.push(panL, panR);
      } else {
        oscL.connect(gainL);
        gainL.connect(bus);
        oscR.connect(gainR);
        gainR.connect(bus);
      }
      oscL.start(now);
      oscR.start(now);
      this.activeSources.push(oscL, oscR);
      this.activeNodes.push(gainL, gainR);

      // Gentle low-passed pink bed so tones feel organic rather than stark
      const bed = ctx.createBufferSource();
      bed.buffer = this.getNoiseBuffer(ctx, 'pink', 4);
      bed.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = mode === 'gamma_40hz' ? 620 : 320;
      const bedG = ctx.createGain();
      bedG.gain.value = mode === 'gamma_40hz' ? 0.28 : 0.22;
      bed.connect(lp);
      lp.connect(bedG);
      bedG.connect(bus);
      bed.start(now);
      this.activeSources.push(bed);
      this.activeNodes.push(lp, bedG);
    }

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume * 0.45), now + 0.35);
  }

  private stopTimerId: ReturnType<typeof setTimeout> | null = null;

  stopSoundscape(): void {
    this.currentMode = 'none';
    if (this.stopTimerId !== null) {
      clearTimeout(this.stopTimerId);
      this.stopTimerId = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.045);
      } catch {
        // Ignore if context already closed
      }
      this.stopTimerId = setTimeout(() => {
        this.stopTimerId = null;
        if (this.currentMode === 'none') {
          this.disconnectActiveGraph();
        }
      }, 180);
      return;
    }
    this.disconnectActiveGraph();
  }

  /** Play a soft singing-bowl harmonic transition chime. */
  playChime(kind: FocusChimeKind, enabled = true): void {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const configs: Record<FocusChimeKind, Array<{ freq: number; gain: number; decay: number }>> = {
        start: [
          { freq: 392, gain: 0.085, decay: 1.9 },
          { freq: 784, gain: 0.032, decay: 1.2 },
        ],
        micro_rest: [
          { freq: 523.25, gain: 0.075, decay: 1.7 },
          { freq: 1046.5, gain: 0.025, decay: 0.9 },
        ],
        return: [
          { freq: 293.66, gain: 0.065, decay: 1.5 },
          { freq: 440, gain: 0.028, decay: 1.1 },
        ],
        complete: [
          { freq: 392, gain: 0.1, decay: 2.6 },
          { freq: 587.33, gain: 0.055, decay: 2.1 },
          { freq: 784, gain: 0.03, decay: 1.6 },
        ],
      };

      for (const p of configs[kind]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(p.gain, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.decay + 0.06);
      }
    } catch {
      // Safe no-op on blocked/unavailable audio
    }
  }

  private disconnectActiveGraph(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped source
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeSources = [];
    this.activeNodes = [];
    this.lfoOsc = null;
    this.lfoDepthGain = null;
    this.carrierOffsetGain = null;
  }

  dispose(): void {
    this.stopSoundscape();
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore
      }
      this.masterGain = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {
        // Ignore
      });
    }
    this.noiseBufferCache.clear();
    this.ctx = null;
  }
}

let singletonEngine: FocusAudioEngine | null = null;

export function getFocusAudioEngine(): FocusAudioEngine {
  if (!singletonEngine) {
    singletonEngine = new FocusAudioEngine();
  }
  return singletonEngine;
}
