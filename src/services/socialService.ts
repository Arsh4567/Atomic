import { getSupabaseClient } from '../lib/supabase';
import { getBannerById, getEffectById, getFrameById, getProfileCustomization, sanitizeUsername } from '../data/profileCosmetics';
import { COIN_SHOP_ITEMS, getProgression } from '../engine/missionsEngine';
import type {
  DirectMessage,
  FriendshipRecord,
  ProfileEffectId,
  PublicProfile,
  UserState,
} from '../types';

export interface SocialResult<T> {
  data: T;
  error: string | null;
  needsSchemaSetup?: boolean;
}

function isMissingTableError(message?: string | null): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('could not find the table') ||
    m.includes('does not exist') ||
    m.includes('schema cache')
  );
}

function mapPublicProfile(row: Record<string, unknown>): PublicProfile {
  return {
    userId: String(row.user_id),
    username: typeof row.username === 'string' ? row.username : null,
    displayName: typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name : 'Member',
    bio: typeof row.bio === 'string' ? row.bio : '',
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    bannerId: getBannerById(typeof row.banner_id === 'string' ? row.banner_id : null).id,
    frameId: getFrameById(typeof row.frame_id === 'string' ? row.frame_id : null).id,
    effectId: getEffectById(typeof row.effect_id === 'string' ? row.effect_id : null).id as ProfileEffectId,
    elo: Number(row.elo ?? 850),
    streak: Number(row.streak ?? 0),
    longestStreak: Number(row.longest_streak ?? 0),
    honor: Number(row.honor ?? 100),
    level: Number(row.level ?? 1),
    topCrest: typeof row.top_crest === 'string' ? row.top_crest : null,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

/** Sync current user's public-safe profile card (banner, frame, effect, stats, username) to Supabase. */
export async function syncPublicProfile(
  userId: string,
  state: UserState,
  fallbackDisplayName?: string | null,
  fallbackAvatarUrl?: string | null
): Promise<{ ok: boolean; error: string | null; needsSchemaSetup?: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Cloud sync is not configured.' };

  const custom = getProfileCustomization(state, fallbackDisplayName, fallbackAvatarUrl);
  const prog = getProgression(state);
  const unlocked = new Set(prog.unlockedItems);
  const crests = COIN_SHOP_ITEMS.filter((i) => i.category === 'crest' && unlocked.has(i.id));
  const topCrest = crests.length > 0 ? crests[crests.length - 1].name : null;

  const cleanUsername = custom.username ? sanitizeUsername(custom.username) : '';
  const payload = {
    user_id: userId,
    username: cleanUsername.length >= 3 ? cleanUsername : null,
    display_name:
      (state.profileCustomization?.displayName?.trim() || fallbackDisplayName?.trim() || 'Member').slice(0, 40),
    bio: custom.bio.slice(0, 90),
    avatar_url: custom.avatarDataUrl && custom.avatarDataUrl.length <= 65000 ? custom.avatarDataUrl : null,
    banner_id: custom.bannerId,
    frame_id: custom.frameId,
    effect_id: custom.effectId,
    elo: Math.round(state.elo),
    streak: state.streak,
    longest_streak: state.longestStreak,
    honor: Math.round(state.honor),
    level: prog.level,
    top_crest: topCrest,
  };

  const { error } = await sb.from('public_profiles').upsert(payload, { onConflict: 'user_id' });
  if (error) {
    if (isMissingTableError(error.message)) {
      return { ok: false, error: 'Social tables not set up yet.', needsSchemaSetup: true };
    }
    if (error.message.toLowerCase().includes('unique') || error.code === '23505') {
      return { ok: false, error: 'That @username is already taken. Try another one.' };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true, error: null };
}

/** Check if a lowercase @username is available (excluding current user). */
export async function checkUsernameAvailability(
  rawUsername: string,
  currentUserId?: string | null
): Promise<{ available: boolean; error: string | null; needsSchemaSetup?: boolean }> {
  const sb = getSupabaseClient();
  const clean = sanitizeUsername(rawUsername);
  if (clean.length < 3) return { available: false, error: 'Use at least 3 characters.' };
  if (!sb) return { available: true, error: null };

  const { data, error } = await sb
    .from('public_profiles')
    .select('user_id')
    .eq('username', clean)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error.message)) {
      return { available: true, error: null, needsSchemaSetup: true };
    }
    return { available: false, error: error.message };
  }
  if (!data) return { available: true, error: null };
  if (currentUserId && data.user_id === currentUserId) return { available: true, error: null };
  return { available: false, error: `@${clean} is already taken.` };
}

