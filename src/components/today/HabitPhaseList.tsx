import { memo, useState } from 'react';
import { Check, ChevronDown, Lock, Play, ShieldCheck, Timer } from 'lucide-react';
import { getHabitSessionSeconds } from '../../data/habitsCatalog';
import { useTiltPress } from '../../hooks/useTiltPress';
import {
  BASELINE_HABIT_THRESHOLD,
  getHabitBiologicalPhase,
} from '../../services/ritualService';
import type { Habit } from '../../types';
import {
  formatCompactTime,
  formatDifficultyLabel,
  PillarBadge,
} from '../habitVisuals';
import { SystemEmptyCard } from './SystemEmptyCard';

interface HabitPhaseListProps {
  systemName?: string;
  activeList: Habit[];
  lockedList: Habit[];
  completedDeltas: Record<string, number>;
  microSuckHabitId: string | null;
  todayDate: string;
  onStartHabit: (habit: Habit) => void;
  onOpenManageHabits: () => void;
  onOpenBlueprints?: () => void;
  onOpenImport: () => void;
  onPreviewPlayer: () => void;
  onAddCustomHabit?: (habit: Habit) => void;
}

const PHASE_META: Record<1 | 2 | 3, { title: string; subtitle: string; dotClass: string }> = {
  1: { title: 'Phase 1 · Morning Peak', subtitle: 'High friction & early effort', dotClass: 'bg-[var(--sage)]' },
  2: { title: 'Phase 2 · Calm Flow', subtitle: 'Execution, craft & deep reps', dotClass: 'bg-[var(--slate)]' },
  3: { title: 'Phase 3 · Evening Wind-Down', subtitle: 'Low light & sleep protection', dotClass: 'bg-[var(--amber)]' },
};

