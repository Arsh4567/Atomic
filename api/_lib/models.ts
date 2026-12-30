/**
 * Server-side model registry and fair-share token quota engine for Flamingo & Comeback.
 * Self-contained inside api/_lib so Vercel serverless functions can bundle it without importing src/.
 */

export type AiModelId = 'flamingo' | 'comeback';

export interface AiModelConfig {
  id: AiModelId;
  label: string;
  tagline: string;
  description: string;
  tier: 'fast' | 'agent';
  geminiModel: string;
  thinkingLevel: 'minimal' | 'medium';
  maxOutputTokens: number;
  timeoutMs: number;
  reserveTokens: number;
  dailyCallLimit: number;
  canExecuteActions: boolean;
}

export interface AiQuotaConfig {
  targetUsers: number;
  dailyPoolTokens: number;
  userDailyTokens: number;
  flamingoDailyLimit: number;
  comebackDailyLimit: number;
  totalDailyCalls: number;
}

export interface AiQuotaSnapshot {
  day: string;
  resetAt: string;
  targetUsers: number;
  poolLimitTokens: number;
  poolUsedTokens: number;
  poolRemainingTokens: number;
  activeUsersToday: number;
  userDailyLimitTokens: number;
  userEffectiveLimitTokens: number;
  userUsedTokens: number;
  userRemainingTokens: number;
  userCalls: number;
  totalDailyCallLimit: number;
  flamingoCalls: number;
  flamingoDailyLimit: number;
  flamingoRemaining: number;
  comebackCalls: number;
  comebackDailyLimit: number;
  comebackRemaining: number;
  poolExhausted: boolean;
  source: 'supabase' | 'memory' | 'fallback';
}

export type QuotaDenyReason = 'pool_exhausted' | 'user_tokens' | 'model_cap' | 'daily_calls';

export interface QuotaReservationResult {
  allowed: boolean;
  reason?: QuotaDenyReason;
  reservedTokens: number;
  quota: AiQuotaSnapshot;
}

function readPositiveInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function readModelName(raw: string | undefined, fallback: string): string {
  const cleaned = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f]+/g, '').trim().slice(0, 60) : '';
  return cleaned || fallback;
}

export function getAiQuotaConfig(env: NodeJS.ProcessEnv = process.env): AiQuotaConfig {
  const targetUsers = readPositiveInt(env.AI_TARGET_USERS, 100, 1, 100_000);
  const dailyPoolTokens = readPositiveInt(env.AI_DAILY_POOL_TOKENS, 2_500_000, 10_000, 500_000_000);
  const userDailyTokens = Math.max(1_000, Math.floor(dailyPoolTokens / targetUsers));
  const flamingoDailyLimit = readPositiveInt(env.AI_FLAMINGO_DAILY_LIMIT, 25, 1, 500);
  const comebackDailyLimit = readPositiveInt(env.AI_COMEBACK_DAILY_LIMIT, 5, 1, 100);
  return {
    targetUsers,
    dailyPoolTokens,
    userDailyTokens,
    flamingoDailyLimit,
    comebackDailyLimit,
    totalDailyCalls: flamingoDailyLimit + comebackDailyLimit,
  };
}

export function getAiModels(env: NodeJS.ProcessEnv = process.env): Record<AiModelId, AiModelConfig> {
  const quota = getAiQuotaConfig(env);
  const flamingoModel = readModelName(
    env.GEMINI_MODEL_FLAMINGO || env.GEMINI_MODEL,
    'gemini-3.5-flash-lite'
  );
  const comebackModel = readModelName(env.GEMINI_MODEL_COMEBACK, 'gemini-helium');

  return {
    flamingo: {
      id: 'flamingo',
      label: 'Flamingo',
      tagline: 'Talks & planning',
      description: 'Fast conversations, daily check-ins, and habit planning using fewer tokens.',
      tier: 'fast',
      geminiModel: flamingoModel,
      thinkingLevel: 'minimal',
      maxOutputTokens: 480,
      timeoutMs: 20_000,
      reserveTokens: 900,
      dailyCallLimit: quota.flamingoDailyLimit,
      canExecuteActions: false,
    },
    comeback: {
      id: 'comeback',
      label: 'Comeback',
      tagline: 'Actions & roadmaps',
      description: 'Deep reasoning that builds 90-day quit roadmaps and updates habits in your app.',
      tier: 'agent',
      geminiModel: comebackModel,
      thinkingLevel: 'medium',
      maxOutputTokens: 1_400,
      timeoutMs: 45_000,
      reserveTokens: 3_800,
      dailyCallLimit: quota.comebackDailyLimit,
      canExecuteActions: true,
    },
  };
}

