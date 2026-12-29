/**
 * Shared by the Vercel functions in /api and by server.ts (local / self-hosted), so both always
 * behave the same. Vercel does not turn folders starting with "_" into public endpoints.
 */
import { GoogleGenAI } from '@google/genai';

export interface ApiReq {
  method?: string;
  body?: unknown;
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
function resolveGeminiApiKey(): string | null {
  for (const raw of [process.env.GEMINI_API_KEY, process.env.Gemini_API_Key, process.env.GOOGLE_API_KEY]) {
    const key = raw?.trim() ?? '';
    if (key.length > 20 && !/^(my_|your_|xxx|changeme)/i.test(key)) return key;
  }
  return null;
}

export function getModel(): string {
  return cleanText(process.env.GEMINI_MODEL, 60, DEFAULT_MODEL);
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

/** Burst limit per server instance. The daily limit is kept in the database (consume_ai_quota). */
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

type AuthResult = { ok: true; userId: string } | { ok: false; code: number; error: string };

/** The AI costs money, so every call needs a real signed-in account. */
async function authenticate(req: ApiReq): Promise<AuthResult> {
  const config = supabaseConfig();
  if (!config) {
    // Local development without Supabase is fine. A deployed app without it must not be an open AI proxy.
    const deployed = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
    return deployed
      ? { ok: false, code: 503, error: 'Accounts are not set up on this server.' }
      : { ok: true, userId: 'local-dev' };
  }
  const token = /^Bearer (.+)$/i.exec(header(req, 'authorization'))?.[1];
  if (!token) return { ok: false, code: 401, error: 'Sign in to use the AI coach.' };
  const headers = {
    apikey: config.key,
    authorization: `Bearer ${token}`,
    'content-type': 'application/json',
  };
  try {
    const res = await fetch(`${config.url}/auth/v1/user`, {
      headers,
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, code: 401, error: 'Your session expired. Sign in again.' };
    const user = (await res.json()) as { id?: string };
    if (!user.id) return { ok: false, code: 401, error: 'Your session expired. Sign in again.' };

    const quota = await fetch(`${config.url}/rest/v1/rpc/consume_ai_quota`, {
      method: 'POST',
      headers,
      body: '{}',
      signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    });
    if (!quota.ok) {
      console.error(`consume_ai_quota failed (${quota.status}). Has supabase/schema.sql been run?`);
      return { ok: false, code: 503, error: 'AI coach is not ready on this server yet.' };
    }
    if ((await quota.json()) !== true) {
      return { ok: false, code: 429, error: 'You have reached today’s AI limit. It resets at midnight UTC.' };
    }
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, code: 503, error: 'Could not check your account. Try again shortly.' };
  }
}

/** Method, key, account and limit checks. Returns null when a response has already been sent. */
export async function beginAiRequest(
  req: ApiReq,
  res: ApiRes
): Promise<{ ai: GoogleGenAI; body: Record<string, unknown> } | null> {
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
  const auth = await authenticate(req);
  if (!auth.ok) {
    res.status(auth.code).json({ error: auth.error });
    return null;
  }
  if (isRateLimited(auth.userId)) {
    res.status(429).json({ error: 'Too many messages. Please pause a moment and try again.' });
    return null;
  }
  let body: unknown = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  return {
    ai: new GoogleGenAI({ apiKey }),
    body: body && typeof body === 'object' ? (body as Record<string, unknown>) : {},
  };
}
