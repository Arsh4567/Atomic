/**
 * Shared by the Vercel functions in /api and by server.ts (local / self-hosted), so both always
 * behave the same. Vercel does not turn folders starting with "_" into public endpoints.
 */
import { GoogleGenAI } from '@google/genai';
import {
  getAiModels,
  getAiQuotaConfig,
  getInMemoryQuotaStatus,
  getNextUtcMidnightIso,
  getUtcDayKey,
  reserveInMemoryQuota,
  settleInMemoryQuota,
  type AiModelId,
  type AiQuotaSnapshot,
  type QuotaDenyReason,
  type QuotaReservationResult,
} from './models.js';

export interface ApiReq {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

export interface ApiRes {
  status: (code: number) => ApiRes;
  json: (payload: Record<string, unknown>) => unknown;
  setHeader: (name: string, value: string) => unknown;
  end: () => unknown;
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 25;
const AUTH_TIMEOUT_MS = 5_000;

/** Server-only names. A key under a VITE_ or NEXT_PUBLIC_ name would end up in the browser bundle. */
export function resolveGeminiApiKey(): string | null {
  for (const raw of [process.env.GEMINI_API_KEY, process.env.Gemini_API_Key, process.env.GOOGLE_API_KEY]) {
    const key = raw?.trim() ?? '';
    if (key.length > 20 && !/^(my_|your_|xxx|changeme)/i.test(key)) return key;
  }
  return null;
}

export function getModel(): string {
  return cleanText(process.env.GEMINI_MODEL_FLAMINGO || process.env.GEMINI_MODEL, 60, DEFAULT_MODEL);
}

export function cleanText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    // User text is placed between tags in the prompt: do not let it close them
    .replace(/<\/?(ctx|msg|diagnostic)[^>]*>/gi, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function cleanMarkdownText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, '')
    .replace(/<\/?(ctx|msg|diagnostic)[^>]*>/gi, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export function cleanList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean);
}

export function safeNum(v: unknown, min: number, max: number, fb = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fb;
}

const hits = new Map<string, number[]>();

/** Burst limit per server instance. The daily limit is kept in the database (reserve_ai_quota / consume_ai_quota). */
function isRateLimited(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  const limited = recent.length >= RATE_MAX;
  if (!limited) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 500) {
    for (const [k, list] of hits) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) hits.delete(k);
    }
  }
  return limited;
}

function header(req: ApiReq, name: string): string {
  const value = req.headers[name];
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function supabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return /^https?:\/\//.test(url) && !/YOUR_/.test(url + key) && key ? { url, key } : null;
}

export interface VerifiedSession {
  userId: string;
  token: string;
  config: { url: string; key: string } | null;
}

type SessionResult = { ok: true; session: VerifiedSession } | { ok: false; code: number; error: string };

function isJwtVisiblyExpired(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { exp?: number };
    return typeof payload.exp === 'number' && payload.exp * 1000 < Date.now() - 5_000;
  } catch {
    return false;
  }
}

