import { useMemo, useState } from 'react';
import { Inbox, ListChecks, ShieldCheck, X } from 'lucide-react';
import { addDays, isHabitLockedForToday, RANDOM_CHALLENGE_BONUS_ELO } from '../engine/eloEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { getSessionLocalDate } from '../services/focusService';
import { canAccess, type AuthRole } from '../services/permissions';
import {
  getDailyRitualForDate,
  getDailyRhythms,
  parseHabitMinutes,
} from '../services/ritualService';
import type { Habit, LimbicFriction, MorningPriority, ShipLogCategory, UserState } from '../types';
import { TelemetryHero } from './HudBar';
import { FailureResumeDrawer } from './today/FailureResumeDrawer';
import { HabitPhaseList } from './today/HabitPhaseList';
import { HabitSessionPlayer } from './today/HabitSessionPlayer';
import { MorningRitualModal } from './today/MorningRitualModal';
import { SacredBookendsCard } from './today/SacredBookendsCard';
import { ShipLogCard } from './today/ShipLogCard';
import { ShutdownRitualModal } from './today/ShutdownRitualModal';
import { SurpriseExtraCard } from './today/SurpriseExtraCard';
import { SystemImportModal } from './today/SystemImportModal';
import { FeatureGate } from './ui/FeatureGate';
import { ScrollReveal } from './ui/ScrollReveal';
import type { SystemMeta } from '../types';

const PREVIEW_SAMPLE_HABIT: Habit = {
  id: 'preview_session',
  pillar: 'Focus & Mind',
  tier: 2,
  tierLabel: 'Standard',
  habitElo: 1000,
  name: 'Deep Execution Preview',
  actionSpec: 'Sample timed protocol — inhale slowly, hold attention on one target, and notice the calm backdrop transitions.',
  timeNeeded: '1 min',
  durationSeconds: 45,
  coreBenefit: 'Demonstrates how every habit in your System runs with timer + guided steps.',
  fixesProblem: '',
  contextTag: 'Solo',
  timeWindow: 'anytime',
  steps: [
    {
      id: 'pv_1',
      title: 'Settle & clear distractions',
      instruction: 'Put your phone face down, relax your shoulders, and pick a single outcome.',
      durationSeconds: 15,
    },
    {
      id: 'pv_2',
      title: 'Execute with single-point focus',
      instruction: 'When your System file is loaded, your exact habit instructions appear right here as the ambient scene shifts.',
      durationSeconds: 15,
    },
    {
      id: 'pv_3',
      title: 'Close & lock the rep',
      instruction: 'Exhale slowly. Completing the timer verifies the habit and awards Elo, XP, and Coins.',
      durationSeconds: 15,
    },
  ],
};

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

