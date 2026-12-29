import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_HABITS_CATALOG as REAL_DEFAULT_CATALOG } from '../data/habitsCatalog';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import { createFreshState } from '../engine/eloEngine';
import {
  clearUserState,
  importUserStateJson,
  loadUserState,
  migrateV1ToV2,
  saveUserState,
} from './storage';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: mockLocalStorage },
  });
  return store;
}

test('split v2 storage omits default catalog from user-state key for tiny daily writes', () => {
  const store = installMemoryLocalStorage();
  clearUserState();

  const state = createFreshState([], '2026-12-23');
  state.onboarded = true;
  state.elo = 912;
  saveUserState(state);

  const rawState = store.get('elohabit.state.v2');
  assert.ok(rawState, 'v2 state key must exist');
  const parsed = JSON.parse(rawState);
  assert.equal('catalog' in parsed, false, 'catalog must not be serialized into daily state key');
  assert.equal(parsed.schemaVersion, 2);
  assert.equal(parsed.elo, 912);
  assert.equal(store.has('elohabit.catalog.v1'), false, 'default catalog does not bloat catalog key');

  const reloaded = loadUserState('2026-12-23');
  assert.equal(reloaded.schemaVersion, 2);
  assert.equal(reloaded.elo, 912);
  assert.equal(reloaded.catalog.length, REAL_DEFAULT_CATALOG.length);
});

test('legacy v1 single-key save migrates cleanly to v2 with custom catalog preserved', () => {
  const store = installMemoryLocalStorage();
  clearUserState();

  const legacyCustom = DEFAULT_HABITS_CATALOG.slice(0, 6);
  const legacyV1Payload = {
    version: 1,
    onboarded: true,
    isWarmupDay: false,
    simulatedHour: null,
    primaryBottleneck: 'Mornings feel slow.',
    onboardingSource: 'local-fallback',
    onboardingAnswers: {
      selfDescription: 'Late nights and tired mornings',
      maxPushups: 10,
      hobbiesOrSkills: 'Reading',
      strengths: 'Fast learner',
      weaknesses: 'Phone distraction',
    },
    elo: 1045,
    startingElo: 980,
    honor: 92,
    streak: 5,
    longestStreak: 9,
    freezes: 3,
    daysElapsed: 12,
    assignedHabitIds: legacyCustom.slice(0, 4).map((h) => h.id),
    today: {
      date: '2026-12-23',
      completedDeltas: { [legacyCustom[0].id]: 14 },
      randomChallengeHabitId: legacyCustom[4].id,
      randomChallengeBonusDelta: 3,
      randomChallengeCompleted: true,
    },
    history: [
      {
        date: '2026-12-22',
        outcome: 'consistent',
        eloStart: 1031,
        eloEnd: 1045,
        eloDelta: 14,
        honorEnd: 92,
        streakEnd: 5,
        freezesEnd: 3,
        kFactorUsed: 22,
        completedHabitIds: [legacyCustom[0].id],
        randomChallengeCompletedId: null,
        freezeAwarded: false,
      },
    ],
    eloSeries: [{ date: '2026-12-22', elo: 1031 }, { date: '2026-12-23', elo: 1045 }],
    catalog: legacyCustom,
    lastActiveDate: '2026-12-23',
  };

  store.set('elohabit.state.v1', JSON.stringify(legacyV1Payload));

  const migrated = loadUserState('2026-12-23');
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.elo, 1045);
  assert.equal(migrated.startingElo, 980);
  assert.equal(migrated.honor, 92);
  assert.equal(migrated.streak, 5);
  assert.equal(migrated.longestStreak, 9);
  assert.equal(migrated.freezes, 3);
  assert.equal(migrated.daysElapsed, 12);
  assert.equal(migrated.history.length, 1);
  assert.equal(migrated.today.randomChallengeCompleted, true);
  assert.equal(migrated.catalog.length, REAL_DEFAULT_CATALOG.length + legacyCustom.length);
  for (const h of legacyCustom) {
    assert.ok(migrated.catalog.some((m) => m.id === h.id), `expected legacy habit ${h.id} to be preserved`);
  }
  assert.equal(migrated.onboardingAnswers?.maxPushups, 10);
  assert.deepEqual(migrated.focusSessions, []);
  assert.deepEqual(migrated.urgeLogs, []);
  assert.deepEqual(migrated.voiceNotes, []);
  assert.equal(migrated.circadian.wakeTime, '07:00');
  assert.equal(migrated.circadian.bedTime, '22:30');
  assert.equal(migrated.circadian.autoCircadian, false);
  assert.equal(migrated.circadian.monkModeActive, false);

  const rawV2After = JSON.parse(store.get('elohabit.state.v2')!);
  assert.equal('catalog' in rawV2After, false, 'v2 state key should separate out catalog');
  assert.equal(rawV2After.schemaVersion, 2);
  assert.ok(store.has('elohabit.catalog.v1'), 'custom catalog should be stored in its own key');
});

