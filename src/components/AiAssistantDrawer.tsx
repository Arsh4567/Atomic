import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, PanelLeft, Sparkle, SquarePen, X } from 'lucide-react';
import { AI_MODEL_ORDER, AI_MODELS_META } from '../data/aiModels';
import { useDialog } from '../hooks/useDialog';
import { getAccessToken } from '../lib/supabase';
import {
  applyAppActions,
  buildCompactAppContext,
  buildLocalStatusSummary,
  restoreAppUndoSnapshot,
  type AppActionUndoSnapshot,
} from '../services/aiAppActions';
import { tryResolveLocalCommand } from '../services/aiCommandRouter';
import {
  createChatThread,
  deriveThreadTitle,
  loadChatThreads,
  saveChatThreads,
} from '../services/aiChatStore';
import type { AuthRole } from '../services/permissions';
import type {
  AiAppAction,
  AiChatThread,
  AiModalTarget,
  AiModelId,
  AiNavTarget,
  AiQuotaSnapshot,
  AssistantMessage,
  FocusSoundPreset,
  UserState,
} from '../types';
import { AiComposer } from './ai/AiComposer';
import { AiMessageBubble } from './ai/AiMessageBubble';
import { AiSidebar } from './ai/AiSidebar';
import { ModelBadgeIcon } from './ai/ModelBadgeIcon';
import { QuotaPanel } from './ai/QuotaPanel';

export interface AiFocusControlState {
  running: boolean;
  taskName: string;
  secondsLeft: number;
  todayDeepMinutes: number;
}

interface AiAssistantDrawerProps {
  open: boolean;
  state: UserState;
  role?: AuthRole;
  displayName?: string;
  activeTab: AiNavTarget;
  isLight: boolean;
  focusState: AiFocusControlState;
  onUpdateUserState?: (nextState: UserState, toastText?: string) => void;
  onStartFocus?: (opts: {
    minutes: number;
    taskName?: string;
    soundPreset?: FocusSoundPreset;
    autoStart?: boolean;
  }) => void;
  onControlFocus?: (command: 'pause' | 'resume' | 'reset') => void;
  onOpenTab?: (tab: AiNavTarget) => void;
  onOpenModal?: (target: AiModalTarget) => void;
  onMarkQuitClean?: () => void;
  onClose: () => void;
}

function PercentRing({ percent }: { percent: number }) {
  const safe = Math.min(100, Math.max(0, percent));
  const r = 6;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safe / 100);
  const strokeColor = safe <= 10 ? '#f43f5e' : safe <= 30 ? '#f59e0b' : 'var(--ai-accent)';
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
        style={{ transition: 'stroke-dashoffset 400ms ease' }}
      />
    </svg>
  );
}

