import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMatureAkrasiaChanges,
  createAkrasiaRule,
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
