import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG, HABIT_PILLARS, TIER_TO_ELO, validateHabitsCatalogJson } from './habitsCatalog';

test('default catalog loads cleanly from dailyHabits.json with 100 balanced habits', () => {
  assert.equal(DEFAULT_HABITS_CATALOG.length, 100);
  const seenIds = new Set<string>();
  const validPillars = new Set<string>(HABIT_PILLARS);

  for (const h of DEFAULT_HABITS_CATALOG) {
    assert.ok(h.id, 'Habit id missing');
    assert.equal(seenIds.has(h.id), false, `Duplicate id ${h.id}`);
    seenIds.add(h.id);
    assert.ok(validPillars.has(h.pillar), `${h.id} invalid pillar ${h.pillar}`);
    assert.ok([1, 2, 3, 4].includes(h.tier), `${h.id} invalid tier ${h.tier}`);
    assert.equal(h.habitElo, TIER_TO_ELO[h.tier], `${h.id} mismatched Elo for tier ${h.tier}`);
    assert.ok(['morning', 'evening', 'anytime'].includes(h.timeWindow), `${h.id} invalid timeWindow`);
    assert.ok(h.name.trim().length > 0, `${h.id} empty name`);
    assert.ok(h.actionSpec.trim().length > 0, `${h.id} empty actionSpec`);
  }

  for (const pillar of HABIT_PILLARS) {
    const inPillar = DEFAULT_HABITS_CATALOG.filter((h) => h.pillar === pillar);
    assert.equal(inPillar.length, 20, `Expected 20 habits in ${pillar}`);
    for (const tier of [1, 2, 3, 4] as const) {
      assert.equal(
        inPillar.filter((h) => h.tier === tier).length,
        5,
        `Expected 5 habits in ${pillar} tier ${tier}`
      );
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
      habitElo: 999,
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

test('catalog JSON validator defaults omitted timeWindow to anytime', () => {
  const raw = JSON.stringify([
    { id: 'W1', pillar: 'Body & Energy', tier: 1, name: 'Drink Water', actionSpec: 'Drink water.', timeWindow: 'morning' },
    { id: 'W2', pillar: 'Focus & Mind', tier: 2, name: 'Deep Work', actionSpec: 'Focus 30 min.' },
    { id: 'W3', pillar: 'Discipline & Order', tier: 3, name: 'Clean Desk', actionSpec: 'Clear desk.', timeWindow: 'invalid' },
  ]);
  const res = validateHabitsCatalogJson(raw);
  assert.equal(res.valid, true);
  assert.equal(res.habits?.[0].timeWindow, 'morning');
  assert.equal(res.habits?.[1].timeWindow, 'anytime');
  assert.equal(res.habits?.[2].timeWindow, 'anytime');
});
