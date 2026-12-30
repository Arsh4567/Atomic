import { type CSSProperties, type ReactNode, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  ChevronDown,
  Flame,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { RuleStatus } from '../engine/akrasiaEngine';
import { addDays, getEffectiveHour, isHabitLockedForToday, parseDateKey } from '../engine/eloEngine';
import {
  calculateUnifiedHabitGain,
  isHabitReadyToLevelUp,
  isHabitScheduledForDate,
} from '../engine/eloEngineV3';
import { canAccess, type AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { Habit, HabitTimeWindow, UserState } from '../types';
import { usePwaInstall } from '../hooks/usePwaInstall';
import type { QuitControls } from '../hooks/useQuitPlan';
import { formatCompactTime, getTimeGreeting, HabitIcon } from './habitVisuals';
import { QuitTodayCard } from './quit/QuitTodayCard';
import { HabitSessionPlayer } from './today/HabitSessionPlayer';

export interface TodayViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  user?: SupabaseUserSummary | null;
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteHabitSession: (habitId: string, durationSeconds: number) => void;
  onUndoHabit: (habitId: string) => void;
  onUpdateHabitCounter: (habitId: string, delta: number) => void;
  onLevelUpHabit: (habitId: string) => void;
  onOpenManageHabits: () => void;
  onOpenEloLedger: () => void;
  onOpenRules: () => void;
  ruleStatuses: RuleStatus[];
  quit: QuitControls;
  onOpenRoadmap: () => void;
  onUrge: () => void;
}

type WindowFilter = 'all' | HabitTimeWindow;

const WINDOW_TABS: Array<{ id: WindowFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'morning', label: 'Morning' },
  { id: 'anytime', label: 'Anytime' },
  { id: 'evening', label: 'Evening' },
];

const GENERIC_NAMES = new Set(['you', 'guest', 'member', 'elohabit', 'elohabit user']);

function resolveAccountGreetingName(
  user: SupabaseUserSummary | null | undefined,
  state: UserState
): string | null {
  const fromAccount = user?.givenName?.trim();
  if (fromAccount && !GENERIC_NAMES.has(fromAccount.toLowerCase())) {
    return fromAccount;
  }
  const fromProfile = state.profileCustomization?.displayName?.trim();
  if (fromProfile && !GENERIC_NAMES.has(fromProfile.toLowerCase())) {
    return fromProfile;
  }
  return null;
}

