import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Flame,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { isHabitLockedForToday } from '../engine/eloEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { canAccess, type AuthRole } from '../services/permissions';
import type {
  Habit,
  LimbicFriction,
  MorningPriority,
  ShipLogCategory,
  SystemMeta,
  UserState,
} from '../types';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { HabitIcon } from './habitVisuals';
import { HabitSessionPlayer } from './today/HabitSessionPlayer';
import { FeatureGate } from './ui/FeatureGate';

interface TodayViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  localHour: number;
  phaseInfo?: CircadianPhaseInfo;
  role?: AuthRole;
  onSignIn?: () => void;
  challengeTapSeq: number;
  scoreActionSeq: number;
  firstHabitPulseSeq: number;
  onCompleteHabitSession: (habitId: string, durationSeconds: number) => void;
  onImportSystem?: (habits: Habit[], meta?: SystemMeta) => void;
  onAddCustomHabit?: (habit: Habit) => void;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
  onOpenManageHabits: () => void;
  onOpenBlueprints?: () => void;
  onOpenGuardrails?: () => void;
  onLaunchFocus?: () => void;
  onOpenIntercept?: () => void;
  onToggleBookend?: (which: 'morning' | 'evening') => void;
  onSaveMorningRitual?: (payload: {
    priorities: MorningPriority[];
    microSuckHabitId: string | null;
    availableHours: number;
  }) => void;
  onAddShipLog?: (summary: string, category: ShipLogCategory) => void;
  onChangeConsumerMinutes?: (minutes: number) => void;
  onAddFailureResume?: (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => void;
  onCompleteShutdown?: (tomorrowInbox: string) => void;
  onRateMicroSuck?: (habitId: string, resistance: LimbicFriction) => void;
}

type DayPeriod = 'morning' | 'afternoon' | 'evening';
type HabitFilter = 'all' | 'left' | 'done';

const DURATION_PRESETS = [5, 10, 15, 25, 45] as const;

