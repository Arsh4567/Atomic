import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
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
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    assignedHabitIds: ['T001', 'T003', 'T007', 'T006'],
  };
  const startElo = s0.elo;
  // Seeded starter habits span at least 3 distinct pillars
  const pillarSet = new Set(
    s0.assignedHabitIds.map((id) => DEFAULT_HABITS_CATALOG.find((h) => h.id === id)?.pillar)
  );
  assert.ok(pillarSet.size >= 3);

  // Check T007 (Discipline, evening) and T001 (Body, morning)
  const s1 = toggleMainHabit(s0, 'T007');
  const gain1 = s1.today.completedDeltas['T007'];
  assert.equal(s1.elo, startElo + gain1);

  const s2 = toggleMainHabit(s1, 'T001');
  const gain2 = s2.today.completedDeltas['T001'];
  assert.equal(s2.elo, startElo + gain1 + gain2);

  // Uncheck T007 FIRST (out of order!) must subtract its EXACT stored gain1
  const s3 = toggleMainHabit(s2, 'T007');
  assert.equal(s3.elo, startElo + gain2);
  assert.equal('T007' in s3.today.completedDeltas, false);

  // Uncheck T001 returns exactly to startElo
  const s4 = toggleMainHabit(s3, 'T001');
  assert.equal(s4.elo, startElo);
});

test('random challenge grants flat +3 Elo and NEVER counts as a consistent day', () => {
  let state = { ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'), freezes: 5 };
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

  // Simulate 6 missed days in a row via multi-day gap catchUpMissedDays (Elo v2 rollover)
  const beforeGapElo = state.elo;
  const targetDate = '2026-12-21'; // 6 days after 2026-12-15
  const afterGap = catchUpMissedDays(state, targetDate);
  // First 5 missed days consume 5 Save Shields (keeping streak 14, Elo loss capped at <= 5/day)
  // 6th missed day has 0 shields -> resets streak to 0 and pulls Honor smoothly via EMA (< 100, >= 10)
  assert.equal(afterGap.freezes, 0);
  assert.equal(afterGap.streak, 0);
  assert.ok(afterGap.honor < 100 && afterGap.honor >= 10);
  assert.ok(afterGap.elo <= beforeGapElo && afterGap.elo >= 400);
  assert.equal(afterGap.history.slice(-6).filter((h) => h.outcome === 'freeze').length, 5);
  assert.equal(afterGap.history.slice(-1)[0].outcome, 'missed');

  // Direct v1 processDayRollover still applies the legacy -5 Honor / zero Elo drop contract
  const v1Missed = processDayRollover({ ...state, freezes: 0, honor: 90 });
  assert.equal(v1Missed.streak, 0);
  assert.equal(v1Missed.honor, 85);
  assert.equal(v1Missed.elo, state.elo);
});

test('swapping a completed habit reverses its delta cleanly to prevent farming', () => {
  const s0 = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  const s1 = toggleMainHabit(s0, 'T001');
  assert.ok(s1.elo >= s0.elo);
  const s2 = swapAssignedHabit(s1, 'T001', 'T005');
  assert.equal(s2.elo, s0.elo);
  assert.equal(s2.assignedHabitIds.includes('T005'), true);
  assert.equal(s2.assignedHabitIds.includes('T001'), false);
});

test('Day 0 warmup locks morning habits after 12:00 PM while keeping anytime/evening active', () => {
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    assignedHabitIds: ['T001', 'T003', 'T007', 'T006'],
    isWarmupDay: true,
    simulatedHour: 22, // 10:00 PM
  };

  // T001 is morning -> locked at 22:00, cannot toggle
  const afterLockedTry = toggleMainHabit(s0, 'T001');
  assert.equal(afterLockedTry.elo, s0.elo);
  assert.equal('T001' in afterLockedTry.today.completedDeltas, false);

  // T001 unlocked before noon (hour 9)
  const afterMorningTry = toggleMainHabit(s0, 'T001', 9);
  assert.ok(afterMorningTry.elo > s0.elo);

  // T007 is evening and T003 is anytime -> both unlocked at 22:00
  const afterEvening = toggleMainHabit(s0, 'T007');
  assert.ok(afterEvening.elo > s0.elo);
  const afterAnytime = toggleMainHabit(afterEvening, 'T003');
  assert.ok(afterAnytime.elo > afterEvening.elo);
});

