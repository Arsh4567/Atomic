import { getDuelMetricMeta, getUserMetricSnapshot, determineDuelWinnerId } from '../engine/duelEngine';
import { getBannerById, getEffectById, getFrameById } from '../data/profileCosmetics';
import { getSupabaseClient } from '../lib/supabase';
import type {
  DuelDurationDays,
  DuelMetric,
  DuelStatus,
  FriendDuel,
  ProfileEffectId,
  PublicProfile,
  UserState,
} from '../types';
import type { SocialResult } from './socialService';

function isMissingTableError(message?: string | null): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('could not find the table') ||
    m.includes('does not exist') ||
    m.includes('schema cache')
  );
}

function mapFallbackProfile(userId: string): PublicProfile {
  return {
    userId,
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
    updatedAt: new Date().toISOString(),
  };
}

function mapPublicProfileRow(row: Record<string, unknown>): PublicProfile {
  return {
    userId: String(row.user_id),
    username: typeof row.username === 'string' ? row.username : null,
    displayName:
      typeof row.display_name === 'string' && row.display_name.trim() ? row.display_name : 'Member',
    bio: typeof row.bio === 'string' ? row.bio : '',
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    bannerId: getBannerById(typeof row.banner_id === 'string' ? row.banner_id : null).id,
    frameId: getFrameById(typeof row.frame_id === 'string' ? row.frame_id : null).id,
    effectId: getEffectById(typeof row.effect_id === 'string' ? row.effect_id : null)
      .id as ProfileEffectId,
    elo: Number(row.elo ?? 850),
    streak: Number(row.streak ?? 0),
    longestStreak: Number(row.longest_streak ?? 0),
    honor: Number(row.honor ?? 100),
    level: Number(row.level ?? 1),
    topCrest: typeof row.top_crest === 'string' ? row.top_crest : null,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
  };
}

function mapDuelRow(
  row: Record<string, unknown>,
  currentUserId: string,
  profileMap: Map<string, PublicProfile>
): FriendDuel {
  const challengerId = String(row.challenger_id);
  const opponentId = String(row.opponent_id);
  const otherId = challengerId === currentUserId ? opponentId : challengerId;
  const rawMetric = String(row.metric);
  const metric: DuelMetric =
    rawMetric === 'streak_days' || rawMetric === 'elo_gain' ? rawMetric : 'focus_minutes';
  const rawDays = Number(row.duration_days);
  const durationDays: DuelDurationDays = rawDays === 1 || rawDays === 7 ? rawDays : 3;
  const rawStatus = String(row.status);
  const status: DuelStatus =
    rawStatus === 'active' || rawStatus === 'completed' || rawStatus === 'declined'
      ? rawStatus
      : 'pending';

  return {
    id: String(row.id),
    challengerId,
    opponentId,
    metric,
    title: typeof row.title === 'string' && row.title.trim() ? row.title : getDuelMetricMeta(metric).defaultTitle,
    durationDays,
    status,
    challengerStart: Number(row.challenger_start ?? 0),
    challengerCurrent: Number(row.challenger_current ?? 0),
    opponentStart: Number(row.opponent_start ?? 0),
    opponentCurrent: Number(row.opponent_current ?? 0),
    startedAt: typeof row.started_at === 'string' ? row.started_at : null,
    endsAt: typeof row.ends_at === 'string' ? row.ends_at : null,
    winnerId: typeof row.winner_id === 'string' ? row.winner_id : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    opponentProfile: profileMap.get(otherId) ?? mapFallbackProfile(otherId),
  };
}

export async function fetchFriendDuels(currentUserId: string): Promise<SocialResult<FriendDuel[]>> {
  const sb = getSupabaseClient();
  if (!sb) return { data: [], error: 'Sign in to use friend duels.' };

  const { data, error } = await sb
    .from('friend_duels')
    .select('*')
    .or(`challenger_id.eq.${currentUserId},opponent_id.eq.${currentUserId}`)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    const missing = isMissingTableError(error.message);
    return {
      data: [],
      error: missing ? 'Run supabase/schema.sql in Supabase to enable duels.' : error.message,
      needsSchemaSetup: missing,
    };
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const otherIds = Array.from(
    new Set(
      rows.map((r) =>
        String(r.challenger_id) === currentUserId ? String(r.opponent_id) : String(r.challenger_id)
      )
    )
  );

  const profileMap = new Map<string, PublicProfile>();
  if (otherIds.length > 0) {
    const profRes = await sb.from('public_profiles').select('*').in('user_id', otherIds);
    if (!profRes.error && profRes.data) {
      for (const p of profRes.data as Array<Record<string, unknown>>) {
        const mapped = mapPublicProfileRow(p);
        profileMap.set(mapped.userId, mapped);
      }
    }
  }

  return {
    data: rows.map((r) => mapDuelRow(r, currentUserId, profileMap)),
    error: null,
  };
}

