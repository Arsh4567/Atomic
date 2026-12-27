export interface DailyReminderPrefs {
  /** Morning kickoff reminder toggle */
  enabled: boolean;
  /** 24-hour HH:MM string for Morning kickoff, e.g. "07:30" */
  time: string;
  lastSentDate: string | null;
  /** Evening streak-saver warning toggle (fires only if habits are still pending) */
  eveningEnabled: boolean;
  /** 24-hour HH:MM string for Evening streak-saver, e.g. "21:30" */
  eveningTime: string;
  lastEveningSentDate: string | null;
  /** Show remaining habit count on Home Screen app icon badge */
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
            window.setTimeout(() => resolve(reg.active ? reg : null), 4000)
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

/** Update or clear the Home Screen app icon badge count (remaining habits today). */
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
    data: { url: extra.url || '/today' },
    vibrate: extra.urgent ? [180, 80, 180, 80, 180] : [120, 60, 120],
    actions: extra.actions ?? [
      { action: 'open-today', title: 'Open Today' },
      { action: 'open-urge', title: 'Urge SOS' },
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
 * Smart dual-slot reminder checker (Morning Kickoff + Evening Streak-Saver before midnight).
 * Returns which reminder fired ('morning' | 'evening' | null).
 */
export async function checkAndFireSmartReminders(
  pendingCount: number,
  streakDays: number,
  todayKey: string,
  now: Date = new Date()
): Promise<'morning' | 'evening' | null> {
  if (pendingCount <= 0) return null;
  const prefs = loadReminderPrefs();
  if (!supportsNotifications() || Notification.permission !== 'granted') return null;

  // 1. Evening Streak-Saver Warning (takes priority late in the day if habits are still left)
  if (
    prefs.enabled &&
    prefs.eveningEnabled &&
    prefs.lastEveningSentDate !== todayKey &&
    isTimeReached(prefs.eveningTime, now)
  ) {
    const streakText =
      streakDays > 0 ? ` Protect your ${streakDays}-day streak before midnight!` : ' Finish before midnight!';
    const res = await sendHabitNotification(
      'Streak-Saver Warning',
      pendingCount === 1
        ? `1 habit left today.${streakText}`
        : `${pendingCount} habits left today.${streakText}`,
      {
        url: '/today',
        tag: 'elohabit-evening-streak',
        urgent: true,
        actions: [
          { action: 'open-today', title: 'Finish Now' },
          { action: 'open-focus', title: 'Start Focus' },
        ],
      }
    );
    if (res.ok) {
      saveReminderPrefs({ ...prefs, lastEveningSentDate: todayKey });
      return 'evening';
    }
  }

  // 2. Morning Kickoff Reminder
  if (prefs.enabled && prefs.lastSentDate !== todayKey && isTimeReached(prefs.time, now)) {
    const res = await sendHabitNotification(
      'EloHabit Morning Kickoff',
      pendingCount === 1
        ? 'You have 1 quick habit today. Knock it out early.'
        : `You have ${pendingCount} habits today. Start with one small win.`,
      {
        url: '/today',
        tag: 'elohabit-morning-kickoff',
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
  pendingCount: number,
  todayKey: string
): Promise<boolean> {
  const fired = await checkAndFireSmartReminders(pendingCount, 0, todayKey);
  return fired !== null;
}

/** Fires a celebration notification when a Focus Timer completes while user is in another tab/app. */
export async function sendFocusCompleteNotification(minutes: number): Promise<void> {
  const prefs = loadReminderPrefs();
  if (!prefs.focusAlertEnabled) return;
  if (!supportsNotifications() || Notification.permission !== 'granted') return;
  await sendHabitNotification(
    'Focus Sprint Complete!',
    `You locked in for ${minutes} minutes. Open EloHabit to log your win and claim XP.`,
    {
      url: '/focus',
      tag: 'elohabit-focus-complete',
      actions: [
        { action: 'open-focus', title: 'View Focus' },
        { action: 'open-today', title: 'Open Today' },
      ],
    }
  );
}
