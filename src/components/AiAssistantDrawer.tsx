import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, RotateCcw, Send, Undo2, Volume2, VolumeX, X } from 'lucide-react';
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
import { outstandAudio } from '../services/outstandAudio';
import { getAccessToken } from '../lib/supabase';
import type { AuthRole } from '../services/permissions';
import type { AssistantMessage, UserState } from '../types';
import { OutstandParticleCanvas, type ParticleBurstHandle } from './outstand/OutstandParticleCanvas';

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
  const stateRef = useRef(state);
  stateRef.current = state;
  const [notice, setNotice] = useState<string | null>(null);
  const [mascotPose, setMascotPose] = useState<OutstandPose>('explaining');
  const [prevPose, setPrevPose] = useState<OutstandPose | null>(null);
  const [mascotHop, setMascotHop] = useState(false);
  const [muted, setMuted] = useState(() => outstandAudio.isMuted());
  const mascotTimerRef = useRef<number | null>(null);
  const poseFadeRef = useRef<number | null>(null);
  const currPoseRef = useRef<OutstandPose>('explaining');
  const fxRef = useRef<ParticleBurstHandle | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (mascotTimerRef.current) window.clearTimeout(mascotTimerRef.current);
      if (poseFadeRef.current) window.clearTimeout(poseFadeRef.current);
    };
  }, []);

  const activePose: OutstandPose = loading ? 'thinking' : mascotPose;

  useEffect(() => {
    if (activePose === currPoseRef.current) return;
    setPrevPose(currPoseRef.current);
    currPoseRef.current = activePose;
    if (poseFadeRef.current) window.clearTimeout(poseFadeRef.current);
    poseFadeRef.current = window.setTimeout(() => setPrevPose(null), 240);
  }, [activePose]);

  const pulseMascot = (pose: OutstandPose, durationMs = 2000) => {
    setMascotPose(pose);
    setMascotHop(true);
    if (pose === 'celebrating') {
      outstandAudio.playCelebration();
      fxRef.current?.burst(62, 56, 'celebrate');
      fxRef.current?.shockwave(62, 56, 'rgba(254, 243, 199, 0.85)');
    } else if (pose === 'surprised') {
      outstandAudio.playPoke();
      fxRef.current?.burst(62, 56, 'spark');
    }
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

  useDialog(open, panelRef, onClose);

  useEffect(() => {
    if (open) {
      outstandAudio.playArrival();
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, open, loading]);

  if (!open) return null;

  const handleResetChat = () => {
    setMessages([createWelcomeMessage(displayName)]);
    setInteractionId(null);
    setKeyMissing(false);
    setUndoMap({});
    pulseMascot('welcome', 1000);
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
    outstandAudio.unlock();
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
      outstandAudio.playStepAdvance();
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
          if (data.interactionId) setInteractionId(data.interactionId);

          let finalContent = data.reply;
          let badges: AssistantMessage['actions'];
          const msgId = `a_${Date.now()}`;

          if (Array.isArray(data.actions) && data.actions.length > 0) {
            const result = applyHabitActions(stateRef.current, data.actions, role);
            if (result.badges.length > 0) badges = result.badges;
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
              if (listLines.length > 0) finalContent = `${finalContent}\n${listLines.join('\n')}`;
            }
            if (result.skippedReasons.length > 0) {
              finalContent = `${finalContent}\n${result.skippedReasons.map((r) => `• ${r}`).join('\n')}`;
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
              outstandAudio.playStepAdvance();
              pulseMascot('explaining', 1600);
            }
          } else {
            outstandAudio.playStepAdvance();
            pulseMascot('explaining', 1400);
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
    outstandAudio.playStepAdvance();
    pulseMascot('explaining', 1500);
    setLoading(false);
  };

  // Zero-re-render pointer parallax by writing CSS custom properties directly on the panel
  const handleRoomPointer = (e: React.PointerEvent<HTMLElement>) => {
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 28;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 22;
    el.style.setProperty('--px', `${nx.toFixed(1)}px`);
    el.style.setProperty('--py', `${ny.toFixed(1)}px`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Outstand AI Coach"
    >
      <div
        className="absolute inset-0 bg-[rgba(10,4,1,0.62)] backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        onPointerMove={handleRoomPointer}
        className="outline-none relative z-10 w-full max-w-md h-full outstand-ai-drawer flex flex-col animate-subpage-in"
      >
        {/* 4-Plane Dynamic Depth Ember Room (scoped strictly to AI Coach) */}
        <div className="outstand-ai-bg" aria-hidden="true">
          <div className="outstand-ai-rays" />
          <div className="outstand-ai-orb outstand-ai-orb-1" />
          <div className="outstand-ai-orb outstand-ai-orb-2" />
          <div className="outstand-ai-orb outstand-ai-orb-3" />
          <div className="outstand-ai-horizon" />
          <div className="outstand-ai-floor-wrap">
            <div className="outstand-ai-floor-grid" />
          </div>
          <OutstandParticleCanvas ref={fxRef} mode="ember-room" className="absolute inset-0 w-full h-full" />
        </div>

        <header className="relative z-10 px-5 py-3.5 border-b border-orange-300/20 bg-[rgba(18,8,3,0.58)] backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => pulseMascot('surprised', 1100)}
              data-speaking={loading ? 'true' : 'false'}
              aria-label="Tap Outstand"
              title="Tap Outstand!"
              className="relative w-14 h-14 shrink-0 rounded-2xl border border-orange-300/38 bg-[radial-gradient(circle_at_50%_62%,rgba(251,146,60,0.42),rgba(20,8,3,0.88))] shadow-[0_0_28px_-6px_rgba(249,115,22,0.82)] flex items-end justify-center overflow-visible cursor-pointer transition-transform active:scale-95"
            >
              <span className="outstand-voice-ring outstand-voice-ring-1" aria-hidden="true" />
              <div
                className="outstand-sprite-shell w-14 h-14"
                data-state={mascotHop ? 'hop' : loading ? 'speaking' : 'idle'}
              >
                {prevPose && (
                  <img
                    src={OUTSTAND_SPRITES[prevPose]}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="outstand-sprite-img outstand-sprite-prev"
                  />
                )}
                <img
                  src={OUTSTAND_SPRITES[activePose]}
                  alt="Outstand"
                  draggable={false}
                  className="outstand-sprite-img outstand-sprite-curr"
                />
              </div>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-orange-50 leading-tight truncate">
                  Outstand Coach
                </h2>
                <span className="outstand-eq" data-talking={loading ? 'true' : 'false'} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
              <p className="text-[11.5px] text-orange-200/82 truncate mt-0.5">
                {role === 'guest'
                  ? 'Built-in answers · sign in for live AI'
                  : 'Ask anything, or edit your habits by chat'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMuted(outstandAudio.toggleMuted())}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title={muted ? 'Sound off' : 'Sound on'}
              className="w-8 h-8 rounded-full flex items-center justify-center text-orange-200/80 hover:text-orange-50 hover:bg-orange-400/20 cursor-pointer transition-ui"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleResetChat}
              title="Start new conversation"
              aria-label="Start new conversation"
              className="w-8 h-8 rounded-full flex items-center justify-center text-orange-200/80 hover:text-orange-50 hover:bg-orange-400/20 cursor-pointer transition-ui"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Outstand Coach"
              className="w-9 h-9 rounded-full flex items-center justify-center text-orange-200/80 hover:text-orange-50 hover:bg-orange-400/20 cursor-pointer transition-ui"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {(keyMissing || notice) && (
          <p
            role="status"
            className="relative z-10 mx-4 mt-3 rounded-xl border border-amber-300/35 bg-[rgba(120,53,15,0.44)] backdrop-blur-md px-3.5 py-2 text-[12px] leading-snug text-amber-50"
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
                <span className="mt-1 px-1 text-[10.5px] text-orange-200/72 inline-flex items-center gap-1.5">
                  <img
                    src={OUTSTAND_SPRITES.welcome}
                    alt=""
                    aria-hidden="true"
                    className="w-3.5 h-3.5 object-contain"
                  />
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

        <div className="relative z-10 px-4 pt-2.5 pb-4 border-t border-orange-300/20 bg-[rgba(14,6,2,0.68)] backdrop-blur-md space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="px-3 py-1.5 rounded-full border border-orange-300/28 bg-[rgba(48,22,9,0.68)] hover:bg-[rgba(234,88,12,0.32)] hover:border-amber-300/55 text-[11px] text-orange-100 hover:text-orange-50 cursor-pointer transition-ui whitespace-nowrap active:scale-[0.96]"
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
