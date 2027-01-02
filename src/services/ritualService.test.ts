import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import { createFreshState } from '../engine/eloEngine';
import { addFailureResumeEntry } from './ritualService';
import { exportUserStateJson, importUserStateJson } from './storage';

test('Failure Resume entry persists via JSON export/import and ignores blank input', () => {
  const today = '2026-12-23';
  const base = createFreshState(DEFAULT_HABITS_CATALOG, today);
  assert.equal(addFailureResumeEntry(base, { trigger: '', loophole: '', ruleUpgrade: 'Rule' }), base);

  const state = addFailureResumeEntry(base, {
    trigger: 'Late night boredom',
    loophole: 'Phone left beside pillow',
    ruleUpgrade: 'Charge phone in living room after 10 PM',
  });
  const exported = exportUserStateJson(state);
  const imported = importUserStateJson(exported);
  assert.equal(imported.valid, true);
  assert.equal(
    imported.state?.dailyRhythms?.failureResumes[0]?.ruleUpgrade,
    'Charge phone in living room after 10 PM'
  );
});
