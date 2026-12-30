import { syncPublicProfile } from './services/socialService';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppSidebar } from './components/AppSidebar';
import { FloatingFocusBar } from './components/FloatingFocusBar';
import { Navigation, type AppTab } from './components/Navigation';
import { SlipDialog } from './components/quit/SlipDialog';
import { TodayView } from './components/TodayView';

/** One place for the code of every screen, so it can be fetched before someone taps on it. */
const loadScreen = {
  roadmap: () => import('./components/quit/RoadmapView'),
  sos: () => import('./components/UrgeSosView'),
  focus: () => import('./components/FocusView'),
  progress: () => import('./components/ProgressView'),
  setup: () => import('./components/quit/QuitSetup'),
  wave: () => import('./components/quit/UrgeWave'),
};
const RoadmapView = lazy(() => loadScreen.roadmap().then((m) => ({ default: m.RoadmapView })));
const QuitSetup = lazy(() => loadScreen.setup().then((m) => ({ default: m.QuitSetup })));
const UrgeWave = lazy(() => loadScreen.wave().then((m) => ({ default: m.UrgeWave })));
const MorningMoment = lazy(() => import('./components/quit/MorningMoment').then((m) => ({ default: m.MorningMoment })));
const FirstRun = lazy(() => import('./components/quit/FirstRun').then((m) => ({ default: m.FirstRun })));
const AiAssistantDrawer = lazy(() =>
  import('./components/AiAssistantDrawer').then((m) => ({ default: m.AiAssistantDrawer }))
);
const OutstandTour = lazy(() =>
  import('./components/OutstandTour').then((m) => ({ default: m.OutstandTour }))
);
const FocusView = lazy(() =>
  loadScreen.focus().then((m) => ({ default: m.FocusView }))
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
import { Modal } from './components/ui/Modal';
import { CelebrationBurst } from './components/ui/CelebrationBurst';
import { ViewErrorBoundary } from './components/ui/ViewErrorBoundary';

const LandingView = lazy(() =>
  import('./components/landing/LandingView').then((m) => ({ default: m.LandingView }))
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
  loadScreen.progress().then((m) => ({ default: m.ProgressView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const UrgeSosView = lazy(() =>
  loadScreen.sos().then((m) => ({ default: m.UrgeSosView }))
);
const VoiceJournalView = lazy(() =>
  import('./components/VoiceJournalView').then((m) => ({ default: m.VoiceJournalView }))
);

function ViewFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-screen-loading=""
      className="py-16 flex items-center justify-center text-[13px] text-[var(--ink-muted)]"
    >
      Loading…
    </div>
  );
}
import {
  addAssignedHabit,
  createAutostartDemoState,
  formatDateKey,
  MAX_ACTIVE_HABITS,
  recordMicroSuckResistance,
  recordSlipEvent,
  setInnMode,
  STARTING_FREEZES,
  STARTING_HONOR,
} from './engine/eloEngine';
import { applyMatureAkrasiaChanges, getRuleStatuses } from './engine/akrasiaEngine';
import {
  awardFocusEloV3,
  awardUrgeEloV3,
  catchUpMissedDaysV3,
  completeHabitV3,
  getScheduledHabitsForToday,
  levelUpHabitV3,
  removeAssignedHabitV3,
  replaceAssignedHabits,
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
  countClaimableMissions,
  purchaseCoinShopItem,
  purchaseProfileCosmetic,
} from './engine/missionsEngine';
import { useAuth } from './hooks/useAuth';
import { useCloudSync } from './hooks/useCloudSync';
import { useCircadianTheme } from './hooks/useCircadianTheme';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useQuitPlan } from './hooks/useQuitPlan';
import { applyFocusSessionToState, updateFocusResumeNote } from './services/focusService';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, GUEST_MAX_WRITTEN_NOTES } from './services/permissions';
import {
  markOutstandTourDoneLocal,
  markOutstandTourDoneOnState,
  shouldAutoShowOutstandTour,
} from './services/outstandTourState';
import { checkAndFireSmartReminders, ensureServiceWorker, shareReminderStatus, updateAppIconBadge } from './services/reminders';
import { addFailureResumeEntry } from './services/ritualService';
import { loadUserState, saveUserState } from './services/storage';
import { deleteAccount, deleteVoiceAudioFromSupabase } from './services/supabaseSync';
import {
  appendUrgeEvent,
  createUrgeEvent,
  loadUrgeEvents,
  toLegacyUrgeLogEntry,
} from './services/urgeService';
import type {
  AkrasiaState,
  CircadianPreferences,
  FocusSessionRecord,
  Habit,
  ProfileCustomization,
  InnModeState,
  QuitPlan,
  QuitTargetId,
  LimbicFriction,
  OnboardingAnswers,
  OnboardingMeta,
  OnboardingResult,
  SlipEventType,
  SystemMeta,
  UrgeEventOutcome,
  UrgeEventRecord,
  UrgeLogEntry,
  UserState,
  VoiceNoteMeta,
} from './types';
import { isQuitTargetId } from './data/quitTargets';
import { getActiveQuitPlan, startQuitPlan } from './engine/quitEngine';
import { hapticAllCleared, hapticHabitToggle } from './utils/haptics';
import { changeScreen } from './utils/screenTransition';

interface ResolvedRoute {
  tab: AppTab;
  isHonor: boolean;
  isIntercept: boolean;
  isWelcome?: boolean;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'today',
  'roadmap',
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
  return parseRoute(segment);
}

function parseRoute(path: string): ResolvedRoute {
  const segment = path.replace(/^\/+/, '').split('/')[0].toLowerCase();
  if (segment === 'intercept') {
    return { tab: 'sos', isHonor: false, isIntercept: true };
  }
  if (segment === 'honor') {
    return { tab: 'profile', isHonor: true, isIntercept: false };
  }
  if (segment === 'rewire' || segment === 'urge' || segment === 'urge-sos') {
    return { tab: 'sos', isHonor: false, isIntercept: false };
  }
  if (segment === 'quit' || segment === 'road') {
    return { tab: 'roadmap', isHonor: false, isIntercept: false };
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

/** Left to right order of the tabs, so a screen slides in from the side it lives on. */
const TAB_ORDER: AppTab[] = ['today', 'roadmap', 'sos', 'focus'];
const tabPlace = (route: ResolvedRoute): number => {
  const i = TAB_ORDER.indexOf(route.tab);
  return i < 0 ? TAB_ORDER.length : i;
};

/** What the visitor picked on the landing page. Kept through a Google sign-in, which reloads the page. */
const PICK_KEY = 'elohabit.quitTarget';
function readPickedTarget(): QuitTargetId | null {
  try {
    const raw = window.sessionStorage.getItem(PICK_KEY);
    return isQuitTargetId(raw) ? raw : null;
  } catch {
    return null;
  }
}
function savePickedTarget(target: QuitTargetId | null): void {
  try {
    if (target) window.sessionStorage.setItem(PICK_KEY, target);
    else window.sessionStorage.removeItem(PICK_KEY);
  } catch {
    // Private mode without storage: the person simply picks again
  }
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
  const [isRecalibrating, setIsRecalibrating] = useState(false);
  const [deepCalOpen, setDeepCalOpen] = useState(false);
  const [eloLedgerOpen, setEloLedgerOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() === 'more'
  );
  const toggleSidebar = useCallback(() => setSidebarOpen((o) => !o), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [outstandTourDismissed, setOutstandTourDismissed] = useState(false);
  const [outstandPreviewKey, setOutstandPreviewKey] = useState<number | null>(null);
  const handleFinishOutstandTour = useCallback(() => {
    markOutstandTourDoneLocal();
    setOutstandTourDismissed(true);
    setOutstandPreviewKey(null);
    setState((prev) => markOutstandTourDoneOnState(prev));
  }, []);
  const handlePreviewOutstandTour = useCallback(() => {
    setOutstandPreviewKey((prev) => (prev ?? 0) + 1);
  }, []);

  // Ctrl/Cmd+B toggles the sidebar like ChatGPT / VS Code
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !e.shiftKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setSidebarOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [rewardToast, setRewardToast] = useState<{ key: number; text: string } | null>(null);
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
      const plan = getActiveQuitPlan(state.quitPlans);
      const roadOpen = Boolean(plan && plan.startDate <= state.today.date && !plan.days[state.today.date]);
      void shareReminderStatus(pendingCount, state.today.date, roadOpen);
      void checkAndFireSmartReminders(pendingCount, state.streak, state.today.date, new Date(), roadOpen);
    };
    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    return () => window.clearInterval(timer);
  }, [state]);

  const toastTimerRef = useRef<number | null>(null);
  const rewardTimerRef = useRef<number | null>(null);
  const stateRef = useRef<UserState>(state);
  stateRef.current = state;
  const cloud = useCloudSync(auth.user, state, stateRef, setState);
  const [signOutPrompt, setSignOutPrompt] = useState(false);

  const isAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  // Live midnight rollover when PWA stays open across days
  useEffect(() => {
    const checkDateRollover = () => {
      const currentKey = formatDateKey();
      // Rule changes that have waited their 7 days take effect on their own
      setState((prev) => {
        if (!prev.akrasia?.pendingQueue.length) return prev;
        const matured = applyMatureAkrasiaChanges(prev.akrasia).state;
        return matured === prev.akrasia ? prev : { ...prev, akrasia: matured };
      });
      if (stateRef.current.today.date !== currentKey) {
        setState((prev) => {
          if (prev.today.date === currentKey) return prev;
          return catchUpMissedDaysV3(prev, currentKey);
        });
      }
    };
    checkDateRollover();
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

  const triggerRewardToast = useCallback((text: string) => {
    if (rewardTimerRef.current !== null) window.clearTimeout(rewardTimerRef.current);
    setRewardToast({ key: Date.now(), text });
    rewardTimerRef.current = window.setTimeout(() => {
      setRewardToast(null);
      rewardTimerRef.current = null;
    }, 3000);
  }, []);

  const routeRef = useRef(route);
  const showRoute = useCallback((next: ResolvedRoute) => {
    const from = routeRef.current;
    routeRef.current = next;
    if (getPathForRoute(from) === getPathForRoute(next)) {
      setRoute(next);
      return;
    }
    changeScreen(() => {
      setRoute(next);
      window.scrollTo(0, 0);
    }, tabPlace(next) >= tabPlace(from) ? 1 : -1);
  }, []);

  const navigate = useCallback((next: ResolvedRoute, replace = false) => {
    showRoute(next);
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
  }, [showRoute]);

  // Tapping a notification changes the screen without reloading, so a running timer survives
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'open-path' || typeof e.data.path !== 'string') return;
      navigate(parseRoute(e.data.path));
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  useEffect(() => {
    const onLocationChange = () => showRoute(resolveRouteFromLocation());
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, [showRoute]);

  // Fetch the main screens in a quiet moment, so the first tap on a tab does not wait
  useEffect(() => {
    const load = () => Object.values(loadScreen).forEach((fn) => void fn().catch(() => undefined));
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(load, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(load, 1800);
    return () => window.clearTimeout(id);
  }, []);

  const quit = useQuitPlan(state, stateRef, setState, triggerRewardToast);
  const [wave, setWave] = useState<'real' | 'practice' | null>(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [skippedSetup, setSkippedSetup] = useState(false);
  const [pickedTarget, setPickedTarget] = useState<QuitTargetId | null>(readPickedTarget);
  /** Setup on top of the app. `target` is what was tapped, if anything */
  const [setup, setSetup] = useState<{ target: QuitTargetId | null } | null>(null);
  const openSetup = useCallback((target: QuitTargetId | null) => setSetup({ target }), []);
  const openWave = useCallback(() => setWave('real'), []);
  const openPractice = useCallback(() => setWave('practice'), []);

  const openEloLedger = useCallback(() => setEloLedgerOpen(true), []);
  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const { syncNow } = cloud;
  const retrySync = useCallback(() => void syncNow(), [syncNow]);
  const readyMissions = useMemo(() => countClaimableMissions(state), [state]);
  const ruleNow = new Date();
  const ruleStatuses = getRuleStatuses(state.akrasia, {
    hour: ruleNow.getHours() + ruleNow.getMinutes() / 60,
    focusMinutesToday: state.today.deepFocusMinutes ?? 0,
    wakeHour: Number(state.circadian.wakeTime.split(':')[0]) || 5,
  });

  // Memoized O(1) lookup map so habit rows never scan the catalog array inside .map() loops
  const habitMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of state.catalog) {
      map.set(h.id, h);
    }
    return map;
  }, [state.catalog]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const titleMap: Record<AppTab, string> = {
      today: 'Today',
      roadmap: 'Roadmap',
      systems: 'Systems',
      focus: 'Focus',
      sos: 'Urge help',
      voice: 'Voice Journal',
      progress: 'Edit Habits',
      guardrails: 'Rules',
      missions: 'Missions',
      profile: 'Profile',
      settings: 'Settings',
    };
    const label = route.isIntercept
      ? 'Urge help'
      : route.isHonor
      ? 'Consistency'
      : titleMap[route.tab] ?? 'Today';
    document.title = `${label} · EloHabit`;
  }, [route.tab, route.isHonor, route.isIntercept]);

  const finishSignOut = useCallback(async () => {
    setSignOutPrompt(false);
    const res = await auth.signOut();
    if (res.error) {
      triggerRewardToast('Could not sign out. Try again.');
      return;
    }
    // The next person on this device must not see (or upload) this person's data
    cloud.forgetDevice();
    navigate({ tab: 'today', isHonor: false, isIntercept: false }, true);
  }, [auth, cloud, navigate, triggerRewardToast]);

  const handleSignOut = useCallback(async () => {
    if (cloud.hasUnsynced() && !(await cloud.syncNow())) {
      setSignOutPrompt(true); // let the user decide before anything unsaved is lost
      return;
    }
    await finishSignOut();
  }, [cloud, finishSignOut]);

  const handleDeleteAccount = useCallback(async (): Promise<{ ok: boolean; error: string | null }> => {
    if (!auth.user) return { ok: false, error: 'Not signed in.' };
    const res = await deleteAccount(auth.user.id);
    if (res.ok) await finishSignOut();
    return res;
  }, [auth.user, finishSignOut]);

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
    let toast = 'Urge beaten!';
    if (mappedOutcome === 'surfed') {
      const withElo = awardUrgeEloV3(updated, entry.trigger);
      const rewards = awardUrgeSurfedRewards(withElo.state);
      next = rewards.state;
      const parts = [
        withElo.eloGain > 0 ? `+${withElo.eloGain} Elo` : '',
        rewards.xpEarned > 0 ? `+${rewards.xpEarned} XP` : '',
        rewards.coinsEarned > 0 ? `+${rewards.coinsEarned} Coins` : '',
      ].filter(Boolean);
      if (parts.length > 0) toast += ` ${parts.join(' · ')}`;
    }
    stateRef.current = next;
    setState(next);
    if (mappedOutcome === 'surfed') {
      triggerRewardToast(toast);
      triggerCelebration();
      hapticAllCleared();
    }
  }, [triggerRewardToast, triggerCelebration]);

  const handleWavePassed = useCallback(
    (seconds: number) => {
      if (wave === 'practice') {
        quit.actions.completeStep('wave');
        return;
      }
      // The log stays general: it never names what someone is quitting
      handleLogUrge({
        id: `wave_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        trigger: 'Rode the wave',
        outcome: 'surfed',
        durationSeconds: seconds,
        targetApp: 'Urge wave',
        eventOutcome: 'surfed',
      });
    },
    [handleLogUrge, quit.actions, wave]
  );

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
        if (canAccess(auth.role, 'full_plan_edit')) {
          return replaceAssignedHabits(next, payload.recommendedHabitIds);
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
      const next = replaceAssignedHabits(stateRef.current, habitIds.slice(0, maxAllowed));
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
      triggerRewardToast(`Starter Pack loaded (${next.assignedHabitIds.length} habits)`);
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
        // Re-running setup keeps rating, streak and history. Today's points for dropped habits are reversed.
        if (prev.onboarded) {
          return replaceAssignedHabits(
            {
              ...prev,
              primaryBottleneck: result.primaryBottleneck,
              onboardingSource: result.source,
              onboardingAnswers: answers,
            },
            result.selectedHabitIds
          );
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

  const handleFirstRunComplete = useCallback(
    (plan: QuitPlan, result: OnboardingResult, answers: OnboardingAnswers) => {
      savePickedTarget(null);
      setPickedTarget(null);
      handleOnboardingComplete(result, answers);
      setState((prev) => ({ ...prev, quitPlans: startQuitPlan(prev.quitPlans, plan) }));
      navigate({ tab: 'roadmap', isHonor: false, isIntercept: false }, true);
    },
    [handleOnboardingComplete, navigate]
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
        const incoming = new Set(habits.map((h) => h.id));
        // Add the system's habits to the library: the user's own habits stay available
        const withCatalog: UserState = {
          ...prev,
          catalog: [...prev.catalog.filter((h) => !incoming.has(h.id)), ...habits],
          systemMeta: meta ?? {
            id: `sys_${Date.now().toString(36)}`,
            name: 'Imported System',
            description: `${habits.length} habits loaded.`,
            source: 'imported',
            loadedAt: new Date().toISOString(),
          },
        };
        return replaceAssignedHabits(withCatalog, habits.map((h) => h.id));
      });
      triggerRewardToast(`Loaded ${habits.length} habit${habits.length === 1 ? '' : 's'}`);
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
          // Never the email or phone fallback: other people can see this name
          auth.user.givenName,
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

  const handleResetAll = useCallback(() => {
    resetInteractionSignals();
    const fresh = cloud.forgetDevice();
    setIsRecalibrating(false);
    cloud.replaceCloudWith(fresh);
    navigate({ tab: 'today', isHonor: false, isIntercept: false }, true);
  }, [cloud, navigate, resetInteractionSignals]);

  const handleImportState = useCallback(
    (next: UserState) => {
      resetInteractionSignals();
      cloud.replaceCloudWith(next);
      navigate({ tab: 'today', isHonor: false, isIntercept: false });
    },
    [cloud, navigate, resetInteractionSignals]
  );

  const handleRerunOnboarding = useCallback(() => {
    setIsRecalibrating(true);
  }, []);

  const handleCancelOnboarding = useCallback(() => {
    setIsRecalibrating(false);
  }, []);

  const openAuthModal = () => {
    auth.clearAuthError();
    auth.clearAuthMessage();
    setAuthModalOpen(true);
  };

  // Direct `/intercept` deep-link stays accessible even before login/onboarding finishes
  if (route.isIntercept) {
    return (
      <div className={`min-h-[100dvh] obsidian-canvas text-[var(--ink)] ${isMonkActive ? 'monk-desaturate' : ''}`}>
        <div className="obsidian-grain" aria-hidden="true" />
        <Suspense fallback={<ViewFallback />}>
          <InterceptView
            ruleStatuses={ruleStatuses}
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

  if (auth.loading || (!cloud.ready && cloud.status !== 'error' && cloud.status !== 'offline')) {
    return (
      <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex items-center justify-center">
        <div className="obsidian-grain" aria-hidden="true" />
        <ViewFallback />
      </div>
    );
  }

  if (route.isWelcome || (!auth.user && !auth.guestAcknowledged && !isAutostart)) {
    return (
      <>
        <Suspense fallback={<div className="min-h-[100dvh] bg-[#070b1c]" />}>
          <LandingView
            onOpenAuth={openAuthModal}
            onStart={(target) => {
              savePickedTarget(target);
              setPickedTarget(target);
              if (!auth.user) {
                cloud.startGuest();
                auth.continueAsGuest();
              }
              // People who already use the app go straight to their roadmap
              if (route.isWelcome || state.onboarded) {
                navigate({ tab: state.onboarded ? 'roadmap' : 'today', isHonor: false, isIntercept: false }, true);
                if (state.onboarded && target && !quit.plan) setSetup({ target });
              }
              window.scrollTo(0, 0);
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

  if (!state.onboarded && !skippedSetup && !isRecalibrating) {
    return (
      <Suspense fallback={<div className="min-h-[100dvh] bg-[#070b1c]" />}>
        <FirstRun
          catalog={state.catalog}
          today={state.today.date}
          initialTarget={pickedTarget}
          onComplete={handleFirstRunComplete}
          onSkip={() => setSkippedSetup(true)}
        />
      </Suspense>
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

  const displayedHonor = state.honor;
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
            onBack={() => handleSelectTab('profile')}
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
        avatarUrl={state.profileCustomization?.avatarDataUrl ?? auth.user?.avatarUrl ?? null}
        role={auth.role}
        syncStatus={cloud.status}
        syncError={cloud.error}
        elo={Math.round(state.elo)}
        streak={state.streak}
        hasMoreBadge={readyMissions > 0}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onSelectTab={handleSelectTab}
        onOpenEloLedger={openEloLedger}
        onOpenAssistant={openAssistant}
        onSignIn={openAuthModal}
        onRetrySync={retrySync}
      />

      <AppSidebar
        open={sidebarOpen}
        activeTab={route.tab}
        displayName={state.profileCustomization?.displayName ?? auth.user?.displayName ?? null}
        avatarUrl={state.profileCustomization?.avatarDataUrl ?? auth.user?.avatarUrl ?? null}
        role={auth.role}
        elo={Math.round(state.elo)}
        streak={state.streak}
        readyMissions={readyMissions}
        onClose={closeSidebar}
        onSelectTab={handleSelectTab}
        onOpenInterceptor={handleOpenInterceptor}
        onOpenAssistant={openAssistant}
        onOpenEloLedger={openEloLedger}
        onSignIn={openAuthModal}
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
          className="fixed left-1/2 z-40 pointer-events-none animate-toast-3d px-4 py-2 rounded-full border border-[var(--sage-border)] bg-[var(--surface-solid)] text-[var(--sage-strong)] text-[13px] font-semibold shadow-[var(--shadow-card)] whitespace-nowrap"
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
              onOpenEloLedger={openEloLedger}
              onOpenRules={() => handleSelectTab('guardrails')}
              ruleStatuses={ruleStatuses}
              quit={quit}
              onOpenRoadmap={() => handleSelectTab('roadmap')}
              onUrge={openWave}
            />
          )}

          {route.tab === 'roadmap' && (
            <RoadmapView
              quit={quit}
              today={state.today.date}
              onUrge={openWave}
              onPractice={openPractice}
              onNewPlan={openSetup}
              onGoToFocus={() => handleSelectTab('focus')}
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
              onStartWave={openWave}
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
              ruleStatuses={ruleStatuses}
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
              onClaimMission={handleClaimMission}
              onPurchaseItem={handlePurchaseItem}
            />
          )}

          {route.tab === 'profile' && (
            <ProfileView
              state={state}
              displayedHonor={displayedHonor}
              phaseInfo={phaseInfo}
              user={auth.user}
              role={auth.role}
              syncStatus={cloud.status}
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
              user={auth.user}
              role={auth.role}
              syncStatus={cloud.status}
              syncError={cloud.error}
              onSyncNow={retrySync}
              onSignIn={openAuthModal}
              onSignOut={() => void handleSignOut()}
              onUpdateCircadian={handleUpdateCircadian}
              onRerunOnboarding={handleRerunOnboarding}
              onImportState={handleImportState}
              onResetAll={handleResetAll}
              onDeleteAccount={handleDeleteAccount}
            />
          )}
        </Suspense>
        </ViewErrorBoundary>
      </main>

      {setup && (
        <Suspense fallback={null}>
          <QuitSetup
            today={state.today.date}
            initialTarget={setup.target}
            onClose={() => setSetup(null)}
            onDone={(plan) => {
              setSetup(null);
              quit.actions.start(plan);
              handleSelectTab('roadmap');
            }}
          />
        </Suspense>
      )}

      {wave && (
        <Suspense fallback={null}>
          <UrgeWave
            plan={quit.plan}
            practice={wave === 'practice'}
            onPassed={handleWavePassed}
            onSlip={
              quit.plan && quit.stats?.started
                ? () => {
                    setWave(null);
                    setSlipOpen(true);
                  }
                : undefined
            }
            onClose={() => setWave(null)}
          />
        </Suspense>
      )}

      {slipOpen && quit.plan && quit.stats && (
        <SlipDialog plan={quit.plan} stats={quit.stats} onSave={quit.actions.slip} onClose={() => setSlipOpen(false)} />
      )}

      {quit.moment !== null && !wave && !setup && !slipOpen && (route.tab === 'today' || route.tab === 'roadmap') && (
        <Suspense fallback={null}>
          <MorningMoment key={quit.moment} day={quit.moment} onClose={() => quit.moment !== null && quit.actions.celebrate(quit.moment)} />
        </Suspense>
      )}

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

      <Modal
        open={signOutPrompt}
        onClose={() => setSignOutPrompt(false)}
        titleId="sign-out-title"
        title="Some changes are not backed up"
      >
        <p className="text-[14px] text-[var(--ink-secondary)]">
          Your latest changes could not reach the cloud. If you sign out now, they are deleted from this
          device and cannot be recovered.
        </p>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={() => void finishSignOut()}
            className="min-h-[44px] px-4 rounded-xl text-[14px] font-semibold text-[var(--terracotta)] cursor-pointer"
          >
            Sign out and lose them
          </button>
          <button
            type="button"
            onClick={() => setSignOutPrompt(false)}
            className="min-h-[44px] px-5 rounded-xl calm-btn-primary text-[14px] font-semibold cursor-pointer"
          >
            Stay signed in
          </button>
        </div>
      </Modal>

      <Modal
        open={cloud.guestConflict !== null}
        onClose={() => cloud.resolveGuestConflict(false)}
        titleId="guest-progress-title"
        title="Which progress do you want to keep?"
      >
        <p className="text-[14px] text-[var(--ink-secondary)]">
          Your account already has saved progress, and you also used this device as a guest. Only one can be
          kept.
        </p>
        <div className="grid gap-2.5">
          <button
            type="button"
            onClick={() => cloud.resolveGuestConflict(false)}
            className="min-h-[52px] px-4 rounded-xl calm-btn-primary text-[14px] font-semibold cursor-pointer"
          >
            Keep my account ({Math.round(state.elo)} Elo, {state.streak}-day streak)
          </button>
          <button
            type="button"
            onClick={() => cloud.resolveGuestConflict(true)}
            className="min-h-[52px] px-4 rounded-xl calm-btn-secondary text-[14px] font-semibold cursor-pointer"
          >
            Replace it with this device ({Math.round(cloud.guestConflict?.elo ?? 0)} Elo,{' '}
            {cloud.guestConflict?.streak ?? 0}-day streak)
          </button>
        </div>
      </Modal>

      {(outstandPreviewKey !== null ||
        (!outstandTourDismissed &&
          shouldAutoShowOutstandTour(state, {
            skippedSetup: false,
            isRecalibrating,
            isAutostart,
          }))) && (
          <ViewErrorBoundary resetKey="outstand-tour">
            <Suspense fallback={null}>
              <OutstandTour
                key={outstandPreviewKey ?? 'auto'}
                active
                activeTab={route.tab}
                sidebarOpen={sidebarOpen}
                suspended={
                  assistantOpen ||
                  authModalOpen ||
                  auth.passwordRecovery ||
                  eloLedgerOpen ||
                  deepCalOpen ||
                  cloud.guestConflict !== null
                }
                onComplete={handleFinishOutstandTour}
                onSkip={handleFinishOutstandTour}
              />
            </Suspense>
          </ViewErrorBoundary>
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
          onOpenTab={handleSelectTab}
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
