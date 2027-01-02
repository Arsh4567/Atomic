import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPlatform =
  | 'ios-safari'
  | 'ios-other'
  | 'android-chromium'
  | 'desktop-chromium'
  | 'desktop-safari'
  | 'firefox'
  | 'other';

const DISMISS_KEY = 'elohabit_pwa_install_dismissed_v1';
const DISMISS_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModes = [
    '(display-mode: standalone)',
    '(display-mode: minimal-ui)',
    '(display-mode: fullscreen)',
  ];
  const mqMatch = displayModes.some((q) => Boolean(window.matchMedia?.(q)?.matches));
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const androidAppReferrer =
    typeof document !== 'undefined' && document.referrer.startsWith('android-app://');
  return mqMatch || iosStandalone || androidAppReferrer;
}

export function detectInstallPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  const isIpadOs = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  const isIos = /iPad|iPhone|iPod/.test(ua) || isIpadOs;
  const isAndroid = /Android/i.test(ua);
  const isFirefox = /Firefox|FxiOS/i.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
  const isWebkit = /WebKit/i.test(ua);
  const isChromium = /Chrome|Chromium|Edg|OPR|Brave|SamsungBrowser/i.test(ua) && !isFirefox;

  if (isIos) {
    return isWebkit && !isOtherIosBrowser ? 'ios-safari' : 'ios-other';
  }
  if (isAndroid) {
    return isChromium ? 'android-chromium' : isFirefox ? 'firefox' : 'other';
  }
  if (/Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua)) {
    return 'desktop-safari';
  }
  if (isChromium) return 'desktop-chromium';
  if (isFirefox) return 'firefox';
  return 'other';
}

function readDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    if (raw === '1') return true;
    const until = Number(raw);
    return Number.isFinite(until) && Date.now() < until;
  } catch {
    return false;
  }
}

// Module-level store so `beforeinstallprompt`, dismiss state, online state, and
// waiting service worker updates stay synchronized across the whole app.
let listenersBound = false;
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let sharedDismissed = false;
let sharedOnline = true;
let sharedUpdateWaiting: ServiceWorker | null = null;
let sharedOfflineReady = false;
let swUpdateHooked = false;
let reloadingForUpdate = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

function trackRegistration(reg: ServiceWorkerRegistration) {
  if (reg.waiting && navigator.serviceWorker.controller) {
    sharedUpdateWaiting = reg.waiting;
    notifySubscribers();
  }
  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        sharedUpdateWaiting = reg.waiting ?? installing;
        notifySubscribers();
      }
    });
  });
}

function bindSwUpdateListeners() {
  if (swUpdateHooked || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  swUpdateHooked = true;

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'offline-ready') {
      sharedOfflineReady = true;
      notifySubscribers();
    }
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForUpdate) {
      reloadingForUpdate = false;
      window.location.reload();
    }
  });

  void navigator.serviceWorker
    .getRegistration('/')
    .then((reg) => {
      if (reg) trackRegistration(reg);
    })
    .catch(() => undefined);
}

export function registerSwUpdateTracker(reg: ServiceWorkerRegistration | null): void {
  if (!reg || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  bindSwUpdateListeners();
  trackRegistration(reg);
}

export function initPwaInstallListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  sharedIsInstalled = isStandaloneMode();
  sharedDismissed = readDismissed();
  sharedOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    sharedIsInstalled = isStandaloneMode();
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    try {
      localStorage.removeItem(DISMISS_KEY);
    } catch {
      // ignore storage errors
    }
    notifySubscribers();
  });

  window.addEventListener('online', () => {
    sharedOnline = true;
    notifySubscribers();
  });

  window.addEventListener('offline', () => {
    sharedOnline = false;
    notifySubscribers();
  });

  const mq = window.matchMedia?.('(display-mode: standalone)');
  if (mq && typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', (e) => {
      sharedIsInstalled = e.matches || isStandaloneMode();
      if (sharedIsInstalled) sharedDeferredPrompt = null;
      notifySubscribers();
    });
  }

  bindSwUpdateListeners();
}

initPwaInstallListeners();

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? sharedIsInstalled || isStandaloneMode() : false
  );
  const [dismissed, setDismissed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? sharedDismissed || readDismissed() : false
  );
  const [isOnline, setIsOnline] = useState<boolean>(() => sharedOnline);
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(
    () => sharedUpdateWaiting !== null
  );
  const [offlineReady, setOfflineReady] = useState<boolean>(() => sharedOfflineReady);

  useEffect(() => {
    initPwaInstallListeners();
    const sync = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(sharedIsInstalled || isStandaloneMode());
      setDismissed(sharedDismissed);
      setIsOnline(sharedOnline);
      setUpdateAvailable(sharedUpdateWaiting !== null);
      setOfflineReady(sharedOfflineReady);
    };
    sync();
    subscribers.add(sync);
    return () => {
      subscribers.delete(sync);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = sharedDeferredPrompt;
    if (!promptEvent) return 'unavailable';
    // A BeforeInstallPromptEvent can only be invoked once in Chromium.
    sharedDeferredPrompt = null;
    notifySubscribers();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        notifySubscribers();
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, []);

  const dismissBanner = useCallback(() => {
    sharedDismissed = true;
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_SNOOZE_MS));
    } catch {
      // ignore storage errors
    }
    notifySubscribers();
  }, []);

  const applyUpdate = useCallback(() => {
    const waiting = sharedUpdateWaiting;
    sharedUpdateWaiting = null;
    notifySubscribers();
    if (!waiting) {
      if (navigator.onLine) window.location.reload();
      return;
    }
    reloadingForUpdate = true;
    waiting.postMessage({ type: 'skip-waiting' });
    // Safety fallback if controllerchange does not fire quickly
    window.setTimeout(() => {
      if (reloadingForUpdate) {
        reloadingForUpdate = false;
        window.location.reload();
      }
    }, 2000);
  }, []);

  const platform = detectInstallPlatform();
  const iosGuideAvailable = !isInstalled && (platform === 'ios-safari' || platform === 'ios-other');
  const canPromptInstall = !isInstalled && deferredPrompt !== null;

  return {
    platform,
    isInstalled,
    isOnline,
    offlineReady,
    updateAvailable,
    canPromptInstall,
    iosGuideAvailable,
    showBanner: !isInstalled && !dismissed && (canPromptInstall || iosGuideAvailable),
    promptInstall,
    dismissBanner,
    applyUpdate,
  };
}