function formatDurationBadge(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

interface PhaseHabitCardProps {
  habit: Habit;
  isDone: boolean;
  isLocked: boolean;
  isMicroSuck: boolean;
  earnedDelta: number | null;
  onStart: (habit: Habit) => void;
}

const PhaseHabitCard = memo(function PhaseHabitCard({
  habit,
  isDone,
  isLocked,
  isMicroSuck,
  earnedDelta,
  onStart,
}: PhaseHabitCardProps) {
  const difficulty = formatDifficultyLabel(habit.tier);
  const tilt = useTiltPress<HTMLDivElement>(2.2, 2.5);
  const [expanded, setExpanded] = useState(false);

  const frictionLevel =
    habit.limbicFriction ?? habit.defaultLimbicFriction ?? Math.min(5, Math.max(1, habit.tier + 1));
  const sessionSeconds = getHabitSessionSeconds(habit);
  const stepCount = Array.isArray(habit.steps) ? habit.steps.length : 0;
  const ruleId = `habit-rule-${habit.id}`;

  return (
    <li className="habit-card-contain relative stagger-in">
      <div
        {...(!isLocked ? tilt.tiltProps : {})}
        data-testid={`habit-card-${habit.id}`}
        className={`relative z-[1] w-full rounded-2xl px-3 py-3 sm:px-4 sm:py-3.5 transition-colors duration-150 ${
          isLocked
            ? 'bg-[var(--elevated)]/60 border border-[var(--border-subtle)]'
            : isDone
            ? 'tilt-card obsidian-row-done'
            : 'tilt-card obsidian-row'
        }`}
      >
        {!isLocked && <div className="tilt-glint" aria-hidden="true" />}

        <div className={`relative z-[1] flex items-center justify-between gap-2.5 sm:gap-3.5 ${isLocked ? 'opacity-60' : ''}`}>
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            {/* Status Emblem (non-clickable — completion requires guided timer) */}
            <div
              aria-hidden="true"
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isLocked
                  ? 'border-[var(--border)] bg-[var(--elevated)] text-[var(--ink-muted)]'
                  : isDone
                  ? 'border-[var(--sage-border)] bg-[var(--sage)] text-[var(--ink-on-accent)]'
                  : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)]'
              }`}
            >
              {isLocked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : isDone ? (
                <Check className="w-4 h-4" strokeWidth={2.6} />
              ) : (
                <Timer className="w-4 h-4" strokeWidth={1.8} />
              )}
            </div>

            <span className="hidden sm:inline-flex shrink-0">
              <PillarBadge pillar={habit.pillar} size="md" />
            </span>

            <div className="min-w-0 flex-1">
              <p
                className={`text-[13.5px] sm:text-[15px] font-semibold leading-[1.25] line-clamp-2 ${
                  isDone ? 'text-[var(--ink-secondary)]' : 'text-[var(--ink)]'
                }`}
              >
                {habit.name}
              </p>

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
                {stepCount > 0 && (
                  <span className="num text-[var(--slate)] whitespace-nowrap">
                    · {stepCount} steps
                  </span>
                )}
                {isMicroSuck && (
                  <span className="font-semibold text-[var(--sage)] whitespace-nowrap">
                    · Micro-Suck
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Controls: Expand details + Start Timer (no click-to-complete!) */}
          <div className="shrink-0 flex items-center gap-1.5">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={ruleId}
              aria-label={expanded ? `Hide instructions for ${habit.name}` : `Show instructions for ${habit.name}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setExpanded((prev) => !prev)}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-ui cursor-pointer shrink-0"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : 'rotate-0'}`}
                aria-hidden="true"
              />
            </button>

            {isLocked ? (
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-[var(--elevated)] text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
                Tomorrow
              </span>
            ) : isDone ? (
              <span
                data-testid={`habit-done-${habit.id}`}
                className="num inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[12px] font-semibold whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                {earnedDelta !== null ? `+${earnedDelta}` : 'Done'}
              </span>
            ) : (
              <button
                type="button"
                data-testid={`habit-start-${habit.id}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onStart(habit)}
                className="btn-shimmer min-h-[38px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Start</span>
                <span className="hidden sm:inline num text-[11px] opacity-75">
                  {formatDurationBadge(sessionSeconds)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 3D Hinge Unfold for Protocol Instructions */}
        <div
          id={ruleId}
          data-open={expanded ? 'true' : 'false'}
          aria-hidden={!expanded}
          className={`relative z-[1] hinge-grid ${expanded ? '' : 'pointer-events-none'}`}
        >
          <div className="hinge-clip">
            <div className="hinge-inner pt-3 mt-3 border-t border-[var(--border-subtle)] pl-11 sm:pl-12 pr-2 space-y-2">
              <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">{habit.actionSpec}</p>
              {habit.steps && habit.steps.length > 0 && (
                <ol className="space-y-1 pt-1">
                  {habit.steps.map((s, idx) => (
                    <li key={s.id} className="text-[12px] text-[var(--ink-muted)] flex items-baseline justify-between gap-2">
                      <span>
                        <span className="num text-[var(--ink-secondary)] mr-1.5">{idx + 1}.</span>
                        {s.title}
                      </span>
                      <span className="num shrink-0">{formatDurationBadge(s.durationSeconds)}</span>
                    </li>
                  ))}
                </ol>
              )}
              {habit.coreBenefit && (
                <p className="text-[12px] text-[var(--ink-muted)] leading-snug">{habit.coreBenefit}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
});

export const HabitPhaseList = memo(function HabitPhaseList({
  systemName,
  activeList,
  lockedList,
  completedDeltas,
  microSuckHabitId,
  todayDate,
  onStartHabit,
  onOpenManageHabits,
  onOpenBlueprints,
  onOpenImport,
  onPreviewPlayer,
  onAddCustomHabit,
}: HabitPhaseListProps) {
  if (activeList.length === 0 && lockedList.length === 0) {
    return (
      <section className="space-y-3" data-testid="habit-list">
        <div className="flex items-center justify-between gap-3 px-0.5">
          <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink)]">
            {systemName || 'Protocol'}
          </h1>
          <button
            type="button"
            onClick={onOpenBlueprints ?? onOpenManageHabits}
            className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-ui cursor-pointer whitespace-nowrap"
          >
            Blueprints
          </button>
        </div>

        <SystemEmptyCard
          onOpenBlueprints={onOpenBlueprints}
          onOpenImport={onOpenImport}
          onPreviewPlayer={onPreviewPlayer}
          onAddCustomHabit={onAddCustomHabit}
        />
      </section>
    );
  }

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
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink)] truncate">
            {systemName || 'Today’s System'}
          </h1>
          <span className="num text-[11px] font-medium text-[var(--ink-muted)] shrink-0">
            {doneCount}/{activeList.length} executed
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenManageHabits}
          className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-ui cursor-pointer whitespace-nowrap"
        >
          Edit System
        </button>
      </div>

      {/* Calm Stopping Cue Banner once baseline is secured */}
      {baselineSecured && (
        <div
          role="status"
          data-testid="baseline-stopping-cue"
          className="reward-pop rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-4 py-3 flex items-start gap-2.5"
        >
          <ShieldCheck className="w-4.5 h-4.5 text-[var(--sage)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12.5px] sm:text-[13px] font-medium text-[var(--sage)] leading-snug">
            Daily System baseline secured — Elo, Honor, and streak protected.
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
                      onStart={onStartHabit}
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
              <span className="text-[11px] text-[var(--ink-muted)]">Morning protocols unlock tomorrow</span>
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
                  onStart={onStartHabit}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
});
