import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG, HABIT_PILLARS, TIER_TO_ELO, validateHabitsCatalogJson } from './habitsCatalog';

test('default catalog has exactly 20 habits: 1 per tier for all 5 pillars', () => {
  assert.equal(DEFAULT_HABITS_CATALOG.length, 20);
  for (const pillar of HABIT_PILLARS) {
    const inPillar = DEFAULT_HABITS_CATALOG.filter((h) => h.pillar === pillar);
    assert.equal(inPillar.length, 4, `Expected 4 habits in ${pillar}`);
    for (const tier of [1, 2, 3, 4] as const) {
      const match = inPillar.find((h) => h.tier === tier);
      assert.ok(match, `Missing tier ${tier} in ${pillar}`);
      assert.equal(match.habitElo, TIER_TO_ELO[tier]);
    }
  }
});

test('catalog JSON validator accepts valid array and normalizes tier Elo', () => {
  const raw = JSON.stringify([
    {
      id: 'C1',
      pillar: 'Body & Energy',
      tier: 1,
      name: 'Stretch Neck',
      actionSpec: 'Stretch 2 minutes.',
      timeNeeded: '2 min',
      habitElo: 999, // should be strictly normalized to 600
    },
    {
      id: 'C2',
      pillar: 'Focus & Mind',
      tier: 2,
      name: 'No Phone Breakfast',
      actionSpec: 'Leave phone off table.',
      timeNeeded: '15 min',
    },
    {
      id: 'C3',
      pillar: 'Discipline & Order',
      tier: 3,
      name: 'Cold Rinse',
      actionSpec: '60 seconds cold shower.',
      timeNeeded: '1 min',
    },
  ]);
  const res = validateHabitsCatalogJson(raw);
  assert.equal(res.valid, true);
  assert.equal(res.habits?.[0].habitElo, 600);
  assert.equal(res.habits?.[0].tierLabel, 'Tiny');
  assert.equal(res.habits?.[1].habitElo, 1000);
  assert.equal(res.habits?.[2].habitElo, 1400);
});

test('catalog JSON validator rejects duplicate IDs and invalid pillars', () => {
  const dup = JSON.stringify([
    { id: 'X', pillar: 'Body & Energy', tier: 1, name: 'A', actionSpec: 'A' },
    { id: 'X', pillar: 'Focus & Mind', tier: 2, name: 'B', actionSpec: 'B' },
    { id: 'Y', pillar: 'Skill & Growth', tier: 3, name: 'C', actionSpec: 'C' },
  ]);
  assert.equal(validateHabitsCatalogJson(dup).valid, false);

  const badPillar = JSON.stringify([
    { id: 'A', pillar: 'Invalid', tier: 1, name: 'A', actionSpec: 'A' },
    { id: 'B', pillar: 'Focus & Mind', tier: 2, name: 'B', actionSpec: 'B' },
    { id: 'C', pillar: 'Skill & Growth', tier: 3, name: 'C', actionSpec: 'C' },
  ]);
  assert.equal(validateHabitsCatalogJson(badPillar).valid, false);
});