export function TodayView({
  state,
  habitMap,
  user,
  role = 'member',
  onSignIn = () => {},
  onCompleteHabitSession,
  onUndoHabit,
  onUpdateHabitCounter,
  onLevelUpHabit,
  onOpenManageHabits,
  onOpenEloLedger,
  onOpenRules,
  ruleStatuses,
  quit,
  onOpenRoadmap,
  onUrge,
}: TodayViewProps) {
  const pwa = usePwaInstall();
  const [activeSession, setActiveSession] = useState<Habit | null>(null);
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('all');
  const [showResting, setShowResting] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const completedIds = useMemo(
    () => new Set(Object.keys(state.today.completedDeltas)),
    [state.today.completedDeltas]
  );

  const { scheduledToday, restingToday } = useMemo(() => {
    const scheduled: Habit[] = [];
    const resting: Habit[] = [];
    for (const id of state.assignedHabitIds) {
      const habit = habitMap.get(id);
      if (!habit) continue;
      const isDone = completedIds.has(habit.id);
      if (!isDone && isHabitLockedForToday(state, habit)) continue;
      if (isHabitScheduledForDate(habit, state.today.date) || isDone) {
        scheduled.push(habit);
      } else {
        resting.push(habit);
      }
    }
    return { scheduledToday: scheduled, restingToday: resting };
  }, [
    state.assignedHabitIds,
    state.today.date,
    state.isWarmupDay,
    state.simulatedHour,
    habitMap,
    completedIds,
  ]);

  const windowCounts = useMemo(() => {
    const counts: Record<WindowFilter, number> = { all: 0, morning: 0, anytime: 0, evening: 0 };
    for (const h of scheduledToday) {
      if (!completedIds.has(h.id)) {
        counts.all += 1;
        counts[h.timeWindow] += 1;
      }
    }
    return counts;
  }, [scheduledToday, completedIds]);

  const pending = useMemo(
    () => scheduledToday.filter((h) => !completedIds.has(h.id)),
    [scheduledToday, completedIds]
  );
  const done = useMemo(
    () => scheduledToday.filter((h) => completedIds.has(h.id)),
    [scheduledToday, completedIds]
  );

  const accountName = useMemo(
    () => resolveAccountGreetingName(user, state),
    [user, state.profileCustomization?.displayName]
  );

  const total = scheduledToday.length;
  const hour = getEffectiveHour(state);
  const allDone = total > 0 && pending.length === 0;
  // Suggest something that fits the time of day before anything else
  const nowWindow: HabitTimeWindow = hour < 12 ? 'morning' : hour >= 17 ? 'evening' : 'anytime';
  const next =
    pending.find((h) => h.timeWindow === nowWindow) ??
    pending.find((h) => h.timeWindow === 'anytime') ??
    pending[0] ??
    null;
  // The suggested habit is also the first one in the list
  const ordered = next ? [next, ...pending.filter((h) => h !== next)] : pending;
  const visible = windowFilter === 'all' ? ordered : ordered.filter((h) => h.timeWindow === windowFilter);
  // Filters only help when there is enough to filter
  const windowsInUse = (['morning', 'anytime', 'evening'] as const).filter((w) => windowCounts[w] > 0);
  const showFilters = pending.length >= 4 && windowsInUse.length > 1;
  const yesterday = addDays(state.today.date, -1);
  const yesterdayLoss = (state.eloLedger ?? []).find(
    (e) => e.date === yesterday && (e.type === 'rollover' || e.type === 'shield') && e.delta < 0
  );
  const dateLabel = parseDateKey(state.today.date).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const urgentRules = ruleStatuses.filter((r) => r.status === 'breached' || r.status === 'due');

  const renderPending = (habit: Habit, index: number) => {
    const stat = state.habitStats?.[habit.id];
    const gain = calculateUnifiedHabitGain(
      state.elo,
      habit.habitElo,
      state.honor,
      state.daysElapsed,
      Math.max(1, total)
    );
    const target = habit.trackingMode === 'counter' ? habit.targetCount ?? 0 : 0;
    const isCounter = target > 0;
    const count = isCounter ? state.today.habitProgress?.[habit.id] ?? 0 : 0;

    return (
      <li
        key={habit.id}
        style={{ '--stagger-i': index } as CSSProperties}
        className="stagger-item py-3 px-3 sm:px-4 space-y-2.5"
      >
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onCompleteHabitSession(habit.id, habit.durationSeconds || 300)}
            aria-label={`Mark ${habit.name} done`}
            title="Mark done"
            className="habit-check w-11 h-11 -ml-1.5 flex items-center justify-center shrink-0 cursor-pointer rounded-full"
          >
            <span className="habit-check-ring w-[26px] h-[26px] rounded-full border-2 border-[var(--ink-muted)] flex items-center justify-center">
              <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
            </span>
          </button>

          <HabitIcon habit={habit} size="sm" />

          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-snug text-[var(--ink)]">{habit.name}</p>
            <p className="num mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-[var(--ink-muted)]">
              <span>
                {isCounter
                  ? `${count}/${target} ${habit.targetUnit || 'reps'}`
                  : formatCompactTime(habit.timeNeeded || '5 min')}
              </span>
              {stat && stat.currentStreak > 1 && (
                <span className="inline-flex items-center gap-0.5 text-[var(--amber)]">
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  {stat.currentStreak} days
                </span>
              )}
              {gain > 0 ? (
                <span>+{gain} Elo</span>
              ) : (
                <span title="Too easy for your rating now. Level it up to earn Elo again.">Mastered</span>
              )}
            </p>
          </div>

          {isCounter ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={count <= 0}
                onClick={() => onUpdateHabitCounter(habit.id, -1)}
                aria-label={`One less for ${habit.name}`}
                className="w-10 h-10 rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--elevated)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateHabitCounter(habit.id, 1)}
                aria-label={`One more for ${habit.name}`}
                className="w-10 h-10 rounded-xl calm-btn-secondary flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveSession(habit)}
              aria-label={`Start a timer for ${habit.name}`}
              title="Start timer"
              className="w-10 h-10 rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] flex items-center justify-center shrink-0 cursor-pointer transition-ui"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            </button>
          )}
        </div>

        {isCounter && (
          <div
            role="progressbar"
            aria-valuenow={count}
            aria-valuemin={0}
            aria-valuemax={target}
            aria-label={`${habit.name}: ${count} of ${target} ${habit.targetUnit || 'reps'}`}
            className="h-1.5 rounded-full bg-[var(--elevated)] overflow-hidden"
          >
            <div
              className="progress-bar-fill h-full rounded-full bg-[var(--sage)]"
              style={{ width: `${Math.min(100, Math.round((count / target) * 100))}%` }}
            />
          </div>
        )}

        {isHabitReadyToLevelUp(habit, stat) && (
          <button
            type="button"
            onClick={() => onLevelUpHabit(habit.id)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowUpCircle className="w-4 h-4" aria-hidden="true" />
            You have mastered this. Level it up
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-[var(--ink-muted)]">{dateLabel}</p>
          <h1 className="dashboard-hero-title text-[26px] sm:text-[30px] font-bold text-[var(--ink)] mt-0.5">
            {getTimeGreeting(hour)}
            {accountName ? `, ${accountName}` : ''}
          </h1>
        </div>
      </header>

      <QuitTodayCard quit={quit} today={state.today.date} onOpenRoadmap={onOpenRoadmap} onUrge={onUrge} />

      {total > 0 && (
        <section
          aria-label="Today's progress"
          className={`calm-card rounded-3xl p-5 sm:p-6 ${allDone ? 'today-card-done' : ''}`}
        >
          <div className="flex items-center gap-5">
            <ProgressRing done={done.length} total={total} />
            <div className="min-w-0 flex-1">
              <p className="text-[18px] sm:text-[20px] font-semibold leading-tight text-[var(--ink)]">
                {allDone
                  ? 'All done for today'
                  : done.length === 0
                  ? `${total} ${total === 1 ? 'habit' : 'habits'} to do`
                  : `${pending.length} left to go`}
              </p>
              <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
                {allDone
                  ? 'Nothing else to do here. See you tomorrow.'
                  : state.streak > 0
                  ? done.length > 0
                    ? `Your ${state.streak}-day streak is safe today.`
                    : `One habit keeps your ${state.streak}-day streak alive.`
                  : 'One habit today starts your streak.'}
              </p>
            </div>
          </div>

          {next && (
            <button
              type="button"
              onClick={() => setActiveSession(next)}
              className="mt-5 w-full min-h-[52px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
              <span className="truncate">Start {next.name}</span>
            </button>
          )}
        </section>
      )}

      {(yesterdayLoss || urgentRules.length > 0) && (
        <ul className="space-y-1 text-[13px]">
          {yesterdayLoss && (
            <li>
              <button
                type="button"
                onClick={onOpenEloLedger}
                className="w-full min-h-[40px] text-left flex items-center justify-between gap-3 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>Yesterday: {yesterdayLoss.label.toLowerCase()}</span>
                <span className="num text-[var(--terracotta)]">{Math.round(yesterdayLoss.delta)} Elo</span>
              </button>
            </li>
          )}
          {urgentRules.map((rule) => (
            <li key={rule.ruleId}>
              <button
                type="button"
                onClick={onOpenRules}
                className="w-full min-h-[40px] text-left flex items-center justify-between gap-3 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>{rule.text}</span>
                <span className="text-[var(--ink-muted)]">Your rule</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <section aria-label="Today's habits" className="space-y-3" data-tour-page="today-habits">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Habits</h2>
          <button
            type="button"
            onClick={onOpenManageHabits}
            className="min-h-[40px] -mr-2 px-2 rounded-lg text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            Edit
          </button>
        </div>

        {showFilters && (
          <div className="flex gap-1.5 overflow-x-auto sidebar-scroll" role="group" aria-label="Filter by time of day">
            {WINDOW_TABS.filter((t) => t.id === 'all' || windowCounts[t.id] > 0).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={windowFilter === tab.id}
                onClick={() => setWindowFilter(tab.id)}
                className={`min-h-[36px] px-3.5 rounded-full border text-[13px] font-medium whitespace-nowrap cursor-pointer transition-ui ${
                  windowFilter === tab.id
                    ? 'bg-[var(--ink)] border-[var(--ink)] text-[var(--canvas)]'
                    : 'border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {total === 0 ? (
          <div className="calm-card rounded-3xl p-8 text-center space-y-4">
            <p className="text-[15px] text-[var(--ink-secondary)]">
              {restingToday.length > 0 ? 'Rest day. Nothing is planned for today.' : 'No habits in your plan yet.'}
            </p>
            <button
              type="button"
              onClick={onOpenManageHabits}
              className="min-h-[44px] px-5 rounded-xl calm-btn-primary text-[14px] font-semibold cursor-pointer"
            >
              {restingToday.length > 0 ? 'Edit plan' : 'Choose habits'}
            </button>
          </div>
        ) : visible.length > 0 ? (
          <ul className="calm-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {visible.map(renderPending)}
          </ul>
        ) : pending.length > 0 ? (
          <button
            type="button"
            onClick={() => setWindowFilter('all')}
            className="calm-card w-full min-h-[56px] rounded-3xl text-[14px] font-medium text-[var(--ink-secondary)] cursor-pointer"
          >
            Nothing left here. Show all habits
          </button>
        ) : null}

        {done.length > 0 && (
          <Disclosure
            label={`Done (${done.length})`}
            open={showDone || allDone}
            onToggle={() => setShowDone((v) => !v)}
            locked={allDone}
          >
            {done.map((habit) => {
              const gained = state.today.completedDeltas[habit.id];
              return (
                <li key={habit.id} className="px-3 sm:px-4 min-h-[56px] py-1.5 flex items-center gap-2 sm:gap-3">
                  <span className="w-11 h-11 -ml-1.5 flex items-center justify-center shrink-0">
                    <span className="animate-check-pop w-[26px] h-[26px] rounded-full bg-[var(--sage-strong)] text-[var(--ink-on-accent)] flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 text-[14.5px] text-[var(--ink-secondary)] truncate">
                    {habit.name}
                  </span>
                  {gained > 0 && (
                    <span className="num text-[12px] text-[var(--sage-strong)]">+{gained}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onUndoHabit(habit.id)}
                    aria-label={`Undo ${habit.name}`}
                    title="Undo"
                    className="w-10 h-10 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] flex items-center justify-center shrink-0 cursor-pointer transition-ui"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </Disclosure>
        )}

        {restingToday.length > 0 && total > 0 && (
          <Disclosure
            label={`Resting today (${restingToday.length})`}
            open={showResting}
            onToggle={() => setShowResting((v) => !v)}
          >
            {restingToday.map((h) => (
              <li key={h.id} className="px-4 min-h-[48px] flex items-center gap-3 text-[14px] text-[var(--ink-muted)]">
                <span className="truncate">{h.name}</span>
              </li>
            ))}
          </Disclosure>
        )}
      </section>

      {pwa.showBanner && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <p className="text-[13px] text-[var(--ink-secondary)]">
            {pwa.canPromptInstall
              ? 'Install EloHabit to open it like an app.'
              : 'To install: tap Share, then Add to Home Screen.'}
          </p>
          <div className="flex items-center gap-1 shrink-0">
            {pwa.canPromptInstall && (
              <button
                type="button"
                onClick={() => void pwa.promptInstall()}
                className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-semibold cursor-pointer"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={pwa.dismissBanner}
              aria-label="Dismiss install message"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--elevated)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!canAccess(role, 'cloud_sync') && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <p className="text-[13px] text-[var(--ink-secondary)]">
            Your progress is only on this device. Sign in to back it up.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-semibold cursor-pointer shrink-0"
          >
            Sign in
          </button>
        </div>
      )}

      <HabitSessionPlayer
        habit={activeSession}
        onComplete={(habitId, durationSeconds) => onCompleteHabitSession(habitId, durationSeconds)}
        onClose={() => setActiveSession(null)}
      />
    </div>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 34;
  const length = 2 * Math.PI * r;
  return (
    <div
      role="progressbar"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={`${done} of ${total} habits done`}
      className="relative w-[84px] h-[84px] shrink-0"
    >
      <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--ring-track)" strokeWidth="8" />
        {done > 0 && (
          <circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke="var(--sage)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - done / total)}
            className="progress-ring-fill"
          />
        )}
      </svg>
      <span className="num absolute inset-0 flex items-center justify-center text-[19px] font-semibold text-[var(--ink)]">
        {done}/{total}
      </span>
    </div>
  );
}

function Disclosure({
  label,
  open,
  locked = false,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  locked?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="calm-card rounded-3xl overflow-hidden">
      {!locked && (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="w-full min-h-[48px] px-4 flex items-center justify-between text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
        >
          {label}
          <ChevronDown
            className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}
      {open && (
        <ul className={`divide-y divide-[var(--border-subtle)] ${locked ? '' : 'border-t border-[var(--border-subtle)]'}`}>
          {children}
        </ul>
      )}
    </div>
  );
}
