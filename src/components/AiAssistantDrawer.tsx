import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Eye, RotateCcw, Send, Sparkles, Undo2, X } from 'lucide-react';
import { OUTSTAND_SPRITES } from '../data/outstandSprites';
import type { OutstandPose } from '../data/outstandTour';
import { getProgression } from '../engine/missionsEngine';
import { useDialog } from '../hooks/useDialog';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import {
  applyHabitActions,
  buildCompactAssignedHabits,
  restoreHabitUndoSnapshot,
  selectLibraryMatches,
  type AiHabitAction,
  type HabitUndoSnapshot,
} from '../services/aiHabitActions';
import { getAccessToken } from '../lib/supabase';
import type { AuthRole } from '../services/permissions';
import type { AssistantMessage, UserState } from '../types';

interface AiAssistantDrawerProps {
  open: boolean;
  state: UserState;
  role?: AuthRole;
  displayName?: string;
  phaseInfo?: CircadianPhaseInfo;
  onUpdateUserState?: (nextState: UserState, toastText?: string) => void;
  onClose: () => void;
}

const CHAT_STORAGE_KEY = 'elohabit_ai_chat_v1';
const MAX_STORED_MESSAGES = 40;

const QUICK_PROMPTS = [
  'Show my habits',
  'Add a 15m reading habit',
  'I feel like scrolling',
  'Check my streak & Elo',
];

const EMBER_MOTES: Array<{ left: string; bottom: string; dur: string; delay: string; drift: string }> = [
  { left: '12%', bottom: '18%', dur: '11s', delay: '0s', drift: '18px' },
  { left: '26%', bottom: '8%', dur: '14s', delay: '2.1s', drift: '-14px' },
  { left: '44%', bottom: '22%', dur: '12s', delay: '4.4s', drift: '20px' },
  { left: '62%', bottom: '10%', dur: '15s', delay: '1.2s', drift: '-18px' },
  { left: '78%', bottom: '26%', dur: '10s', delay: '3.6s', drift: '12px' },
  { left: '88%', bottom: '14%', dur: '13s', delay: '5.5s', drift: '-16px' },
  { left: '36%', bottom: '4%', dur: '16s', delay: '6.8s', drift: '14px' },
  { left: '70%', bottom: '6%', dur: '12.5s', delay: '0.8s', drift: '-12px' },
];

interface StoredChat {
  messages: AssistantMessage[];
  interactionId: string | null;
}

function createWelcomeMessage(displayName?: string): AssistantMessage {
  const who = displayName && displayName !== 'Member' ? `, ${displayName}` : '';
  return {
    id: 'welcome',
    role: 'assistant',
    content:
      `• Hey${who}! I'm Outstand, your EloHabit coach.\n` +
      '• I can view, add, edit, swap, or remove your habits anytime you ask.\n' +
      '• Try saying "Show my habits" or "Add a 10 min walk".',
    createdAt: new Date().toISOString(),
    source: 'local',
  };
}