export function TodayView({
  state,
  habitMap,
  localHour,
  phaseInfo,
  role = 'member',
  onSignIn = () => {},
  challengeTapSeq,
  scoreActionSeq,
  firstHabitPulseSeq,
  onCompleteHabitSession,
  onImportSystem = () => {},
  onAddCustomHabit,
  onRollChallenge,
  onToggleChallenge,
  onOpenManageHabits,
  onOpenBlueprints,
  onOpenGuardrails = () => {},
  onLaunchFocus = () => {},
  onOpenIntercept = () => {},
  onToggleBookend = () => {},
  onSaveMorningRitual = () => {},
  onAddShipLog = () => {},
  onChangeConsumerMinutes = () => {},
  onAddFailureResume = () => {},
  onCompleteShutdown = () => {},
  onRateMicroSuck = () => {},
}: TodayViewProps) {
  const [morningOpen, setMorningOpen] = useState(false);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [failureResumeOpen, setFailureResumeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [activeSession, setActiveSession] = useState<{ habit: Habit; isPreview: boolean } | null>(null);
  const [dismissedInboxDate, setDismissedInboxDate] = useState<string | null>(null);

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
      .filter(
        (s) =>
          s.status !== 'abandoned' &&
          s.kind !== 'nsdr' &&
          getSessionLocalDate(s) === state.today.date
      )
      .reduce((sum, s) => sum + s.durationMinutes, 0);
  }, [state.focusSessions, state.today.date, state.today.deepFocusMinutes]);

  const rhythms = useMemo(() => getDailyRhythms(state), [state.dailyRhythms]);
  const ritual = useMemo(
    () => getDailyRitualForDate(state, state.today.date),
    [state.dailyRhythms, state.today.date]
  );
  const yesterdayDate = useMemo(() => addDays(state.today.date, -1), [state.today.date]);
  const yesterdayInbox = useMemo(() => {
    const prev = rhythms.dailyRituals[yesterdayDate];
    return prev?.tomorrowInbox?.trim() ?? '';
  }, [rhythms.dailyRituals, yesterdayDate]);

  const todayShips = useMemo(
    () => rhythms.shipLogs.filter((s) => s.date === state.today.date),
    [rhythms.shipLogs, state.today.date]
  );

  const challengeHabit = state.today.randomChallengeHabitId
    ? habitMap.get(state.today.randomChallengeHabitId) ?? null
    : null;

  const microHabitId =
    ritual.microSuckHabitId ??
    state.microSuckTracker?.habitId ??
    activeList.find((h) => h.isMicroSuckCandidate)?.id ??
    activeList[0]?.id ??
    null;
  const microHabit = microHabitId ? habitMap.get(microHabitId) ?? null : null;
  const tracker = state.microSuckTracker;
  const showCloudBanner = !canAccess(role, 'cloud_sync');

  return (
    <div className="space-y-3.5 sm:space-y-5 animate-panel-in">
      {showCloudBanner && (
        <FeatureGate permission="cloud_sync" onSignIn={onSignIn} compact />
      )}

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

      {/* Yesterday's Shutdown Inbox Handoff */}
      {yesterdayInbox && dismissedInboxDate !== yesterdayDate && (
        <div
          data-testid="yesterday-inbox-card"
          className="rounded-2xl border border-[var(--slate-border)] bg-[var(--slate-soft)] px-4 py-3 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Inbox className="w-4 h-4 text-[var(--slate)] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--slate)]">
                Left by yesterday&apos;s shutdown
              </p>
              <p className="text-[13px] text-[var(--ink)] mt-0.5 whitespace-pre-wrap break-words">
                {yesterdayInbox}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedInboxDate(yesterdayDate)}
            aria-label="Dismiss yesterday's note"
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[var(--slate)] hover:bg-[var(--elevated)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <ScrollReveal delayMs={40}>
        <SacredBookendsCard
          localHour={localHour}
          phaseInfo={phaseInfo}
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
      </ScrollReveal>

      {/* Morning Ritual Priorities & Available Window */}
      {ritual.morningCompleted && ritual.priorities.length > 0 && (
        <section
          data-testid="morning-priorities-card"
          className="calm-card rounded-2xl px-4 py-3.5 sm:px-5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
              Today&apos;s focus plan
            </h2>
            <span className="num text-[11px] font-medium text-[var(--ink-muted)]">
              {ritual.availableHours}h available
            </span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ritual.priorities.map((p, idx) => (
              <li
                key={p.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--inset-well)] px-3 py-2 flex items-baseline justify-between gap-2"
              >
                <span className="text-[12.5px] text-[var(--ink)] truncate">
                  <span className="num text-[var(--ink-muted)] mr-1.5">{idx + 1}.</span>
                  {p.title}
                </span>
                <span className="num text-[11px] text-[var(--ink-muted)] shrink-0">
                  {p.estimatedMinutes}m
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <ScrollReveal className="lg:col-span-8" delayMs={60}>
          <HabitPhaseList
            systemName={state.systemMeta?.name}
            activeList={activeList}
            lockedList={lockedList}
            completedDeltas={state.today.completedDeltas}
            microSuckHabitId={microHabitId}
            todayDate={state.today.date}
            onStartHabit={(habit) => setActiveSession({ habit, isPreview: false })}
            onOpenManageHabits={onOpenManageHabits}
            onOpenBlueprints={onOpenBlueprints}
            onOpenImport={() => setImportOpen(true)}
            onPreviewPlayer={() =>
              setActiveSession({ habit: PREVIEW_SAMPLE_HABIT, isPreview: true })
            }
            onAddCustomHabit={onAddCustomHabit}
          />
        </ScrollReveal>

        <ScrollReveal className="lg:col-span-4 space-y-3.5 lg:pt-7" delayMs={110}>
          <aside className="space-y-3.5">
          {microHabit && (
            <section
              data-testid="micro-suck-quick-card"
              className="calm-card rounded-2xl p-4 space-y-2.5 stagger-in stagger-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                    Micro-Suck check
                  </p>
                  <p className="text-[13px] font-semibold text-[var(--ink)] truncate mt-0.5">
                    {microHabit.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenGuardrails}
                  className="text-[11px] font-medium text-[var(--slate)] hover:underline shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Rules
                </button>
              </div>
              <p className="text-[11.5px] text-[var(--ink-secondary)]">
                Rate today&apos;s resistance (1 easy → 5 heavy):
              </p>
              <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Micro-suck resistance rating">
                {([1, 2, 3, 4, 5] as LimbicFriction[]).map((val) => {
                  const active =
                    tracker?.lastRatedDate === state.today.date &&
                    tracker?.habitId === microHabit.id &&
                    tracker.lastResistance === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onRateMicroSuck(microHabit.id, val)}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-lg border text-[12.5px] font-semibold num cursor-pointer transition-ui ${
                        active
                          ? 'bg-[var(--amber)] border-[var(--amber)] text-[var(--ink-on-accent)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
              {tracker?.graduationPrompted && tracker.habitId === microHabit.id && (
                <p className="text-[11px] font-medium text-[var(--sage)]">
                  14 low-resistance days reached — ready to graduate this habit in Guardrails.
                </p>
              )}
            </section>
          )}

          <ShipLogCard
            shipLogs={rhythms.shipLogs}
            todayDate={state.today.date}
            elo={state.elo}
            focusMinutes={todayFocusMinutes}
            habitCreationMinutes={habitCreationMinutes}
            consumerMinutes={ritual.phoneConsumeMinutes}
            role={role}
            onSignIn={onSignIn}
            onAddShipLog={onAddShipLog}
            onChangeConsumerMinutes={onChangeConsumerMinutes}
          />

          {state.catalog.length > state.assignedHabitIds.length && (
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
          )}
          </aside>
        </ScrollReveal>
      </div>

      {/* Drawers / Modals / Guided Session Player */}
      <HabitSessionPlayer
        habit={activeSession?.habit ?? null}
        isPreview={activeSession?.isPreview ?? false}
        onComplete={(habitId, durationSeconds) => onCompleteHabitSession(habitId, durationSeconds)}
        onClose={() => setActiveSession(null)}
      />

      <SystemImportModal
        open={importOpen}
        onImport={(habits, meta) => onImportSystem(habits, meta)}
        onClose={() => setImportOpen(false)}
      />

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