function getDayPeriod(hour: number): DayPeriod {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

function getMomentumLabel(allDone: boolean, doneCount: number, totalCount: number): string {
  if (totalCount === 0) return 'Ready to begin';
  if (allDone) return 'Day Complete';
  if (doneCount === 0) return "Today's Path";
  if (doneCount === totalCount - 1) return 'Final Push';
  return 'In Momentum';
}

export function TodayView({
  state,
  habitMap,
  localHour,
  role = 'member',
  onSignIn = () => {},
  onCompleteHabitSession,
  onAddCustomHabit,
  onOpenManageHabits,
  onLaunchFocus = () => {},
  onOpenIntercept = () => {},
}: TodayViewProps) {
  const pwa = usePwaInstall();
  const [activeSession, setActiveSession] = useState<{ habit: Habit; isPreview: boolean } | null>(
    null
  );
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customAction, setCustomAction] = useState('');
  const [customMinutes, setCustomMinutes] = useState(10);
  const [filter, setFilter] = useState<HabitFilter>('all');
  const [justDoneId, setJustDoneId] = useState<string | null>(null);
  const popTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popTimerRef.current !== null) {
        window.clearTimeout(popTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!addModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addModalOpen]);

  const activeList = useMemo(() => {
    const list: Habit[] = [];
    for (const id of state.assignedHabitIds) {
      const habit = habitMap.get(id);
      if (!habit) continue;
      const isDone = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id);
      if (!isDone && isHabitLockedForToday(state, habit)) continue;
      list.push(habit);
    }
    return list;
  }, [
    state.assignedHabitIds,
    state.today.completedDeltas,
    state.isWarmupDay,
    state.simulatedHour,
    habitMap,
  ]);

  const completedIds = useMemo(
    () => new Set(Object.keys(state.today.completedDeltas)),
    [state.today.completedDeltas]
  );

  const doneCount = useMemo(
    () => activeList.filter((h) => completedIds.has(h.id)).length,
    [activeList, completedIds]
  );

  const totalCount = activeList.length;
  const remainingCount = Math.max(0, totalCount - doneCount);
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const allDone = totalCount > 0 && doneCount >= totalCount;

  const remainingMinutes = useMemo(() => {
    let totalSec = 0;
    for (const h of activeList) {
      if (!completedIds.has(h.id)) {
        totalSec += h.durationSeconds || 300;
      }
    }
    return Math.ceil(totalSec / 60);
  }, [activeList, completedIds]);

  const nextHabit = useMemo(
    () => activeList.find((h) => !completedIds.has(h.id)) ?? null,
    [activeList, completedIds]
  );

  const visibleList = useMemo(() => {
    if (filter === 'left') return activeList.filter((h) => !completedIds.has(h.id));
    if (filter === 'done') return activeList.filter((h) => completedIds.has(h.id));
    return activeList;
  }, [activeList, completedIds, filter]);

  const dayPeriod = getDayPeriod(localHour);
  const showCloudBanner = !canAccess(role, 'cloud_sync');
  const momentumLabel = getMomentumLabel(allDone, doneCount, totalCount);

  const handleQuickComplete = (habit: Habit) => {
    setJustDoneId(habit.id);
    if (popTimerRef.current !== null) {
      window.clearTimeout(popTimerRef.current);
    }
    popTimerRef.current = window.setTimeout(() => {
      setJustDoneId(null);
    }, 560);
    onCompleteHabitSession(habit.id, habit.durationSeconds || 300);
  };

  const handleSaveCustomHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    if (!trimmedName || !onAddCustomHabit) return;
    const mins = Math.max(1, Math.min(120, Math.round(customMinutes) || 10));
    const newHabit: Habit = {
      id: `custom_${Date.now().toString(36)}`,
      pillar: 'Focus & Mind',
      tier: 2,
      tierLabel: 'Standard',
      habitElo: 1000,
      name: trimmedName,
      actionSpec: customAction.trim() || `Spend ${mins} focused minutes on ${trimmedName}.`,
      timeNeeded: `${mins} min`,
      durationSeconds: mins * 60,
      coreBenefit: 'Builds daily consistency.',
      fixesProblem: 'Procrastination',
      contextTag: 'Daily',
      timeWindow: 'anytime',
    };
    onAddCustomHabit(newHabit);
    setCustomName('');
    setCustomAction('');
    setCustomMinutes(10);
    setAddModalOpen(false);
  };

  // Precision SVG Ring geometry
  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);

  return (
    <div className="space-y-5 animate-panel-in">
      {showCloudBanner && (
        <FeatureGate permission="cloud_sync" onSignIn={onSignIn} compact />
      )}

      {/* Editorial Greeting Header */}
      <header className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-muted)]">
            {formatReadableDate(state.today.date)}
          </p>
          <h1 className="text-[26px] sm:text-[30px] font-bold tracking-[-0.035em] text-[var(--ink)] leading-tight mt-0.5">
            {getGreeting(localHour)}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenManageHabits}
          className="min-h-[36px] px-3.5 rounded-xl calm-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Edit
        </button>
      </header>

      {/* Dynamic Time-Reactive Hero Progress Card */}
      <section
        className="today-hero rounded-3xl p-5 sm:p-6 space-y-5"
        data-period={dayPeriod}
        data-complete={allDone ? 'true' : 'false'}
      >
        <div className="today-hero-aura" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--elevated)] border border-[var(--border)]">
              <span
                className="today-live-dot"
                style={{
                  backgroundColor: allDone
                    ? 'var(--sage)'
                    : doneCount > 0
                    ? 'var(--sage)'
                    : 'var(--amber)',
                }}
              />
              <span className="text-[11px] font-semibold tracking-[0.04em] uppercase text-[var(--ink-secondary)]">
                {momentumLabel}
              </span>
            </div>

            <h2 className="text-[20px] sm:text-[23px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-snug pt-0.5">
              {allDone
                ? 'Every habit finished.'
                : totalCount === 0
                ? 'Build your first habit.'
                : `${doneCount} of ${totalCount} done today`}
            </h2>

            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1 font-medium">
                <Flame className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
                <span className="num">
                  {state.streak > 0 ? `${state.streak}d streak` : 'Day 1'}
                </span>
              </span>
              {!allDone && remainingCount > 0 && (
                <>
                  <span className="text-[var(--border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 num text-[var(--ink-muted)]">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    ~{remainingMinutes}m left
                  </span>
                </>
              )}
              {allDone && (
                <>
                  <span className="text-[var(--border-strong)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--sage-strong)] font-medium">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Streak protected
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Precision Animated Progress Ring */}
          <div className="relative w-[72px] h-[72px] flex items-center justify-center shrink-0">
            <svg className="w-[72px] h-[72px] -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
              <circle
                cx="36"
                cy="36"
                r={ringRadius}
                fill="none"
                stroke="var(--ring-track)"
                strokeWidth="5"
              />
              <circle
                cx="36"
                cy="36"
                r={ringRadius}
                fill="none"
                stroke={allDone ? 'var(--sage)' : 'var(--ink)'}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="today-ring-progress"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              {allDone ? (
                <span className="w-7 h-7 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center today-check-pop">
                  <Check className="w-4 h-4" strokeWidth={3} />
                </span>
              ) : (
                <span className="num text-[14px] font-bold tracking-tight text-[var(--ink)]">
                  {progressPct}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Sleek Glint Progress Bar */}
        <div className="relative z-10 h-1.5 w-full rounded-full bg-[var(--inset-well)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--sage)] today-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Single Clear Next-Move CTA */}
        {nextHabit && (
          <button
            type="button"
            onClick={() => setActiveSession({ habit: nextHabit, isPreview: false })}
            className="relative z-10 w-full min-h-[48px] px-4 rounded-2xl calm-btn-primary btn-shimmer text-[14px] font-semibold flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                <Play className="w-3 h-3 fill-current translate-x-[0.5px]" aria-hidden="true" />
              </span>
              <span className="truncate">Start: {nextHabit.name}</span>
            </span>
            <span className="text-[11.5px] opacity-75 num shrink-0">
              {nextHabit.timeNeeded || '5 min'}
            </span>
          </button>
        )}
      </section>

      {/* Dismissible Phone App Install Banner */}
      {pwa.showBanner && (
        <div className="calm-card rounded-2xl p-3.5 flex items-center justify-between gap-3 today-stagger">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/brand-logo.webp"
              alt=""
              aria-hidden="true"
              className="w-9 h-9 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--ink)] leading-tight">
                Install EloHabit on your phone
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                {pwa.canPromptInstall
                  ? 'Opens full-screen like a native app.'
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

      {/* 2 Tactile Bento Quick Tools */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenIntercept}
          className="today-tool-tile rounded-2xl p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/icons/urge-shield.webp"
              alt="Rewire"
              width={36}
              height={36}
              className="w-9 h-9 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[var(--ink)] leading-tight">Rewire</p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5 truncate">
                Break loops
              </p>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-[var(--ink-muted)] opacity-60 shrink-0 today-tool-arrow"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onLaunchFocus}
          className="today-tool-tile rounded-2xl p-3.5 sm:p-4 text-left flex items-center justify-between gap-2 cursor-pointer"
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src="/icons/focus-timer.webp"
              alt="Focus Timer"
              width={36}
              height={36}
              className="w-9 h-9 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[var(--ink)] leading-tight">
                Focus Timer
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5 truncate">
                Deep study
              </p>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-[var(--ink-muted)] opacity-60 shrink-0 today-tool-arrow"
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Smart Daily Habit Checklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2.5">
            <h3 className="text-[13.5px] font-semibold text-[var(--ink)]">Today&apos;s habits</h3>
            {totalCount > 0 && doneCount > 0 && doneCount < totalCount && (
              <div
                className="inline-flex p-0.5 rounded-lg bg-[var(--inset-well)] border border-[var(--border-subtle)]"
                role="tablist"
                aria-label="Filter habits"
              >
                {(['all', 'left', 'done'] as const).map((tab) => {
                  const active = filter === tab;
                  const label =
                    tab === 'all' ? 'All' : tab === 'left' ? `Left (${remainingCount})` : `Done`;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(tab)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                        active
                          ? 'segment-active'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)] border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {onAddCustomHabit && (
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="min-h-[30px] px-2.5 rounded-lg text-[12px] font-semibold text-[var(--sage-strong)] hover:bg-[var(--sage-soft)] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {visibleList.map((habit, idx) => {
            const isDone = completedIds.has(habit.id);
            const isNext = !isDone && nextHabit?.id === habit.id;
            const isPopping = justDoneId === habit.id;

            return (
              <div
                key={habit.id}
                data-done={isDone ? 'true' : 'false'}
                data-next={isNext ? 'true' : 'false'}
                style={{ animationDelay: `${Math.min(idx * 45, 220)}ms` }}
                className="today-habit-card today-stagger rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="relative shrink-0 mt-0.5">
                    <HabitIcon habit={habit} size="md" />
                    {isDone && (
                      <span
                        className={`absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center shadow-sm ${
                          isPopping ? 'today-check-pop' : ''
                        }`}
                      >
                        {isPopping && <span className="today-shock-ring" aria-hidden="true" />}
                        <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p
                        className={`text-[14.5px] font-semibold leading-snug transition-colors ${
                          isDone
                            ? 'text-[var(--ink-muted)] line-through decoration-[var(--border-strong)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        {habit.name}
                      </p>
                      {isNext && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--sage-strong)]">
                          Up Next
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-[12.5px] mt-0.5 line-clamp-2 leading-relaxed ${
                        isDone ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {habit.actionSpec}
                    </p>

                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] mt-1.5 num">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {habit.timeNeeded || '5 min'}
                    </span>
                  </div>
                </div>

                {isDone ? (
                  <span
                    className={`px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                      isPopping ? 'today-check-pop' : ''
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                    Done
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickComplete(habit)}
                      aria-label={`Mark ${habit.name} done`}
                      title="Mark done"
                      className="w-9 h-9 rounded-xl calm-btn-secondary text-[var(--sage-strong)] hover:border-[var(--sage-border)] hover:bg-[var(--sage-soft)] flex items-center justify-center cursor-pointer"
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
            );
          })}

          {activeList.length === 0 && (
            <div className="calm-card rounded-2xl p-6 text-center space-y-3">
              <p className="text-[14px] text-[var(--ink-secondary)]">
                No habits active right now. Add one small habit to start your streak.
              </p>
              {onAddCustomHabit && (
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add my first habit
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Guided Timed Habit Player */}
      <HabitSessionPlayer
        habit={activeSession?.habit ?? null}
        isPreview={activeSession?.isPreview ?? false}
        onComplete={(habitId, durationSeconds) => onCompleteHabitSession(habitId, durationSeconds)}
        onClose={() => setActiveSession(null)}
      />

      {/* Refined Add Custom Habit Modal */}
      {addModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-[4px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-habit-title"
        >
          <div className="w-full max-w-md calm-card rounded-3xl p-5 sm:p-6 space-y-4 today-modal-in">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="add-habit-title" className="text-[17px] font-bold text-[var(--ink)]">
                  Add a daily habit
                </h2>
                <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
                  Keep it small enough to win even on busy days.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomHabit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  Habit name
                </span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g. Study Maths without phone"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  Simple action (optional)
                </span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Put phone in another room and solve 5 problems"
                  value={customAction}
                  onChange={(e) => setCustomAction(e.target.value)}
                  className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                    Time needed
                  </span>
                  <span className="num text-[12px] font-semibold text-[var(--ink)]">
                    {customMinutes} min
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {DURATION_PRESETS.map((m) => {
                    const active = customMinutes === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCustomMinutes(m)}
                        className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold num border transition-all cursor-pointer ${
                          active
                            ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                            : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {m}m
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer"
                >
                  Save habit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}