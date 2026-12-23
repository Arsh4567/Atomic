import { useEffect, useRef, useState } from 'react';
import { Navigation, type AppTab } from './components/Navigation';
import { OnboardingView } from './components/OnboardingView';
import { ProgressView } from './components/ProgressView';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import { DEFAULT_HABITS_CATALOG } from './data/habitsCatalog';
import {
  addAssignedHabit,
  createAutostartDemoState,
  createFreshState,
  formatDateKey,
  processDayRollover,
  removeAssignedHabit,
  rollRandomChallenge,
  STARTING_FREEZES,
  STARTING_HONOR,
  swapAssignedHabit,
  toggleMainHabit,
  toggleRandomChallenge,
} from './engine/eloEngine';
import { clearUserState, loadUserState, saveUserState } from './services/storage';
import type { Habit, OnboardingAnswers, OnboardingResult, UserState } from './types';

function getInitialState(): UserState {
  const today = formatDateKey();
  const params = new URLSearchParams(window.location.search);
  const loaded = loadUserState(today);
  if (!loaded.onboarded && params.get('autostart') === '1') {
    const demo = createAutostartDemoState(loaded.catalog, today);
    saveUserState(demo);
    return demo;
  }
  return loaded;
}

export default function App() {
  const [state, setState] = useState<UserState>(getInitialState);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [isRecalibrating, setIsRecalibrating] = useState(false);
  const [flashDelta, setFlashDelta] = useState<{ value: number; key: number } | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveUserState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  function triggerFlash(delta: number) {
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    setFlashDelta({ value: delta, key: Date.now() });
    flashTimerRef.current = window.setTimeout(() => {
      setFlashDelta(null);
    }, 1800);
  }

  function handleOnboardingComplete(result: OnboardingResult, answers: OnboardingAnswers) {
    const today = formatDateKey();
    setState((prev) => ({
      ...prev,
      onboarded: true,
      isWarmupDay: true,
      simulatedHour: null,
      primaryBottleneck: result.primaryBottleneck,
      onboardingSource: result.source,
      onboardingAnswers: answers,
      elo: result.startingElo,
      startingElo: result.startingElo,
      honor: STARTING_HONOR,
      streak: 0,
      longestStreak: 0,
      freezes: STARTING_FREEZES,
      daysElapsed: 0,
      assignedHabitIds: result.selectedHabitIds,
      today: {
        date: today,
        completedDeltas: {},
        randomChallengeHabitId: null,
        randomChallengeBonusDelta: null,
        randomChallengeCompleted: false,
      },
      history: [],
      eloSeries: [{ date: today, elo: result.startingElo, label: 'Start' }],
      lastActiveDate: today,
    }));
    setIsRecalibrating(false);
    setActiveTab('today');
  }

  function handleToggleHabit(habitId: string) {
    setState((prev) => {
      const next = toggleMainHabit(prev, habitId);
      const diff = next.elo - prev.elo;
      if (next !== prev) {
        triggerFlash(diff);
      }
      return next;
    });
  }

  function handleToggleChallenge() {
    setState((prev) => {
      const next = toggleRandomChallenge(prev);
      const diff = next.elo - prev.elo;
      if (next !== prev) {
        triggerFlash(diff);
      }
      return next;
    });
  }

  function handleToggleLateNightSignup() {
    setState((prev) => {
      const isCurrentlySimulating = prev.isWarmupDay && prev.simulatedHour === 22;
      if (isCurrentlySimulating) {
        return {
          ...prev,
          simulatedHour: null,
        };
      }
      return {
        ...prev,
        isWarmupDay: true,
        simulatedHour: 22,
      };
    });
  }

  function handleReplaceCatalog(nextCatalog: Habit[]) {
    setState((prev) => {
      const validIds = new Set(nextCatalog.map((h) => h.id));
      const kept = prev.assignedHabitIds.filter((id) => validIds.has(id));
      const assignedHabitIds =
        kept.length >= 3
          ? kept
          : nextCatalog.slice(0, Math.min(4, nextCatalog.length)).map((h) => h.id);
      return {
        ...prev,
        catalog: nextCatalog,
        assignedHabitIds,
        today: {
          ...prev.today,
          randomChallengeHabitId:
            prev.today.randomChallengeHabitId && validIds.has(prev.today.randomChallengeHabitId)
              ? prev.today.randomChallengeHabitId
              : null,
        },
      };
    });
  }

  function handleSimulateRollover(days: number = 1) {
    setState((prev) => {
      let next = prev;
      for (let i = 0; i < days; i++) {
        next = processDayRollover(next);
      }
      return next;
    });
  }

  function handleResetAll() {
    clearUserState();
    const fresh = createFreshState(DEFAULT_HABITS_CATALOG, formatDateKey());
    setState(fresh);
    setFlashDelta(null);
    setIsRecalibrating(false);
    setActiveTab('today');
  }

  if (!state.onboarded || isRecalibrating) {
    return (
      <OnboardingView
        catalog={state.catalog}
        initialAnswers={state.onboardingAnswers}
        canCancel={state.onboarded}
        onCancel={() => setIsRecalibrating(false)}
        onComplete={handleOnboardingComplete}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F1F5F9] flex flex-col">
      <Navigation
        activeTab={activeTab}
        activeDate={state.today.date}
        onSelectTab={setActiveTab}
      />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4 pb-24 md:py-8">
        <div className="md:hidden flex items-center justify-between mb-3 px-0.5">
          <span className="text-sm font-bold tracking-tight text-white">EloHabit</span>
          <span className="num text-xs text-[#7C8EA6]">{state.today.date}</span>
        </div>

        {activeTab === 'today' && (
          <TodayView
            state={state}
            flashDelta={flashDelta}
            onToggleHabit={handleToggleHabit}
            onRollChallenge={() => setState((prev) => rollRandomChallenge(prev))}
            onToggleChallenge={handleToggleChallenge}
            onOpenManageHabits={() => setActiveTab('progress')}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            state={state}
            onSwapHabit={(oldId, newId) => setState((prev) => swapAssignedHabit(prev, oldId, newId))}
            onAddHabit={(id) => setState((prev) => addAssignedHabit(prev, id))}
            onRemoveHabit={(id) => setState((prev) => removeAssignedHabit(prev, id))}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            onRerunOnboarding={() => setIsRecalibrating(true)}
            onReplaceCatalog={handleReplaceCatalog}
            onImportState={(next) => {
              setState(next);
              setActiveTab('today');
            }}
            onSimulateRollover={handleSimulateRollover}
            onToggleLateNightSignup={handleToggleLateNightSignup}
            onResetAll={handleResetAll}
          />
        )}
      </main>
    </div>
  );
}
