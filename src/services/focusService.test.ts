import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import {
  calculateCompositePerformanceV2,
  createFreshState,
  LOCK_BYPASS_CHEAT_ELO,
  LOCK_BYPASS_CHEAT_HONOR,
} from '../engine/eloEngine';
import {
  applyFocusSessionToState,
  checkDailyBoutCap,
  createFocusRecord,
  estimateAttentionSwitchTaxMinutes,
  FOCUS_TIER_PRESETS,
  formatFocusClock,
  getFocusPortfolioStats,
  getLastResumeNote,
  isRestlessWarmup,
  pickNextGapRestDelaySeconds,
  updateFocusResumeNote,
} from './focusService';
import { migrateV1ToV2 } from './storage';

test('focus presets cover 15/5, 25/5, 50/10, and 90/20 with accurate clock formatting', () => {
  assert.deepEqual(
    FOCUS_TIER_PRESETS.map((t) => `${t.focusMinutes}/${t.breakMinutes}`),
    ['15/5', '25/5', '50/10', '90/20']
  );
  assert.equal(formatFocusClock(0), '00:00');
  assert.equal(formatFocusClock(1500), '25:00');
  assert.equal(formatFocusClock(5405), '90:05');
});

test('restless warm-up lasts strictly through minutes 0-8 and tab-switch tax scales linearly', () => {
  assert.equal(isRestlessWarmup(0), true);
  assert.equal(isRestlessWarmup(479), true);
  assert.equal(isRestlessWarmup(480), false);

  assert.equal(estimateAttentionSwitchTaxMinutes(0), 0);
  assert.equal(estimateAttentionSwitchTaxMinutes(2), 5);
  assert.equal(estimateAttentionSwitchTaxMinutes(3), 7.5);
  assert.equal(estimateAttentionSwitchTaxMinutes(-4), 0);
});

test('gap-effect random micro-rest delays honor skill (2-3m), deep (10-15m), and off modes', () => {
  assert.equal(pickNextGapRestDelaySeconds('off', () => 0.5), null);
  assert.equal(pickNextGapRestDelaySeconds('skill', () => 0), 120);
  assert.equal(pickNextGapRestDelaySeconds('skill', () => 0.9999), 180);
  assert.equal(pickNextGapRestDelaySeconds('deep', () => 0), 600);
  assert.equal(pickNextGapRestDelaySeconds('deep', () => 0.9999), 900);
});

test('daily bout cap advisor triggers after 3 intense 90-min bouts or 270m total', () => {
  const day = '2026-12-23';
  const now = new Date(`${day}T10:00:00`);
  const s1 = createFocusRecord({ durationMinutes: 90, intention: 'B1', status: 'completed', now });
  const s2 = createFocusRecord({ durationMinutes: 90, intention: 'B2', status: 'completed', now });
  const s3 = createFocusRecord({ durationMinutes: 90, intention: 'B3', status: 'completed', now });
  const abandoned = createFocusRecord({ durationMinutes: 90, intention: 'X', status: 'abandoned', now });
  const nsdr = createFocusRecord({ durationMinutes: 20, intention: 'NSDR', status: 'completed', kind: 'nsdr', now });

  const under = checkDailyBoutCap([s1, s2, abandoned, nsdr], day);
  assert.equal(under.todayMinutes, 180);
  assert.equal(under.capReached, false);
  assert.equal(under.message, null);

  const over = checkDailyBoutCap([s1, s2, s3], day);
  assert.equal(over.todayMinutes, 270);
  assert.equal(over.intense90Bouts, 3);
  assert.equal(over.capReached, true);
  assert.ok(over.message && over.message.includes('4.5h'));

  // Next calendar day resets bout cap
  assert.equal(checkDailyBoutCap([s1, s2, s3], '2026-12-24').capReached, false);
});