test('migrateV1ToV2 is pure, idempotent, and normalizes malformed v2 fields safely', () => {
  const firstRaw = {
    version: 1,
    onboarded: true,
    elo: 840,
    honor: 88,
    streak: 2,
    longestStreak: 4,
    freezes: 2,
    daysElapsed: 3,
    assignedHabitIds: DEFAULT_HABITS_CATALOG.slice(0, 3).map((h) => h.id),
    today: { date: '2026-12-23', completedDeltas: {} },
    history: [],
    eloSeries: [{ date: '2026-12-23', elo: 840 }],
    circadian: {
      wakeTime: 'invalid-time',
      bedTime: '25:99',
      autoCircadian: 'yes',
      themePreference: 'neon',
      monkModeActive: true,
    },
    focusSessions: [
      { id: 'f1', completedAt: '2026-12-23T08:00:00Z', durationMinutes: 25, intention: 'Deep write' },
      { bad: true },
    ],
    urgeLogs: [
      { id: 'u1', timestamp: '2026-12-23T09:00:00Z', trigger: 'Boredom', outcome: 'surfed', durationSeconds: 90 },
      { id: 'u2', outcome: 'unknown' },
    ],
    voiceNotes: [
      {
        id: 'v1',
        createdAt: '2026-12-23T10:00:00Z',
        title: 'Morning note',
        transcript: 'Feeling clear.',
        durationSeconds: 32,
        hasAudio: false,
        mimeType: 'text/plain',
      },
      null,
    ],
  };

  const pass1 = migrateV1ToV2(firstRaw, DEFAULT_HABITS_CATALOG);
  assert.ok(pass1.state);
  assert.equal(pass1.state.circadian.wakeTime, '07:00');
  assert.equal(pass1.state.circadian.bedTime, '22:30');
  assert.equal(pass1.state.circadian.autoCircadian, false);
  assert.equal(pass1.state.circadian.themePreference, 'daylight');
  assert.equal(pass1.state.circadian.monkModeActive, true);
  assert.equal(pass1.state.focusSessions.length, 1);
  assert.equal(pass1.state.urgeLogs.length, 1);
  assert.equal(pass1.state.voiceNotes.length, 1);

  const pass2 = migrateV1ToV2(pass1.state, DEFAULT_HABITS_CATALOG);
  assert.ok(pass2.state);
  assert.deepEqual(pass2.state, pass1.state);
});

test('importUserStateJson accepts v1 backup JSON and rejects invalid payloads', () => {
  const fresh = createFreshState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  const legacyJson = JSON.stringify({ ...fresh, version: 1, schemaVersion: undefined, elo: 1120 });
  const ok = importUserStateJson(legacyJson);
  assert.equal(ok.valid, true);
  assert.equal(ok.state?.schemaVersion, 2);
  assert.equal(ok.state?.elo, 1120);

  const badJson = importUserStateJson('{not-json');
  assert.equal(badJson.valid, false);

  const missingToday = importUserStateJson(JSON.stringify({ elo: 800, assignedHabitIds: [] }));
  assert.equal(missingToday.valid, false);
});

