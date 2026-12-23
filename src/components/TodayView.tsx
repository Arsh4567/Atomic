import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Dices, Lock, Sparkles } from 'lucide-react';
import {
  isHabitLockedForToday,
  RANDOM_CHALLENGE_BONUS_ELO,
} from '../engine/eloEngine';
import { useTiltPress } from '../hooks/useTiltPress';
import type { Habit, HabitTimeWindow, UserState } from '../types';
import {
  formatCompactTime,
  formatDifficultyLabel,
  PillarBadge,
  WindowBadge,
} from './habitVisuals';
import { TelemetryHero } from './HudBar';
import { PointRevealPill } from './PointRevealPill';

interface TodayViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  localHour: number;
  habitTapSeqs: Record<string, number>;
  challengeTapSeq: number;
  scoreActionSeq: number;
  firstHabitPulseSeq: number;
  onToggleHabit: (habitId: string) => void;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
  onOpenManageHabits: () => void;
}

const PARTICLE_SPECS = [
  { px: '-22px', py: '-16px', size: 4, color: 'var(--sage)', delay: 0 },
  { px: '0px', py: '-24px', size: 3.5, color: 'var(--sage)', delay: 18 },
  { px: '22px', py: '-15px', size: 4, color: 'var(--slate)', delay: 10 },
  { px: '24px', py: '4px', size: 3, color: 'var(--sage)', delay: 24 },
  { px: '17px', py: '21px', size: 3.5, color: 'var(--amber)', delay: 12 },
  { px: '-1px', py: '24px', size: 3, color: 'var(--sage)', delay: 28 },
  { px: '-19px', py: '19px', size: 3.5, color: 'var(--sage)', delay: 8 },
  { px: '-24px', py: '2px', size: 3, color: 'var(--slate)', delay: 20 },
] as const;

interface HabitCardProps {
  habit: Habit;
  isDone: boolean;
  isLocked: boolean;
  earnedDelta: number | null;
  tapSeq: number;
  onToggle: (habitId: string) => void;
}

