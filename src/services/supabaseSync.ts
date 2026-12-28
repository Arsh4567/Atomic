import { syncPublicProfile } from './socialService';
import { DEFAULT_AKRASIA_STATE } from '../engine/akrasiaEngine';
import {
  DEFAULT_CIRCADIAN_PREFS,
  DEFAULT_INN_MODE,
  DEFAULT_MICRO_SUCK_TRACKER,
  formatDateKey,
  MAX_ACTIVE_HABITS,
} from '../engine/eloEngine';
import { catchUpMissedDaysV3 } from '../engine/eloEngineV3';
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import { mergeBuiltInCatalog } from './storage';
import { DEFAULT_PROGRESSION_STATE, getProgression } from '../engine/missionsEngine';
import { getSupabaseClient } from '../lib/supabase';
import type {
  AkrasiaPendingChange,
  AkrasiaRule,
  CircadianPreferences,
  DailyRitualRecord,
  DayHistoryEntry,
  EloHistoryPoint,
  FailureResumeEntry,
  FocusSessionRecord,
  Habit,
  InnModeState,
  LeaderboardEntry,
  MicroSuckTracker,
  MorningPriority,
  OnboardingAnswers,
  OnboardingMeta,
  ProgressionState,
  ShipLogEntry,
  SlipLogEntry,
  SystemMeta,
  UrgeLogEntry,
  UserState,
  VoiceNoteMeta,
} from '../types';

export const VOICE_BUCKET = 'voice-notes';

export interface SupabaseUserSummary {
  id: string;
  email: string | null;
  phone?: string | null;
  displayName: string;
  givenName?: string | null;
  avatarUrl: string | null;
}

const lastSyncedHashByUser = new Map<string, string>();
const lastSyncedCatalogHashByUser = new Map<string, string>();

const BUILT_IN_JSON_BY_ID = new Map(
  DEFAULT_HABITS_CATALOG.map((h) => [h.id, JSON.stringify(h)])
);

function getCustomOnlyCatalog(catalog: Habit[]): Habit[] {
  return catalog.filter((h) => BUILT_IN_JSON_BY_ID.get(h.id) !== JSON.stringify(h));
}

export function clearSyncCache(): void {
  lastSyncedHashByUser.clear();
  lastSyncedCatalogHashByUser.clear();
}

function getSafeDisplayName(meta: SupabaseUserSummary): string {
  const trimmed = meta.displayName.trim();
  if (trimmed) return trimmed;
  if (meta.email) return meta.email.split('@')[0];
  if (meta.phone) return `Member ${meta.phone.slice(-4)}`;
  return 'Member';
}

function buildStateSyncFingerprint(state: UserState): string {
  const { catalog: _catalog, ...rest } = state;
  return JSON.stringify(rest);
}

/**
 * Load all normalized rows for an authenticated user from Supabase.
 * Returns `null` if the user has no `profiles` row yet (first-time Google sign-in).
 */
