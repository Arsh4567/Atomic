/** Soft sea noise that swells with the wave. Off until the person asks for it. */
export class WaveSound {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;

  start(): boolean {
    if (this.ctx) return true;
    try {
      const ctx = new AudioContext();
      const seconds = 4;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i += 1) {
        last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
        data[i] = last * 3.2;
      }
      // Fade the ends into each other so the loop has no click
      const fade = Math.floor(ctx.sampleRate * 0.4);
      for (let i = 0; i < fade; i += 1) {
        const t = i / fade;
        data[i] = data[i] * t + data[data.length - fade + i] * (1 - t);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = seconds - 0.4;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      this.ctx = ctx;
      this.gain = gain;
      this.filter = filter;
      return true;
    } catch {
      return false;
    }
  }

  /** 0 = calm water, 1 = top of the wave */
  setLevel(level: number): void {
    if (!this.ctx || !this.gain || !this.filter) return;
    const now = this.ctx.currentTime;
    this.gain.gain.setTargetAtTime(0.1 + level * 0.42, now, 0.5);
    this.filter.frequency.setTargetAtTime(320 + level * 900, now, 0.5);
  }

  stop(): void {
    const { ctx, gain } = this;
    this.ctx = null;
    this.gain = null;
    this.filter = null;
    if (!ctx) return;
    gain?.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    window.setTimeout(() => void ctx.close().catch(() => undefined), 500);
  }
}
