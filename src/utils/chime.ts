/**
 * Minimal, zero-dependency Web Audio synthesizer for gentle breath chimes.
 * Never throws in environments without AudioContext or before user gesture.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {
        // Ignore autoplay restriction errors until next user gesture
      });
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export type BreathChimeCue = 'inhale1' | 'inhale2' | 'exhale' | 'complete';

export function playBreathChime(cue: BreathChimeCue, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Soft harmonic sine tones tuned for calm parasympathetic settling
    const toneMap: Record<BreathChimeCue, { freq: number; endFreq: number; dur: number; peak: number }> = {
      inhale1: { freq: 293.66, endFreq: 329.63, dur: 0.45, peak: 0.045 }, // D4 -> E4
      inhale2: { freq: 392.0, endFreq: 440.0, dur: 0.28, peak: 0.04 }, // G4 -> A4
      exhale: { freq: 261.63, endFreq: 196.0, dur: 0.75, peak: 0.038 }, // C4 -> G3
      complete: { freq: 329.63, endFreq: 392.0, dur: 0.9, peak: 0.045 }, // E4 -> G4
    };

    const cfg = toneMap[cue];
    osc.type = 'sine';
    osc.frequency.setValueAtTime(cfg.freq, now);
    osc.frequency.exponentialRampToValueAtTime(cfg.endFreq, now + cfg.dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(cfg.peak, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + cfg.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + cfg.dur + 0.05);
  } catch {
    // Safe no-op on restricted audio devices
  }
}