export async function createFriendDuel(input: {
  challengerId: string;
  opponentId: string;
  metric: DuelMetric;
  title?: string;
  durationDays: DuelDurationDays;
  state: UserState;
}): Promise<{ ok: boolean; error: string | null; needsSchemaSetup?: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };
  if (input.challengerId === input.opponentId) {
    return { ok: false, error: 'You cannot duel yourself.' };
  }

  const startValue = getUserMetricSnapshot(input.state, input.metric);
  const cleanTitle = (input.title?.trim() || getDuelMetricMeta(input.metric).defaultTitle).slice(0, 60);

  const { error } = await sb.from('friend_duels').insert({
    challenger_id: input.challengerId,
    opponent_id: input.opponentId,
    metric: input.metric,
    title: cleanTitle,
    duration_days: input.durationDays,
    status: 'pending',
    challenger_start: startValue,
    challenger_current: startValue,
  });

  if (error) {
    const missing = isMissingTableError(error.message);
    return {
      ok: false,
      error: missing ? 'Run supabase/schema.sql in Supabase to enable duels.' : error.message,
      needsSchemaSetup: missing,
    };
  }
  return { ok: true, error: null };
}

export async function acceptFriendDuel(
  duel: FriendDuel,
  state: UserState
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };

  const startValue = getUserMetricSnapshot(state, duel.metric);
  const startedAt = new Date();
  const endsAt = new Date(startedAt.getTime() + duel.durationDays * 24 * 60 * 60 * 1000);

  const { error } = await sb
    .from('friend_duels')
    .update({
      status: 'active',
      opponent_start: startValue,
      opponent_current: startValue,
      started_at: startedAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .eq('id', duel.id);

  return { ok: !error, error: error ? error.message : null };
}

export async function declineFriendDuel(duelId: string): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };

  const { error } = await sb
    .from('friend_duels')
    .update({ status: 'declined' })
    .eq('id', duelId);

  return { ok: !error, error: error ? error.message : null };
}

export async function deleteFriendDuel(duelId: string): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Not connected.' };

  const { error } = await sb.from('friend_duels').delete().eq('id', duelId);
  return { ok: !error, error: error ? error.message : null };
}

/**
 * Syncs the signed-in user's live score for active duels and completes any expired ones.
 */
export async function syncMyDuelScores(
  currentUserId: string,
  duels: FriendDuel[],
  state: UserState,
  now: Date = new Date()
): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  let changed = false;
  for (const duel of duels) {
    if (duel.status !== 'active') continue;
    const isChallenger = duel.challengerId === currentUserId;
    const liveVal = getUserMetricSnapshot(state, duel.metric);
    const savedVal = isChallenger ? duel.challengerCurrent : duel.opponentCurrent;
    const endMs = duel.endsAt ? Date.parse(duel.endsAt) : NaN;
    const expired = Number.isFinite(endMs) && now.getTime() >= endMs;

    const patch: Record<string, unknown> = {};
    if (Math.round(liveVal) !== Math.round(savedVal)) {
      if (isChallenger) patch.challenger_current = liveVal;
      else patch.opponent_current = liveVal;
    }

    if (expired) {
      const updatedDuel: FriendDuel = {
        ...duel,
        challengerCurrent: isChallenger ? liveVal : duel.challengerCurrent,
        opponentCurrent: isChallenger ? duel.opponentCurrent : liveVal,
      };
      patch.status = 'completed';
      patch.winner_id = determineDuelWinnerId(updatedDuel);
    }

    if (Object.keys(patch).length === 0) continue;
    const { error } = await sb.from('friend_duels').update(patch).eq('id', duel.id);
    if (!error) changed = true;
  }
  return changed;
}

export function subscribeToFriendDuels(
  currentUserId: string,
  onChange: () => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => undefined;

  const channel = sb
    .channel(`duels-${currentUserId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'friend_duels',
        filter: `challenger_id=eq.${currentUserId}`,
      },
      () => onChange()
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'friend_duels',
        filter: `opponent_id=eq.${currentUserId}`,
      },
      () => onChange()
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}
