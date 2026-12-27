export interface DailyReminderPrefs {
  enabled: boolean;
  /** 24-hour HH:MM string, e.g. "07:00" or "18:30" */
  time: string;
  lastSentDate: string | null;
}

const STORAGE_KEY = 'elohabit_daily_reminder_v1';

const DEFAULT_PREFS: DailyReminderPrefs = {
  enabled: false,
  time: '07:30',
  lastSentDate: null,
};

let swPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function supportsNotifications(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!supportsNotifications()) return 'unsupported';
  return Notification.permission;
}

export function loadReminderPrefs(): DailyReminderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<DailyReminderPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      time:
        typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)
          ? parsed.time
          : DEFAULT_PREFS.time,
      lastSentDate: typeof parsed.lastSentDate === 'string' ? parsed.lastSentDate : null,
    };
  } catch {
    return { ...DEFAULT_PREFS };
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
 * Registers the lightweight service worker needed by Android Chrome & PWAs
 * to display notifications via ServiceWorkerRegistration.showNotification().
 */
export function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swPromise) {
    swPromise = (async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        // Wait for active registration, but never hang indefinitely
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

export async function requestReminderPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!supportsNotifications()) return 'unsupported';
  if (Notification.permission === 'granted') {
    void ensureServiceWorker();
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      void ensureServiceWorker();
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

/**
 * Displays a notification using ServiceWorkerRegistration.showNotification() first
 * (required on Android Chrome & installed PWAs), falling back to `new Notification()`
 * on desktop browsers without service workers.
 */
export async function sendHabitNotification(
  title: string,
  body: string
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

  const options: NotificationOptions = {
    body,
    icon: '/icons/app-icon-512.png',
    badge: '/icons/app-icon-512.png',
    tag: 'elohabit-daily-reminder',
    data: { url: '/' },
  };

  // Primary path: Service Worker notification (required on Android Chrome & PWAs)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await ensureServiceWorker();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return { ok: true };
      }
    } catch (err) {
      console.warn('SW showNotification failed:', err);
    }
  }

  // Fallback path: direct constructor (works on desktop browsers)
  try {
    new Notification(title, options);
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

/**
 * Checks if today's reminder time has passed and the user still has habits left to do.
 * Returns true if a notification was fired.
 */
export async function checkAndFireDailyReminder(
  pendingCount: number,
  todayKey: string
): Promise<boolean> {
  if (pendingCount <= 0) return false;
  const prefs = loadReminderPrefs();
  if (!prefs.enabled || prefs.lastSentDate === todayKey) return false;
  if (!supportsNotifications() || Notification.permission !== 'granted') return false;

  const [targetH, targetM] = prefs.time.split(':').map(Number);
  if (!Number.isFinite(targetH) || !Number.isFinite(targetM)) return false;

  const now = new Date();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const targetMins = targetH * 60 + targetM;
  if (currentMins < targetMins) return false;

  const res = await sendHabitNotification(
    'EloHabit Daily Check-In',
    pendingCount === 1
      ? 'You have 1 quick habit left today. Keep your streak alive.'
      : `You have ${pendingCount} habits left today. Start with one small win.`
  );
  if (res.ok) {
    saveReminderPrefs({ ...prefs, lastSentDate: todayKey });
  }
  return res.ok;
}
