import { memo, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  buildSystemHabits,
  CAPACITY_QUESTIONS,
  computeWellBeingScore,
  CRUCIBLE_PLANS,
  formatOffsetClock,
  PROGRESSIVE_SYSTEMS,
  SAFETY_SCREENING_ITEMS,
  scoreCapacityIndex,
  type CapacityQuestion,
  type CruciblePlan,
  type ProgressiveSystem,
} from '../data/progressiveSystems';
import type { Habit, SystemMeta, UserState } from '../types';
import { ActionCheckButton } from './ui/ActionCheckButton';
import { Modal } from './ui/Modal';
import { PageHeader } from './ui/PageHeader';
import { ScrollReveal } from './ui/ScrollReveal';

interface ActiveCrucibleState {
  planId: CruciblePlan['id'];
  startedDate: string;
  currentDay: number;
  completedDays: number[];
  /** Only one day can be logged per calendar day */
  lastLoggedDate?: string;
}

const CRUCIBLE_STORAGE_KEY = 'elohabit_crucible_v1';

function loadActiveCrucible(): ActiveCrucibleState | null {
  try {
    const raw = localStorage.getItem(CRUCIBLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveCrucibleState;
    if (
      parsed &&
      typeof parsed.planId === 'string' &&
      typeof parsed.currentDay === 'number' &&
      Array.isArray(parsed.completedDays)
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveActiveCrucible(value: ActiveCrucibleState | null) {
  try {
    if (!value) localStorage.removeItem(CRUCIBLE_STORAGE_KEY);
    else localStorage.setItem(CRUCIBLE_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

interface SystemsViewProps {
  state: UserState;
  onActivateSystem: (habits: Habit[], meta: SystemMeta) => void;
  onNotify?: (msg: string) => void;
}

type SystemsTab = 'systems' | 'crucibles' | 'diagnose';

export const SystemsView = memo(function SystemsView({
  state,
  onActivateSystem,
  onNotify,
}: SystemsViewProps) {
  const [tab, setTab] = useState<SystemsTab>('systems');
  const [expandedTier, setExpandedTier] = useState<number | null>(1);
  const [expandedCrucible, setExpandedCrucible] = useState<CruciblePlan['id']>('protocol-zero');
  const [activeCrucible, setActiveCrucible] = useState<ActiveCrucibleState | null>(() =>
    loadActiveCrucible()
  );

  // Safety Screening Gate
  const [safetyModal, setSafetyModal] = useState<
    | { kind: 'system'; system: ProgressiveSystem }
    | { kind: 'crucible'; plan: CruciblePlan }
    | null
  >(null);
  const [safetyChecks, setSafetyChecks] = useState<Record<string, boolean>>({});

  // 60-Second Find my level
  const [capacityAnswers, setCapacityAnswers] = useState<
    Partial<Record<CapacityQuestion['id'], number>>
  >({});

  // 4-Item Well-Being Auto-Deload Check-In
  const [wellBeing, setWellBeing] = useState({
    sleep: 5,
    fatigue: 3,
    soreness: 2,
    stress: 3,
  });

  useEffect(() => {
    saveActiveCrucible(activeCrucible);
  }, [activeCrucible]);

  const wakeTime = state.circadian.wakeTime || '06:30';

  const capacityResult = useMemo(() => scoreCapacityIndex(capacityAnswers), [capacityAnswers]);
  const answeredCount = Object.keys(capacityAnswers).length;
  const wellBeingResult = useMemo(() => computeWellBeingScore(wellBeing), [wellBeing]);

  const activeTierNum = useMemo(() => {
    const match = /^sys_tier_(\d+)_/.exec(state.systemMeta?.id || '');
    return match ? Number(match[1]) : null;
  }, [state.systemMeta?.id]);

  // Earned unlock progress proxy: consecutive consistent days or streak >= 14
  const earnedUnlockTier = useMemo(() => {
    const streak = Math.max(state.streak, state.longestStreak);
    if (streak >= 42) return 10;
    if (streak >= 28) return 9;
    if (streak >= 14) return 8;
    return 7;
  }, [state.streak, state.longestStreak]);

  const openSafetyOrRun = (
    target: { kind: 'system'; system: ProgressiveSystem } | { kind: 'crucible'; plan: CruciblePlan }
  ) => {
    if (target.kind === 'system' && target.system.tier < 7) {
      const { habits, meta } = buildSystemHabits(target.system, wakeTime);
      onActivateSystem(habits, meta);
      return;
    }
    setSafetyChecks({});
    setSafetyModal(target);
  };

  const allSafetyAcked = SAFETY_SCREENING_ITEMS.every((item) => safetyChecks[item.id]);

  const confirmSafetyAndProceed = () => {
    if (!safetyModal || !allSafetyAcked) return;
    if (safetyModal.kind === 'system') {
      const { habits, meta } = buildSystemHabits(safetyModal.system, wakeTime);
      onActivateSystem(habits, meta);
    } else {
      setActiveCrucible({
        planId: safetyModal.plan.id,
        startedDate: state.today.date,
        currentDay: 1,
        completedDays: [],
      });
      onNotify?.(`Started ${safetyModal.plan.name}`);
    }
    setSafetyModal(null);
  };

  const handleCompleteCrucibleDay = (plan: CruciblePlan) => {
    setActiveCrucible((prev) => {
      if (!prev || prev.planId !== plan.id || prev.lastLoggedDate === state.today.date) return prev;
      const doneSet = new Set(prev.completedDays);
      doneSet.add(prev.currentDay);
      const nextDay = Math.min(plan.days, prev.currentDay + 1);
      return {
        ...prev,
        completedDays: Array.from(doneSet).sort((a, b) => a - b),
        currentDay: nextDay,
        lastLoggedDate: state.today.date,
      };
    });
    onNotify?.(`Logged Day ${activeCrucible?.currentDay ?? 1}`);
  };

  return (
    <div className="space-y-5 animate-panel-in" data-testid="systems-view">
      <PageHeader
        emoji="system"
        title="Habit systems"
        action={
          <span className="num text-[11.5px] font-medium px-2.5 py-1 rounded-full bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink-secondary)]">
            {activeTierNum ? `Level ${activeTierNum} active` : '10 levels'}
          </span>
        }
      />

      {/* Unified Segmented Navigation */}
      <div
        role="tablist"
        aria-label="Kinds of plan"
        className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-1 gap-0.5"
      >
        {(
          [
            { id: 'systems', label: 'Levels', icon: Zap },
            { id: 'crucibles', label: 'Challenges', icon: Flame },
            { id: 'diagnose', label: 'Find my level', icon: Sparkles },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`blueprints-tab-${id}`}
              onClick={() => setTab(id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer border whitespace-nowrap ${
                active
                  ? 'segment-active'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: 10 PROGRESSIVE SYSTEMS */}
      {tab === 'systems' && (
        <div className="space-y-3" data-testid="progressive-systems-list">
          <div className="obsidian-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-[var(--ink-secondary)]">
              Times follow your wake-up time, <strong className="num text-[var(--ink)]">{wakeTime}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setTab('diagnose')}
              className="text-[var(--sage-strong)] font-medium hover:underline cursor-pointer"
            >
              Find my level
            </button>
          </div>

          {PROGRESSIVE_SYSTEMS.map((sys, idx) => {
            const isOpen = expandedTier === sys.tier;
            const isActive = activeTierNum === sys.tier;
            const locked = sys.earnedUnlockOnly && sys.tier > earnedUnlockTier;

            return (
              <ScrollReveal key={sys.slug} delayMs={Math.min(idx * 25, 150)}>
              <article
                data-testid={`system-tier-${sys.tier}`}
                className={`bento-tile card-hover-lift rounded-[20px] overflow-hidden transition-ui ${
                  isActive ? 'border-[var(--sage-border)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedTier(isOpen ? null : sys.tier)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface-hover)]/40 transition-ui"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`num w-8 h-8 rounded-lg border flex items-center justify-center text-[12.5px] font-semibold shrink-0 ${
                        isActive
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                          : locked
                          ? 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-muted)]'
                          : 'bg-[var(--elevated)] border-[var(--border)] text-[var(--ink)]'
                      }`}
                    >
                      {sys.tier}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-[14.5px] font-semibold text-[var(--ink)] leading-tight">
                          {sys.name}
                        </h2>
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          {sys.archetype}
                        </span>
                        {isActive && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[12px] font-semibold text-[var(--sage-strong)]">
                            Active
                          </span>
                        )}
                        {locked && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--inset-well)] border border-[var(--border)] text-[12px] font-medium text-[var(--ink-muted)]">
                            <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                            Locked
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] num text-[var(--ink-secondary)]">
                        <span>
                          Focus {sys.deepWorkSplit}, exercise {sys.trainingMinutesPerWeek} min a week,{' '}
                          {sys.plannedRestDaysPerWeek} rest {sys.plannedRestDaysPerWeek === 1 ? 'day' : 'days'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-4">
                    <p className="text-[12.5px] text-[var(--ink-secondary)] italic">
                      &ldquo;{sys.identityVote}&rdquo;
                    </p>

                    {/* Compact Guardrail Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">No screens, morning and night</span>
                        <span className="num font-semibold text-[var(--ink)]">
                          {sys.screenFreeAmMin} and {sys.screenFreePmMin} min
                        </span>
                      </div>
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">Do something hard</span>
                        <span className="num font-semibold text-[var(--ink)]">
                          {sys.discomfortRepsPerWeek} times a week
                        </span>
                      </div>
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">Sleep at least</span>
                        <span className="num font-semibold text-[var(--ink)]">
                          {sys.sleepFloorHours}h
                        </span>
                      </div>
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">Harder than last level</span>
                        <span className="num font-semibold text-[var(--ink)]">
                          {sys.trainJumpRatio ? `${Math.round((sys.trainJumpRatio - 1) * 100)}% more training` : 'Starting point'}
                        </span>
                      </div>
                    </div>

                    {/* 4-Block Wake-Anchored Chain */}
                    <div className="space-y-2">
                      {sys.blocks.map((block) => (
                        <div
                          key={block.id}
                          className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3.5 py-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="font-semibold text-[var(--ink)]">{block.label}</span>
                            <span className="num text-[11px] text-[var(--ink-muted)]">
                              {formatOffsetClock(wakeTime, block.offsetStartMin)}–
                              {formatOffsetClock(wakeTime, block.offsetEndMin)}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[var(--ink-secondary)] leading-relaxed">
                            {block.summary}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <span className="text-[11.5px] text-[var(--ink-muted)]">
                        {locked ? sys.unlockRequirement : sys.restNote}
                      </span>

                      <button
                        type="button"
                        disabled={locked}
                        data-testid={`activate-tier-${sys.tier}`}
                        onClick={() => openSafetyOrRun({ kind: 'system', system: sys })}
                        className={`min-h-[44px] px-4 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-ui whitespace-nowrap ${
                          locked
                            ? 'bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
                            : isActive
                            ? 'calm-btn-secondary cursor-pointer'
                            : 'btn-shimmer calm-btn-primary cursor-pointer'
                        }`}
                      >
                        {locked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            Locked
                          </>
                        ) : isActive ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[var(--sage-strong)]" aria-hidden="true" />
                            Restart level {sys.tier}
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            Start level {sys.tier}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </article>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* TAB 2: 3 BRUTAL CRUCIBLE PLANS */}
      {tab === 'crucibles' && (
        <div className="space-y-3" data-testid="crucibles-list">
          {CRUCIBLE_PLANS.map((plan) => {
            const isOpen = expandedCrucible === plan.id;
            const isRunning = activeCrucible?.planId === plan.id;
            const doneCount = isRunning ? activeCrucible.completedDays.length : 0;
            const pct = Math.round((doneCount / plan.days) * 100);

            return (
              <article
                key={plan.id}
                data-testid={`crucible-${plan.id}`}
                className={`obsidian-card rounded-2xl overflow-hidden ${
                  isRunning ? 'border-[var(--terracotta-border)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedCrucible(plan.id)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-4 sm:px-5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface-hover)]/40 transition-ui"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="num px-2 py-0.5 rounded-md bg-[var(--elevated)] border border-[var(--border)] text-[12px] font-semibold text-[var(--ink-secondary)]">
                        {plan.days} days
                      </span>
                      <h2 className="text-[15px] font-semibold text-[var(--ink)]">{plan.name}</h2>
                      {isRunning && (
                        <span className="num px-2 py-0.5 rounded-full bg-[var(--terracotta-soft)] border border-[var(--terracotta-border)] text-[12px] font-semibold text-[var(--terracotta)]">
                          Day {activeCrucible.currentDay}/{plan.days}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[var(--ink-secondary)]">{plan.purpose}</p>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[var(--border-subtle)] space-y-4">
                    {isRunning && (
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--terracotta-border)] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="font-semibold text-[var(--ink)]">
                            Progress · {doneCount}/{plan.days} days
                          </span>
                          <span className="num text-[var(--terracotta)] font-semibold">{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--elevated)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--terracotta)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {activeCrucible.lastLoggedDate === state.today.date ? (
                            <span className="text-[13px] text-[var(--ink-secondary)]">Today is logged</span>
                          ) : (
                            <ActionCheckButton
                            label={`Log Day ${activeCrucible.currentDay}`}
                            successLabel="Logged"
                            icon={<Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => handleCompleteCrucibleDay(plan)}
                            resetMs={1200}
                            className="min-h-[40px] px-3.5 rounded-lg text-[12px]"
                          />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCrucible(null);
                              onNotify?.('Challenge ended');
                            }}
                            className="min-h-[40px] px-3 rounded-lg calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            Reset
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px]">
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">Deep work</span>
                        <span className="font-medium text-[var(--ink)]">{plan.deepWorkMandate}</span>
                      </div>
                      <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
                        <span className="text-[var(--ink-muted)] block">Reset rule</span>
                        <span className="font-medium text-[var(--ink)]">{plan.failureRule}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                        Rules
                      </p>
                      <ol className="space-y-1.5">
                        {plan.rules.map((rule, idx) => (
                          <li
                            key={rule}
                            className="text-[12.5px] text-[var(--ink-secondary)] flex items-baseline gap-2 leading-snug"
                          >
                            <span className="num text-[11px] text-[var(--ink-muted)] shrink-0">
                              {idx + 1}.
                            </span>
                            <span>{rule}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {plan.phases.map((ph) => (
                        <div
                          key={ph.name}
                          className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] p-3 space-y-1"
                        >
                          <p className="num text-[12px] font-semibold text-[var(--sage-strong)]">
                            {ph.window}
                          </p>
                          <p className="text-[12.5px] font-semibold text-[var(--ink)]">{ph.name}</p>
                          <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">
                            {ph.objective}
                          </p>
                        </div>
                      ))}
                    </div>

                    {!isRunning && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[var(--ink-muted)]">
                          {plan.entryGate}
                        </span>
                        <button
                          type="button"
                          data-testid={`start-crucible-${plan.id}`}
                          onClick={() => openSafetyOrRun({ kind: 'crucible', plan })}
                          className="btn-shimmer min-h-[44px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                          Start {plan.days}-day plan
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 3: 60-SECOND CAPACITY INDEX + WELL-BEING AUTO-DELOAD */}
      {tab === 'diagnose' && (
        <div className="space-y-4" data-testid="capacity-diagnose-panel">
          <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                  Find my level
                </h2>
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Answer 5 questions to get a safe starting level.
                </p>
              </div>
              <span className="num px-3 py-1 rounded-full bg-[var(--elevated)] border border-[var(--border)] text-[12px] font-semibold text-[var(--ink)]">
                {capacityResult.score}/100
              </span>
            </div>

            <div className="space-y-3">
              {CAPACITY_QUESTIONS.map((q) => (
                <div key={q.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[12.5px] font-medium text-[var(--ink)]">{q.dimension}</p>
                    <p className="text-[11px] text-[var(--ink-muted)] hidden sm:inline">
                      {q.whyItMatters}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {q.options.map((opt) => {
                      const active = capacityAnswers[q.id] === opt.score;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            setCapacityAnswers((prev) => ({ ...prev, [q.id]: opt.score }))
                          }
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-[11.5px] text-left font-medium transition-ui cursor-pointer ${
                            active
                              ? 'segment-active text-[var(--sage-strong)]'
                              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {answeredCount === CAPACITY_QUESTIONS.length && (
              <div className="rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="num text-[11px] font-semibold text-[var(--sage-strong)]">
                    Your level
                  </p>
                  <p className="text-[16px] font-semibold text-[var(--ink)] mt-0.5">
                    Level {capacityResult.recommendedTier} · {capacityResult.system.name}
                  </p>
                  <p className="text-[12px] text-[var(--ink-secondary)]">
                    {capacityResult.system.archetype} · {capacityResult.system.deepWorkSplit} deep ·{' '}
                    {capacityResult.system.plannedRestDaysPerWeek}d/wk rest
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="apply-recommended-tier-btn"
                  onClick={() =>
                    openSafetyOrRun({ kind: 'system', system: capacityResult.system })
                  }
                  className="btn-shimmer min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  Start level {capacityResult.recommendedTier}
                </button>
              </div>
            )}
          </section>

          {/* 4-Item Morning Well-Being Auto-Deload Check-In */}
          <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--ink)]">Am I rested enough today?</h2>
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Rate each from 1 (low) to 7 (high)
                </p>
              </div>
              <span
                className={`num px-2.5 py-1 rounded-full border text-[11.5px] font-semibold ${
                  wellBeingResult.deloadRecommended
                    ? 'border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
                    : 'border-[var(--border)] bg-[var(--elevated)] text-[var(--ink)]'
                }`}
              >
                {wellBeingResult.deloadRecommended ? 'Take it easy' : 'Good to go'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'sleep', label: 'Sleep quality' },
                  { key: 'fatigue', label: 'Fatigue' },
                  { key: 'soreness', label: 'Muscle soreness' },
                  { key: 'stress', label: 'Stress' },
                ] as const
              ).map((item) => (
                <label key={item.key} className="space-y-1.5 block">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[var(--ink-secondary)]">{item.label}</span>
                    <span className="num font-semibold text-[var(--ink)]">
                      {wellBeing[item.key]}/7
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={7}
                    step={1}
                    value={wellBeing[item.key]}
                    onChange={(e) =>
                      setWellBeing((prev) => ({
                        ...prev,
                        [item.key]: Number(e.target.value),
                      }))
                    }
                    className="focus-range w-full"
                  />
                </label>
              ))}
            </div>

            {wellBeingResult.deloadRecommended && (
              <p className="text-[12px] text-[var(--terracotta)]">
                Swap today’s hard session for an easy 30-minute walk, 20 minutes of quiet rest and some stretching.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Mandatory Safety Screening Gate Modal (Tiers 7–10 & Crucibles) */}
      <Modal
        open={Boolean(safetyModal)}
        onClose={() => setSafetyModal(null)}
        titleId="safety-gate-title"
        title="Safety check"
        subtitle="Confirm each point before starting something this demanding."
      >
        <div className="space-y-3">
          {SAFETY_SCREENING_ITEMS.map((item) => {
            const checked = Boolean(safetyChecks[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() =>
                  setSafetyChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                }
                className={`w-full rounded-xl border p-3 text-left flex items-start gap-3 transition-ui cursor-pointer active:scale-[0.985] ${
                  checked
                    ? 'border-[var(--sage-border)] bg-[var(--sage-soft)]'
                    : 'border-[var(--border)] bg-[var(--inset-well)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-ui ${
                    checked
                      ? 'bg-[var(--sage-strong)] border-[var(--sage)] text-[var(--ink-on-accent)] micro-check-pop'
                      : 'border-[var(--border-strong)]'
                  }`}
                >
                  {checked && (
                    <svg viewBox="0 0 20 20" className="w-3 h-3" fill="none">
                      <path
                        d="M4.5 10.5L8.2 14.2L15.8 6.5"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="action-check-path"
                      />
                    </svg>
                  )}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
                    {item.title}
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                    {item.summary} {item.swap}
                  </p>
                </div>
              </button>
            );
          })}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSafetyModal(null)}
              className="min-h-[44px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!allSafetyAcked}
              data-testid="safety-confirm-btn"
              onClick={confirmSafetyAndProceed}
              className="min-h-[44px] px-4 rounded-xl calm-btn-primary disabled:opacity-40 disabled:cursor-not-allowed text-[12.5px] font-semibold cursor-pointer"
            >
              Start
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
});