export async function loadStateFromSupabase(
  userId: string,
  todayDate: string = formatDateKey()
): Promise<{ state: UserState | null; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { state: null, error: 'Supabase not configured.' };

  try {
    const profileRes = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (profileRes.error) return { state: null, error: profileRes.error.message };
    if (!profileRes.data) return { state: null, error: null };

    const [
      habitsRes,
      customCatRes,
      dailyLogsRes,
      historyRes,
      seriesRes,
      focusRes,
      urgeRes,
      slipRes,
      akRulesRes,
      akPendingRes,
      shipsRes,
      failuresRes,
      voiceRes,
    ] = await Promise.all([
      sb.from('user_habits').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
      sb.from('custom_catalog_habits').select('*').eq('user_id', userId),
      sb.from('daily_logs').select('*').eq('user_id', userId).order('date_key', { ascending: false }).limit(60),
      sb.from('day_history').select('*').eq('user_id', userId).order('date_key', { ascending: true }).limit(365),
      sb.from('elo_series').select('*').eq('user_id', userId).order('date_key', { ascending: true }).limit(400),
      sb.from('focus_sessions').select('*').eq('user_id', userId).order('completed_at', { ascending: false }).limit(200),
      sb.from('urge_events').select('*').eq('user_id', userId).order('occurred_at', { ascending: false }).limit(300),
      sb.from('slip_logs').select('*').eq('user_id', userId).order('occurred_at', { ascending: false }).limit(300),
      sb.from('akrasia_rules').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      sb.from('akrasia_pending_changes').select('*').eq('user_id', userId).order('effective_at', { ascending: true }),
      sb.from('ship_logs').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
      sb.from('failure_resumes').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
      sb.from('voice_notes').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
    ]);

    const firstErr = [
      habitsRes,
      customCatRes,
      dailyLogsRes,
      historyRes,
      seriesRes,
      focusRes,
      urgeRes,
      slipRes,
      akRulesRes,
      akPendingRes,
      shipsRes,
      failuresRes,
      voiceRes,
    ].find((r) => r.error)?.error;
    if (firstErr) {
      return { state: null, error: firstErr.message };
    }

    const p = profileRes.data as Record<string, unknown>;
    const customHabits = (customCatRes.data ?? [])
      .map((row: Record<string, unknown>) => row.payload as Habit)
      .filter((h) => h && typeof h.id === 'string');
    const catalog =
      customHabits.length > 0 ? mergeBuiltInCatalog(customHabits) : DEFAULT_HABITS_CATALOG;
    const validIds = new Set(catalog.map((h) => h.id));

    const assignedHabitIds = (habitsRes.data ?? [])
      .map((r: Record<string, unknown>) => String(r.habit_id))
      .filter((id) => validIds.has(id))
      .slice(0, MAX_ACTIVE_HABITS);

    const safeAssigned =
      assignedHabitIds.length > 0
        ? assignedHabitIds
        : catalog.slice(0, Math.min(4, catalog.length)).map((h) => h.id);

    const lastActiveDate =
      typeof p.last_active_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.last_active_date)
        ? p.last_active_date
        : todayDate;

    const dailyLogs = (dailyLogsRes.data ?? []) as Record<string, unknown>[];
    const activeLogRow = dailyLogs.find((r) => r.date_key === lastActiveDate) ?? dailyLogs.find((r) => r.date_key === todayDate);
    const activeDate = (activeLogRow?.date_key as string | undefined) ?? lastActiveDate;

    const dailyRituals: Record<string, DailyRitualRecord> = {};
    for (const row of dailyLogs) {
      const dk = String(row.date_key);
      dailyRituals[dk] = {
        date: dk,
        morningCompleted: Boolean(row.morning_completed),
        priorities: Array.isArray(row.priorities) ? (row.priorities as MorningPriority[]) : [],
        microSuckHabitId: typeof row.micro_suck_habit_id === 'string' ? row.micro_suck_habit_id : null,
        availableHours: Number(row.available_hours ?? 4),
        phoneConsumeMinutes: Number(row.phone_consume_minutes ?? 0),
        shutdownCompleted: Boolean(row.shutdown_completed),
        tomorrowInbox: typeof row.tomorrow_inbox === 'string' ? row.tomorrow_inbox : '',
        closedAt: typeof row.closed_at === 'string' ? row.closed_at : undefined,
      };
    }

    const history: DayHistoryEntry[] = (historyRes.data ?? []).map((r: Record<string, unknown>) => ({
      date: String(r.date_key),
      outcome: r.outcome as DayHistoryEntry['outcome'],
      eloStart: Number(r.elo_start),
      eloEnd: Number(r.elo_end),
      eloDelta: Number(r.elo_delta),
      honorEnd: Number(r.honor_end),
      streakEnd: Number(r.streak_end),
      freezesEnd: Number(r.freezes_end),
      kFactorUsed: Number(r.k_factor_used),
      completedHabitIds: Array.isArray(r.completed_habit_ids) ? (r.completed_habit_ids as string[]) : [],
      randomChallengeCompletedId:
        typeof r.random_challenge_completed_id === 'string' ? r.random_challenge_completed_id : null,
      freezeAwarded: Boolean(r.freeze_awarded),
      compositeScore: r.composite_score !== null && r.composite_score !== undefined ? Number(r.composite_score) : undefined,
      flowSurgeTriggered: Boolean(r.flow_surge_triggered),
      surgeBonus: r.surge_bonus !== null && r.surge_bonus !== undefined ? Number(r.surge_bonus) : undefined,
      microSuckBonus: r.micro_suck_bonus !== null && r.micro_suck_bonus !== undefined ? Number(r.micro_suck_bonus) : undefined,
      innProtected: Boolean(r.inn_protected),
    }));

    const eloSeries: EloHistoryPoint[] = (seriesRes.data ?? []).map((r: Record<string, unknown>) => ({
      date: String(r.date_key),
      elo: Number(r.elo),
      label: typeof r.label === 'string' ? r.label : undefined,
    }));

    const focusSessions: FocusSessionRecord[] = (focusRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.session_id),
      completedAt: String(r.completed_at),
      durationMinutes: Number(r.duration_minutes),
      intention: String(r.intention ?? ''),
      status: (r.status === 'abandoned' ? 'abandoned' : 'completed') as FocusSessionRecord['status'],
      kind: (r.kind === 'nsdr' ? 'nsdr' : 'focus') as FocusSessionRecord['kind'],
      breakMinutes: typeof r.break_minutes === 'number' ? r.break_minutes : undefined,
      strictMode: Boolean(r.strict_mode),
      tabSwitches: Number(r.tab_switches ?? 0),
      estimatedTaxMinutes: Number(r.estimated_tax_minutes ?? 0),
      soundPreset: (r.sound_preset as FocusSessionRecord['soundPreset']) ?? 'none',
      gapMode: (r.gap_mode as FocusSessionRecord['gapMode']) ?? 'off',
      resumeNote: typeof r.resume_note === 'string' ? r.resume_note : undefined,
    }));

    const urgeLogs: UrgeLogEntry[] = (urgeRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.event_id),
      timestamp: String(r.occurred_at),
      trigger: String(r.emotion_trigger ?? 'Unspecified'),
      outcome: r.outcome as UrgeLogEntry['outcome'],
      durationSeconds: Number(r.wait_seconds ?? 0),
      targetApp: typeof r.target_app === 'string' ? r.target_app : undefined,
      interventionType:
        typeof r.intervention_type === 'string'
          ? (r.intervention_type as UrgeLogEntry['interventionType'])
          : undefined,
      eventOutcome:
        typeof r.event_outcome === 'string' ? (r.event_outcome as UrgeLogEntry['eventOutcome']) : undefined,
      positiveCargoAction:
        typeof r.positive_cargo_action === 'string' ? r.positive_cargo_action : undefined,
      note: typeof r.note === 'string' ? r.note : undefined,
    }));

    const slipLogs: SlipLogEntry[] = (slipRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.slip_id),
      date: String(r.date_key),
      timestamp: String(r.occurred_at),
      type: r.type as SlipLogEntry['type'],
      positiveCargo: typeof r.positive_cargo === 'string' ? r.positive_cargo : undefined,
      trigger: typeof r.trigger === 'string' ? r.trigger : undefined,
      eloDelta: Number(r.elo_delta),
      honorDelta: Number(r.honor_delta),
    }));

    const akRules: AkrasiaRule[] = (akRulesRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.rule_id),
      type: r.type as AkrasiaRule['type'],
      label: String(r.label),
      value: Number(r.value),
      unit: String(r.unit ?? ''),
      locked: Boolean(r.locked),
      stricterDirection: r.stricter_direction as AkrasiaRule['stricterDirection'],
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));

    const akPending: AkrasiaPendingChange[] = (akPendingRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.change_id),
      ruleId: String(r.rule_id),
      kind: r.kind as AkrasiaPendingChange['kind'],
      proposedValue:
        r.proposed_value !== null && r.proposed_value !== undefined ? Number(r.proposed_value) : undefined,
      requestedAt: String(r.requested_at),
      effectiveAt: String(r.effective_at),
      reason: typeof r.reason === 'string' ? r.reason : undefined,
    }));

    const shipLogs: ShipLogEntry[] = (shipsRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.entry_id),
      date: String(r.date_key),
      timestamp: String(r.created_at),
      summary: String(r.summary),
      category: r.category as ShipLogEntry['category'],
      minutesLogged: typeof r.minutes_logged === 'number' ? r.minutes_logged : undefined,
    }));

    const failureResumes: FailureResumeEntry[] = (failuresRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.entry_id),
      date: String(r.date_key),
      timestamp: String(r.created_at),
      trigger: String(r.trigger),
      loophole: String(r.loophole ?? ''),
      ruleUpgrade: String(r.rule_upgrade),
    }));

    const voiceNotes: VoiceNoteMeta[] = (voiceRes.data ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.note_id),
      createdAt: String(r.created_at),
      title: String(r.title),
      transcript: String(r.transcript ?? ''),
      durationSeconds: Number(r.duration_seconds ?? 0),
      hasAudio: Boolean(r.has_audio),
      mimeType: String(r.mime_type ?? 'text/plain'),
      storagePath: typeof r.storage_path === 'string' ? r.storage_path : undefined,
    }));

    const rawCircadian = (p.circadian_prefs ?? {}) as Partial<CircadianPreferences>;
    const rebuilt: UserState = {
      version: 2,
      schemaVersion: 2,
      onboarded: Boolean(p.onboarded),
      isWarmupDay: Boolean(p.is_warmup_day),
      simulatedHour: null,
      primaryBottleneck: typeof p.primary_bottleneck === 'string' ? p.primary_bottleneck : '',
      onboardingSource:
        p.onboarding_source === 'gemini' || p.onboarding_source === 'local-fallback'
          ? p.onboarding_source
          : null,
      onboardingAnswers: (p.onboarding_answers as OnboardingAnswers | null) ?? null,
      onboardingMeta: (p.onboarding_meta as OnboardingMeta | undefined) ?? undefined,
      elo: Number(p.elo ?? 850),
      startingElo: Number(p.starting_elo ?? 850),
      honor: Number(p.honor ?? 100),
      streak: Number(p.streak ?? 0),
      longestStreak: Number(p.longest_streak ?? 0),
      freezes: Number(p.freezes ?? 0),
      daysElapsed: Number(p.days_elapsed ?? 0),
      dailyTargetOverride: typeof p.daily_target_override === 'number' ? p.daily_target_override : null,
      assignedHabitIds: safeAssigned,
      today: {
        date: activeDate,
        completedDeltas: (activeLogRow?.completed_deltas as Record<string, number>) ?? {},
        randomChallengeHabitId:
          typeof activeLogRow?.random_challenge_habit_id === 'string'
            ? activeLogRow.random_challenge_habit_id
            : null,
        randomChallengeBonusDelta:
          activeLogRow?.random_challenge_bonus_delta !== null &&
          activeLogRow?.random_challenge_bonus_delta !== undefined
            ? Number(activeLogRow.random_challenge_bonus_delta)
            : null,
        randomChallengeCompleted: Boolean(activeLogRow?.random_challenge_completed),
        deepFocusMinutes: Number(activeLogRow?.deep_focus_minutes ?? 0),
        urgesSurfed: Number(activeLogRow?.urges_surfed ?? 0),
        urgesTotal: Number(activeLogRow?.urges_total ?? 0),
        sacredMorningDone: Boolean(activeLogRow?.sacred_morning_done),
        sacredEveningDone: Boolean(activeLogRow?.sacred_evening_done),
        microSuckDone: Boolean(activeLogRow?.micro_suck_done),
        microSuckResistance:
          typeof activeLogRow?.micro_suck_resistance === 'number'
            ? (activeLogRow.micro_suck_resistance as UserState['today']['microSuckResistance'])
            : null,
        honestSlipsWithCargo: Number(activeLogRow?.honest_slips_with_cargo ?? 0),
        honestSlipsNoCargo: Number(activeLogRow?.honest_slips_no_cargo ?? 0),
        lockBypasses: Number(activeLogRow?.lock_bypasses ?? 0),
        flowSurgeTriggered: Boolean(activeLogRow?.flow_surge_triggered),
        surgeBonus: Number(activeLogRow?.surge_bonus ?? 0),
        ...(() => {
          const v3 = (p.progression_state as Record<string, unknown> | null)?.v3State as
            | Record<string, unknown>
            | undefined;
          if (!v3 || v3.todayDate !== activeDate) return {};
          return {
            ...(v3.habitProgress && typeof v3.habitProgress === 'object'
              ? { habitProgress: v3.habitProgress as Record<string, number> }
              : {}),
            ...(typeof v3.focusEloAwarded === 'number' ? { focusEloAwarded: v3.focusEloAwarded } : {}),
            ...(typeof v3.urgeEloAwarded === 'number' ? { urgeEloAwarded: v3.urgeEloAwarded } : {}),
            ...(Array.isArray(v3.rewardedHabitIds)
              ? { rewardedHabitIds: v3.rewardedHabitIds as string[] }
              : {}),
          };
        })(),
      },
      history,
      eloSeries: eloSeries.length > 0 ? eloSeries : [{ date: todayDate, elo: Number(p.elo ?? 850), label: 'Start' }],
      catalog,
      lastActiveDate: activeDate,
      circadian: { ...DEFAULT_CIRCADIAN_PREFS, ...rawCircadian },
      focusSessions,
      urgeLogs,
      voiceNotes,
      innMode: { ...DEFAULT_INN_MODE, ...((p.inn_mode as InnModeState | null) ?? {}) },
      akrasia:
        akRules.length > 0 || akPending.length > 0
          ? { rules: akRules, pendingQueue: akPending }
          : { ...DEFAULT_AKRASIA_STATE },
      microSuckTracker: {
        ...DEFAULT_MICRO_SUCK_TRACKER,
        ...((p.micro_suck_tracker as MicroSuckTracker | null) ?? {}),
      },
      slipLogs,
      dailyRhythms: {
        shipLogs,
        failureResumes,
        dailyRituals,
      },
      systemMeta: (p.system_meta as SystemMeta | null) ?? null,
      progression: {
        ...DEFAULT_PROGRESSION_STATE,
        ...((p.progression_state as Partial<ProgressionState> | null) ?? {}),
        xp: Number(p.xp ?? (p.progression_state as Partial<ProgressionState> | null)?.xp ?? 0),
        coins: Number(p.coins ?? (p.progression_state as Partial<ProgressionState> | null)?.coins ?? 0),
        level: Number(p.level ?? (p.progression_state as Partial<ProgressionState> | null)?.level ?? 1),
      },
      ...(((p.progression_state as Record<string, unknown> | null)?.profileCustomization &&
        typeof (p.progression_state as Record<string, unknown>).profileCustomization === 'object')
        ? {
            profileCustomization: (p.progression_state as Record<string, unknown>)
              .profileCustomization as UserState['profileCustomization'],
          }
        : {}),
      ...(() => {
        const v3 = (p.progression_state as Record<string, unknown> | null)?.v3State as
          | Record<string, unknown>
          | undefined;
        if (!v3 || typeof v3 !== 'object') return {};
        return {
          ...(Array.isArray(v3.eloLedger)
            ? { eloLedger: v3.eloLedger as UserState['eloLedger'] }
            : {}),
          ...(v3.habitStats && typeof v3.habitStats === 'object'
            ? { habitStats: v3.habitStats as UserState['habitStats'] }
            : {}),
        };
      })(),
    };

    const caughtUp = catchUpMissedDaysV3(rebuilt, todayDate);
    lastSyncedHashByUser.set(userId, buildStateSyncFingerprint(rebuilt));
    const loadedCustomOnly = getCustomOnlyCatalog(catalog);
    lastSyncedCatalogHashByUser.set(
      userId,
      loadedCustomOnly.length === 0 ? 'EMPTY' : JSON.stringify(loadedCustomOnly)
    );
    return { state: caughtUp, error: null };
  } catch (err) {
    return { state: null, error: err instanceof Error ? err.message : 'Failed to load cloud state.' };
  }
}

