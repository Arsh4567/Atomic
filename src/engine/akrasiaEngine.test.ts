import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addAkrasiaRule,
  AKRASIA_DELAY_MS,
  applyMatureAkrasiaChanges,
  cancelPendingChange,
  createEmptyAkrasiaState,
  getAkrasiaCountdown,
  isRuleStrengthening,
  lockAkrasiaRule,
  requestRuleChange,
  requestRuleDelete,
} from './akrasiaEngine';

const T0 = Date.parse('2026-12-23T10:00:00.000Z');

test('adds rules with sensible stricterDirection defaults', () => {
  let state = createEmptyAkrasiaState();
  const r1 = addAkrasiaRule(
    state,
    { id: 'screen', type: 'screen_time_budget', label: 'Daily screen cap', value: 60, locked: true },
    T0
  );
  assert.equal(r1.status, 'applied_immediately');
  state = r1.state;

  const r2 = addAkrasiaRule(
    state,
    { id: 'focus', type: 'min_focus_sprint', label: 'Minimum focus sprint', value: 25, locked: true },
    T0
  );
  state = r2.state;

  const r3 = addAkrasiaRule(
    state,
    { id: 'pact', type: 'commitment_contract', label: 'No late-night feeds', value: 1, locked: true },
    T0
  );
  state = r3.state;

  assert.equal(state.rules.length, 3);
  assert.equal(isRuleStrengthening(state.rules[0], 45), true); // lower screen cap = stricter
  assert.equal(isRuleStrengthening(state.rules[0], 90), false); // higher screen cap = weaker
  assert.equal(isRuleStrengthening(state.rules[1], 40), true); // higher focus min = stricter
  assert.equal(isRuleStrengthening(state.rules[1], 15), false); // lower focus min = weaker
  assert.equal(isRuleStrengthening(state.rules[2], 0), false); // turning off contract = weaker
});

test('strengthening a locked rule applies immediately and clears queued weakening', () => {
  let state = createEmptyAkrasiaState();
  state = addAkrasiaRule(
    state,
    { id: 'screen', type: 'screen_time_budget', label: 'Daily screen cap', value: 60, locked: true },
    T0
  ).state;

  // Weak-moment relaxation: 60 -> 120 must queue for 7 days
  const weaken = requestRuleChange(state, 'screen', 120, T0, 'Just tonight');
  assert.equal(weaken.status, 'queued_7_days');
  assert.ok(weaken.pendingChange);
  assert.equal(Date.parse(weaken.pendingChange.effectiveAt), T0 + AKRASIA_DELAY_MS);
  // Active rule value stays 60
  assert.equal(weaken.state.rules[0].value, 60);
  assert.equal(weaken.state.pendingQueue.length, 1);

  // Strengthening: 60 -> 45 applies immediately AND clears the queued weakening
  const strengthen = requestRuleChange(weaken.state, 'screen', 45, T0 + 3_600_000);
  assert.equal(strengthen.status, 'applied_immediately');
  assert.equal(strengthen.state.rules[0].value, 45);
  assert.equal(strengthen.state.pendingQueue.length, 0);
});

test('weakening or deleting a locked rule waits exactly 7 days; unlocked applies immediately', () => {
  let state = createEmptyAkrasiaState();
  state = addAkrasiaRule(
    state,
    { id: 'bedtime', type: 'bedtime_curfew', label: 'Bedtime curfew', value: 22.5, locked: true },
    T0
  ).state;
  state = addAkrasiaRule(
    state,
    { id: 'draft', type: 'min_focus_sprint', label: 'Draft focus rule', value: 20, locked: false },
    T0
  ).state;

  // Unlocked rule can be changed and deleted immediately
  const unlockedChange = requestRuleChange(state, 'draft', 10, T0);
  assert.equal(unlockedChange.status, 'applied_immediately');
  assert.equal(unlockedChange.state.rules.find((r) => r.id === 'draft')?.value, 10);

  // Locking draft prevents immediate deletion
  const lockedDraft = lockAkrasiaRule(unlockedChange.state, 'draft', T0);
  assert.equal(lockedDraft.status, 'applied_immediately');
  const delLocked = requestRuleDelete(lockedDraft.state, 'draft', T0);
  assert.equal(delLocked.status, 'queued_7_days');
  assert.equal(delLocked.state.rules.some((r) => r.id === 'draft'), true);

  // Before 7 days (6d 23h 59m elapsed): NOT applied
  const justBefore = applyMatureAkrasiaChanges(delLocked.state, T0 + AKRASIA_DELAY_MS - 60_000);
  assert.equal(justBefore.appliedCount, 0);
  assert.equal(justBefore.state.rules.some((r) => r.id === 'draft'), true);

  // At exact 7 days: applied cleanly and removed from queue
  const atSevenDays = applyMatureAkrasiaChanges(delLocked.state, T0 + AKRASIA_DELAY_MS);
  assert.equal(atSevenDays.appliedCount, 1);
  assert.equal(atSevenDays.state.rules.some((r) => r.id === 'draft'), false);
  assert.equal(atSevenDays.state.pendingQueue.length, 0);

  // Re-running is idempotent
  const rerun = applyMatureAkrasiaChanges(atSevenDays.state, T0 + AKRASIA_DELAY_MS + 10_000);
  assert.equal(rerun.appliedCount, 0);
});

test('cancelling a pending change and countdown badge labels work accurately', () => {
  let state = createEmptyAkrasiaState();
  state = addAkrasiaRule(
    state,
    { id: 'focus', type: 'min_focus_sprint', label: 'Min focus', value: 30, locked: true },
    T0
  ).state;

  const queued = requestRuleChange(state, 'focus', 15, T0);
  const pending = queued.pendingChange!;

  const cStart = getAkrasiaCountdown(pending, T0);
  assert.equal(cStart.ready, false);
  assert.equal(cStart.daysLeft, 7);
  assert.equal(cStart.badgeLabel, '7d 0h left');

  const cHours = getAkrasiaCountdown(pending, T0 + AKRASIA_DELAY_MS - 5 * 3_600_000 - 15 * 60_000);
  assert.equal(cHours.ready, false);
  assert.equal(cHours.badgeLabel, '5h 15m left');

  const cReady = getAkrasiaCountdown(pending, T0 + AKRASIA_DELAY_MS);
  assert.equal(cReady.ready, true);
  assert.equal(cReady.badgeLabel, 'Ready to apply');

  const cancelled = cancelPendingChange(queued.state, pending.id);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.state.pendingQueue.length, 0);
  assert.equal(cancelled.state.rules[0].value, 30);
});
