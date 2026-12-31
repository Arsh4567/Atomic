import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Eye,
  PanelLeft,
  Sparkle,
  SquarePen,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { AI_MODELS_META, AI_MODEL_ORDER, formatResetCountdown } from '../data/aiModels';
import { getProgression } from '../engine/missionsEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { useDialog } from '../hooks/useDialog';
import { getAccessToken } from '../lib/supabase';
import {
  createChatThread,
  deriveThreadTitle,
  formatRelativeTime,
  loadChatThreads,
  saveChatThreads,
} from '../services/aiChatStore';
import {
  applyHabitActions,
  buildCompactAssignedHabits,
  restoreHabitUndoSnapshot,
  selectLibraryMatches,
  type AiHabitAction,
  type HabitUndoSnapshot,
} from '../services/aiHabitActions';
import type { AuthRole } from '../services/permissions';
import type {
  AiChatThread,
  AiModelId,
  AiQuotaSnapshot,
  AiRoadmapPreview,
  AssistantMessage,
  UserState,
} from '../types';
import type { AppTab } from './Navigation';
import { ModelBadgeIcon } from './ai/ModelBadgeIcon';
import { QuotaPanel } from './ai/QuotaPanel';
import { RoadmapPreviewCard } from './ai/RoadmapPreviewCard';
import { SafeMarkdown } from './ai/SafeMarkdown';

interface AiAssistantDrawerProps {
  open: boolean;
  state: UserState;
  role?: AuthRole;
  displayName?: string;
  phaseInfo?: CircadianPhaseInfo;
  onUpdateUserState?: (nextState: UserState, toastText?: string) => void;
  onOpenTab?: (tab: AppTab) => void;
  onClose: () => void;
}

function buildLocalReply(
  prompt: string,
  model: AiModelId,
  state: UserState,
  pendingNames: string[],
  isGuest: boolean
): string {
  const q = prompt.toLowerCase();
  const prog = getProgression(state);
  const doneToday = Object.keys(state.today.completedDeltas).length;

  if (q.includes('show') || q.includes('list') || q.includes('my habit')) {
    const map = new Map(state.catalog.map((h) => [h.id, h]));
    const lines = state.assignedHabitIds
      .map((id) => map.get(id))
      .filter((h): h is NonNullable<typeof h> => Boolean(h))
      .map((h) => {
        const done = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id);
        return `- ${done ? '**[Done]**' : '**[Next]**'} ${h.name} (${h.timeNeeded})`;
      });
    return lines.length > 0
      ? lines.join('\n')
      : 'You have no active habits yet. Add one on Today or ask **Comeback** after signing in.';
  }
  if (q.includes('roadmap') || q.includes('quit')) {
    if (model === 'flamingo') {
      return (
        'I can help you think through triggers, rules, and healthy swaps here.\n\n' +
        'To build and save a 90-day roadmap in the app, switch to **Comeback**' +
        (isGuest ? ' after signing in.' : '.')
      );
    }
    return isGuest
      ? 'Sign in to let **Comeback** generate a personalized 90-day roadmap right in the app, or start one manually in **Roadmap**.'
      : 'Live AI is offline right now. You can start a guided 90-day roadmap anytime in the **Roadmap** tab.';
  }
  if (q.includes('scroll') || q.includes('urge') || q.includes('distract')) {
    return (
      'When an urge spikes:\n' +
      '- Open **Urge help** for the 3-minute wave reset.\n' +
      '- Put your phone across the room and drink a glass of water.\n' +
      '- Start a **15m Focus** sprint to regain momentum.'
    );
  }
  if (q.includes('freeze') || q.includes('save')) {
    return `You have **${state.freezes}/5** Streak Freezes. Check **Missions** to earn more.`;
  }
  if (q.includes('xp') || q.includes('elo') || q.includes('streak') || q.includes('progress')) {
    return (
      `- **${Math.round(state.elo)} Elo** · **${state.streak}-day streak** (best ${state.longestStreak}d)\n` +
      `- **Level ${prog.level}** (${prog.xp} XP)\n` +
      `- **${doneToday}/${state.assignedHabitIds.length}** habits done today`
    );
  }
  if (pendingNames.length > 0) {
    return `You finished **${doneToday}/${state.assignedHabitIds.length}** today. A calm next step is **${pendingNames[0]}**.`;
  }
  return state.assignedHabitIds.length === 0
    ? 'Tap **+ Add habit** on Today to set up your first habit.'
    : `All **${state.assignedHabitIds.length}** habits are done for today. Rest well and protect your streak.`;
}

