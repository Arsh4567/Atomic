import { registerSwUpdateTracker } from '../hooks/usePwaInstall';

export interface DailyReminderPrefs {
  /** Morning kickoff reminder toggle */
  enabled: boolean;
  /** 24-hour HH:MM string for Morning kickoff, e.g. "07:30" */
  time: string;
  lastSentDate: string | null;
  /** Evening check-in warning toggle (fires only if today's roadmap day is still open) */
  eveningEnabled: boolean;
  /** 24-hour HH:MM string for Evening check-in, e.g. "21:30" */
  eveningTime: string;
  lastEveningSentDate: string | null;
  /** Show badge on Home Screen app icon when today's roadmap check-in is open */
  appBadgeEnabled: boolean;
  /** Fire alert when a Focus Timer finishes */
  focusAlertEnabled: boolean;
}

const STORAGE_KEY = 'elohabit_daily_reminder_v1';
const REMINDER_ICON = '/icons/app-icon-192.png?v=2';
const REMINDER_BADGE = '/icons/badge-96.png?v=1';

export const DEFAULT_REMINDER_PREFS: DailyReminderPrefs = {
  enabled: false,
  time: '07:30',
  lastSentDate: null,
  eveningEnabled: true,
  eveningTime: '21:30',
  lastEveningSentDate: null,
  appBadgeEnabled: true,
  focusAlertEnabled: true,
};

let swPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let periodicSyncActive = false;

/** Strictly validates 24-hour HH:MM strings (00:00–23:59). */
export function isValidHHMM(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function supportsNotifications(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function supportsAppBadge(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void> }).setAppBadge ===
      'function'
  );
}

export function supportsPeriodicSync(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof ServiceWorkerRegistration !== 'undefined' &&
    'periodicSync' in ServiceWorkerRegistration.prototype
  );
}

export function isPeriodicSyncRegistered(): boolean {
  return periodicSyncActive;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIpadOs = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPad|iPhone|iPod/.test(ua) || isIpadOs;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!supportsNotifications()) return 'unsupported';
  return Notification.permission;
}

export function loadReminderPrefs(): DailyReminderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_PREFS };
    const parsed = JSON.parse(raw) as Partial<DailyReminderPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      time: isValidHHMM(parsed.time) ? parsed.time : DEFAULT_REMINDER_PREFS.time,
      lastSentDate: typeof parsed.lastSentDate === 'string' ? parsed.lastSentDate : null,
      eveningEnabled:
        typeof parsed.eveningEnabled === 'boolean'
          ? parsed.eveningEnabled
          : DEFAULT_REMINDER_PREFS.eveningEnabled,
      eveningTime: isValidHHMM(parsed.eveningTime)
        ? parsed.eveningTime
        : DEFAULT_REMINDER_PREFS.eveningTime,
      lastEveningSentDate:
        typeof parsed.lastEveningSentDate === 'string' ? parsed.lastEveningSentDate : null,
      appBadgeEnabled:
        typeof parsed.appBadgeEnabled === 'boolean'
          ? parsed.appBadgeEnabled
          : DEFAULT_REMINDER_PREFS.appBadgeEnabled,
      focusAlertEnabled:
        typeof parsed.focusAlertEnabled === 'boolean'
          ? parsed.focusAlertEnabled
          : DEFAULT_REMINDER_PREFS.focusAlertEnabled,
    };
  } catch {
    return { ...DEFAULT_REMINDER_PREFS };
  }
}

export function saveReminderPrefs(prefs: DailyReminderPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

/**
 * Registers the PWA Service Worker needed by Android Chrome/Brave & installed PWAs
 * for rich notifications, deep-link clicks, offline shell, and periodic sync.
 */
export function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swPromise) {
    swPromise = (async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        registerSwUpdateTracker(reg);
        const ready = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<ServiceWorkerRegistration | null>((resolve) =>
            window.setTimeout(() => resolve(reg?.active ? reg : null), 4000)
          ),
        ]);
        if (ready) registerSwUpdateTracker(ready);
        return ready ?? reg;
      } catch (err) {
        console.warn('Service worker registration failed:', err);
        swPromise = null;
        return null;
      }
    })();
  }
  return swPromise;
}

/** Best-effort registration of Periodic Background Sync on installed Android Chrome/Brave PWAs. */
export async function registerPeriodicReminderSync(): Promise<boolean> {
  try {
    const reg = await ensureServiceWorker();
    if (!reg) return false;
    const periodicSync = (
      reg as ServiceWorkerRegistration & {
        periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
      }
    ).periodicSync;
    if (!periodicSync) return false;
    await periodicSync.register('elohabit-streak-check', {
      minInterval: 4 * 60 * 60 * 1000, // 4 hours
    });
    periodicSyncActive = true;
    return true;
  } catch {
    periodicSyncActive = false;
    return false;
  }
}