export function AiAssistantDrawer({
  open,
  state,
  role = 'member',
  displayName,
  activeTab,
  isLight,
  focusState,
  onUpdateUserState,
  onStartFocus,
  onControlFocus,
  onOpenTab,
  onOpenModal,
  onMarkQuitClean,
  onClose,
}: AiAssistantDrawerProps) {
  const isGuest = role === 'guest';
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
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingModel, setLoadingModel] = useState<AiModelId>('flamingo');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [quota, setQuota] = useState<AiQuotaSnapshot | null>(null);
  const [keyMissing, setKeyMissing] = useState(false);
  const [notice, setNotice] = useState<{ text: string; suggestModel?: AiModelId } | null>(null);
  const [undoMap, setUndoMap] = useState<Record<string, AppActionUndoSnapshot>>({});

  const stateRef = useRef(state);
  stateRef.current = state;
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const modelWrapRef = useRef<HTMLDivElement | null>(null);
  const quotaWrapRef = useRef<HTMLDivElement | null>(null);
  const lastQuotaFetchRef = useRef<number>(0);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );
  const messages = activeThread?.messages ?? [];
  const activeMeta = AI_MODELS_META[selectedModel];
  const loadingMeta = AI_MODELS_META[loadingModel];

  useDialog(open, panelRef, () => {
    if (modelMenuOpen) return setModelMenuOpen(false);
    if (quotaMenuOpen) return setQuotaMenuOpen(false);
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
    if (open) void refreshQuota();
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

  const appendMessage = (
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

  const executeActions = (msgId: string, actions: AiAppAction[], closeAfter = false) => {
    const result = applyAppActions(stateRef.current, actions, role);
    if (result.mutated && onUpdateUserState) {
      stateRef.current = result.nextState;
      const firstLabel = result.receipts.find((r) => r.kind !== 'skipped' && r.kind !== 'info')?.label;
      onUpdateUserState(result.nextState, firstLabel);
      if (result.undoSnapshot) {
        setUndoMap((prev) => ({ ...prev, [msgId]: result.undoSnapshot! }));
      }
    }
    if (result.effects.startFocus && onStartFocus) {
      onStartFocus(result.effects.startFocus);
    }
    if (result.effects.controlFocus && onControlFocus) {
      onControlFocus(result.effects.controlFocus);
    }
    if (result.effects.markQuitClean && onMarkQuitClean) {
      onMarkQuitClean();
    }
    if (result.effects.openModal && onOpenModal) {
      onOpenModal(result.effects.openModal);
      onClose();
    } else if (result.effects.navigateTab && onOpenTab && closeAfter) {
      onOpenTab(result.effects.navigateTab);
      onClose();
    } else if (closeAfter) {
      onClose();
    }
    return result;
  };

  const handleUndo = (messageId: string) => {
    const snap = undoMap[messageId];
    if (!snap || !onUpdateUserState) return;
    const restored = restoreAppUndoSnapshot(stateRef.current, snap);
    stateRef.current = restored;
    onUpdateUserState(restored, 'Reverted AI change');
    setUndoMap((prev) => {
      const copy = { ...prev };
      delete copy[messageId];
      return copy;
    });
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

  const handleNewChat = () => {
    setActiveThreadId(null);
    setNotice(null);
    setModelMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSidebarOpen(false);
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

  const handleJumpTab = (tab: AiNavTarget) => {
    if (onOpenTab) {
      onOpenTab(tab);
      onClose();
    }
  };

  const handleJumpModal = (target: AiModalTarget) => {
    if (onOpenModal) {
      onOpenModal(target);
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

    appendMessage(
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

    // 1) Zero-token instant command router (works offline, guest & signed-in!)
    const localCmd = tryResolveLocalCommand(text, stateRef.current, focusState.todayDeepMinutes);
    if (localCmd) {
      const msgId = `a_local_${Date.now()}`;
      const exec = executeActions(msgId, localCmd.actions, Boolean(localCmd.closeDrawer));
      const extraNotes = exec.skippedReasons.length > 0 ? `\n\n${exec.skippedReasons.map((r) => `- ${r}`).join('\n')}` : '';
      appendMessage(threadId, {
        id: msgId,
        role: 'assistant',
        content: `${localCmd.reply}${extraNotes}`,
        createdAt: new Date().toISOString(),
        source: 'local',
        model: modelToUse,
        latencyMs: 0,
        actionReceipts: exec.receipts.length > 0 ? exec.receipts : undefined,
      });
      return;
    }

    // 2) Guest preview fallback for open-ended chat
    if (isGuest) {
      const msgId = `a_guest_${Date.now()}`;
      const summary = buildLocalStatusSummary({
        state: stateRef.current,
        todayDeepMinutes: focusState.todayDeepMinutes,
      });
      appendMessage(threadId, {
        id: msgId,
        role: 'assistant',
        content: `Sign in for live AI coaching & custom plans. Instant \`/\` commands already work offline.\n\n${summary}`,
        createdAt: new Date().toISOString(),
        source: 'local',
        model: modelToUse,
      });
      return;
    }

    // 3) Pre-flight quota check
    if (quota && quota.source !== 'fallback') {
      const available = modelToUse === 'comeback' ? quota.comebackAvailable : quota.flamingoAvailable;
      if (quota.poolExhausted || !available) {
        const suggestModel: AiModelId | undefined =
          modelToUse === 'comeback' && !quota.poolExhausted && quota.flamingoAvailable
            ? 'flamingo'
            : undefined;
        const msg = quota.poolExhausted
          ? 'Daily capacity is full right now. Try again after midnight UTC.'
          : suggestModel
            ? `Low daily allowance (${quota.remainingPercent}% left). Switch to Flamingo for quick chats.`
            : 'Daily allowance reached. Refreshes at midnight UTC.';
        setNotice({ text: msg, suggestModel });
        appendMessage(threadId, {
          id: `a_limit_${Date.now()}`,
          role: 'assistant',
          content: msg,
          createdAt: new Date().toISOString(),
          source: 'local',
          model: modelToUse,
        });
        return;
      }
    }

    // 4) Live Gemini API call with compact, privacy-safe app context
    setLoading(true);
    setLoadingModel(modelToUse);

    try {
      const token = await getAccessToken();
      const ctx = buildCompactAppContext({
        state: stateRef.current,
        activeTab,
        displayName,
        isLight,
        focusRunning: focusState.running,
        focusTask: focusState.taskName,
        focusMinutesLeft: Math.ceil(focusState.secondsLeft / 60),
        todayDeepMinutes: focusState.todayDeepMinutes,
        isFollowUp: Boolean(prevInteractionId),
      });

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
          context: ctx,
        }),
      });

      if (res.ok) {
        lastQuotaFetchRef.current = Date.now();
        const data = (await res.json()) as {
          reply?: string;
          thinkingSummary?: string;
          actions?: AiAppAction[];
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
          let roadmapPreview = undefined;
          let actionReceipts = undefined;

          if (modelToUse === 'comeback' && Array.isArray(data.actions) && data.actions.length > 0) {
            const exec = executeActions(msgId, data.actions, false);
            roadmapPreview = exec.roadmapPreview ?? undefined;
            actionReceipts = exec.receipts.length > 0 ? exec.receipts : undefined;
            if (exec.skippedReasons.length > 0) {
              finalContent = `${finalContent}\n\n${exec.skippedReasons.map((r) => `- ${r}`).join('\n')}`;
            }
          }

          appendMessage(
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
              actionReceipts,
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
          const suggestModel: AiModelId | undefined =
            modelToUse === 'comeback' && errBody.reason === 'user_tokens' && errBody.quota?.flamingoAvailable
              ? 'flamingo'
              : undefined;
          setNotice({ text: errBody.error, suggestModel });
          if (res.status === 429) {
            appendMessage(threadId, {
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
      setNotice({ text: 'Connection interrupted. Instant `/` commands still work offline.' });
    }

    appendMessage(threadId, {
      id: `a_fb_${Date.now()}`,
      role: 'assistant',
      content: buildLocalStatusSummary({
        state: stateRef.current,
        todayDeepMinutes: focusState.todayDeepMinutes,
      }),
      createdAt: new Date().toISOString(),
      source: 'local',
      model: modelToUse,
    });
    setLoading(false);
  };

  const remainingPercent = quota?.remainingPercent ?? 100;
  const activeThinkingIdx = Math.min(
    loadingMeta.thinkingSteps.length - 1,
    Math.floor(elapsedMs / 1_400)
  );
  const firstName = displayName && displayName !== 'Member' ? displayName.split(' ')[0] : '';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 flex ai-studio-shell animate-subpage-in overflow-hidden border-t border-[var(--border)]"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 56px)' }}
      data-model={selectedModel}
      role="dialog"
      aria-modal="false"
      aria-label="AI Assistant"
      ref={panelRef}
      tabIndex={-1}
    >
      <div className="ai-ambient-mesh" aria-hidden="true" />

      <AiSidebar
        open={sidebarOpen}
        threads={threads}
        activeThreadId={activeThreadId}
        quota={quota}
        isGuest={isGuest}
        onClose={() => setSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onDeleteThread={handleDeleteThread}
      />

      <main
        className="flex-1 flex flex-col min-w-0 h-full relative z-10"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <header className="relative z-20 h-12 px-3 sm:px-5 ai-glass-header flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open chats"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-ui cursor-pointer shrink-0"
              >
                <PanelLeft className="w-[18px] h-[18px]" />
              </button>
            )}

            <div className="relative" ref={modelWrapRef}>
              <button
                type="button"
                aria-expanded={modelMenuOpen}
                aria-controls={modelMenuId}
                onClick={() => {
                  setModelMenuOpen((o) => !o);
                  setQuotaMenuOpen(false);
                }}
                className="min-h-[38px] px-2.5 rounded-full hover:bg-[var(--elevated)] inline-flex items-center gap-2 transition-ui cursor-pointer"
              >
                <ModelBadgeIcon model={selectedModel} size="sm" />
                <span className="text-[14.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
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
                        className={`w-full rounded-xl px-3 py-2.5 flex items-start gap-2.5 text-left transition-ui cursor-pointer ${
                          selected ? 'bg-[var(--ai-accent-soft)]' : 'hover:bg-[var(--elevated)]'
                        }`}
                      >
                        <ModelBadgeIcon model={id} size="sm" className="mt-1.5" />
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold text-[var(--ink)]">
                              {m.label}
                            </span>
                            {selected && <Check className="w-4 h-4 text-[var(--ai-accent)] shrink-0" />}
                          </span>
                          <span className="block text-[12px] text-[var(--ink-muted)] mt-0.5">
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
                className="min-h-[34px] px-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--ai-accent-border)] inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink)] transition-ui cursor-pointer num"
              >
                {isGuest ? (
                  <span className="text-[var(--ink-muted)]">Guest</span>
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
              onClick={handleNewChat}
              aria-label="New chat"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-ui cursor-pointer"
            >
              <SquarePen className="w-[17px] h-[17px]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-ui cursor-pointer"
            >
              <X className="w-[19px] h-[19px]" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto ai-scroll">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 py-6 sm:py-8">
            {(keyMissing || notice) && (
              <div
                role="status"
                className="mb-5 rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-[13px] text-[var(--ink)] flex flex-wrap items-center justify-between gap-2.5"
              >
                <span className="leading-snug flex-1 min-w-[200px]">
                  {keyMissing
                    ? 'Live AI offline. Instant `/` commands still work.'
                    : notice?.text}
                </span>
                {notice?.suggestModel && (
                  <button
                    type="button"
                    onClick={() => handleSwitchModel(notice.suggestModel!)}
                    className="min-h-[32px] px-3 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] text-[12px] font-semibold cursor-pointer shrink-0"
                  >
                    Use {AI_MODELS_META[notice.suggestModel].label}
                  </button>
                )}
              </div>
            )}

            {messages.length === 0 ? (
              <div className="pt-10 sm:pt-16 pb-6 flex flex-col items-center text-center">
                <h1 className="font-display text-[32px] sm:text-[42px] font-semibold tracking-[-0.035em] leading-[1.08] text-[var(--ink)]">
                  {firstName ? `Hello, ${firstName}` : 'Hello'}
                </h1>

                <div className="mt-8 w-full grid sm:grid-cols-2 gap-2.5 text-left">
                  {activeMeta.starterPrompts.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="ai-glass-card rounded-2xl px-4 py-3.5 text-left cursor-pointer"
                    >
                      <p className="text-[13.5px] font-medium text-[var(--ink)]">{item.title}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-4">
                {messages.map((m) => (
                  <AiMessageBubble
                    key={m.id}
                    message={m}
                    canUndo={Boolean(undoMap[m.id] && onUpdateUserState)}
                    copied={copiedId === m.id}
                    onCopy={(id, content) => void handleCopy(id, content)}
                    onUndo={handleUndo}
                    onOpenTab={onOpenTab ? handleJumpTab : undefined}
                    onOpenModal={onOpenModal ? handleJumpModal : undefined}
                  />
                ))}

                {loading && (
                  <div className="ai-msg-in space-y-1.5" role="status" aria-live="polite">
                    <div className="inline-flex items-center gap-2 py-1 text-[13px] font-medium">
                      <span className="ai-thinking-star" data-active="true">
                        <Sparkle className="w-4 h-4 fill-current" aria-hidden="true" />
                      </span>
                      <span className="ai-thinking-text">
                        {loadingMeta.thinkingSteps[activeThinkingIdx]}…
                      </span>
                      <span className="text-[11.5px] text-[var(--ink-muted)] font-normal num">
                        {(elapsedMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        <AiComposer
          input={input}
          selectedModel={selectedModel}
          loading={loading}
          isGuest={isGuest}
          isLight={isLight}
          quota={quota}
          onInputChange={setInput}
          onSwitchModel={handleSwitchModel}
          onSubmit={(t) => void sendMessage(t)}
        />
      </main>
    </div>
  );
}