/** Handles pure factual readouts locally with zero API calls and zero allowance used. */
function tryInstantLocalAnswer(prompt: string, state: UserState): string | null {
  const q = prompt.trim().toLowerCase().replace(/[?!.]+$/g, '');
  if (/^(show|list|view|what are)\s+(all\s+)?my\s+(active\s+|daily\s+)?habits?$/.test(q)) {
    const map = new Map(state.catalog.map((h) => [h.id, h]));
    const lines = state.assignedHabitIds
      .map((id) => map.get(id))
      .filter((h): h is NonNullable<typeof h> => Boolean(h))
      .map((h) => {
        const done = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id);
        return `- ${done ? '**[Done]**' : '**[Next]**'} ${h.name} (${h.timeNeeded})`;
      });
    return lines.length > 0
      ? `Here are your active habits:\n${lines.join('\n')}`
      : 'You have no active habits yet. Ask **Comeback** to add one, or tap **+ Add habit** on Today.';
  }
  if (/^(how many|check|show)\s+(my\s+)?(streak\s+)?freezes?$/.test(q)) {
    return `You have **${state.freezes}/5** Streak Freezes available.`;
  }
  if (/^(check|show|what is)\s+(my\s+)?(streak|elo|rating|xp|stats)(\s*(&|and)\s*(streak|elo|rating|xp|stats))?$/.test(q)) {
    const prog = getProgression(state);
    const doneToday = Object.keys(state.today.completedDeltas).length;
    return (
      `- **${Math.round(state.elo)} Elo** · **${state.streak}-day streak** (best ${state.longestStreak}d)\n` +
      `- **Level ${prog.level}** (${prog.xp} XP) · **${state.freezes}/5** Freezes\n` +
      `- **${doneToday}/${state.assignedHabitIds.length}** habits done today`
    );
  }
  return null;
}

/** Tiny SVG circular ring showing remaining percentage without exposing any raw budget. */
function PercentRing({ percent }: { percent: number }) {
  const safe = Math.min(100, Math.max(0, percent));
  const r = 6;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safe / 100);
  const strokeColor =
    safe <= 10 ? '#f43f5e' : safe <= 30 ? '#f59e0b' : 'var(--ai-accent)';
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="-rotate-90 shrink-0" aria-hidden="true">
      <circle cx="8" cy="8" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="2" />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 450ms ease' }}
      />
    </svg>
  );
}

