import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import { createAutostartDemoState } from './eloEngine';
import {
  applyUnifiedDailyRollover,
  awardFocusEloV3,
  awardUrgeEloV3,
  calculateUnifiedHabitGain,
  catchUpMissedDaysV3,
  completeHabitV3,
  getRankTier,
  getScheduledHabitsForToday,
  isHabitReadyToLevelUp,
  isHabitScheduledForDate,
  levelUpHabitV3,
  MAX_DAILY_FOCUS_ELO,
  MAX_DAILY_URGE_ELO,
  removeAssignedHabitV3,
  reorderAssignedHabit,
  swapAssignedHabitV3,
  undoHabitV3,
  updateHabitCounterV3,
  updateHabitDefinition,
} from './eloEngineV3';
import type { Habit, UserState } from '../types';

function makeTestState(date = '2026-12-27'): UserState {
  const base = createAutostartDemoState(DEFAULT_HABITS_CATALOG, date);
  return {
    ...base,
    elo: 1000,
    startingElo: 1000,
    isWarmupDay: false,
    daysElapsed: 10,
    honor: 75,
    streak: 3,
    freezes: 1,
    eloLedger: [],
    habitStats: {},
  };
}

test('Unified Elo v3: zero double-counting between intraday completion and midnight rollover', () => {
  let state = makeTestState('2026-12-27');
  const firstHabitId =
    state.assignedHabitIds.find(
      (id) => (state.catalog.find((h) => h.id === id)?.habitElo ?? 0) >= 1000
    ) ?? state.assignedHabitIds[1];

  const completed = completeHabitV3(state, firstHabitId);
  assert.equal(completed.newlyCompleted, true);
  assert.ok(completed.eloGain > 0);
  const eloAfterCompletion = completed.state.elo;
  assert.equal(eloAfterCompletion, Math.round((1000 + completed.eloGain) * 100) / 100);

  // Calling completeHabitV3 again on the same habit is idempotent (no double-counting)
  const repeat = completeHabitV3(completed.state, firstHabitId);
  assert.equal(repeat.newlyCompleted, false);
  assert.equal(repeat.eloGain, 0);
  assert.equal(repeat.state.elo, eloAfterCompletion);

  // Midnight rollover MUST NOT erase or re-add the intraday Elo
  const nextDay = applyUnifiedDailyRollover(completed.state, '2026-12-28');
  assert.equal(nextDay.today.date, '2026-12-28');
  assert.equal(nextDay.elo, eloAfterCompletion);
  assert.equal(nextDay.streak, 4);
  assert.deepEqual(nextDay.today.completedDeltas, {});
});

test('Unified Elo v3: exact reversible undo restores Elo and cleans ledger', () => {
  const state = makeTestState('2026-12-27');
  const firstHabitId =
    state.assignedHabitIds.find(
      (id) => (state.catalog.find((h) => h.id === id)?.habitElo ?? 0) >= 1000
    ) ?? state.assignedHabitIds[1];

  const done = completeHabitV3(state, firstHabitId);
  assert.equal((done.state.eloLedger ?? []).length, 1);
  assert.ok(done.state.elo > 1000);

  const undone = undoHabitV3(done.state, firstHabitId);
  assert.equal(undone.undone, true);
  assert.equal(undone.eloReversed, done.eloGain);
  assert.equal(undone.state.elo, 1000);
  assert.equal(Object.keys(undone.state.today.completedDeltas).length, 0);
  assert.equal((undone.state.eloLedger ?? []).length, 0);
});

test('Unified Elo v3: anti-farming 0 floor for trivial habits far below user Elo', () => {
  // User at 1400 doing a 600-Elo Tiny habit (800 Elo gap > 280 threshold) => 0 gain
  const gain = calculateUnifiedHabitGain(1400, 600, 80, 15, 4);
  assert.equal(gain, 0);

  // User at 1000 doing a 1400-Elo Hard habit => meaningful positive gain
  const hardGain = calculateUnifiedHabitGain(1000, 1400, 80, 15, 4);
  assert.ok(hardGain >= 4);
});