/** Read by public/sw.js, which cannot see localStorage. Keep the two names in step. */
const REMINDER_CACHE = 'reminder-status-v1';
const REMINDER_STATUS_URL = '/__reminder-status.json';
let lastSharedStatus = '';

/** Tell the background worker whether today's roadmap check-in is still open and current schedule. */
export async function shareReminderStatus(
  roadOpen: boolean,
  todayKey: string,
  hasActivePlan = roadOpen
): Promise<void> {
  if (typeof caches === 'undefined') return;
  const prefs = loadReminderPrefs();
  const status = JSON.stringify({
    enabled: prefs.enabled,
    morningEnabled: prefs.enabled,
    morningTime: prefs.time,
    eveningEnabled: prefs.enabled && prefs.eveningEnabled,
    eveningTime: prefs.eveningTime,
    time: prefs.eveningTime,
    sentMorningDate: prefs.lastSentDate,
    sentEveningDate: prefs.lastEveningSentDate,
    sentDate: prefs.lastEveningSentDate,
    date: todayKey,
    pending: roadOpen ? 1 : 0,
    roadOpen,
    hasActivePlan,
  });
  if (status === lastSharedStatus) return;
  try {
    const cache = await caches.open(REMINDER_CACHE);
    await cache.put(REMINDER_STATUS_URL, new Response(status));
    lastSharedStatus = status;
  } catch {
    // Private mode or no storage left: background reminders just stay quiet
  }
}

/** Clear local reminder prefs and cached SW reminder status (used on sign-out / account reset). */
export async function clearReminderStatus(): Promise<void> {
  lastSharedStatus = '';
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  if (typeof caches !== 'undefined') {
    await caches.delete(REMINDER_CACHE).catch(() => undefined);
  }
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      reg?.active?.postMessage({ type: 'clear-reminder-status' });
    } catch {
      // ignore SW messaging errors
    }
  }
  await updateAppIconBadge(0);
}

/** Ask the worker to keep a copy of every app file, so all screens open offline. */
export async function cacheAppForOffline(): Promise<void> {
  const reg = await ensureServiceWorker();
  if (!reg) return;
  if (reg.active) {
    reg.active.postMessage({ type: 'cache-app' });
    return;
  }
  const worker = reg.installing ?? reg.waiting;
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') {
      worker.postMessage({ type: 'cache-app' });
    }
  });
}

/** Update or clear the Home Screen app icon badge count (1 when today's roadmap check-in is open, 0 when done). */
export async function updateAppIconBadge(pendingCount: number): Promise<void> {
  if (!supportsAppBadge()) return;
  const prefs = loadReminderPrefs();
  const nav = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (!prefs.appBadgeEnabled || pendingCount <= 0) {
      await nav.clearAppBadge?.();
    } else {
      await nav.setAppBadge?.(pendingCount);
    }
  } catch {
    // Ignore unsupported platform badge errors
  }
}

