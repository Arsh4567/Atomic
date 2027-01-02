import type { AlarmSoundId } from '../services/alarmService';
import { triggerHaptic } from './haptics';

let sharedCtx: AudioContext | null = null;
let ringTimer: number | null = null;
let activeSound: AlarmSoundId | null = null;
let unlockBound = false;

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
      void sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks the Web Audio context on the first user gesture so scheduled alarms
 * can ring reliably without getting blocked by autoplay policies.
 */
export function bindAlarmAudioUnlock(): () => void {
  if (typeof window === 'undefined' || unlockBound) return () => undefined;
  unlockBound = true;
  const unlock = () => {
    getAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockBound = false;
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockBound = false;
  };
}

function scheduleTone(
  ctx: AudioContext,
  startOffset: number,
  freq: number,
  duration: number,
  type: OscillatorType,
  peak: number
): void {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
  osc.start(start);
  osc.stop(start + duration + 0.04);
}

function playSoundCycle(sound: AlarmSoundId): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (sound === 'lantern') {
      // Warm ascending bell triad (D5 -> F#5 -> A5)
      scheduleTone(ctx, 0.0, 587.33, 0.55, 'triangle', 0.16);
      scheduleTone(ctx, 0.22, 739.99, 0.55, 'triangle', 0.14);
      scheduleTone(ctx, 0.44, 880.0, 0.75, 'sine', 0.18);
      scheduleTone(ctx, 0.44, 440.0, 0.75, 'sine', 0.08);
    } else if (sound === 'chime') {
      // Crisp repeated double chime (C6 -> G5)
      scheduleTone(ctx, 0.0, 1046.5, 0.42, 'sine', 0.15);
      scheduleTone(ctx, 0.24, 783.99, 0.52, 'sine', 0.13);
      scheduleTone(ctx, 0.72, 1046.5, 0.42, 'sine', 0.15);
      scheduleTone(ctx, 0.96, 783.99, 0.52, 'sine', 0.13);
    } else {
      // Clear urgent classic alarm pulse
      scheduleTone(ctx, 0.0, 920, 0.14, 'square', 0.09);
      scheduleTone(ctx, 0.2, 920, 0.14, 'square', 0.09);
      scheduleTone(ctx, 0.4, 920, 0.14, 'square', 0.09);
      scheduleTone(ctx, 0.85, 920, 0.14, 'square', 0.09);
      scheduleTone(ctx, 1.05, 920, 0.14, 'square', 0.09);
    }
  } catch {
    // Ignore restricted audio environments
  }
}

export function previewAlarmSound(sound: AlarmSoundId): void {
  playSoundCycle(sound);
}

export function startAlarmRing(sound: AlarmSoundId): void {
  if (activeSound === sound && ringTimer !== null) return;
  stopAlarmRing();
  activeSound = sound;

  const cycle = () => {
    playSoundCycle(sound);
    triggerHaptic([220, 100, 220, 100, 280]);
  };

  cycle();
  const intervalMs = sound === 'pulse' ? 1650 : 2100;
  if (typeof window !== 'undefined') {
    ringTimer = window.setInterval(cycle, intervalMs);
  }
}

export function stopAlarmRing(): void {
  activeSound = null;
  if (ringTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(ringTimer);
    ringTimer = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore vibration errors
    }
  }
}