test('Unified Elo v3: counter habits auto-complete at target and auto-undo below target', () => {
  const base = makeTestState('2026-12-27');
  const counterHabit: Habit = {
    id: 'custom-water-cups',
    pillar: 'Body & Energy',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
    name: 'Drink 3 Glasses of Water',
    actionSpec: 'Drink 3 full glasses today.',
    timeNeeded: '3 glasses',
    coreBenefit: 'Hydration',
    fixesProblem: 'Fatigue',
    contextTag: 'Daily',
    timeWindow: 'anytime',
    trackingMode: 'counter',
    targetCount: 3,
    targetUnit: 'glasses',
  };

  let state: UserState = {
    ...base,
    catalog: [...base.catalog, counterHabit],
    assignedHabitIds: [counterHabit.id, ...base.assignedHabitIds.slice(0, 3)],
  };

  const step1 = updateHabitCounterV3(state, counterHabit.id, 1);
  assert.equal(step1.newlyCompleted, false);
  assert.equal(step1.state.today.habitProgress?.[counterHabit.id], 1);
  assert.equal(step1.state.elo, 1000);

  const step2 = updateHabitCounterV3(step1.state, counterHabit.id, 2);
  assert.equal(step2.newlyCompleted, true);
  assert.ok(step2.eloGain > 0);
  assert.equal(step2.state.today.habitProgress?.[counterHabit.id], 3);
  assert.ok(step2.state.elo > 1000);

  // Decrementing below target automatically reverses exact Elo
  const step3 = updateHabitCounterV3(step2.state, counterHabit.id, -1);
  assert.equal(step3.newlyCompleted, false);
  assert.equal(step3.state.today.habitProgress?.[counterHabit.id], 2);
  assert.equal(step3.state.elo, 1000);
});

test('Unified Elo v3: daily Focus and Rewire Elo caps are strictly enforced', () => {
  let state = makeTestState('2026-12-27');

  // Focus cap = 8/day
  const f1 = awardFocusEloV3(state, 60, 'Deep Math'); // +6
  assert.equal(f1.eloGain, 6);
  const f2 = awardFocusEloV3(f1.state, 60, 'Science'); // capped at +2 (remaining)
  assert.equal(f2.eloGain, 2);
  const f3 = awardFocusEloV3(f2.state, 30, 'Extra'); // +0 (at cap)
  assert.equal(f3.eloGain, 0);
  assert.equal(f3.state.today.focusEloAwarded, MAX_DAILY_FOCUS_ELO);

  // Urge cap = 9/day (+3 each)
  let s = f3.state;
  for (let i = 0; i < 4; i++) {
    const u = awardUrgeEloV3(s, 'Boredom');
    s = u.state;
    assert.equal(u.eloGain, i < 3 ? 3 : 0);
  }
  assert.equal(s.today.urgeEloAwarded, MAX_DAILY_URGE_ELO);
});

test('Unified Elo v3: weekday scheduling excludes rest-day habits from today', () => {
  // 2026-12-27 is a Sunday (day 0)
  const weekdayOnlyHabit: Habit = {
    ...DEFAULT_HABITS_CATALOG[0],
    id: 'weekday-only-habit',
    scheduleDays: [1, 2, 3, 4, 5],
  };
  assert.equal(isHabitScheduledForDate(weekdayOnlyHabit, '2026-12-27'), false);
  assert.equal(isHabitScheduledForDate(weekdayOnlyHabit, '2026-12-28'), true);

  const state = makeTestState('2026-12-27');
  const withWeekday: UserState = {
    ...state,
    catalog: [...state.catalog, weekdayOnlyHabit],
    assignedHabitIds: [weekdayOnlyHabit.id, ...state.assignedHabitIds.slice(0, 2)],
  };
  const scheduled = getScheduledHabitsForToday(withWeekday);
  assert.equal(scheduled.some((h) => h.id === weekdayOnlyHabit.id), false);
});

test('Unified Elo v3: Shield caps missed-day decay and preserves streak', () => {
  const state = makeTestState('2026-12-27');
  assert.equal(state.freezes, 1);
  assert.equal(state.streak, 3);

  // Zero habits completed -> rolls over using 1 shield
  const rolled = catchUpMissedDaysV3(state, '2026-12-28');
  assert.equal(rolled.freezes, 0);
  assert.equal(rolled.streak, 3); // preserved by shield
  assert.ok(rolled.elo >= 995 && rolled.elo <= 1000);
});