function loadStoredChat(displayName?: string): StoredChat {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return { messages: [createWelcomeMessage(displayName)], interactionId: null };
    const parsed = JSON.parse(raw) as Partial<StoredChat>;
    if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
      return {
        messages: parsed.messages.slice(-MAX_STORED_MESSAGES),
        interactionId: typeof parsed.interactionId === 'string' ? parsed.interactionId : null,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { messages: [createWelcomeMessage(displayName)], interactionId: null };
}

function saveStoredChat(chat: StoredChat): void {
  try {
    window.localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify({
        messages: chat.messages.slice(-MAX_STORED_MESSAGES),
        interactionId: chat.interactionId,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function buildLocalReply(prompt: string, state: UserState, pendingNames: string[]): string {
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
        return `• ${done ? '[Done]' : '[Next]'} ${h.name} (${h.timeNeeded})`;
      });
    return lines.length > 0 ? lines.join('\n') : '• You do not have any habits yet. Ask me to add one!';
  }
  if (q.includes('scroll') || q.includes('urge') || q.includes('distract')) {
    return (
      '• Tap Urge help in the bottom bar when an urge hits, or Roadmap to quit a habit step by step.\n' +
      '• Put your phone across the room and grab a glass of water.'
    );
  }
  if (q.includes('freeze') || q.includes('save')) {
    return `• You have ${state.freezes}/5 Streak Freezes.\n• Open Missions to earn more by staying consistent.`;
  }
  if (q.includes('xp') || q.includes('elo') || q.includes('streak') || q.includes('progress')) {
    return (
      `• ${Math.round(state.elo)} Elo and a ${state.streak} day streak (best ${state.longestStreak}d).\n` +
      `• Level ${prog.level} (${prog.xp} XP), ${doneToday}/${state.assignedHabitIds.length} habits done today.`
    );
  }
  if (pendingNames.length > 0) {
    return `• You finished ${doneToday}/${state.assignedHabitIds.length} today.\n• Start with "${pendingNames[0]}" next.`;
  }
  return state.assignedHabitIds.length === 0
    ? '• Tap "+ Add habit" on Today to add your first habit.'
    : `• All ${state.assignedHabitIds.length} habits are done today! Rest well and protect your streak.`;
}

function renderLines(content: string) {
  const lines = content
    .split('\n')
    .filter((l, i, arr) => !(l.trim() === '' && arr[i - 1]?.trim() === ''));
  return lines.map((line, idx) => (
    <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
      {line}
    </p>
  ));
}

export function AiAssistantDrawer({
  open,
  state,
  role = 'member',
  displayName,
  onUpdateUserState,
  onClose,
}: AiAssistantDrawerProps) {
  const initialChat = useMemo(() => loadStoredChat(displayName), []);
  const [messages, setMessages] = useState<AssistantMessage[]>(initialChat.messages);
  const [interactionId, setInteractionId] = useState<string | null>(initialChat.interactionId);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyMissing, setKeyMissing] = useState(false);
  const [undoMap, setUndoMap] = useState<Record<string, HabitUndoSnapshot>>({});
  // Replies take seconds: always apply actions to the newest state, not the one from when they were sent
  const stateRef = useRef(state);
  stateRef.current = state;
  const [notice, setNotice] = useState<string | null>(null);
  const [mascotPose, setMascotPose] = useState<OutstandPose>('explaining');
  const [mascotHop, setMascotHop] = useState(false);
  const mascotTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (mascotTimerRef.current) window.clearTimeout(mascotTimerRef.current);
    };
  }, []);

  const pulseMascot = (pose: OutstandPose, durationMs = 2000) => {
    setMascotPose(pose);
    setMascotHop(true);
    if (mascotTimerRef.current) window.clearTimeout(mascotTimerRef.current);
    mascotTimerRef.current = window.setTimeout(() => {
      setMascotHop(false);
      setMascotPose('welcome');
    }, durationMs);
  };

  const habitNames = useMemo(() => {
    const map = new Map(state.catalog.map((h) => [h.id, h.name]));
    const pending: string[] = [];
    const completed: string[] = [];
    for (const id of state.assignedHabitIds) {
      const name = map.get(id);
      if (!name) continue;
      if (Object.prototype.hasOwnProperty.call(state.today.completedDeltas, id)) {
        completed.push(name);
      } else {
        pending.push(name);
      }
    }
    return { pending, completed };
  }, [state.catalog, state.assignedHabitIds, state.today.completedDeltas]);

  useEffect(() => {
    saveStoredChat({ messages, interactionId });
  }, [messages, interactionId]);

  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialog(open, panelRef, onClose);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, open, loading]);

  if (!open) return null;

  const handleResetChat = () => {
    setMessages([createWelcomeMessage(displayName)]);
    setInteractionId(null);
    setKeyMissing(false);
    setUndoMap({});
  };

  const handleUndo = (messageId: string) => {
    const snap = undoMap[messageId];
    if (!snap || !onUpdateUserState) return;
    const restored = restoreHabitUndoSnapshot(stateRef.current, snap);
    onUpdateUserState(restored, 'Reverted AI habit change');
    setUndoMap((prev) => {
      const copy = { ...prev };
      delete copy[messageId];
      return copy;
    });
    setMessages((prev) => [
      ...prev,
      {
        id: `u_undo_${Date.now()}`,
        role: 'assistant',
        content: '• Undid that change and restored your previous habits.',
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    ]);
  };

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const assignedHabits = buildCompactAssignedHabits(state);
    const libraryMatches = selectLibraryMatches(
      state.catalog,
      state.assignedHabitIds,
      text,
      6
    );

    setNotice(null);
    if (role === 'guest') {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: buildLocalReply(text, stateRef.current, habitNames.pending),
          createdAt: new Date().toISOString(),
          source: 'local',
        },
      ]);
      pulseMascot('explaining', 1500);
      setLoading(false);
      return;
    }

    try {
      const token = await getAccessToken();
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: text,
          previousInteractionId: interactionId ?? undefined,
          context: {
            displayName: displayName || 'Friend',
            elo: Math.round(state.elo),
            honor: Math.round(state.honor),
            streak: state.streak,
            longestStreak: state.longestStreak,
            freezes: state.freezes,
            activeHabits: state.assignedHabitIds.length,
            completedToday: habitNames.completed.length,
            primaryBottleneck: state.primaryBottleneck || '',
            pendingHabits: habitNames.pending,
            urgesSurfedToday: state.today.urgesSurfed ?? 0,
            assignedHabits,
            ...(libraryMatches.length > 0 ? { libraryMatches } : {}),
          },
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          reply?: string;
          actions?: AiHabitAction[];
          source?: 'gemini' | 'local';
          interactionId?: string | null;
        };
        if (data.reply) {
          setKeyMissing(false);
          if (data.interactionId) {
            setInteractionId(data.interactionId);
          }

          let finalContent = data.reply;
          let badges: AssistantMessage['actions'];
          const msgId = `a_${Date.now()}`;

          if (Array.isArray(data.actions) && data.actions.length > 0) {
            const result = applyHabitActions(stateRef.current, data.actions, role);
            if (result.badges.length > 0) {
              badges = result.badges;
            }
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
                  return `• ${isDone ? '✅' : '▫️'} ${h.name} (${h.timeNeeded})`;
                });
              if (listLines.length > 0) {
                finalContent = `${finalContent}\n${listLines.join('\n')}`;
              }
            }
            if (result.skippedReasons.length > 0) {
              const notes = result.skippedReasons.map((r) => `• ${r}`).join('\n');
              finalContent = `${finalContent}\n${notes}`;
            }
            if (result.mutated && onUpdateUserState) {
              const firstLabel = result.badges.find(
                (b) => b.kind !== 'viewed' && b.kind !== 'skipped'
              )?.label;
              onUpdateUserState(result.nextState, firstLabel || 'Updated habits');
              pulseMascot('celebrating', 2400);
              if (result.undoSnapshot) {
                setUndoMap((prev) => ({ ...prev, [msgId]: result.undoSnapshot! }));
              }
            } else {
              pulseMascot('explaining', 1600);
            }
          }

          setMessages((prev) => [
            ...prev,
            {
              id: msgId,
              role: 'assistant',
              content: finalContent,
              createdAt: new Date().toISOString(),
              source: data.source ?? 'gemini',
              actions: badges,
            },
          ]);
          setLoading(false);
          return;
        }
      } else {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 503 && errBody.error === 'NO_API_KEY') {
          setKeyMissing(true);
        } else if (errBody.error) {
          setNotice(errBody.error);
          pulseMascot('listening', 2000);
        }
      }
    } catch {
      // Fall back calmly to local state-aware reply
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: buildLocalReply(text, stateRef.current, habitNames.pending),
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    ]);
    pulseMascot('explaining', 1500);
    setLoading(false);
  };

  const activePose: OutstandPose = loading ? 'thinking' : mascotPose;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Outstand AI Coach"
    >
      <div
        className="absolute inset-0 bg-[rgba(12,5,2,0.58)] backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="outline-none relative z-10 w-full max-w-md h-full outstand-ai-drawer flex flex-col animate-subpage-in"
      >
        {/* Dynamic Glowing Ember Background (scoped strictly to AI Assistant room) */}
        <div className="outstand-ai-bg" aria-hidden="true">
          <div className="outstand-ai-orb outstand-ai-orb-1" />
          <div className="outstand-ai-orb outstand-ai-orb-2" />
          <div className="outstand-ai-orb outstand-ai-orb-3" />
          <div className="outstand-ai-grid" />
          {EMBER_MOTES.map((m, idx) => (
            <span
              key={idx}
              className="outstand-ai-mote"
              style={
                {
                  left: m.left,
                  bottom: m.bottom,
                  '--mote-dur': m.dur,
                  '--mote-delay': m.delay,
                  '--mote-drift': m.drift,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <header className="relative z-10 px-5 py-3.5 border-b border-orange-300/18 bg-[rgba(22,10,4,0.62)] backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => pulseMascot('surprised', 1100)}
              aria-label="Say hi to Outstand"
              title="Tap Outstand!"
              className="relative w-12 h-12 shrink-0 rounded-2xl border border-orange-300/32 bg-[radial-gradient(circle_at_50%_60%,rgba(251,146,60,0.34),rgba(24,10,4,0.85))] shadow-[0_0_22px_-6px_rgba(249,115,22,0.72)] flex items-end justify-center overflow-visible cursor-pointer transition-transform active:scale-95"
            >
              <div
                className="outstand-sprite-shell w-12 h-12 flex items-end justify-center"
                data-state={mascotHop ? 'hop' : loading ? 'idle' : 'idle'}
              >
                <img
                  src={OUTSTAND_SPRITES[activePose]}
                  alt="Outstand"
                  draggable={false}
                  className="w-12 h-12 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                />
              </div>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15.5px] font-semibold text-orange-50 leading-tight truncate">
                  Outstand Coach
                </h2>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                />
              </div>
              <p className="text-[11.5px] text-orange-200/80 truncate mt-0.5">
                {role === 'guest'
                  ? 'Built-in answers · sign in for live AI'
                  : 'Ask anything, or edit your habits by chat'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              title="Start new conversation"
              aria-label="Start new conversation"
              className="w-8 h-8 rounded-full flex items-center justify-center text-orange-200/80 hover:text-orange-50 hover:bg-orange-400/18 cursor-pointer transition-ui"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Outstand Coach"
              className="w-9 h-9 rounded-full flex items-center justify-center text-orange-200/80 hover:text-orange-50 hover:bg-orange-400/18 cursor-pointer transition-ui"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {(keyMissing || notice) && (
          <p
            role="status"
            className="relative z-10 mx-4 mt-3 rounded-xl border border-amber-300/35 bg-[rgba(120,53,15,0.42)] backdrop-blur-md px-3.5 py-2 text-[12px] leading-snug text-amber-50"
          >
            {keyMissing ? 'Live AI replies are off right now. You are getting simple built-in answers.' : notice}
          </p>
        )}

        <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  m.role === 'user' ? 'outstand-ai-bubble-user' : 'outstand-ai-bubble-assistant'
                }`}
              >
                {renderLines(m.content)}
              </div>

              {m.actions && m.actions.length > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
                  {m.actions.map((act, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium border ${
                        act.kind === 'deleted' || act.kind === 'skipped'
                          ? 'bg-red-950/60 border-red-400/35 text-red-200'
                          : act.kind === 'viewed'
                          ? 'bg-orange-950/60 border-orange-300/25 text-orange-100'
                          : 'bg-amber-500/18 border-amber-300/40 text-amber-100'
                      }`}
                    >
                      {act.kind === 'viewed' ? (
                        <Eye className="w-2.5 h-2.5" aria-hidden="true" />
                      ) : act.kind === 'skipped' ? null : (
                        <Check className="w-2.5 h-2.5" aria-hidden="true" />
                      )}
                      {act.label}
                    </span>
                  ))}
                  {undoMap[m.id] && onUpdateUserState && (
                    <button
                      type="button"
                      onClick={() => handleUndo(m.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border border-orange-300/30 bg-[rgba(40,18,8,0.85)] text-orange-100 hover:bg-orange-500/25 cursor-pointer transition-ui"
                    >
                      <Undo2 className="w-2.5 h-2.5" aria-hidden="true" />
                      Undo
                    </button>
                  )}
                </div>
              )}

              {m.role === 'assistant' && m.source && (
                <span className="mt-1 px-1 text-[10.5px] text-orange-200/65 inline-flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-amber-400" aria-hidden="true" />
                  {m.source === 'gemini' ? 'Outstand AI' : 'Built-in reply'}
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-[12px] text-orange-200/90 px-1">
              <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] animate-pulse" />
              Outstand is thinking…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="relative z-10 px-4 pt-2.5 pb-4 border-t border-orange-300/18 bg-[rgba(18,8,3,0.72)] backdrop-blur-md space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="px-3 py-1.5 rounded-full border border-orange-300/24 bg-[rgba(48,22,9,0.68)] hover:bg-[rgba(234,88,12,0.28)] hover:border-orange-300/48 text-[11px] text-orange-100/90 hover:text-orange-50 cursor-pointer transition-ui whitespace-nowrap active:scale-[0.96]"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Outstand or edit habits…"
              aria-label="Message Outstand AI Coach"
              className="outstand-ai-input flex-1 min-h-[42px] rounded-xl px-3.5 text-[13px]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="outstand-next-btn w-[42px] h-[42px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
