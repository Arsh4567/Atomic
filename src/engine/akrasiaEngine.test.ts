import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMatureAkrasiaChanges,
  createAkrasiaRule,
  formatCurfew,
  getLoosenedValue,
  getRuleStatuses,
  isRuleStrengthening,
  parseCurfew,
  requestRuleChange,
} from './akrasiaEngine';

test('applyMatureAkrasiaChanges only counts actually mutated/deleted rules and drops stale queue items', () => {
  const createdMs = Date.parse('2026-12-01T10:00:00.000Z');
  const rule = createAkrasiaRule(
    {
      id: 'rule-scroll-cap',
      type: 'screen_time_budget',
      label: 'Daily scroll cap',
      value: 45,
      unit: 'min/day',
    },
    createdMs
  );

  const req = requestRuleChange(
    { rules: [rule], pendingQueue: [] },
    rule.id,
    60,
    createdMs
  );
  assert.equal(req.status, 'queued_7_days');

  // Inject a stale pending item whose ruleId does not exist
  const stateWithStale = {
    rules: req.state.rules,
    pendingQueue: [
      ...req.state.pendingQueue,
      {
        id: 'stale-change',
        ruleId: 'missing-rule',
        kind: 'delete' as const,
        requestedAt: new Date(createdMs).toISOString(),
        effectiveAt: new Date('2026-12-02T10:00:00.000Z').toISOString(),
      },
    ],
  };

  // Before valid rule matures, stale item does not increment appliedCount
  const early = applyMatureAkrasiaChanges(
    stateWithStale,
    Date.parse('2026-12-03T10:00:00.000Z')
  );
  assert.equal(early.appliedCount, 0);

  // After 7 days pass, valid weaken applies with appliedCount === 1
  const mature = applyMatureAkrasiaChanges(
    early.state,
    Date.parse('2026-12-09T10:00:00.000Z')
  );
  assert.equal(mature.appliedCount, 1);
  assert.equal(mature.state.rules[0].value, 60);
  assert.equal(mature.state.pendingQueue.length, 0);
});

test('Curfew times: later is looser, also past midnight, and it lasts until wake-up', () => {
  assert.equal(parseCurfew('22:30'), 22.5);
  assert.equal(parseCurfew('00:30'), 24.5);
  assert.equal(parseCurfew(''), null);
  assert.equal(formatCurfew(24.5), '00:30');

  const rule = createAkrasiaRule({ id: 'c', type: 'bedtime_curfew', label: 'Phone off', value: 22.5 });
  assert.equal(isRuleStrengthening(rule, parseCurfew('00:30')!), false);
  assert.equal(getLoosenedValue(rule), 23);

  const at = (hour: number) =>
    getRuleStatuses({ rules: [rule], pendingQueue: [] }, { hour, focusMinutesToday: 0, wakeHour: 7 })[0].status;
  assert.equal(at(21), 'info');
  assert.equal(at(23), 'breached');
  assert.equal(at(1), 'breached');
  assert.equal(at(8), 'info');
});

test('Focus rule is due until the minutes are reached', () => {
  const rule = createAkrasiaRule({ id: 'f', type: 'min_focus_sprint', label: 'Focus', value: 50 });
  const at = (m: number) =>
    getRuleStatuses({ rules: [rule], pendingQueue: [] }, { hour: 12, focusMinutesToday: m })[0].status;
  assert.equal(at(20), 'due');
  assert.equal(at(50), 'met');
});
