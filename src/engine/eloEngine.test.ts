import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import {
  calculateExpectedScore,
  calculateHabitEloGain,
  catchUpMissedDays,
  createAutostartDemoState,
  formatEloDisplay,
  getKFactor,
  isProvisional,
  isTodayConsistent,
  processDayRollover,
  rollRandomChallenge,
  swapAssignedHabit,
  toggleMainHabit,
  toggleRandomChallenge,
} from './eloEngine';

test('pure Elo expected score and zero-floor gain math', () => {
  // Equal Elo => E = 0.5 => K=32 gives 16
  assert.equal(calculateExpectedScore(1000, 1000), 0.5);
  assert.equal(calculateHabitEloGain(1000, 1000, 32), 16);

  // Much higher user rating vs Tier 1 (600) MUST return +0 (NO +1 floor!)
  // At 1400 vs 600, diff = -800, E = 1/(1+10^-2) = 0.990099..., 10*(1-E) = 0.099 -> rounds to 0
  assert.equal(calculateHabitEloGain(1400, 600, 10), 0);
  // Even at K=22: 1450 vs 600 => diff=-850, E=0.9925, 22*(1-E)=0.16 -> rounds to 0
  assert.equal(calculateHabitEloGain(1450, 600, 22), 0);
  // At K=32: 1600 vs 600 => diff=-1000, E=0.9968, 32*(1-E)=0.10 -> rounds to 0
  assert.equal(calculateHabitEloGain(1600, 600, 32), 0);
});

test('provisional 7 days locks K=32 and ? display, Day 8 switches to Honor K table', () => {
  for (let d = 0; d < 7; d++) {
    assert.equal(isProvisional(d), true);
    assert.equal(getKFactor(50, d), 32);
    assert.equal(formatEloDisplay(850, d), '850?');
  }

  assert.equal(isProvisional(7), false);
  assert.equal(formatEloDisplay(850, 7), '850');

  assert.equal(getKFactor(100, 7), 22);
  assert.equal(getKFactor(90, 7), 22);
  assert.equal(getKFactor(89, 7), 20);
  assert.equal(getKFactor(80, 7), 20);
  assert.equal(getKFactor(79, 7), 15);
  assert.equal(getKFactor(60, 7), 15);
  assert.equal(getKFactor(59, 7), 10);
  assert.equal(getKFactor(0, 7), 10);
});

test('checking and unchecking a habit reverses exact stored Elo delta', () => {
  const s0 = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  const startElo = s0.elo;
  // Check H006 (Tier 2 = 1000) and H001 (Tier 1 = 600)
  const s1 = toggleMainHabit(s0, 'H006');
  const gain1 = s1.today.completedDeltas['H006'];
  assert.equal(s1.elo, startElo + gain1);

  const s2 = toggleMainHabit(s1, 'H001');
  const gain2 = s2.today.completedDeltas['H001'];
  assert.equal(s2.elo, startElo + gain1 + gain2);

  // Uncheck H006 FIRST (out of order!) must subtract its EXACT stored gain1
  const s3 = toggleMainHabit(s2, 'H006');
  assert.equal(s3.elo, startElo + gain2);
  assert.equal('H006' in s3.today.completedDeltas, false);

  // Uncheck H001 returns exactly to startElo
  const s4 = toggleMainHabit(s3, 'H001');
  assert.equal(s4.elo, startElo);
});

test('random challenge grants flat +3 Elo and NEVER counts as a consistent day', () => {
  let state = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  state = rollRandomChallenge(state, () => 0.1);
  assert.ok(state.today.randomChallengeHabitId);
  assert.equal(state.assignedHabitIds.includes(state.today.randomChallengeHabitId!), false);

  const eloBefore = state.elo;
  state = toggleRandomChallenge(state);
  assert.equal(state.elo, eloBefore + 3);
  assert.equal(state.today.randomChallengeCompleted, true);
  assert.equal(isTodayConsistent(state), false);

  // Rollover with ONLY random challenge done MUST spend a freeze (treat day as missed)
  const afterRollover = processDayRollover(state, '2026-12-24');
  assert.equal(afterRollover.freezes, 4);
  assert.equal(afterRollover.history[0].outcome, 'freeze');
  assert.equal(afterRollover.history[0].randomChallengeCompletedId, state.today.randomChallengeHabitId);
  assert.equal(afterRollover.elo, eloBefore + 3); // Keep bonus Elo, never drop Elo on missed day
});

