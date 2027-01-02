import { parseJsonBody, verifySession, type ApiReq, type ApiRes } from './_lib/core.js';
import {
  buildFriendPushPayload,
  getVapidConfig,
  isCronReminderDue,
  isValidFriendPushKind,
  sendWebPushToSubscriptions,
  timingSafeSecretMatch,
  type StoredPushSubscription,
} from './_lib/push.js';

const REST_TIMEOUT_MS = 6_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FRIEND_PUSH_WINDOW_MS = 60_000;
const FRIEND_PUSH_MAX_PER_MIN = 15;
const friendPushHits = new Map<string, number[]>();

function isFriendPushRateLimited(senderId: string): boolean {
  const now = Date.now();
  const recent = (friendPushHits.get(senderId) ?? []).filter((ts) => now - ts < FRIEND_PUSH_WINDOW_MS);
  if (recent.length >= FRIEND_PUSH_MAX_PER_MIN) {
    friendPushHits.set(senderId, recent);
    return true;
  }
  recent.push(now);
  friendPushHits.set(senderId, recent);
  return false;
}

function getHeader(req: ApiReq, name: string): string {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v) ?? '';
}

function getQueryAction(req: ApiReq): string {
  const raw = req.query?.action;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  if (typeof req.url === 'string') {
    try {
      return new URL(req.url, 'http://localhost').searchParams.get('action') ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

function getSupabaseServerConfig(): { url: string; anonKey: string; serviceKey: string | null } | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() || null;
  if (!/^https?:\/\//.test(url) || !anonKey) return null;
  return { url, anonKey, serviceKey };
}

async function deleteGoneSubscriptions(
  supabaseUrl: string,
  apiKey: string,
  bearer: string,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  const list = ids.filter((id) => UUID_RE.test(id)).join(',');
  if (!list) return;
  await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=in.(${list})`, {
    method: 'DELETE',
    headers: {
      apikey: apiKey,
      authorization: `Bearer ${bearer}`,
    },
    signal: AbortSignal.timeout(REST_TIMEOUT_MS),
  }).catch(() => undefined);
}

async function handleCron(req: ApiReq, res: ApiRes): Promise<unknown> {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (!cronSecret) {
    return res.status(503).json({ error: 'CRON_SECRET is not configured.' });
  }
  const authHeader = getHeader(req, 'authorization');
  const provided = /^Bearer (.+)$/i.exec(authHeader)?.[1] ?? getHeader(req, 'x-cron-secret');
  if (!timingSafeSecretMatch(provided.trim(), cronSecret)) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  const vapid = getVapidConfig();
  const sb = getSupabaseServerConfig();
  if (!vapid || !sb?.serviceKey) {
    return res.status(503).json({
      error: 'Push cron requires VAPID keys and SUPABASE_SERVICE_ROLE_KEY.',
    });
  }

  const listRes = await fetch(
    `${sb.url}/rest/v1/push_subscriptions?reminders_enabled=eq.true&select=*`,
    {
      headers: {
        apikey: sb.serviceKey,
        authorization: `Bearer ${sb.serviceKey}`,
      },
      signal: AbortSignal.timeout(REST_TIMEOUT_MS),
    }
  );

  if (!listRes.ok) {
    return res.status(502).json({ error: 'Could not query push subscriptions.' });
  }

  const subs = (await listRes.json()) as StoredPushSubscription[];
  const now = new Date();
  let sent = 0;
  let failed = 0;
  const goneIds: string[] = [];

  for (const sub of subs) {
    const due = isCronReminderDue(sub, now);
    if (!due) continue;

    const payload =
      due.slot === 'evening'
        ? {
            title: 'How was today?',
            body: "One tap lights today's lamp.",
            url: '/neuron',
            tag: 'elohabit-evening-streak',
            actions: [
              { action: 'open-neuron', title: 'Check in' },
              { action: 'dismiss', title: 'Later' },
            ],
          }
        : {
            title: 'New day on your road',
            body: 'Check your next step and keep the lamps moving toward morning.',
            url: '/neuron',
            tag: 'elohabit-morning-kickoff',
            actions: [
              { action: 'open-neuron', title: 'Open road' },
              { action: 'open-focus', title: 'Start Focus' },
            ],
          };

    const result = await sendWebPushToSubscriptions([sub], payload, vapid);
    sent += result.sent;
    failed += result.failed;
    goneIds.push(...result.goneIds);

    if (result.sent > 0) {
      const patch =
        due.slot === 'evening'
          ? {
              last_evening_sent_date: due.localDate,
              last_morning_sent_date: sub.last_morning_sent_date ?? due.localDate,
            }
          : { last_morning_sent_date: due.localDate };

      await fetch(`${sb.url}/rest/v1/push_subscriptions?id=eq.${sub.id}`, {
        method: 'PATCH',
        headers: {
          apikey: sb.serviceKey,
          authorization: `Bearer ${sb.serviceKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(REST_TIMEOUT_MS),
      }).catch(() => undefined);
    }
  }

  await deleteGoneSubscriptions(sb.url, sb.serviceKey, sb.serviceKey, goneIds);
  return res.status(200).json({ ok: true, checked: subs.length, sent, failed, pruned: goneIds.length });
}

