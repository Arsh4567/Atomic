import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import { getProgression } from '../engine/missionsEngine';
import type { AssistantMessage, UserState } from '../types';
import { AppEmoji } from './ui/AppEmoji';

interface AiAssistantDrawerProps {
  open: boolean;
  state: UserState;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'What should I focus on next?',
  'How do I earn Streak Freezes?',
  'Summarize my Elo, Honor, and Coins',
  'Help me plan a 3-habit morning System',
];

function buildLocalReply(prompt: string, state: UserState): string {
  const q = prompt.toLowerCase();
  const prog = getProgression(state);
  const doneToday = Object.keys(state.today.completedDeltas).length;

  if (q.includes('freeze') || q.includes('save')) {
    return `You currently hold ${state.freezes}/5 Streak Freezes. Freezes are earned strictly from Moderate and Hard Missions (for example: 3-day System streak gives +1 Freeze, 60m Focus gives +1, and a 7-day unbroken streak gives +2). Open Missions in the sidebar to track progress.`;
  }
  if (q.includes('coin') || q.includes('xp') || q.includes('elo') || q.includes('honor') || q.includes('stat')) {
    return `Current snapshot: Elo ${Math.round(state.elo)}, Honor ${Math.round(state.honor)}%, Streak ${state.streak}d, Level ${prog.level} (${prog.xp} XP), ${prog.coins} Coins, and ${doneToday}/${state.assignedHabitIds.length} System protocols completed today.`;
  }
  if (q.includes('system') || q.includes('morning') || q.includes('habit')) {
    return state.catalog.length === 0
      ? 'Your System is currently awaiting your habit JSON file. A strong starting template uses 3 phases: (1) a 5-min Morning Anchor before feeds, (2) one 25–50 min Deep Execution block, and (3) a 10-min Evening Shutdown with tomorrow’s top priority.'
      : `You have ${state.catalog.length} protocols loaded (${state.assignedHabitIds.length} active today). Launch the highest-friction Phase 1 protocol via Start to lock in momentum before checking passive apps.`;
  }
  return state.assignedHabitIds.length === 0
    ? 'Start by uploading your System JSON on Today (or try Preview Timed Session to inspect the guided timer). Once loaded, run your first morning protocol to start building Elo, XP, and Coins.'
    : `You have executed ${doneToday} of ${state.assignedHabitIds.length} protocols today. Tap Start on your next incomplete System habit and finish the full timer to lock your daily consistency bonus (+20 Coins, +50 XP).`;
}

export function AiAssistantDrawer({ open, state, onClose }: AiAssistantDrawerProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'I’m your calm System coach. Ask about your next protocol, Elo/Honor mechanics, Missions, or how to structure your habit file.',
      createdAt: new Date().toISOString(),
      source: 'local',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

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
  }, [messages, open]);

  if (!open) return null;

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
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          context: {
            elo: Math.round(state.elo),
            honor: Math.round(state.honor),
            streak: state.streak,
            freezes: state.freezes,
            xp: prog.xp,
            level: prog.level,
            coins: prog.coins,
            activeHabits: state.assignedHabitIds.length,
            completedToday: Object.keys(state.today.completedDeltas).length,
            catalogCount: state.catalog.length,
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { reply?: string; source?: 'gemini' | 'local' };
        if (data.reply) {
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
      }
    } catch {
      // Fall back calmly to local state-aware assistant
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: buildLocalReply(text, state),
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    ]);
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="AI Assistant">
      <div
        className="absolute inset-0 bg-[var(--backdrop-scrim)] backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-[var(--shadow-modal)] flex flex-col animate-subpage-in">
        <header className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppEmoji name="ai" size={32} active={loading} />
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--ink)] leading-tight">
                AI
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">System coach</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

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
                {m.content}
              </div>
              {m.role === 'assistant' && m.source && (
                <span className="mt-1 px-1 text-[10.5px] text-[var(--ink-muted)] inline-flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                  {m.source === 'gemini' ? 'Gemini' : 'Local coach'}
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="text-[12px] text-[var(--ink-muted)] px-1">Thinking…</div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="px-4 pt-2 pb-4 border-t border-[var(--border)] space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto sidebar-scroll">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="shrink-0 px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--inset-well)] hover:bg-[var(--elevated)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-ui whitespace-nowrap"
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
              placeholder="Ask about your System, Elo, or Missions…"
              aria-label="Message AI Assistant"
              className="calm-input flex-1 min-h-[42px] rounded-xl px-3.5 text-[13px]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="w-[42px] h-[42px] rounded-xl calm-btn-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
