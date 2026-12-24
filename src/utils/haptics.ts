const HAPTICS_STORAGE_KEY = 'elohabit.haptics.v1';

export const supportsHaptics =
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function isHapticsEnabled(): boolean {
  if (!supportsHaptics) return false;
  try {
    const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
    if (raw === null) return true; // default on when supported
    return raw === '1' || raw === 'true';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (!supportsHaptics || !isHapticsEnabled()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Safe no-op on browsers restricting vibrate
  }
}

export function hapticHabitToggle(): void {
  triggerHaptic(10);
}

export function hapticSaveWave(): void {
  triggerHaptic(8);
}

export function hapticAllCleared(): void {
  triggerHaptic([8, 30, 14]);
}

export function hapticBreathInhale(): void {
  triggerHaptic(12);
}

export function hapticBreathTopUp(): void {
  triggerHaptic([8, 28, 8]);
}

export function hapticBreathExhale(): void {
  triggerHaptic(6);
}

