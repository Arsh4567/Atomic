import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HABITS_CATALOG,
  getHabitSessionSeconds,
  validateHabitsCatalogJson,
} from './habitsCatalog';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';

test('default catalog includes 100 built-in habits with custom 3D icons', () => {
  assert.equal(DEFAULT_HABITS_CATALOG.length, 100);
  const uniqueIds = new Set(DEFAULT_HABITS_CATALOG.map((h) => h.id));
  assert.equal(uniqueIds.size, 100);
  assert.ok(DEFAULT_HABITS_CATALOG.every((h) => typeof h.icon === 'string' && h.icon.startsWith('/icons/habits/')));
});

test('validateHabitsCatalogJson accepts System wrapper objects and timed steps', () => {
  const raw = JSON.stringify({
    name: 'Morning System',
    description: 'High productivity protocols',
    targetDailyCount: 3,
    habits: [
      {
        id: 'S01',
        pillar: 'Focus & Mind',
        tier: 3,
        name: 'Deep Work Sprint',
        actionSpec: 'Focus solely on one deliverable.',
        timeNeeded: '25 min',
        steps: [
          { title: 'Prepare', instruction: 'Clear desk', durationSeconds: 60 },
          { title: 'Sprint', instruction: 'Execute', durationSeconds: 1440 },
        ],
      },
    ],
  });

  const res = validateHabitsCatalogJson(raw);
  assert.equal(res.valid, true);
  assert.equal(res.habits?.length, 1);
  assert.equal(res.systemMeta?.name, 'Morning System');
  assert.equal(res.systemMeta?.targetDailyCount, 3);
  assert.equal(res.habits?.[0].steps?.length, 2);
  assert.equal(getHabitSessionSeconds(res.habits![0]), 1500);
});

test('validateHabitsCatalogJson enforces numeric tier and rejects prototype ids', () => {
  const sample = (tier: unknown, id = 'H999') =>
    JSON.stringify([
      {
        id,
        pillar: 'Focus & Mind',
        tier,
        name: 'Test Habit',
        actionSpec: 'Do it',
        timeNeeded: '5 min',
      },
      ...SAMPLE_TEST_HABITS.slice(0, 2),
    ]);

  assert.equal(validateHabitsCatalogJson(sample(true)).valid, false);
  assert.equal(validateHabitsCatalogJson(sample('1')).valid, false);
  assert.equal(validateHabitsCatalogJson(sample(1, '__proto__')).valid, false);
  assert.equal(validateHabitsCatalogJson(sample(1)).valid, true);
});
