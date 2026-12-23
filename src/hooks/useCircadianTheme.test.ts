import test from 'node:test';
import assert from 'node:assert/strict';
import type { CircadianPreferences } from '../types';
import { computeCircadianPhase, parseTimeToMinutes } from './useCircadianTheme';

const BASE_PREFS: CircadianPreferences = {
  wakeTime: '07:00',
  bedTime: '22:30',
  autoCircadian: true,
  themePreference: 'auto',
  monkModeActive: false,
};

test('parseTimeToMinutes parses valid 24h times and falls back cleanly on invalid strings', () => {
  assert.equal(parseTimeToMinutes('07:00', 0), 420);
  assert.equal(parseTimeToMinutes('22:30', 0), 1350);
  assert.equal(parseTimeToMinutes('24:00', 420), 420);
  assert.equal(parseTimeToMinutes('bad', 420), 420);
});

test('computes Phase 1, Phase 2, and Phase 3 boundaries accurately for default schedule', () => {
  // 09:00 = 2h post-wake -> Phase 1 Daylight
  const p1 = computeCircadianPhase(BASE_PREFS, 9 * 60);
  assert.equal(p1.phase, 1);
  assert.equal(p1.resolvedTheme, 'daylight');
  assert.equal(p1.isPreBedWindow, false);

  // 16:00 = 9h post-wake -> Phase 2 Daylight
  const p2 = computeCircadianPhase(BASE_PREFS, 16 * 60);
  assert.equal(p2.phase, 2);
  assert.equal(p2.resolvedTheme, 'daylight');
  assert.equal(p2.isPreBedWindow, false);

  // 20:30 = exactly 2h pre-bed (22:30) -> Phase 3 Dusk
  const p3 = computeCircadianPhase(BASE_PREFS, 20 * 60 + 30);
  assert.equal(p3.phase, 3);
  assert.equal(p3.isPreBedWindow, true);
  assert.equal(p3.resolvedTheme, 'dusk');
});

test('handles overnight wrap-around schedules (e.g., wake 14:00, bed 05:00)', () => {
  const shiftPrefs: CircadianPreferences = {
    ...BASE_PREFS,
    wakeTime: '14:00',
    bedTime: '05:00',
  };
  // 18:00 -> 4h post-wake (Phase 1)
  assert.equal(computeCircadianPhase(shiftPrefs, 18 * 60).phase, 1);
  // 23:30 -> 9.5h post-wake (Phase 2)
  assert.equal(computeCircadianPhase(shiftPrefs, 23 * 60 + 30).phase, 2);
  // 03:30 -> 1.5h before 05:00 bed (Phase 3 Dusk)
  const preBed = computeCircadianPhase(shiftPrefs, 3 * 60 + 30);
  assert.equal(preBed.phase, 3);
  assert.equal(preBed.resolvedTheme, 'dusk');
});

test('respects autoCircadian off, manual theme selections, and Monk mode override', () => {
  // Explicit Daylight with autoCircadian off stays daylight even 1h before bed
  const lockedDaylight = computeCircadianPhase(
    { ...BASE_PREFS, themePreference: 'daylight', autoCircadian: false },
    21 * 60 + 30
  );
  assert.equal(lockedDaylight.resolvedTheme, 'daylight');

  // Explicit Daylight with autoCircadian on transitions to Dusk inside 2h pre-bed window
  const autoDusk = computeCircadianPhase(
    { ...BASE_PREFS, themePreference: 'daylight', autoCircadian: true },
    21 * 60 + 30
  );
  assert.equal(autoDusk.resolvedTheme, 'dusk');

  // Manual Dusk always resolves to dusk during morning
  assert.equal(
    computeCircadianPhase({ ...BASE_PREFS, themePreference: 'dusk' }, 9 * 60).resolvedTheme,
    'dusk'
  );

  // Monk mode overrides everything immediately
  assert.equal(
    computeCircadianPhase(
      { ...BASE_PREFS, themePreference: 'daylight', monkModeActive: true },
      10 * 60
    ).resolvedTheme,
    'monk'
  );
});
