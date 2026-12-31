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
  /** Fire phone alert when a Focus Timer finishes */
  focusAlertEnabled: boolean;
}

const STORAGE_KEY = 'elohabit_daily_reminder_v1';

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
      time:
        typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)
          ? parsed.time
          : DEFAULT_REMINDER_PREFS.time,
      lastSentDate: typeof parsed.lastSentDate === 'string' ? parsed.lastSentDate : null,
      eveningEnabled:
        typeof parsed.eveningEnabled === 'boolean'
          ? parsed.eveningEnabled
          : DEFAULT_REMINDER_PREFS.eveningEnabled,
      eveningTime:
        typeof parsed.eveningTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.eveningTime)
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
        const ready = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<ServiceWorkerRegistration | null>((resolve) =>
            window.setTimeout(() => resolve(reg?.active ? reg : null), 4000)
          ),
        ]);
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
    return true;
  } catch {
    return false;
  }
}

/** Read by public/sw.js, which cannot see localStorage. Keep the two names in step. */
const REMINDER_CACHE = 'reminder-status-v1';
const REMINDER_STATUS_URL = '/__reminder-status.json';

/** Tell the background worker whether today's roadmap check-in is still open. */
export async function shareReminderStatus(roadOpen: boolean, todayKey: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const prefs = loadReminderPrefs();
  const status = JSON.stringify({
    enabled: prefs.enabled && prefs.eveningEnabled,
    time: prefs.eveningTime,
    sentDate: prefs.lastEveningSentDate,
    date: todayKey,
    pending: roadOpen ? 1 : 0,
    roadOpen,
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
let lastSharedStatus = '';

/** Ask the worker to keep a copy of every app file, so all screens open offline. */
export async function cacheAppForOffline(): Promise<void> {
  const reg = await ensureServiceWorker();
  reg?.active?.postMessage({ type: 'cache-app' });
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
      reason: 'This browser does not support notifications. Try Chrome or install the app on your Home Screen.',
    };
  }
  if (Notification.permission !== 'granted') {
    return {
      ok: false,
      reason: 'Allow notifications in your browser or site settings first.',
    };
  }

  const swOptions: NotificationOptions & {
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  } = {
    body,
    icon: '/icons/app-icon-192.png',
    badge: '/icons/app-icon-192.png',
    tag: extra.tag || 'elohabit-daily-reminder',
    data: { url: extra.url || '/' },
    vibrate: extra.urgent ? [180, 80, 180, 80, 180] : [120, 60, 120],
    actions: extra.actions ?? [
      { action: 'open-neuron', title: 'Open Neuron' },
      { action: 'open-urge', title: 'Neuron' },
    ],
  };

  if ('serviceWorker' in navigator) {
    try {
      const reg = await ensureServiceWorker();
      if (reg && typeof reg.showNotification === 'function') {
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
      icon: '/icons/app-icon-192.png',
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
        reason: 'Please reload the page once so reminders can activate, then tap Test again.',
      };
    }
    return {
      ok: false,
      reason: 'Could not send notification on this browser. Check your device notification settings.',
    };
  }
}

export function isTimeReached(targetHHMM: string, now: Date = new Date()): boolean {
  const [targetH, targetM] = targetHHMM.split(':').map(Number);
  if (!Number.isFinite(targetH) || !Number.isFinite(targetM)) return false;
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
  if (!supportsNotifications() || Notification.permission !== 'granted') return null;

  // 1. Evening Lamp Check-In (takes priority late in the day if today has no answer yet)
  if (
    prefs.enabled &&
    prefs.eveningEnabled &&
    prefs.lastEveningSentDate !== todayKey &&
    isTimeReached(prefs.eveningTime, now)
  ) {
    const res = await sendHabitNotification('How was today?', "One tap lights today's lamp.", {
      url: '/neuron',
      tag: 'elohabit-evening-streak',
      actions: [
        { action: 'open-neuron', title: 'Open Neuron' },
        { action: 'open-manifestation', title: 'Manifestation' },
      ],
    });
    if (res.ok) {
      saveReminderPrefs({ ...prefs, lastEveningSentDate: todayKey });
      return 'evening';
    }
  }

  // 2. Morning Kickoff Reminder
  if (prefs.enabled && prefs.lastSentDate !== todayKey && isTimeReached(prefs.time, now)) {
    const res = await sendHabitNotification(
      'New day on your road',
      'Check your next step and keep the lamps moving toward morning.',
      {
        url: '/neuron',
        tag: 'elohabit-morning-kickoff',
        actions: [
          { action: 'open-neuron', title: 'Open Neuron' },
          { action: 'open-focus', title: 'Start Focus' },
        ],
      }
    );
    if (res.ok) {
      saveReminderPrefs({ ...prefs, lastSentDate: todayKey });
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

/** Fires a celebration notification when a Focus Timer completes while user is in another tab/app. */
export async function sendFocusCompleteNotification(minutes: number): Promise<void> {
  const prefs = loadReminderPrefs();
  if (!prefs.focusAlertEnabled) return;
  if (!supportsNotifications() || Notification.permission !== 'granted') return;
  await sendHabitNotification(
    'Focus session finished',
    `${minutes} minutes done. Time for a break.`,
    {
      url: '/focus',
      tag: 'elohabit-focus-complete',
      actions: [
        { action: 'open-focus', title: 'View Focus' },
        { action: 'open-roadmap', title: 'Open roadmap' },
      ],
    }
  );
}
