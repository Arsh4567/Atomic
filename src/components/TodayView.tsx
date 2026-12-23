import { memo, useMemo } from 'react';
import { ArrowRight, Check, Dices, Info, Lock } from 'lucide-react';
import {
  isHabitLockedForToday,
  isTodayConsistent,
  RANDOM_CHALLENGE_BONUS_ELO,
} from '../engine/eloEngine';
import type { Habit, UserState } from '../types';
import {
  formatCompactTime,
  formatDifficultyLabel,
  PillarBadge,
  WindowBadge,
} from './habitVisuals';
import { TelemetryHero } from './HudBar';

interface TodayViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  onToggleHabit: (habitId: string) => void;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
  onOpenManageHabits: () => void;
}

interface HabitCardProps {
  habit: Habit;
  isDone: boolean;
  isLocked: boolean;
  earnedDelta: number | null;
  onToggle: (habitId: string) => void;
}

const HabitCard = memo(function HabitCard({
  habit,
  isDone,
  isLocked,
  earnedDelta,
  onToggle,
}: HabitCardProps) {
  const difficulty = formatDifficultyLabel(habit.tier);

  return (
    <li className="habit-card-contain">
      <button
        type="button"
        disabled={isLocked}
        onClick={() => onToggle(habit.id)}
        aria-pressed={isLocked ? undefined : isDone}
        aria-label={
          isLocked
            ? `${habit.name}, Starts tomorrow`
            : isDone && earnedDelta !== null
            ? `Undo ${habit.name}, earned +${earnedDelta}`
            : `Complete ${habit.name}`
        }
        className={`w-full min-h-[84px] rounded-xl border p-3.5 sm:p-4 flex items-center justify-between gap-3 text-left transition-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
          isLocked
            ? 'border-white/[0.05] bg-[#111114]/60 opacity-60 cursor-not-allowed'
            : isDone
            ? 'border-[#10B981]/30 bg-[#111114] hover:bg-[#151A18] active:scale-[0.985] cursor-pointer shadow-[inset_0_1px_0_0_rgba(16,185,129,0.12)]'
            : 'border-white/[0.07] bg-[#111114] hover:bg-[#17171C] active:scale-[0.98] cursor-pointer shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          {/* Custom rounded-lg check toggle */}
          <span
            aria-hidden="true"
            className={`mt-1 w-[22px] h-[22px] rounded-lg border flex items-center justify-center shrink-0 transition-colors duration-150 ${
              isLocked
                ? 'border-white/[0.1] bg-[#17171C] text-[#71717A]'
                : isDone
                ? 'border-[#10B981] bg-[#10B981] text-[#09090B]'
                : 'border-white/[0.18] bg-[#17171C] text-transparent'
            }`}
          >
            {isLocked ? (
              <Lock className="w-3 h-3" strokeWidth={2.2} />
            ) : isDone ? (
              <Check className="w-3.5 h-3.5 animate-check-pop" strokeWidth={3} />
            ) : null}
          </span>

          {/* Pillar icon badge */}
          <span className="hidden sm:inline-flex mt-0.5 shrink-0">
            <PillarBadge pillar={habit.pillar} size="md" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="sm:hidden shrink-0">
                <PillarBadge pillar={habit.pillar} size="sm" />
              </span>
              <p
                className={`text-[15px] font-semibold leading-snug ${
                  isDone ? 'text-[#71717A] line-through' : 'text-[#FAFAFA]'
                }`}
              >
                {habit.name}
              </p>
            </div>

            <p className="text-[13px] text-[#A1A1AA] mt-1 leading-snug line-clamp-2">
              {habit.actionSpec}
            </p>

            <div className="flex flex-wrap items-center gap-2 mt-2.5">
              <span className="text-[11px] font-medium text-[#A1A1AA] whitespace-nowrap">
                {difficulty} · <span className="num">{formatCompactTime(habit.timeNeeded)}</span>
              </span>
              <WindowBadge window={habit.timeWindow} />
              {isLocked && (
                <span className="sm:hidden inline-flex items-center px-2 py-0.5 rounded-full border border-white/[0.08] bg-[#17171C] text-[11px] font-medium text-[#A1A1AA] whitespace-nowrap">
                  Starts tomorrow
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Hide uncompleted point rewards until completed (surprise reveal burst) */}
        <div className={`shrink-0 self-center pl-1 ${isLocked ? 'hidden sm:block' : ''}`}>
          {isLocked ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-white/[0.08] bg-[#17171C] text-[11px] font-medium text-[#A1A1AA] whitespace-nowrap">
              Starts tomorrow
            </span>
          ) : isDone && earnedDelta !== null ? (
            <span className="num inline-flex items-center justify-center min-w-[48px] px-2.5 py-1.5 rounded-full border border-[#10B981] bg-[#10B981] text-[#09090B] text-[12px] font-semibold leading-none whitespace-nowrap animate-check-pop">
              +{earnedDelta}
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full border border-white/[0.07] bg-[#17171C] inline-flex items-center justify-center text-[#52525B]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
            </span>
          )}
        </div>
      </button>
    </li>
  );
});

export function TodayView({
  state,
  habitMap,
  onToggleHabit,
  onRollChallenge,
  onToggleChallenge,
  onOpenManageHabits,
}: TodayViewProps) {
  const consistent = isTodayConsistent(state);

  const { activeList, lockedList } = useMemo(() => {
    const active: Habit[] = [];
    const locked: Habit[] = [];
    for (const id of state.assignedHabitIds) {
      const habit = habitMap.get(id);
      if (!habit) continue;
      const isDone = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id);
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

  const habitDeltaSum = useMemo(
    () => Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0),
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
    <div className="space-y-4 sm:space-y-5 animate-panel-in">
      <TelemetryHero
        elo={state.elo}
        todayDelta={todayDelta}
        streak={state.streak}
        freezes={state.freezes}
        daysElapsed={state.daysElapsed}
        isWarmupDay={state.isWarmupDay}
        eloSeries={state.eloSeries}
      />

      {state.isWarmupDay && (
        <div
          role="note"
          data-testid="warmup-banner"
          className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/20 bg-[#38BDF8]/10 px-3.5 py-1.5 text-[12px] font-medium text-[#7DD3FC]"
        >
          <Info className="w-3.5 h-3.5 shrink-0 text-[#38BDF8]" aria-hidden="true" />
          <span>Day 0 Warmup: Morning tasks start tomorrow. Zero penalty tonight.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Priority Habit Stack */}
        <section className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <h1 className="text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
              Priority habits
            </h1>
            <div className="flex items-center gap-2 text-[12px] whitespace-nowrap">
              <span className="num text-[#A1A1AA]">
                {completedCount}/{activeList.length} done
              </span>
              <span aria-hidden="true" className="text-[#3F3F46]">·</span>
              <span
                className={`font-medium ${
                  consistent
                    ? 'text-[#10B981]'
                    : state.isWarmupDay
                    ? 'text-[#38BDF8]'
                    : 'text-[#F59E0B]'
                }`}
              >
                {consistent
                  ? 'Day secured'
                  : state.isWarmupDay
                  ? 'Warmup day'
                  : '1 needed'}
              </span>
            </div>
          </div>

          <ul data-testid="habit-list" className="space-y-3">
            {activeList.map((habit) => {
              const isDone = Object.prototype.hasOwnProperty.call(
                state.today.completedDeltas,
                habit.id
              );
              const earnedDelta = isDone ? state.today.completedDeltas[habit.id] : null;

              return (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  isDone={isDone}
                  isLocked={false}
                  earnedDelta={earnedDelta}
                  onToggle={onToggleHabit}
                />
              );
            })}
          </ul>

          {lockedList.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center gap-3 px-0.5">
                <span className="text-[12px] font-medium text-[#71717A] whitespace-nowrap">
                  Queued for tomorrow morning
                </span>
                <span className="h-px flex-1 bg-white/[0.06]" aria-hidden="true" />
              </div>

              <ul className="space-y-2.5" aria-label="Queued for tomorrow morning">
                {lockedList.map((habit) => (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    isDone={false}
                    isLocked={true}
                    earnedDelta={null}
                    onToggle={onToggleHabit}
                  />
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Secondary Column: Random Challenge + Current Focus */}
        <aside className="lg:col-span-4 space-y-3.5">
          <section className="rounded-2xl border border-dashed border-white/[0.14] bg-[#111114] p-4 sm:p-5 space-y-3.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[#FAFAFA]">
                  Random challenge
                </h2>
                <span className="num inline-flex items-center px-2 py-0.5 rounded-full border border-[#10B981]/25 bg-[#10B981]/12 text-[11px] font-semibold text-[#34D399] whitespace-nowrap">
                  Bonus +{RANDOM_CHALLENGE_BONUS_ELO}
                </span>
              </div>
              <p className="text-[12px] text-[#71717A] leading-snug">
                Does not affect streak or Honor. One optional bonus win per day.
              </p>
            </div>

            {challengeHabit ? (
              <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-3.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <PillarBadge pillar={challengeHabit.pillar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[#FAFAFA] leading-snug">
                      {challengeHabit.name}
                    </p>
                    <p className="text-[12px] text-[#A1A1AA] mt-0.5 leading-snug">
                      {challengeHabit.actionSpec}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="text-[11px] text-[#A1A1AA]">
                        {formatDifficultyLabel(challengeHabit.tier)} ·{' '}
                        <span className="num">{formatCompactTime(challengeHabit.timeNeeded)}</span>
                      </span>
                      <WindowBadge window={challengeHabit.timeWindow} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleChallenge}
                    aria-pressed={state.today.randomChallengeCompleted}
                    className={`flex-1 min-h-[44px] px-3.5 py-2 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-ui active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                      state.today.randomChallengeCompleted
                        ? 'bg-[#10B981] text-[#09090B] hover:bg-[#059669]'
                        : 'bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7]'
                    }`}
                  >
                    {state.today.randomChallengeCompleted ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={2.5} />
                        Done (+{RANDOM_CHALLENGE_BONUS_ELO})
                      </>
                    ) : (
                      `Complete (+${RANDOM_CHALLENGE_BONUS_ELO})`
                    )}
                  </button>

                  {!state.today.randomChallengeCompleted && (
                    <button
                      type="button"
                      onClick={onRollChallenge}
                      aria-label="Roll a different random challenge"
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#111114] hover:bg-[#1C1C22] active:scale-[0.97] text-[#A1A1AA] hover:text-[#FAFAFA] text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
                    >
                      Reroll
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRollChallenge}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[#FAFAFA] text-[13px] font-medium flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-4 h-4 text-[#A1A1AA]" />
                Roll challenge
              </button>
            )}
          </section>

          {state.primaryBottleneck && (
            <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-[#FAFAFA]">
                  Current focus
                </h2>
                <button
                  type="button"
                  onClick={onOpenManageHabits}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-white/[0.08] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[11px] font-medium text-[#FAFAFA] transition-ui cursor-pointer whitespace-nowrap"
                >
                  Swap habits
                  <ArrowRight className="w-3 h-3 text-[#A1A1AA]" aria-hidden="true" />
                </button>
              </div>
              <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
                {state.primaryBottleneck}
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