test('Day 0 rollover is strictly zero-penalty with 0 habits and transitions cleanly with 1+ habits', () => {
  const s0 = {
    ...createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    assignedHabitIds: ['T001', 'T003', 'T007', 'T006'],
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
  const withEvening = toggleMainHabit(s0, 'T007');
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

// ============================================================================
// Elo v2: Calibrated Anti-Addiction Engine Tests & 90-Day Archetype Suite
// ============================================================================

import {
  addDays,
  addAssignedHabit,
  applyDailyRolloverV2,
  calculateCompositePerformanceV2,
  calculateDailyScoreV2,
  calculateHonorIntegrityV2,
  createSeededRng,
  ELO_FLOOR_V2,
  evaluateFlowSurge,
  FLOW_SURGE_CHANCE,
  FLOW_SURGE_MULTIPLIER,
  getDailyTarget,
  getDynamicKFactorV2,
  isDateInInnMode,
  MAX_ACTIVE_HABITS,
  MAX_FREEZES,
  MICRO_SUCK_FLAT_ELO_BONUS,
  MIN_HONOR_V2,
  recordMicroSuckResistance,
  recordSlipEvent,
  setInnMode,
  SHIELD_MISSED_DAY_LOSS_CAP,
  updateMicroSuckTracker,
} from './eloEngine';

test('Elo v2: 4-of-6 permission-to-fail threshold and max 6 active habits', () => {
  assert.equal(getDailyTarget(6), 4);
  assert.equal(getDailyTarget(5), 4);
  assert.equal(getDailyTarget(4), 3);
  assert.equal(getDailyTarget(3), 3);
  assert.equal(getDailyTarget(1), 1);
  assert.equal(getDailyTarget(6, 5), 5);
  assert.equal(getDailyTarget(6, 99), 6);

  let s = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  assert.equal(s.assignedHabitIds.length, 4);
  s = addAssignedHabit(s, 'T005');
  s = addAssignedHabit(s, 'T006');
  assert.equal(s.assignedHabitIds.length, MAX_ACTIVE_HABITS);
  // 7th habit rejected
  s = addAssignedHabit(s, 'T008');
  assert.equal(s.assignedHabitIds.length, MAX_ACTIVE_HABITS);
});

test('Elo v2: dynamic K-factor scales cleanly at 1200 and 1600 boundaries', () => {
  assert.equal(getDynamicKFactorV2(400), 28);
  assert.equal(getDynamicKFactorV2(1199.99), 28);
  assert.equal(getDynamicKFactorV2(1200), 22);
  assert.equal(getDynamicKFactorV2(1599.99), 22);
  assert.equal(getDynamicKFactorV2(1600), 16);
  assert.equal(getDynamicKFactorV2(2100), 16);
});

test('Elo v2: composite score caps habits at dailyTarget+1, focus >= 15m, urges max 3', () => {
  // Target=4 -> habit cap=5. Doing 5 vs 6 must yield identical habitScore (0.65)
  const five = calculateCompositePerformanceV2({
    completedHabitCount: 5,
    dailyTarget: 4,
    focusMinutes: 14,
    urgesSurfed: 0,
  });
  const six = calculateCompositePerformanceV2({
    completedHabitCount: 6,
    dailyTarget: 4,
    focusMinutes: 14,
    urgesSurfed: 0,
  });
  assert.equal(five.habitScore, 0.65);
  assert.equal(six.habitScore, 0.65);
  assert.equal(five.didFocus, false);
  assert.equal(five.focusScore, 0);

  // Full composite with 15m focus + 5 urges (capped at 3) = 0.65 + 0.20 + 0.15 = 1.00
  const maxPerf = calculateCompositePerformanceV2({
    completedHabitCount: 6,
    dailyTarget: 4,
    focusMinutes: 25,
    urgesSurfed: 7,
  });
  assert.equal(maxPerf.didFocus, true);
  assert.equal(maxPerf.focusScore, 0.2);
  assert.equal(maxPerf.creditedUrges, 3);
  assert.equal(maxPerf.urgeScore, 0.15);
  assert.equal(maxPerf.compositeScore, 1.0);
});

test('Elo v2: Flow Surge is deterministic, 1.45x on clean positive days, and hits ~22% empirically', () => {
  const triggered = evaluateFlowSurge(true, 10, { rng: () => 0.1 });
  assert.equal(triggered.flowSurgeTriggered, true);
  assert.equal(triggered.multiplier, FLOW_SURGE_MULTIPLIER);
  assert.equal(triggered.surgeBonus, 4.5);

  const missed = evaluateFlowSurge(false, 10, { rng: () => 0.01 });
  assert.equal(missed.flowSurgeTriggered, false);
  assert.equal(missed.surgeBonus, 0);

  const nonPos = evaluateFlowSurge(true, 0, { rng: () => 0.01 });
  assert.equal(nonPos.flowSurgeTriggered, false);

  // Seed determinism
  const a = evaluateFlowSurge(true, 12, { seed: '2026-12-23:4:920' });
  const b = evaluateFlowSurge(true, 12, { seed: '2026-12-23:4:920' });
  assert.deepEqual(a, b);

  // Empirical rate over 2000 seeded draws should be close to 22%
  const rng = createSeededRng(424242);
  let hits = 0;
  const trials = 2000;
  for (let i = 0; i < trials; i++) {
    if (evaluateFlowSurge(true, 10, { rng }).flowSurgeTriggered) hits++;
  }
  const rate = hits / trials;
  assert.ok(
    Math.abs(rate - FLOW_SURGE_CHANCE) < 0.035,
    `Expected Flow Surge rate near ${FLOW_SURGE_CHANCE}, got ${rate}`
  );
});

test('Elo v2: Honest Slip + Positive Cargo vs No Cargo vs Lock Bypass and zero double-counting', () => {
  let s = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  s = { ...s, elo: 900, honor: 80, freezes: 5 };

  // Honest slip WITH positive cargo: -1.5 ELO, 0 Honor
  const withCargo = recordSlipEvent(s, {
    id: 'sl1',
    type: 'honestSlipWithCargo',
    positiveCargo: 'Walked outside 10 minutes instead of doomscrolling',
  });
  assert.equal(withCargo.elo, 898.5);
  assert.equal(withCargo.honor, 80);
  assert.equal(withCargo.today.honestSlipsWithCargo, 1);

  // Honest slip claiming cargo WITHOUT text auto-downgrades to no-cargo (-3.0 ELO, -1.5 Honor)
  const emptyCargo = recordSlipEvent(s, {
    id: 'sl2',
    type: 'honestSlipWithCargo',
    positiveCargo: '   ',
  });
  assert.equal(emptyCargo.elo, 897);
  assert.equal(emptyCargo.honor, 78.5);
  assert.equal(emptyCargo.today.honestSlipsNoCargo, 1);

  // Lock bypass cheat: -5.0 ELO, -4.0 Honor
  const bypass = recordSlipEvent(s, {
    id: 'sl3',
    type: 'lockBypassCheat',
    trigger: 'Late-night tab reopen',
  });
  assert.equal(bypass.elo, 895);
  assert.equal(bypass.honor, 76);
  assert.equal(bypass.today.lockBypasses, 1);

  // Rollover must match direct calculateDailyScoreV2 (no double-counting!)
  const direct = calculateDailyScoreV2({
    date: '2026-12-23',
    prevElo: 900,
    prevHonor: 80,
    prevStreak: 0,
    prevFreezes: 5,
    activeHabitCount: 4,
    completedHabitCount: 0,
    lockBypasses: 1,
    rng: () => 0.99,
  });
  const rolled = applyDailyRolloverV2(bypass, '2026-12-24', { rng: () => 0.99 });
  assert.equal(rolled.elo, direct.eloAfter);
  assert.equal(rolled.honor, direct.nextHonor);
});

test('Elo v2: aMCC Micro-Suck +4 flat bonus and 14-day low-resistance graduation trigger', () => {
  const resWith = calculateDailyScoreV2({
    date: '2026-12-23',
    prevElo: 900,
    prevHonor: 80,
    prevStreak: 3,
    prevFreezes: 5,
    activeHabitCount: 6,
    completedHabitCount: 4,
    microSuckDone: true,
    rng: () => 0.99,
  });
  const resWithout = calculateDailyScoreV2({
    date: '2026-12-23',
    prevElo: 900,
    prevHonor: 80,
    prevStreak: 3,
    prevFreezes: 5,
    activeHabitCount: 6,
    completedHabitCount: 4,
    microSuckDone: false,
    rng: () => 0.99,
  });
  assert.equal(resWith.microSuckBonus, MICRO_SUCK_FLAT_ELO_BONUS);
  assert.equal(Math.round((resWith.eloAfter - resWithout.eloAfter) * 100) / 100, 4);

  let tracker = updateMicroSuckTracker(undefined, 'H002', 1, '2026-12-01');
  assert.equal(tracker.consecutiveLowResistanceDays, 1);
  assert.equal(tracker.graduationPrompted, false);

  // Same-day re-rating is idempotent
  tracker = updateMicroSuckTracker(tracker, 'H002', 1, '2026-12-01');
  assert.equal(tracker.consecutiveLowResistanceDays, 1);

  for (let d = 1; d < 13; d++) {
    tracker = updateMicroSuckTracker(tracker, 'H002', 1, addDays('2026-12-01', d));
    assert.equal(tracker.graduationPrompted, false);
  }
  // 14th consecutive day triggers graduation prompt
  tracker = updateMicroSuckTracker(tracker, 'H002', 1, addDays('2026-12-01', 13));
  assert.equal(tracker.consecutiveLowResistanceDays, 14);
  assert.equal(tracker.graduationPrompted, true);

  // Resistance > 1 resets streak and clears prompt
  tracker = updateMicroSuckTracker(tracker, 'H002', 2, addDays('2026-12-01', 14));
  assert.equal(tracker.consecutiveLowResistanceDays, 0);
  assert.equal(tracker.graduationPrompted, false);

  // State helper updates today flags cleanly
  const s = recordMicroSuckResistance(
    createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23'),
    'H002',
    1
  );
  assert.equal(s.today.microSuckDone, true);
  assert.equal(s.today.microSuckResistance, 1);
});

test('Elo v2: Rest in the Inn protects shields, streak, ELO, and Honor within date bounds', () => {
  const inn = { active: true, startDate: '2026-12-10', endDate: '2026-12-14', reason: 'Flu recovery' };
  assert.equal(isDateInInnMode(inn, '2026-12-09'), false);
  assert.equal(isDateInInnMode(inn, '2026-12-10'), true);
  assert.equal(isDateInInnMode(inn, '2026-12-14'), true);
  assert.equal(isDateInInnMode(inn, '2026-12-15'), false);

  // Full missed day during Inn Mode: 0 habits, lock bypass logged -> immune
  const res = calculateDailyScoreV2({
    date: '2026-12-12',
    prevElo: 1120,
    prevHonor: 88,
    prevStreak: 15,
    prevFreezes: 2,
    activeHabitCount: 6,
    completedHabitCount: 0,
    lockBypasses: 1,
    innMode: inn,
    rng: () => 0.05,
  });
  assert.equal(res.innProtected, true);
  assert.equal(res.outcome, 'inn');
  assert.equal(res.freezeConsumed, false);
  assert.equal(res.nextFreezes, 2);
  assert.equal(res.nextStreak, 15);
  assert.equal(res.eloAfter, 1120);
  assert.equal(res.nextHonor, 88);
  assert.equal(res.flowSurgeTriggered, false);

  // State helper clamps endDate >= startDate
  const s = setInnMode(createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-10'), {
    active: true,
    startDate: '2026-12-12',
    endDate: '2026-12-10',
  });
  assert.equal(s.innMode?.endDate, '2026-12-12');
});

test('Elo v2: Save Shield caps missed-day ELO loss at -5.0', () => {
  // High ELO (1800) with 0 habits -> raw loss is huge (~-15.7), shield must cap baseDelta at -5.0
  const shielded = calculateDailyScoreV2({
    date: '2026-12-23',
    prevElo: 1800,
    prevHonor: 90,
    prevStreak: 10,
    prevFreezes: 1,
    activeHabitCount: 6,
    completedHabitCount: 0,
    rng: () => 0.99,
  });
  assert.equal(shielded.outcome, 'freeze');
  assert.equal(shielded.freezeConsumed, true);
  assert.equal(shielded.nextFreezes, 0);
  assert.equal(shielded.nextStreak, 10);
  assert.equal(shielded.baseDelta, SHIELD_MISSED_DAY_LOSS_CAP);
  assert.equal(shielded.eloAfter, 1795);
});

test('Elo v2: EMA Honor Integrity smooth recovery and floor/ceiling clamping', () => {
  const high = calculateHonorIntegrityV2({
    prevHonor: 50,
    habitRatio: 1,
    didFocus: true,
    urgesSurfed: 2,
    urgesTotal: 2,
    bothSacredBookends: true,
  });
  assert.equal(high.honorTarget, 100);
  assert.equal(high.nextHonor, 55); // 50*0.9 + 100*0.1 = 55

  const floored = calculateHonorIntegrityV2({
    prevHonor: 12,
    habitRatio: 0,
    didFocus: false,
    lockBypasses: 5,
  });
  assert.equal(floored.nextHonor, MIN_HONOR_V2);
});

// Helper to simulate 90 days for any behavioral archetype using a deterministic seeded PRNG
function simulate90Days(
  seed: number,
  dayProfile: (dayIndex: number, rng: () => number) => {
    completedHabitCount: number;
    focusMinutes: number;
    urgesSurfed: number;
    urgesTotal: number;
    bothSacredBookends: boolean;
    microSuckDone: boolean;
    honestSlipsWithCargo: number;
    honestSlipsNoCargo: number;
    lockBypasses: number;
  }
) {
  const rng = createSeededRng(seed);
  let elo = 850;
  let honor = 80;
  let streak = 0;
  let longestStreak = 0;
  let freezes = 3;
  let surgeCount = 0;
  const snapshots: { day: number; elo: number; honor: number; streak: number; freezes: number }[] = [];

  for (let d = 0; d < 90; d++) {
    const p = dayProfile(d, rng);
    const res = calculateDailyScoreV2({
      date: addDays('2026-01-01', d),
      prevElo: elo,
      prevHonor: honor,
      prevStreak: streak,
      prevLongestStreak: longestStreak,
      prevFreezes: freezes,
      activeHabitCount: 6,
      ...p,
      rng,
    });
    assert.ok(res.eloAfter >= ELO_FLOOR_V2, `ELO dipped below 400 on day ${d}: ${res.eloAfter}`);
    assert.ok(res.nextHonor >= MIN_HONOR_V2 && res.nextHonor <= 100, `Honor out of bounds on day ${d}`);
    assert.ok(res.nextFreezes >= 0 && res.nextFreezes <= MAX_FREEZES, `Freezes out of bounds on day ${d}`);

    elo = res.eloAfter;
    honor = res.nextHonor;
    streak = res.nextStreak;
    longestStreak = res.nextLongestStreak;
    freezes = res.nextFreezes;
    if (res.flowSurgeTriggered) surgeCount++;
    snapshots.push({ day: d + 1, elo, honor, streak, freezes });
  }

  return { elo, honor, streak, longestStreak, freezes, surgeCount, snapshots };
}

test('Elo v2 90-day archetype simulations: all 5 archetypes stay calibrated and bounded', () => {
  // 1. Consistent Builder (4-6 habits daily, focus, urges, micro-suck)
  const builder = simulate90Days(101, (_d, rng) => ({
    completedHabitCount: rng() < 0.7 ? 5 : 4,
    focusMinutes: 35,
    urgesSurfed: 2,
    urgesTotal: 2,
    bothSacredBookends: true,
    microSuckDone: true,
    honestSlipsWithCargo: 0,
    honestSlipsNoCargo: 0,
    lockBypasses: 0,
  }));
  assert.ok(builder.elo > 1300, `Consistent Builder should climb strongly, got ${builder.elo}`);
  assert.ok(builder.honor >= 95, `Consistent Builder Honor should converge high, got ${builder.honor}`);
  assert.equal(builder.freezes, 3); // Freezes now come strictly from Moderate/Hard Missions
  assert.equal(builder.streak, 90);
  assert.ok(builder.surgeCount > 5 && builder.surgeCount < 40);

  // 2. Steady Improver (ramps up from 3/6 to 5/6 over 90 days)
  const improver = simulate90Days(202, (d) => ({
    completedHabitCount: d < 30 ? 3 : d < 60 ? 4 : 5,
    focusMinutes: d < 20 ? 10 : 25,
    urgesSurfed: d < 30 ? 1 : 2,
    urgesTotal: 2,
    bothSacredBookends: d >= 30,
    microSuckDone: d >= 45,
    honestSlipsWithCargo: 0,
    honestSlipsNoCargo: 0,
    lockBypasses: 0,
  }));
  assert.ok(improver.elo > 1100, `Steady Improver should grow above start, got ${improver.elo}`);
  assert.ok(improver.honor > 85, `Steady Improver Honor should be strong, got ${improver.honor}`);

  // 3. Honest Struggler (partial habits + honest slips WITH Positive Replacement Cargo)
  const honest = simulate90Days(303, (_d, rng) => ({
    completedHabitCount: rng() < 0.5 ? 3 : 2,
    focusMinutes: rng() < 0.4 ? 20 : 0,
    urgesSurfed: 1,
    urgesTotal: 2,
    bothSacredBookends: false,
    microSuckDone: false,
    honestSlipsWithCargo: rng() < 0.4 ? 1 : 0,
    honestSlipsNoCargo: 0,
    lockBypasses: 0,
  }));

  // 4. Comeback Arc (Days 1-30 rough with bypasses; Days 31-90 disciplined comeback)
  const comeback = simulate90Days(404, (d) =>
    d < 30
      ? {
          completedHabitCount: 1,
          focusMinutes: 0,
          urgesSurfed: 0,
          urgesTotal: 2,
          bothSacredBookends: false,
          microSuckDone: false,
          honestSlipsWithCargo: 0,
          honestSlipsNoCargo: 0,
          lockBypasses: d % 3 === 0 ? 1 : 0,
        }
      : {
          completedHabitCount: 5,
          focusMinutes: 30,
          urgesSurfed: 2,
          urgesTotal: 2,
          bothSacredBookends: true,
          microSuckDone: true,
          honestSlipsWithCargo: 0,
          honestSlipsNoCargo: 0,
          lockBypasses: 0,
        }
  );
  const day30 = comeback.snapshots[29];
  const day90 = comeback.snapshots[89];
  assert.ok(day30.elo < 800, `Comeback Arc should dip in first 30 days, got ${day30.elo}`);
  assert.ok(day90.elo > day30.elo + 350, `Comeback Arc should rebound strongly, got ${day30.elo} -> ${day90.elo}`);
  assert.ok(day90.honor > day30.honor + 25, `Comeback Arc Honor should mean-revert upward, got ${day30.honor} -> ${day90.honor}`);

  // 5. Active Bypasser (frequent lock bypasses + low effort)
  const bypasser = simulate90Days(505, () => ({
    completedHabitCount: 0,
    focusMinutes: 0,
    urgesSurfed: 0,
    urgesTotal: 2,
    bothSacredBookends: false,
    microSuckDone: false,
    honestSlipsWithCargo: 0,
    honestSlipsNoCargo: 0,
    lockBypasses: 1,
  }));
  assert.equal(bypasser.elo, ELO_FLOOR_V2);
  assert.equal(bypasser.honor, MIN_HONOR_V2);
  assert.equal(bypasser.freezes, 0);
  assert.equal(bypasser.streak, 0);

  // Relative ordering invariant: Builder > Improver > Honest Struggler > Active Bypasser
  assert.ok(builder.elo > improver.elo);
  assert.ok(improver.elo > honest.elo);
  assert.ok(honest.elo > bypasser.elo);
  assert.ok(honest.honor > bypasser.honor + 30);
});

test('Elo v2 regressions: clamped floor slip delta, random challenge +3 preservation, and bypassed urges excluded', () => {
  // Clamped floor slip delta must record actual applied delta (0 when already at floor)
  let floorState = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  floorState = { ...floorState, isWarmupDay: false, elo: ELO_FLOOR_V2, honor: MIN_HONOR_V2 };
  floorState = recordSlipEvent(floorState, { id: 'slip-floor', type: 'lockBypassCheat' });
  assert.equal(floorState.elo, ELO_FLOOR_V2);
  assert.equal(floorState.honor, MIN_HONOR_V2);
  assert.equal(floorState.slipLogs?.[0]?.eloDelta, 0);
  assert.equal(floorState.slipLogs?.[0]?.honorDelta, 0);

  // Random challenge bonus (+3) must survive applyDailyRolloverV2
  let baseState = createAutostartDemoState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  baseState = { ...baseState, isWarmupDay: false, elo: 1000, honor: 80, daysElapsed: 10 };
  const rolledWithoutBonus = applyDailyRolloverV2(baseState, '2026-12-24', { rng: () => 0.99 });

  let withBonus = rollRandomChallenge(baseState, () => 0.1);
  withBonus = toggleRandomChallenge(withBonus);
  assert.equal(withBonus.elo, 1003);
  const rolledWithBonus = applyDailyRolloverV2(withBonus, '2026-12-24', { rng: () => 0.99 });
  assert.equal(rolledWithBonus.elo, Number((rolledWithoutBonus.elo + 3).toFixed(2)));

  // Bypassed urges mapped to legacy 'redirected' must NOT be credited as surfed
  const withBypass = {
    ...baseState,
    urgeLogs: [
      {
        id: 'u-b',
        timestamp: '2026-12-23T12:00:00.000Z',
        trigger: 'Bored',
        outcome: 'redirected' as const,
        eventOutcome: 'bypassed' as const,
        durationSeconds: 30,
      },
    ],
  };
  const rolledBypass = applyDailyRolloverV2(withBypass, '2026-12-24', { rng: () => 0.99 });
  assert.equal(rolledBypass.elo, rolledWithoutBonus.elo);
});

