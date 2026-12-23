import { useEffect, useState } from 'react';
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

  useEffect(() => {
    saveUserState(state);
  }, [state]);

  function handleOnboardingComplete(result: OnboardingResult, answers: OnboardingAnswers) {
    const today = formatDateKey();
    setState((prev) => ({
      ...prev,
      onboarded: true,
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
          <span className="num text-xs text-[#64748B]">{state.today.date}</span>
        </div>

        {activeTab === 'today' && (
          <TodayView
            state={state}
            onToggleHabit={(habitId) => setState((prev) => toggleMainHabit(prev, habitId))}
            onRollChallenge={() => setState((prev) => rollRandomChallenge(prev))}
            onToggleChallenge={() => setState((prev) => toggleRandomChallenge(prev))}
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
            onResetAll={handleResetAll}
          />
        )}
      </main>
    </div>
  );
}
