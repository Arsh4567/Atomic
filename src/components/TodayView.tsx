import { Check, Dices, Lock } from 'lucide-react';
import {
  calculateHabitEloGain,
  getKFactor,
  isHabitLockedForToday,
  isTodayConsistent,
  RANDOM_CHALLENGE_BONUS_ELO,
} from '../engine/eloEngine';
import type { Habit, UserState } from '../types';
import { HudBar } from './HudBar';

interface TodayViewProps {
  state: UserState;
  flashDelta: { value: number; key: number } | null;
  onToggleHabit: (habitId: string) => void;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
  onOpenManageHabits: () => void;
}

function formatCompactTime(timeNeeded: string): string {
  return timeNeeded.replace(/\s*min(utes?)?$/i, 'm').replace(/\s*hr(s)?$/i, 'h');
}

function formatWindowLabel(window: Habit['timeWindow']): string {
  if (window === 'morning') return 'Morning';
  if (window === 'evening') return 'Evening';
  return 'Anytime';
}

export function TodayView({
  state,
  flashDelta,
  onToggleHabit,
  onRollChallenge,
  onToggleChallenge,
  onOpenManageHabits,
}: TodayViewProps) {
  const kFactor = getKFactor(state.honor, state.daysElapsed);
  const consistent = isTodayConsistent(state);

  const assignedHabits = state.assignedHabitIds
    .map((id) => state.catalog.find((h) => h.id === id))
    .filter((h): h is Habit => Boolean(h));

  // Sort active habits first, dimmed "Starts Tomorrow" morning habits cleanly at bottom
  const sortedHabits = [...assignedHabits].sort((a, b) => {
    const aLocked = isHabitLockedForToday(state, a) ? 1 : 0;
    const bLocked = isHabitLockedForToday(state, b) ? 1 : 0;
    return aLocked - bLocked;
  });

  const habitDeltaSum = Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0);
  const randomDelta = state.today.randomChallengeCompleted
    ? (state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO)
    : 0;
  const todayDelta = habitDeltaSum + randomDelta;

  const activeHabits = assignedHabits.filter((h) => !isHabitLockedForToday(state, h));
  const completedCount = activeHabits.filter((h) =>
    Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id)
  ).length;

  const challengeHabit = state.today.randomChallengeHabitId
    ? state.catalog.find((h) => h.id === state.today.randomChallengeHabitId) ?? null
    : null;

  return (
    <div className="space-y-4">
      <HudBar
        elo={state.elo}
        todayDelta={todayDelta}
        flashDelta={flashDelta}
        honor={state.honor}
        streak={state.streak}
        freezes={state.freezes}
        daysElapsed={state.daysElapsed}
        isWarmupDay={state.isWarmupDay}
      />

      {state.isWarmupDay && (
        <div
          role="note"
          data-testid="warmup-banner"
          className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-3.5 py-2 text-xs text-[#93C5FD] leading-snug"
        >
          Day 0 Warmup: Morning tasks start tomorrow. Zero penalty tonight.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Main Match Column */}
        <section className="lg:col-span-8">
          <div className="flex items-baseline justify-between gap-3 mb-2.5 px-0.5">
            <h1 className="text-sm font-semibold text-[#F1F5F9]">
              Today’s priority habits
            </h1>
            <div className="text-xs text-[#94A3B8] whitespace-nowrap">
              <span className="num text-[#E2E8F0]">
                {completedCount}/{activeHabits.length}
              </span>{' '}
              active
              <span aria-hidden="true"> · </span>
              <span className={consistent ? 'text-[#22C55E]' : state.isWarmupDay ? 'text-[#60A5FA]' : 'text-[#F59E0B]'}>
                {consistent
                  ? 'Day secured'
                  : state.isWarmupDay
                  ? 'Warmup'
                  : '1 needed'}
              </span>
            </div>
          </div>

          <ul data-testid="habit-list" className="space-y-2.5">
            {sortedHabits.map((habit) => {
              const isDone = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id);
              const isLocked = !isDone && isHabitLockedForToday(state, habit);
              const storedDelta = state.today.completedDeltas[habit.id];
              const predictedGain = calculateHabitEloGain(state.elo, habit.habitElo, kFactor);
              const displayedGain = isDone ? storedDelta : predictedGain;

              return (
                <li key={habit.id}>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => onToggleHabit(habit.id)}
                    aria-pressed={isLocked ? undefined : isDone}
                    aria-label={
                      isLocked
                        ? `${habit.name}, Starts Tomorrow`
                        : `${isDone ? 'Undo' : 'Complete'} ${habit.name}, ${isDone ? 'earned' : 'predicted'} +${displayedGain} Elo`
                    }
                    className={`w-full min-h-[76px] rounded-xl border p-3.5 flex items-center justify-between gap-3 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] ${
                      isLocked
                        ? 'border-[#1E293B] bg-[#131A26]/45 opacity-55 cursor-not-allowed'
                        : isDone
                        ? 'border-[#1E293B] border-l-2 border-l-[#22C55E] bg-[#131A26] hover:bg-[#161F2D] cursor-pointer'
                        : 'border-[#1E293B] bg-[#131A26] hover:bg-[#182130] active:scale-[0.995] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          isLocked
                            ? 'border-[#334155] bg-[#0B0F17] text-[#64748B]'
                            : isDone
                            ? 'bg-[#22C55E] border-[#22C55E] text-[#0B0F17]'
                            : 'border-[#334155] bg-[#0B0F17] text-transparent'
                        }`}
                      >
                        {isLocked ? (
                          <Lock className="w-3 h-3" strokeWidth={2.25} />
                        ) : (
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold leading-snug truncate ${
                            isDone ? 'text-[#94A3B8] line-through' : 'text-[#F1F5F9]'
                          }`}
                        >
                          {habit.name}
                        </p>
                        <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug line-clamp-1">
                          {habit.actionSpec}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          <span className="num px-1.5 py-0.5 text-[11px] font-medium rounded border border-[#1E293B] bg-[#0B0F17] text-[#CBD5E1] leading-none">
                            T{habit.tier}
                          </span>
                          <span className="num px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#0B0F17] text-[#94A3B8] leading-none">
                            {formatCompactTime(habit.timeNeeded)}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[11px] rounded border leading-none ${
                              habit.timeWindow === 'morning'
                                ? 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FBBF24]'
                                : habit.timeWindow === 'evening'
                                ? 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#93C5FD]'
                                : 'border-[#1E293B] bg-[#0B0F17] text-[#CBD5E1]'
                            }`}
                          >
                            {formatWindowLabel(habit.timeWindow)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 pl-1">
                      {isLocked ? (
                        <span className="px-2 py-1 rounded-md border border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[11px] font-medium text-[#60A5FA] whitespace-nowrap">
                          Starts Tomorrow
                        </span>
                      ) : (
                        <span
                          className={`num inline-flex items-center justify-center min-w-[48px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${
                            isDone
                              ? 'border-[#22C55E]/30 bg-[#22C55E]/10 text-[#22C55E]'
                              : displayedGain === 0
                              ? 'border-[#1E293B] bg-[#0B0F17] text-[#7C8EA6]'
                              : 'border-[#3B82F6]/35 bg-[#3B82F6]/10 text-[#60A5FA]'
                          }`}
                        >
                          +{displayedGain}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Secondary Column: Distinct Dashed Random Challenge Card + Focus */}
        <aside className="lg:col-span-4 space-y-3.5">
          <section className="rounded-xl border border-dashed border-[#334155] bg-[#0F1520]/80 p-4 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#CBD5E1]">Random Challenge</h2>
                <Dices className="w-4 h-4 text-[#7C8EA6] shrink-0" aria-hidden="true" />
              </div>
              <p className="inline-block px-2 py-0.5 rounded border border-[#1E293B] bg-[#0B0F17] text-[11px] font-medium text-[#94A3B8]">
                Bonus Only (+{RANDOM_CHALLENGE_BONUS_ELO} Elo · No Streak Credit)
              </p>
            </div>

            {challengeHabit ? (
              <div className="rounded-lg border border-[#1E293B] bg-[#0B0F17] p-3 space-y-2.5">
                <div>
                  <p className="text-sm font-semibold text-[#E2E8F0]">{challengeHabit.name}</p>
                  <p className="text-xs text-[#94A3B8] mt-0.5">{challengeHabit.actionSpec}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="num px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#131A26] text-[#CBD5E1] leading-none">
                      T{challengeHabit.tier}
                    </span>
                    <span className="num px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#131A26] text-[#94A3B8] leading-none">
                      {formatCompactTime(challengeHabit.timeNeeded)}
                    </span>
                    <span className="px-1.5 py-0.5 text-[11px] rounded border border-[#1E293B] bg-[#131A26] text-[#94A3B8] leading-none">
                      {formatWindowLabel(challengeHabit.timeWindow)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleChallenge}
                    aria-pressed={state.today.randomChallengeCompleted}
                    className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      state.today.randomChallengeCompleted
                        ? 'bg-[#22C55E] text-[#0B0F17] hover:bg-[#16A34A]'
                        : 'bg-[#1E293B] text-[#F1F5F9] hover:bg-[#334155]'
                    }`}
                  >
                    {state.today.randomChallengeCompleted ? (
                      <>
                        <Check className="w-4 h-4" strokeWidth={2.5} />
                        Done (+{RANDOM_CHALLENGE_BONUS_ELO})
                      </>
                    ) : (
                      `Complete (+${RANDOM_CHALLENGE_BONUS_ELO} Elo)`
                    )}
                  </button>

                  {!state.today.randomChallengeCompleted && (
                    <button
                      type="button"
                      onClick={onRollChallenge}
                      aria-label="Roll a different random challenge"
                      className="min-h-[44px] px-3 py-2 rounded-lg border border-[#1E293B] bg-[#131A26] hover:bg-[#182130] text-[#CBD5E1] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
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
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-[#334155] bg-[#131A26] hover:bg-[#182130] text-[#E2E8F0] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-4 h-4 text-[#7C8EA6]" />
                Roll Challenge
              </button>
            )}
          </section>

          {state.primaryBottleneck && (
            <section className="rounded-xl border border-[#1E293B] bg-[#131A26] px-4 py-3">
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <h2 className="text-xs font-semibold text-[#94A3B8]">Current focus</h2>
                <button
                  type="button"
                  onClick={onOpenManageHabits}
                  className="text-xs text-[#3B82F6] hover:text-[#60A5FA] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Swap habits
                </button>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                {state.primaryBottleneck}
              </p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
