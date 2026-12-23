import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HonorScoreView } from './components/HonorScoreView';
import { Navigation, type AppTab } from './components/Navigation';
import { OnboardingView } from './components/OnboardingView';
import { ProfileView } from './components/ProfileView';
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
  const [isHonorPageOpen, setIsHonorPageOpen] = useState(false);
  const [previewHonor, setPreviewHonor] = useState<number | null>(null);
  const [isRecalibrating, setIsRecalibrating] = useState(false);
  const [toast, setToast] = useState<{ value: number; key: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Memoized O(1) lookup map so habit rows never scan the catalog array inside .map() loops
  const habitMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of state.catalog) {
      map.set(h.id, h);
    }
    return map;
  }, [state.catalog]);

  // Persist compact user state outside render; catalog is cached under its own key
  useEffect(() => {
    saveUserState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab, isHonorPageOpen]);

  const handleSelectTab = useCallback((tab: AppTab) => {
    setIsHonorPageOpen(false);
    setActiveTab(tab);
  }, []);

  const triggerToast = useCallback((delta: number) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ value: delta, key: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 1700);
  }, []);

  const handleOnboardingComplete = useCallback(
    (result: OnboardingResult, answers: OnboardingAnswers) => {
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
    },
    []
  );

  const handleToggleHabit = useCallback(
    (habitId: string) => {
      setState((prev) => {
        const next = toggleMainHabit(prev, habitId);
        if (next !== prev) {
          triggerToast(next.elo - prev.elo);
        }
        return next;
      });
    },
    [triggerToast]
  );

  const handleRollChallenge = useCallback(() => {
    setState((prev) => rollRandomChallenge(prev));
  }, []);

  const handleToggleChallenge = useCallback(() => {
    setState((prev) => {
      const next = toggleRandomChallenge(prev);
      if (next !== prev) {
        triggerToast(next.elo - prev.elo);
      }
      return next;
    });
  }, [triggerToast]);

  const handleOpenManageHabits = useCallback(() => {
    setActiveTab('progress');
  }, []);

  const handleSwapHabit = useCallback((oldId: string, newId: string) => {
    setState((prev) => swapAssignedHabit(prev, oldId, newId));
  }, []);

  const handleAddHabit = useCallback((id: string) => {
    setState((prev) => addAssignedHabit(prev, id));
  }, []);

  const handleRemoveHabit = useCallback((id: string) => {
    setState((prev) => removeAssignedHabit(prev, id));
  }, []);

  const handleToggleLateNightSignup = useCallback(() => {
    setState((prev) => {
      const isCurrentlySimulating = prev.isWarmupDay && prev.simulatedHour === 22;
      if (isCurrentlySimulating) {
        return { ...prev, simulatedHour: null };
      }
      return { ...prev, isWarmupDay: true, simulatedHour: 22 };
    });
  }, []);

  const handleReplaceCatalog = useCallback((nextCatalog: Habit[]) => {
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
            prev.today.randomChallengeHabitId &&
            validIds.has(prev.today.randomChallengeHabitId)
              ? prev.today.randomChallengeHabitId
              : null,
        },
      };
    });
  }, []);

  const handleSimulateRollover = useCallback((days: number = 1) => {
    setState((prev) => {
      let next = prev;
      for (let i = 0; i < days; i++) {
        next = processDayRollover(next);
      }
      return next;
    });
  }, []);

  const handleResetAll = useCallback(() => {
    clearUserState();
    const fresh = createFreshState(DEFAULT_HABITS_CATALOG, formatDateKey());
    setState(fresh);
    setToast(null);
    setPreviewHonor(null);
    setIsHonorPageOpen(false);
    setIsRecalibrating(false);
    setActiveTab('today');
  }, []);

  const handleImportState = useCallback((next: UserState) => {
    setState(next);
    setActiveTab('today');
  }, []);

  const handleRerunOnboarding = useCallback(() => {
    setIsRecalibrating(true);
  }, []);

  const handleCancelOnboarding = useCallback(() => {
    setIsRecalibrating(false);
  }, []);

  if (!state.onboarded || isRecalibrating) {
    return (
      <OnboardingView
        catalog={state.catalog}
        initialAnswers={state.onboardingAnswers}
        canCancel={state.onboarded}
        onCancel={handleCancelOnboarding}
        onComplete={handleOnboardingComplete}
      />
    );
  }

  const displayedHonor = previewHonor ?? state.honor;

  if (isHonorPageOpen) {
    return (
      <HonorScoreView
        score={displayedHonor}
        isPreviewing={previewHonor !== null}
        onBack={() => setIsHonorPageOpen(false)}
        onResetPreview={() => setPreviewHonor(null)}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[#FAFAFA] flex flex-col">
      <Navigation
        activeTab={activeTab}
        activeDate={state.today.date}
        elo={state.elo}
        streak={state.streak}
        daysElapsed={state.daysElapsed}
        onSelectTab={handleSelectTab}
      />

      {/* Lightweight single-slot GPU toast notification near top HUD */}
      {toast && (
        <div
          key={toast.key}
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 top-14 md:top-16 z-50 pointer-events-none animate-toast-in num px-3.5 py-1.5 rounded-full border text-[13px] font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.45)] whitespace-nowrap ${
            toast.value >= 0
              ? 'border-[#10B981]/35 bg-[#111114] text-[#34D399]'
              : 'border-white/[0.12] bg-[#111114] text-[#A1A1AA]'
          }`}
        >
          {toast.value >= 0 ? `+${toast.value}` : `${toast.value}`}
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4 pb-28 md:py-7">
        {activeTab === 'today' && (
          <TodayView
            state={state}
            habitMap={habitMap}
            onToggleHabit={handleToggleHabit}
            onRollChallenge={handleRollChallenge}
            onToggleChallenge={handleToggleChallenge}
            onOpenManageHabits={handleOpenManageHabits}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            state={state}
            habitMap={habitMap}
            onSwapHabit={handleSwapHabit}
            onAddHabit={handleAddHabit}
            onRemoveHabit={handleRemoveHabit}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            state={state}
            displayedHonor={displayedHonor}
            isPreviewingHonor={previewHonor !== null}
            onOpenHonorPage={() => setIsHonorPageOpen(true)}
            onEditPlan={handleOpenManageHabits}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            previewHonor={previewHonor}
            onChangePreviewHonor={setPreviewHonor}
            onRerunOnboarding={handleRerunOnboarding}
            onReplaceCatalog={handleReplaceCatalog}
            onImportState={handleImportState}
            onSimulateRollover={handleSimulateRollover}
            onToggleLateNightSignup={handleToggleLateNightSignup}
            onResetAll={handleResetAll}
          />
        )}
      </main>
    </div>
  );
}
