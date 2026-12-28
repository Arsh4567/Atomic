import { type CSSProperties, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { isHabitLockedForToday } from '../engine/eloEngine';
import {
  calculateUnifiedHabitGain,
  isHabitReadyToLevelUp,
  isHabitScheduledForDate,
} from '../engine/eloEngineV3';
import { canAccess, type AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { Habit, HabitTimeWindow, UserState } from '../types';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { HabitIcon } from './habitVisuals';
import { HabitSessionPlayer } from './today/HabitSessionPlayer';
import { FeatureGate } from './ui/FeatureGate';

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
  onLaunchFocus?: () => void;
  onOpenIntercept?: () => void;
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
  onLaunchFocus = () => {},
  onOpenIntercept = () => {},
}: TodayViewProps) {
  const pwa = usePwaInstall();
  const [activeSession, setActiveSession] = useState<{ habit: Habit; isPreview: boolean } | null>(null);
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('all');
  const [showResting, setShowResting] = useState(false);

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

  const filteredHabits = useMemo(() => {
    const base =
      windowFilter === 'all'
        ? scheduledToday
        : scheduledToday.filter((h) => h.timeWindow === windowFilter);
    // Keep pending habits first and completed habits neatly tucked below
    return [...base].sort((a, b) => {
      const aDone = completedIds.has(a.id) ? 1 : 0;
      const bDone = completedIds.has(b.id) ? 1 : 0;
      return aDone - bDone;
    });
  }, [scheduledToday, windowFilter, completedIds]);

  const doneCount = useMemo(
    () => scheduledToday.filter((h) => completedIds.has(h.id)).length,
    [scheduledToday, completedIds]
  );

  const accountName = useMemo(
    () => resolveAccountGreetingName(user, state),
    [user, state.profileCustomization?.displayName]
  );

  const showCloudBanner = !canAccess(role, 'cloud_sync');
  const scheduledCount = Math.max(1, scheduledToday.length);

  return (
    <div className="space-y-5 animate-panel-in">
      {showCloudBanner && (
        <FeatureGate permission="cloud_sync" onSignIn={onSignIn} compact />
      )}

      {/* Enhanced Editorial Hero Greeting */}
      <header className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          {accountName ? (
            <>
              <h1 className="dashboard-hero-title text-[28px] sm:text-[34px] font-extrabold text-[var(--ink)]">
                Hello{' '}
                <span className="dashboard-name-gradient">{accountName}</span>
              </h1>
              <p className="text-[14px] sm:text-[15px] font-medium text-[var(--ink-secondary)] mt-1 tracking-[-0.01em]">
                Start your journey
              </p>
            </>
          ) : (
            <h1 className="dashboard-hero-title text-[28px] sm:text-[34px] font-extrabold">
              <span className="dashboard-name-gradient">Start your journey</span>
            </h1>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenManageHabits}
          className="min-h-[36px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Edit habits
        </button>
      </header>

      {/* Dismissible Phone App Install Banner */}
      {pwa.showBanner && (
        <div className="calm-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/brand-logo.webp"
              alt=""
              aria-hidden="true"
              className="w-10 h-10 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--ink)] leading-tight">
                Install EloHabit on your phone
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                {pwa.canPromptInstall
                  ? 'Opens full-screen like a real app with 1 tap.'
                  : 'Tap Share, then Add to Home Screen.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {pwa.canPromptInstall && (
              <button
                type="button"
                onClick={() => void pwa.promptInstall()}
                className="min-h-[32px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer"
              >
                Install
              </button>
            )}
            <button
              type="button"
              onClick={pwa.dismissBanner}
              aria-label="Dismiss install banner"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--elevated)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* 2 Clean Quick Tools: Rewire & Focus Timer */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenIntercept}
          className="calm-card card-hover-lift rounded-2xl p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 cursor-pointer"
        >
          <img
            src="/icons/urge-shield.webp?v=4"
            alt="Rewire"
            width={40}
            height={40}
            className="w-9 h-9 sm:w-10 sm:h-10 object-contain nav-icon-3d shrink-0 select-none"
          />
          <div className="min-w-0">
            <p className="text-[13px] sm:text-[13.5px] font-semibold text-[var(--ink)] leading-tight">Rewire</p>
            <p className="text-[11px] sm:text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5">Break bad habits</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onLaunchFocus}
          className="calm-card card-hover-lift rounded-2xl p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 cursor-pointer"
        >
          <img
            src="/icons/focus-timer.webp?v=4"
            alt="Focus timer"
            width={40}
            height={40}
            className="w-9 h-9 sm:w-10 sm:h-10 object-contain nav-icon-3d shrink-0 select-none"
          />
          <div className="min-w-0">
            <p className="text-[13px] sm:text-[13.5px] font-semibold text-[var(--ink)] leading-tight">Focus Timer</p>
            <p className="text-[11px] sm:text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5">Deep focus</p>
          </div>
        </button>
      </div>

      {/* Advanced Daily Habit Tracker */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
              Today&apos;s habits
            </h2>
            {scheduledToday.length > 0 && (
              <span className="num text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-secondary)]">
                {doneCount}/{scheduledToday.length}
              </span>
            )}
          </div>

          {/* Time-of-Day Filter Pills */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]"
            role="tablist"
            aria-label="Filter habits by time of day"
          >
            {WINDOW_TABS.map((tab) => {
              const active = windowFilter === tab.id;
              const remaining = windowCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setWindowFilter(tab.id)}
                  className={`min-h-[28px] px-2.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1 transition-ui cursor-pointer ${
                    active
                      ? 'segment-active'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {remaining > 0 && tab.id !== 'all' && (
                    <span className="num text-[10px] opacity-75">{remaining}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sleek Daily Progress Line */}
        {scheduledToday.length > 0 && (
          <div
            role="progressbar"
            aria-valuenow={doneCount}
            aria-valuemin={0}
            aria-valuemax={scheduledToday.length}
            aria-label={`Daily habit progress: ${doneCount} of ${scheduledToday.length} completed`}
            className="h-1.5 w-full rounded-full bg-[var(--inset-well)] border border-[var(--border-subtle)] overflow-hidden"
          >
            <div
              className="progress-bar-fill h-full rounded-full bg-gradient-to-r from-[#047857] to-[#10B981]"
              style={{ width: `${Math.round((doneCount / scheduledToday.length) * 100)}%` }}
            />
          </div>
        )}

        {/* Habit Cards */}
        <div className="space-y-2.5" role="tabpanel" aria-label="Daily habits">
          {filteredHabits.map((habit, index) => {
            const isDone = completedIds.has(habit.id);
            const stat = state.habitStats?.[habit.id];
            const readyToLevelUp = isHabitReadyToLevelUp(habit, stat);
            const eloDelta = isDone
              ? state.today.completedDeltas[habit.id]
              : calculateUnifiedHabitGain(
                  state.elo,
                  habit.habitElo,
                  state.honor,
                  state.daysElapsed,
                  scheduledCount
                );

            const isCounter =
              habit.trackingMode === 'counter' &&
              typeof habit.targetCount === 'number' &&
              habit.targetCount > 0;
            const currentCount = isCounter ? state.today.habitProgress?.[habit.id] ?? 0 : 0;
            const targetCount = isCounter ? habit.targetCount! : 1;
            const counterPct = isCounter
              ? Math.min(100, Math.round((currentCount / targetCount) * 100))
              : 0;

            return (
              <div
                key={habit.id}
                style={{ '--stagger-i': index } as CSSProperties}
                className={`stagger-item rounded-2xl p-4 space-y-3 transition-ui ${
                  isDone ? 'obsidian-row-done animate-done-pop' : 'calm-card card-hover-lift'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="relative shrink-0 mt-0.5">
                      <HabitIcon habit={habit} size="md" />
                      {isDone && (
                        <span className="animate-check-pop absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center shadow-sm">
                          <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p
                          className={`text-[14.5px] font-semibold leading-snug ${
                            isDone ? 'text-[var(--ink-secondary)] line-through' : 'text-[var(--ink)]'
                          }`}
                        >
                          {habit.name}
                        </p>
                        {eloDelta > 0 ? (
                          <span
                            className={`num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md ${
                              isDone
                                ? 'bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                                : 'bg-[var(--inset-well)] text-[var(--ink-secondary)] border border-[var(--border-subtle)]'
                            }`}
                          >
                            +{eloDelta} Elo
                          </span>
                        ) : !isDone ? (
                          <span
                            title="Too easy for your current Elo tier. Level up or raise its difficulty in Edit habits to earn Elo."
                            className="text-[10.5px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--inset-well)] text-[var(--ink-muted)] border border-[var(--border-subtle)]"
                          >
                            Mastered
                          </span>
                        ) : null}
                      </div>

                      <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5 line-clamp-2">
                        {habit.actionSpec}
                      </p>

                      {/* Metadata Row: Duration/Target, Habit Streak, Mastery */}
                      <div className="flex items-center gap-2.5 flex-wrap mt-2 text-[11px] text-[var(--ink-muted)] num">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {isCounter
                            ? `${currentCount}/${targetCount} ${habit.targetUnit || 'reps'}`
                            : habit.timeNeeded || '5 min'}
                        </span>

                        {stat && stat.currentStreak > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[var(--amber)] font-semibold">
                            <Flame className="w-3 h-3" aria-hidden="true" />
                            {stat.currentStreak}d
                          </span>
                        )}

                        {stat && stat.recent14.length >= 2 && (
                          <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                            <Sparkles className="w-3 h-3 text-[var(--sage)]" aria-hidden="true" />
                            {stat.masteryPct}% mastery
                          </span>
                        )}

                        {readyToLevelUp && (
                          <button
                            type="button"
                            onClick={() => onLevelUpHabit(habit.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] font-semibold cursor-pointer hover:opacity-90 transition-ui"
                          >
                            <ArrowUpCircle className="w-3 h-3" aria-hidden="true" />
                            Level up
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Actions */}
                  {isDone ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="min-h-[34px] px-2.5 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                        Done
                      </span>
                      <button
                        type="button"
                        onClick={() => onUndoHabit(habit.id)}
                        aria-label={`Undo ${habit.name}`}
                        title="Undo completion"
                        className="w-8 h-8 rounded-full bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] flex items-center justify-center cursor-pointer transition-ui"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : isCounter ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={currentCount <= 0}
                        onClick={() => onUpdateHabitCounter(habit.id, -1)}
                        aria-label={`Decrease ${habit.name}`}
                        className="w-9 h-9 rounded-xl calm-btn-secondary flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateHabitCounter(habit.id, 1)}
                        aria-label={`Increase ${habit.name}`}
                        className="min-h-[36px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+1</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onCompleteHabitSession(habit.id, habit.durationSeconds || 300)
                        }
                        aria-label={`Mark ${habit.name} done`}
                        title="Mark done"
                        className="w-9 h-9 rounded-xl calm-btn-secondary text-[var(--sage-strong)] flex items-center justify-center cursor-pointer"
                      >
                        <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSession({ habit, isPreview: false })}
                        className="min-h-[36px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        Start
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Progress Bar for Measurable Counter Habits */}
                {isCounter && (
                  <div
                    role="progressbar"
                    aria-valuenow={currentCount}
                    aria-valuemin={0}
                    aria-valuemax={targetCount}
                    aria-label={`${habit.name} progress: ${currentCount} of ${targetCount} ${habit.targetUnit || 'reps'}`}
                    className="h-2 w-full rounded-full bg-[var(--inset-well)] border border-[var(--border-subtle)] overflow-hidden"
                  >
                    <div
                      className="progress-bar-fill h-full rounded-full bg-[var(--sage)]"
                      style={{ width: `${counterPct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}

          {filteredHabits.length === 0 && (
            <div className="calm-card rounded-2xl p-6 text-center space-y-3">
              <p className="text-[14px] text-[var(--ink-secondary)]">
                {scheduledToday.length === 0
                  ? 'No habits scheduled today. Use Edit habits to set up your daily plan.'
                  : `No ${windowFilter} habits scheduled today.`}
              </p>
              {windowFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setWindowFilter('all')}
                  className="min-h-[38px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-semibold cursor-pointer"
                >
                  Show all habits
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenManageHabits}
                  className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  Edit habits
                </button>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Resting Today Drawer (for weekday-scheduled habits) */}
        {restingToday.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              aria-expanded={showResting}
              aria-controls="resting-habits-list"
              onClick={() => setShowResting((v) => !v)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] flex items-center justify-between text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-ui"
            >
              <span>Resting today ({restingToday.length} scheduled for other days)</span>
              {showResting ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
            </button>
            {showResting && (
              <div id="resting-habits-list" className="mt-2 space-y-1.5">
                {restingToday.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl px-3.5 py-2.5 bg-[var(--surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 opacity-75"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HabitIcon habit={h} size="sm" />
                      <span className="text-[13px] font-medium text-[var(--ink-secondary)] truncate">
                        {h.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--ink-muted)] shrink-0">Rest day</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Guided Timed Habit Player */}
      <HabitSessionPlayer
        habit={activeSession?.habit ?? null}
        isPreview={activeSession?.isPreview ?? false}
        onComplete={(habitId, durationSeconds) => onCompleteHabitSession(habitId, durationSeconds)}
        onClose={() => setActiveSession(null)}
      />
    </div>
  );
}
