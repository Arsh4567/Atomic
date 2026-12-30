import type { AiChatThread, AiModelId, AssistantMessage } from '../types';

export const CHAT_THREADS_KEY = 'elohabit_ai_threads_v2';
export const LEGACY_CHAT_KEY = 'elohabit_ai_chat_v1';
const MAX_THREADS = 25;
const MAX_MESSAGES_PER_THREAD = 60;

export function createChatThread(model: AiModelId = 'flamingo', nowIso = new Date().toISOString()): AiChatThread {
  return {
    id: `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New chat',
    model,
    messages: [],
    interactionIds: {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function deriveThreadTitle(messages: AssistantMessage[], fallback = 'New chat'): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim().length > 0);
  if (!firstUser) return fallback;
  const compact = firstUser.content.replace(/\s+/g, ' ').trim();
  return compact.length > 44 ? `${compact.slice(0, 44).trimEnd()}…` : compact;
}

function normalizeThread(raw: unknown): AiChatThread | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id.trim()) return null;
  const model: AiModelId = o.model === 'comeback' ? 'comeback' : 'flamingo';
  const messages = Array.isArray(o.messages)
    ? (o.messages.filter((m) => m && typeof m === 'object' && typeof (m as AssistantMessage).content === 'string') as AssistantMessage[]).slice(-MAX_MESSAGES_PER_THREAD)
    : [];
  const rawIds = o.interactionIds && typeof o.interactionIds === 'object' ? (o.interactionIds as Record<string, unknown>) : {};
  const interactionIds: Partial<Record<AiModelId, string>> = {};
  if (typeof rawIds.flamingo === 'string' && rawIds.flamingo.trim()) interactionIds.flamingo = rawIds.flamingo;
  if (typeof rawIds.comeback === 'string' && rawIds.comeback.trim()) interactionIds.comeback = rawIds.comeback;
  const nowIso = new Date().toISOString();
  return {
    id: o.id,
    title: typeof o.title === 'string' && o.title.trim() ? o.title.slice(0, 60) : deriveThreadTitle(messages),
    model,
    messages,
    interactionIds,
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : nowIso,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : nowIso,
  };
}

export function loadChatThreads(): AiChatThread[] {
  if (typeof window === 'undefined') return [];
  try {
    const rawV2 = window.localStorage.getItem(CHAT_THREADS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as unknown;
      if (Array.isArray(parsed)) {
        const list = parsed.map(normalizeThread).filter((t): t is AiChatThread => Boolean(t));
        if (list.length > 0) return list.slice(0, MAX_THREADS);
      }
    }

    // One-time migration from legacy single-drawer chat history
    const rawLegacy = window.localStorage.getItem(LEGACY_CHAT_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as { messages?: unknown; interactionId?: unknown };
      if (Array.isArray(parsed.messages)) {
        const meaningful = (parsed.messages as AssistantMessage[]).filter(
          (m) => m && typeof m === 'object' && typeof m.content === 'string' && m.id !== 'welcome'
        );
        if (meaningful.length > 0) {
          const nowIso = new Date().toISOString();
          const migrated: AiChatThread = {
            id: `t_legacy_${Date.now().toString(36)}`,
            title: deriveThreadTitle(meaningful, 'Earlier conversation'),
            model: 'flamingo',
            messages: meaningful.slice(-MAX_MESSAGES_PER_THREAD),
            interactionIds:
              typeof parsed.interactionId === 'string' && parsed.interactionId
                ? { flamingo: parsed.interactionId }
                : {},
            createdAt: meaningful[0]?.createdAt || nowIso,
            updatedAt: meaningful[meaningful.length - 1]?.createdAt || nowIso,
          };
          return [migrated];
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function saveChatThreads(threads: AiChatThread[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = threads
      .slice(0, MAX_THREADS)
      .map((t) => ({
        ...t,
        messages: t.messages.slice(-MAX_MESSAGES_PER_THREAD),
      }));
    window.localStorage.setItem(CHAT_THREADS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMins = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
