import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState } from '../engine/eloEngine';
import {
  awardQuitRewards,
  awardUrgeSurfedRewards,
  computeLevelFromXp,
  getProgression,
  purchaseProfileCosmetic,
} from '../engine/missionsEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';

test('awardUrgeSurfedRewards grants instant XP and Coins for beating an urge', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const res = awardUrgeSurfedRewards(base);
  assert.equal(res.xpEarned, 10);
  assert.equal(res.coinsEarned, 5);
  assert.equal(getProgression(res.state).xp, 10);
  assert.equal(getProgression(res.state).coins, 5);
  assert.equal(getProgression(res.state).level, computeLevelFromXp(10));
});

test('awardQuitRewards grants XP and Coins without modifying Elo', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  const step = awardQuitRewards(base, 'step');
  assert.equal(step.xpEarned, 20);
  assert.equal(step.coinsEarned, 6);
  assert.equal(step.state.elo, base.elo);

  const day = awardQuitRewards(step.state, 'clean-day');
  assert.equal(day.xpEarned, 15);
  assert.equal(day.coinsEarned, 4);
  assert.equal(getProgression(day.state).coins, 10);
});

test('purchaseProfileCosmetic rejects insufficient balance and NaN costs', () => {
  const base = createFreshState(SAMPLE_TEST_HABITS, '2026-12-25');
  assert.equal(purchaseProfileCosmetic(base, 'banner:test', 'Test', Number.NaN).purchased, false);
  assert.equal(purchaseProfileCosmetic(base, 'banner:test', 'Test', 50).purchased, false);

  const rich = {
    ...base,
    progression: { ...getProgression(base), coins: 100 },
  };
  const bought = purchaseProfileCosmetic(rich, 'banner:test', 'Test', 60);
  assert.equal(bought.purchased, true);
  assert.equal(getProgression(bought.state).coins, 40);
  assert.ok(getProgression(bought.state).unlockedItems.includes('banner:test'));
});