test('Unified Elo v3: level-up, reorder, edit definition, and rank tiers', () => {
  const state = makeTestState('2026-12-27');
  const firstId = state.assignedHabitIds[0];
  const secondId = state.assignedHabitIds[1];

  // Reorder
  const moved = reorderAssignedHabit(state, firstId, 'down');
  assert.equal(moved.assignedHabitIds[0], secondId);
  assert.equal(moved.assignedHabitIds[1], firstId);

  // Update definition
  const edited = updateHabitDefinition(moved, firstId, {
    name: 'Upgraded Morning Drill',
    tier: 2,
    tierLabel: 'Standard',
    habitElo: 1000,
  });
  const editedHabit = edited.catalog.find((h) => h.id === firstId)!;
  assert.equal(editedHabit.name, 'Upgraded Morning Drill');
  assert.equal(editedHabit.tier, 2);

  // Mastery ready check & level-up
  const ready = isHabitReadyToLevelUp(editedHabit, {
    currentStreak: 12,
    bestStreak: 12,
    totalCompletions: 12,
    lastCompletedDate: '2026-12-27',
    recent14: Array(14).fill(1),
    masteryPct: 100,
  });
  assert.equal(ready, true);

  const promoted = levelUpHabitV3(edited, firstId);
  const promotedHabit = promoted.catalog.find((h) => h.id === firstId)!;
  assert.equal(promotedHabit.tier, 3);
  assert.equal(promotedHabit.habitElo, 1400);
  assert.equal(promotedHabit.tierLabel, 'Hard');

  // Rank tiers
  assert.equal(getRankTier(950).title, 'Rising');
  assert.equal(getRankTier(1100).title, 'Steady');
  assert.equal(getRankTier(1400).title, 'Sharp');
  assert.equal(getRankTier(1650).title, 'Master');
  assert.equal(getRankTier(1950).title, 'Grandmaster');
});

test('Unified Elo v3: direct undo on counter habit steps counter below target & restores bestStreak', () => {
  const base = makeTestState('2026-12-27');
  const counterHabit: Habit = {
    ...DEFAULT_HABITS_CATALOG[0],
    id: 'direct-undo-counter',
    trackingMode: 'counter',
    targetCount: 5,
    targetUnit: 'reps',
  };
  const state: UserState = {
    ...base,
    catalog: [...base.catalog, counterHabit],
    assignedHabitIds: [counterHabit.id, ...base.assignedHabitIds.slice(0, 2)],
  };

  const done = updateHabitCounterV3(state, counterHabit.id, 5);
  assert.equal(done.newlyCompleted, true);
  assert.equal(done.state.habitStats?.[counterHabit.id]?.bestStreak, 1);

  const undone = undoHabitV3(done.state, counterHabit.id);
  assert.equal(undone.undone, true);
  assert.equal(undone.state.today.habitProgress?.[counterHabit.id], 4);
  assert.equal(undone.state.habitStats?.[counterHabit.id]?.bestStreak, 0);
});

test('Unified Elo v3: removeAssignedHabitV3 and swapAssignedHabitV3 clean up Elo ledger', () => {
  const state = makeTestState('2026-12-27');
  const firstId = state.assignedHabitIds[0];
  const unusedHabit = state.catalog.find((h) => !state.assignedHabitIds.includes(h.id))!;

  const done = completeHabitV3(state, firstId);
  assert.equal((done.state.eloLedger ?? []).length, 1);

  const swapped = swapAssignedHabitV3(done.state, firstId, unusedHabit.id);
  assert.equal(swapped.elo, 1000);
  assert.equal((swapped.eloLedger ?? []).length, 0);
  assert.equal(swapped.assignedHabitIds.includes(unusedHabit.id), true);

  const done2 = completeHabitV3(swapped, unusedHabit.id);
  const removed = removeAssignedHabitV3(done2.state, unusedHabit.id);
  assert.equal(removed.elo, 1000);
  assert.equal((removed.eloLedger ?? []).length, 0);
  assert.equal(removed.assignedHabitIds.includes(unusedHabit.id), false);
});