export function normalizeModelId(raw: unknown): AiModelId {
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'comeback') return 'comeback';
  return 'flamingo';
}

export function getUtcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(now: Date = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

/**
 * Computes the effective daily token allowance for a user so up to `targetUsers` people can share
 * `dailyPoolTokens` without starving later arrivals or exceeding the global server pool.
 */
export function computeEffectiveUserTokenLimit(params: {
  dailyPoolTokens: number;
  poolUsedTokens: number;
  targetUsers: number;
  activeUsersToday: number;
  userUsedTokens: number;
}): number {
  const { dailyPoolTokens, poolUsedTokens, targetUsers, activeUsersToday, userUsedTokens } = params;
  const baseShare = Math.max(1_000, Math.floor(dailyPoolTokens / Math.max(1, targetUsers)));
  const poolRemaining = Math.max(0, dailyPoolTokens - poolUsedTokens);
  if (poolRemaining <= 0) return userUsedTokens;

  // Before hitting 100 active users, everyone gets their guaranteed baseShare (1/100th of pool).
  // If more than targetUsers arrive on the same day, remaining pool tokens are split fairly.
  if (activeUsersToday > targetUsers) {
    const dynamicShare = Math.max(0, Math.floor(poolRemaining / Math.max(1, activeUsersToday)));
    return Math.min(baseShare, userUsedTokens + dynamicShare);
  }
  return Math.min(baseShare, userUsedTokens + poolRemaining);
}

export interface InteractionUsageLike {
  total_tokens?: number;
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  total_cached_tokens?: number;
}

export interface NormalizedTokenUsage {
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  cachedTokens: number;
  totalTokens: number;
}

export function estimateTokenUsage(
  usage: InteractionUsageLike | undefined | null,
  inputText: string,
  outputText: string
): NormalizedTokenUsage {
  const inputFallback = Math.max(1, Math.ceil(inputText.length / 4));
  const outputFallback = Math.max(1, Math.ceil(outputText.length / 4));

  const inputTokens =
    typeof usage?.total_input_tokens === 'number' && Number.isFinite(usage.total_input_tokens) && usage.total_input_tokens >= 0
      ? Math.round(usage.total_input_tokens)
      : inputFallback;
  const outputTokens =
    typeof usage?.total_output_tokens === 'number' && Number.isFinite(usage.total_output_tokens) && usage.total_output_tokens >= 0
      ? Math.round(usage.total_output_tokens)
      : outputFallback;
  const thoughtTokens =
    typeof usage?.total_thought_tokens === 'number' && Number.isFinite(usage.total_thought_tokens) && usage.total_thought_tokens >= 0
      ? Math.round(usage.total_thought_tokens)
      : 0;
  const cachedTokens =
    typeof usage?.total_cached_tokens === 'number' && Number.isFinite(usage.total_cached_tokens) && usage.total_cached_tokens >= 0
      ? Math.round(usage.total_cached_tokens)
      : 0;
  const rawTotal =
    typeof usage?.total_tokens === 'number' && Number.isFinite(usage.total_tokens) && usage.total_tokens > 0
      ? Math.round(usage.total_tokens)
      : inputTokens + outputTokens + thoughtTokens;

  return {
    inputTokens,
    outputTokens,
    thoughtTokens,
    cachedTokens,
    totalTokens: Math.max(1, rawTotal),
  };
}

export function formatQuotaDeniedMessage(reason: QuotaDenyReason, modelId: AiModelId, quota: AiQuotaSnapshot): string {
  if (reason === 'pool_exhausted') {
    return "Today's shared AI server token pool has been fully used across members. It resets at midnight UTC.";
  }
  if (reason === 'model_cap') {
    if (modelId === 'comeback') {
      return `You used all ${quota.comebackDailyLimit} daily Comeback action runs. Switch to Flamingo for quick talks & planning, or wait until midnight UTC.`;
    }
    return `You used all ${quota.flamingoDailyLimit} daily Flamingo chats. Your allowance resets at midnight UTC.`;
  }
  if (reason === 'daily_calls') {
    return `You reached today's ${quota.totalDailyCallLimit} AI message limit. It resets at midnight UTC.`;
  }
  // user_tokens
  if (modelId === 'comeback' && quota.flamingoRemaining > 0 && quota.userRemainingTokens >= 800) {
    return `Comeback needs more tokens than your ${quota.userRemainingTokens.toLocaleString()} remaining today. Switch to Flamingo to keep chatting, or wait until midnight UTC.`;
  }
  return `You reached your daily limit of ${quota.userDailyLimitTokens.toLocaleString()} tokens (fairly shared across ${quota.targetUsers} users). It resets at midnight UTC.`;
}

// ---------------------------------------------------------------------------
// In-memory fair-share quota tracker (used for local dev & unit tests)
// ---------------------------------------------------------------------------

interface MemoryUserUsage {
  tokensUsed: number;
  calls: number;
  flamingoCalls: number;
  comebackCalls: number;
}

interface MemoryDayState {
  poolTokensUsed: number;
  poolRequests: number;
  users: Map<string, MemoryUserUsage>;
}

const memoryDays = new Map<string, MemoryDayState>();

function getOrCreateMemoryDay(day: string): MemoryDayState {
  // Prune stale days so memory never grows unboundedly
  if (memoryDays.size > 4) {
    for (const k of memoryDays.keys()) {
      if (k !== day) memoryDays.delete(k);
    }
  }
  let state = memoryDays.get(day);
  if (!state) {
    state = { poolTokensUsed: 0, poolRequests: 0, users: new Map() };
    memoryDays.set(day, state);
  }
  return state;
}

function buildMemorySnapshot(
  dayState: MemoryDayState,
  userId: string,
  day: string,
  config: AiQuotaConfig,
  now: Date
): AiQuotaSnapshot {
  const user = dayState.users.get(userId) ?? {
    tokensUsed: 0,
    calls: 0,
    flamingoCalls: 0,
    comebackCalls: 0,
  };
  const activeUsersToday = dayState.users.size;
  const effectiveLimit = computeEffectiveUserTokenLimit({
    dailyPoolTokens: config.dailyPoolTokens,
    poolUsedTokens: dayState.poolTokensUsed,
    targetUsers: config.targetUsers,
    activeUsersToday,
    userUsedTokens: user.tokensUsed,
  });
  const poolRemainingTokens = Math.max(0, config.dailyPoolTokens - dayState.poolTokensUsed);
  const userRemainingTokens = Math.max(0, effectiveLimit - user.tokensUsed);

  return {
    day,
    resetAt: getNextUtcMidnightIso(now),
    targetUsers: config.targetUsers,
    poolLimitTokens: config.dailyPoolTokens,
    poolUsedTokens: dayState.poolTokensUsed,
    poolRemainingTokens,
    activeUsersToday,
    userDailyLimitTokens: config.userDailyTokens,
    userEffectiveLimitTokens: effectiveLimit,
    userUsedTokens: user.tokensUsed,
    userRemainingTokens,
    userCalls: user.calls,
    totalDailyCallLimit: config.totalDailyCalls,
    flamingoCalls: user.flamingoCalls,
    flamingoDailyLimit: config.flamingoDailyLimit,
    flamingoRemaining: Math.max(0, config.flamingoDailyLimit - user.flamingoCalls),
    comebackCalls: user.comebackCalls,
    comebackDailyLimit: config.comebackDailyLimit,
    comebackRemaining: Math.max(0, config.comebackDailyLimit - user.comebackCalls),
    poolExhausted: poolRemainingTokens <= 0,
    source: 'memory',
  };
}

export function getInMemoryQuotaStatus(
  userId: string,
  config: AiQuotaConfig = getAiQuotaConfig(),
  now: Date = new Date()
): AiQuotaSnapshot {
  const day = getUtcDayKey(now);
  const dayState = getOrCreateMemoryDay(day);
  return buildMemorySnapshot(dayState, userId, day, config, now);
}

export function reserveInMemoryQuota(
  userId: string,
  modelId: AiModelId,
  reserveTokens: number,
  config: AiQuotaConfig = getAiQuotaConfig(),
  now: Date = new Date()
): QuotaReservationResult {
  const day = getUtcDayKey(now);
  const dayState = getOrCreateMemoryDay(day);
  let user = dayState.users.get(userId);
  if (!user) {
    user = { tokensUsed: 0, calls: 0, flamingoCalls: 0, comebackCalls: 0 };
    dayState.users.set(userId, user);
  }

  const snapshot = buildMemorySnapshot(dayState, userId, day, config, now);
  const required = Math.max(100, Math.round(reserveTokens));

  if (snapshot.poolRemainingTokens < required) {
    return { allowed: false, reason: 'pool_exhausted', reservedTokens: 0, quota: snapshot };
  }
  if (user.calls >= config.totalDailyCalls) {
    return { allowed: false, reason: 'daily_calls', reservedTokens: 0, quota: snapshot };
  }
  if (modelId === 'flamingo' && user.flamingoCalls >= config.flamingoDailyLimit) {
    return { allowed: false, reason: 'model_cap', reservedTokens: 0, quota: snapshot };
  }
  if (modelId === 'comeback' && user.comebackCalls >= config.comebackDailyLimit) {
    return { allowed: false, reason: 'model_cap', reservedTokens: 0, quota: snapshot };
  }
  if (snapshot.userRemainingTokens < required) {
    return { allowed: false, reason: 'user_tokens', reservedTokens: 0, quota: snapshot };
  }

  user.tokensUsed += required;
  user.calls += 1;
  if (modelId === 'comeback') user.comebackCalls += 1;
  else user.flamingoCalls += 1;
  dayState.poolTokensUsed += required;
  dayState.poolRequests += 1;

  return {
    allowed: true,
    reservedTokens: required,
    quota: buildMemorySnapshot(dayState, userId, day, config, now),
  };
}

export function settleInMemoryQuota(
  userId: string,
  modelId: AiModelId,
  reservedTokens: number,
  actualTokens: number,
  failed: boolean,
  config: AiQuotaConfig = getAiQuotaConfig(),
  now: Date = new Date()
): AiQuotaSnapshot {
  const day = getUtcDayKey(now);
  const dayState = getOrCreateMemoryDay(day);
  const user = dayState.users.get(userId);
  if (user) {
    const reserved = Math.max(0, Math.round(reservedTokens));
    if (failed) {
      user.tokensUsed = Math.max(0, user.tokensUsed - reserved);
      user.calls = Math.max(0, user.calls - 1);
      if (modelId === 'comeback') user.comebackCalls = Math.max(0, user.comebackCalls - 1);
      else user.flamingoCalls = Math.max(0, user.flamingoCalls - 1);
      dayState.poolTokensUsed = Math.max(0, dayState.poolTokensUsed - reserved);
      dayState.poolRequests = Math.max(0, dayState.poolRequests - 1);
    } else {
      const actual = Math.max(1, Math.round(actualTokens));
      const delta = actual - reserved;
      user.tokensUsed = Math.max(0, user.tokensUsed + delta);
      dayState.poolTokensUsed = Math.max(0, dayState.poolTokensUsed + delta);
    }
  }
  return buildMemorySnapshot(dayState, userId, day, config, now);
}

/** Test helper to clear the in-memory store between test runs. */
export function resetInMemoryQuotaStore(): void {
  memoryDays.clear();
}
