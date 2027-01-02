import { syncPublicProfile } from './services/socialService';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppSidebar } from './components/AppSidebar';
import { FloatingFocusBar } from './components/FloatingFocusBar';
import { Navigation, type AppTab } from './components/Navigation';
import { SlipDialog } from './components/quit/SlipDialog';
import { AuthModal } from './components/auth/AuthModal';
import { Modal } from './components/ui/Modal';
import { InstallGuideModal } from './components/ui/InstallGuideModal';
import { InstallPromptBanner, UpdateReadyBanner } from './components/ui/PwaBanners';
import { CelebrationBurst } from './components/ui/CelebrationBurst';
import { ViewErrorBoundary } from './components/ui/ViewErrorBoundary';

/** One place for the code of every screen, so it can be fetched before someone taps on it. */
const loadScreen = {
  roadmap: () => import('./components/roadmap/ComebackRoadmapView'),
  sos: () => import('./components/UrgeSosView'),
  focus: () => import('./components/FocusView'),
  setup: () => import('./components/quit/QuitSetup'),
  wave: () => import('./components/quit/UrgeWave'),
};
const ComebackRoadmapView = lazy(() =>
  loadScreen.roadmap().then((m) => ({ default: m.ComebackRoadmapView }))
);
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
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const LandingView = lazy(() =>
  import('./components/landing/LandingView').then((m) => ({ default: m.LandingView }))
);
const EloLedgerModal = lazy(() =>
  import('./components/EloLedgerModal').then((m) => ({ default: m.EloLedgerModal }))
);
const UrgeInterceptorView = lazy(() =>
  import('./components/urge/UrgeInterceptorView').then((m) => ({ default: m.UrgeInterceptorView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const UrgeSosView = lazy(() =>
  loadScreen.sos().then((m) => ({ default: m.UrgeSosView }))
);
const ManifestationView = lazy(() =>
  import('./components/ManifestationView').then((m) => ({ default: m.ManifestationView }))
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
  createAutostartDemoState,
  formatDateKey,
  recordSlipEvent,
  STARTING_FREEZES,
  STARTING_HONOR,
} from './engine/eloEngine';
import { applyMatureAkrasiaChanges, getRuleStatuses } from './engine/akrasiaEngine';
import {
  awardFocusEloV3,
  awardUrgeEloV3,
  catchUpMissedDaysV3,
} from './engine/eloEngineV3';
import {
  awardUrgeSurfedRewards,
  purchaseProfileCosmetic,
} from './engine/missionsEngine';
import { useAuth } from './hooks/useAuth';
import { useCloudSync } from './hooks/useCloudSync';
import { useCircadianTheme } from './hooks/useCircadianTheme';
import { useFocusTimer } from './hooks/useFocusTimer';
import { usePwaInstall } from './hooks/usePwaInstall';
import { useQuitPlan } from './hooks/useQuitPlan';
import { applyFocusSessionToState, updateFocusResumeNote } from './services/focusService';
import { canAccess, GUEST_MAX_WRITTEN_NOTES } from './services/permissions';
import {
  markOutstandTourDoneLocal,
  markOutstandTourDoneOnState,
  shouldAutoShowOutstandTour,
} from './services/outstandTourState';
import {
  checkAndFireSmartReminders,
  clearReminderStatus,
  ensureServiceWorker,
  shareReminderStatus,
  updateAppIconBadge,
} from './services/reminders';
import { addFailureResumeEntry } from './services/ritualService';
import { loadUserState, saveUserState } from './services/storage';
import { deleteAccount, deleteVoiceAudioFromSupabase } from './services/supabaseSync';
import {
  appendUrgeEvent,
  createUrgeEvent,
  loadUrgeEvents,
  toLegacyUrgeLogEntry,
} from './services/urgeService';
import { evaluateReentryFloor, recordRoadmapDeepMinutes } from './engine/comebackRoadmapEngine';
import { togglePatchCheckpoint } from './engine/slipAutopsyEngine';
import type {
  CircadianPreferences,
  FocusSessionRecord,
  OnboardingAnswers,
  OnboardingResult,
  ProfileCustomization,
  ComebackRoadmapState,
  QuitPlan,
  SlipAutopsyPatch,
  QuitTargetId,
  SlipEventType,
  UrgeEventOutcome,
  UrgeEventRecord,
  UrgeLogEntry,
  UserState,
  VoiceNoteMeta,
} from './types';
import { isQuitTargetId } from './data/quitTargets';
import { getActiveQuitPlan, startQuitPlan } from './engine/quitEngine';
import { hapticAllCleared } from './utils/haptics';
import { changeScreen } from './utils/screenTransition';

interface ResolvedRoute {
  tab: AppTab;
  isIntercept: boolean;
  isWelcome?: boolean;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'roadmap',
  'focus',
  'sos',
  'voice',
  'profile',
  'settings',
]);

function resolveRouteFromLocation(): ResolvedRoute {
  if (typeof window === 'undefined') {
    return { tab: 'roadmap', isIntercept: false, isWelcome: false };
  }
  const params = new URLSearchParams(window.location.search);
  const hashClean = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
  const segment = hashClean || pathClean;

  if (segment === 'welcome' || segment === 'landing' || params.get('landing') === '1') {
    return { tab: 'roadmap', isIntercept: false, isWelcome: true };
  }
  return parseRoute(segment);
}

function parseRoute(path: string): ResolvedRoute {
  const segment = path.replace(/^\/+/, '').split('/')[0].toLowerCase();
  if (segment === 'intercept') {
    return { tab: 'sos', isIntercept: true };
  }
  if (segment === 'neuron' || segment === 'sos' || segment === 'rewire' || segment === 'urge' || segment === 'urge-sos') {
    return { tab: 'sos', isIntercept: false };
  }
  if (segment === 'manifestation' || segment === 'voice') {
    return { tab: 'voice', isIntercept: false };
  }
  // Legacy daily-habit routes redirect cleanly to the Roadmap home screen
  if (
    segment === 'quit' ||
    segment === 'road' ||
    segment === 'today' ||
    segment === 'systems' ||
    segment === 'progress' ||
    segment === 'guardrails' ||
    segment === 'missions' ||
    segment === 'honor'
  ) {
    return { tab: 'roadmap', isIntercept: false };
  }
  if (VALID_TABS.has(segment)) {
    return { tab: segment as AppTab, isIntercept: false };
  }
  return { tab: 'roadmap', isIntercept: false };
}

function getPathForRoute(route: ResolvedRoute): string {
  if (route.isWelcome) return '/welcome';
  if (route.isIntercept) return '/intercept';
  if (route.tab === 'roadmap') return '/';
  if (route.tab === 'sos') return '/neuron';
  if (route.tab === 'voice') return '/manifestation';
  return `/${route.tab}`;
}

/** Left to right order of the core tabs, so a screen slides in from the side it lives on. */
const TAB_ORDER: AppTab[] = ['roadmap', 'sos', 'focus'];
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

  // Ctrl/Cmd+B toggles the sidebar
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

  const pwa = usePwaInstall();
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [rewardToast, setRewardToast] = useState<{ key: number; text: string } | null>(null);
  const [celebrationSeq, setCelebrationSeq] = useState(0);
  const triggerCelebration = useCallback(() => setCelebrationSeq((n) => n + 1), []);

  // Register PWA Service Worker on boot for offline shell, shortcuts, and alerts
  useEffect(() => {
    void ensureServiceWorker();
  }, []);

  const activeQuitPlanForAlerts = useMemo(
    () => getActiveQuitPlan(state.quitPlans),
    [state.quitPlans]
  );
  const hasActivePlanForAlerts = Boolean(activeQuitPlanForAlerts);
  const roadOpenForAlerts = Boolean(
    activeQuitPlanForAlerts &&
      activeQuitPlanForAlerts.startDate <= state.today.date &&
      !activeQuitPlanForAlerts.days[state.today.date]
  );

  // Smart roadmap reminder checks & Home Screen Badge (strictly tied to active roadmap day check-in)
  useEffect(() => {
    const runCheck = () => {
      void updateAppIconBadge(roadOpenForAlerts ? 1 : 0);
      void shareReminderStatus(roadOpenForAlerts, state.today.date, hasActivePlanForAlerts);
      void checkAndFireSmartReminders(roadOpenForAlerts, state.today.date, new Date());
    };
    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') runCheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [roadOpenForAlerts, hasActivePlanForAlerts, state.today.date]);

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

  // Normalize legacy habit paths in the address bar cleanly to `/`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetPath = getPathForRoute(route);
    if (window.location.pathname !== targetPath && !route.isWelcome) {
      window.history.replaceState(null, '', `${targetPath}${window.location.search}`);
    }
  }, [route]);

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
  const [pickedTarget, setPickedTarget] = useState<QuitTargetId | null>(readPickedTarget);
  /** Setup modal on top of the app. `target` is what was tapped, if anything */
  const [setup, setSetup] = useState<{ target: QuitTargetId | null } | null>(null);
  const openSetup = useCallback((target: QuitTargetId | null) => setSetup({ target }), []);
  const openWave = useCallback(() => setWave('real'), []);
  const openPractice = useCallback(() => setWave('practice'), []);

  const openEloLedger = useCallback(() => setEloLedgerOpen(true), []);
  const openAssistant = useCallback(() => setAssistantOpen(true), []);
  const { syncNow } = cloud;
  const retrySync = useCallback(() => void syncNow(), [syncNow]);

  const ruleNow = new Date();
  const ruleStatuses = getRuleStatuses(state.akrasia, {
    hour: ruleNow.getHours() + ruleNow.getMinutes() / 60,
    focusMinutesToday: state.today.deepFocusMinutes ?? 0,
    wakeHour: Number(state.circadian.wakeTime.split(':')[0]) || 5,
  });

  useEffect(() => {
    return () => {
      if (rewardTimerRef.current) window.clearTimeout(rewardTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const titleMap: Record<AppTab, string> = {
      roadmap: 'Roadmap',
      focus: 'Focus',
      sos: 'Neuron',
      voice: 'Manifestation',
      profile: 'Profile',
      settings: 'Settings',
    };
    const label = route.isIntercept ? 'Neuron' : titleMap[route.tab] ?? 'Roadmap';
    document.title = `${label} · EloHabit`;
  }, [route.tab, route.isIntercept]);

  const finishSignOut = useCallback(async () => {
    setSignOutPrompt(false);
    const res = await auth.signOut();
    if (res.error) {
      triggerRewardToast('Could not sign out. Try again.');
      return;
    }
    cloud.forgetDevice();
    void clearReminderStatus();
    navigate({ tab: 'roadmap', isIntercept: false }, true);
  }, [auth, cloud, navigate, triggerRewardToast]);

  const handleSignOut = useCallback(async () => {
    if (cloud.hasUnsynced() && !(await cloud.syncNow())) {
      setSignOutPrompt(true);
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
      navigate({ tab, isIntercept: false });
    },
    [navigate]
  );

  const handleOpenInterceptor = useCallback(() => {
    navigate({ tab: 'sos', isIntercept: true });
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
        if (next.comebackRoadmap) {
          next = {
            ...next,
            comebackRoadmap: recordRoadmapDeepMinutes(
              next.comebackRoadmap,
              next.today.date,
              record.durationMinutes
            ),
          };
        }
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

  const handleSaveSlipAutopsy = useCallback((patch: SlipAutopsyPatch) => {
    setState((prev) => ({
      ...prev,
      slipAutopsyPatches: [
        patch,
        ...(prev.slipAutopsyPatches ?? []).filter((p) => p.id !== patch.id),
      ].slice(0, 120),
    }));
  }, []);

  const handleTogglePatchCheckpoint = useCallback(
    (patchId: string, dateKey: string, held: boolean) => {
      setState((prev) => ({
        ...prev,
        slipAutopsyPatches: (prev.slipAutopsyPatches ?? []).map((p) =>
          p.id === patchId ? togglePatchCheckpoint(p, dateKey, held) : p
        ),
      }));
    },
    []
  );

  const handleSaveComebackRoadmap = useCallback((nextRoadmap: ComebackRoadmapState) => {
    setState((prev) => ({
      ...prev,
      comebackRoadmap: nextRoadmap,
    }));
  }, []);

  const handleStartFocusWithTarget = useCallback(
    (minutes: number, label: string) => {
      focusTimer.setDurationSeconds(Math.max(60, Math.round(minutes * 60)));
      if (label.trim()) focusTimer.setTaskName(label.trim());
      handleSelectTab('focus');
    },
    [focusTimer, handleSelectTab]
  );

  useEffect(() => {
    setState((prev) => {
      if (!prev.comebackRoadmap) return prev;
      const evaluated = evaluateReentryFloor(prev.comebackRoadmap, prev.today.date);
      return evaluated === prev.comebackRoadmap ? prev : { ...prev, comebackRoadmap: evaluated };
    });
  }, [state.today.date, state.comebackRoadmap?.startDate]);

  const handleSaveTomorrowStep = useCallback((text: string) => {
    setState((prev) => {
      const dateKey = prev.today.date;
      const rhythms = prev.dailyRhythms ?? {
        shipLogs: [],
        failureResumes: [],
        dailyRituals: {},
      };
      const existing = rhythms.dailyRituals[dateKey] ?? {
        date: dateKey,
        morningCompleted: false,
        priorities: [],
        microSuckHabitId: null,
        availableHours: 4,
        phoneConsumeMinutes: 0,
        shutdownCompleted: false,
        tomorrowInbox: '',
      };
      return {
        ...prev,
        dailyRhythms: {
          ...rhythms,
          dailyRituals: {
            ...rhythms.dailyRituals,
            [dateKey]: {
              ...existing,
              tomorrowInbox: text.slice(0, 500),
            },
          },
        },
      };
    });
  }, []);

  const todayDeepMinutes = useMemo(() => {
    const fromSessions = state.focusSessions
      .filter((s) => {
        if (s.status === 'abandoned' || s.kind === 'nsdr') return false;
        const dt = new Date(s.completedAt);
        const day = Number.isNaN(dt.getTime()) ? s.completedAt.slice(0, 10) : formatDateKey(dt);
        return day === state.today.date;
      })
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const fromRoadmap = state.comebackRoadmap?.deepMinutesByDate[state.today.date] ?? 0;
    return Math.max(fromSessions, fromRoadmap);
  }, [state.focusSessions, state.comebackRoadmap?.deepMinutesByDate, state.today.date]);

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

  const resetInteractionSignals = useCallback(() => {
    if (rewardTimerRef.current !== null) {
      window.clearTimeout(rewardTimerRef.current);
      rewardTimerRef.current = null;
    }
    setRewardToast(null);
  }, []);

  const handleFirstRunComplete = useCallback(
    (plan: QuitPlan, result: OnboardingResult, answers: OnboardingAnswers) => {
      savePickedTarget(null);
      setPickedTarget(null);
      const today = formatDateKey();
      setState((prev) => ({
        ...prev,
        version: 2,
        schemaVersion: 2,
        onboarded: true,
        isWarmupDay: false,
        simulatedHour: null,
        primaryBottleneck: result.primaryBottleneck,
        onboardingSource: result.source,
        onboardingAnswers: answers,
        elo: prev.onboarded ? prev.elo : result.startingElo,
        startingElo: prev.onboarded ? prev.startingElo : result.startingElo,
        honor: prev.onboarded ? prev.honor : STARTING_HONOR,
        streak: prev.onboarded ? prev.streak : 0,
        longestStreak: prev.onboarded ? prev.longestStreak : 0,
        freezes: prev.onboarded ? prev.freezes : STARTING_FREEZES,
        daysElapsed: prev.onboarded ? prev.daysElapsed : 0,
        assignedHabitIds: prev.assignedHabitIds ?? [],
        today: prev.onboarded
          ? prev.today
          : {
              date: today,
              completedDeltas: {},
              randomChallengeHabitId: null,
              randomChallengeBonusDelta: null,
              randomChallengeCompleted: false,
            },
        history: prev.onboarded ? prev.history : [],
        eloSeries: prev.onboarded
          ? prev.eloSeries
          : [{ date: today, elo: result.startingElo, label: 'Start' }],
        lastActiveDate: today,
        quitPlans: startQuitPlan(prev.quitPlans, plan),
      }));
      navigate({ tab: 'roadmap', isIntercept: false }, true);
    },
    [navigate]
  );

  const handleSkipFirstRun = useCallback(() => {
    savePickedTarget(null);
    setPickedTarget(null);
    const today = formatDateKey();
    setState((prev) => ({
      ...prev,
      version: 2,
      schemaVersion: 2,
      onboarded: true,
      isWarmupDay: false,
      lastActiveDate: today,
    }));
    navigate({ tab: 'roadmap', isIntercept: false }, true);
  }, [navigate]);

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

  const handleResetAll = useCallback(() => {
    resetInteractionSignals();
    void clearReminderStatus();
    const fresh = cloud.forgetDevice();
    cloud.replaceCloudWith(fresh);
    navigate({ tab: 'roadmap', isIntercept: false }, true);
  }, [cloud, navigate, resetInteractionSignals]);

  const handleImportState = useCallback(
    (next: UserState) => {
      resetInteractionSignals();
      cloud.replaceCloudWith(next);
      navigate({ tab: 'roadmap', isIntercept: false });
    },
    [cloud, navigate, resetInteractionSignals]
  );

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
          <UrgeInterceptorView
            ruleStatuses={ruleStatuses}
            onUrgeSurfed={handleInterceptUrgeSurfed}
            onRecordSlip={handleInterceptRecordSlip}
            onLogBypass={handleInterceptBypass}
            onAddFailureResume={handleAddFailureResume}
            onOpenVoice={() => handleSelectTab('voice')}
            onOpenFocus={() => handleSelectTab('focus')}
            onReturnToday={() => handleSelectTab('roadmap')}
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
              if (route.isWelcome || state.onboarded) {
                navigate({ tab: 'roadmap', isIntercept: false }, true);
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

  if (!state.onboarded) {
    return (
      <Suspense fallback={<div className="min-h-[100dvh] bg-[#070b1c]" />}>
        <FirstRun
          today={state.today.date}
          initialTarget={pickedTarget}
          onComplete={handleFirstRunComplete}
          onSkip={handleSkipFirstRun}
        />
      </Suspense>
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

  const ambientMode =
    quit.stats?.todayMark === 'clean'
      ? 'complete'
      : localHour < 12
      ? 'morning'
      : localHour < 18
      ? 'midday'
      : 'evening';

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
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onSelectTab={handleSelectTab}
        onOpenEloLedger={openEloLedger}
        onOpenAssistant={openAssistant}
        onSignIn={openAuthModal}
        onRetrySync={retrySync}
      />

      <UpdateReadyBanner visible={pwa.updateAvailable} onRefresh={pwa.applyUpdate} />

      <AppSidebar
        open={sidebarOpen}
        activeTab={route.tab}
        displayName={state.profileCustomization?.displayName ?? auth.user?.displayName ?? null}
        avatarUrl={state.profileCustomization?.avatarDataUrl ?? auth.user?.avatarUrl ?? null}
        role={auth.role}
        elo={Math.round(state.elo)}
        streak={state.streak}
        onClose={closeSidebar}
        onSelectTab={handleSelectTab}
        onOpenInterceptor={handleOpenInterceptor}
        onOpenAssistant={openAssistant}
        onOpenEloLedger={openEloLedger}
        onSignIn={openAuthModal}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
      />

      <CelebrationBurst burstSeq={celebrationSeq} />

      {/* Subtle Reward Feedback Toast */}
      {rewardToast && (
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
        className={`relative z-[1] flex-1 mx-auto w-full px-3 sm:px-6 pt-4 sm:pt-6 pb-28 md:py-6 focus:outline-none ${
          route.tab === 'sos' ? 'max-w-5xl' : 'max-w-3xl'
        } ${isMonkActive ? 'monk-desaturate' : ''}`}
      >
        {route.tab === 'roadmap' && (
          <InstallPromptBanner
            visible={pwa.showBanner}
            canPromptInstall={pwa.canPromptInstall}
            onInstall={() => {
              void pwa.promptInstall().then((outcome) => {
                if (outcome === 'accepted') triggerRewardToast('EloHabit installed');
                else if (outcome === 'unavailable') setInstallGuideOpen(true);
              });
            }}
            onOpenGuide={() => setInstallGuideOpen(true)}
            onDismiss={pwa.dismissBanner}
          />
        )}
        {route.tab !== 'focus' && (
          <FloatingFocusBar
            timer={focusTimer}
            onOpenFocus={() => handleSelectTab('focus')}
          />
        )}
        <ViewErrorBoundary resetKey={`${route.tab}-${route.isIntercept}`}>
          <Suspense fallback={<ViewFallback />}>
            {route.tab === 'roadmap' && (
              <ComebackRoadmapView
                roadmap={state.comebackRoadmap}
                today={state.today.date}
                todayDeepMinutes={todayDeepMinutes}
                simulatedHour={state.simulatedHour}
                initialTomorrowStep={state.dailyRhythms?.dailyRituals[state.today.date]?.tomorrowInbox ?? ''}
                onSaveTomorrowStep={handleSaveTomorrowStep}
                onSaveRoadmap={handleSaveComebackRoadmap}
                onStartFocusWithTarget={handleStartFocusWithTarget}
                onOpenNeuron={() => handleSelectTab('sos')}
                onOpenFocus={() => handleSelectTab('focus')}
                onOpenManifestation={() => handleSelectTab('voice')}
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
                todayDeepMinutes={todayDeepMinutes}
              />
            )}

            {route.tab === 'sos' && (
              <UrgeSosView
                quit={quit}
                logs={state.urgeLogs}
                voiceNotes={state.voiceNotes}
                userId={auth.user?.id ?? null}
                todayDate={state.today.date}
                initialTrigger={sosInitialTrigger}
                onLogUrge={handleLogUrge}
                onPractice={openPractice}
                onNewPlan={openSetup}
                onGoToFocus={() => handleSelectTab('focus')}
                onOpenAssistant={openAssistant}
                onOpenManifestation={() => handleSelectTab('voice')}
                onExit={() => handleSelectTab('roadmap')}
                onOpenInterceptor={handleOpenInterceptor}
                onStartWave={openWave}
                slipAutopsyPatches={state.slipAutopsyPatches}
                onSaveAutopsy={handleSaveSlipAutopsy}
                onTogglePatchCheckpoint={handleTogglePatchCheckpoint}
              />
            )}

            {route.tab === 'voice' && (
              <ManifestationView
                notes={state.voiceNotes}
                roadmapDay={quit.stats ? quit.stats.cleanTotal : null}
                roadmapStage={quit.stats ? quit.stats.stage.name : null}
                userId={auth.user?.id ?? null}
                role={auth.role}
                onSignIn={openAuthModal}
                onAddNote={handleAddVoiceNote}
                onDeleteNote={handleDeleteVoiceNote}
                onOpenNeuron={() => handleSelectTab('sos')}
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
                onOpenRoadmap={() => handleSelectTab('sos')}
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
                roadOpen={roadOpenForAlerts}
                hasActivePlan={hasActivePlanForAlerts}
                onSyncNow={retrySync}
                onSignIn={openAuthModal}
                onSignOut={() => void handleSignOut()}
                onUpdateCircadian={handleUpdateCircadian}
                onRerunOnboarding={() => openSetup(null)}
                onPreviewOutstandTour={handlePreviewOutstandTour}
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
              handleSelectTab('sos');
            }}
          />
        </Suspense>
      )}

      {wave && (
        <Suspense fallback={null}>
          <UrgeWave
            plan={quit.plan}
            voiceNotes={state.voiceNotes}
            userId={auth.user?.id ?? null}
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
            onGoToFocus={() => handleSelectTab('focus')}
            onClose={() => setWave(null)}
          />
        </Suspense>
      )}

      {slipOpen && quit.plan && quit.stats && (
        <SlipDialog plan={quit.plan} stats={quit.stats} onSave={quit.actions.slip} onSaveAutopsy={handleSaveSlipAutopsy} onClose={() => setSlipOpen(false)} />
      )}

      {quit.moment !== null && !wave && !setup && !slipOpen && route.tab === 'sos' && (
        <Suspense fallback={null}>
          <MorningMoment
            key={quit.moment}
            day={quit.moment}
            onClose={() => quit.moment !== null && quit.actions.celebrate(quit.moment)}
          />
        </Suspense>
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
            isRecalibrating: false,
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
                installGuideOpen ||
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
              activeTab={route.tab}
              isLight={phaseInfo.resolvedTheme === 'daylight'}
              focusState={{
                running: focusTimer.running,
                taskName: focusTimer.taskName,
                secondsLeft: focusTimer.secondsLeft,
                todayDeepMinutes,
              }}
              onUpdateUserState={(nextState, toastText) => {
                stateRef.current = nextState;
                setState(nextState);
                if (toastText) triggerRewardToast(toastText);
              }}
              onStartFocus={({ minutes, taskName, soundPreset, autoStart }) => {
                focusTimer.startWithConfig({
                  seconds: Math.max(60, Math.round(minutes * 60)),
                  taskName,
                  soundPreset,
                  autoStart,
                });
              }}
              onControlFocus={(command) => {
                if (command === 'pause') focusTimer.pauseTimer();
                else if (command === 'resume') focusTimer.resumeTimer();
                else focusTimer.resetTimer();
              }}
              onOpenTab={handleSelectTab}
              onOpenModal={(target) => {
                if (target === 'urge_wave') openWave();
                else if (target === 'urge_interceptor') navigate({ tab: 'sos', isIntercept: true });
                else if (target === 'elo_ledger') openEloLedger();
                else if (target === 'install_guide') setInstallGuideOpen(true);
              }}
              onMarkQuitClean={() => {
                if (quit.plan) {
                  quit.actions.markClean(stateRef.current.today.date);
                  triggerRewardToast('Clean day saved locally');
                }
              }}
              onClose={() => setAssistantOpen(false)}
            />
          </Suspense>
        </ViewErrorBoundary>
      )}

      <InstallGuideModal
        open={installGuideOpen}
        platform={pwa.platform}
        canPromptInstall={pwa.canPromptInstall}
        onClose={() => setInstallGuideOpen(false)}
        onPromptInstall={() => {
          void pwa.promptInstall().then((outcome) => {
            if (outcome === 'accepted') triggerRewardToast('EloHabit installed');
          });
        }}
      />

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
