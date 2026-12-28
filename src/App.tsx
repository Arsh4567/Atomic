import { syncPublicProfile } from './services/socialService';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloatingFocusBar } from './components/FloatingFocusBar';
import { Navigation, type AppTab } from './components/Navigation';
import { TodayView } from './components/TodayView';
const AiAssistantDrawer = lazy(() =>
  import('./components/AiAssistantDrawer').then((m) => ({ default: m.AiAssistantDrawer }))
);
const FocusView = lazy(() =>
  import('./components/FocusView').then((m) => ({ default: m.FocusView }))
);
const GuardrailsView = lazy(() =>
  import('./components/GuardrailsView').then((m) => ({ default: m.GuardrailsView }))
);
const MissionsView = lazy(() =>
  import('./components/MissionsView').then((m) => ({ default: m.MissionsView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const SystemsView = lazy(() =>
  import('./components/SystemsView').then((m) => ({ default: m.SystemsView }))
);
import { AuthModal } from './components/auth/AuthModal';
import { CelebrationBurst } from './components/ui/CelebrationBurst';
import { ViewErrorBoundary } from './components/ui/ViewErrorBoundary';

const AuthLandingView = lazy(() =>
  import('./components/AuthLandingView').then((m) => ({ default: m.AuthLandingView }))
);
const DeepCalibrationModal = lazy(() =>
  import('./components/onboarding/DeepCalibrationModal').then((m) => ({
    default: m.DeepCalibrationModal,
  }))
);
const EloLedgerModal = lazy(() =>
  import('./components/EloLedgerModal').then((m) => ({ default: m.EloLedgerModal }))
);
const HonorScoreView = lazy(() =>
  import('./components/HonorScoreView').then((m) => ({ default: m.HonorScoreView }))
);
const InterceptView = lazy(() =>
  import('./components/InterceptView').then((m) => ({ default: m.InterceptView }))
);
const OnboardingView = lazy(() =>
  import('./components/OnboardingView').then((m) => ({ default: m.OnboardingView }))
);
const ProgressView = lazy(() =>
  import('./components/ProgressView').then((m) => ({ default: m.ProgressView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const UrgeSosView = lazy(() =>
  import('./components/UrgeSosView').then((m) => ({ default: m.UrgeSosView }))
);
const VoiceJournalView = lazy(() =>
  import('./components/VoiceJournalView').then((m) => ({ default: m.VoiceJournalView }))
);

function ViewFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="py-16 flex items-center justify-center text-[13px] text-[var(--ink-muted)]"
    >
      Loading…
    </div>
  );
}
import { DEFAULT_HABITS_CATALOG } from './data/habitsCatalog';
import {
  addAssignedHabit,
  createAutostartDemoState,
  createFreshState,
  formatDateKey,
  MAX_ACTIVE_HABITS,
  recordMicroSuckResistance,
  recordSlipEvent,
  setInnMode,
  STARTING_FREEZES,
  STARTING_HONOR,
} from './engine/eloEngine';
import {
  applyUnifiedDailyRollover,
  awardFocusEloV3,
  awardUrgeEloV3,
  catchUpMissedDaysV3,
  completeHabitV3,
  getScheduledHabitsForToday,
  levelUpHabitV3,
  removeAssignedHabitV3,
  reorderAssignedHabit,
  swapAssignedHabitV3,
  undoHabitV3,
  updateHabitCounterV3,
  updateHabitDefinition,
} from './engine/eloEngineV3';
import {
  awardSessionRewards,
  awardUrgeSurfedRewards,
  claimMissionReward,
  getProgression,
  purchaseCoinShopItem,
  purchaseProfileCosmetic,
} from './engine/missionsEngine';
import { useAuth } from './hooks/useAuth';
import { useCircadianTheme } from './hooks/useCircadianTheme';
import { useFocusTimer } from './hooks/useFocusTimer';
import { applyFocusSessionToState, updateFocusResumeNote } from './services/focusService';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, GUEST_MAX_WRITTEN_NOTES } from './services/permissions';
import { checkAndFireSmartReminders, ensureServiceWorker, updateAppIconBadge } from './services/reminders';
import { addFailureResumeEntry } from './services/ritualService';
import { clearUserState, loadUserState, saveUserState } from './services/storage';
import {
  clearSyncCache,
  deleteVoiceAudioFromSupabase,
  loadStateFromSupabase,
  pushStateToSupabase,
} from './services/supabaseSync';
import {
  appendUrgeEvent,
  createUrgeEvent,
  loadUrgeEvents,
  toLegacyUrgeLogEntry,
} from './services/urgeService';
import { clearAllVoiceBlobs } from './services/voiceDb';
import type {
  AkrasiaState,
  CircadianPreferences,
  FocusSessionRecord,
  Habit,
  ProfileCustomization,
  InnModeState,
  LimbicFriction,
  OnboardingAnswers,
  OnboardingMeta,
  OnboardingResult,
  SlipEventType,
  SyncStatus,
  SystemMeta,
  UrgeEventOutcome,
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
  isWelcome?: boolean;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'today',
  'systems',
  'focus',
  'sos',
  'voice',
  'progress',
  'guardrails',
  'missions',
  'profile',
  'settings',
]);

function resolveRouteFromLocation(): ResolvedRoute {
  if (typeof window === 'undefined') {
    return { tab: 'today', isHonor: false, isIntercept: false, isWelcome: false };
  }
  const params = new URLSearchParams(window.location.search);
  const hashClean = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
  const segment = hashClean || pathClean;

  if (segment === 'welcome' || segment === 'landing' || params.get('landing') === '1') {
    return { tab: 'today', isHonor: false, isIntercept: false, isWelcome: true };
  }
  if (segment === 'intercept') {
    return { tab: 'sos', isHonor: false, isIntercept: true };
  }
  if (segment === 'honor') {
    return { tab: 'profile', isHonor: true, isIntercept: false };
  }
  if (segment === 'rewire' || segment === 'urge' || segment === 'urge-sos') {
    return { tab: 'sos', isHonor: false, isIntercept: false };
  }
  if (VALID_TABS.has(segment)) {
    return { tab: segment as AppTab, isHonor: false, isIntercept: false };
  }
  return { tab: 'today', isHonor: false, isIntercept: false };
}

function getPathForRoute(route: ResolvedRoute): string {
  if (route.isWelcome) return '/welcome';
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
  const auth = useAuth();
  const [state, setState] = useState<UserState>(getInitialState);
  const [route, setRoute] = useState<ResolvedRoute>(resolveRouteFromLocation);
  const [sosInitialTrigger, setSosInitialTrigger] = useState<string>('');
  const [previewHonor, setPreviewHonor] = useState<number | null>(null);
  const [isRecalibrating, setIsRecalibrating] = useState(false);
  const [deepCalOpen, setDeepCalOpen] = useState(false);
  const [eloLedgerOpen, setEloLedgerOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [rewardToast, setRewardToast] = useState<{ key: number; text: string } | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [celebrationSeq, setCelebrationSeq] = useState(0);
  const triggerCelebration = useCallback(() => setCelebrationSeq((n) => n + 1), []);
  const [allClearedToast, setAllClearedToast] = useState<{ key: number } | null>(null);

  // Register PWA Service Worker on boot for offline shell, shortcuts, and alerts
  useEffect(() => {
    void ensureServiceWorker();
  }, []);

  // Smart dual-slot reminder checks (Morning + Evening Streak-Saver) & Home Screen Badge
  useEffect(() => {
    const runCheck = () => {
      const doneToday = new Set(Object.keys(state.today.completedDeltas));
      const scheduled = getScheduledHabitsForToday(state);
      const pendingCount = scheduled.filter((h) => !doneToday.has(h.id)).length;
      void updateAppIconBadge(pendingCount);
      void checkAndFireSmartReminders(pendingCount, state.streak, state.today.date);
    };
    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    return () => window.clearInterval(timer);
  }, [state]);

  const toastTimerRef = useRef<number | null>(null);
  const rewardTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);
  const stateRef = useRef<UserState>(state);
  stateRef.current = state;

  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  // Live midnight rollover when PWA stays open across days
  useEffect(() => {
    const checkDateRollover = () => {
      const currentKey = formatDateKey();
      if (stateRef.current.today.date !== currentKey) {
        setState((prev) => {
          if (prev.today.date === currentKey) return prev;
          return catchUpMissedDaysV3(prev, currentKey);
        });
      }
    };
    const intervalId = window.setInterval(checkDateRollover, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkDateRollover();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const phaseInfo = useCircadianTheme(state.circadian, state.simulatedHour, state.today.date);
  const isMonkActive = phaseInfo.resolvedTheme === 'monk';
  const progression = useMemo(() => getProgression(state.progression ? state : { ...state, progression: undefined }), [state.progression]);

  // Hydrate authenticated user state from Supabase once per signed-in user id.
  // First-time Google logins migrate local state cleanly to Supabase.
  useEffect(() => {
    const u = auth.user;
    if (!u) {
      hydratedUserIdRef.current = null;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      setSyncStatus('guest');
      setSyncError(null);
      return;
    }

    if (hydratedUserIdRef.current === u.id) return;
    let cancelled = false;
    setSyncStatus('syncing');
    setSyncError(null);

    void (async () => {
      const today = formatDateKey();
      const loaded = await loadStateFromSupabase(u.id, today);
      if (cancelled) return;
      if (loaded.error) {
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        setSyncStatus(offline ? 'offline' : 'error');
        setSyncError(loaded.error);
        return;
      }
      if (loaded.state) {
        stateRef.current = loaded.state;
        setState(loaded.state);
        hydratedUserIdRef.current = u.id;
        setSyncStatus('synced');
        setSyncError(null);
      } else {
        // Brand-new Supabase account: upload current local progress cleanly
        const push = await pushStateToSupabase(u, stateRef.current, true);
        if (cancelled) return;
        hydratedUserIdRef.current = u.id;
        if (push.ok) {
          setSyncStatus('synced');
          setSyncError(null);
        } else {
          const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          setSyncStatus(offline ? 'offline' : 'error');
          setSyncError(push.error);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [auth.user]);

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

  // Persist compact user state locally outside render, and debounce Supabase sync for members
  useEffect(() => {
    saveUserState(state);
    const u = auth.user;
    if (!u || auth.role !== 'member' || hydratedUserIdRef.current !== u.id) return;

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline');
        setSyncError('Offline — changes are saved locally and will sync when back online.');
        return;
      }
      setSyncStatus('syncing');
      void pushStateToSupabase(u, stateRef.current).then((res) => {
        if (hydratedUserIdRef.current !== u.id) return;
        if (res.ok) {
          setSyncStatus('synced');
          setSyncError(null);
        } else {
          setSyncStatus('error');
          setSyncError(res.error);
        }
      });
    }, 600);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [state, auth.user, auth.role]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const titleMap: Record<AppTab, string> = {
      today: 'Today',
      systems: 'Systems',
      focus: 'Focus',
      sos: 'Rewire',
      voice: 'Voice Journal',
      progress: 'Edit Habits',
      guardrails: 'Guardrails',
      missions: 'Missions',
      profile: 'Profile',
      settings: 'Settings',
    };
    const label = route.isIntercept
      ? 'Rewire'
      : route.isHonor
      ? 'Consistency'
      : titleMap[route.tab] ?? 'Today';
    document.title = `${label} · EloHabit`;
  }, [route.tab, route.isHonor, route.isIntercept]);

  const handleSyncNow = useCallback(async () => {
    const u = auth.user;
    if (!u) return;
    setSyncStatus('syncing');
    setSyncError(null);
    if (hydratedUserIdRef.current !== u.id) {
      const loaded = await loadStateFromSupabase(u.id, formatDateKey());
      if (loaded.error) {
        setSyncStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
        setSyncError(loaded.error);
        return;
      }
      if (loaded.state) {
        stateRef.current = loaded.state;
        setState(loaded.state);
        hydratedUserIdRef.current = u.id;
        setSyncStatus('synced');
        return;
      }
      hydratedUserIdRef.current = u.id;
    }
    const res = await pushStateToSupabase(u, stateRef.current, true);
    if (res.ok) {
      setSyncStatus('synced');
      setSyncError(null);
    } else {
      setSyncStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
      setSyncError(res.error);
    }
  }, [auth.user]);

  const handleSignOut = useCallback(async () => {
    hydratedUserIdRef.current = null;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    clearSyncCache();
    await auth.signOut();
  }, [auth]);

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
    (_event: UrgeEventRecord, legacyEntry: UrgeLogEntry, eloCredited: boolean) => {
      setState((prev) => {
        const base: UserState = {
          ...prev,
          today: {
            ...prev.today,
            urgesSurfed: (prev.today.urgesSurfed ?? 0) + 1,
            urgesTotal: (prev.today.urgesTotal ?? 0) + 1,
          },
          urgeLogs: [legacyEntry, ...prev.urgeLogs].slice(0, 300),
        };
        return eloCredited ? awardUrgeEloV3(base, legacyEntry.trigger).state : base;
      });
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
          urgeLogs: [legacyEntry, ...afterSlip.urgeLogs].slice(0, 300),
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
        urgeLogs: [legacyEntry, ...prev.urgeLogs].slice(0, 300),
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
    setState((prev) => {
      const isCurrentlyMonk =
        prev.circadian.monkModeActive || prev.circadian.themePreference === 'monk';
      const nextMonk = !isCurrentlyMonk;
      return {
        ...prev,
        circadian: {
          ...prev.circadian,
          monkModeActive: nextMonk,
          themePreference:
            !nextMonk && prev.circadian.themePreference === 'monk'
              ? 'auto'
              : prev.circadian.themePreference,
        },
      };
    });
  }, []);

  const triggerRewardToast = useCallback((text: string) => {
    if (rewardTimerRef.current !== null) window.clearTimeout(rewardTimerRef.current);
    setRewardToast({ key: Date.now(), text });
    rewardTimerRef.current = window.setTimeout(() => {
      setRewardToast(null);
      rewardTimerRef.current = null;
    }, 3000);
  }, []);

  const handleCompleteFocusSession = useCallback(
    (record: FocusSessionRecord) => {
      const afterFocus = applyFocusSessionToState(stateRef.current, record);
      let next = afterFocus;
      let focusEloGain = 0;
      if (record.status === 'completed') {
        const eloRes = awardFocusEloV3(afterFocus, record.durationMinutes, record.intention);
        focusEloGain = eloRes.eloGain;
        next = eloRes.state;
      }
      stateRef.current = next;
      setState(next);
      if (record.status === 'completed') {
        const eloSuffix = focusEloGain > 0 ? ` · +${focusEloGain} Elo` : '';
        triggerRewardToast(`Focus complete! +${record.durationMinutes} min${eloSuffix}`);
      }
    },
    [triggerRewardToast]
  );

  const focusTimer = useFocusTimer(handleCompleteFocusSession);

  const handleUpdateFocusResumeNote = useCallback((sessionId: string, note: string) => {
    setState((prev) => ({
      ...prev,
      focusSessions: updateFocusResumeNote(prev.focusSessions, sessionId, note),
    }));
  }, []);

  const handleAddFailureResume = useCallback(
    (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => {
      setState((prev) => addFailureResumeEntry(prev, entry));
    },
    []
  );

  const handleLogUrge = useCallback((entry: UrgeLogEntry) => {
    const existingEvents = loadUrgeEvents();
    const mappedOutcome: UrgeEventOutcome =
      entry.eventOutcome ??
      (entry.outcome === 'surfed'
        ? 'surfed'
        : entry.outcome === 'slipped'
        ? 'honest_slip_only'
        : 'bypassed');
    const event = createUrgeEvent({
      targetApp: entry.targetApp ?? 'Rewire',
      source: 'sos',
      emotionTrigger: entry.trigger,
      interventionType: entry.interventionType ?? 'physiological_sigh',
      waitSeconds: entry.durationSeconds,
      outcome: mappedOutcome,
      positiveCargoAction: entry.positiveCargoAction,
      note: entry.note,
      existingEvents,
    });
    appendUrgeEvent(event);
    const legacy = toLegacyUrgeLogEntry(event);
    const prev = stateRef.current;
    const updated: UserState = {
      ...prev,
      today: {
        ...prev.today,
        urgesSurfed:
          (prev.today.urgesSurfed ?? 0) + (mappedOutcome === 'surfed' ? 1 : 0),
        urgesTotal: (prev.today.urgesTotal ?? 0) + 1,
      },
      urgeLogs: [legacy, ...prev.urgeLogs].slice(0, 300),
    };
    let next = updated;
    let urgeEloGain = 0;
    if (mappedOutcome === 'surfed') {
      const withElo = awardUrgeEloV3(updated, entry.trigger);
      urgeEloGain = withElo.eloGain;
      next = awardUrgeSurfedRewards(withElo.state).state;
    }
    stateRef.current = next;
    setState(next);
    if (mappedOutcome === 'surfed') {
      const eloPart = urgeEloGain > 0 ? `+${urgeEloGain} Elo · ` : '';
      triggerRewardToast(`Urge beaten! ${eloPart}+10 XP · +5 Coins`);
      triggerCelebration();
      hapticAllCleared();
    }
  }, [triggerRewardToast, triggerCelebration]);

  const handleUpdateAkrasia = useCallback(
    (next: AkrasiaState) => {
      if (!canAccess(auth.role, 'akrasia_rules')) return;
      setState((prev) => ({ ...prev, akrasia: next }));
    },
    [auth.role]
  );

  const handleUpdateInnMode = useCallback(
    (next: InnModeState) => {
      if (!canAccess(auth.role, 'inn_mode')) return;
      setState((prev) => setInnMode(prev, next));
    },
    [auth.role]
  );

  const handleRateMicroSuck = useCallback((habitId: string, resistance: LimbicFriction) => {
    setState((prev) => recordMicroSuckResistance(prev, habitId, resistance));
  }, []);

  const handleApplyDeepCalibration = useCallback(
    (payload: {
      wakeTime: string;
      bedTime: string;
      meta: OnboardingMeta;
      recommendedHabitIds: string[];
    }) => {
      setState((prev) => {
        const next: UserState = {
          ...prev,
          circadian: {
            ...prev.circadian,
            wakeTime: payload.wakeTime,
            bedTime: payload.bedTime,
          },
          onboardingMeta: {
            ...(prev.onboardingMeta ?? {}),
            ...payload.meta,
          },
        };
        if (canAccess(auth.role, 'full_plan_edit') && payload.recommendedHabitIds.length >= 3) {
          const validIds = new Set(prev.catalog.map((h) => h.id));
          const safeIds = Array.from(
            new Set(payload.recommendedHabitIds.filter((id) => validIds.has(id)))
          ).slice(0, MAX_ACTIVE_HABITS);
          if (safeIds.length >= 3) {
            const safeSet = new Set(safeIds);
            const nextDeltas = { ...prev.today.completedDeltas };
            let refund = 0;
            for (const [hid, delta] of Object.entries(nextDeltas)) {
              if (!safeSet.has(hid)) {
                refund += delta;
                delete nextDeltas[hid];
              }
            }
            next.assignedHabitIds = safeIds;
            next.elo = Math.max(400, Math.round((prev.elo - refund) * 100) / 100);
            next.today = { ...prev.today, completedDeltas: nextDeltas };
          }
        }
        return next;
      });
    },
    [auth.role]
  );

  const handleApplyHabitPack = useCallback(
    (habitIds: string[]) => {
      const maxAllowed = canAccess(auth.role, 'full_plan_edit')
        ? MAX_ACTIVE_HABITS
        : GUEST_MAX_ACTIVE_HABITS;
      const validIds = new Set(stateRef.current.catalog.map((h) => h.id));
      const resolvedIds = Array.from(new Set(habitIds.filter((id) => validIds.has(id)))).slice(
        0,
        maxAllowed
      );
      if (resolvedIds.length < 3) return;

      setState((prev) => {
        const prevValidIds = new Set(prev.catalog.map((h) => h.id));
        const nextIds = Array.from(new Set(habitIds.filter((id) => prevValidIds.has(id)))).slice(
          0,
          maxAllowed
        );
        if (nextIds.length < 3) return prev;
        const nextSet = new Set(nextIds);
        const nextDeltas = { ...prev.today.completedDeltas };
        let refund = 0;
        for (const [hid, delta] of Object.entries(nextDeltas)) {
          if (!nextSet.has(hid)) {
            refund += delta;
            delete nextDeltas[hid];
          }
        }
        return {
          ...prev,
          elo: Math.max(400, Math.round((prev.elo - refund) * 100) / 100),
          assignedHabitIds: nextIds,
          today: {
            ...prev.today,
            completedDeltas: nextDeltas,
          },
        };
      });
      triggerRewardToast(`Starter Pack loaded (${resolvedIds.length} habits)`);
    },
    [auth.role, triggerRewardToast]
  );

  const handleAddVoiceNote = useCallback(
    (note: VoiceNoteMeta) => {
      setState((prev) => {
        if (!canAccess(auth.role, 'voice_recording')) {
          if (note.hasAudio || prev.voiceNotes.length >= GUEST_MAX_WRITTEN_NOTES) {
            return prev;
          }
        }
        return {
          ...prev,
          voiceNotes: [note, ...prev.voiceNotes].slice(0, 200),
        };
      });
    },
    [auth.role]
  );

  const handleDeleteVoiceNote = useCallback((id: string) => {
    const existing = stateRef.current.voiceNotes.find((n) => n.id === id);
    if (existing?.storagePath) {
      void deleteVoiceAudioFromSupabase(existing.storagePath).catch(() => {
        // Ignore remote deletion error while cleaning local note
      });
    }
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
    if (rewardTimerRef.current !== null) {
      window.clearTimeout(rewardTimerRef.current);
      rewardTimerRef.current = null;
    }
    setAllClearedToast(null);
    setRewardToast(null);
  }, []);

  const handleOnboardingComplete = useCallback(
    (result: OnboardingResult, answers: OnboardingAnswers) => {
      const today = formatDateKey();
      setState((prev) => {
        // Re-running setup from Settings preserves Streak, Honor, Saves, Rating, History, and v2 records
        // while reversing today's completed deltas for any unassigned habits to prevent phantom Elo.
        if (prev.onboarded) {
          const nextAssignedSet = new Set(result.selectedHabitIds);
          const nextDeltas = { ...prev.today.completedDeltas };
          let refund = 0;
          for (const [habitId, delta] of Object.entries(nextDeltas)) {
            if (!nextAssignedSet.has(habitId)) {
              refund += delta;
              delete nextDeltas[habitId];
            }
          }
          return {
            ...prev,
            elo: Math.max(400, Math.round((prev.elo - refund) * 100) / 100),
            primaryBottleneck: result.primaryBottleneck,
            onboardingSource: result.source,
            onboardingAnswers: answers,
            assignedHabitIds: result.selectedHabitIds,
            today: {
              ...prev.today,
              completedDeltas: nextDeltas,
            },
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

  const handleCompleteHabitSession = useCallback(
    (habitId: string, _durationSeconds: number) => {
      const prev = stateRef.current;
      const completed = completeHabitV3(prev, habitId);
      if (!completed.newlyCompleted) return;

      const habitName = habitMap.get(habitId)?.name ?? 'habit';
      const alreadyRewarded = (prev.today.rewardedHabitIds ?? []).includes(habitId);
      const rewarded = alreadyRewarded
        ? { state: completed.state, xpEarned: 0, coinsEarned: 0, consistencyBonus: false }
        : awardSessionRewards(completed.state, habitName);
      const next: UserState = alreadyRewarded
        ? rewarded.state
        : {
            ...rewarded.state,
            today: {
              ...rewarded.state.today,
              rewardedHabitIds: [...(rewarded.state.today.rewardedHabitIds ?? []), habitId],
            },
          };

      const prevScheduled = getScheduledHabitsForToday(prev, habitMap);
      const nextScheduled = getScheduledHabitsForToday(next, habitMap);
      const prevDone = prevScheduled.filter((h) =>
        Object.prototype.hasOwnProperty.call(prev.today.completedDeltas, h.id)
      ).length;
      const nextDone = nextScheduled.filter((h) =>
        Object.prototype.hasOwnProperty.call(next.today.completedDeltas, h.id)
      ).length;
      const justClearedAll =
        nextScheduled.length > 0 &&
        prevDone < nextScheduled.length &&
        nextDone >= nextScheduled.length;

      stateRef.current = next;
      setState(next);

      const eloText = completed.eloGain > 0 ? `+${completed.eloGain} Elo` : 'Habit logged';
      const xpCoinsPart =
        rewarded.xpEarned > 0 || rewarded.coinsEarned > 0
          ? ` · +${rewarded.xpEarned} XP · +${rewarded.coinsEarned} Coins`
          : '';
      const bonusNote = rewarded.consistencyBonus ? ' · Consistency bonus!' : '';
      triggerRewardToast(`${eloText}${xpCoinsPart}${bonusNote}`);

      if (justClearedAll) {
        triggerAllClearedToast();
        triggerCelebration();
        hapticAllCleared();
      } else {
        if (rewarded.consistencyBonus) {
          triggerCelebration();
        }
        hapticHabitToggle();
      }
    },
    [habitMap, triggerAllClearedToast, triggerRewardToast, triggerCelebration]
  );

  const handleUndoHabit = useCallback(
    (habitId: string) => {
      const prev = stateRef.current;
      const res = undoHabitV3(prev, habitId);
      if (!res.undone) return;
      stateRef.current = res.state;
      setState(res.state);
      const reversedText = res.eloReversed > 0 ? ` (-${res.eloReversed} Elo)` : '';
      triggerRewardToast(`Habit undone${reversedText}`);
      hapticHabitToggle();
    },
    [triggerRewardToast]
  );

  const handleUpdateHabitCounter = useCallback(
    (habitId: string, delta: number) => {
      const prev = stateRef.current;
      const res = updateHabitCounterV3(prev, habitId, delta);
      let next = res.state;

      if (res.newlyCompleted) {
        const habitName = habitMap.get(habitId)?.name ?? 'habit';
        const alreadyRewarded = (prev.today.rewardedHabitIds ?? []).includes(habitId);
        const rewarded = alreadyRewarded
          ? { state: next, xpEarned: 0, coinsEarned: 0 }
          : awardSessionRewards(next, habitName);
        next = alreadyRewarded
          ? rewarded.state
          : {
              ...rewarded.state,
              today: {
                ...rewarded.state.today,
                rewardedHabitIds: [...(rewarded.state.today.rewardedHabitIds ?? []), habitId],
              },
            };
        const eloText = res.eloGain > 0 ? `+${res.eloGain} Elo` : 'Target reached';
        const xpCoinsPart =
          rewarded.xpEarned > 0 || rewarded.coinsEarned > 0
            ? ` · +${rewarded.xpEarned} XP · +${rewarded.coinsEarned} Coins`
            : '';
        triggerRewardToast(`${eloText}${xpCoinsPart}`);

        const nextScheduled = getScheduledHabitsForToday(next, habitMap);
        const nextDone = nextScheduled.filter((h) =>
          Object.prototype.hasOwnProperty.call(next.today.completedDeltas, h.id)
        ).length;
        if (nextScheduled.length > 0 && nextDone >= nextScheduled.length) {
          triggerAllClearedToast();
          triggerCelebration();
          hapticAllCleared();
        } else {
          hapticHabitToggle();
        }
      } else {
        hapticHabitToggle();
      }

      stateRef.current = next;
      setState(next);
    },
    [habitMap, triggerAllClearedToast, triggerRewardToast, triggerCelebration]
  );

  const handleLevelUpHabit = useCallback(
    (habitId: string) => {
      const prev = stateRef.current;
      const next = levelUpHabitV3(prev, habitId);
      if (next === prev) return;
      stateRef.current = next;
      setState(next);
      const upgraded = next.catalog.find((h) => h.id === habitId);
      triggerRewardToast(
        upgraded
          ? `${upgraded.name} leveled up to ${upgraded.tierLabel} (${upgraded.habitElo} Elo)!`
          : 'Habit leveled up!'
      );
      triggerCelebration();
      hapticAllCleared();
    },
    [triggerRewardToast, triggerCelebration]
  );

  const handleReorderHabit = useCallback((habitId: string, direction: 'up' | 'down') => {
    setState((prev) => reorderAssignedHabit(prev, habitId, direction));
  }, []);

  const handleUpdateHabitDefinition = useCallback(
    (
      habitId: string,
      patch: Partial<
        Pick<
          Habit,
          | 'name'
          | 'actionSpec'
          | 'pillar'
          | 'tier'
          | 'tierLabel'
          | 'habitElo'
          | 'timeWindow'
          | 'timeNeeded'
          | 'durationSeconds'
          | 'trackingMode'
          | 'targetCount'
          | 'targetUnit'
          | 'scheduleDays'
        >
      >
    ) => {
      setState((prev) => updateHabitDefinition(prev, habitId, patch));
      triggerRewardToast('Habit updated');
    },
    [triggerRewardToast]
  );

  const handleImportSystem = useCallback(
    (habits: Habit[], meta?: SystemMeta) => {
      setState((prev) => {
        const assignedHabitIds = habits.slice(0, MAX_ACTIVE_HABITS).map((h) => h.id);
        return {
          ...prev,
          catalog: habits,
          assignedHabitIds,
          systemMeta: meta ?? {
            id: `sys_${Date.now().toString(36)}`,
            name: 'Imported System',
            description: `${habits.length} protocols loaded.`,
            source: 'imported',
            loadedAt: new Date().toISOString(),
          },
          today: {
            ...prev.today,
            completedDeltas: {},
          },
        };
      });
      triggerRewardToast(`Loaded ${habits.length} System protocol${habits.length === 1 ? '' : 's'}`);
    },
    [triggerRewardToast]
  );

  const handleAddCustomHabit = useCallback(
    (habit: Habit) => {
      const maxAllowed = canAccess(auth.role, 'full_plan_edit')
        ? MAX_ACTIVE_HABITS
        : GUEST_MAX_ACTIVE_HABITS;
      const fitsToday = stateRef.current.assignedHabitIds.length < maxAllowed;
      setState((prev) => {
        const nextCatalog = [...prev.catalog, habit];
        const nextAssigned =
          prev.assignedHabitIds.length < maxAllowed
            ? [...prev.assignedHabitIds, habit.id]
            : prev.assignedHabitIds;
        return {
          ...prev,
          catalog: nextCatalog,
          assignedHabitIds: nextAssigned,
          systemMeta: prev.systemMeta ?? {
            id: `sys_custom`,
            name: 'Custom System',
            description: 'Custom timed protocols.',
            source: 'custom',
            loadedAt: new Date().toISOString(),
          },
        };
      });
      triggerRewardToast(
        fitsToday
          ? `Added "${habit.name}" to your habits`
          : `Saved "${habit.name}" to your library (daily list full)`
      );
    },
    [auth.role, triggerRewardToast]
  );

  const handleClaimMission = useCallback(
    (missionId: string) => {
      const res = claimMissionReward(stateRef.current, missionId);
      if (!res.claimed) return;
      stateRef.current = res.state;
      setState(res.state);
      const freezeNote =
        res.freezesEarned > 0
          ? ` · +${res.freezesEarned} Shield${res.freezesEarned > 1 ? 's' : ''}`
          : '';
      triggerRewardToast(`+${res.xpEarned} XP · +${res.coinsEarned} Coins${freezeNote}`);
      triggerCelebration();
      hapticAllCleared();
    },
    [triggerRewardToast, triggerCelebration]
  );

  const handlePurchaseItem = useCallback(
    (itemId: string) => {
      const res = purchaseCoinShopItem(stateRef.current, itemId);
      if (!res.purchased) return;
      stateRef.current = res.state;
      setState(res.state);
      triggerRewardToast(
        itemId === 'save_shield'
          ? 'Save Shield added! (+1 Freeze)'
          : `Unlocked ${res.itemName ?? 'Crest'}!`
      );
      triggerCelebration();
      hapticAllCleared();
    },
    [triggerRewardToast, triggerCelebration]
  );

  const handleToggleLeaderboardOptIn = useCallback(() => {
    setState((prev) => {
      const prog = getProgression(prev);
      return {
        ...prev,
        progression: {
          ...prog,
          leaderboardOptIn: !prog.leaderboardOptIn,
        },
      };
    });
  }, []);




  const handleSaveProfile = useCallback(
    async (next: ProfileCustomization): Promise<{ ok: boolean; error?: string | null }> => {
      const updated: UserState = {
        ...stateRef.current,
        profileCustomization: next,
      };
      if (auth.role === 'member' && auth.user?.id) {
        const res = await syncPublicProfile(
          auth.user.id,
          updated,
          auth.user.displayName,
          auth.user.avatarUrl
        );
        if (!res.ok && !res.needsSchemaSetup) {
          return { ok: false, error: res.error };
        }
      }
      stateRef.current = updated;
      setState(updated);
      triggerRewardToast('Profile saved!');
      return { ok: true };
    },
    [auth.role, auth.user, triggerRewardToast]
  );

  const handleUnlockCosmetic = useCallback(
    (unlockKey: string, itemName: string, cost: number): { ok: boolean; error?: string } => {
      const res = purchaseProfileCosmetic(stateRef.current, unlockKey, itemName, cost);
      if (!res.purchased) {
        return { ok: false, error: res.error };
      }
      stateRef.current = res.state;
      setState(res.state);
      triggerRewardToast(`Unlocked ${itemName}!`);
      return { ok: true };
    },
    [triggerRewardToast]
  );

  const handleOpenManageHabits = useCallback(() => {
    handleSelectTab('progress');
  }, [handleSelectTab]);

  const handleSwapHabit = useCallback((oldId: string, newId: string) => {
    setState((prev) => swapAssignedHabitV3(prev, oldId, newId));
  }, []);

  const handleAddHabit = useCallback(
    (id: string) => {
      setState((prev) => {
        if (
          !canAccess(auth.role, 'full_plan_edit') &&
          prev.assignedHabitIds.length >= GUEST_MAX_ACTIVE_HABITS
        ) {
          return prev;
        }
        return addAssignedHabit(prev, id);
      });
    },
    [auth.role]
  );

  const handleRemoveHabit = useCallback((id: string) => {
    setState((prev) => removeAssignedHabitV3(prev, id));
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

  const handleReplaceCatalog = useCallback(
    (nextCatalog: Habit[]) => {
      if (!canAccess(auth.role, 'catalog_import_export')) return;
      setState((prev) => {
        const validIds = new Set(nextCatalog.map((h) => h.id));
        const kept = Array.from(new Set(prev.assignedHabitIds.filter((id) => validIds.has(id)))).slice(
          0,
          MAX_ACTIVE_HABITS
        );
        const assignedHabitIds =
          kept.length >= 3
            ? kept
            : nextCatalog.slice(0, Math.min(4, nextCatalog.length)).map((h) => h.id);
        const assignedSet = new Set(assignedHabitIds);
        const nextDeltas = { ...prev.today.completedDeltas };
        let refund = 0;
        for (const [habitId, delta] of Object.entries(nextDeltas)) {
          if (!assignedSet.has(habitId)) {
            refund += delta;
            delete nextDeltas[habitId];
          }
        }
        const removedChallengeBonus =
          prev.today.randomChallengeCompleted &&
          prev.today.randomChallengeHabitId &&
          !validIds.has(prev.today.randomChallengeHabitId)
            ? prev.today.randomChallengeBonusDelta ?? 3
            : 0;
        const keepChallenge =
          Boolean(prev.today.randomChallengeHabitId) &&
          validIds.has(prev.today.randomChallengeHabitId!);
        return {
          ...prev,
          elo: Math.max(400, Math.round((prev.elo - refund - removedChallengeBonus) * 100) / 100),
          catalog: nextCatalog,
          assignedHabitIds,
          today: {
            ...prev.today,
            completedDeltas: nextDeltas,
            randomChallengeHabitId: keepChallenge ? prev.today.randomChallengeHabitId : null,
            randomChallengeBonusDelta: keepChallenge ? prev.today.randomChallengeBonusDelta : null,
            randomChallengeCompleted: keepChallenge ? prev.today.randomChallengeCompleted : false,
          },
        };
      });
    },
    [auth.role]
  );

  const handleSimulateRollover = useCallback(
    (days: number = 1) => {
      resetInteractionSignals();
      setState((prev) => {
        let next = prev;
        for (let i = 0; i < days; i++) {
          next = applyUnifiedDailyRollover(next);
        }
        return next;
      });
    },
    [resetInteractionSignals]
  );

  const handleResetAll = useCallback(() => {
    clearUserState();
    clearSyncCache();
    void clearAllVoiceBlobs().catch(() => {
      // Ignore IndexedDB unavailability during reset
    });
    const fresh = createFreshState(DEFAULT_HABITS_CATALOG, formatDateKey());
    resetInteractionSignals();
    stateRef.current = fresh;
    setState(fresh);
    setPreviewHonor(null);
    setIsRecalibrating(false);
    if (auth.user && hydratedUserIdRef.current === auth.user.id) {
      void pushStateToSupabase(auth.user, fresh, true);
    }
    navigate({ tab: 'today', isHonor: false, isIntercept: false }, true);
  }, [auth.user, navigate, resetInteractionSignals]);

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

  // Direct `/intercept` deep-link stays accessible even before login/onboarding finishes
  if (route.isIntercept) {
    return (
      <div className={`min-h-[100dvh] obsidian-canvas text-[var(--ink)] ${isMonkActive ? 'monk-desaturate' : ''}`}>
        <div className="obsidian-grain" aria-hidden="true" />
        <Suspense fallback={<ViewFallback />}>
          <InterceptView
            onUrgeSurfed={handleInterceptUrgeSurfed}
            onRecordSlip={handleInterceptRecordSlip}
            onLogBypass={handleInterceptBypass}
            onAddFailureResume={handleAddFailureResume}
            onOpenVoice={() => handleSelectTab('voice')}
            onOpenFocus={() => handleSelectTab('focus')}
            onReturnToday={() => handleSelectTab('today')}
          />
        </Suspense>
      </div>
    );
  }

  if (auth.loading) {
    return (
      <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex items-center justify-center">
        <div className="obsidian-grain" aria-hidden="true" />
        <ViewFallback />
      </div>
    );
  }

  const openAuthModal = () => {
    auth.clearAuthError();
    auth.clearAuthMessage();
    setAuthModalOpen(true);
  };

  if (route.isWelcome || (!auth.user && !auth.guestAcknowledged && !isAutostart)) {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <AuthLandingView
            onOpenAuth={openAuthModal}
            onContinueGuest={() => {
              auth.continueAsGuest();
              if (route.isWelcome) {
                navigate({ tab: 'today', isHonor: false, isIntercept: false, isWelcome: false }, true);
              }
            }}
          />
        </Suspense>
        <AuthModal
          open={authModalOpen || auth.passwordRecovery}
          configured={auth.configured}
          providerStatus={auth.providerStatus}
          authError={auth.authError}
          authMessage={auth.authMessage}
          passwordRecovery={auth.passwordRecovery}
          onSignInGoogle={auth.signInWithGoogle}
          onSignInEmail={auth.signInWithEmail}
          onSignUpEmail={auth.signUpWithEmail}
          onRequestPasswordReset={auth.requestPasswordReset}
          onCompletePasswordRecovery={auth.completePasswordRecovery}
          onRequestEmailOtp={auth.requestEmailOtp}
          onConfirmEmailOtp={auth.confirmEmailOtp}
          onRequestPhoneOtp={auth.requestPhoneOtp}
          onConfirmPhoneOtp={auth.confirmPhoneOtp}
          onDismissError={auth.clearAuthError}
          onDismissMessage={auth.clearAuthMessage}
          onClose={() => {
            setAuthModalOpen(false);
            auth.dismissPasswordRecovery();
          }}
        />
      </>
    );
  }

  if (!state.onboarded || isRecalibrating) {
    return (
      <div className={isMonkActive ? 'monk-desaturate' : ''}>
        <Suspense fallback={<ViewFallback />}>
          <OnboardingView
            catalog={state.catalog}
            initialAnswers={state.onboardingAnswers}
            isRerun={state.onboarded}
            existingRating={state.elo}
            simulatedHour={state.simulatedHour}
            canCancel={state.onboarded}
            role={auth.role}
            onSignIn={openAuthModal}
            onCancel={handleCancelOnboarding}
            onComplete={handleOnboardingComplete}
          />
        </Suspense>
        <AuthModal
          open={authModalOpen || auth.passwordRecovery}
          configured={auth.configured}
          providerStatus={auth.providerStatus}
          authError={auth.authError}
          authMessage={auth.authMessage}
          passwordRecovery={auth.passwordRecovery}
          onSignInGoogle={auth.signInWithGoogle}
          onSignInEmail={auth.signInWithEmail}
          onSignUpEmail={auth.signUpWithEmail}
          onRequestPasswordReset={auth.requestPasswordReset}
          onCompletePasswordRecovery={auth.completePasswordRecovery}
          onRequestEmailOtp={auth.requestEmailOtp}
          onConfirmEmailOtp={auth.confirmEmailOtp}
          onRequestPhoneOtp={auth.requestPhoneOtp}
          onConfirmPhoneOtp={auth.confirmPhoneOtp}
          onDismissError={auth.clearAuthError}
          onDismissMessage={auth.clearAuthMessage}
          onClose={() => {
            setAuthModalOpen(false);
            auth.dismissPasswordRecovery();
          }}
        />
      </div>
    );
  }

  const displayedHonor = previewHonor ?? state.honor;
  const localHour =
    typeof state.simulatedHour === 'number' &&
    Number.isFinite(state.simulatedHour) &&
    state.simulatedHour >= 0 &&
    state.simulatedHour <= 23
      ? Math.floor(state.simulatedHour)
      : new Date().getHours();

  const scheduledForAmbient = getScheduledHabitsForToday(state, habitMap);
  const activeHabitCount = scheduledForAmbient.length;
  const doneHabitCount = scheduledForAmbient.filter((habit) =>
    Object.prototype.hasOwnProperty.call(state.today.completedDeltas, habit.id)
  ).length;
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
        <Suspense fallback={<ViewFallback />}>
          <HonorScoreView
            score={displayedHonor}
            isPreviewing={previewHonor !== null}
            onBack={() => handleSelectTab('profile')}
            onResetPreview={() => setPreviewHonor(null)}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div
      data-ambient={ambientMode}
      className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col"
    >
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>
      <Navigation
        activeTab={route.tab}
        activeDate={state.today.date}
        localHour={localHour}
        phaseInfo={phaseInfo}
        monkModeActive={isMonkActive}
        user={auth.user}
        role={auth.role}
        syncStatus={syncStatus}
        elo={Math.round(state.elo)}
        streak={state.streak}
        coins={progression.coins}
        level={progression.level}
        onSelectTab={handleSelectTab}
        onOpenEloLedger={() => setEloLedgerOpen(true)}
        onToggleMonkMode={handleToggleMonkMode}
        onOpenAssistant={() => setAssistantOpen(true)}
        onSignInGoogle={openAuthModal}
        onSignOut={() => void handleSignOut()}
      />

      <CelebrationBurst burstSeq={celebrationSeq} />

      {/* Single reusable All-Tasks-Cleared 3D swing-down toast */}
      {allClearedToast && (
        <div
          key={allClearedToast.key}
          role="status"
          aria-live="polite"
          data-testid="all-cleared-toast"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
          className="fixed left-1/2 z-40 pointer-events-none animate-toast-3d px-4 py-2 rounded-full border border-[var(--sage-border)] bg-[var(--surface-solid)] text-[var(--sage)] text-[13px] font-semibold shadow-[var(--shadow-card)] whitespace-nowrap"
        >
          Daily goal hit! Great work today.
        </div>
      )}

      {/* Subtle Reward Feedback Toast */}
      {rewardToast && !allClearedToast && (
        <div
          key={rewardToast.key}
          role="status"
          aria-live="polite"
          data-testid="reward-toast"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
          className="fixed left-1/2 z-40 pointer-events-none animate-toast-3d px-4 py-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-solid)] text-[var(--ink)] text-[12.5px] font-semibold shadow-[var(--shadow-card)] num whitespace-nowrap"
        >
          {rewardToast.text}
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className={`relative z-[1] flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 pt-7 pb-28 md:py-8 focus:outline-none ${
          isMonkActive ? 'monk-desaturate' : ''
        }`}
      >
        {route.tab !== 'focus' && (
          <FloatingFocusBar
            timer={focusTimer}
            onOpenFocus={() => handleSelectTab('focus')}
          />
        )}
        <ViewErrorBoundary resetKey={`${route.tab}-${route.isHonor}-${route.isIntercept}`}>
        <Suspense fallback={<ViewFallback />}>
          {route.tab === 'today' && (
            <TodayView
              state={state}
              habitMap={habitMap}
              user={auth.user}
              role={auth.role}
              onSignIn={openAuthModal}
              onCompleteHabitSession={handleCompleteHabitSession}
              onUndoHabit={handleUndoHabit}
              onUpdateHabitCounter={handleUpdateHabitCounter}
              onLevelUpHabit={handleLevelUpHabit}
              onOpenManageHabits={handleOpenManageHabits}
              onLaunchFocus={() => handleSelectTab('focus')}
              onOpenIntercept={() => handleSelectTab('sos')}
            />
          )}

          {route.tab === 'systems' && (
            <SystemsView
              state={state}
              onActivateSystem={(habits, meta) => {
                handleImportSystem(habits, meta);
                handleSelectTab('today');
              }}
              onNotify={(msg) => triggerRewardToast(msg)}
            />
          )}

          {route.tab === 'focus' && (
            <FocusView
              sessions={state.focusSessions}
              todayDate={state.today.date}
              focusTimer={focusTimer}
              role={auth.role}
              onSignIn={openAuthModal}
              onCompleteSession={handleCompleteFocusSession}
              onUpdateResumeNote={handleUpdateFocusResumeNote}
            />
          )}

          {route.tab === 'sos' && (
            <UrgeSosView
              logs={state.urgeLogs}
              todayDate={state.today.date}
              initialTrigger={sosInitialTrigger}
              onLogUrge={handleLogUrge}
              onGoToFocus={() => handleSelectTab('focus')}
              onExit={() => handleSelectTab('today')}
              onOpenInterceptor={handleOpenInterceptor}
            />
          )}

          {route.tab === 'voice' && (
            <VoiceJournalView
              notes={state.voiceNotes}
              userId={auth.user?.id ?? null}
              role={auth.role}
              onSignIn={openAuthModal}
              onAddNote={handleAddVoiceNote}
              onDeleteNote={handleDeleteVoiceNote}
            />
          )}

          {route.tab === 'progress' && (
            <ProgressView
              state={state}
              habitMap={habitMap}
              role={auth.role}
              onSignIn={openAuthModal}
              onSwapHabit={handleSwapHabit}
              onAddHabit={handleAddHabit}
              onRemoveHabit={handleRemoveHabit}
              onApplyHabitPack={handleApplyHabitPack}
              onAddCustomHabit={handleAddCustomHabit}
              onReorderHabit={handleReorderHabit}
              onUpdateHabit={handleUpdateHabitDefinition}
            />
          )}

          {route.tab === 'guardrails' && (
            <GuardrailsView
              state={state}
              habitMap={habitMap}
              role={auth.role}
              onSignIn={openAuthModal}
              onUpdateAkrasia={handleUpdateAkrasia}
              onUpdateInnMode={handleUpdateInnMode}
              onRateMicroSuck={handleRateMicroSuck}
              onOpenManageHabits={handleOpenManageHabits}
            />
          )}

          {route.tab === 'missions' && (
            <MissionsView
              state={state}
              role={auth.role}
              displayName={auth.user?.displayName ?? 'You'}
              onClaimMission={handleClaimMission}
              onPurchaseItem={handlePurchaseItem}
              onToggleLeaderboardOptIn={handleToggleLeaderboardOptIn}
            />
          )}

          {route.tab === 'profile' && (
            <ProfileView
              state={state}
              displayedHonor={displayedHonor}
              isPreviewingHonor={previewHonor !== null}
              phaseInfo={phaseInfo}
              user={auth.user}
              role={auth.role}
              syncStatus={syncStatus}
              onSignIn={openAuthModal}
              onOpenDeepCalibration={() => setDeepCalOpen(true)}
              onOpenHonorPage={() => navigate({ tab: 'profile', isHonor: true, isIntercept: false })}
              onEditPlan={handleOpenManageHabits}
              onSaveProfile={handleSaveProfile}
              onUnlockCosmetic={handleUnlockCosmetic}
            />
          )}

          {route.tab === 'settings' && (
            <SettingsView
              state={state}
              phaseInfo={phaseInfo}
              previewHonor={previewHonor}
              user={auth.user}
              role={auth.role}
              syncStatus={syncStatus}
              syncError={syncError}
              onSyncNow={() => void handleSyncNow()}
              onSignIn={openAuthModal}
              onSignOut={() => void handleSignOut()}
              onChangePreviewHonor={setPreviewHonor}
              onUpdateCircadian={handleUpdateCircadian}
              onToggleMonkMode={handleToggleMonkMode}
              onRerunOnboarding={handleRerunOnboarding}
              onOpenDeepCalibration={() => setDeepCalOpen(true)}
              onReplaceCatalog={handleReplaceCatalog}
              onImportState={handleImportState}
              onSimulateRollover={handleSimulateRollover}
              onToggleLateNightSignup={handleToggleLateNightSignup}
              onResetAll={handleResetAll}
            />
          )}
        </Suspense>
        </ViewErrorBoundary>
      </main>

      {deepCalOpen && (
        <ViewErrorBoundary resetKey="deep-cal">
          <Suspense fallback={null}>
            <DeepCalibrationModal
              open={deepCalOpen}
              catalog={state.catalog}
              initialWakeTime={state.circadian.wakeTime}
              initialBedTime={state.circadian.bedTime}
              initialMeta={state.onboardingMeta}
              onApply={handleApplyDeepCalibration}
              onClose={() => setDeepCalOpen(false)}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      {eloLedgerOpen && (
        <ViewErrorBoundary resetKey="elo-ledger">
          <Suspense fallback={null}>
            <EloLedgerModal
              open={eloLedgerOpen}
              state={state}
              onClose={() => setEloLedgerOpen(false)}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      {/* Floating Round AI Coach Button */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          aria-label="Open AI Coach"
          title="AI Coach"
          style={{ width: 56, height: 56 }}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-30 w-14 h-14 p-0 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] shadow-lg hover:scale-105 active:scale-95 transition-ui flex items-center justify-center cursor-pointer"
        >
          <img
            src="/icons/nav-coach.webp"
            alt=""
            aria-hidden="true"
            className="w-10 h-10 object-contain select-none"
          />
        </button>
      )}

      {assistantOpen && (
        <ViewErrorBoundary resetKey="ai-coach">
        <Suspense fallback={null}>
        <AiAssistantDrawer
          open={assistantOpen}
          state={state}
          role={auth.role}
          displayName={auth.user?.displayName}
          phaseInfo={phaseInfo}
          onUpdateUserState={(nextState, toastText) => {
            stateRef.current = nextState;
            setState(nextState);
            if (toastText) triggerRewardToast(toastText);
          }}
          onClose={() => setAssistantOpen(false)}
        />
        </Suspense>
        </ViewErrorBoundary>
      )}

      <AuthModal
        open={authModalOpen || auth.passwordRecovery}
        configured={auth.configured}
        providerStatus={auth.providerStatus}
        authError={auth.authError}
        authMessage={auth.authMessage}
        passwordRecovery={auth.passwordRecovery}
        onSignInGoogle={auth.signInWithGoogle}
        onSignInEmail={auth.signInWithEmail}
        onSignUpEmail={auth.signUpWithEmail}
        onRequestPasswordReset={auth.requestPasswordReset}
        onCompletePasswordRecovery={auth.completePasswordRecovery}
        onRequestEmailOtp={auth.requestEmailOtp}
        onConfirmEmailOtp={auth.confirmEmailOtp}
        onRequestPhoneOtp={auth.requestPhoneOtp}
        onConfirmPhoneOtp={auth.confirmPhoneOtp}
        onDismissError={auth.clearAuthError}
        onDismissMessage={auth.clearAuthMessage}
        onClose={() => {
          setAuthModalOpen(false);
          auth.dismissPasswordRecovery();
        }}
      />
    </div>
  );
}