/** Search other users by @username or display name. */
export async function searchUsersByQuery(
  query: string,
  currentUserId: string
): Promise<SocialResult<PublicProfile[]>> {
  const sb = getSupabaseClient();
  if (!sb) return { data: [], error: 'Sign in with a cloud account to search friends.' };

  const trimmed = query.trim().replace(/^@+/, '');
  if (trimmed.length < 2) return { data: [], error: null };

  const cleanedQuery = trimmed.replace(/[^a-zA-Z0-9_ -]/g, '').trim();
  if (cleanedQuery.length < 2) return { data: [], error: null };
  const safePattern = `%${cleanedQuery}%`;
  const { data, error } = await sb
    .from('public_profiles')
    .select('*')
    .neq('user_id', currentUserId)
    .or(`username.ilike.${safePattern},display_name.ilike.${safePattern}`)
    .order('elo', { ascending: false })
    .limit(20);

  if (error) {
    return {
      data: [],
      error: isMissingTableError(error.message)
        ? 'Run supabase/schema.sql in Supabase to enable Friends.'
        : error.message,
      needsSchemaSetup: isMissingTableError(error.message),
    };
  }
  return {
    data: (data ?? []).map((r) => mapPublicProfile(r as Record<string, unknown>)),
    error: null,
  };
}

export interface FriendBundle {
  friends: FriendshipRecord[];
  incoming: FriendshipRecord[];
  outgoing: FriendshipRecord[];
  unreadByFriend: Record<string, number>;
}