/**
 * Push UserState cleanly into normalized Supabase tables.
 * Skips redundant network writes via in-memory JSON fingerprinting.
 */
export async function pushStateToSupabase(
  userMeta: SupabaseUserSummary,
  state: UserState,
  force = false
): Promise<{ ok: boolean; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase not configured.' };

  const fingerprint = buildStateSyncFingerprint(state);
  if (!force && lastSyncedHashByUser.get(userMeta.id) === fingerprint) {
    return { ok: true, error: null };
  }

  try {
    const uid = userMeta.id;
    const prog = getProgression(state);
    const safeName = getSafeDisplayName(userMeta);
    const profilePayload = {
      id: uid,
      email: userMeta.email,
      display_name: safeName,
      avatar_url: userMeta.avatarUrl,
      onboarded: state.onboarded,
      is_warmup_day: state.isWarmupDay,
      primary_bottleneck: state.primaryBottleneck,
      onboarding_source: state.onboardingSource,
      onboarding_answers: state.onboardingAnswers,
      onboarding_meta: state.onboardingMeta ?? null,
      system_meta: state.systemMeta ?? null,
      xp: prog.xp,
      coins: prog.coins,
      level: prog.level,
      progression_state: {
        ...prog,
        ...(state.profileCustomization ? { profileCustomization: state.profileCustomization } : {}),
        v3State: {
          eloLedger: (state.eloLedger ?? []).slice(0, 120),
          habitStats: state.habitStats ?? {},
          todayDate: state.today.date,
          habitProgress: state.today.habitProgress ?? {},
          focusEloAwarded: state.today.focusEloAwarded ?? 0,
          urgeEloAwarded: state.today.urgeEloAwarded ?? 0,
          rewardedHabitIds: state.today.rewardedHabitIds ?? [],
        },
      },
      elo: state.elo,
      starting_elo: state.startingElo,
      honor: state.honor,
      streak: state.streak,
      longest_streak: state.longestStreak,
      freezes: state.freezes,
      days_elapsed: state.daysElapsed,
      daily_target_override: state.dailyTargetOverride ?? null,
      last_active_date: state.today.date,
      circadian_prefs: state.circadian,
      inn_mode: state.innMode ?? DEFAULT_INN_MODE,
      micro_suck_tracker: state.microSuckTracker ?? DEFAULT_MICRO_SUCK_TRACKER,
    };

    const profileUpsert = await sb.from('profiles').upsert(profilePayload, { onConflict: 'id' });
    if (profileUpsert.error) return { ok: false, error: profileUpsert.error.message };

    // Sync public-safe social profile card (silently skips if social tables are not migrated yet)
    void syncPublicProfile(uid, state, safeName, userMeta.avatarUrl);

    if (prog.leaderboardOptIn) {
      await sb.from('leaderboard_entries').upsert(
        {
          user_id: uid,
          display_name: safeName,
          elo: Math.round(state.elo),
          xp: prog.xp,
          level: prog.level,
          streak: state.streak,
        },
        { onConflict: 'user_id' }
      );
    } else {
      await sb.from('leaderboard_entries').delete().eq('user_id', uid);
    }

    // Sync active habits (replace set cleanly for owner)
    await sb.from('user_habits').delete().eq('user_id', uid);
    if (state.assignedHabitIds.length > 0) {
      const res = await sb.from('user_habits').insert(
        state.assignedHabitIds.map((habitId, idx) => ({
          user_id: uid,
          habit_id: habitId,
          sort_order: idx,
          custom_friction: state.onboardingMeta?.habitFrictions?.[habitId] ?? null,
        }))
      );
      if (res.error) return { ok: false, error: res.error.message };
    }

    // Sync only custom or user-modified catalog rows (built-in 100 habits auto-merge on load)
    const customOnlyCatalog = getCustomOnlyCatalog(state.catalog);
    const catHash = customOnlyCatalog.length === 0 ? 'EMPTY' : JSON.stringify(customOnlyCatalog);
    if (force || lastSyncedCatalogHashByUser.get(uid) !== catHash) {
      await sb.from('custom_catalog_habits').delete().eq('user_id', uid);
      if (customOnlyCatalog.length > 0) {
        const catRes = await sb.from('custom_catalog_habits').insert(
          customOnlyCatalog.map((h) => ({ user_id: uid, habit_id: h.id, payload: h }))
        );
        if (catRes.error) return { ok: false, error: catRes.error.message };
      }
      lastSyncedCatalogHashByUser.set(uid, catHash);
    }

    const todayRitual = state.dailyRhythms?.dailyRituals[state.today.date];
    const dailyRow = {
      user_id: uid,
      date_key: state.today.date,
      completed_deltas: state.today.completedDeltas,
      random_challenge_habit_id: state.today.randomChallengeHabitId,
      random_challenge_bonus_delta: state.today.randomChallengeBonusDelta,
      random_challenge_completed: state.today.randomChallengeCompleted,
      deep_focus_minutes: state.today.deepFocusMinutes ?? 0,
      urges_surfed: state.today.urgesSurfed ?? 0,
      urges_total: state.today.urgesTotal ?? 0,
      sacred_morning_done: Boolean(state.today.sacredMorningDone),
      sacred_evening_done: Boolean(state.today.sacredEveningDone),
      micro_suck_done: Boolean(state.today.microSuckDone),
      micro_suck_resistance: state.today.microSuckResistance ?? null,
      honest_slips_with_cargo: state.today.honestSlipsWithCargo ?? 0,
      honest_slips_no_cargo: state.today.honestSlipsNoCargo ?? 0,
      lock_bypasses: state.today.lockBypasses ?? 0,
      flow_surge_triggered: Boolean(state.today.flowSurgeTriggered),
      surge_bonus: state.today.surgeBonus ?? 0,
      morning_completed: Boolean(todayRitual?.morningCompleted),
      priorities: todayRitual?.priorities ?? [],
      micro_suck_habit_id: todayRitual?.microSuckHabitId ?? null,
      available_hours: todayRitual?.availableHours ?? 4,
      phone_consume_minutes: todayRitual?.phoneConsumeMinutes ?? 0,
      shutdown_completed: Boolean(todayRitual?.shutdownCompleted),
      tomorrow_inbox: todayRitual?.tomorrowInbox ?? '',
      closed_at: todayRitual?.closedAt ?? null,
    };

    const tasks: PromiseLike<{ error: { message: string } | null }>[] = [
      sb.from('daily_logs').upsert(dailyRow, { onConflict: 'user_id,date_key' }),
    ];

    if (state.history.length > 0) {
      tasks.push(
        sb.from('day_history').upsert(
          state.history.slice(-120).map((h) => ({
            user_id: uid,
            date_key: h.date,
            outcome: h.outcome,
            elo_start: h.eloStart,
            elo_end: h.eloEnd,
            elo_delta: h.eloDelta,
            honor_end: h.honorEnd,
            streak_end: h.streakEnd,
            freezes_end: h.freezesEnd,
            k_factor_used: h.kFactorUsed,
            completed_habit_ids: h.completedHabitIds,
            random_challenge_completed_id: h.randomChallengeCompletedId,
            freeze_awarded: h.freezeAwarded,
            composite_score: h.compositeScore ?? null,
            flow_surge_triggered: Boolean(h.flowSurgeTriggered),
            surge_bonus: h.surgeBonus ?? null,
            micro_suck_bonus: h.microSuckBonus ?? null,
            inn_protected: Boolean(h.innProtected),
          })),
          { onConflict: 'user_id,date_key' }
        )
      );
    }

    if (state.eloSeries.length > 0) {
      const dedupedSeries = Array.from(new Map(state.eloSeries.map((pt) => [pt.date, pt])).values());
      tasks.push(
        sb.from('elo_series').upsert(
          dedupedSeries.slice(-180).map((pt) => ({
            user_id: uid,
            date_key: pt.date,
            elo: pt.elo,
            label: pt.label ?? null,
          })),
          { onConflict: 'user_id,date_key' }
        )
      );
    }

    if (state.focusSessions.length > 0) {
      tasks.push(
        sb.from('focus_sessions').upsert(
          state.focusSessions.slice(0, 60).map((s) => ({
            user_id: uid,
            session_id: s.id,
            completed_at: s.completedAt,
            duration_minutes: s.durationMinutes,
            intention: s.intention,
            status: s.status ?? 'completed',
            kind: s.kind ?? 'focus',
            break_minutes: s.breakMinutes ?? null,
            strict_mode: Boolean(s.strictMode),
            tab_switches: s.tabSwitches ?? 0,
            estimated_tax_minutes: s.estimatedTaxMinutes ?? 0,
            sound_preset: s.soundPreset ?? 'none',
            gap_mode: s.gapMode ?? 'off',
            resume_note: s.resumeNote ?? null,
          })),
          { onConflict: 'user_id,session_id' }
        )
      );
    }

    if (state.urgeLogs.length > 0) {
      tasks.push(
        sb.from('urge_events').upsert(
          state.urgeLogs.slice(0, 80).map((u) => {
            const dt = new Date(u.timestamp);
            const dateKey = Number.isNaN(dt.getTime()) ? state.today.date : formatDateKey(dt);
            return {
              user_id: uid,
              event_id: u.id,
              occurred_at: u.timestamp,
              date_key: dateKey,
              target_app: u.targetApp ?? 'App',
              emotion_trigger: u.trigger,
              intervention_type: u.interventionType ?? null,
              wait_seconds: u.durationSeconds,
              outcome: u.outcome,
              event_outcome: u.eventOutcome ?? null,
              positive_cargo_action: u.positiveCargoAction ?? null,
              note: u.note ?? null,
            };
          }),
          { onConflict: 'user_id,event_id' }
        )
      );
    }

    if ((state.slipLogs ?? []).length > 0) {
      tasks.push(
        sb.from('slip_logs').upsert(
          (state.slipLogs ?? []).slice(0, 80).map((s) => ({
            user_id: uid,
            slip_id: s.id,
            date_key: s.date,
            occurred_at: s.timestamp,
            type: s.type,
            positive_cargo: s.positiveCargo ?? null,
            trigger: s.trigger ?? null,
            elo_delta: s.eloDelta,
            honor_delta: s.honorDelta,
          })),
          { onConflict: 'user_id,slip_id' }
        )
      );
    }

    // Sync Akrasia rules & pending queue (delete + insert keeps deletions reflected)
    tasks.push(
      sb
        .from('akrasia_rules')
        .delete()
        .eq('user_id', uid)
        .then(async (delRes) => {
          if (delRes.error) return delRes;
          const rules = state.akrasia?.rules ?? [];
          if (rules.length === 0) return { error: null };
          return sb.from('akrasia_rules').insert(
            rules.map((r) => ({
              user_id: uid,
              rule_id: r.id,
              type: r.type,
              label: r.label,
              value: r.value,
              unit: r.unit,
              locked: r.locked,
              stricter_direction: r.stricterDirection,
              created_at: r.createdAt,
              updated_at: r.updatedAt,
            }))
          );
        })
    );

    tasks.push(
      sb
        .from('akrasia_pending_changes')
        .delete()
        .eq('user_id', uid)
        .then(async (delRes) => {
          if (delRes.error) return delRes;
          const queue = state.akrasia?.pendingQueue ?? [];
          if (queue.length === 0) return { error: null };
          return sb.from('akrasia_pending_changes').insert(
            queue.map((q) => ({
              user_id: uid,
              change_id: q.id,
              rule_id: q.ruleId,
              kind: q.kind,
              proposed_value: q.proposedValue ?? null,
              requested_at: q.requestedAt,
              effective_at: q.effectiveAt,
              reason: q.reason ?? null,
            }))
          );
        })
    );

    if ((state.dailyRhythms?.shipLogs ?? []).length > 0) {
      tasks.push(
        sb.from('ship_logs').upsert(
          (state.dailyRhythms?.shipLogs ?? []).slice(0, 80).map((s) => ({
            user_id: uid,
            entry_id: s.id,
            date_key: s.date,
            created_at: s.timestamp,
            summary: s.summary,
            category: s.category,
            minutes_logged: s.minutesLogged ?? null,
          })),
          { onConflict: 'user_id,entry_id' }
        )
      );
    }

    if ((state.dailyRhythms?.failureResumes ?? []).length > 0) {
      tasks.push(
        sb.from('failure_resumes').upsert(
          (state.dailyRhythms?.failureResumes ?? []).slice(0, 80).map((f) => ({
            user_id: uid,
            entry_id: f.id,
            date_key: f.date,
            created_at: f.timestamp,
            trigger: f.trigger,
            loophole: f.loophole,
            rule_upgrade: f.ruleUpgrade,
          })),
          { onConflict: 'user_id,entry_id' }
        )
      );
    }

    tasks.push(
      sb
        .from('voice_notes')
        .delete()
        .eq('user_id', uid)
        .then(async (delRes) => {
          if (delRes.error) return delRes;
          if (state.voiceNotes.length === 0) return { error: null };
          return sb.from('voice_notes').insert(
            state.voiceNotes.slice(0, 100).map((v) => ({
              user_id: uid,
              note_id: v.id,
              created_at: v.createdAt,
              title: v.title,
              transcript: v.transcript,
              duration_seconds: v.durationSeconds,
              has_audio: v.hasAudio,
              mime_type: v.mimeType,
              storage_path: v.storagePath ?? null,
            }))
          );
        })
    );

    const results = await Promise.all(tasks);
    const failed = results.find((r) => r.error);
    if (failed?.error) return { ok: false, error: failed.error.message };

    lastSyncedHashByUser.set(uid, fingerprint);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to sync state to Supabase.' };
  }
}

