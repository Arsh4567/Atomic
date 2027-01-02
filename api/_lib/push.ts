import crypto from 'node:crypto';
import { sendNotification, setVapidDetails } from 'web-push';

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface StoredPushSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timezone?: string;
  reminders_enabled?: boolean;
  morning_time?: string;
  evening_enabled?: boolean;
  evening_time?: string;
  last_morning_sent_date?: string | null;
  last_evening_sent_date?: string | null;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  urgent?: boolean;
  renotify?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

export type FriendPushKind = 'dm' | 'duel_invite' | 'duel_accepted' | 'duel_completed';

const ALLOWED_PUSH_URL_PREFIXES = ['/neuron', '/focus', '/manifestation', '/profile', '/settings', '/'];

export function getVapidConfig(): VapidConfig | null {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:hello@elohabit.app').trim();
  if (!publicKey || !privateKey) return null;
  if (!/^mailto:|^https:\/\//.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/** Strict HTTPS push endpoint validation to guard against SSRF. */
export function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length < 12 || endpoint.length > 2048) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host === '127.0.0.1' ||
    host === '::1' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return false;
  }
  return true;
}

export function sanitizePushUrl(url: unknown): string {
  if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) {
    return '/';
  }
  const clean = url.split('#')[0].slice(0, 120);
  if (ALLOWED_PUSH_URL_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(prefix))) {
    return clean;
  }
  return '/';
}

/** Privacy-safe copy for friend push notifications (never exposes private message text or quit plans). */
export function buildFriendPushPayload(kind: FriendPushKind): PushNotificationPayload {
  switch (kind) {
    case 'dm':
      return {
        title: 'New message',
        body: 'Open EloHabit to read your friend message.',
        url: '/profile',
        tag: 'elohabit-friend-dm',
        renotify: true,
        actions: [{ action: 'open-profile', title: 'Open Friends' }],
      };
    case 'duel_invite':
      return {
        title: 'New duel challenge',
        body: 'A friend challenged you to a duel.',
        url: '/profile',
        tag: 'elohabit-duel-invite',
        renotify: true,
        urgent: true,
        actions: [{ action: 'open-profile', title: 'View duel' }],
      };
    case 'duel_accepted':
      return {
        title: 'Duel accepted',
        body: 'Your friend accepted your challenge. Game on.',
        url: '/profile',
        tag: 'elohabit-duel-active',
        renotify: true,
        actions: [{ action: 'open-profile', title: 'View duel' }],
      };
    case 'duel_completed':
      return {
        title: 'Duel finished',
        body: 'See who won your friend duel.',
        url: '/profile',
        tag: 'elohabit-duel-done',
        renotify: true,
        actions: [{ action: 'open-profile', title: 'See result' }],
      };
  }
}

export function isValidFriendPushKind(value: unknown): value is FriendPushKind {
  return (
    value === 'dm' ||
    value === 'duel_invite' ||
    value === 'duel_accepted' ||
    value === 'duel_completed'
  );
}

export function getLocalDateAndTime(now: Date, rawTimeZone?: string): { date: string; time: string } {
  let tz = 'UTC';
  if (typeof rawTimeZone === 'string' && rawTimeZone.trim()) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: rawTimeZone.trim() });
      tz = rawTimeZone.trim();
    } catch {
      tz = 'UTC';
    }
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const get = (type: string, fallback: string) =>
    parts.find((p) => p.type === type)?.value ?? fallback;

  const year = get('year', '1970');
  const month = get('month', '01');
  const day = get('day', '01');
  const hour = get('hour', '00').padStart(2, '0');
  const minute = get('minute', '00').padStart(2, '0');

  return {
    date: `${year}-${month}-${day}`,
    time: `${hour === '24' ? '00' : hour}:${minute}`,
  };
}

export function isCronReminderDue(
  sub: StoredPushSubscription,
  now: Date
): { slot: 'morning' | 'evening'; localDate: string } | null {
  if (!sub.reminders_enabled) return null;
  const { date, time } = getLocalDateAndTime(now, sub.timezone);
  const eveningEnabled = sub.evening_enabled !== false;
  const morningTime = /^\d{2}:\d{2}$/.test(sub.morning_time ?? '') ? sub.morning_time! : '07:30';
  const eveningTime = /^\d{2}:\d{2}$/.test(sub.evening_time ?? '') ? sub.evening_time! : '21:30';

  if (eveningEnabled && sub.last_evening_sent_date !== date && time >= eveningTime) {
    return { slot: 'evening', localDate: date };
  }
  if (
    sub.last_morning_sent_date !== date &&
    time >= morningTime &&
    (!eveningEnabled || time < eveningTime)
  ) {
    return { slot: 'morning', localDate: date };
  }
  return null;
}

export function timingSafeSecretMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

let vapidConfiguredFor = '';

export async function sendWebPushToSubscriptions(
  subs: StoredPushSubscription[],
  payload: PushNotificationPayload,
  vapid: VapidConfig
): Promise<{ sent: number; failed: number; goneIds: string[] }> {
  const sig = `${vapid.subject}:${vapid.publicKey}`;
  if (vapidConfiguredFor !== sig) {
    setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
    vapidConfiguredFor = sig;
  }

  const safePayload = JSON.stringify({
    title: payload.title.slice(0, 80),
    body: payload.body.slice(0, 200),
    url: sanitizePushUrl(payload.url),
    tag: payload.tag?.slice(0, 60) ?? 'elohabit-push',
    urgent: Boolean(payload.urgent),
    renotify: Boolean(payload.renotify),
    actions: Array.isArray(payload.actions) ? payload.actions.slice(0, 2) : undefined,
  });

  let sent = 0;
  let failed = 0;
  const goneIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      if (!isValidPushEndpoint(sub.endpoint)) {
        goneIds.push(sub.id);
        return;
      }
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          safePayload,
          { TTL: 60 * 60 * 12, urgency: payload.urgent ? 'high' : 'normal' }
        );
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode;
        if (status === 404 || status === 410) {
          goneIds.push(sub.id);
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, failed, goneIds };
}
