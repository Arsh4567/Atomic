import test from 'node:test';
import assert from 'node:assert/strict';
import type { AkrasiaRule } from '../types';
import { applyMatureAkrasiaChanges, getRuleStatuses } from './akrasiaEngine';

const makeRule = (overrides: Partial<AkrasiaRule>): AkrasiaRule => ({
  id: 'r1',
  type: 'screen_time_budget',
  label: 'Daily scroll cap',
  value: 45,
  unit: 'min/day',
  locked: true,
  stricterDirection: 'lower',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

test('applyMatureAkrasiaChanges only counts actually mutated/deleted rules and drops stale queue items', () => {
  const createdMs = Date.parse('2026-12-01T10:00:00.000Z');
  const rule = makeRule({ id: 'rule-scroll-cap' });
  const stateWithStale = {
    rules: [rule],
    pendingQueue: [
      {
        id: 'valid-weaken',
        ruleId: rule.id,
        kind: 'weaken' as const,
        proposedValue: 60,
        requestedAt: new Date(createdMs).toISOString(),
        effectiveAt: new Date('2026-12-08T10:00:00.000Z').toISOString(),
      },
      {
        id: 'stale-change',
        ruleId: 'missing-rule',
        kind: 'delete' as const,
        requestedAt: new Date(createdMs).toISOString(),
        effectiveAt: new Date('2026-12-02T10:00:00.000Z').toISOString(),
      },
    ],
  };

  const early = applyMatureAkrasiaChanges(
    stateWithStale,
    Date.parse('2026-12-03T10:00:00.000Z')
  );
  assert.equal(early.appliedCount, 0);

  const mature = applyMatureAkrasiaChanges(
    early.state,
    Date.parse('2026-12-09T10:00:00.000Z')
  );
  assert.equal(mature.appliedCount, 1);
  assert.equal(mature.state.rules[0].value, 60);
  assert.equal(mature.state.pendingQueue.length, 0);
});

test('Curfew runs past midnight until wake-up', () => {
  const rule = makeRule({ id: 'c', type: 'bedtime_curfew', label: 'Phone off', value: 22.5, unit: 'hour' });
  const at = (hour: number) =>
    getRuleStatuses({ rules: [rule], pendingQueue: [] }, { hour, focusMinutesToday: 0, wakeHour: 7 })[0].status;
  assert.equal(at(21), 'info');
  assert.equal(at(23), 'breached');
  assert.equal(at(1), 'breached');
  assert.equal(at(8), 'info');
});

test('Focus rule is due until the minutes are reached', () => {
  const rule = makeRule({
    id: 'f',
    type: 'min_focus_sprint',
    label: 'Focus',
    value: 50,
    unit: 'min',
    stricterDirection: 'higher',
  });
  const at = (m: number) =>
    getRuleStatuses({ rules: [rule], pendingQueue: [] }, { hour: 12, focusMinutesToday: m })[0].status;
  assert.equal(at(20), 'due');
  assert.equal(at(50), 'met');
});
