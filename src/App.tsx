import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FocusView } from './components/FocusView';
import { HonorScoreView } from './components/HonorScoreView';
import { InterceptView } from './components/InterceptView';
import { Navigation, type AppTab } from './components/Navigation';
import { OnboardingView } from './components/OnboardingView';
import { ProfileView } from './components/ProfileView';
import { ProgressView } from './components/ProgressView';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import { UrgeSosView } from './components/UrgeSosView';
import { VoiceJournalView } from './components/VoiceJournalView';
import { DEFAULT_HABITS_CATALOG } from './data/habitsCatalog';
import {
  addAssignedHabit,
  createAutostartDemoState,
  createFreshState,
  formatDateKey,
  isHabitLockedForToday,
  processDayRollover,
  removeAssignedHabit,
  recordSlipEvent,
  rollRandomChallenge,
  STARTING_FREEZES,
  STARTING_HONOR,
  swapAssignedHabit,
  toggleMainHabit,
  toggleRandomChallenge,
} from './engine/eloEngine';
import { useCircadianTheme } from './hooks/useCircadianTheme';
import { applyFocusSessionToState, updateFocusResumeNote } from './services/focusService';
import {
  addFailureResumeEntry,
  addShipLogEntry,
  completeMorningRitual,
  completeShutdownRitual,
  toggleSacredBookend,
  updateTodayConsumerMinutes,
} from './services/ritualService';
import { clearUserState, loadUserState, saveUserState } from './services/storage';
import { clearAllVoiceBlobs } from './services/voiceDb';
import type {
  CircadianPreferences,
  FocusSessionRecord,
  Habit,
  MorningPriority,
  OnboardingAnswers,
  OnboardingResult,
  ShipLogCategory,
  SlipEventType,
  UrgeEventRecord,
  UrgeLogEntry,
  UserState,
  VoiceNoteMeta,
} from './types';
import { hapticAllCleared, hapticHabitToggle } from './utils/haptics';

interface ResolvedRoute {
  tab: AppTab;
  isHonor: boolean;
  isIntercept: boolean;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'today',
  'focus',
  'sos',
  'voice',
  'progress',
  'profile',
  'settings',
]);

function resolveRouteFromLocation(): ResolvedRoute {
  if (typeof window === 'undefined') {
    return { tab: 'today', isHonor: false, isIntercept: false };
  }
  const hashClean = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
  const segment = hashClean || pathClean;

  if (segment === 'intercept') {
    return { tab: 'sos', isHonor: false, isIntercept: true };
  }
  if (segment === 'honor') {
    return { tab: 'profile', isHonor: true, isIntercept: false };
  }
  if (segment === 'urge' || segment === 'urge-sos') {
    return { tab: 'sos', isHonor: false, isIntercept: false };
  }
  if (VALID_TABS.has(segment)) {
    return { tab: segment as AppTab, isHonor: false, isIntercept: false };
  }
  return { tab: 'today', isHonor: false, isIntercept: false };
}

