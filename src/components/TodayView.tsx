import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Dices } from 'lucide-react';
import {
  calculateHabitEloGain,
  getKFactor,
  isTodayConsistent,
  RANDOM_CHALLENGE_BONUS_ELO,
} from '../engine/eloEngine';
import type { Habit, UserState } from '../types';
import { HudBar } from './HudBar';

interface TodayViewProps {
  state: UserState;
  onToggleHabit: (habitId: string) => void;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
  onOpenManageHabits: () => void;
}

export function TodayView({
  state,
  onToggleHabit,
  onRollChallenge,
  onToggleChallenge,
  onOpenManageHabits,
}: TodayViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [challengeOpen, setChallengeOpen] = useState(true);

  const kFactor = getKFactor(state.honor, state.daysElapsed);
  const consistent = isTodayConsistent(state);

  const assignedHabits = state.assignedHabitIds
    .map((id) => state.catalog.find((h) => h.id === id))
    .filter((h): h is Habit => Boolean(h));

  const habitDeltaSum = Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0);
  const randomDelta = state.today.randomChallengeCompleted
    ? (state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO)
    : 0;
  const todayDelta = habitDeltaSum + randomDelta;
  const completedCount = assignedHabits.filter((h) =>
    Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id)
  ).length;

  const challengeHabit = state.today.randomChallengeHabitId
    ? state.catalog.find((h) => h.id === state.today.randomChallengeHabitId) ?? null
    : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      <HudBar
        elo={state.elo}
        todayDelta={todayDelta}
        honor={state.honor}
        streak={state.streak}
        freezes={state.freezes}
        daysElapsed={state.daysElapsed}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Main Match Column */}
        <section className="lg:col-span-8">
          <div className="flex items-baseline justify-between gap-4 mb-2.5 px-0.5">
            <h1 className="text-sm font-semibold text-[#F1F5F9]">
              Today’s priority habits
            </h1>
            <div className="text-xs text-[#94A3B8]">
              <span className="num text-[#E2E8F0]">{completedCount}/{assignedHabits.length}</span> done
              <span aria-hidden="true"> · </span>
              <span className={consistent ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                {consistent ? 'Day secured' : '1 needed'}
              </span>
            </div>
          </div>

          <ul
            data-testid="habit-list"
            className="divide-y divide-[#1E293B] border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden"
          >
            {assignedHabits.map((habit) => {
              const isDone = Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id);
              const storedDelta = state.today.completedDeltas[habit.id];
              const predictedGain = calculateHabitEloGain(state.elo, habit.habitElo, kFactor);
              const displayedGain = isDone ? storedDelta : predictedGain;
              const isExpanded = expandedId === habit.id;

              return (
                <li key={habit.id} className="transition-colors">
                  <div className="flex items-stretch">
                    <button
                      type="button"
                      onClick={() => onToggleHabit(habit.id)}
                      aria-pressed={isDone}
                      aria-label={`${isDone ? 'Undo' : 'Complete'} ${habit.name}, ${isDone ? 'earned' : 'predicted'} +${displayedGain} Elo`}
                      className={`flex-1 min-h-[60px] sm:min-h-[68px] px-4 py-3 flex items-center gap-3.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#3B82F6] ${
                        isDone ? 'bg-[#22C55E]/[0.06] hover:bg-[#22C55E]/[0.1]' : 'hover:bg-[#182130]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isDone
                            ? 'bg-[#22C55E] border-[#22C55E] text-[#0B0F17]'
                            : 'border-[#334155] bg-[#0B0F17] text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4" strokeWidth={3} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold leading-snug ${
                            isDone ? 'text-[#94A3B8] line-through' : 'text-[#F1F5F9]'
                          }`}
                        >
                          {habit.name}
                        </p>
                        <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                          <span className="num text-[#CBD5E1]">T{habit.tier}</span>
                          <span> {habit.tierLabel}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="num">{habit.habitElo}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{habit.timeNeeded}</span>
                        </p>
                      </div>

                      <div className="text-right shrink-0 pl-2">
                        <span
                          className={`num text-sm font-semibold ${
                            isDone
                              ? 'text-[#22C55E]'
                              : displayedGain === 0
                              ? 'text-[#64748B]'
                              : 'text-[#3B82F6]'
                          }`}
                        >
                          +{displayedGain} Elo
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : habit.id)}
                      aria-expanded={isExpanded}
                      aria-label={`Details for ${habit.name}`}
                      className="w-11 min-h-[60px] sm:min-h-[68px] flex items-center justify-center border-l border-[#1E293B] text-[#64748B] hover:text-[#CBD5E1] hover:bg-[#182130] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#3B82F6]"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="px-4 py-3 border-t border-[#1E293B] bg-[#0E141F] text-xs space-y-1.5">
                      <p className="text-[#E2E8F0] leading-relaxed">{habit.actionSpec}</p>
                      <p className="text-[#94A3B8]">
                        <span>{habit.pillar}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{habit.contextTag}</span>
                        {habit.fixesProblem && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Fixes: {habit.fixesProblem}</span>
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Secondary Column: Random Challenge + Quick Context */}
        <aside className="lg:col-span-4 space-y-3 sm:space-y-4">
          <section className="border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden">
            <button
              type="button"
              onClick={() => setChallengeOpen((prev) => !prev)}
              aria-expanded={challengeOpen}
              className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-left hover:bg-[#182130] transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-[#F1F5F9]">Random challenge</span>
              <span className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <span className="num">+{RANDOM_CHALLENGE_BONUS_ELO} Elo</span>
                {challengeOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#64748B]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#64748B]" />
                )}
              </span>
            </button>

            {challengeOpen && (
              <div className="px-4 pb-3.5 pt-2 border-t border-[#1E293B] space-y-2.5">
                <p className="text-xs text-[#94A3B8] leading-snug">
                  Bonus side habit (1/day). Does not count as a consistent day.
                </p>

                {challengeHabit ? (
                  <div className="border border-[#1E293B] rounded-lg bg-[#0B0F17] p-3 space-y-3">
                    <div>
                      <p className="text-sm font-semibold text-[#F1F5F9]">{challengeHabit.name}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5">
                        <span className="num">T{challengeHabit.tier}</span> {challengeHabit.tierLabel}
                        <span aria-hidden="true"> · </span>
                        <span>{challengeHabit.timeNeeded}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{challengeHabit.pillar}</span>
                      </p>
                      <p className="text-xs text-[#CBD5E1] mt-2 leading-relaxed">
                        {challengeHabit.actionSpec}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onToggleChallenge}
                        aria-pressed={state.today.randomChallengeCompleted}
                        className={`flex-1 min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          state.today.randomChallengeCompleted
                            ? 'bg-[#22C55E] text-[#0B0F17] hover:bg-[#16A34A]'
                            : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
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
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-[#F1F5F9] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Dices className="w-4 h-4 text-[#3B82F6]" />
                    Roll Challenge
                  </button>
                )}
              </div>
            )}
          </section>

          {state.primaryBottleneck && (
            <section className="border border-[#1E293B] rounded-xl bg-[#131A26] p-4">
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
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