export function AiAssistantDrawer({
  open,
  state,
  role = 'member',
  displayName,
  onUpdateUserState,
  onOpenTab,
  onClose,
}: AiAssistantDrawerProps) {
  const isGuest = role === 'guest';
  const composerId = useId();
  const modelMenuId = useId();
  const quotaPopoverId = useId();

  const initialThreads = useMemo(() => loadChatThreads(), []);
  const [threads, setThreads] = useState<AiChatThread[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(initialThreads[0]?.id ?? null);
  const [selectedModel, setSelectedModel] = useState<AiModelId>(initialThreads[0]?.model ?? 'flamingo');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [quotaMenuOpen, setQuotaMenuOpen] = useState(false);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [liveThinkingOpen, setLiveThinkingOpen] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingModel, setLoadingModel] = useState<AiModelId>('flamingo');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [quota, setQuota] = useState<AiQuotaSnapshot | null>(null);
  const [keyMissing, setKeyMissing] = useState(false);
  const [notice, setNotice] = useState<{ text: string; suggestFlamingo?: boolean } | null>(null);
  const [undoMap, setUndoMap] = useState<Record<string, HabitUndoSnapshot>>({});

  const stateRef = useRef(state);
  stateRef.current = state;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const modelWrapRef = useRef<HTMLDivElement | null>(null);
  const quotaWrapRef = useRef<HTMLDivElement | null>(null);
  const lastQuotaFetchRef = useRef<number>(0);
  const lastSentHabitsDigestRef = useRef<string>('');

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );
  const messages = activeThread?.messages ?? [];
  const activeMeta = AI_MODELS_META[selectedModel];
  const loadingMeta = AI_MODELS_META[loadingModel];

  const habitNames = useMemo(() => {
    const map = new Map(state.catalog.map((h) => [h.id, h.name]));
    const pending: string[] = [];
    const completed: string[] = [];
    for (const id of state.assignedHabitIds) {
      const name = map.get(id);
      if (!name) continue;
      if (Object.prototype.hasOwnProperty.call(state.today.completedDeltas, id)) completed.push(name);
      else pending.push(name);
    }
    return { pending, completed };
  }, [state.catalog, state.assignedHabitIds, state.today.completedDeltas]);

  useDialog(open, panelRef, () => {
    if (modelMenuOpen) {
      setModelMenuOpen(false);
      return;
    }
    if (quotaMenuOpen) {
      setQuotaMenuOpen(false);
      return;
    }
    onClose();
  });

  useEffect(() => {
    saveChatThreads(threads);
  }, [threads]);

  useEffect(() => {
    if (!modelMenuOpen && !quotaMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (modelMenuOpen && modelWrapRef.current && !modelWrapRef.current.contains(target)) {
        setModelMenuOpen(false);
      }
      if (quotaMenuOpen && quotaWrapRef.current && !quotaWrapRef.current.contains(target)) {
        setQuotaMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [modelMenuOpen, quotaMenuOpen]);

  const refreshQuota = useCallback(
    async (force = false) => {
      if (isGuest) return;
      const now = Date.now();
      if (!force && now - lastQuotaFetchRef.current < 60_000) return;
      lastQuotaFetchRef.current = now;
      try {
        const token = await getAccessToken();
        const res = await fetch('/api/assistant', {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          lastQuotaFetchRef.current = 0;
          return;
        }
        const data = (await res.json()) as { keyConfigured?: boolean; quota?: AiQuotaSnapshot };
        if (typeof data.keyConfigured === 'boolean') setKeyMissing(!data.keyConfigured);
        if (data.quota) setQuota(data.quota);
      } catch {
        lastQuotaFetchRef.current = 0;
      }
    },
    [isGuest]
  );

  useEffect(() => {
    if (open) {
      void refreshQuota();
      window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 80);
    }
  }, [open, refreshQuota]);

  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => setElapsedMs(Date.now() - start), 200);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, messages.length, loading]);

  if (!open) return null;

  const ensureThread = (model: AiModelId): AiChatThread => {
    const existing = threads.find((t) => t.id === activeThreadId);
    if (existing) return existing;
    const created = createChatThread(model);
    setThreads((prev) => [created, ...prev]);
    setActiveThreadId(created.id);
    return created;
  };

  const handleNewChat = (modelOverride?: AiModelId) => {
    setSelectedModel(modelOverride ?? selectedModel);
    setActiveThreadId(null);
    setNotice(null);
    setModelMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
    textareaRef.current?.focus({ preventScroll: true });
  };

  const handleSelectThread = (thread: AiChatThread) => {
    setActiveThreadId(thread.id);
    setSelectedModel(thread.model);
    setNotice(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      if (activeThreadId === threadId) {
        setActiveThreadId(next[0]?.id ?? null);
        if (next[0]) setSelectedModel(next[0].model);
      }
      return next;
    });
  };

  const handleSwitchModel = (model: AiModelId) => {
    setSelectedModel(model);
    setModelMenuOpen(false);
    setNotice(null);
    if (activeThreadId) {
      setThreads((prev) => prev.map((t) => (t.id === activeThreadId ? { ...t, model } : t)));
    }
  };

  const appendMessageToThread = (
    threadId: string,
    msg: AssistantMessage,
    opts?: { interactionId?: string | null; modelUsed?: AiModelId }
  ) => {
    const nowIso = new Date().toISOString();
    setThreads((prev) => {
      const exists = prev.some((t) => t.id === threadId);
      const base = exists ? prev : [createChatThread(opts?.modelUsed ?? selectedModel, nowIso), ...prev];
      const updated = base.map((t) => {
        if (t.id !== threadId) return t;
        const nextMsgs = [...t.messages, msg];
        return {
          ...t,
          messages: nextMsgs,
          title: t.title === 'New chat' ? deriveThreadTitle(nextMsgs) : t.title,
          model: opts?.modelUsed ?? t.model,
          interactionIds:
            opts?.interactionId && opts.modelUsed
              ? { ...t.interactionIds, [opts.modelUsed]: opts.interactionId }
              : t.interactionIds,
          updatedAt: nowIso,
        };
      });
      updated.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return updated;
    });
  };

  const handleUndo = (messageId: string) => {
    const snap = undoMap[messageId];
    if (!snap || !onUpdateUserState) return;
    const restored = restoreHabitUndoSnapshot(stateRef.current, snap);
    onUpdateUserState(restored, snap.roadmapChanged ? 'Reverted roadmap' : 'Reverted change');
    setUndoMap((prev) => {
      const copy = { ...prev };
      delete copy[messageId];
      return copy;
    });
    if (activeThreadId) {
      appendMessageToThread(activeThreadId, {
        id: `u_undo_${Date.now()}`,
        role: 'assistant',
        content: snap.roadmapChanged
          ? 'Undid the roadmap change and restored your previous plan.'
          : 'Undid that change and restored your previous habits.',
        createdAt: new Date().toISOString(),
        source: 'local',
        model: 'comeback',
      });
    }
  };

  const handleCopy = async (messageId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(messageId);
      window.setTimeout(() => setCopiedId((prev) => (prev === messageId ? null : prev)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleOpenRoadmap = () => {
    if (onOpenTab) {
      onOpenTab('roadmap');
      onClose();
    }
  };

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;

    const modelToUse = selectedModel;
    const thread = ensureThread(modelToUse);
    const threadId = thread.id;
    const prevInteractionId = thread.interactionIds[modelToUse];

    appendMessageToThread(
      threadId,
      {
        id: `u_${Date.now()}`,
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
        model: modelToUse,
      },
      { modelUsed: modelToUse }
    );
    setInput('');
    setNotice(null);
    setLiveThinkingOpen(modelToUse === 'comeback');
    setLoading(true);
    setLoadingModel(modelToUse);

    const instantReply = tryInstantLocalAnswer(text, stateRef.current);
    if (instantReply) {
      appendMessageToThread(threadId, {
        id: `a_fast_${Date.now()}`,
        role: 'assistant',
        content: instantReply,
        createdAt: new Date().toISOString(),
        source: 'local',
        model: modelToUse,
        latencyMs: 0,
      });
      setLoading(false);
      return;
    }

    if (isGuest) {
      window.setTimeout(() => {
        appendMessageToThread(threadId, {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: buildLocalReply(text, modelToUse, stateRef.current, habitNames.pending, true),
          createdAt: new Date().toISOString(),
          source: 'local',
          model: modelToUse,
        });
        setLoading(false);
      }, modelToUse === 'comeback' ? 480 : 240);
      return;
    }

    // Pure token-based pre-flight check (never chat-count caps)
    if (quota && quota.source !== 'fallback') {
      const available = modelToUse === 'comeback' ? quota.comebackAvailable : quota.flamingoAvailable;
      if (quota.poolExhausted || !available) {
        const suggestFlamingo =
          modelToUse === 'comeback' && !quota.poolExhausted && quota.flamingoAvailable;
        const msg = quota.poolExhausted
          ? 'Daily capacity is full right now. Please try again after midnight UTC.'
          : suggestFlamingo
          ? `You have ${quota.remainingPercent}% left today — enough for quick chats with Flamingo, just below what Comeback needs for actions.`
          : "You've reached 100% of your daily allowance. It refreshes at midnight UTC.";
        setNotice({ text: msg, suggestFlamingo });
        appendMessageToThread(threadId, {
          id: `a_limit_${Date.now()}`,
          role: 'assistant',
          content: msg,
          createdAt: new Date().toISOString(),
          source: 'local',
          model: modelToUse,
        });
        setLoading(false);
        return;
      }
    }

    const assignedHabits = buildCompactAssignedHabits(stateRef.current);
    const habitsDigest = `${threadId}|${modelToUse}|${assignedHabits
      .map((h) => `${h.id}:${h.minutes}:${h.done ? 1 : 0}`)
      .join(',')}`;
    const includeHabits =
      !prevInteractionId ||
      modelToUse === 'comeback' ||
      habitsDigest !== lastSentHabitsDigestRef.current;

    const libraryMatches =
      modelToUse === 'comeback'
        ? selectLibraryMatches(stateRef.current.catalog, stateRef.current.assignedHabitIds, text, 6)
        : [];

    try {
      const token = await getAccessToken();
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          model: modelToUse,
          message: text,
          previousInteractionId: prevInteractionId ?? undefined,
          context: prevInteractionId
            ? {
                elo: Math.round(stateRef.current.elo),
                streak: stateRef.current.streak,
                activeHabits: stateRef.current.assignedHabitIds.length,
                completedToday: habitNames.completed.length,
                ...(includeHabits ? { assignedHabits } : {}),
                ...(libraryMatches.length > 0 ? { libraryMatches } : {}),
              }
            : {
                displayName: displayName || 'Friend',
                elo: Math.round(stateRef.current.elo),
                honor: Math.round(stateRef.current.honor),
                streak: stateRef.current.streak,
                longestStreak: stateRef.current.longestStreak,
                freezes: stateRef.current.freezes,
                activeHabits: stateRef.current.assignedHabitIds.length,
                completedToday: habitNames.completed.length,
                primaryBottleneck: stateRef.current.primaryBottleneck || '',
                pendingHabits: habitNames.pending,
                urgesSurfedToday: stateRef.current.today.urgesSurfed ?? 0,
                assignedHabits,
                ...(libraryMatches.length > 0 ? { libraryMatches } : {}),
              },
        }),
      });

      if (res.ok) {
        lastSentHabitsDigestRef.current = habitsDigest;
        lastQuotaFetchRef.current = Date.now();
        const data = (await res.json()) as {
          reply?: string;
          thinkingSummary?: string;
          actions?: AiHabitAction[];
          source?: 'gemini' | 'local';
          model?: AiModelId;
          interactionId?: string | null;
          latencyMs?: number;
          quota?: AiQuotaSnapshot;
        };
        if (data.quota) setQuota(data.quota);
        if (data.reply) {
          setKeyMissing(false);
          const msgId = `a_${Date.now()}`;
          let finalContent = data.reply;
          let badges: AssistantMessage['actions'];
          let roadmapPreview: AiRoadmapPreview | undefined;

          if (modelToUse === 'comeback' && Array.isArray(data.actions) && data.actions.length > 0) {
            const result = applyHabitActions(stateRef.current, data.actions, role);
            if (result.badges.length > 0) badges = result.badges;
            if (result.roadmapPreview) roadmapPreview = result.roadmapPreview;

            if (data.actions.some((a) => a?.type === 'view')) {
              const map = new Map(result.nextState.catalog.map((h) => [h.id, h]));
              const listLines = result.nextState.assignedHabitIds
                .map((id) => map.get(id))
                .filter((h): h is NonNullable<typeof h> => Boolean(h))
                .map((h) => {
                  const isDone = Object.prototype.hasOwnProperty.call(
                    result.nextState.today.completedDeltas,
                    h.id
                  );
                  return `- ${isDone ? '**[Done]**' : '**[Next]**'} ${h.name} (${h.timeNeeded})`;
                });
              if (listLines.length > 0) finalContent = `${finalContent}\n\n${listLines.join('\n')}`;
            }

            if (result.skippedReasons.length > 0) {
              finalContent = `${finalContent}\n\n${result.skippedReasons.map((r) => `- ${r}`).join('\n')}`;
            }

            if (result.mutated && onUpdateUserState) {
              const firstLabel = result.badges.find(
                (b) => b.kind !== 'viewed' && b.kind !== 'skipped'
              )?.label;
              onUpdateUserState(result.nextState, firstLabel || 'Updated your plan');
              if (result.undoSnapshot) {
                setUndoMap((prev) => ({ ...prev, [msgId]: result.undoSnapshot! }));
              }
            }
          }

          appendMessageToThread(
            threadId,
            {
              id: msgId,
              role: 'assistant',
              content: finalContent,
              createdAt: new Date().toISOString(),
              source: data.source ?? 'gemini',
              model: data.model ?? modelToUse,
              thinkingSummary: data.thinkingSummary,
              latencyMs: data.latencyMs,
              roadmapPreview,
              actions: badges,
            },
            { interactionId: data.interactionId, modelUsed: modelToUse }
          );
          setLoading(false);
          return;
        }
      } else {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
          reason?: string;
          quota?: AiQuotaSnapshot;
        };
        if (errBody.quota) setQuota(errBody.quota);
        if (res.status === 503 && errBody.error === 'NO_API_KEY') {
          setKeyMissing(true);
        } else if (errBody.error) {
          const suggestFlamingo =
            modelToUse === 'comeback' &&
            errBody.reason === 'user_tokens' &&
            Boolean(errBody.quota?.flamingoAvailable);
          setNotice({ text: errBody.error, suggestFlamingo });
          if (res.status === 429) {
            appendMessageToThread(threadId, {
              id: `a_limit_${Date.now()}`,
              role: 'assistant',
              content: errBody.error,
              createdAt: new Date().toISOString(),
              source: 'local',
              model: modelToUse,
            });
            setLoading(false);
            return;
          }
        }
      }
    } catch {
      setNotice({ text: 'Connection interrupted. Showing a built-in reply.' });
    }

    appendMessageToThread(threadId, {
      id: `a_${Date.now()}`,
      role: 'assistant',
      content: buildLocalReply(text, modelToUse, stateRef.current, habitNames.pending, false),
      createdAt: new Date().toISOString(),
      source: 'local',
      model: modelToUse,
    });
    setLoading(false);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const nativeEvent = e.nativeEvent as KeyboardEvent & { keyCode?: number };
      if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return;
      formRef.current?.requestSubmit();
    }
  };

  const remainingPercent = quota?.remainingPercent ?? 100;
  const activeThinkingIdx = Math.min(
    loadingMeta.thinkingSteps.length - 1,
    Math.floor(elapsedMs / (loadingModel === 'comeback' ? 1_900 : 1_100))
  );
  const firstName =
    displayName && displayName !== 'Member' ? displayName.split(' ')[0] : '';

  return (
    <div
      className="fixed inset-0 z-50 flex ai-studio-shell animate-subpage-in overflow-hidden"
      data-model={selectedModel}
      role="dialog"
      aria-modal="true"
      aria-label="AI Assistant"
      ref={panelRef}
      tabIndex={-1}
    >
      {/* Dynamic luminous pastel gradient mesh */}
      <div className="ai-ambient-mesh" aria-hidden="true">
        <div className="ai-ambient-orb ai-ambient-orb-a" />
        <div className="ai-ambient-orb ai-ambient-orb-b" />
        <div className="ai-ambient-orb ai-ambient-orb-c" />
      </div>

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[var(--backdrop-scrim)] backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Minimal Collapsible History Sidebar */}
      <aside
        className="ai-studio-sidebar relative z-40 flex flex-col h-full"
        data-open={sidebarOpen ? 'true' : 'false'}
        aria-label="Chats"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="h-14 px-3 flex items-center justify-between gap-2 shrink-0">
          <span className="px-2 text-[14px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Chats
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)]/70 transition-ui cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pb-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNewChat()}
            className="w-full min-h-[40px] px-3 rounded-xl ai-glass-card text-[13px] font-medium text-[var(--ink)] flex items-center gap-2 cursor-pointer"
          >
            <SquarePen className="w-4 h-4 text-[var(--ink-secondary)]" aria-hidden="true" />
            New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ai-scroll px-2 pb-3 space-y-0.5">
          {threads.length === 0 ? (
            <p className="px-3 py-2 text-[12px] text-[var(--ink-muted)]">
              No chats yet.
            </p>
          ) : (
            threads.map((t) => {
              const isActive = t.id === activeThreadId;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 transition-ui ${
                    isActive
                      ? 'bg-[var(--ai-accent-soft)] text-[var(--ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)]/60 hover:text-[var(--ink)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectThread(t)}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <ModelBadgeIcon model={t.model} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium truncate leading-snug">
                        {t.title}
                      </span>
                      <span className="block text-[10.5px] text-[var(--ink-muted)] leading-tight">
                        {formatRelativeTime(t.updatedAt)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(t.id)}
                    aria-label={`Delete ${t.title}`}
                    className="w-7 h-7 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center text-[var(--ink-muted)] hover:text-rose-500 transition-ui cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="p-3.5 border-t border-[var(--border-subtle)] shrink-0">
          <QuotaPanel quota={quota} isGuest={isGuest} compact />
        </div>
      </aside>

      {/* Main Workspace */}
      <main
        className="flex-1 flex flex-col min-w-0 h-full relative z-10"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {/* Ultra-clean Glass Header */}
        <header className="relative z-20 h-14 px-3 sm:px-5 ai-glass-header flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open chats"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)]/70 transition-ui cursor-pointer shrink-0"
              >
                <PanelLeft className="w-[18px] h-[18px]" />
              </button>
            )}

            {/* Minimal Model Selector (logo-free, typography-first) */}
            <div className="relative" ref={modelWrapRef}>
              <button
                type="button"
                aria-expanded={modelMenuOpen}
                aria-controls={modelMenuId}
                onClick={() => {
                  setModelMenuOpen((o) => !o);
                  setQuotaMenuOpen(false);
                }}
                className="min-h-[38px] px-2.5 rounded-full hover:bg-[var(--elevated)]/65 inline-flex items-center gap-2 transition-ui cursor-pointer"
              >
                <ModelBadgeIcon model={selectedModel} size="sm" />
                <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {activeMeta.label}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[var(--ink-muted)] transition-transform duration-150 ${
                    modelMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {modelMenuOpen && (
                <div
                  id={modelMenuId}
                  className="ai-popover-in ai-header-popover ai-header-popover-start rounded-2xl p-1.5"
                >
                  {AI_MODEL_ORDER.map((id) => {
                    const m = AI_MODELS_META[id];
                    const selected = selectedModel === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSwitchModel(id)}
                        className={`w-full rounded-xl px-3 py-3 flex items-start gap-3 text-left transition-ui cursor-pointer ${
                          selected
                            ? 'bg-[var(--ai-accent-soft)]'
                            : 'hover:bg-[var(--elevated)]/60'
                        }`}
                      >
                        <ModelBadgeIcon model={id} size="sm" className="mt-1.5" />
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-[var(--ink)]">
                              {m.label}
                            </span>
                            {selected && (
                              <Check className="w-4 h-4 text-[var(--ai-accent)] shrink-0" />
                            )}
                          </span>
                          <span className="block text-[12.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                            {m.tagline}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Percentage-Only Allowance Pill (viewport-safe popover on mobile) */}
            <div className="relative" ref={quotaWrapRef}>
              <button
                type="button"
                aria-expanded={quotaMenuOpen}
                aria-controls={quotaPopoverId}
                onClick={() => {
                  setQuotaMenuOpen((o) => !o);
                  setModelMenuOpen(false);
                  if (!quotaMenuOpen) void refreshQuota();
                }}
                aria-label={isGuest ? 'Preview mode' : `${remainingPercent}% daily allowance left`}
                className="min-h-[34px] px-2.5 rounded-full border border-[var(--glass-border)] bg-[var(--ai-glass-strong)] hover:border-[var(--ai-accent-border)] inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)] transition-ui cursor-pointer num"
              >
                {isGuest ? (
                  <span className="text-[12px] text-[var(--ink-muted)]">Preview</span>
                ) : (
                  <>
                    <PercentRing percent={remainingPercent} />
                    <span>{remainingPercent}%</span>
                  </>
                )}
              </button>

              {quotaMenuOpen && (
                <div
                  id={quotaPopoverId}
                  className="ai-popover-in ai-header-popover ai-header-popover-end rounded-2xl p-4"
                >
                  <QuotaPanel quota={quota} isGuest={isGuest} />
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNewChat()}
              aria-label="New chat"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)]/70 transition-ui cursor-pointer"
            >
              <SquarePen className="w-[17px] h-[17px]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)]/70 transition-ui cursor-pointer"
            >
              <X className="w-[19px] h-[19px]" />
            </button>
          </div>
        </header>

        {/* Scrollable Chat Canvas */}
        <div className="flex-1 overflow-y-auto ai-scroll">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 py-6 sm:py-10">
            {(keyMissing || notice) && (
              <div
                role="status"
                className="mb-5 rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-[13px] text-[var(--ink)] flex flex-wrap items-center justify-between gap-2.5"
              >
                <span className="leading-snug flex-1 min-w-[200px]">
                  {keyMissing
                    ? 'Live AI is offline right now. Showing built-in answers.'
                    : notice?.text}
                </span>
                {notice?.suggestFlamingo && (
                  <button
                    type="button"
                    onClick={() => handleSwitchModel('flamingo')}
                    className="min-h-[32px] px-3 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[12px] font-semibold cursor-pointer shrink-0"
                  >
                    Use Flamingo
                  </button>
                )}
              </div>
            )}

            {messages.length === 0 ? (
              <div className="pt-10 sm:pt-16 pb-6 flex flex-col items-center text-center">
                <h1 className="font-display text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.08] ai-hero-title">
                  {firstName ? `Hello, ${firstName}` : 'Hello'}
                </h1>
                <p className="mt-2.5 text-[16px] sm:text-[18px] font-normal text-[var(--ink-secondary)]">
                  {selectedModel === 'comeback'
                    ? 'What should we build together?'
                    : 'What’s on your mind today?'}
                </p>

                <div className="mt-10 w-full grid sm:grid-cols-2 gap-2.5 text-left">
                  {activeMeta.starterPrompts.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="ai-glass-card rounded-2xl px-4 py-3.5 text-left cursor-pointer"
                    >
                      <p className="text-[14px] font-medium text-[var(--ink)]">{item.title}</p>
                      <p className="mt-0.5 text-[12.5px] text-[var(--ink-muted)] leading-snug">
                        {item.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((m) => {
                  const msgModel: AiModelId = m.model ?? 'flamingo';
                  const isUser = m.role === 'user';

                  if (isUser) {
                    return (
                      <div key={m.id} className="flex justify-end ai-msg-in">
                        <div
                          data-model={msgModel}
                          className="ai-user-bubble max-w-[85%] sm:max-w-[74%] rounded-[22px] rounded-br-md px-4 py-2.5 text-[14.5px] leading-[1.55] whitespace-pre-wrap break-words"
                        >
                          {m.content}
                        </div>
                      </div>
                    );
                  }

                  const thoughtOpen = Boolean(expandedThoughts[m.id]);

                  return (
                    <div key={m.id} className="ai-msg-in space-y-2.5">
                      <div className="flex items-center gap-2">
                        <ModelBadgeIcon model={msgModel} size="xs" />
                        <span className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                          {AI_MODELS_META[msgModel].label}
                        </span>
                        {m.source === 'local' && m.latencyMs === 0 && (
                          <span className="text-[11px] text-[var(--ink-muted)]">· Instant</span>
                        )}
                      </div>

                      {/* Google Gemini-style collapsible Thinking summary */}
                      {m.thinkingSummary && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThoughts((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                            }
                            aria-expanded={thoughtOpen}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--glass-border)] bg-[var(--ai-glass)] hover:bg-[var(--ai-glass-strong)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-ui cursor-pointer"
                          >
                            <Sparkle className="w-3 h-3 text-[var(--ai-accent)]" aria-hidden="true" />
                            <span>
                              {thoughtOpen ? 'Hide thinking' : 'Show thinking'}
                              {m.latencyMs && m.latencyMs >= 800
                                ? ` · ${(m.latencyMs / 1000).toFixed(1)}s`
                                : ''}
                            </span>
                            <ChevronDown
                              className={`w-3 h-3 text-[var(--ink-muted)] transition-transform duration-150 ${
                                thoughtOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {thoughtOpen && (
                            <div className="mt-2 ml-1 ai-thinking-rail text-[13px] leading-relaxed text-[var(--ink-muted)] whitespace-pre-wrap">
                              {m.thinkingSummary}
                            </div>
                          )}
                        </div>
                      )}

                      <SafeMarkdown content={m.content} />

                      {m.roadmapPreview && (
                        <div className="pt-1">
                          <RoadmapPreviewCard
                            preview={m.roadmapPreview}
                            canUndo={Boolean(undoMap[m.id] && onUpdateUserState)}
                            onOpenRoadmap={onOpenTab ? handleOpenRoadmap : undefined}
                            onUndo={() => handleUndo(m.id)}
                          />
                        </div>
                      )}

                      {(() => {
                        const extraActions = (m.actions ?? []).filter(
                          (a) => !(m.roadmapPreview && a.kind === 'roadmap')
                        );
                        if (extraActions.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {extraActions.map((act, i) => (
                              <span
                                key={i}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium border ${
                                  act.kind === 'deleted' || act.kind === 'skipped'
                                    ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                                    : act.kind === 'viewed'
                                    ? 'bg-[var(--elevated)] border-[var(--border)] text-[var(--ink-secondary)]'
                                    : act.kind === 'roadmap'
                                    ? 'bg-[var(--slate-soft)] border-[var(--slate-border)] text-[var(--slate)]'
                                    : 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                                }`}
                              >
                                {act.kind === 'viewed' ? (
                                  <Eye className="w-3 h-3" aria-hidden="true" />
                                ) : act.kind === 'roadmap' ? (
                                  <Compass className="w-3 h-3" aria-hidden="true" />
                                ) : act.kind === 'skipped' ? null : (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                )}
                                {act.label}
                              </span>
                            ))}
                            {!m.roadmapPreview && undoMap[m.id] && onUpdateUserState && (
                              <button
                                type="button"
                                onClick={() => handleUndo(m.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[var(--ink)] cursor-pointer transition-ui"
                              >
                                <Undo2 className="w-3 h-3" aria-hidden="true" />
                                Undo
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
                        <button
                          type="button"
                          onClick={() => void handleCopy(m.id, m.content)}
                          aria-label="Copy response"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--elevated)]/70 hover:text-[var(--ink)] transition-ui cursor-pointer"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-[var(--sage-strong)]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Google Gemini-style live Thinking state */}
                {loading && (
                  <div className="ai-msg-in space-y-2" role="status" aria-live="polite">
                    <button
                      type="button"
                      onClick={() => setLiveThinkingOpen((o) => !o)}
                      aria-expanded={liveThinkingOpen}
                      className="inline-flex items-center gap-2 py-1 text-[13.5px] font-medium cursor-pointer"
                    >
                      <span className="ai-thinking-star" data-active="true">
                        <Sparkle className="w-4 h-4 fill-current" aria-hidden="true" />
                      </span>
                      <span className="ai-thinking-text">
                        {loadingModel === 'comeback' ? 'Thinking deeply…' : 'Thinking…'}
                      </span>
                      <span className="text-[11.5px] text-[var(--ink-muted)] font-normal num">
                        {(elapsedMs / 1000).toFixed(1)}s
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[var(--ink-muted)] transition-transform duration-150 ${
                          liveThinkingOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {liveThinkingOpen && (
                      <div className="ml-2 ai-thinking-rail space-y-1.5 py-0.5">
                        {loadingMeta.thinkingSteps.slice(0, activeThinkingIdx + 1).map((step, i) => {
                          const current = i === activeThinkingIdx;
                          return (
                            <p
                              key={step}
                              className={`text-[12.5px] leading-snug transition-opacity duration-300 ${
                                current ? 'text-[var(--ink-secondary)] font-medium' : 'text-[var(--ink-muted)]'
                              }`}
                            >
                              {step}
                              {current ? '…' : ''}
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Clean Floating Frosted Composer */}
        <div className="relative z-10 px-3 sm:px-6 pb-3 pt-1.5 shrink-0">
          <div className="mx-auto w-full max-w-3xl">
            <form
              ref={formRef}
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="ai-composer-box rounded-[26px] px-4 pt-3 pb-2.5 space-y-2"
            >
              <label htmlFor={composerId} className="sr-only">
                Message {activeMeta.label}
              </label>
              <textarea
                ref={textareaRef}
                id={composerId}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  selectedModel === 'comeback'
                    ? 'Ask Comeback to build or update…'
                    : 'Ask Flamingo anything…'
                }
                className="ai-composer-textarea"
              />

              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex items-center p-0.5 rounded-full bg-[var(--elevated)]/75 border border-[var(--glass-border)]"
                  role="group"
                  aria-label="Choose model"
                >
                  {AI_MODEL_ORDER.map((id) => {
                    const active = selectedModel === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSwitchModel(id)}
                        className={`min-h-[30px] px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer ${
                          active
                            ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_4px_rgba(15,23,42,0.10)] border border-[var(--glass-border)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent'
                        }`}
                      >
                        <ModelBadgeIcon model={id} size="xs" />
                        <span>{AI_MODELS_META[id].label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label={`Send to ${activeMeta.label}`}
                  className="w-9 h-9 rounded-full bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg-hover)] text-[var(--btn-primary-fg)] flex items-center justify-center shrink-0 transition-ui cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed active:scale-95"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={2.4} />
                </button>
              </div>
            </form>

            {!isGuest && quota && (
              <p className="mt-1.5 text-center text-[11px] text-[var(--ink-muted)]">
                Refreshes in {formatResetCountdown(quota.resetAt)}
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
