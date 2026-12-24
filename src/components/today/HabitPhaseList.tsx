import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, Lock, Play, ShieldCheck } from 'lucide-react';
import { useTiltPress } from '../../hooks/useTiltPress';
import {
  BASELINE_HABIT_THRESHOLD,
  getHabitBiologicalPhase,
  IGNITION_DURATION_SECONDS,
  nextIgnitionState,
  type IgnitionPhase,
} from '../../services/ritualService';
import type { Habit } from '../../types';
import {
  formatCompactTime,
  formatDifficultyLabel,
  PillarBadge,
} from '../habitVisuals';
import { PointRevealPill } from '../PointRevealPill';

interface HabitPhaseListProps {
  activeList: Habit[];
  lockedList: Habit[];
  completedDeltas: Record<string, number>;
  habitTapSeqs: Record<string, number>;
  microSuckHabitId: string | null;
  todayDate: string;
  onToggleHabit: (habitId: string) => void;
  onLaunchFocus: () => void;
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

const PHASE_META: Record<1 | 2 | 3, { title: string; subtitle: string; dotClass: string }> = {
  1: { title: 'Phase 1 · Morning Peak', subtitle: 'High friction & early effort', dotClass: 'bg-[var(--sage)]' },
  2: { title: 'Phase 2 · Calm Flow', subtitle: 'Creative, connection & steady reps', dotClass: 'bg-[var(--slate)]' },
  3: { title: 'Phase 3 · Evening Wind-Down', subtitle: 'Low light & sleep protection', dotClass: 'bg-[var(--amber)]' },
};

interface PhaseHabitCardProps {
  habit: Habit;
  isDone: boolean;
  isLocked: boolean;
  isMicroSuck: boolean;
  earnedDelta: number | null;
  tapSeq: number;
  onToggle: (habitId: string) => void;
  onLaunchFocus: () => void;
}

const PhaseHabitCard = memo(function PhaseHabitCard({
  habit,
  isDone,
  isLocked,
  isMicroSuck,
  earnedDelta,
  tapSeq,
  onToggle,
  onLaunchFocus,
}: PhaseHabitCardProps) {
  const difficulty = formatDifficultyLabel(habit.tier);
  const tilt = useTiltPress<HTMLDivElement>(3, 3.5);
  const [expanded, setExpanded] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);
  const [ignitionPhase, setIgnitionPhase] = useState<IgnitionPhase>('idle');
  const [ignitionSeconds, setIgnitionSeconds] = useState<number>(IGNITION_DURATION_SECONDS);

  const prevDoneRef = useRef(isDone);
  const prevTapSeqRef = useRef(tapSeq);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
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
      setIgnitionPhase('idle');
      setIgnitionSeconds(IGNITION_DURATION_SECONDS);
      burstTimerRef.current = window.setTimeout(() => {
        setJustCompleted(false);
        burstTimerRef.current = null;
      }, 520);
    } else if (!isDone || !isDirectTap) {
      setJustCompleted(false);
    }
  }, [isDone, tapSeq]);

  useEffect(() => {
    if (ignitionPhase !== 'running') return;
    const id = window.setInterval(() => {
      setIgnitionSeconds((prev) => {
        const next = nextIgnitionState('running', 'tick', prev);
        if (next.phase === 'complete') {
          window.clearInterval(id);
          setIgnitionPhase('complete');
        }
        return next.secondsLeft;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [ignitionPhase]);

  const frictionLevel = habit.limbicFriction ?? habit.defaultLimbicFriction ?? Math.min(5, Math.max(1, habit.tier + 1));
  const ruleId = `habit-rule-${habit.id}`;

  return (
    <li className="habit-card-contain relative">
      <div
        {...(!isLocked ? tilt.tiltProps : {})}
        data-testid={`habit-card-${habit.id}`}
        onClick={() => {
          if (!isLocked) onToggle(habit.id);
        }}
        className={`relative z-[1] w-full rounded-2xl px-2.5 py-2.5 sm:px-4 sm:py-3.5 transition-colors duration-150 ${
          isLocked
            ? 'bg-[var(--elevated)]/70 border border-[var(--border-subtle)] cursor-not-allowed'
            : isDone
            ? 'tilt-card obsidian-row-done cursor-pointer'
            : 'tilt-card obsidian-row cursor-pointer'
        }`}
      >
        {!isLocked && <div className="tilt-glint" aria-hidden="true" />}

        <div className={`relative z-[1] flex items-center justify-between gap-1.5 sm:gap-3 ${isLocked ? 'opacity-60' : ''}`}>
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
            {/* 44x44 accessible checkbox hit target */}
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
                        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

            <span className="sm:hidden shrink-0">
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

              {/* Calm metadata line with Limbic Friction dots (1–5) & Micro-Suck label */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-[var(--ink-secondary)]">
                <span className="whitespace-nowrap">
                  {difficulty} · <span className="num">{formatCompactTime(habit.timeNeeded)}</span>
                </span>
                <span
                  className="inline-flex items-center gap-0.5"
                  aria-label={`Friction ${frictionLevel} of 5`}
                  title={`Friction ${frictionLevel}/5`}
                >
                  {[1, 2, 3, 4, 5].map((dot) => (
                    <span
                      key={dot}
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        dot <= frictionLevel ? 'bg-[var(--amber)]' : 'bg-[var(--border-strong)] opacity-45'
                      }`}
                    />
                  ))}
                </span>
                {isMicroSuck && (
                  <span className="font-semibold text-[var(--sage)] whitespace-nowrap">
                    · Micro-Suck
                  </span>
                )}
                {!isLocked && !isDone && ignitionPhase === 'idle' && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = nextIgnitionState('idle', 'start', IGNITION_DURATION_SECONDS);
                      setIgnitionPhase(next.phase);
                      setIgnitionSeconds(next.secondsLeft);
                    }}
                    data-testid={`ignition-start-mobile-${habit.id}`}
                    aria-label={`Start 30 seconds of ${habit.name}`}
                    className="sm:hidden min-h-[26px] px-2 rounded-md border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    <span className="num">30s</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-1 -mr-0.5 sm:mr-0">
            {/* One-tap 30s Ignition Rule (inline on sm+ screens) */}
            {!isLocked && !isDone && ignitionPhase === 'idle' && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const next = nextIgnitionState('idle', 'start', IGNITION_DURATION_SECONDS);
                  setIgnitionPhase(next.phase);
                  setIgnitionSeconds(next.secondsLeft);
                }}
                data-testid={`ignition-start-${habit.id}`}
                aria-label={`Start 30 seconds of ${habit.name}`}
                className="hidden sm:inline-flex min-h-[34px] px-2 rounded-lg border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[11px] font-semibold items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                <span className="num">30s</span>
              </button>
            )}

            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={ruleId}
              aria-label={expanded ? `Hide details for ${habit.name}` : `Show details for ${habit.name}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-colors cursor-pointer shrink-0"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : 'rotate-0'}`}
                aria-hidden="true"
              />
            </button>

            {isLocked ? (
              <span className="inline-flex items-center px-2 py-1 rounded-full bg-[var(--elevated)] text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
                Tomorrow
              </span>
            ) : (
              <PointRevealPill completed={isDone} earnedDelta={earnedDelta} tapSeq={tapSeq} />
            )}
          </div>
        </div>

        {/* Inline 30-Second Ignition Micro-Timer */}
        {!isLocked && !isDone && ignitionPhase !== 'idle' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            data-testid={`ignition-panel-${habit.id}`}
            className="relative z-[1] mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2"
          >
            {ignitionPhase === 'running' ? (
              <>
                <span className="text-[12px] text-[var(--ink)] font-medium num">
                  30s ignition running · <strong className="text-[var(--sage)]">{ignitionSeconds}s</strong> left
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = nextIgnitionState(ignitionPhase, 'reset', ignitionSeconds);
                    setIgnitionPhase(next.phase);
                    setIgnitionSeconds(next.secondsLeft);
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--inset-well)] text-[11px] text-[var(--ink-secondary)] cursor-pointer transition-colors"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <span className="text-[12px] font-semibold text-[var(--sage)]">
                  30s cleared — inertia broken.
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIgnitionPhase('idle');
                      onToggle(habit.id);
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[var(--sage)] text-[var(--ink-on-accent)] text-[11px] font-semibold cursor-pointer transition-opacity"
                  >
                    Mark done
                  </button>
                  <button
                    type="button"
                    onClick={onLaunchFocus}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)] text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    Launch Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => setIgnitionPhase('idle')}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] text-[11px] font-medium cursor-pointer transition-colors"
                  >
                    Keep going
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* 3D Hinge Unfold for Habit Action Rule */}
        <div
          id={ruleId}
          data-open={expanded ? 'true' : 'false'}
          aria-hidden={!expanded}
          className={`relative z-[1] hinge-grid ${expanded ? '' : 'pointer-events-none'}`}
        >
          <div className="hinge-clip">
            <div className="hinge-inner pt-3 mt-3 border-t border-[var(--border-subtle)] pl-10 sm:pl-12 pr-2">
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">{habit.actionSpec}</p>
              {habit.coreBenefit && (
                <p className="text-[12px] text-[var(--ink-muted)] mt-1 leading-snug">{habit.coreBenefit}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
});

export const HabitPhaseList = memo(function HabitPhaseList({
  activeList,
  lockedList,
  completedDeltas,
  habitTapSeqs,
  microSuckHabitId,
  todayDate,
  onToggleHabit,
  onLaunchFocus,
  onOpenManageHabits,
}: HabitPhaseListProps) {
  const byPhase: Record<1 | 2 | 3, Habit[]> = { 1: [], 2: [], 3: [] };
  for (const h of activeList) {
    byPhase[getHabitBiologicalPhase(h)].push(h);
  }

  const doneCount = activeList.filter((h) =>
    Object.prototype.hasOwnProperty.call(completedDeltas, h.id)
  ).length;
  const baselineSecured =
    activeList.length > 0 && doneCount >= Math.min(BASELINE_HABIT_THRESHOLD, activeList.length);

  return (
    <section className="space-y-3" data-testid="habit-list">
      <div className="flex items-center justify-between gap-3 px-0.5">
        <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
          Today&apos;s 3-phase plan
        </h1>
        <button
          type="button"
          onClick={onOpenManageHabits}
          className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap"
        >
          Edit plan
        </button>
      </div>

      {/* Calm Stopping Cue Banner once 4-of-6 baseline is secured */}
      {baselineSecured && (
        <div
          role="status"
          data-testid="baseline-stopping-cue"
          className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-4 py-3 flex items-start gap-2.5"
        >
          <ShieldCheck className="w-4.5 h-4.5 text-[var(--sage)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12.5px] sm:text-[13px] font-medium text-[var(--sage)] leading-snug">
            Daily 4/6 baseline secured — ELO and streak protected. Close this app and enjoy the real world.
          </p>
        </div>
      )}

      <div className="space-y-3.5">
        {([1, 2, 3] as const).map((phaseNum) => {
          const habits = byPhase[phaseNum];
          if (habits.length === 0) return null;
          const meta = PHASE_META[phaseNum];
          return (
            <div key={phaseNum} className="space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--ink-secondary)]">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                  {meta.title}
                </span>
                <span className="hidden sm:inline text-[11px] text-[var(--ink-muted)]">
                  {meta.subtitle}
                </span>
              </div>

              <ul className="space-y-1.5 sm:space-y-2">
                {habits.map((habit) => {
                  const isDone = Object.prototype.hasOwnProperty.call(completedDeltas, habit.id);
                  return (
                    <PhaseHabitCard
                      key={`${habit.id}-${todayDate}`}
                      habit={habit}
                      isDone={isDone}
                      isLocked={false}
                      isMicroSuck={microSuckHabitId === habit.id || Boolean(habit.isMicroSuck)}
                      earnedDelta={isDone ? completedDeltas[habit.id] : null}
                      tapSeq={habitTapSeqs[habit.id] ?? 0}
                      onToggle={onToggleHabit}
                      onLaunchFocus={onLaunchFocus}
                    />
                  );
                })}
              </ul>
            </div>
          );
        })}

        {lockedList.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--ink-muted)]">
                Tomorrow morning
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">Morning tasks start tomorrow</span>
            </div>
            <ul className="space-y-2">
              {lockedList.map((habit) => (
                <PhaseHabitCard
                  key={`${habit.id}-${todayDate}`}
                  habit={habit}
                  isDone={false}
                  isLocked={true}
                  isMicroSuck={false}
                  earnedDelta={null}
                  tapSeq={0}
                  onToggle={onToggleHabit}
                  onLaunchFocus={onLaunchFocus}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
});
