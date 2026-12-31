import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeEffectiveUserTokenLimit,
  estimateTokenUsage,
  getAiModels,
  getAiQuotaConfig,
  normalizeModelId,
  reserveInMemoryQuota,
  resetInMemoryQuotaStore,
  settleInMemoryQuota,
} from '../../api/_lib/models';

test('model registry exposes flamingo (fast/low token) and comeback (deep/high token)', () => {
  const models = getAiModels({});
  assert.equal(models.flamingo.canExecuteActions, false);
  assert.equal(models.comeback.canExecuteActions, true);
  assert.ok(models.comeback.reserveTokens > models.flamingo.reserveTokens);
  assert.ok(models.comeback.maxOutputTokens > models.flamingo.maxOutputTokens);
  assert.ok(models.comeback.timeoutMs > models.flamingo.timeoutMs);

  assert.equal(normalizeModelId('comeback'), 'comeback');
  assert.equal(normalizeModelId('Comeback'), 'comeback');
  assert.equal(normalizeModelId('flamingo'), 'flamingo');
  assert.equal(normalizeModelId('unknown'), 'flamingo');
});

test('daily quota config distributes pool evenly across 100 users', () => {
  const cfg = getAiQuotaConfig({});
  assert.equal(cfg.targetUsers, 100);
  assert.equal(cfg.dailyPoolTokens, 2_500_000);
  assert.equal(cfg.userDailyTokens, 25_000);
  assert.equal(cfg.userDailyTokens * cfg.targetUsers, cfg.dailyPoolTokens);
});

test('token-only enforcement allows 6 Comeback runs on 25k tokens with no chat cap and exposes percentages only', () => {
  resetInMemoryQuotaStore();
  const cfg = getAiQuotaConfig({ AI_TARGET_USERS: '100', AI_DAILY_POOL_TOKENS: '2500000' });
  const now = new Date('2026-12-30T12:00:00Z');

  for (let i = 1; i <= 100; i++) {
    const r = reserveInMemoryQuota(`user_${i}`, 'comeback', 3_800, cfg, now);
    assert.equal(r.allowed, true, `user_${i} should be allowed`);
  }

  // user_1 runs 5 more Comeback calls (total 6 x 3,800 = 22,800 tokens — no 5-chat cap!)
  for (let k = 0; k < 5; k++) {
    const r = reserveInMemoryQuota('user_1', 'comeback', 3_800, cfg, now);
    assert.equal(r.allowed, true);
  }
  const seventh = reserveInMemoryQuota('user_1', 'comeback', 3_800, cfg, now);
  assert.equal(seventh.allowed, false);
  assert.equal(seventh.reason, 'user_tokens');
  assert.equal(seventh.quota.comebackAvailable, false);
  assert.equal(seventh.quota.flamingoAvailable, true);
  assert.ok(seventh.quota.remainingPercent > 0 && seventh.quota.remainingPercent < 100);

  // Raw token fields must not be exposed in client snapshot
  assert.equal('userDailyLimitTokens' in seventh.quota, false);
  assert.equal('poolLimitTokens' in seventh.quota, false);
  assert.equal('targetUsers' in seventh.quota, false);

  // Flamingo still works with remaining 2,200 tokens
  const flamingoAfter = reserveInMemoryQuota('user_1', 'flamingo', 900, cfg, now);
  assert.equal(flamingoAfter.allowed, true);
});

test('settle adjusts percentage using actual tokens and refunds on failure', () => {
  resetInMemoryQuotaStore();
  const cfg = getAiQuotaConfig({});
  const now = new Date('2026-12-30T12:00:00Z');

  const res = reserveInMemoryQuota('u_test', 'comeback', 3_800, cfg, now);
  assert.equal(res.allowed, true);
  assert.equal(res.quota.usedPercent, Math.round((3_800 / 25_000) * 100));

  const settled = settleInMemoryQuota('u_test', 'comeback', 3_800, 2_500, false, cfg, now);
  assert.equal(settled.usedPercent, Math.round((2_500 / 25_000) * 100));
  assert.equal(settled.remainingPercent, 100 - settled.usedPercent);

  const res2 = reserveInMemoryQuota('u_test', 'flamingo', 900, cfg, now);
  assert.equal(res2.allowed, true);
  const refunded = settleInMemoryQuota('u_test', 'flamingo', 900, 0, true, cfg, now);
  assert.equal(refunded.usedPercent, settled.usedPercent);
});

test('computeEffectiveUserTokenLimit clamps dynamically when >100 active users arrive', () => {
  const limit = computeEffectiveUserTokenLimit({
    dailyPoolTokens: 2_500_000,
    poolUsedTokens: 2_400_000,
    targetUsers: 100,
    activeUsersToday: 120,
    userUsedTokens: 0,
  });
  assert.equal(limit, Math.floor(100_000 / 120));
});

test('estimateTokenUsage uses provider totals or falls back to char estimate', () => {
  const exact = estimateTokenUsage(
    {
      total_input_tokens: 400,
      total_output_tokens: 200,
      total_thought_tokens: 50,
      total_cached_tokens: 120,
      total_tokens: 650,
    },
    'hi',
    'yo'
  );
  assert.equal(exact.totalTokens, 650);
  assert.equal(exact.thoughtTokens, 50);
  assert.equal(exact.cachedTokens, 120);

  const fallback = estimateTokenUsage(undefined, 'a'.repeat(400), 'b'.repeat(200));
  assert.equal(fallback.inputTokens, 100);
  assert.equal(fallback.outputTokens, 50);
  assert.equal(fallback.cachedTokens, 0);
  assert.equal(fallback.totalTokens, 150);
});
