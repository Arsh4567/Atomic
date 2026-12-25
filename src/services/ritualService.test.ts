import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import { addDays, createFreshState } from '../engine/eloEngine';
import {
  addFailureResumeEntry,
  addShipLogEntry,
  calculateProducerConsumerRatio,
  completeMorningRitual,
  completeShutdownRitual,
  evaluateOverworkGuardrail,
  IGNITION_DURATION_SECONDS,
  isProofShareUnlocked,
  nextIgnitionState,
  searchFailureResumes,
  toggleSacredBookend,
} from './ritualService';
import { exportUserStateJson, importUserStateJson } from './storage';
import type { ShipLogEntry } from '../types';

test('Overwork Guardrail warns when planned deep work exceeds 4.5h or available hours', () => {
  const safe = evaluateOverworkGuardrail(
    [
      { id: '1', title: 'Draft outline', estimatedMinutes: 60 },
      { id: '2', title: 'Code tests', estimatedMinutes: 90 },
    ],
    4
  );
  assert.equal(safe.isOverworked, false);
  assert.equal(safe.warning, null);

  const overCap = evaluateOverworkGuardrail(
    [
      { id: '1', title: 'Deep block A', estimatedMinutes: 150 },
      { id: '2', title: 'Deep block B', estimatedMinutes: 150 },
    ],
    6
  );
  assert.equal(overCap.exceedsCap, true);
  assert.equal(overCap.isOverworked, true);
  assert.ok(overCap.warning && overCap.warning.includes('4.5h'));

  const overAvailable = evaluateOverworkGuardrail(
    [{ id: '1', title: 'Deep sprint', estimatedMinutes: 150 }],
    2
  );
  assert.equal(overAvailable.exceedsAvailable, true);
  assert.equal(overAvailable.exceedsCap, false);
  assert.ok(overAvailable.warning && overAvailable.warning.includes('2h'));
});

test('7-day Proof-Gated Share unlocks strictly after 7 consecutive shipped days', () => {
  const today = '2026-12-23';
  const logs: ShipLogEntry[] = [];
  for (let i = 0; i < 6; i++) {
    logs.push({
      id: `s-${i}`,
      date: addDays(today, -i),
      timestamp: `${addDays(today, -i)}T18:00:00Z`,
      summary: `Day ${i}`,
      category: 'Craft',
    });
  }

  const locked = isProofShareUnlocked(logs, today);
  assert.equal(locked.unlocked, false);
  assert.equal(locked.streakDays, 6);
  assert.equal(locked.remainingDays, 1);

  logs.push({
    id: 's-6',
    date: addDays(today, -6),
    timestamp: `${addDays(today, -6)}T18:00:00Z`,
    summary: 'Day 6',
    category: 'Work/Study',
  });

  const unlocked = isProofShareUnlocked(logs, today);
  assert.equal(unlocked.unlocked, true);
  assert.equal(unlocked.streakDays, 7);
  assert.equal(unlocked.remainingDays, 0);

  // Gap breaks streak cleanly
  const withGap = logs.filter((l) => l.date !== addDays(today, -2));
  assert.equal(isProofShareUnlocked(withGap, today).unlocked, false);
  assert.equal(isProofShareUnlocked(withGap, today).streakDays, 2);
});

test('30-second Ignition state transitions cleanly from idle -> running -> complete -> reset', () => {
  const started = nextIgnitionState('idle', 'start', 0);
  assert.deepEqual(started, { phase: 'running', secondsLeft: IGNITION_DURATION_SECONDS });

  const ticked = nextIgnitionState('running', 'tick', 30);
  assert.deepEqual(ticked, { phase: 'running', secondsLeft: 29 });

  const finished = nextIgnitionState('running', 'tick', 1);
  assert.deepEqual(finished, { phase: 'complete', secondsLeft: 0 });

  const reset = nextIgnitionState('complete', 'reset', 0);
  assert.deepEqual(reset, { phase: 'idle', secondsLeft: IGNITION_DURATION_SECONDS });
});

