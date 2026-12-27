import { useMemo, useState } from 'react';
import { Check, Clock, Play, Plus, SlidersHorizontal, X } from 'lucide-react';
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
  const [activeSession, setActiveSession] = useState<{ habit: Habit; isPreview: boolean } | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customAction, setCustomAction] = useState('');
  const [customMinutes, setCustomMinutes] = useState(10);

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
  }, [state.assignedHabitIds, state.today.completedDeltas, state.isWarmupDay, state.simulatedHour, habitMap]);

  const completedIds = useMemo(
    () => new Set(Object.keys(state.today.completedDeltas)),
    [state.today.completedDeltas]
  );

  const doneCount = useMemo(
    () => activeList.filter((h) => completedIds.has(h.id)).length,
    [activeList, completedIds]
  );

  const totalCount = activeList.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const allDone = totalCount > 0 && doneCount >= totalCount;
  const nextHabit = useMemo(
    () => activeList.find((h) => !completedIds.has(h.id)) ?? null,
    [activeList, completedIds]
  );

  const showCloudBanner = !canAccess(role, 'cloud_sync');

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

  return (
    <div className="space-y-5 animate-panel-in">
      {showCloudBanner && (
        <FeatureGate permission="cloud_sync" onSignIn={onSignIn} compact />
      )}

      {/* Clean Greeting Header */}
      <header className="flex items-end justify-between gap-3 pt-1">
        <div>
          <p className="text-[12.5px] font-medium text-[var(--ink-muted)]">
            {formatReadableDate(state.today.date)}
          </p>
          <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.03em] text-[var(--ink)] mt-0.5">
            {getGreeting(localHour)}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenManageHabits}
          className="min-h-[34px] px-3 rounded-xl calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          Edit habits
        </button>
      </header>

      {/* Main Progress Card (No giant Elo box — pure, clear next step) */}
      <section className="calm-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--sage)]">
              {allDone ? 'Day Complete' : "Today's Path"}
            </p>
            <h2 className="text-[18px] sm:text-[20px] font-semibold text-[var(--ink)] leading-snug">
              {allDone
                ? 'You finished every habit today.'
                : totalCount === 0
                ? 'Add your first daily habit to begin.'
                : `${doneCount} of ${totalCount} habits done`}
            </h2>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {allDone
                ? 'Close the app, rest well, and protect your streak.'
                : nextHabit
                ? `Up next: ${nextHabit.name}`
                : 'Keep it simple. One habit at a time.'}
            </p>
          </div>

          <img
            src={allDone ? '/icons/win-trophy.webp' : '/icons/streak-flame.webp'}
            alt={allDone ? 'Completed trophy' : 'Daily streak flame'}
            width={56}
            height={56}
            className="w-14 h-14 object-contain shrink-0 select-none"
          />
        </div>

        {/* Clean Progress Bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-full bg-[var(--inset-well)] overflow-hidden border border-[var(--border-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--sage)] transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11.5px] text-[var(--ink-muted)] num">
            <span>{progressPct}% complete</span>
            <span>{state.streak > 0 ? `${state.streak} day streak` : 'Day 1 starts now'}</span>
          </div>
        </div>

        {/* Single Clear Primary CTA */}
        {nextHabit && (
          <button
            type="button"
            onClick={() => setActiveSession({ habit: nextHabit, isPreview: false })}
            className="w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Start: {nextHabit.name}
          </button>
        )}
      </section>

      {/* Dismissible Phone App Install Banner */}
      {pwa.showBanner && (
        <div className="calm-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/brand-logo.webp"
              alt=""
              aria-hidden="true"
              className="w-10 h-10 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--ink)] leading-tight">
                Install EloHabit on your phone
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug mt-0.5">
                {pwa.canPromptInstall
                  ? 'Opens full-screen like a real app with 1 tap.'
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

      {/* 2 Clean Quick Tools: Urge SOS & Study Focus */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenIntercept}
          className="calm-card card-hover-lift rounded-2xl p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 cursor-pointer"
        >
          <img
            src="/icons/urge-shield.webp"
            alt="Urge SOS shield"
            width={36}
            height={36}
            className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <p className="text-[13px] sm:text-[13.5px] font-semibold text-[var(--ink)] leading-tight">Urge SOS</p>
            <p className="text-[11px] sm:text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5">60s reset</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onLaunchFocus}
          className="calm-card card-hover-lift rounded-2xl p-3 sm:p-4 text-left flex items-center gap-2.5 sm:gap-3 cursor-pointer"
        >
          <img
            src="/icons/focus-timer.webp"
            alt="Study focus timer"
            width={36}
            height={36}
            className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <p className="text-[13px] sm:text-[13.5px] font-semibold text-[var(--ink)] leading-tight">Focus Timer</p>
            <p className="text-[11px] sm:text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5">25m study</p>
          </div>
        </button>
      </div>

      {/* Clean Daily Habit Checklist */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[13px] font-semibold text-[var(--ink-secondary)]">
            Today&apos;s habits
          </h3>
          {onAddCustomHabit && (
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="text-[12.5px] font-medium text-[var(--sage-strong)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add habit
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {activeList.map((habit) => {
            const isDone = completedIds.has(habit.id);
            return (
              <div
                key={habit.id}
                className={`rounded-2xl p-4 flex items-center justify-between gap-3.5 transition-ui ${
                  isDone ? 'obsidian-row-done' : 'calm-card'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="relative shrink-0 mt-0.5">
                    <HabitIcon habit={habit} size="md" />
                    {isDone && (
                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center shadow-sm">
                        <Check className="w-2.5 h-2.5" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-[14.5px] font-semibold leading-snug ${
                        isDone ? 'text-[var(--ink-secondary)] line-through' : 'text-[var(--ink)]'
                      }`}
                    >
                      {habit.name}
                    </p>
                    <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5 line-clamp-2">
                      {habit.actionSpec}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] mt-1.5 num">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {habit.timeNeeded || '5 min'}
                    </span>
                  </div>
                </div>

                {isDone ? (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold shrink-0">
                    Done
                  </span>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onCompleteHabitSession(habit.id, habit.durationSeconds || 300)
                      }
                      aria-label={`Mark ${habit.name} done`}
                      title="Mark done (already completed)"
                      className="w-9 h-9 rounded-xl calm-btn-secondary text-[var(--sage-strong)] flex items-center justify-center cursor-pointer"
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
                  className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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

      {/* Simple Add Custom Habit Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-habit-title"
        >
          <div className="w-full max-w-md calm-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="add-habit-title" className="text-[16px] font-semibold text-[var(--ink)]">
                Add a daily habit
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--elevated)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomHabit} className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                  Habit name
                </span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="e.g. Study Maths without phone"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                  Simple action (optional)
                </span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="e.g. Put phone in another room and solve 5 problems"
                  value={customAction}
                  onChange={(e) => setCustomAction(e.target.value)}
                  className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-[var(--ink-secondary)]">
                  Time needed (minutes)
                </span>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                  className="calm-input num w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer"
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
