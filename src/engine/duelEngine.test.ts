import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDuelProgress,
  computeDuelScore,
  determineDuelWinnerId,
  formatDuelTimeLeft,
  formatDuelValue,
  getUserMetricSnapshot,
} from './duelEngine';
import type { FriendDuel, UserState } from '../types';

function makeMinimalState(overrides: Partial<UserState> = {}): UserState {
  return {
    version: 2,
    schemaVersion: 2,
    onboarded: true,
    isWarmupDay: false,
    simulatedHour: null,
    primaryBottleneck: '',
    onboardingSource: null,
    onboardingAnswers: null,
    elo: 1120.6,
    startingElo: 1000,
    honor: 90,
    streak: 7,
    longestStreak: 14,
    freezes: 1,
    daysElapsed: 10,
    assignedHabitIds: [],
    today: {
      date: '2027-01-02',
      completedDeltas: {},
      randomChallengeHabitId: null,
      randomChallengeBonusDelta: null,
      randomChallengeCompleted: false,
    },
    history: [],
    eloSeries: [],
    catalog: [],
    lastActiveDate: '2027-01-02',
    circadian: {
      wakeTime: '07:00',
      bedTime: '22:30',
      autoCircadian: false,
      themePreference: 'dusk',
      monkModeActive: false,
    },
    focusSessions: [
      { id: '1', completedAt: '2027-01-01T10:00:00Z', durationMinutes: 25, intention: 'Deep work', status: 'completed', kind: 'focus' },
      { id: '2', completedAt: '2027-01-02T10:00:00Z', durationMinutes: 50, intention: 'Study', status: 'completed', kind: 'focus' },
      { id: '3', completedAt: '2027-01-02T11:00:00Z', durationMinutes: 15, intention: 'Rest', status: 'completed', kind: 'nsdr' },
      { id: '4', completedAt: '2027-01-02T12:00:00Z', durationMinutes: 30, intention: 'Quit', status: 'abandoned', kind: 'focus' },
    ],
    urgeLogs: [],
    voiceNotes: [],
    ...overrides,
  };
}

function makeDuel(overrides: Partial<FriendDuel> = {}): FriendDuel {
  return {
    id: 'duel-1',
    challengerId: 'u1',
    opponentId: 'u2',
    metric: 'focus_minutes',
    title: 'Deep focus sprint',
    durationDays: 3,
    status: 'active',
    challengerStart: 100,
    challengerCurrent: 175,
    opponentStart: 40,
    opponentCurrent: 65,
    startedAt: '2027-01-01T10:00:00Z',
    endsAt: '2027-01-04T10:00:00Z',
    winnerId: null,
    createdAt: '2027-01-01T09:00:00Z',
    updatedAt: '2027-01-02T10:00:00Z',
    opponentProfile: {
      userId: 'u2',
      username: 'alex',
      displayName: 'Alex',
      bio: '',
      avatarUrl: null,
      bannerId: 'emerald-aurora',
      frameId: 'emerald-halo',
      effectId: 'none',
      elo: 1000,
      streak: 3,
      longestStreak: 10,
      honor: 95,
      level: 2,
      topCrest: null,
      updatedAt: '2027-01-02T10:00:00Z',
    },
    ...overrides,
  };
}

test('getUserMetricSnapshot reads focus minutes (excluding NSDR/abandoned), streak, and rounded Elo', () => {
  const state = makeMinimalState();
  assert.equal(getUserMetricSnapshot(state, 'focus_minutes'), 75);
  assert.equal(getUserMetricSnapshot(state, 'streak_days'), 7);
  assert.equal(getUserMetricSnapshot(state, 'elo_gain'), 1121);
});

test('computeDuelScore and determineDuelWinnerId compute fair delta comparisons', () => {
  assert.equal(computeDuelScore(100, 145, 'focus_minutes'), 45);
  assert.equal(computeDuelScore(100, 90, 'focus_minutes'), 0);
  assert.equal(computeDuelScore(1000, 988, 'elo_gain'), -12);

  assert.equal(determineDuelWinnerId(makeDuel()), 'u1');
  assert.equal(
    determineDuelWinnerId(makeDuel({ challengerCurrent: 125, opponentCurrent: 65 })),
    null
  );
  assert.equal(
    determineDuelWinnerId(makeDuel({ challengerCurrent: 110, opponentCurrent: 100 })),
    'u2'
  );
});

test('computeDuelProgress flips perspective accurately for challenger vs opponent', () => {
  const duel = makeDuel();
  const now = new Date('2027-01-02T10:00:00Z');
  const asChallenger = computeDuelProgress(duel, 'u1', now);
  assert.equal(asChallenger.myProgress, 75);
  assert.equal(asChallenger.oppProgress, 25);
  assert.equal(asChallenger.leader, 'me');
  assert.equal(asChallenger.mySharePct, 75);
  assert.equal(asChallenger.oppSharePct, 25);
  assert.equal(asChallenger.timeLeftLabel, '2d left');

  const asOpponent = computeDuelProgress(duel, 'u2', now);
  assert.equal(asOpponent.myProgress, 25);
  assert.equal(asOpponent.oppProgress, 75);
  assert.equal(asOpponent.leader, 'opponent');
});

test('formatDuelValue and formatDuelTimeLeft display readable labels', () => {
  assert.equal(formatDuelValue('focus_minutes', 45), '+45 min');
  assert.equal(formatDuelValue('streak_days', 3), '+3d');
  assert.equal(formatDuelValue('elo_gain', -8), '-8 Elo');
  assert.equal(formatDuelTimeLeft('2027-01-02T10:00:00Z', new Date('2027-01-02T10:00:00Z')), 'Ended');
  assert.equal(formatDuelTimeLeft('2027-01-02T12:30:00Z', new Date('2027-01-02T10:00:00Z')), '2h 30m left');
});
