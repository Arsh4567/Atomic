import { useEffect, useMemo, useState } from 'react';
import type { BiologicalPhase, CircadianPreferences, CircadianThemeMode } from '../types';

export interface CircadianPhaseInfo {
  phase: BiologicalPhase;
  label: string;
  guidance: string;
  hoursSinceWake: number;
  minutesUntilBed: number;
  isPreBedWindow: boolean;
  resolvedTheme: CircadianThemeMode;
}

/** Parse "HH:MM" into minutes from midnight (0..1439). */
export function parseTimeToMinutes(hhmm: string, fallbackMinutes: number): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Pure biological phase & theme calculator (handles overnight schedules cleanly).
 * - Phase 1 (0–8h post-wake): Peak alertness & deep focus (Daylight Calm)
 * - Phase 2 (9–15h post-wake): Steady execution & creative output (Daylight Calm)
 * - Phase 3 (16–24h post-wake OR within 2h pre-bedtime): Wind-down (Phase-3 Dusk)
 */
export function computeCircadianPhase(
  prefs: CircadianPreferences,
  nowMinutes: number,
  todayDate?: string
): CircadianPhaseInfo {
  const safeNow = Number.isFinite(nowMinutes) ? nowMinutes : 9 * 60;
  const clampedNow = ((Math.round(safeNow) % 1440) + 1440) % 1440;
  const wakeMins = parseTimeToMinutes(prefs.wakeTime, 7 * 60);
  const bedMins = parseTimeToMinutes(prefs.bedTime, 22 * 60 + 30);

  const minsSinceWake = (clampedNow - wakeMins + 1440) % 1440;
  const hoursSinceWake = minsSinceWake / 60;
  const minutesUntilBed = (bedMins - clampedNow + 1440) % 1440;
  const isPreBedWindow = minutesUntilBed <= 120 || minsSinceWake >= 15.5 * 60;
  const isShutdownTonight = Boolean(todayDate && prefs.shutdownDuskDate === todayDate);

  let phase: BiologicalPhase;
  let label: string;
  let guidance: string;

  if (isPreBedWindow || hoursSinceWake >= 15 || isShutdownTonight) {
    phase = 3;
    label = 'Phase 3 · Wind-down';
    guidance = 'Dim screens and protect melatonin for deep recovery.';
  } else if (hoursSinceWake >= 8) {
    phase = 2;
    label = 'Phase 2 · Steady';
    guidance = 'Good window for review, practice, and lighter tasks.';
  } else {
    phase = 1;
    label = 'Phase 1 · Alert';
    guidance = 'Best window for demanding work and key priorities.';
  }

  let resolvedTheme: CircadianThemeMode;
  if (prefs.monkModeActive || prefs.themePreference === 'monk') {
    resolvedTheme = 'monk';
  } else if (isShutdownTonight) {
    resolvedTheme = 'dusk';
  } else if (prefs.themePreference === 'daylight') {
    resolvedTheme = prefs.autoCircadian && isPreBedWindow ? 'dusk' : 'daylight';
  } else if (prefs.themePreference === 'dusk') {
    resolvedTheme = 'dusk';
  } else {
    // 'auto': Daylight Calm during Phases 1 & 2, Phase-3 Dusk during wind-down
    resolvedTheme = phase === 3 ? 'dusk' : 'daylight';
  }

  return {
    phase,
    label,
    guidance,
    hoursSinceWake: Number(hoursSinceWake.toFixed(1)),
    minutesUntilBed,
    isPreBedWindow,
    resolvedTheme,
  };
}

/**
 * Applies the active Circadian theme (`daylight` | `dusk` | `monk`) directly
 * to `document.documentElement[data-theme]` and re-evaluates every minute.
 */
export function useCircadianTheme(
  prefs: CircadianPreferences,
  simulatedHour: number | null,
  todayDate?: string
): CircadianPhaseInfo {
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const dt = new Date();
    return dt.getHours() * 60 + dt.getMinutes();
  });

  useEffect(() => {
    if (typeof simulatedHour === 'number' && simulatedHour >= 0 && simulatedHour <= 23) {
      return;
    }
    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      const dt = new Date();
      setNowMinutes(dt.getHours() * 60 + dt.getMinutes());
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [simulatedHour]);

  const effectiveMinutes =
    typeof simulatedHour === 'number' &&
    Number.isFinite(simulatedHour) &&
    simulatedHour >= 0 &&
    simulatedHour <= 23
      ? simulatedHour * 60
      : nowMinutes;

  const info = useMemo(
    () => computeCircadianPhase(prefs, effectiveMinutes, todayDate),
    [prefs, effectiveMinutes, todayDate]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', info.resolvedTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', info.resolvedTheme === 'daylight' ? '#F8F9FA' : '#0B0C0F');
    }
  }, [info.resolvedTheme]);

  return info;
}
