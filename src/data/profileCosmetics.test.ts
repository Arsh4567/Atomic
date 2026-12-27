import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cosmeticUnlockKey,
  isCosmeticUnlocked,
  PROFILE_BANNERS,
  PROFILE_EFFECTS,
  PROFILE_FRAMES,
  sanitizeUsername,
  validateUsername,
} from './profileCosmetics';
import { purchaseProfileCosmetic } from '../engine/missionsEngine';
import { loadUserState } from '../services/storage';

test('ships 8 banners, 8 3D frames (+ clean minimal), and 8 live effects (+ none)', () => {
  assert.equal(PROFILE_BANNERS.length, 8);
  assert.equal(PROFILE_FRAMES.filter((f) => f.image !== null).length, 8);
  assert.equal(PROFILE_EFFECTS.filter((e) => e.id !== 'none').length, 8);
});

test('sanitizes and validates @usernames safely', () => {
  assert.equal(sanitizeUsername('@Arsh Deep! 01'), 'arshdeep01');
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('@arsh_01').valid, true);
  assert.equal(validateUsername('@arsh_01').clean, 'arsh_01');
});

test('unlocks paid cosmetics with Coins and blocks when insufficient', () => {
  const base = loadUserState();
  const withCoins = {
    ...base,
    progression: {
      xp: 0,
      level: 1,
      coins: 100,
      claimedMissionIds: [],
      lastConsistencyCoinDate: null,
      unlockedItems: [],
      coinLedger: [],
      leaderboardOptIn: true,
    },
  };
  const key = cosmeticUnlockKey('banner', 'cyber-tokyo');
  assert.equal(isCosmeticUnlocked(withCoins, 'banner', 'cyber-tokyo', 90), false);

  const tooExpensive = purchaseProfileCosmetic(
    withCoins,
    cosmeticUnlockKey('frame', 'obsidian-royal'),
    'Obsidian Royal',
    180
  );
  assert.equal(tooExpensive.purchased, false);

  const bought = purchaseProfileCosmetic(withCoins, key, 'Cyber Tokyo Rain', 90);
  assert.equal(bought.purchased, true);
  assert.equal(bought.state.progression?.coins, 10);
  assert.equal(isCosmeticUnlocked(bought.state, 'banner', 'cyber-tokyo', 90), true);
});