function getPathForRoute(route: ResolvedRoute): string {
  if (route.isIntercept) return '/intercept';
  if (route.isHonor) return '/honor';
  return route.tab === 'today' ? '/' : `/${route.tab}`;
}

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
  const [route, setRoute] = useState<ResolvedRoute>(resolveRouteFromLocation);
  const [sosInitialTrigger, setSosInitialTrigger] = useState<string>('');
  const [previewHonor, setPreviewHonor] = useState<number | null>(null);
  const [isRecalibrating, setIsRecalibrating] = useState(false);
  const [habitTapSeqs, setHabitTapSeqs] = useState<Record<string, number>>({});
  const [challengeTapSeq, setChallengeTapSeq] = useState(0);
  const [scoreActionSeq, setScoreActionSeq] = useState(0);
  const [firstHabitPulseSeq, setFirstHabitPulseSeq] = useState(0);
  const [allClearedToast, setAllClearedToast] = useState<{ key: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef<UserState>(state);
  stateRef.current = state;

  const phaseInfo = useCircadianTheme(state.circadian, state.simulatedHour);
  const isMonkActive = phaseInfo.resolvedTheme === 'monk';

  const navigate = useCallback((next: ResolvedRoute, replace = false) => {
    setRoute(next);
    if (typeof window === 'undefined') return;
    const targetPath = getPathForRoute(next);
    const currentPath = window.location.pathname;
    const nextUrl = `${targetPath}${window.location.search}`;
    if (currentPath !== targetPath || window.location.hash) {
      if (replace) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    }
  }, []);

  useEffect(() => {
    const onLocationChange = () => {
      setRoute(resolveRouteFromLocation());
    };
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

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
  }, [route.tab, route.isHonor, route.isIntercept]);

  const handleSelectTab = useCallback(
    (tab: AppTab) => {
      if (tab !== 'sos') setSosInitialTrigger('');
      navigate({ tab, isHonor: false, isIntercept: false });
    },
    [navigate]
  );

  const handleOpenInterceptor = useCallback(() => {
    navigate({ tab: 'sos', isHonor: false, isIntercept: true });
  }, [navigate]);

  const handleInterceptUrgeSurfed = useCallback(
    (_event: UrgeEventRecord, legacyEntry: UrgeLogEntry, _eloCredited: boolean) => {
      setState((prev) => ({
        ...prev,
        today: {
          ...prev.today,
          urgesSurfed: (prev.today.urgesSurfed ?? 0) + 1,
          urgesTotal: (prev.today.urgesTotal ?? 0) + 1,
        },
        urgeLogs: [legacyEntry, ...prev.urgeLogs].slice(0, 200),
      }));
    },
    []
  );

  const handleInterceptRecordSlip = useCallback(
    (
      event: UrgeEventRecord,
      legacyEntry: UrgeLogEntry,
      slipType: SlipEventType,
      positiveCargo?: string,
      trigger?: string
    ) => {
      setState((prev) => {
        const afterSlip = recordSlipEvent(prev, {
          id: event.id,
          type: slipType,
          positiveCargo,
          trigger,
          timestamp: event.timestamp,
        });
        return {
          ...afterSlip,
          today: {
            ...afterSlip.today,
            urgesTotal: (afterSlip.today.urgesTotal ?? 0) + 1,
          },
          urgeLogs: [legacyEntry, ...afterSlip.urgeLogs].slice(0, 200),
        };
      });
    },
    []
  );

  const handleInterceptBypass = useCallback(
    (_event: UrgeEventRecord, legacyEntry: UrgeLogEntry) => {
      setState((prev) => ({
        ...prev,
        today: {
          ...prev.today,
          urgesTotal: (prev.today.urgesTotal ?? 0) + 1,
        },
        urgeLogs: [legacyEntry, ...prev.urgeLogs].slice(0, 200),
      }));
    },
    []
  );

  const handleUpdateCircadian = useCallback((patch: Partial<CircadianPreferences>) => {
    setState((prev) => ({
      ...prev,
      circadian: {
        ...prev.circadian,
        ...patch,
      },
    }));
  }, []);

  const handleToggleMonkMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      circadian: {
        ...prev.circadian,
        monkModeActive: !prev.circadian.monkModeActive,
      },
    }));
  }, []);

  const handleCompleteFocusSession = useCallback((record: FocusSessionRecord) => {
    setState((prev) => applyFocusSessionToState(prev, record));
  }, []);

  const handleUpdateFocusResumeNote = useCallback((sessionId: string, note: string) => {
    setState((prev) => ({
      ...prev,
      focusSessions: updateFocusResumeNote(prev.focusSessions, sessionId, note),
    }));
  }, []);

  const handleToggleBookend = useCallback((which: 'morning' | 'evening') => {
    setState((prev) => toggleSacredBookend(prev, which));
  }, []);

  const handleSaveMorningRitual = useCallback(
    (payload: { priorities: MorningPriority[]; microSuckHabitId: string | null; availableHours: number }) => {
      setState((prev) => completeMorningRitual(prev, payload));
    },
    []
  );

  const handleAddShipLog = useCallback((summary: string, category: ShipLogCategory) => {
    setState((prev) => addShipLogEntry(prev, { summary, category }));
  }, []);

  const handleChangeConsumerMinutes = useCallback((minutes: number) => {
    setState((prev) => updateTodayConsumerMinutes(prev, minutes));
  }, []);

  const handleAddFailureResume = useCallback(
    (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => {
      setState((prev) => addFailureResumeEntry(prev, entry));
    },
    []
  );

  const handleCompleteShutdown = useCallback((tomorrowInbox: string) => {
    setState((prev) => completeShutdownRitual(prev, { tomorrowInbox }));
  }, []);

  const handleLogUrge = useCallback((entry: UrgeLogEntry) => {
    setState((prev) => ({
      ...prev,
      urgeLogs: [entry, ...prev.urgeLogs].slice(0, 200),
    }));
  }, []);

  const handleAddVoiceNote = useCallback((note: VoiceNoteMeta) => {
    setState((prev) => ({
      ...prev,
      voiceNotes: [note, ...prev.voiceNotes].slice(0, 200),
    }));
  }, []);

  const handleDeleteVoiceNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      voiceNotes: prev.voiceNotes.filter((n) => n.id !== id),
    }));
  }, []);

  const triggerAllClearedToast = useCallback(() => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setAllClearedToast({ key: Date.now() });
    toastTimerRef.current = window.setTimeout(() => {
      setAllClearedToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const resetInteractionSignals = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setAllClearedToast(null);
    setHabitTapSeqs({});
    setChallengeTapSeq(0);
    setScoreActionSeq(0);
    setFirstHabitPulseSeq(0);
  }, []);

  const handleOnboardingComplete = useCallback(
    (result: OnboardingResult, answers: OnboardingAnswers) => {
      const today = formatDateKey();
      setState((prev) => {
        // Re-running setup from Settings preserves Streak, Honor, Saves, Rating, History, and v2 records
        if (prev.onboarded) {
          return {
            ...prev,
            primaryBottleneck: result.primaryBottleneck,
            onboardingSource: result.source,
            onboardingAnswers: answers,
            assignedHabitIds: result.selectedHabitIds,
          };
        }

        // First-time onboarding sets up a fresh profile while preserving v2 preferences
        return {
          ...prev,
          version: 2,
          schemaVersion: 2,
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
        };
      });
      setIsRecalibrating(false);
      navigate({ tab: 'today', isHonor: false, isIntercept: false });
    },
    [navigate]
  );

  const handleToggleHabit = useCallback(
    (habitId: string) => {
      const prev = stateRef.current;
      const next = toggleMainHabit(prev, habitId);
      if (next === prev) return;

      const countActiveAndDone = (s: UserState) => {
        let activeCount = 0;
        let doneCount = 0;
        for (const id of s.assignedHabitIds) {
          const habit = habitMap.get(id);
          if (!habit) continue;
          const isDone = Object.prototype.hasOwnProperty.call(
            s.today.completedDeltas,
            habit.id
          );
          if (!isDone && isHabitLockedForToday(s, habit)) continue;
          activeCount++;
          if (isDone) doneCount++;
        }
        return { activeCount, doneCount };
      };

      const prevCounts = countActiveAndDone(prev);
      const nextCounts = countActiveAndDone(next);
      const justCompletedHabit = nextCounts.doneCount > prevCounts.doneCount;
      const justHitFirst = prevCounts.doneCount === 0 && nextCounts.doneCount === 1;
      const justClearedAll =
        nextCounts.activeCount > 0 &&
        prevCounts.doneCount < prevCounts.activeCount &&
        nextCounts.doneCount === nextCounts.activeCount;

      stateRef.current = next;
      setState(next);
      setHabitTapSeqs((cur) => ({
        ...cur,
        [habitId]: (cur[habitId] ?? 0) + 1,
      }));
      setScoreActionSeq((s) => s + 1);

      if (justHitFirst) {
        setFirstHabitPulseSeq((s) => s + 1);
      }

      if (justClearedAll && justCompletedHabit) {
        triggerAllClearedToast();
        hapticAllCleared();
      } else {
        hapticHabitToggle();
      }
    },
    [habitMap, triggerAllClearedToast]
  );

  const handleRollChallenge = useCallback(() => {
    setState((prev) => rollRandomChallenge(prev));
    setChallengeTapSeq(0);
  }, []);

  const handleToggleChallenge = useCallback(() => {
    const prev = stateRef.current;
    const next = toggleRandomChallenge(prev);
    if (next === prev) return;

    stateRef.current = next;
    setState(next);
    setChallengeTapSeq((s) => s + 1);
    setScoreActionSeq((s) => s + 1);
    hapticHabitToggle();
  }, []);

  const handleOpenManageHabits = useCallback(() => {
    handleSelectTab('progress');
  }, [handleSelectTab]);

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

  const handleSimulateRollover = useCallback(
    (days: number = 1) => {
      resetInteractionSignals();
      setState((prev) => {
        let next = prev;
        for (let i = 0; i < days; i++) {
          next = processDayRollover(next);
        }
        return next;
      });
    },
    [resetInteractionSignals]
  );

  const handleResetAll = useCallback(() => {
    clearUserState();
    void clearAllVoiceBlobs();
    const fresh = createFreshState(DEFAULT_HABITS_CATALOG, formatDateKey());
    resetInteractionSignals();
    setState(fresh);
    setPreviewHonor(null);
    setIsRecalibrating(false);
    navigate({ tab: 'today', isHonor: false, isIntercept: false }, true);
  }, [navigate, resetInteractionSignals]);

  const handleImportState = useCallback(
    (next: UserState) => {
      resetInteractionSignals();
      setState(next);
      navigate({ tab: 'today', isHonor: false, isIntercept: false });
    },
    [navigate, resetInteractionSignals]
  );

  const handleRerunOnboarding = useCallback(() => {
    setIsRecalibrating(true);
  }, []);

  const handleCancelOnboarding = useCallback(() => {
    setIsRecalibrating(false);
  }, []);

  // Direct `/intercept` deep-link stays accessible even before onboarding finishes
  if (route.isIntercept) {
    return (
      <div className={`min-h-[100dvh] obsidian-canvas text-[var(--ink)] ${isMonkActive ? 'monk-desaturate' : ''}`}>
        <div className="obsidian-grain" aria-hidden="true" />
        <InterceptView
          onUrgeSurfed={handleInterceptUrgeSurfed}
          onRecordSlip={handleInterceptRecordSlip}
          onLogBypass={handleInterceptBypass}
          onOpenVoice={() => handleSelectTab('voice')}
          onOpenFocus={() => handleSelectTab('focus')}
          onReturnToday={() => handleSelectTab('today')}
        />
      </div>
    );
  }

  if (!state.onboarded || isRecalibrating) {
    return (
      <div className={isMonkActive ? 'monk-desaturate' : ''}>
        <OnboardingView
          catalog={state.catalog}
          initialAnswers={state.onboardingAnswers}
          isRerun={state.onboarded}
          existingRating={state.elo}
          simulatedHour={state.simulatedHour}
          canCancel={state.onboarded}
          onCancel={handleCancelOnboarding}
          onComplete={handleOnboardingComplete}
        />
      </div>
    );
  }

  const displayedHonor = previewHonor ?? state.honor;
  const localHour = state.simulatedHour ?? new Date().getHours();

  let activeHabitCount = 0;
  let doneHabitCount = 0;
  for (const id of state.assignedHabitIds) {
    const habit = habitMap.get(id);
    if (!habit) continue;
    const isDone = Object.prototype.hasOwnProperty.call(
      state.today.completedDeltas,
      habit.id
    );
    if (!isDone && isHabitLockedForToday(state, habit)) continue;
    activeHabitCount++;
    if (isDone) doneHabitCount++;
  }
  const ambientMode =
    activeHabitCount > 0 && doneHabitCount >= activeHabitCount
      ? 'complete'
      : localHour < 12
      ? 'morning'
      : localHour < 18
      ? 'midday'
      : 'evening';

  if (route.isHonor) {
    return (
      <div
        data-ambient={ambientMode}
        className={`obsidian-canvas min-h-[100dvh] ${isMonkActive ? 'monk-desaturate' : ''}`}
      >
        <div className="obsidian-grain" aria-hidden="true" />
        <HonorScoreView
          score={displayedHonor}
          isPreviewing={previewHonor !== null}
          onBack={() => handleSelectTab('profile')}
          onResetPreview={() => setPreviewHonor(null)}
        />
      </div>
    );
  }

  return (
    <div
      data-ambient={ambientMode}
      className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col md:pl-[224px]"
    >
      <div className="obsidian-grain" aria-hidden="true" />

      <Navigation
        activeTab={route.tab}
        activeDate={state.today.date}
        localHour={localHour}
        phaseInfo={phaseInfo}
        monkModeActive={isMonkActive}
        onSelectTab={handleSelectTab}
        onToggleMonkMode={handleToggleMonkMode}
      />

      {/* Single reusable All-Tasks-Cleared 3D swing-down toast */}
      {allClearedToast && (
        <div
          key={allClearedToast.key}
          role="status"
          aria-live="polite"
          data-testid="all-cleared-toast"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
          className="fixed left-1/2 md:left-[calc(50%+112px)] z-40 pointer-events-none animate-toast-3d px-4 py-2 rounded-full border border-[var(--sage-border)] bg-[var(--surface)] text-[var(--sage)] text-[13px] font-semibold shadow-[var(--shadow-card)] whitespace-nowrap"
        >
          Goal met — live offline.
        </div>
      )}

      <main
        className={`relative z-[1] isolate flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 pt-4 pb-28 md:py-7 ${
          isMonkActive ? 'monk-desaturate' : ''
        }`}
      >
        {route.tab === 'today' && (
          <TodayView
            state={state}
            habitMap={habitMap}
            localHour={localHour}
            habitTapSeqs={habitTapSeqs}
            challengeTapSeq={challengeTapSeq}
            scoreActionSeq={scoreActionSeq}
            firstHabitPulseSeq={firstHabitPulseSeq}
            onToggleHabit={handleToggleHabit}
            onRollChallenge={handleRollChallenge}
            onToggleChallenge={handleToggleChallenge}
            onOpenManageHabits={handleOpenManageHabits}
            onLaunchFocus={() => handleSelectTab('focus')}
            onOpenIntercept={handleOpenInterceptor}
            onToggleBookend={handleToggleBookend}
            onSaveMorningRitual={handleSaveMorningRitual}
            onAddShipLog={handleAddShipLog}
            onChangeConsumerMinutes={handleChangeConsumerMinutes}
            onAddFailureResume={handleAddFailureResume}
            onCompleteShutdown={handleCompleteShutdown}
          />
        )}

        {route.tab === 'focus' && (
          <FocusView
            sessions={state.focusSessions}
            onCompleteSession={handleCompleteFocusSession}
            onUpdateResumeNote={handleUpdateFocusResumeNote}
          />
        )}

        {route.tab === 'sos' && (
          <UrgeSosView
            logs={state.urgeLogs}
            initialTrigger={sosInitialTrigger}
            onLogUrge={handleLogUrge}
            onGoToFocus={() => handleSelectTab('focus')}
            onOpenInterceptor={handleOpenInterceptor}
          />
        )}

        {route.tab === 'voice' && (
          <VoiceJournalView
            notes={state.voiceNotes}
            onAddNote={handleAddVoiceNote}
            onDeleteNote={handleDeleteVoiceNote}
          />
        )}

        {route.tab === 'progress' && (
          <ProgressView
            state={state}
            habitMap={habitMap}
            onSwapHabit={handleSwapHabit}
            onAddHabit={handleAddHabit}
            onRemoveHabit={handleRemoveHabit}
          />
        )}

        {route.tab === 'profile' && (
          <ProfileView
            state={state}
            displayedHonor={displayedHonor}
            isPreviewingHonor={previewHonor !== null}
            phaseInfo={phaseInfo}
            onOpenHonorPage={() => navigate({ tab: 'profile', isHonor: true, isIntercept: false })}
            onEditPlan={handleOpenManageHabits}
          />
        )}

        {route.tab === 'settings' && (
          <SettingsView
            state={state}
            phaseInfo={phaseInfo}
            previewHonor={previewHonor}
            onChangePreviewHonor={setPreviewHonor}
            onUpdateCircadian={handleUpdateCircadian}
            onToggleMonkMode={handleToggleMonkMode}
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