/** Load accepted friends, pending incoming/outgoing requests, and unread DM counts. */
export async function fetchFriendBundle(currentUserId: string): Promise<SocialResult<FriendBundle>> {
  const empty: FriendBundle = { friends: [], incoming: [], outgoing: [], unreadByFriend: {} };
  const sb = getSupabaseClient();
  if (!sb) return { data: empty, error: 'Sign in to use Friends.' };

  const [fsRes, unreadRes] = await Promise.all([
    sb
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${currentUserId},addressee_id.eq.${currentUserId}`)
      .order('updated_at', { ascending: false }),
    sb
      .from('direct_messages')
      .select('sender_id')
      .eq('receiver_id', currentUserId)
      .is('read_at', null),
  ]);

  if (fsRes.error) {
    const missing = isMissingTableError(fsRes.error.message);
    return {
      data: empty,
      error: missing ? 'Run supabase/schema.sql in Supabase to activate Friends & Chat.' : fsRes.error.message,
      needsSchemaSetup: missing,
    };
  }

  const rows = (fsRes.data ?? []) as Array<Record<string, unknown>>;
  const otherIds = Array.from(
    new Set(
      rows.map((r) =>
        String(r.requester_id) === currentUserId ? String(r.addressee_id) : String(r.requester_id)
      )
    )
  );

  const profileMap = new Map<string, PublicProfile>();
  if (otherIds.length > 0) {
    const profRes = await sb.from('public_profiles').select('*').in('user_id', otherIds);
    if (!profRes.error && profRes.data) {
      for (const p of profRes.data as Array<Record<string, unknown>>) {
        const mapped = mapPublicProfile(p);
        profileMap.set(mapped.userId, mapped);
      }
    }
  }

  const unreadByFriend: Record<string, number> = {};
  if (!unreadRes.error && unreadRes.data) {
    for (const row of unreadRes.data as Array<{ sender_id: string }>) {
      unreadByFriend[row.sender_id] = (unreadByFriend[row.sender_id] ?? 0) + 1;
    }
  }

  const friends: FriendshipRecord[] = [];
  const incoming: FriendshipRecord[] = [];
  const outgoing: FriendshipRecord[] = [];

  for (const r of rows) {
    const requesterId = String(r.requester_id);
    const addresseeId = String(r.addressee_id);
    const otherId = requesterId === currentUserId ? addresseeId : requesterId;
    const status = r.status === 'accepted' ? 'accepted' : 'pending';
    const profile: PublicProfile = profileMap.get(otherId) ?? {
      userId: otherId,
      username: null,
      displayName: 'EloHabit Member',
      bio: '',
      avatarUrl: null,
      bannerId: 'emerald-aurora',
      frameId: 'emerald-halo',
      effectId: 'aurora_shimmer',
      elo: 850,
      streak: 0,
      longestStreak: 0,
      honor: 100,
      level: 1,
      topCrest: null,
      updatedAt: String(r.updated_at ?? r.created_at ?? new Date().toISOString()),
    };
    const record: FriendshipRecord = {
      id: String(r.id),
      requesterId,
      addresseeId,
      status,
      createdAt: String(r.created_at),
      profile,
    };
    if (status === 'accepted') {
      friends.push(record);
    } else if (addresseeId === currentUserId) {
      incoming.push(record);
    } else {
      outgoing.push(record);
    }
  }

  friends.sort((a, b) => {
    const ua = unreadByFriend[a.profile.userId] ?? 0;
    const ub = unreadByFriend[b.profile.userId] ?? 0;
    if (ub !== ua) return ub - ua;
    return b.profile.elo - a.profile.elo;
  });

  return { data: { friends, incoming, outgoing, unreadByFriend }, error: null };
}

export async function sendFriendRequest(
  currentUserId: string,
  targetUserId: string
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  if (currentUserId === targetUserId) return { ok: false, error: 'You cannot add yourself.' };

  const { error } = await sb.from('friendships').insert({
    requester_id: currentUserId,
    addressee_id: targetUserId,
    status: 'pending',
  });
  if (error) {
    if (error.code === '23505' || error.message.toLowerCase().includes('unique')) {
      return { ok: false, error: 'Friend request already exists.' };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true, error: null };
}

export async function acceptFriendRequest(friendshipId: string): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  const { error } = await sb
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('id', friendshipId);
  return { ok: !error, error: error ? error.message : null };
}

export async function removeFriendship(friendshipId: string): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  const { error } = await sb.from('friendships').delete().eq('id', friendshipId);
  return { ok: !error, error: error ? error.message : null };
}

export interface BlockedUser {
  userId: string;
  label: string;
}

export const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or bullying' },
  { id: 'spam', label: 'Spam' },
  { id: 'impersonation', label: 'Pretending to be someone else' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

/** Block someone: ends the friendship and hides both profiles from each other (enforced by the database). */
export async function blockUser(
  currentUserId: string,
  target: { userId: string; label: string }
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  const { error } = await sb.from('user_blocks').insert({
    blocker_id: currentUserId,
    blocked_id: target.userId,
    blocked_label: target.label.slice(0, 60) || 'Member',
  });
  if (error && error.code !== '23505') {
    return {
      ok: false,
      error: isMissingTableError(error.message)
        ? 'Run supabase/schema.sql in Supabase to enable blocking.'
        : error.message,
    };
  }
  return { ok: true, error: null };
}

export async function unblockUser(
  currentUserId: string,
  blockedId: string
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  const { error } = await sb
    .from('user_blocks')
    .delete()
    .eq('blocker_id', currentUserId)
    .eq('blocked_id', blockedId);
  return { ok: !error, error: error ? error.message : null };
}

export async function fetchBlockedUsers(currentUserId: string): Promise<BlockedUser[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('user_blocks')
    .select('blocked_id, blocked_label')
    .eq('blocker_id', currentUserId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map((r) => ({ userId: String(r.blocked_id), label: String(r.blocked_label) }));
}

export async function reportUser(
  currentUserId: string,
  reportedId: string,
  reason: ReportReason,
  details: string
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  const { error } = await sb.from('user_reports').insert({
    reporter_id: currentUserId,
    reported_id: reportedId,
    reason,
    details: details.trim().slice(0, 500),
  });
  return { ok: !error, error: error ? error.message : null };
}

export async function fetchConversationMessages(
  currentUserId: string,
  friendUserId: string
): Promise<SocialResult<DirectMessage[]>> {
  const sb = getSupabaseClient();
  if (!sb) return { data: [], error: 'Not connected.' };

  const { data, error } = await sb
    .from('direct_messages')
    .select('*')
    .or(
      `and(sender_id.eq.${currentUserId},receiver_id.eq.${friendUserId}),and(sender_id.eq.${friendUserId},receiver_id.eq.${currentUserId})`
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return { data: [], error: error.message, needsSchemaSetup: isMissingTableError(error.message) };
  }

  return {
    // Newest 100, shown oldest first
    data: (data ?? []).reverse().map((m: Record<string, unknown>) => ({
      id: String(m.id),
      senderId: String(m.sender_id),
      receiverId: String(m.receiver_id),
      body: String(m.body),
      createdAt: String(m.created_at),
      readAt: typeof m.read_at === 'string' ? m.read_at : null,
    })),
    error: null,
  };
}

export async function sendDirectMessage(
  currentUserId: string,
  friendUserId: string,
  body: string
): Promise<SocialResult<DirectMessage | null>> {
  const sb = getSupabaseClient();
  if (!sb) return { data: null, error: 'Not connected.' };
  const clean = body.trim().slice(0, 1000);
  if (!clean) return { data: null, error: 'Message cannot be empty.' };

  const { data, error } = await sb
    .from('direct_messages')
    .insert({
      sender_id: currentUserId,
      receiver_id: friendUserId,
      body: clean,
    })
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: error?.message ?? 'Could not send message.' };
  }
  const m = data as Record<string, unknown>;
  return {
    data: {
      id: String(m.id),
      senderId: String(m.sender_id),
      receiverId: String(m.receiver_id),
      body: String(m.body),
      createdAt: String(m.created_at),
      readAt: typeof m.read_at === 'string' ? m.read_at : null,
    },
    error: null,
  };
}

export async function markMessagesRead(currentUserId: string, friendUserId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb
    .from('direct_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('sender_id', friendUserId)
    .eq('receiver_id', currentUserId)
    .is('read_at', null);
}

/** Subscribe to live incoming direct messages for this user. Returns cleanup function. */
export function subscribeToDirectMessages(
  currentUserId: string,
  onNewMessage: (msg: DirectMessage) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel = sb
    .channel(`dm-${currentUserId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'direct_messages',
        filter: `receiver_id=eq.${currentUserId}`,
      },
      (payload) => {
        const m = payload.new as Record<string, unknown>;
        if (!m?.id) return;
        onNewMessage({
          id: String(m.id),
          senderId: String(m.sender_id),
          receiverId: String(m.receiver_id),
          body: String(m.body),
          createdAt: String(m.created_at),
          readAt: typeof m.read_at === 'string' ? m.read_at : null,
        });
      }
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}

/** Subscribe to live friendship updates (requests, accepts, unfriends). Returns cleanup function. */
export function subscribeToFriendships(
  currentUserId: string,
  onChange: () => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel = sb
    .channel(`fs-${currentUserId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'friendships',
        filter: `addressee_id=eq.${currentUserId}`,
      },
      () => onChange()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'friendships',
        filter: `requester_id=eq.${currentUserId}`,
      },
      () => onChange()
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}