const HabitCard = memo(function HabitCard({
  habit,
  isDone,
  isLocked,
  earnedDelta,
  tapSeq,
  onToggle,
}: HabitCardProps) {
  const difficulty = formatDifficultyLabel(habit.tier);
  const tilt = useTiltPress<HTMLDivElement>(3, 3.5);
  const [expanded, setExpanded] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);

  const prevDoneRef = useRef(isDone);
  const prevTapSeqRef = useRef(tapSeq);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const wasDone = prevDoneRef.current;
    const isDirectTap = tapSeq !== prevTapSeqRef.current && tapSeq > 0;
    prevDoneRef.current = isDone;
    prevTapSeqRef.current = tapSeq;

    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = null;
    }

    if (isDone && !wasDone && isDirectTap) {
      setJustCompleted(true);
      burstTimerRef.current = window.setTimeout(() => {
        setJustCompleted(false);
        burstTimerRef.current = null;
      }, 520);
    } else if (!isDone || !isDirectTap) {
      setJustCompleted(false);
    }
  }, [isDone, tapSeq]);

  const handleCardClick = () => {
    if (isLocked) return;
    onToggle(habit.id);
  };

  const ruleId = `habit-rule-${habit.id}`;

  return (
    <li className="habit-card-contain relative">
      <div
        {...(!isLocked ? tilt.tiltProps : {})}
        data-testid={`habit-card-${habit.id}`}
        onClick={handleCardClick}
        className={`relative z-[1] w-full rounded-2xl px-2.5 py-2.5 sm:px-4 sm:py-3.5 transition-colors duration-150 ${
          isLocked
            ? 'bg-[var(--elevated)]/70 border border-[var(--border-subtle)] cursor-not-allowed'
            : isDone
            ? 'tilt-card obsidian-row-done cursor-pointer'
            : 'tilt-card obsidian-row cursor-pointer'
        }`}
      >
        {!isLocked && <div className="tilt-glint" aria-hidden="true" />}

        <div
          className={`relative z-[1] flex items-center justify-between gap-1.5 sm:gap-3 ${
            isLocked ? 'opacity-60' : ''
          }`}
        >
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
            {/* 44x44 accessible checkbox hit target with 24x24 3D flip cube + flat sibling particles */}
            <button
              type="button"
              disabled={isLocked}
              aria-pressed={isLocked ? undefined : isDone}
              aria-label={
                isLocked
                  ? `${habit.name}, Tomorrow morning`
                  : isDone && earnedDelta !== null
                  ? `Undo ${habit.name}, earned +${earnedDelta}`
                  : `Complete ${habit.name}`
              }
              data-testid={`habit-check-${habit.id}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                if (!isLocked) onToggle(habit.id);
              }}
              className={`relative w-[44px] h-[44px] -ml-2.5 -mr-2 -my-2 flex items-center justify-center shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sage)] ${
                isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
            >
              {isLocked ? (
                <span className="w-[24px] h-[24px] rounded-[7px] border border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--ink-muted)] flex items-center justify-center">
                  <Lock className="w-3 h-3" strokeWidth={2.2} aria-hidden="true" />
                </span>
              ) : (
                <>
                  {justCompleted &&
                    PARTICLE_SPECS.map((p, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className="check-particle"
                        style={
                          {
                            width: `${p.size}px`,
                            height: `${p.size}px`,
                            backgroundColor: p.color,
                            animationDelay: `${p.delay}ms`,
                            '--px': p.px,
                            '--py': p.py,
                          } as React.CSSProperties
                        }
                      />
                    ))}

                  <span className="check-stage" aria-hidden="true">
                    <span
                      className={`check-cube ${isDone ? 'is-checked' : ''} ${
                        isDone && justCompleted ? 'just-completed' : ''
                      }`}
                    >
                      <span className="check-face check-face-front" />
                      <span className="check-face check-face-back">
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M3.2 8.4L6.5 11.7L12.8 4.8"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            pathLength="100"
                            className="check-svg-path"
                          />
                        </svg>
                      </span>
                    </span>
                  </span>
                </>
              )}
            </button>

            {/* Always-visible crisp Pillar Icon Badge (32x32 mobile, 36x36 desktop) */}
            <span className="sm:hidden shrink-0" data-testid={`pillar-mobile-${habit.id}`}>
              <PillarBadge pillar={habit.pillar} size="sm" />
            </span>
            <span className="hidden sm:inline-flex shrink-0">
              <PillarBadge pillar={habit.pillar} size="md" />
            </span>

            <div className="min-w-0 flex-1">
              <p
                className={`text-[13.5px] sm:text-[15px] font-semibold leading-[1.25] line-clamp-2 ${
                  isDone ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'
                }`}
              >
                {habit.name}
              </p>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 sm:mt-1">
                <span className="text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
                  {difficulty} ·{' '}
                  <span className="num">{formatCompactTime(habit.timeNeeded)}</span>
                </span>
                <WindowBadge window={habit.timeWindow} />
              </div>
            </div>
          </div>

          {/* Right side: expand chevron + tactile Reveal pill (or Tomorrow morning badge) */}
          <div className="shrink-0 flex items-center gap-0.5 sm:gap-1.5 -mr-0.5 sm:mr-0">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={ruleId}
              aria-label={
                expanded ? `Hide details for ${habit.name}` : `Show details for ${habit.name}`
              }
              data-testid={`habit-expand-${habit.id}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-colors duration-150 cursor-pointer shrink-0"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  expanded ? 'rotate-180' : 'rotate-0'
                }`}
                aria-hidden="true"
              />
            </button>

            {isLocked ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--elevated)] text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
                Tomorrow
              </span>
            ) : (
              <PointRevealPill
                completed={isDone}
                earnedDelta={earnedDelta}
                tapSeq={tapSeq}
              />
            )}
          </div>
        </div>

        {/* 3D Hinge Unfold for Habit Action Rule */}
        <div
          id={ruleId}
          data-open={expanded ? 'true' : 'false'}
          aria-hidden={!expanded}
          data-testid={`habit-hinge-${habit.id}`}
          className={`relative z-[1] hinge-grid ${
            expanded ? '' : 'pointer-events-none'
          }`}
        >
          <div className="hinge-clip">
            <div className="hinge-inner pt-3 mt-3 border-t border-[var(--border-subtle)] pl-10 sm:pl-12 pr-2">
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                {habit.actionSpec}
              </p>
              {habit.coreBenefit && (
                <p className="text-[12px] text-[var(--ink-muted)] mt-1 leading-snug">
                  {habit.coreBenefit}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
});

