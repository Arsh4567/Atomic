import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'elohabit_pwa_install_dismissed_v1';

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(mq || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebkit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebkit && !isOtherIosBrowser;
}

// Module-level store so `beforeinstallprompt` is captured at app boot even before
// lazy-loaded routes like SettingsView mount.
let listenersBound = false;
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

export function initPwaInstallListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  sharedIsInstalled = isStandaloneMode();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    sharedIsInstalled = isStandaloneMode();
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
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
}

initPwaInstallListeners();

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? sharedIsInstalled || isStandaloneMode() : false
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    initPwaInstallListeners();
    const sync = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setIsInstalled(sharedIsInstalled || isStandaloneMode());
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
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const iosGuideAvailable = !isInstalled && isIosSafari();
  const canPromptInstall = !isInstalled && deferredPrompt !== null;

  return {
    isInstalled,
    canPromptInstall,
    iosGuideAvailable,
    showBanner: !isInstalled && !dismissed && (canPromptInstall || iosGuideAvailable),
    promptInstall,
    dismissBanner,
  };
}