test('7-day streak awards +1 Freeze capped strictly at 5, missed day with 0 freezes resets streak and drops Honor -5', () => {
  let state = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-01');
  // Start with 3 freezes so 7-day reward increases to 4 (and doesn't hit cap immediately)
  state = { ...state, freezes: 3, honor: 90, streak: 0 };

  for (let i = 0; i < 7; i++) {
    state = toggleMainHabit(state, state.assignedHabitIds[0]);
    state = processDayRollover(state);
  }
  assert.equal(state.streak, 7);
  assert.equal(state.freezes, 4);
  assert.equal(state.honor, 100); // 90 + 14 capped at 100
  assert.equal(state.daysElapsed, 7);
  assert.equal(isProvisional(state.daysElapsed), false);
  assert.equal(state.history[6].freezeAwarded, true);

  // Earn another 7-day reward when already at 5 freezes -> must stay capped at 5
  state = { ...state, freezes: 5 };
  for (let i = 0; i < 7; i++) {
    state = toggleMainHabit(state, state.assignedHabitIds[0]);
    state = processDayRollover(state);
  }
  assert.equal(state.streak, 14);
  assert.equal(state.freezes, 5);
  assert.equal(state.history[13].freezeAwarded, false);

  // Simulate 6 missed days in a row via multi-day gap catchUpMissedDays
  const beforeGapElo = state.elo;
  const targetDate = '2026-12-21'; // 6 days after 2026-12-15
  const afterGap = catchUpMissedDays(state, targetDate);
  // First 5 missed days spend 5 freezes (keeping streak 14 and honor 100)
  // 6th missed day has 0 freezes -> resets streak to 0 and drops honor by -5 (to 95)
  assert.equal(afterGap.freezes, 0);
  assert.equal(afterGap.streak, 0);
  assert.equal(afterGap.honor, 95);
  assert.equal(afterGap.elo, beforeGapElo); // Never drop Elo on missed day
  assert.equal(afterGap.history.slice(-6).filter((h) => h.outcome === 'freeze').length, 5);
  assert.equal(afterGap.history.slice(-1)[0].outcome, 'missed');
});

test('swapping a completed habit reverses its delta cleanly to prevent farming', () => {
  const s0 = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  const s1 = toggleMainHabit(s0, 'H001');
  assert.ok(s1.elo >= s0.elo);
  const s2 = swapAssignedHabit(s1, 'H001', 'H003');
  assert.equal(s2.elo, s0.elo);
  assert.equal(s2.assignedHabitIds.includes('H003'), true);
  assert.equal(s2.assignedHabitIds.includes('H001'), false);
});

test('Day 0 warmup locks morning habits after 12:00 PM while keeping anytime/evening active', () => {
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    isWarmupDay: true,
    simulatedHour: 22, // 10:00 PM
  };

  // H001 is morning -> locked at 22:00, cannot toggle
  const afterLockedTry = toggleMainHabit(s0, 'H001');
  assert.equal(afterLockedTry.elo, s0.elo);
  assert.equal('H001' in afterLockedTry.today.completedDeltas, false);

  // H001 unlocked before noon (hour 9)
  const afterMorningTry = toggleMainHabit(s0, 'H001', 9);
  assert.ok(afterMorningTry.elo > s0.elo);

  // H010 is evening and H022 is anytime -> both unlocked at 22:00
  const afterEvening = toggleMainHabit(s0, 'H010');
  assert.ok(afterEvening.elo > s0.elo);
  const afterAnytime = toggleMainHabit(afterEvening, 'H022');
  assert.ok(afterAnytime.elo > afterEvening.elo);
});

test('Day 0 rollover is strictly zero-penalty with 0 habits and transitions cleanly with 1+ habits', () => {
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    isWarmupDay: true,
    simulatedHour: 22,
    freezes: 5,
    honor: 100,
    streak: 0,
    daysElapsed: 0,
  };

  // Case A: 0 habits completed on Day 0 -> zero penalty, freezes stay 5, honor 100, streak 0, daysElapsed 0
  const missedWarmup = processDayRollover(s0, '2026-12-24');
  assert.equal(missedWarmup.isWarmupDay, false);
  assert.equal(missedWarmup.simulatedHour, null);
  assert.equal(missedWarmup.freezes, 5);
  assert.equal(missedWarmup.honor, 100);
  assert.equal(missedWarmup.streak, 0);
  assert.equal(missedWarmup.daysElapsed, 0);
  assert.equal(missedWarmup.history[0].outcome, 'warmup');

  // Case B: 1 habit completed on Day 0 -> streak 1, honor 100, daysElapsed 1, isWarmupDay false
  const withEvening = toggleMainHabit(s0, 'H010');
  const activeWarmup = processDayRollover(withEvening, '2026-12-24');
  assert.equal(activeWarmup.isWarmupDay, false);
  assert.equal(activeWarmup.simulatedHour, null);
  assert.equal(activeWarmup.streak, 1);
  assert.equal(activeWarmup.honor, 100);
  assert.equal(activeWarmup.freezes, 5);
  assert.equal(activeWarmup.daysElapsed, 1);
  assert.equal(activeWarmup.history[0].outcome, 'consistent');
});

test('multi-day gap starting on Day 0 warmup spares Day 0 then consumes Freeze on Day 1+', () => {
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    isWarmupDay: true,
    freezes: 5,
    honor: 100,
    streak: 0,
    daysElapsed: 0,
  };

  // Jump 3 days forward (Day 0 warmup + Day 1 missed + Day 2 missed)
  const afterGap = catchUpMissedDays(s0, '2026-12-26');
  assert.equal(afterGap.isWarmupDay, false);
  assert.equal(afterGap.history.length, 3);
  assert.equal(afterGap.history[0].outcome, 'warmup');
  assert.equal(afterGap.history[1].outcome, 'freeze');
  assert.equal(afterGap.history[2].outcome, 'freeze');
  assert.equal(afterGap.freezes, 3);
  assert.equal(afterGap.daysElapsed, 2);
});