interface SurpriseExtraCardProps {
  catalog: Habit[];
  assignedHabitIds: string[];
  challengeHabit: Habit | null;
  challengeCompleted: boolean;
  bonusDelta: number | null;
  dateKey: string;
  challengeTapSeq: number;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
}

const SurpriseExtraCard = memo(function SurpriseExtraCard({
  catalog,
  assignedHabitIds,
  challengeHabit,
  challengeCompleted,
  bonusDelta,
  dateKey,
  challengeTapSeq,
  onRollChallenge,
  onToggleChallenge,
}: SurpriseExtraCardProps) {
  const tilt = useTiltPress<HTMLElement>(3, 3.5);
  const [dealPhase, setDealPhase] = useState<'idle' | 'out' | 'in-prep' | 'land'>('idle');
  const [isSpinning, setIsSpinning] = useState(false);
  const [previewHabit, setPreviewHabit] = useState<Habit | null>(null);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const handleSpin = useCallback(() => {
    if (isSpinning || challengeCompleted) return;

    const assignedSet = new Set(assignedHabitIds);
    const eligible = catalog.filter(
      (h) => !assignedSet.has(h.id) && h.id !== challengeHabit?.id
    );

    if (eligible.length === 0) {
      onRollChallenge();
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      onRollChallenge();
      return;
    }

    setIsSpinning(true);

    const runFinalFlip = () => {
      setDealPhase('out');
      schedule(() => {
        setPreviewHabit(null);
        onRollChallenge();
        setDealPhase('in-prep');
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = window.requestAnimationFrame(() => {
            if (!mountedRef.current) return;
            setDealPhase('land');
            schedule(() => {
              setDealPhase('idle');
              setIsSpinning(false);
            }, 150);
          });
        });
      }, 170);
    };

    if (eligible.length >= 2) {
      const tease = eligible[Math.floor(Math.random() * eligible.length)];
      setDealPhase('out');
      schedule(() => {
        setPreviewHabit(tease);
        setDealPhase('in-prep');
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = window.requestAnimationFrame(() => {
            if (!mountedRef.current) return;
            setDealPhase('idle');
            schedule(runFinalFlip, 110);
          });
        });
      }, 145);
    } else {
      runFinalFlip();
    }
  }, [
    isSpinning,
    challengeCompleted,
    assignedHabitIds,
    catalog,
    challengeHabit?.id,
    onRollChallenge,
    schedule,
  ]);

  const displayedHabit = previewHabit ?? challengeHabit;

  return (
    <section
      {...tilt.tiltProps}
      data-testid="surprise-extra-card"
      className="obsidian-card tilt-card rounded-[20px] p-4 sm:p-5"
    >
      <div className="tilt-glint" aria-hidden="true" />

      <div className="relative z-[1] rounded-2xl border border-dashed border-[var(--border-strong)] p-3.5 sm:p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[14px] font-semibold text-[var(--ink)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--sage)]" strokeWidth={2} aria-hidden="true" />
              Surprise extra
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)] leading-snug">
              1 optional bonus task daily.
            </p>
          </div>
        </div>

        {displayedHabit ? (
          <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-3.5 space-y-3">
            <div
              className="surprise-deal-slot"
              data-phase={dealPhase}
              data-testid="surprise-deal-slot"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <PillarBadge pillar={displayedHabit.pillar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                      {displayedHabit.name}
                    </p>
                    <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                      {displayedHabit.actionSpec}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {formatDifficultyLabel(displayedHabit.tier)} ·{' '}
                        <span className="num">
                          {formatCompactTime(displayedHabit.timeNeeded)}
                        </span>
                      </span>
                      <WindowBadge window={displayedHabit.timeWindow} />
                    </div>
                  </div>
                </div>

                <div className="shrink-0 self-start">
                  <PointRevealPill
                    key={`${displayedHabit.id}-${dateKey}`}
                    completed={previewHabit === null && challengeCompleted}
                    earnedDelta={
                      previewHabit === null && challengeCompleted
                        ? bonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO
                        : null
                    }
                    tapSeq={previewHabit === null ? challengeTapSeq : 0}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSpinning}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onToggleChallenge}
                aria-pressed={challengeCompleted}
                data-testid="surprise-complete-btn"
                className={`flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 disabled:opacity-60 cursor-pointer whitespace-nowrap ${
                  challengeCompleted
                    ? 'bg-[var(--sage)] text-[var(--ink-on-accent)] hover:bg-[var(--sage-strong)]'
                    : 'calm-btn-primary'
                }`}
              >
                {challengeCompleted ? 'Done' : 'Mark done'}
              </button>

              {!challengeCompleted && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleSpin}
                  data-testid="surprise-spin-btn"
                  aria-label="Spin a different surprise extra"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl calm-btn-secondary disabled:opacity-50 disabled:cursor-not-allowed text-[13px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Spin one
                </button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isSpinning}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleSpin}
            data-testid="surprise-spin-btn"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl calm-btn-secondary disabled:opacity-50 disabled:cursor-not-allowed text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Dices className="w-4 h-4 text-[var(--ink-secondary)]" />
            Spin one
          </button>
        )}
      </div>
    </section>
  );
});

