import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG as REAL_CATALOG } from '../data/habitsCatalog';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import { buildBlueprint6Pack, fillPlan, runLocalFallbackOnboarding, validateAiOnboardingPayload } from './aiOnboarding';

test('validateAiOnboardingPayload validates and preserves catalog IDs cleanly', () => {
  const payload = {
    startingElo: 980,
    primaryBottleneck: 'Evening scrolling cuts sleep short.',
    selectedHabitIds: ['T001', 'T002', 'T003', 'T004'],
  };
  const valid = validateAiOnboardingPayload(payload, DEFAULT_HABITS_CATALOG);
  assert.equal(valid.valid, true);
  assert.equal(valid.startingElo, 980);
  assert.equal(valid.selectedHabitIds?.length, 4);

  const invalid = validateAiOnboardingPayload({ startingElo: 50 }, DEFAULT_HABITS_CATALOG);
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error);
});

test('buildBlueprint6Pack returns 6 valid unique habit ids from catalog', () => {
  const pack = buildBlueprint6Pack(DEFAULT_HABITS_CATALOG, {
    culprits: ['Instagram Reels', 'YouTube Shorts'],
    identityHypothesis: 'I pause before opening feeds.',
  });
  assert.equal(pack.length, 6);
  assert.equal(new Set(pack).size, 6);
  const ids = new Set(DEFAULT_HABITS_CATALOG.map((h) => h.id));
  for (const id of pack) {
    assert.ok(ids.has(id));
  }
});

test('The chosen number of habits is what the plan gets', () => {
  const start = DEFAULT_HABITS_CATALOG.slice(0, 2).map((h) => h.id);
  for (const count of [3, 4, 5]) {
    const plan = fillPlan(start, DEFAULT_HABITS_CATALOG, count);
    assert.equal(plan.length, count);
    assert.equal(new Set(plan).size, count);
    assert.deepEqual(plan.slice(0, 2), start);
  }
});

test('The goal picked during setup changes the plan', () => {
  const plan = (hobbiesOrSkills: string, selfDescription: string) =>
    runLocalFallbackOnboarding(
      { selfDescription, maxPushups: 5, hobbiesOrSkills, strengths: '', weaknesses: '' },
      REAL_CATALOG,
      undefined,
      9
    ).selectedHabitIds;
  const fitness = plan('Fitness & energy, Daily routine', 'Boost energy & fitness');
  const study = plan('Focus & deep work, Reading & learning', 'Focus better while studying');
  assert.notDeepEqual(fitness, study);
});
