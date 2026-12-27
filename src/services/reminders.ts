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
      time: typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : DEFAULT_PREFS.time,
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

export async function requestReminderPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!supportsNotifications()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendHabitNotification(title: string, body: string): boolean {
  if (!supportsNotifications() || Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      icon: '/icons/app-icon-512.png',
      badge: '/icons/app-icon-512.png',
      tag: 'elohabit-daily-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Checks if today's reminder time has passed and the user still has habits left to do.
 * Returns true if a notification was fired.
 */
export function checkAndFireDailyReminder(pendingCount: number, todayKey: string): boolean {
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

  const sent = sendHabitNotification(
    'EloHabit Daily Check-In',
    pendingCount === 1
      ? 'You have 1 quick habit left today. Keep your streak alive.'
      : `You have ${pendingCount} habits left today. Start with one small win.`
  );
  if (sent) {
    saveReminderPrefs({ ...prefs, lastSentDate: todayKey });
  }
  return sent;
}
