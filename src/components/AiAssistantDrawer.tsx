import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyRound, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { getProgression } from '../engine/missionsEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import type { AssistantMessage, UserState } from '../types';
import { AppEmoji } from './ui/AppEmoji';

interface AiAssistantDrawerProps {
  open: boolean;
  state: UserState;
  displayName?: string;
  phaseInfo?: CircadianPhaseInfo;
  onClose: () => void;
}

const CHAT_STORAGE_KEY = 'elohabit_ai_chat_v1';
const MAX_STORED_MESSAGES = 40;

const QUICK_PROMPTS = [
  'Coach me on my remaining protocols today',
  'Analyze my Elo, Honor & streak',
  'Build a quick recovery plan if I slip',
  'How do I earn Streak Freezes?',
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
    content: `I’m your personal EloHabit AI coach${who}. I can see your active System, remaining protocols, circadian phase, Ship Logs, and Elo/Honor stats. What should we work on?`,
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

  if (q.includes('freeze') || q.includes('save')) {
    return `You currently hold ${state.freezes}/5 Streak Freezes. Freezes are earned strictly from Moderate and Hard Missions (for example: 3-day System streak grants +1 Freeze, 60m Focus grants +1, and a 7-day unbroken streak grants +2). Open Missions in the sidebar to track progress.`;
  }
  if (q.includes('slip') || q.includes('recover') || q.includes('miss')) {
    return `If you slip, log it honestly with a positive replacement action — that halves the Elo slip penalty (-1.5 instead of -3.0) and avoids Honor loss. Then reset with one short timed protocol (even 2–5 minutes) to restore momentum before tomorrow.`;
  }
  if (q.includes('coin') || q.includes('xp') || q.includes('elo') || q.includes('honor') || q.includes('stat')) {
    return `Live snapshot: Elo ${Math.round(state.elo)}, Honor ${Math.round(state.honor)}%, Streak ${state.streak}d (best ${state.longestStreak}d), Level ${prog.level} (${prog.xp} XP), ${prog.coins} Coins, and ${doneToday}/${state.assignedHabitIds.length} protocols completed today.`;
  }
  if (pendingNames.length > 0) {
    return `You have ${doneToday}/${state.assignedHabitIds.length} done today. Next up: "${pendingNames[0]}". Tap Start to run the guided timer and lock in your daily consistency bonus (+20 Coins, +50 XP).`;
  }
  return state.assignedHabitIds.length === 0
    ? 'Open Blueprints in the sidebar to activate a Progressive System (Tier 1–7), then press Start on your first protocol to build Elo, XP, and Coins.'
    : `All ${state.assignedHabitIds.length} active protocols are completed today. Log a Ship Log entry or start your Evening Shutdown to close the loop cleanly.`;
}

function renderLines(content: string) {
  const lines = content.split('\n').filter((l, i, arr) => !(l.trim() === '' && arr[i - 1]?.trim() === ''));
  return lines.map((line, idx) => (
    <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
      {line}
    </p>
  ));
}

export function AiAssistantDrawer({
  open,
  state,
  displayName,
  phaseInfo,
  onClose,
}: AiAssistantDrawerProps) {
  const initialChat = useMemo(() => loadStoredChat(displayName), []);
  const [messages, setMessages] = useState<AssistantMessage[]>(initialChat.messages);
  const [interactionId, setInteractionId] = useState<string | null>(initialChat.interactionId);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyMissing, setKeyMissing] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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

    const prog = getProgression(state);
    const tierMatch = state.systemMeta?.name?.match(/Tier\s+(\d+)/i);
    const recentShipLogs = (state.dailyRhythms?.shipLogs ?? [])
      .slice(0, 4)
      .map((s) => `${s.date}: ${s.summary}`);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          previousInteractionId: interactionId ?? undefined,
          context: {
            displayName: displayName || 'Member',
            systemName: state.systemMeta?.name ?? 'Custom System',
            systemTier: tierMatch ? Number(tierMatch[1]) : undefined,
            elo: Math.round(state.elo),
            honor: Math.round(state.honor),
            streak: state.streak,
            longestStreak: state.longestStreak,
            freezes: state.freezes,
            xp: prog.xp,
            level: prog.level,
            coins: prog.coins,
            activeHabits: state.assignedHabitIds.length,
            completedToday: habitNames.completed.length,
            catalogCount: state.catalog.length,
            phaseLabel: phaseInfo?.label ?? 'Active phase',
            wakeTime: state.circadian.wakeTime,
            primaryBottleneck: state.primaryBottleneck || 'Build daily consistency',
            pendingHabits: habitNames.pending,
            completedHabitNames: habitNames.completed,
            recentShipLogs,
            urgesSurfedToday: state.today.urgesSurfed ?? 0,
          },
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          reply?: string;
          source?: 'gemini' | 'local';
          interactionId?: string | null;
        };
        if (data.reply) {
          setKeyMissing(false);
          if (data.interactionId) {
            setInteractionId(data.interactionId);
          }
          setMessages((prev) => [
            ...prev,
            {
              id: `a_${Date.now()}`,
              role: 'assistant',
              content: data.reply!,
              createdAt: new Date().toISOString(),
              source: data.source ?? 'gemini',
            },
          ]);
          setLoading(false);
          return;
        }
      } else {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 503 && errBody.error === 'NO_API_KEY') {
          setKeyMissing(true);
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
        content: buildLocalReply(text, state, habitNames.pending),
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    ]);
    setLoading(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Personal AI Coach"
    >
      <div
        className="absolute inset-0 bg-[var(--backdrop-scrim)] backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md h-full bg-[var(--surface-solid)]/95 backdrop-blur-xl border-l border-[var(--border)] shadow-[var(--shadow-modal)] flex flex-col animate-subpage-in">
        <header className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AppEmoji name="ai" size={32} active={loading} />
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[var(--ink)] leading-tight truncate">
                Personal AI Coach
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                {keyMissing ? 'Local fallback · Gemini key needed' : 'Gemini · Context-aware'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              title="Start new conversation"
              aria-label="Start new conversation"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {keyMissing && (
          <div className="mx-4 mt-3 rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-3 py-2 text-[11.5px] text-[var(--amber)] flex items-start gap-2">
            <KeyRound className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-snug">
              Add <code className="font-mono text-[11px]">GEMINI_API_KEY</code> in Vercel Environment Variables to switch from local replies to live Gemini coaching.
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--ink)]'
                    : 'bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink)]'
                }`}
              >
                {renderLines(m.content)}
              </div>
              {m.role === 'assistant' && m.source && (
                <span className="mt-1 px-1 text-[10.5px] text-[var(--ink-muted)] inline-flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                  {m.source === 'gemini' ? 'Gemini · Personal AI' : 'Local fallback'}
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="text-[12px] text-[var(--ink-muted)] px-1 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--sage)] animate-pulse" />
              Thinking with your live System…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="px-4 pt-2 pb-4 border-t border-[var(--border)] space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto sidebar-scroll pb-0.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="shrink-0 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--inset-well)] hover:bg-[var(--elevated)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-ui whitespace-nowrap active:scale-[0.96]"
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
              placeholder="Ask your personal AI coach…"
              aria-label="Message AI Assistant"
              className="calm-input flex-1 min-h-[42px] rounded-xl px-3.5 text-[13px]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="w-[42px] h-[42px] rounded-xl calm-btn-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 active:scale-[0.93] transition-ui"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
