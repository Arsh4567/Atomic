import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import { runLocalFallbackOnboarding } from './aiOnboarding';

test('max pushups tunes ONLY physical habits and does not inflate mental starting score', () => {
  const base = {
    selfDescription: 'Late nights and tired mornings',
    hobbiesOrSkills: '',
    strengths: '',
    weaknesses: 'Phone distraction',
  };

  const zeroPushups = runLocalFallbackOnboarding(
    { ...base, maxPushups: 0 },
    DEFAULT_HABITS_CATALOG,
    undefined,
    22
  );
  const highPushups = runLocalFallbackOnboarding(
    { ...base, maxPushups: 35 },
    DEFAULT_HABITS_CATALOG,
    undefined,
    22
  );

  assert.equal(zeroPushups.startingElo, highPushups.startingElo);
  const byId = new Map(DEFAULT_HABITS_CATALOG.map((h) => [h.id, h]));
  const bodyZero = zeroPushups.selectedHabitIds
    .map((id) => byId.get(id))
    .find((h) => h?.pillar === 'Body & Energy');
  const bodyHigh = highPushups.selectedHabitIds
    .map((id) => byId.get(id))
    .find((h) => h?.pillar === 'Body & Energy');

  if (bodyZero && bodyHigh) {
    assert.ok(bodyHigh.tier >= bodyZero.tier, 'Higher pushups should pick equal or higher Body & Energy tier');
  }
});

test('casual focus summary stays under 10 words and avoids stiff corporate phrasing', () => {
  const result = runLocalFallbackOnboarding(
    {
      selfDescription: 'Late nights and tired mornings',
      maxPushups: 10,
      hobbiesOrSkills: 'Coding & building',
      strengths: 'Fast learner',
      weaknesses: 'Phone distraction, Late sleep',
    },
    DEFAULT_HABITS_CATALOG,
    undefined,
    22
  );

  const wordCount = result.primaryBottleneck.trim().split(/\s+/).length;
  assert.ok(wordCount < 10, `Expected <10 words, got ${wordCount}: "${result.primaryBottleneck}"`);
  assert.doesNotMatch(result.primaryBottleneck, /inconsistent execution|baseline|fragmented|willpower battles/i);
});

test('10 PM onboarding guarantees at least 2 doable anytime or evening habits', () => {
  const result = runLocalFallbackOnboarding(
    {
      selfDescription: 'Late nights and tired mornings',
      maxPushups: 3,
      hobbiesOrSkills: '',
      strengths: '',
      weaknesses: 'Late sleep',
    },
    DEFAULT_HABITS_CATALOG,
    undefined,
    22
  );

  const byId = new Map(DEFAULT_HABITS_CATALOG.map((h) => [h.id, h]));
  const doableCount = result.selectedHabitIds.filter((id) => {
    const w = byId.get(id)?.timeWindow;
    return w === 'anytime' || w === 'evening';
  }).length;

  assert.ok(doableCount >= 2, `Expected at least 2 anytime/evening habits at 10 PM, got ${doableCount}`);
});

test('skipped empty fields are handled gracefully without throwing', () => {
  const result = runLocalFallbackOnboarding(
    {
      selfDescription: 'Lots of free time, low drive',
      maxPushups: 0,
      hobbiesOrSkills: '',
      strengths: '',
      weaknesses: 'Procrastination',
    },
    DEFAULT_HABITS_CATALOG,
    undefined,
    9
  );

  assert.ok(result.selectedHabitIds.length >= 3);
  assert.ok(result.startingElo >= 500 && result.startingElo <= 1300);
  assert.ok(result.primaryBottleneck.length > 0);
});