export async function requestReminderPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!supportsNotifications()) return 'unsupported';
  if (Notification.permission === 'granted') {
    void ensureServiceWorker().then(() => registerPeriodicReminderSync());
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      void ensureServiceWorker().then(() => registerPeriodicReminderSync());
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export interface SendNotificationResult {
  ok: boolean;
  reason?: string;
}

export interface HabitNotificationOptions {
  url?: string;
  tag?: string;
  urgent?: boolean;
  renotify?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

/**
 * Displays a rich notification using ServiceWorkerRegistration.showNotification() first
 * (required on Android Chrome/Brave & installed PWAs), falling back to `new Notification()`.
 */
export async function sendHabitNotification(
  title: string,
  body: string,
  extra: HabitNotificationOptions = {}
): Promise<SendNotificationResult> {
  if (!supportsNotifications()) {
    return {
      ok: false,
      reason: isIosDevice()
        ? 'On iPhone/iPad, tap Share → “Add to Home Screen” first to unlock notifications.'
        : 'This browser does not support notifications. Try Chrome or install EloHabit on your Home Screen.',
    };
  }
  if (Notification.permission !== 'granted') {
    return {
      ok: false,
      reason:
        Notification.permission === 'denied'
          ? 'Notifications are blocked. Open your browser site settings for EloHabit and set Notifications to Allow.'
          : 'Allow notifications first to turn on reminders.',
    };
  }

  const swOptions: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
    timestamp?: number;
    actions?: Array<{ action: string; title: string }>;
  } = {
    body,
    icon: REMINDER_ICON,
    badge: REMINDER_BADGE,
    tag: extra.tag || 'elohabit-daily-reminder',
    renotify: extra.renotify ?? false,
    timestamp: Date.now(),
    data: { url: extra.url || '/' },
    vibrate: extra.urgent ? [180, 80, 180, 80, 180] : [120, 60, 120],
    actions: extra.actions ?? [
      { action: 'open-neuron', title: 'Open Neuron' },
      { action: 'open-focus', title: 'Start Focus' },
    ],
  };

  if ('serviceWorker' in navigator) {
    try {
      const reg = await ensureServiceWorker();
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, swOptions);
        return { ok: true };
      }
    } catch (err) {
      console.warn('SW showNotification failed:', err);
    }
  }

  try {
    new Notification(title, {
      body,
      icon: REMINDER_ICON,
      badge: REMINDER_BADGE,
      tag: swOptions.tag,
      data: swOptions.data,
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('Notification fallback failed:', msg);
    if (/illegal constructor|service\s*worker/i.test(msg)) {
      return {
        ok: false,
        reason: 'Please reload the page once so reminders can activate, then tap Send a test again.',
      };
    }
    return {
      ok: false,
      reason: 'Could not send notification on this browser. Check your device notification settings.',
    };
  }
}

export function isTimeReached(targetHHMM: string, now: Date = new Date()): boolean {
  if (!isValidHHMM(targetHHMM)) return false;
  const [targetH, targetM] = targetHHMM.split(':').map(Number);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  return currentMins >= targetH * 60 + targetM;
}

/**
 * Smart dual-slot roadmap reminder checker (Morning Kickoff + Evening Lamp Check-In).
 * Tied strictly to whether today's active roadmap day check-in is still open.
 * Never names what the user is quitting so lock screens stay private.
 */
export async function checkAndFireSmartReminders(
  roadOpen: boolean,
  todayKey: string,
  now: Date = new Date()
): Promise<'morning' | 'evening' | null> {
  if (!roadOpen) return null;
  const prefs = loadReminderPrefs();
  if (!prefs.enabled) return null;
  if (!supportsNotifications() || Notification.permission !== 'granted') return null;

  const eveningDue =
    prefs.eveningEnabled &&
    prefs.lastEveningSentDate !== todayKey &&
    isTimeReached(prefs.eveningTime, now);

  // 1. Evening Lamp Check-In (takes priority late in the day; also skips stale morning nag)
  if (eveningDue) {
    const res = await sendHabitNotification('How was today?', "One tap lights today's lamp.", {
      url: '/neuron',
      tag: 'elohabit-evening-streak',
      actions: [
        { action: 'open-neuron', title: 'Check in' },
        { action: 'dismiss', title: 'Later' },
      ],
    });
    if (res.ok) {
      const latest = loadReminderPrefs();
      saveReminderPrefs({
        ...latest,
        lastEveningSentDate: todayKey,
        lastSentDate: latest.lastSentDate ?? todayKey,
      });
      return 'evening';
    }
    return null;
  }

  // 2. Morning Kickoff Reminder (only before evening window if evening is enabled)
  const beforeEvening = !prefs.eveningEnabled || !isTimeReached(prefs.eveningTime, now);
  if (beforeEvening && prefs.lastSentDate !== todayKey && isTimeReached(prefs.time, now)) {
    const res = await sendHabitNotification(
      'New day on your road',
      'Check your next step and keep the lamps moving toward morning.',
      {
        url: '/neuron',
        tag: 'elohabit-morning-kickoff',
        actions: [
          { action: 'open-neuron', title: 'Open road' },
          { action: 'open-focus', title: 'Start Focus' },
        ],
      }
    );
    if (res.ok) {
      const latest = loadReminderPrefs();
      saveReminderPrefs({ ...latest, lastSentDate: todayKey });
      return 'morning';
    }
  }

  return null;
}

/** Backwards-compatible wrapper for checkAndFireDailyReminder */
export async function checkAndFireDailyReminder(
  roadOpen: boolean,
  todayKey: string
): Promise<boolean> {
  const fired = await checkAndFireSmartReminders(roadOpen, todayKey);
  return fired !== null;
}

/**
 * Fires a completion notification when a Focus Timer finishes while the user is
 * in another tab, app, or browser window.
 */
export async function sendFocusCompleteNotification(
  minutes: number,
  options: { force?: boolean } = {}
): Promise<SendNotificationResult> {
  const prefs = loadReminderPrefs();
  if (!prefs.focusAlertEnabled) return { ok: false, reason: 'Focus alerts are turned off.' };
  if (!supportsNotifications() || Notification.permission !== 'granted') {
    return { ok: false, reason: 'Notifications are not allowed yet.' };
  }

  // Avoid spamming an OS banner when the user is actively staring at the app window
  if (
    !options.force &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible' &&
    typeof document.hasFocus === 'function' &&
    document.hasFocus()
  ) {
    return { ok: false, reason: 'Skipped while app is focused.' };
  }

  return sendHabitNotification(
    'Focus session finished',
    `${minutes} minute${minutes === 1 ? '' : 's'} done. Time for a break.`,
    {
      url: '/focus',
      tag: 'elohabit-focus-complete',
      renotify: true,
      urgent: true,
      actions: [
        { action: 'open-focus', title: 'View Focus' },
        { action: 'open-roadmap', title: 'Open roadmap' },
      ],
    }
  );
}