export default async function handler(req: ApiReq, res: ApiRes): Promise<unknown> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(204).end();
  }

  const queryAction = getQueryAction(req);
  if (queryAction === 'cron' && (req.method === 'GET' || req.method === 'POST')) {
    return handleCron(req, res);
  }

  // Public VAPID key lookup (safe to return; private key never leaves server)
  if (req.method === 'GET') {
    const vapid = getVapidConfig();
    const sb = getSupabaseServerConfig();
    return res.status(200).json({
      configured: Boolean(vapid),
      friendPushConfigured: Boolean(vapid && sb?.serviceKey),
      publicKey: vapid?.publicKey ?? null,
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const vapid = getVapidConfig();
  if (!vapid) {
    return res.status(503).json({ error: 'Web Push is not configured on this server yet.' });
  }

  const auth = await verifySession(req);
  if (!auth.ok) {
    return res.status(auth.code).json({ error: auth.error });
  }

  const sb = getSupabaseServerConfig();
  if (!sb) {
    return res.status(503).json({ error: 'Supabase is not configured on this server.' });
  }

  const body = parseJsonBody(req.body);
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'test') {
    const subRes = await fetch(
      `${sb.url}/rest/v1/push_subscriptions?user_id=eq.${auth.session.userId}&select=*`,
      {
        headers: {
          apikey: sb.anonKey,
          authorization: `Bearer ${auth.session.token}`,
        },
        signal: AbortSignal.timeout(REST_TIMEOUT_MS),
      }
    );
    if (!subRes.ok) {
      return res.status(502).json({ error: 'Could not read your push subscription.' });
    }
    const subs = (await subRes.json()) as StoredPushSubscription[];
    if (subs.length === 0) {
      return res.status(404).json({ error: 'No subscribed device found. Enable Background push first.' });
    }
    const result = await sendWebPushToSubscriptions(
      subs,
      {
        title: 'EloHabit',
        body: 'Background push works on this device.',
        url: '/settings',
        tag: 'elohabit-push-test',
        renotify: true,
        actions: [{ action: 'open-settings', title: 'Open Settings' }],
      },
      vapid
    );
    await deleteGoneSubscriptions(sb.url, sb.anonKey, auth.session.token, result.goneIds);
    return res.status(200).json({ ok: result.sent > 0, sent: result.sent, pruned: result.goneIds.length });
  }

  if (action === 'notify_friend') {
    if (!sb.serviceKey) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.' });
    }
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    const kind = body.kind;
    if (!UUID_RE.test(targetUserId) || !isValidFriendPushKind(kind)) {
      return res.status(400).json({ error: 'Invalid push target or kind.' });
    }
    if (targetUserId === auth.session.userId) {
      return res.status(400).json({ error: 'Cannot push to yourself.' });
    }
    if (isFriendPushRateLimited(auth.session.userId)) {
      return res.status(429).json({ error: 'Too many alerts sent. Pause a moment.' });
    }

    const svcHeaders = {
      apikey: sb.serviceKey,
      authorization: `Bearer ${sb.serviceKey}`,
    };

    // Confirm accepted friendship AND no block between the two users
    const [fsRes, blockRes] = await Promise.all([
      fetch(
        `${sb.url}/rest/v1/friendships?status=eq.accepted&or=(and(requester_id.eq.${auth.session.userId},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${auth.session.userId}))&select=id&limit=1`,
        { headers: svcHeaders, signal: AbortSignal.timeout(REST_TIMEOUT_MS) }
      ),
      fetch(
        `${sb.url}/rest/v1/user_blocks?or=(and(blocker_id.eq.${auth.session.userId},blocked_id.eq.${targetUserId}),and(blocker_id.eq.${targetUserId},blocked_id.eq.${auth.session.userId}))&select=blocker_id&limit=1`,
        { headers: svcHeaders, signal: AbortSignal.timeout(REST_TIMEOUT_MS) }
      ),
    ]);

    if (!fsRes.ok || !blockRes.ok) {
      return res.status(502).json({ error: 'Could not verify friendship.' });
    }
    const fsRows = (await fsRes.json()) as Array<{ id: string }>;
    const blockRows = (await blockRes.json()) as Array<{ blocker_id: string }>;
    if (fsRows.length === 0 || blockRows.length > 0) {
      return res.status(403).json({ error: 'Not allowed.' });
    }

    const subRes = await fetch(
      `${sb.url}/rest/v1/push_subscriptions?user_id=eq.${targetUserId}&select=*`,
      { headers: svcHeaders, signal: AbortSignal.timeout(REST_TIMEOUT_MS) }
    );
    if (!subRes.ok) {
      return res.status(502).json({ error: 'Could not load recipient subscriptions.' });
    }
    const subs = (await subRes.json()) as StoredPushSubscription[];
    if (subs.length === 0) {
      return res.status(200).json({ ok: true, sent: 0 });
    }

    const result = await sendWebPushToSubscriptions(subs, buildFriendPushPayload(kind), vapid);
    await deleteGoneSubscriptions(sb.url, sb.serviceKey, sb.serviceKey, result.goneIds);
    return res.status(200).json({ ok: true, sent: result.sent, pruned: result.goneIds.length });
  }

  return res.status(400).json({ error: 'Unknown push action.' });
}
