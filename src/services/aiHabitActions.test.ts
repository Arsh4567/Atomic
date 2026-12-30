import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState } from '../engine/eloEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';
import {
  applyHabitActions,
  buildCompactAssignedHabits,
  restoreHabitUndoSnapshot,
  selectLibraryMatches,
} from './aiHabitActions';

function makeState(count = 4) {
  const state = createFreshState(SAMPLE_TEST_HABITS, '2026-12-27');
  state.assignedHabitIds = SAMPLE_TEST_HABITS.slice(0, count).map((h) => h.id);
  return state;
}

test('aiHabitActions adds a custom habit and supports Undo snapshot restore', () => {
  const state = makeState(4);
  const res = applyHabitActions(
    state,
    [{ type: 'add', name: 'Read 15 pages', minutes: 15, timeWindow: 'evening' }],
    'member'
  );

  assert.equal(res.mutated, true);
  assert.equal(res.nextState.assignedHabitIds.length, 5);
  assert.ok(res.nextState.catalog.some((h) => h.name === 'Read 15 pages' && h.durationSeconds === 900));
  assert.equal(res.badges[0]?.kind, 'added');
  assert.ok(res.undoSnapshot);

  const undone = restoreHabitUndoSnapshot(res.nextState, res.undoSnapshot!);
  assert.equal(undone.assignedHabitIds.length, 4);
  assert.equal(undone.catalog.length, state.catalog.length);
});

test('aiHabitActions edits habit name and duration by fuzzy targetName', () => {
  const state = makeState(4);
  const first = SAMPLE_TEST_HABITS[0];
  const res = applyHabitActions(
    state,
    [{ type: 'edit', targetName: first.name.split(' ')[0], name: 'Drink 500ml Water', minutes: 5 }],
    'member'
  );

  assert.equal(res.mutated, true);
  const updated = res.nextState.catalog.find((h) => h.id === first.id);
  assert.equal(updated?.name, 'Drink 500ml Water');
  assert.equal(updated?.timeNeeded, '5 min');
  assert.equal(updated?.durationSeconds, 300);
  assert.equal(res.badges[0]?.kind, 'edited');
});

test('aiHabitActions deletes above min 3, enforces min 3 floor, and respects guest cap', () => {
  const state4 = makeState(4);
  const deleted = applyHabitActions(
    state4,
    [{ type: 'delete', habitId: SAMPLE_TEST_HABITS[3].id }],
    'member'
  );
  assert.equal(deleted.mutated, true);
  assert.equal(deleted.nextState.assignedHabitIds.length, 3);
  assert.equal(deleted.badges[0]?.kind, 'deleted');

  const blockedDelete = applyHabitActions(
    deleted.nextState,
    [{ type: 'delete', habitId: SAMPLE_TEST_HABITS[0].id }],
    'member'
  );
  assert.equal(blockedDelete.mutated, false);
  assert.equal(blockedDelete.skippedReasons.length, 1);

  const blockedGuestAdd = applyHabitActions(
    deleted.nextState,
    [{ type: 'add', name: 'Cold Shower', minutes: 3 }],
    'guest'
  );
  assert.equal(blockedGuestAdd.mutated, false);
  assert.equal(blockedGuestAdd.badges[0]?.kind, 'skipped');
});

test('aiHabitActions swaps habits and builds compact assigned + library matches', () => {
  const state = makeState(4);
  const libMatches = selectLibraryMatches(
    state.catalog,
    state.assignedHabitIds,
    'can you add a study habit?',
    4
  );
  assert.ok(libMatches.length <= 4);
  assert.deepEqual(
    selectLibraryMatches(state.catalog, state.assignedHabitIds, 'thanks bro!'),
    []
  );

  const compact = buildCompactAssignedHabits(state);
  assert.equal(compact.length, 4);
  assert.equal(compact[0].id, SAMPLE_TEST_HABITS[0].id);

  const swapped = applyHabitActions(
    state,
    [{ type: 'swap', habitId: SAMPLE_TEST_HABITS[0].id, newHabitId: SAMPLE_TEST_HABITS[5].id }],
    'member'
  );
  assert.equal(swapped.mutated, true);
  assert.ok(swapped.nextState.assignedHabitIds.includes(SAMPLE_TEST_HABITS[5].id));
  assert.ok(!swapped.nextState.assignedHabitIds.includes(SAMPLE_TEST_HABITS[0].id));
});

test('Undo takes back only what the AI changed', () => {
  const state = makeState(4);
  const res = applyHabitActions(state, [{ type: 'add', name: 'Read 15 pages', minutes: 15 }], 'member');
  // The user then adds a habit and earns Elo before pressing Undo
  const mine = SAMPLE_TEST_HABITS[5].id;
  const later = {
    ...res.nextState,
    elo: res.nextState.elo + 12,
    assignedHabitIds: [...res.nextState.assignedHabitIds, mine],
  };
  const undone = restoreHabitUndoSnapshot(later, res.undoSnapshot!);
  assert.ok(undone.assignedHabitIds.includes(mine));
  assert.equal(undone.assignedHabitIds.length, 5);
  assert.equal(undone.elo, later.elo);
  assert.ok(!undone.catalog.some((h) => h.name === 'Read 15 pages'));
});

test('Comeback generate_roadmap creates a QuitPlan with care notes and supports Undo', () => {
  const state = makeState(4);
  const res = applyHabitActions(
    state,
    [
      {
        type: 'generate_roadmap',
        targetId: 'alcohol',
        rule: 'Zero alcohol today.',
        why: 'Clearer mornings and energy.',
        triggers: ['Friday nights', 'Stress'],
        swap: 'Sparkling water with lime',
        minutesPerDay: 90,
        moneyPerDay: 12,
        currency: '$',
      },
      { type: 'add', name: 'Evening walk', minutes: 10, timeWindow: 'evening' },
    ],
    'member'
  );

  assert.equal(res.mutated, true);
  assert.equal(res.nextState.quitPlans?.length, 1);
  assert.equal(res.nextState.quitPlans?.[0].targetId, 'alcohol');
  assert.equal(res.nextState.quitPlans?.[0].rule, 'Zero alcohol today.');
  assert.ok(res.roadmapPreview);
  assert.equal(res.roadmapPreview?.careNote?.level, 'doctor');
  assert.ok(res.badges.some((b) => b.kind === 'roadmap'));
  assert.ok(res.badges.some((b) => b.kind === 'added'));
  assert.equal(res.undoSnapshot?.roadmapChanged, true);

  const undone = restoreHabitUndoSnapshot(res.nextState, res.undoSnapshot!);
  assert.equal(undone.quitPlans?.length ?? 0, 0);
  assert.equal(undone.assignedHabitIds.length, 4);
});

