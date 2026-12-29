import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState, completeHabitSession } from '../engine/eloEngine';
import {
  awardSessionRewards,
  awardUrgeSurfedRewards,
  claimMissionReward,
  computeLevelFromXp,
  getMissionProgress,
  MISSIONS_CATALOG,
  getProgression,
  purchaseCoinShopItem,
} from '../engine/missionsEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';

test('completeHabitSession is one-way idempotent and awards Elo once', () => {
  const fresh = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const targetId = fresh.assignedHabitIds[0];
  const r1 = completeHabitSession({ ...fresh, isWarmupDay: false }, targetId, 9);
  assert.equal(r1.newlyCompleted, true);
  assert.ok(Object.prototype.hasOwnProperty.call(r1.state.today.completedDeltas, targetId));

  // Calling again must NOT undo completion or double-award Elo
  const r2 = completeHabitSession(r1.state, targetId, 9);
  assert.equal(r2.newlyCompleted, false);
  assert.equal(r2.state.elo, r1.state.elo);
});

test('awardSessionRewards grants XP, Coins, and daily consistency bonus once per day', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS.slice(0, 1), '2026-12-25');
  const doneState = {
    ...base,
    today: { ...base.today, completedDeltas: { [SAMPLE_TEST_HABITS[0].id]: 12 } },
  };
  const r1 = awardSessionRewards(doneState, 'Hydrate on wake');
  assert.equal(r1.consistencyBonus, true);
  assert.equal(r1.xpEarned, 75);
  assert.equal(r1.coinsEarned, 28);

  const r2 = awardSessionRewards(r1.state, 'Second session');
  assert.equal(r2.consistencyBonus, false);
  assert.equal(r2.xpEarned, 25);
  assert.equal(r2.coinsEarned, 8);
  assert.equal(getProgression(r2.state).level, computeLevelFromXp(100));
});

test('Moderate & Hard missions award Streak Freezes while Easy missions do not', () => {
  const base = {
    ...createFreshState(SAMPLE_TEST_HABITS, '2026-12-25'),
    streak: 3,
    freezes: 0,
    today: {
      ...createFreshState(SAMPLE_TEST_HABITS, '2026-12-25').today,
      completedDeltas: { T001: 10 },
    },
  };

  // Easy mission: XP + Coins only, zero Freezes
  const easy = claimMissionReward(base, 'daily_session_1');
  assert.equal(easy.claimed, true);
  assert.equal(easy.freezesEarned, 0);
  assert.equal(easy.state.freezes, 0);

  // Moderate mission: 3-day streak awards +1 Freeze
  const mod = claimMissionReward(easy.state, 'milestone_streak_3');
  assert.equal(mod.claimed, true);
  assert.equal(mod.freezesEarned, 1);
  assert.equal(mod.state.freezes, 1);

  // Idempotent re-claim blocked
  const modAgain = claimMissionReward(mod.state, 'milestone_streak_3');
  assert.equal(modAgain.claimed, false);
  assert.equal(modAgain.state.freezes, 1);
});

test('Coins unlock cosmetic crests and never allow spending below zero', () => {
  const poor = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  assert.equal(purchaseCoinShopItem(poor, 'crest_architect').purchased, false);

  const rich = {
    ...poor,
    progression: {
      ...getProgression(poor),
      coins: 150,
    },
  };
  const bought = purchaseCoinShopItem(rich, 'crest_architect');
  assert.equal(bought.purchased, true);
  assert.equal(getProgression(bought.state).coins, 30);
  assert.ok(getProgression(bought.state).unlockedItems.includes('crest_architect'));
});

test('daily_urge_1 mission completes cleanly when 1 urge is surfed today', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const before = claimMissionReward(base, 'daily_urge_1');
  assert.equal(before.claimed, false);

  const afterUrge = {
    ...base,
    today: { ...base.today, urgesSurfed: 1, urgesTotal: 1 },
  };
  const claimed = claimMissionReward(afterUrge, 'daily_urge_1');
  assert.equal(claimed.claimed, true);
  assert.equal(claimed.xpEarned, 30);
  assert.equal(claimed.freezesEarned, 0);
});

test('Save Shield can be bought with 100 Coins up to MAX_FREEZES cap', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const rich = {
    ...base,
    freezes: 1,
    progression: { ...getProgression(base), coins: 120 },
  };
  const bought = purchaseCoinShopItem(rich, 'save_shield');
  assert.equal(bought.purchased, true);
  assert.equal(bought.state.freezes, 2);
  assert.equal(getProgression(bought.state).coins, 20);

  const maxed = {
    ...rich,
    freezes: 5,
    progression: { ...getProgression(base), coins: 300 },
  };
  const blocked = purchaseCoinShopItem(maxed, 'save_shield');
  assert.equal(blocked.purchased, false);
});

test('awardUrgeSurfedRewards grants instant XP and Coins for beating an urge', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const res = awardUrgeSurfedRewards(base);
  assert.equal(res.xpEarned, 10);
  assert.equal(res.coinsEarned, 5);
  assert.equal(getProgression(res.state).xp, 10);
  assert.equal(getProgression(res.state).coins, 5);
});

test('Weekly focus missions count this week only, and a clean week means 7 days in a row', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-24'); // a Thursday
  const session = (completedAt: string, durationMinutes: number) => ({
    id: completedAt,
    intention: '',
    startedAt: completedAt,
    completedAt,
    durationMinutes,
    status: 'completed',
    kind: 'focus',
  });
  const focus = MISSIONS_CATALOG.find((m) => m.id === 'milestone_focus_60')!;
  const withFocus = {
    ...base,
    focusSessions: [session('2026-12-22T12:00:00', 25), session('2026-12-18T12:00:00', 90)],
  } as unknown as typeof base;
  assert.equal(getMissionProgress(withFocus, focus), 25);

  const clean = MISSIONS_CATALOG.find((m) => m.id === 'milestone_clean_7')!;
  const outcomes = ['consistent', 'consistent', 'missed', 'consistent', 'consistent'];
  const withHistory = {
    ...base,
    history: outcomes.map((outcome, i) => ({ date: `2026-12-${19 + i}`, outcome })),
  } as unknown as typeof base;
  assert.equal(getMissionProgress(withHistory, clean), 2);
});