export async function uploadVoiceAudioToSupabase(
  userId: string,
  noteId: string,
  blob: Blob,
  mimeType: string
): Promise<{ storagePath: string | null; error: string | null }> {
  const sb = getSupabaseClient();
  if (!sb) return { storagePath: null, error: 'Supabase not configured.' };
  const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const safeId = noteId.replace(/[^a-zA-Z0-9_-]/g, '');
  const storagePath = `${userId}/${safeId}.${ext}`;
  const { error } = await sb.storage.from(VOICE_BUCKET).upload(storagePath, blob, {
    contentType: mimeType || 'audio/webm',
    upsert: true,
  });
  return { storagePath: error ? null : storagePath, error: error ? error.message : null };
}

export async function downloadVoiceAudioFromSupabase(
  storagePath: string
): Promise<Blob | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb.storage.from(VOICE_BUCKET).download(storagePath);
  if (error || !data) return null;
  return data;
}

export async function deleteVoiceAudioFromSupabase(storagePath: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.storage.from(VOICE_BUCKET).remove([storagePath]);
}

export async function fetchLeaderboardFromSupabase(): Promise<LeaderboardEntry[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data: sessionData } = await sb.auth.getSession();
    const currentUid = sessionData.session?.user?.id ?? null;
    const { data, error } = await sb
      .from('leaderboard_entries')
      .select('user_id, display_name, elo, xp, level, streak')
      .order('xp', { ascending: false })
      .order('elo', { ascending: false })
      .limit(50);
    if (error || !data) return null;
    return data.map((row) => ({
      userId: String(row.user_id),
      displayName: String(row.display_name || 'Member'),
      elo: Number(row.elo ?? 850),
      xp: Number(row.xp ?? 0),
      level: Number(row.level ?? 1),
      streak: Number(row.streak ?? 0),
      isCurrentUser: Boolean(currentUid && row.user_id === currentUid),
    }));
  } catch {
    return null;
  }
}