test('Producer vs Consumer ratio computes balanced percentages safely', () => {
  const r = calculateProducerConsumerRatio({
    focusMinutes: 90,
    habitCreationMinutes: 30,
    consumerMinutes: 40,
  });
  assert.equal(r.producerMinutes, 120);
  assert.equal(r.producerPct, 75);
  assert.equal(r.consumerPct, 25);

  const empty = calculateProducerConsumerRatio({
    focusMinutes: 0,
    habitCreationMinutes: 0,
    consumerMinutes: 0,
  });
  assert.equal(empty.producerPct, 50);
});

test('Sacred Bookends, Morning/Shutdown rituals, Ship Log, and Failure Resume persist via JSON export/import', () => {
  const today = '2026-12-23';
  let state = createFreshState(DEFAULT_HABITS_CATALOG, today);
  state = toggleSacredBookend(state, 'morning');
  state = toggleSacredBookend(state, 'evening');
  assert.equal(state.today.sacredMorningDone, true);
  assert.equal(state.today.sacredEveningDone, true);

  state = completeMorningRitual(state, {
    priorities: [{ id: 'p1', title: 'Write chapter 2', estimatedMinutes: 90 }],
    microSuckHabitId: state.assignedHabitIds[0] ?? null,
    availableHours: 4,
  });
  assert.equal(state.dailyRhythms?.dailyRituals[today]?.morningCompleted, true);
  assert.equal(state.microSuckTracker?.habitId, state.assignedHabitIds[0] ?? null);

  state = addShipLogEntry(state, { summary: 'Published Phase 6 tests', category: 'Craft' });
  state = addFailureResumeEntry(state, {
    trigger: 'Late night boredom',
    loophole: 'Phone left beside pillow',
    ruleUpgrade: 'Charge phone in living room after 10 PM',
  });
  assert.equal(searchFailureResumes(state.dailyRhythms?.failureResumes ?? [], 'pillow').length, 1);

  state = completeShutdownRitual(state, { tomorrowInbox: 'Review PR #12' });
  assert.equal(state.circadian.shutdownDuskDate, today);
  assert.equal(state.dailyRhythms?.dailyRituals[today]?.shutdownCompleted, true);

  // Round-trip via JSON backup / Google Drive serialization format
  const exported = exportUserStateJson(state);
  const imported = importUserStateJson(exported);
  assert.equal(imported.valid, true);
  assert.equal(imported.state?.today.sacredMorningDone, true);
  assert.equal(imported.state?.today.sacredEveningDone, true);
  assert.equal(imported.state?.circadian.shutdownDuskDate, today);
  assert.equal(imported.state?.dailyRhythms?.shipLogs[0]?.summary, 'Published Phase 6 tests');
  assert.equal(imported.state?.dailyRhythms?.failureResumes[0]?.ruleUpgrade, 'Charge phone in living room after 10 PM');
  assert.equal(imported.state?.dailyRhythms?.dailyRituals[today]?.tomorrowInbox, 'Review PR #12');
});

test('switching microSuckHabitId in completeMorningRitual resets streak and graduation state', () => {
  const today = '2026-12-23';
  let state = createFreshState(DEFAULT_HABITS_CATALOG, today);
  state = {
    ...state,
    microSuckTracker: {
      habitId: 'H001',
      consecutiveLowResistanceDays: 10,
      lastRatedDate: '2026-12-22',
      lastResistance: 1,
      graduationPrompted: false,
    },
  };
  state = completeMorningRitual(state, {
    priorities: [],
    microSuckHabitId: 'H002',
    availableHours: 3,
  });
  assert.equal(state.microSuckTracker?.habitId, 'H002');
  assert.equal(state.microSuckTracker?.consecutiveLowResistanceDays, 0);
  assert.equal(state.microSuckTracker?.lastRatedDate, null);
  assert.equal(state.microSuckTracker?.lastResistance, null);
  assert.equal(state.microSuckTracker?.graduationPrompted, false);
});
