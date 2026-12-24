import { useMemo, useState } from 'react';
import { isHabitLockedForToday, RANDOM_CHALLENGE_BONUS_ELO } from '../engine/eloEngine';
import {
  getDailyRitualForDate,
  getDailyRhythms,
  parseHabitMinutes,
} from '../services/ritualService';
import type { Habit, MorningPriority, ShipLogCategory, UserState } from '../types';
import { TelemetryHero } from './HudBar';
import { FailureResumeDrawer } from './today/FailureResumeDrawer';
import { HabitPhaseList } from './today/HabitPhaseList';
import { MorningRitualModal } from './today/MorningRitualModal';
import { SacredBookendsCard } from './today/SacredBookendsCard';
import { ShipLogCard } from './today/ShipLogCard';
import { ShutdownRitualModal } from './today/ShutdownRitualModal';
import { SurpriseExtraCard } from './today/SurpriseExtraCard';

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
}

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
  onLaunchFocus = () => {},
  onOpenIntercept = () => {},
  onToggleBookend = () => {},
  onSaveMorningRitual = () => {},
  onAddShipLog = () => {},
  onChangeConsumerMinutes = () => {},
  onAddFailureResume = () => {},
  onCompleteShutdown = () => {},
}: TodayViewProps) {
  const [morningOpen, setMorningOpen] = useState(false);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [failureResumeOpen, setFailureResumeOpen] = useState(false);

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
  }, [state.assignedHabitIds, state.today.completedDeltas, state.isWarmupDay, state.simulatedHour, habitMap]);

  const habitDeltaSum = useMemo(
    () => Object.values(state.today.completedDeltas).reduce((sum, d) => sum + d, 0),
    [state.today.completedDeltas]
  );

  const randomDelta = state.today.randomChallengeCompleted
    ? state.today.randomChallengeBonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO
    : 0;
  const todayDelta = habitDeltaSum + randomDelta;

  const completedHabits = useMemo(
    () => activeList.filter((h) => Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id)),
    [activeList, state.today.completedDeltas]
  );

  const habitCreationMinutes = useMemo(
    () => completedHabits.reduce((sum, h) => sum + parseHabitMinutes(h.timeNeeded), 0),
    [completedHabits]
  );

  const todayFocusMinutes = useMemo(() => {
    if (typeof state.today.deepFocusMinutes === 'number') return state.today.deepFocusMinutes;
    return state.focusSessions
      .filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr' && s.completedAt.startsWith(state.today.date))
      .reduce((sum, s) => sum + s.durationMinutes, 0);
  }, [state.focusSessions, state.today.date, state.today.deepFocusMinutes]);

  const rhythms = getDailyRhythms(state);
  const ritual = getDailyRitualForDate(state, state.today.date);
  const todayShips = useMemo(
    () => rhythms.shipLogs.filter((s) => s.date === state.today.date),
    [rhythms.shipLogs, state.today.date]
  );

  const challengeHabit = state.today.randomChallengeHabitId
    ? habitMap.get(state.today.randomChallengeHabitId) ?? null
    : null;

  return (
    <div className="space-y-3.5 sm:space-y-5 animate-panel-in">
      <TelemetryHero
        elo={state.elo}
        todayDelta={todayDelta}
        streak={state.streak}
        freezes={state.freezes}
        daysElapsed={state.daysElapsed}
        isWarmupDay={state.isWarmupDay}
        activeCount={activeList.length}
        doneCount={completedHabits.length}
        todayDate={state.today.date}
        history={state.history}
        scoreActionSeq={scoreActionSeq}
        firstHabitPulseSeq={firstHabitPulseSeq}
      />

      <SacredBookendsCard
        localHour={localHour}
        doneCount={completedHabits.length}
        activeCount={activeList.length}
        sacredMorningDone={Boolean(state.today.sacredMorningDone)}
        sacredEveningDone={Boolean(state.today.sacredEveningDone)}
        morningRitualDone={ritual.morningCompleted}
        shutdownDone={ritual.shutdownCompleted}
        onToggleBookend={onToggleBookend}
        onOpenMorning={() => setMorningOpen(true)}
        onOpenShutdown={() => setShutdownOpen(true)}
        onOpenFailureResume={() => setFailureResumeOpen(true)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-8">
          <HabitPhaseList
            activeList={activeList}
            lockedList={lockedList}
            completedDeltas={state.today.completedDeltas}
            habitTapSeqs={habitTapSeqs}
            microSuckHabitId={ritual.microSuckHabitId ?? state.microSuckTracker?.habitId ?? null}
            todayDate={state.today.date}
            onToggleHabit={onToggleHabit}
            onLaunchFocus={onLaunchFocus}
            onOpenManageHabits={onOpenManageHabits}
          />
        </div>

        <aside className="lg:col-span-4 space-y-3.5 lg:pt-7">
          <ShipLogCard
            shipLogs={rhythms.shipLogs}
            todayDate={state.today.date}
            elo={state.elo}
            focusMinutes={todayFocusMinutes}
            habitCreationMinutes={habitCreationMinutes}
            consumerMinutes={ritual.phoneConsumeMinutes}
            onAddShipLog={onAddShipLog}
            onChangeConsumerMinutes={onChangeConsumerMinutes}
          />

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

      {/* Drawers / Modals */}
      <MorningRitualModal
        open={morningOpen}
        habits={activeList}
        ritual={ritual}
        onSave={onSaveMorningRitual}
        onClose={() => setMorningOpen(false)}
      />

      <ShutdownRitualModal
        open={shutdownOpen}
        ritual={ritual}
        todayShips={todayShips}
        completedHabitCount={completedHabits.length}
        activeHabitCount={activeList.length}
        onOpenFailureResume={() => {
          setShutdownOpen(false);
          setFailureResumeOpen(true);
        }}
        onOpenIntercept={() => {
          setShutdownOpen(false);
          onOpenIntercept();
        }}
        onCloseDay={onCompleteShutdown}
        onClose={() => setShutdownOpen(false)}
      />

      <FailureResumeDrawer
        open={failureResumeOpen}
        entries={rhythms.failureResumes}
        onAddEntry={onAddFailureResume}
        onClose={() => setFailureResumeOpen(false)}
      />
    </div>
  );
}
