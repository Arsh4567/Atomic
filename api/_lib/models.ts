/**
 * Server-side model registry and fair-share token-only quota engine for Flamingo & Comeback.
 * Self-contained inside api/_lib so Vercel serverless functions can bundle it without importing src/.
 *
 * Raw token budgets stay strictly on the server: clients receive only percentages and availability flags.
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
  canExecuteActions: boolean;
}

export interface AiQuotaConfig {
  targetUsers: number;
  dailyPoolTokens: number;
  userDailyTokens: number;
}

export interface AiQuotaSnapshot {
  day: string;
  resetAt: string;
  usedPercent: number;
  remainingPercent: number;
  flamingoAvailable: boolean;
  comebackAvailable: boolean;
  poolExhausted: boolean;
  source: 'supabase' | 'memory' | 'fallback';
}

export type QuotaDenyReason = 'pool_exhausted' | 'user_tokens';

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
  return {
    targetUsers,
    dailyPoolTokens,
    userDailyTokens,
  };
}

export function getAiModels(env: NodeJS.ProcessEnv = process.env): Record<AiModelId, AiModelConfig> {
  const flamingoModel = readModelName(
    env.GEMINI_MODEL_FLAMINGO || env.GEMINI_MODEL,
    'gemini-3.5-flash-lite'
  );
  const comebackModel = readModelName(env.GEMINI_MODEL_COMEBACK, 'gemini-helium');

  return {
    flamingo: {
      id: 'flamingo',
      label: 'Flamingo',
      tagline: 'Fast for talks & planning',
      description: 'Light, quick replies for everyday coaching and planning.',
      tier: 'fast',
      geminiModel: flamingoModel,
      thinkingLevel: 'minimal',
      maxOutputTokens: 480,
      timeoutMs: 20_000,
      reserveTokens: 900,
      canExecuteActions: false,
    },
    comeback: {
      id: 'comeback',
      label: 'Comeback',
      tagline: 'Deeper thinking & actions',
      description: 'Builds 90-day roadmaps and updates habits directly in EloHabit.',
      tier: 'agent',
      geminiModel: comebackModel,
      thinkingLevel: 'medium',
      maxOutputTokens: 1_400,
      timeoutMs: 45_000,
      reserveTokens: 3_800,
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
    return 'Daily capacity is full right now. Please try again after midnight UTC.';
  }
  if (modelId === 'comeback' && quota.flamingoAvailable) {
    return `You have ${quota.remainingPercent}% left today — enough for quick chats with Flamingo, just below what Comeback needs for actions.`;
  }
  return "You've reached 100% of your daily allowance. It refreshes at midnight UTC.";
}

// ---------------------------------------------------------------------------
// In-memory token-only fair-share quota tracker (used for local dev & unit tests)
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
  const models = getAiModels();
  const flamingoReserve = models.flamingo.reserveTokens;
  const comebackReserve = models.comeback.reserveTokens;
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
  const poolRemaining = Math.max(0, config.dailyPoolTokens - dayState.poolTokensUsed);
  const userRemaining = Math.max(0, effectiveLimit - user.tokensUsed);

  let usedPercent = Math.min(100, Math.max(0, Math.round((user.tokensUsed / Math.max(1, config.userDailyTokens)) * 100)));
  let remainingPercent = Math.max(0, Math.min(100, 100 - usedPercent));
  const poolExhausted = poolRemaining < flamingoReserve;
  if (poolExhausted) {
    usedPercent = 100;
    remainingPercent = 0;
  }

  return {
    day,
    resetAt: getNextUtcMidnightIso(now),
    usedPercent,
    remainingPercent,
    flamingoAvailable: poolRemaining >= flamingoReserve && userRemaining >= flamingoReserve,
    comebackAvailable: poolRemaining >= comebackReserve && userRemaining >= comebackReserve,
    poolExhausted,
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

/** Pure token-based reservation — no daily chat-count caps. */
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

  const required = Math.max(100, Math.round(reserveTokens));
  const poolRemaining = Math.max(0, config.dailyPoolTokens - dayState.poolTokensUsed);
  const effectiveLimit = computeEffectiveUserTokenLimit({
    dailyPoolTokens: config.dailyPoolTokens,
    poolUsedTokens: dayState.poolTokensUsed,
    targetUsers: config.targetUsers,
    activeUsersToday: dayState.users.size,
    userUsedTokens: user.tokensUsed,
  });
  const userRemaining = Math.max(0, effectiveLimit - user.tokensUsed);

  if (poolRemaining < required) {
    return {
      allowed: false,
      reason: 'pool_exhausted',
      reservedTokens: 0,
      quota: buildMemorySnapshot(dayState, userId, day, config, now),
    };
  }
  if (userRemaining < required) {
    return {
      allowed: false,
      reason: 'user_tokens',
      reservedTokens: 0,
      quota: buildMemorySnapshot(dayState, userId, day, config, now),
    };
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