test('migrateV1ToV2 preserves 6 active habits and normalizes Inn Mode, Akrasia, Micro-Suck, and Slip logs', () => {
  const sixIds = DEFAULT_HABITS_CATALOG.slice(0, 6).map((h) => h.id);
  const raw = {
    version: 2,
    schemaVersion: 2,
    onboarded: true,
    elo: 980,
    honor: 84,
    streak: 6,
    longestStreak: 12,
    freezes: 4,
    daysElapsed: 14,
    assignedHabitIds: sixIds,
    today: { date: '2026-12-23', completedDeltas: {} },
    history: [],
    eloSeries: [{ date: '2026-12-23', elo: 980 }],
    innMode: { active: true, startDate: '2026-12-23', endDate: 'bad-date', reason: 'Rest week' },
    microSuckTracker: {
      habitId: sixIds[0],
      consecutiveLowResistanceDays: 5,
      lastRatedDate: '2026-12-22',
      lastResistance: 1,
      graduationPrompted: false,
    },
    akrasia: {
      rules: [
        {
          id: 'r1',
          type: 'screen_time_budget',
          label: 'Evening cap',
          value: 60,
          unit: 'min/day',
          locked: true,
          stricterDirection: 'lower',
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
        { bad: true },
      ],
      pendingQueue: [
        {
          id: 'p1',
          ruleId: 'r1',
          kind: 'weaken',
          proposedValue: 90,
          requestedAt: '2026-12-23T00:00:00.000Z',
          effectiveAt: '2026-12-30T00:00:00.000Z',
        },
        { invalid: true },
      ],
    },
    slipLogs: [
      {
        id: 's1',
        date: '2026-12-23',
        timestamp: '2026-12-23T12:00:00.000Z',
        type: 'honestSlipWithCargo',
        positiveCargo: '20 pushups instead',
        eloDelta: -1.5,
        honorDelta: 0,
      },
      { id: 'bad', type: 'unknown' },
    ],
  };

  const res = migrateV1ToV2(raw, DEFAULT_HABITS_CATALOG);
  assert.equal(res.valid, true);
  assert.ok(res.state);
  assert.equal(res.state.assignedHabitIds.length, 6);
  assert.equal(res.state.innMode?.active, true);
  assert.equal(res.state.innMode?.startDate, '2026-12-23');
  assert.equal(res.state.innMode?.endDate, null);
  assert.equal(res.state.microSuckTracker?.consecutiveLowResistanceDays, 5);
  assert.equal(res.state.akrasia?.rules.length, 1);
  assert.equal(res.state.akrasia?.pendingQueue.length, 1);
  assert.equal(res.state.slipLogs?.length, 1);
});

test('storage v2 preserves fractional Elo/Honor, deduplicates habits, rejects invalid dates, preserves Phase 4 urge metadata, and clears auxiliary keys on reset', () => {
  const store = installMemoryLocalStorage();
  clearUserState();

  const ids = DEFAULT_HABITS_CATALOG.slice(0, 4).map((h) => h.id);
  const raw = {
    version: 2,
    schemaVersion: 2,
    onboarded: true,
    elo: 848.5,
    startingElo: 850.25,
    honor: 98.5,
    streak: 1,
    freezes: 5,
    daysElapsed: 2,
    assignedHabitIds: [ids[0], ids[0], ids[1], ids[2], ids[3]],
    today: {
      date: '2026-99-99',
      completedDeltas: { [ids[0]]: 12, __proto__: 999 },
      randomChallengeHabitId: 'NON_EXISTENT',
      randomChallengeBonusDelta: Number.NaN,
      randomChallengeCompleted: false,
      microSuckResistance: 2,
      flowSurgeTriggered: true,
      surgeBonus: 4.5,
    },
    history: [],
    eloSeries: [{ date: '2026-12-23', elo: 848.5 }],
    urgeLogs: [
      {
        id: 'u-p4',
        timestamp: '2026-12-23T12:00:00.000Z',
        trigger: 'Bored',
        outcome: 'redirected',
        durationSeconds: 45,
        targetApp: 'Instagram',
        interventionType: 'physiological_sigh',
        eventOutcome: 'bypassed',
        positiveCargoAction: 'Water',
        note: 'Conscious pause',
      },
    ],
  };

  const migrated = migrateV1ToV2(raw, DEFAULT_HABITS_CATALOG);
  assert.equal(migrated.valid, true);
  assert.ok(migrated.state);
  assert.equal(migrated.state.elo, 848.5);
  assert.equal(migrated.state.startingElo, 850.25);
  assert.equal(migrated.state.honor, 98.5);
  assert.deepEqual(migrated.state.assignedHabitIds, ids);
  assert.notEqual(migrated.state.today.date, '2026-99-99');
  assert.equal(migrated.state.today.randomChallengeHabitId, null);
  assert.equal(migrated.state.today.randomChallengeBonusDelta, null);
  assert.equal(migrated.state.today.microSuckResistance, 2);
  assert.equal(migrated.state.today.flowSurgeTriggered, true);
  assert.equal(migrated.state.today.surgeBonus, 4.5);
  assert.equal(migrated.state.urgeLogs[0]?.targetApp, 'Instagram');
  assert.equal(migrated.state.urgeLogs[0]?.eventOutcome, 'bypassed');

  store.set('elohabit.urgeEvents.v2', '[]');
  store.set('elohabit.urgeSettings.v2', '{}');
  store.set('elohabit.urgeReminder.v2', '{}');
  store.set('elohabit.haptics.v1', '1');
  clearUserState();
  assert.equal(store.has('elohabit.urgeEvents.v2'), false);
  assert.equal(store.has('elohabit.urgeSettings.v2'), false);
  assert.equal(store.has('elohabit.urgeReminder.v2'), false);
  assert.equal(store.has('elohabit.haptics.v1'), false);
});

test('A plan with fewer than three habits is kept as it is', () => {
  installMemoryLocalStorage();
  const state = createFreshState([], '2026-12-23');
  state.onboarded = true;
  state.catalog = REAL_DEFAULT_CATALOG;
  state.assignedHabitIds = REAL_DEFAULT_CATALOG.slice(0, 2).map((h) => h.id);
  saveUserState(state);
  assert.deepEqual(loadUserState('2026-12-23').assignedHabitIds, state.assignedHabitIds);
});