/** Verify the signed-in account without charging quota (used by GET /api/assistant and model-aware POST). */
export async function verifySession(req: ApiReq): Promise<SessionResult> {
  const config = supabaseConfig();
  if (!config) {
    const deployed = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
    return deployed
      ? { ok: false, code: 503, error: 'Accounts are not set up on this server.' }
      : { ok: true, session: { userId: 'local-dev', token: '', config: null } };
  }
  const token = /^Bearer (.+)$/i.exec(header(req, 'authorization'))?.[1];
  if (!token) return { ok: false, code: 401, error: 'Sign in to use the AI coach.' };
  // Fast-fail expired tokens locally to avoid unnecessary Auth API round-trips
  if (isJwtVisiblyExpired(token)) {
    return { ok: false, code: 401, error: 'Your session expired. Sign in again.' };
  }
  try {
    const res = await fetch(`${config.url}/auth/v1/user`, {
      headers: {
        apikey: config.key,
        authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, code: 401, error: 'Your session expired. Sign in again.' };
    const user = (await res.json()) as { id?: string };
    if (!user.id) return { ok: false, code: 401, error: 'Your session expired. Sign in again.' };
    return { ok: true, session: { userId: user.id, token, config } };
  } catch {
    return { ok: false, code: 503, error: 'Could not check your account. Try again shortly.' };
  }
}

function supabaseHeaders(session: VerifiedSession): Record<string, string> {
  return {
    apikey: session.config!.key,
    authorization: `Bearer ${session.token}`,
    'content-type': 'application/json',
  };
}

function parseRpcQuotaSnapshot(raw: unknown, fallback: AiQuotaSnapshot): AiQuotaSnapshot {
  if (!raw || typeof raw !== 'object') return fallback;
  const o = raw as Record<string, unknown>;
  const num = (k: string, fb: number) => {
    const n = Number(o[k]);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fb;
  };
  return {
    day: typeof o.day === 'string' && o.day ? o.day : fallback.day,
    resetAt: typeof o.resetAt === 'string' && o.resetAt ? o.resetAt : fallback.resetAt,
    targetUsers: Math.max(1, num('targetUsers', fallback.targetUsers)),
    poolLimitTokens: num('poolLimitTokens', fallback.poolLimitTokens),
    poolUsedTokens: num('poolUsedTokens', fallback.poolUsedTokens),
    poolRemainingTokens: num('poolRemainingTokens', fallback.poolRemainingTokens),
    activeUsersToday: num('activeUsersToday', fallback.activeUsersToday),
    userDailyLimitTokens: num('userDailyLimitTokens', fallback.userDailyLimitTokens),
    userEffectiveLimitTokens: num('userEffectiveLimitTokens', fallback.userEffectiveLimitTokens),
    userUsedTokens: num('userUsedTokens', fallback.userUsedTokens),
    userRemainingTokens: num('userRemainingTokens', fallback.userRemainingTokens),
    userCalls: num('userCalls', fallback.userCalls),
    totalDailyCallLimit: num('totalDailyCallLimit', fallback.totalDailyCallLimit),
    flamingoCalls: num('flamingoCalls', fallback.flamingoCalls),
    flamingoDailyLimit: num('flamingoDailyLimit', fallback.flamingoDailyLimit),
    flamingoRemaining: num('flamingoRemaining', fallback.flamingoRemaining),
    comebackCalls: num('comebackCalls', fallback.comebackCalls),
    comebackDailyLimit: num('comebackDailyLimit', fallback.comebackDailyLimit),
    comebackRemaining: num('comebackRemaining', fallback.comebackRemaining),
    poolExhausted: Boolean(o.poolExhausted),
    source: 'supabase',
  };
}

export function buildDefaultQuotaFallback(source: 'fallback' = 'fallback'): AiQuotaSnapshot {
  const cfg = getAiQuotaConfig();
  return {
    day: getUtcDayKey(),
    resetAt: getNextUtcMidnightIso(),
    targetUsers: cfg.targetUsers,
    poolLimitTokens: cfg.dailyPoolTokens,
    poolUsedTokens: 0,
    poolRemainingTokens: cfg.dailyPoolTokens,
    activeUsersToday: 0,
    userDailyLimitTokens: cfg.userDailyTokens,
    userEffectiveLimitTokens: cfg.userDailyTokens,
    userUsedTokens: 0,
    userRemainingTokens: cfg.userDailyTokens,
    userCalls: 0,
    totalDailyCallLimit: cfg.totalDailyCalls,
    flamingoCalls: 0,
    flamingoDailyLimit: cfg.flamingoDailyLimit,
    flamingoRemaining: cfg.flamingoDailyLimit,
    comebackCalls: 0,
    comebackDailyLimit: cfg.comebackDailyLimit,
    comebackRemaining: cfg.comebackDailyLimit,
    poolExhausted: false,
    source,
  };
}

export async function fetchQuotaStatus(session: VerifiedSession): Promise<AiQuotaSnapshot> {
  const cfg = getAiQuotaConfig();
  if (!session.config) {
    return getInMemoryQuotaStatus(session.userId, cfg);
  }
  const fallback = buildDefaultQuotaFallback();
  try {
    const res = await fetch(`${session.config.url}/rest/v1/rpc/get_ai_quota_status`, {
      method: 'POST',
      headers: supabaseHeaders(session),
      body: '{}',
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!res.ok) {
      if (res.status !== 404) {
        console.error(`get_ai_quota_status failed (${res.status}). Has supabase/schema.sql been re-run?`);
      }
      return fallback;
    }
    const data = await res.json();
    return parseRpcQuotaSnapshot(data, fallback);
  } catch {
    return fallback;
  }
}

export async function reserveModelQuota(
  session: VerifiedSession,
  modelId: AiModelId
): Promise<
  | { ok: true; reservationId?: string; reservedTokens: number; quota: AiQuotaSnapshot; usedLegacyRpc?: boolean }
  | { ok: false; code: number; error: string; reason?: QuotaDenyReason; quota?: AiQuotaSnapshot }
> {
  const cfg = getAiQuotaConfig();
  const model = getAiModels()[modelId];

  if (!session.config) {
    const res: QuotaReservationResult = reserveInMemoryQuota(session.userId, modelId, model.reserveTokens, cfg);
    if (!res.allowed) {
      return {
        ok: false,
        code: 429,
        error: 'Quota exceeded.',
        reason: res.reason,
        quota: res.quota,
      };
    }
    return { ok: true, reservedTokens: res.reservedTokens, quota: res.quota };
  }

  try {
    const rpcRes = await fetch(`${session.config.url}/rest/v1/rpc/reserve_ai_quota`, {
      method: 'POST',
      headers: supabaseHeaders(session),
      body: JSON.stringify({ p_model: modelId }),
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });

    if (rpcRes.status === 404) {
      console.warn('reserve_ai_quota not found; falling back to legacy consume_ai_quota.');
      const legacy = await fetch(`${session.config.url}/rest/v1/rpc/consume_ai_quota`, {
        method: 'POST',
        headers: supabaseHeaders(session),
        body: '{}',
        signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
      });
      if (!legacy.ok) {
        return { ok: false, code: 503, error: 'AI coach is not ready on this server yet.' };
      }
      if ((await legacy.json()) !== true) {
        return {
          ok: false,
          code: 429,
          error: 'You have reached today’s AI limit. It resets at midnight UTC.',
          reason: 'daily_calls',
        };
      }
      return { ok: true, reservedTokens: model.reserveTokens, quota: buildDefaultQuotaFallback(), usedLegacyRpc: true };
    }

    if (!rpcRes.ok) {
      console.error(`reserve_ai_quota failed (${rpcRes.status}). Has supabase/schema.sql been run?`);
      return { ok: false, code: 503, error: 'AI coach is not ready on this server yet.' };
    }

    const payload = (await rpcRes.json()) as {
      allowed?: boolean;
      reason?: QuotaDenyReason;
      reservationId?: string;
      reservedTokens?: number;
      quota?: unknown;
    };
    const fallback = buildDefaultQuotaFallback();
    const quota = parseRpcQuotaSnapshot(payload.quota, fallback);

    if (!payload.allowed) {
      return {
        ok: false,
        code: 429,
        error: 'Quota exceeded.',
        reason: payload.reason ?? 'user_tokens',
        quota,
      };
    }

    return {
      ok: true,
      reservationId: typeof payload.reservationId === 'string' ? payload.reservationId : undefined,
      reservedTokens:
        typeof payload.reservedTokens === 'number' && payload.reservedTokens > 0
          ? Math.round(payload.reservedTokens)
          : model.reserveTokens,
      quota,
    };
  } catch {
    return { ok: false, code: 503, error: 'Could not check your AI allowance. Try again shortly.' };
  }
}

export async function settleModelQuota(
  session: VerifiedSession,
  modelId: AiModelId,
  reservationId: string | undefined,
  reservedTokens: number,
  actualTokens: number,
  failed: boolean,
  usedLegacyRpc = false
): Promise<AiQuotaSnapshot> {
  const cfg = getAiQuotaConfig();
  if (!session.config) {
    return settleInMemoryQuota(session.userId, modelId, reservedTokens, actualTokens, failed, cfg);
  }
  const fallback = buildDefaultQuotaFallback();
  if (usedLegacyRpc || !reservationId) return fallback;

  try {
    const rpcRes = await fetch(`${session.config.url}/rest/v1/rpc/settle_ai_quota`, {
      method: 'POST',
      headers: supabaseHeaders(session),
      body: JSON.stringify({
        p_reservation_id: reservationId,
        p_actual_tokens: Math.max(0, Math.round(actualTokens)),
        p_failed: failed,
      }),
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!rpcRes.ok) return fallback;
    return parseRpcQuotaSnapshot(await rpcRes.json(), fallback);
  } catch {
    return fallback;
  }
}

export function parseJsonBody(rawBody: unknown): Record<string, unknown> {
  let body: unknown = rawBody;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

export function checkRateLimit(userId: string): boolean {
  return isRateLimited(userId);
}

/** Method, key, account and legacy limit checks (used by /api/onboarding). Returns null when a response has already been sent. */
export async function beginAiRequest(
  req: ApiReq,
  res: ApiRes,
  options?: { skipQuota?: boolean }
): Promise<{ ai: GoogleGenAI; body: Record<string, unknown>; session: VerifiedSession } | null> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    if (req.method === 'OPTIONS') res.status(204).end();
    else res.status(405).json({ error: 'Method not allowed.' });
    return null;
  }
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured on the server.' });
    return null;
  }
  const auth = await verifySession(req);
  if (!auth.ok) {
    res.status(auth.code).json({ error: auth.error });
    return null;
  }
  if (!options?.skipQuota && auth.session.config) {
    try {
      const quota = await fetch(`${auth.session.config.url}/rest/v1/rpc/consume_ai_quota`, {
        method: 'POST',
        headers: supabaseHeaders(auth.session),
        body: '{}',
        signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
      });
      if (!quota.ok) {
        console.error(`consume_ai_quota failed (${quota.status}). Has supabase/schema.sql been run?`);
        res.status(503).json({ error: 'AI coach is not ready on this server yet.' });
        return null;
      }
      if ((await quota.json()) !== true) {
        res.status(429).json({ error: 'You have reached today’s AI limit. It resets at midnight UTC.' });
        return null;
      }
    } catch {
      res.status(503).json({ error: 'Could not check your account. Try again shortly.' });
      return null;
    }
  }
  if (isRateLimited(auth.session.userId)) {
    res.status(429).json({ error: 'Too many messages. Please pause a moment and try again.' });
    return null;
  }
  return {
    ai: new GoogleGenAI({ apiKey }),
    body: parseJsonBody(req.body),
    session: auth.session,
  };
}