export function TodayView({
  state,
  habitMap,
  localHour,
  habitTapSeqs,
  challengeTapSeq,
  scoreActionSeq,
  firstHabitPulseSeq,
  onToggleHabit,
  onRollChallenge,
  onToggleChallenge,
  onOpenManageHabits,
}: TodayViewProps) {
  const { activeList, lockedList } = useMemo(() => {
    const active: Habit[] = [];
    const locked: Habit[] = [];
    for (const id of state.assignedHabitIds) {
      const habit = habitMap.get(id);
      if (!habit) continue;
      const isDone = Object.prototype.hasOwnProperty.call(
        state.today.completedDeltas,
        habit.id
      );
      if (!isDone && isHabitLockedForToday(state, habit)) {
        locked.push(habit);
      } else {
        active.push(habit);
      }
    }
    return { activeList: active, lockedList: locked };
  }, [
    state.assignedHabitIds,
    state.today.completedDeltas,
    state.isWarmupDay,
    state.simulatedHour,
    habitMap,
  ]);

  const groupedSections = useMemo(() => {
    const order: HabitTimeWindow[] =
      localHour >= 17
        ? ['evening', 'anytime', 'morning']
        : localHour >= 12
        ? ['anytime', 'evening', 'morning']
        : ['morning', 'anytime', 'evening'];

    const currentWindow = order[0];
    const labelMap: Record<HabitTimeWindow, string> = {
      morning: currentWindow === 'morning' ? 'Now · Morning' : 'Morning',
      anytime: currentWindow === 'anytime' ? 'Now · Anytime' : 'Anytime',
      evening: currentWindow === 'evening' ? 'Now · Evening' : 'Evening',
    };

    const byWindow: Record<HabitTimeWindow, Habit[]> = {
      morning: [],
      anytime: [],
      evening: [],
    };
    for (const habit of activeList) {
      byWindow[habit.timeWindow].push(habit);
    }

    return order
      .map((win) => ({
        key: win,
        label: labelMap[win],
        isCurrent: win === currentWindow,
        habits: byWindow[win],
      }))
      .filter((sec) => sec.habits.length > 0);
  }, [activeList, localHour]);

  const habitDeltaSum = useMemo(
    () =>
      Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0),
    [state.today.completedDeltas]
  );

  const randomDelta = state.today.randomChallengeCompleted
    ? state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO
    : 0;
  const todayDelta = habitDeltaSum + randomDelta;

  const completedCount = useMemo(
    () =>
      activeList.filter((h) =>
        Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id)
      ).length,
    [activeList, state.today.completedDeltas]
  );

  const challengeHabit = state.today.randomChallengeHabitId
    ? habitMap.get(state.today.randomChallengeHabitId) ?? null
    : null;

  return (
    <div className="space-y-3 sm:space-y-5 animate-panel-in">
      <TelemetryHero
        elo={state.elo}
        todayDelta={todayDelta}
        streak={state.streak}
        freezes={state.freezes}
        daysElapsed={state.daysElapsed}
        isWarmupDay={state.isWarmupDay}
        activeCount={activeList.length}
        doneCount={completedCount}
        todayDate={state.today.date}
        history={state.history}
        scoreActionSeq={scoreActionSeq}
        firstHabitPulseSeq={firstHabitPulseSeq}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Timeline-Grouped Priority Plan */}
        <section className="lg:col-span-8 space-y-2.5 sm:space-y-3.5" data-testid="habit-list">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
              Today&apos;s plan
            </h1>
            <button
              type="button"
              onClick={onOpenManageHabits}
              className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
            >
              Edit plan
            </button>
          </div>

          <div className="space-y-3 sm:space-y-4">
            {groupedSections.map((section) => (
              <div key={section.key} className="space-y-1.5 sm:space-y-2">
                <div className="flex items-center gap-2 px-0.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      section.isCurrent ? 'bg-[var(--sage)]' : 'bg-[var(--border-strong)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[11px] font-semibold tracking-[0.08em] uppercase ${
                      section.isCurrent ? 'text-[var(--ink-secondary)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {section.label}
                  </span>
                </div>

                {/* Vertical rhythm connector rail */}
                <div className="relative">
                  {section.habits.length > 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[22px] sm:left-[29px] top-6 bottom-6 w-px bg-[var(--rail-line)]"
                    />
                  )}
                  <ul className="space-y-1.5 sm:space-y-2">
                    {section.habits.map((habit) => {
                      const isDone = Object.prototype.hasOwnProperty.call(
                        state.today.completedDeltas,
                        habit.id
                      );
                      const earnedDelta = isDone
                        ? state.today.completedDeltas[habit.id]
                        : null;

                      return (
                        <HabitCard
                          key={`${habit.id}-${state.today.date}`}
                          habit={habit}
                          isDone={isDone}
                          isLocked={false}
                          earnedDelta={earnedDelta}
                          tapSeq={habitTapSeqs[habit.id] ?? 0}
                          onToggle={onToggleHabit}
                        />
                      );
                    })}
                  </ul>
                </div>
              </div>
            ))}

            {lockedList.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2 px-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--slate)] shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[var(--ink-muted)]">
                    Tomorrow morning
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] ml-auto">
                    Morning tasks start tomorrow
                  </span>
                </div>

                <ul className="space-y-2" aria-label="Tomorrow morning">
                  {lockedList.map((habit) => (
                    <HabitCard
                      key={`${habit.id}-${state.today.date}`}
                      habit={habit}
                      isDone={false}
                      isLocked={true}
                      earnedDelta={null}
                      tapSeq={0}
                      onToggle={onToggleHabit}
                    />
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Secondary Column: Sleek Surprise Extra */}
        <aside className="lg:col-span-4 space-y-3.5 lg:pt-8">
          <SurpriseExtraCard
            catalog={state.catalog}
            assignedHabitIds={state.assignedHabitIds}
            challengeHabit={challengeHabit}
            challengeCompleted={state.today.randomChallengeCompleted}
            bonusDelta={state.today.randomChallengeBonusDelta}
            dateKey={state.today.date}
            challengeTapSeq={challengeTapSeq}
            onRollChallenge={onRollChallenge}
            onToggleChallenge={onToggleChallenge}
          />
        </aside>
      </div>
    </div>
  );
}