test('eloEngine integration credits completed Producer Minutes, penalizes strict quits, and ignores NSDR', () => {
  const day = '2026-12-23';
  const now = new Date(`${day}T11:00:00`);
  const fresh = createFreshState(DEFAULT_HABITS_CATALOG, day);

  // Completed 25m sprint feeds today.deepFocusMinutes >= 15m -> full 0.20 focus score
  const completed = createFocusRecord({
    durationMinutes: 25,
    breakMinutes: 5,
    intention: 'Write parser tests',
    status: 'completed',
    tabSwitches: 2,
    soundPreset: 'beta_pulse',
    gapMode: 'deep',
    now,
  });
  const afterComplete = applyFocusSessionToState(fresh, completed);
  assert.equal(afterComplete.today.deepFocusMinutes, 25);

  const composite = calculateCompositePerformanceV2({
    completedHabitCount: 0,
    dailyTarget: 4,
    focusMinutes: afterComplete.today.deepFocusMinutes ?? 0,
  });
  assert.equal(composite.compositeScore, 0.2);
  assert.equal(composite.didFocus, true);

  // NSDR session records to history without inflating Producer Minutes
  const nsdr = createFocusRecord({
    durationMinutes: 10,
    intention: '10-min NSDR recovery',
    status: 'completed',
    kind: 'nsdr',
    now,
  });
  const afterNsdr = applyFocusSessionToState(afterComplete, nsdr);
  assert.equal(afterNsdr.today.deepFocusMinutes, 25);
  assert.equal(afterNsdr.focusSessions.length, 2);

  // Strict-mode quit logs Lock Bypass (-5.0 ELO, -4.0 Honor)
  const strictQuit = createFocusRecord({
    durationMinutes: 12,
    intention: 'Deep draft',
    status: 'abandoned',
    strictMode: true,
    now,
  });
  const afterStrictQuit = applyFocusSessionToState(afterNsdr, strictQuit);
  assert.equal(afterStrictQuit.elo, fresh.elo + LOCK_BYPASS_CHEAT_ELO);
  assert.equal(afterStrictQuit.honor, fresh.honor + LOCK_BYPASS_CHEAT_HONOR);
  assert.equal(afterStrictQuit.today.lockBypasses, 1);

  // Non-strict early exit logs weathered mark with zero Elo/Honor penalty
  const casualQuit = createFocusRecord({
    durationMinutes: 6,
    intention: 'Quick read',
    status: 'abandoned',
    strictMode: false,
    now,
  });
  const afterCasualQuit = applyFocusSessionToState(afterStrictQuit, casualQuit);
  assert.equal(afterCasualQuit.elo, afterStrictQuit.elo);
  assert.equal(afterCasualQuit.honor, afterStrictQuit.honor);

  const portfolio = getFocusPortfolioStats(afterCasualQuit.focusSessions, day);
  assert.equal(portfolio.totalCompleted, 1);
  assert.equal(portfolio.totalAbandoned, 2);
  assert.equal(portfolio.todayTabSwitches, 2);
});

test('resume notes save cleanly and storage migration preserves Phase 5 session metadata', () => {
  const day = '2026-12-23';
  const fresh = createFreshState(DEFAULT_HABITS_CATALOG, day);
  const completed = createFocusRecord({
    durationMinutes: 50,
    breakMinutes: 10,
    intention: 'Build audio synth',
    status: 'completed',
    strictMode: true,
    tabSwitches: 1,
    soundPreset: 'gamma_40hz',
    gapMode: 'skill',
    now: new Date(`${day}T09:00:00`),
  });
  const withSession = applyFocusSessionToState(fresh, completed);
  const updatedSessions = updateFocusResumeNote(withSession.focusSessions, completed.id, 'Next: test fade-out ramp');
  assert.equal(getLastResumeNote(updatedSessions), 'Next: test fade-out ramp');

  const migrated = migrateV1ToV2({ ...withSession, focusSessions: updatedSessions });
  assert.equal(migrated.valid, true);
  const restored = migrated.state?.focusSessions[0];
  assert.equal(restored?.status, 'completed');
  assert.equal(restored?.strictMode, true);
  assert.equal(restored?.tabSwitches, 1);
  assert.equal(restored?.soundPreset, 'gamma_40hz');
  assert.equal(restored?.gapMode, 'skill');
  assert.equal(restored?.resumeNote, 'Next: test fade-out ramp');
});
