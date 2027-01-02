import { getAccessToken, getSupabaseClient } from '../lib/supabase';
import {
  ensureServiceWorker,
  loadReminderPrefs,
  requestReminderPermission,
  type DailyReminderPrefs,
} from './reminders';

export interface PushServerConfig {
  configured: boolean;
  friendPushConfigured: boolean;
  publicKey: string | null;
}

export type FriendPushKind = 'dm' | 'duel_invite' | 'duel_accepted' | 'duel_completed';

export function supportsWebPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

let cachedConfig: { value: PushServerConfig; fetchedAt: number } | null = null;
const CONFIG_TTL_MS = 5 * 60_000;

export async function fetchPushServerConfig(): Promise<PushServerConfig> {
  if (cachedConfig && Date.now() - cachedConfig.fetchedAt < CONFIG_TTL_MS) {
    return cachedConfig.value;
  }
  const empty: PushServerConfig = { configured: false, friendPushConfigured: false, publicKey: null };
  try {
    const res = await fetch('/api/push', { method: 'GET', cache: 'no-store' });
    if (!res.ok) return empty;
    const data = (await res.json()) as Partial<PushServerConfig>;
    const value: PushServerConfig = {
      configured: Boolean(data.configured && data.publicKey),
      friendPushConfigured: Boolean(data.friendPushConfigured),
      publicKey: typeof data.publicKey === 'string' ? data.publicKey : null,
    };
    cachedConfig = { value, fetchedAt: Date.now() };
    return value;
  } catch {
    return empty;
  }
}

function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function encodeKey(buf: ArrayBuffer | null): string | null {
  if (!buf) return null;
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!supportsWebPush()) return null;
  const reg = await ensureServiceWorker();
  if (!reg?.pushManager) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function isWebPushSubscribed(): Promise<boolean> {
  const sub = await getCurrentPushSubscription();
  return sub !== null;
}

async function saveSubscriptionToSupabase(
  userId: string,
  sub: PushSubscription,
  prefs: DailyReminderPrefs
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Cloud sync is not configured.' };

  const p256dh = encodeKey(sub.getKey('p256dh'));
  const auth = encodeKey(sub.getKey('auth'));
  if (!p256dh || !auth) {
    return { ok: false, error: 'Browser did not provide push encryption keys.' };
  }

  const { error } = await sb.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh,
      auth,
      user_agent: (typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 240),
      timezone: getDeviceTimezone(),
      reminders_enabled: prefs.enabled,
      morning_time: prefs.time,
      evening_enabled: prefs.eveningEnabled,
      evening_time: prefs.eveningTime,
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    const missing = /does not exist|schema cache|could not find the table/i.test(error.message);
    return {
      ok: false,
      error: missing ? 'Run supabase/schema.sql in Supabase to enable background push.' : error.message,
    };
  }
  return { ok: true, error: null };
}

export async function subscribeToWebPush(
  userId: string,
  prefs: DailyReminderPrefs = loadReminderPrefs()
): Promise<{ ok: boolean; error: string | null }> {
  if (!supportsWebPush()) {
    return { ok: false, error: 'This browser does not support background Web Push.' };
  }
  const perm = await requestReminderPermission();
  if (perm !== 'granted') {
    return {
      ok: false,
      error:
        perm === 'denied'
          ? 'Notifications are blocked. Allow EloHabit in your browser site settings.'
          : 'Allow notifications first to turn on background push.',
    };
  }

  const config = await fetchPushServerConfig();
  if (!config.configured || !config.publicKey) {
    return { ok: false, error: 'Background push keys are not set on the server yet.' };
  }

  const reg = await ensureServiceWorker();
  if (!reg?.pushManager) {
    return { ok: false, error: 'Service worker is not ready yet. Reload and try again.' };
  }

  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      });
    }
    return await saveSubscriptionToSupabase(userId, sub, prefs);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not enable background push.',
    };
  }
}

export async function unsubscribeFromWebPush(): Promise<{ ok: boolean; error: string | null }> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return { ok: true, error: null };
  const endpoint = sub.endpoint;

  const sb = getSupabaseClient();
  if (sb) {
    await sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
  }
  try {
    await sub.unsubscribe();
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not unsubscribe.',
    };
  }
}

export async function syncPushReminderPrefs(
  userId: string,
  prefs: DailyReminderPrefs = loadReminderPrefs()
): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  await saveSubscriptionToSupabase(userId, sub, prefs);
}

export async function sendTestWebPush(): Promise<{ ok: boolean; error?: string }> {
  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Sign in first to test background push.' };
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'test' }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; sent?: number; error?: string };
    if (!res.ok) return { ok: false, error: data.error || 'Could not send test push.' };
    if ((data.sent ?? 0) === 0) {
      return { ok: false, error: 'No active push subscription responded. Turn push off and back on.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error while sending test push.' };
  }
}

/**
 * Best-effort friend push notification for DMs and duel updates.
 * Never throws or blocks the primary chat/duel action.
 */
export async function notifyFriendPush(targetUserId: string, kind: FriendPushKind): Promise<void> {
  try {
    const token = await getAccessToken();
    if (!token || !targetUserId) return;
    await fetch('/api/push', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: 'notify_friend', targetUserId, kind }),
    });
  } catch {
    // Ignore push delivery errors so chat/duels stay fast
  }
}
