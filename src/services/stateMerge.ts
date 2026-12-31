/**
 * Three-way merge of user state: `base` (last version this device and the cloud agreed on),
 * `local` (this device now) and `remote` (the cloud now).
 *
 * When only one side changed, that side wins as is. When both changed, the days since `base` are
 * replayed with the completions from both sides, so Elo, streaks and midnight penalties are
 * worked out once from the combined history rather than copied from whichever device saved last.
 */
import {
  addDays,
  clamp,
  diffCalendarDays,
  ELO_FLOOR_V2,
  MAX_ACTIVE_HABITS,
  MAX_FREEZES,
  MAX_HONOR_V2,
  MIN_HONOR_V2,
  round2,
} from '../engine/eloEngine';
import {
  applyUnifiedDailyRollover,
  completeHabitV3,
  MAX_LEDGER_ENTRIES,
} from '../engine/eloEngineV3';
import {
  computeLevelFromXp,
  DEFAULT_PROGRESSION_STATE,
  getProgression,
  HABIT_SESSION_COINS,
  HABIT_SESSION_XP,
  MISSIONS_CATALOG,
} from '../engine/missionsEngine';
import type {
  ComebackRoadmapState,
  EloLedgerEntry,
  Habit,
  ProgressionState,
  QuitPlan,
  SlipAutopsyPatch,
  UserState,
} from '../types';

export const MAX_VOICE_NOTES = 200;
const MAX_REPLAY_DAYS = 365;

/** JSON with sorted keys and no undefined values, so a round trip through the database compares equal. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const rec = v as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(rec)
          .sort()
          .filter((k) => rec[k] !== undefined)
          .map((k) => [k, rec[k]])
      );
    }
    return v;
  });
}

const same = (a: unknown, b: unknown): boolean => a === b || stableStringify(a) === stableStringify(b);

/** Everything that matters for "does this device have unsaved work?" (device-only fields left out). */
export function fingerprintState(state: UserState): string {
  const { simulatedHour: _hour, ...rest } = state;
  return stableStringify(rest);
}

/** Take the side that changed. If both did, prefer this device: it holds the user's latest action. */
function pick<T>(base: T, local: T, remote: T): T {
  if (same(local, base)) return remote;
  return local;
}

function unionBy<T>(local: T[], remote: T[], key: (item: T) => string, base?: T[]): T[] {
  const baseByKey = new Map((base ?? []).map((item) => [key(item), item]));
  const out = new Map<string, T>();
  for (const item of remote) out.set(key(item), item);
  for (const item of local) {
    const k = key(item);
    const other = out.get(k);
    const origin = baseByKey.get(k);
    out.set(k, other !== undefined && origin !== undefined ? pick(origin, item, other) : item);
  }
  return Array.from(out.values());
}

const newestFirst =
  <T>(time: (item: T) => string) =>
  (a: T, b: T): number =>
    time(b).localeCompare(time(a));

/** Voice notes the user deleted on `side` since `base` (not ones that fell off the length cap). */
export function deletedVoiceNoteIds(base: UserState, side: UserState): string[] {
  const kept = new Set(side.voiceNotes.map((n) => n.id));
  const oldest =
    side.voiceNotes.length >= MAX_VOICE_NOTES
      ? side.voiceNotes.reduce((min, n) => (n.createdAt < min ? n.createdAt : min), side.voiceNotes[0].createdAt)
      : '';
  return base.voiceNotes.filter((n) => !kept.has(n.id) && n.createdAt >= oldest).map((n) => n.id);
}

function mergeAssigned(base: string[], local: string[], remote: string[], valid: Set<string>): string[] {
  const baseSet = new Set(base);
  const localSet = new Set(local);
  const remoteSet = new Set(remote);
  // Keep the order of whichever side reordered or edited the plan
  const order = same(local, base) ? [...remote, ...local] : [...local, ...remote];
  const merged = Array.from(new Set(order)).filter((id) => {
    if (!valid.has(id)) return false;
    if (baseSet.has(id)) return localSet.has(id) && remoteSet.has(id); // removed on either side
    return true;
  });
  return (merged.length > 0 ? merged : order.filter((id) => valid.has(id))).slice(0, MAX_ACTIVE_HABITS);
}

function mergeCatalog(base: Habit[], local: Habit[], remote: Habit[]): Habit[] {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  const inBase = new Set(base.map((h) => h.id));
  const inLocal = new Set(local.map((h) => h.id));
  const inRemote = new Set(remote.map((h) => h.id));
  return unionBy(local, remote, (h) => h.id, base).filter(
    (h) => !inBase.has(h.id) || (inLocal.has(h.id) && inRemote.has(h.id))
  );
}

interface DayEvents {
  completed: string[];
}

/** Habits done on `date` according to one side, whether that day is still open or already closed. */
function eventsOn(side: UserState, date: string): DayEvents | null {
  if (side.today.date === date) return { completed: Object.keys(side.today.completedDeltas) };
  const entry = side.history.find((h) => h.date === date);
  return entry ? { completed: entry.completedHabitIds } : null;
}

/** Focus and Rewire Elo recorded on `date`, by ledger id so both sides can be combined. */
function bonusEntries(side: UserState, date: string): EloLedgerEntry[] {
  return (side.eloLedger ?? []).filter(
    (e) => e.date === date && (e.type === 'focus' || e.type === 'rewire')
  );
}

/** Rebuild the days from `base` to `endDate` using the completions of the given sides. */
function replay(base: UserState, sides: UserState[], endDate: string, catalog: Habit[], plan: string[]): UserState {
  const baseBonusIds = new Set((base.eloLedger ?? []).map((e) => e.id));
  let state: UserState = { ...base, catalog };
  const days = clamp(diffCalendarDays(base.today.date, endDate), 0, MAX_REPLAY_DAYS);
  for (let i = 0; i <= days; i++) {
    const date = state.today.date;
    const baseDone = new Set(date === base.today.date ? Object.keys(base.today.completedDeltas) : []);
    const known = sides.map((s) => eventsOn(s, date)).filter((e): e is DayEvents => e !== null);
    // Done if either side added it. Undone if it was in base and a side that knows this day dropped it.
    const done = new Set(known.flatMap((e) => e.completed));
    for (const id of baseDone) {
      if (known.some((e) => !e.completed.includes(id))) done.delete(id);
    }
    // A habit can be done one day and dropped from the plan later, so allow it for this day only
    const extra = Array.from(done).filter((id) => !plan.includes(id) && catalog.some((h) => h.id === id));
    state = { ...state, assignedHabitIds: [...plan, ...extra] };
    for (const id of Object.keys(state.today.completedDeltas)) {
      if (!done.has(id)) state = undoQuietly(state, id);
    }
    // Hour 0: a morning habit that was accepted on the warm-up day must not be refused on replay
    for (const id of done) state = completeHabitV3(state, id, 0).state;
    const bonuses = unionBy(
      sides[0] ? bonusEntries(sides[0], date) : [],
      sides[1] ? bonusEntries(sides[1], date) : [],
      (e) => e.id
    ).filter((e) => !baseBonusIds.has(e.id));
    if (bonuses.length > 0) {
      const sum = (type: EloLedgerEntry['type']) =>
        bonuses.filter((e) => e.type === type).reduce((t, e) => t + e.delta, 0);
      state = {
        ...state,
        elo: round2(state.elo + sum('focus') + sum('rewire')),
        today: {
          ...state.today,
          focusEloAwarded: (state.today.focusEloAwarded ?? 0) + sum('focus'),
          urgeEloAwarded: (state.today.urgeEloAwarded ?? 0) + sum('rewire'),
        },
      };
    }
    if (i < days) state = applyUnifiedDailyRollover(state, addDays(date, 1));
  }
  return { ...state, assignedHabitIds: plan };
}

function undoQuietly(state: UserState, id: string): UserState {
  const delta = state.today.completedDeltas[id] ?? 0;
  const completedDeltas = { ...state.today.completedDeltas };
  delete completedDeltas[id];
  return {
    ...state,
    elo: round2(Math.max(ELO_FLOOR_V2, state.elo - delta)),
    today: { ...state.today, completedDeltas },
  };
}

function mergeProgression(
  base: ProgressionState,
  local: ProgressionState,
  remote: ProgressionState,
  bothDidHabits: number
): ProgressionState {
  // The same mission claimed on both devices, or the same habit done on both, only pays once
  const claimedTwice = local.claimedMissionIds.filter(
    (id) => remote.claimedMissionIds.includes(id) && !base.claimedMissionIds.includes(id)
  );
  let dupXp = bothDidHabits * HABIT_SESSION_XP;
  let dupCoins = bothDidHabits * HABIT_SESSION_COINS;
  for (const key of claimedTwice) {
    const mission = MISSIONS_CATALOG.find((m) => key.endsWith(`:${m.id}`));
    dupXp += mission?.xpReward ?? 0;
    dupCoins += mission?.coinReward ?? 0;
  }
  const xp = Math.max(0, local.xp + remote.xp - base.xp - dupXp);
  return {
    ...remote,
    ...local,
    xp,
    level: computeLevelFromXp(xp),
    coins: Math.max(0, local.coins + remote.coins - base.coins - dupCoins),
    claimedMissionIds: Array.from(new Set([...local.claimedMissionIds, ...remote.claimedMissionIds])).slice(0, 120),
    unlockedItems: Array.from(new Set([...remote.unlockedItems, ...local.unlockedItems])),
    coinLedger: unionBy(local.coinLedger, remote.coinLedger, (e) => e.id)
      .sort(newestFirst((e) => e.timestamp))
      .slice(0, 40),
    lastConsistencyCoinDate:
      [local.lastConsistencyCoinDate ?? '', remote.lastConsistencyCoinDate ?? ''].sort().pop() || null,
    leaderboardOptIn: pick(base.leaderboardOptIn, local.leaderboardOptIn, remote.leaderboardOptIn),
  };
}

/** Rollover rows get a new random id on each device, so match those by day instead. */
function ledgerKey(e: EloLedgerEntry): string {
  return e.type === 'habit' || e.type === 'rollover' || e.type === 'shield'
    ? `${e.type}:${e.date}:${e.habitId ?? ''}`
    : e.id;
}

/** Key by key: whoever changed an entry wins, `both` decides when both did, and removed entries stay removed. */
function mergeRecord<T>(
  base: Record<string, T>,
  local: Record<string, T>,
  remote: Record<string, T>,
  both: (local: T, remote: T) => T
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const l = local[key];
    const r = remote[key];
    const b = base[key];
    if (l === undefined || r === undefined) {
      const only = l === undefined ? r : l;
      if (b === undefined || !same(only, b)) out[key] = only;
    } else if (same(l, r) || same(r, b)) out[key] = l;
    else out[key] = same(l, b) ? r : both(l, r);
  }
  return out;
}

function mergeQuitPlan(base: QuitPlan | undefined, local: QuitPlan, remote: QuitPlan): QuitPlan {
  const b = base ?? remote;
  const removedSlips = new Set(
    (base?.slips ?? [])
      .filter((s) => !local.slips.some((x) => x.id === s.id) || !remote.slips.some((x) => x.id === s.id))
      .map((s) => s.id)
  );
  const { endedAt: _l, ...rest } = local;
  const endedAt = pick(b.endedAt, local.endedAt, remote.endedAt);
  return {
    ...rest,
    customName: pick(b.customName, local.customName, remote.customName),
    startDate: pick(b.startDate, local.startDate, remote.startDate),
    rule: pick(b.rule, local.rule, remote.rule),
    why: pick(b.why, local.why, remote.why),
    triggers: pick(b.triggers, local.triggers, remote.triggers),
    swap: pick(b.swap, local.swap, remote.swap),
    minutesPerDay: pick(b.minutesPerDay, local.minutesPerDay, remote.minutesPerDay),
    moneyPerDay: pick(b.moneyPerDay, local.moneyPerDay, remote.moneyPerDay),
    currency: pick(b.currency, local.currency, remote.currency),
    createdAt: pick(b.createdAt, local.createdAt, remote.createdAt),
    // If one device says clean and the other says slip, the slip is the honest one
    days: mergeRecord(base?.days ?? {}, local.days, remote.days, (l, r) => (l === 'slip' ? l : r)),
    steps: mergeRecord(base?.steps ?? {}, local.steps, remote.steps, (l, r) => (l.note ? l : r)),
    slips: unionBy(local.slips, remote.slips, (s) => s.id)
      .filter((s) => !removedSlips.has(s.id))
      .sort(newestFirst((s) => s.at)),
    celebrated: Math.max(local.celebrated, remote.celebrated),
    ...(endedAt ? { endedAt } : {}),
  };
}

function mergeQuitPlans(
  base: QuitPlan[] | undefined,
  local: QuitPlan[] | undefined,
  remote: QuitPlan[] | undefined
): QuitPlan[] | undefined {
  if (!local && !remote) return undefined;
  const find = (list: QuitPlan[] | undefined, id: string) => list?.find((p) => p.id === id);
  const ids = new Set([...(local ?? []), ...(remote ?? [])].map((p) => p.id));
  const out: QuitPlan[] = [];
  for (const id of ids) {
    const l = find(local, id);
    const r = find(remote, id);
    const b = find(base, id);
    if (l && r) out.push(mergeQuitPlan(b, l, r));
    // In the base but missing on one side means it was deleted there
    else if (!b) out.push((l ?? r) as QuitPlan);
  }
  return out.sort(newestFirst((p) => p.createdAt)).slice(0, 12);
}


function mergeSlipAutopsyPatch(
  base: SlipAutopsyPatch | undefined,
  local: SlipAutopsyPatch,
  remote: SlipAutopsyPatch
): SlipAutopsyPatch {
  const b = base ?? remote;
  const checkpoints: Record<string, boolean> = {};
  for (const key of new Set([
    ...Object.keys(local.checkpoints),
    ...Object.keys(remote.checkpoints),
  ])) {
    const l = local.checkpoints[key];
    const r = remote.checkpoints[key];
    const orig = b.checkpoints[key];
    if (l === undefined) checkpoints[key] = Boolean(r);
    else if (r === undefined) checkpoints[key] = Boolean(l);
    else if (l === r) checkpoints[key] = l;
    else if (orig !== undefined && l === orig) checkpoints[key] = r;
    else if (orig !== undefined && r === orig) checkpoints[key] = l;
    else checkpoints[key] = Boolean(l || r);
  }
  const allHeld =
    Object.values(checkpoints).length >= 3 && Object.values(checkpoints).every(Boolean);
  let status: SlipAutopsyPatch['status'];
  if (allHeld) {
    status = 'patch_held';
  } else if (
    local.status === 'needs_stronger_friction' &&
    remote.status === 'needs_stronger_friction'
  ) {
    status = 'needs_stronger_friction';
  } else if (
    local.status === 'needs_stronger_friction' &&
    b.status !== 'needs_stronger_friction'
  ) {
    status = 'needs_stronger_friction';
  } else if (
    remote.status === 'needs_stronger_friction' &&
    b.status !== 'needs_stronger_friction'
  ) {
    status = 'needs_stronger_friction';
  } else {
    status = 'active';
  }

  return {
    ...pick(b, local, remote),
    checkpoints,
    status,
  };
}

function mergeSlipAutopsyPatches(
  base: SlipAutopsyPatch[] | undefined,
  local: SlipAutopsyPatch[] | undefined,
  remote: SlipAutopsyPatch[] | undefined
): SlipAutopsyPatch[] | undefined {
  if (!local && !remote) return undefined;
  const find = (list: SlipAutopsyPatch[] | undefined, id: string) => list?.find((p) => p.id === id);
  const ids = new Set([...(local ?? []), ...(remote ?? [])].map((p) => p.id));
  const out: SlipAutopsyPatch[] = [];
  for (const id of ids) {
    const l = find(local, id);
    const r = find(remote, id);
    const b = find(base, id);
    if (l && r) out.push(mergeSlipAutopsyPatch(b, l, r));
    else if (!b) out.push((l ?? r) as SlipAutopsyPatch);
  }
  return out.sort(newestFirst((p) => p.createdAt)).slice(0, 120);
}

function mergeComebackRoadmap(
  base: ComebackRoadmapState | undefined,
  local: ComebackRoadmapState | undefined,
  remote: ComebackRoadmapState | undefined
): ComebackRoadmapState | undefined {
  if (!local && !remote) return undefined;
  if (local && !remote) return base && same(local, base) ? undefined : local;
  if (!local && remote) return base && same(remote, base) ? undefined : remote;
  if (!local || !remote) return undefined;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  const preferLocal = (local.updatedAt ?? '') >= (remote.updatedAt ?? '');
  const primary = preferLocal ? local : remote;

  const dailyAnchors: Record<string, Record<string, boolean>> = {};
  for (const dateKey of new Set([
    ...Object.keys(local.dailyAnchors),
    ...Object.keys(remote.dailyAnchors),
  ])) {
    dailyAnchors[dateKey] = mergeRecord(
      base?.dailyAnchors[dateKey] ?? {},
      local.dailyAnchors[dateKey] ?? {},
      remote.dailyAnchors[dateKey] ?? {},
      (l, r) => Boolean(l || r)
    );
  }

  const deepMinutesByDate = mergeRecord(
    base?.deepMinutesByDate ?? {},
    local.deepMinutesByDate,
    remote.deepMinutesByDate,
    (l, r) => Math.min(240, Math.max(l, r))
  );

  const capstoneMilestones = unionBy(
    local.capstoneMilestones,
    remote.capstoneMilestones,
    (ms) => ms.id,
    base?.capstoneMilestones
  ).slice(0, 5);

  const frictionRatings = unionBy(
    local.frictionRatings,
    remote.frictionRatings,
    (f) => `${f.week}:${f.date}`,
    base?.frictionRatings
  ).slice(-24);

  const baseRest = new Set(base?.plannedRestDates ?? []);
  const localRest = new Set(local.plannedRestDates);
  const remoteRest = new Set(remote.plannedRestDates);
  const plannedRestDates = Array.from(new Set([...localRest, ...remoteRest]))
    .filter((d) => {
      const inL = localRest.has(d);
      const inR = remoteRest.has(d);
      const inB = baseRest.has(d);
      if (inL && inR) return true;
      if (inB && (!inL || !inR)) return false; // Removed on one device
      return true; // Added on one device
    })
    .sort()
    .slice(-60);

  return {
    ...primary,
    dailyAnchors,
    deepMinutesByDate,
    capstoneMilestones,
    frictionRatings,
    plannedRestDates,
    lastCalibrationWeek: Math.max(local.lastCalibrationWeek, remote.lastCalibrationWeek),
  };
}

export function mergeUserStates(base: UserState, local: UserState, remote: UserState): UserState {
  if (fingerprintState(local) === fingerprintState(base)) return remote;
  if (fingerprintState(remote) === fingerprintState(base)) return local;
  if (fingerprintState(local) === fingerprintState(remote)) return remote;

  // Finished setup on only one side: there is nothing to combine
  if (!base.onboarded || !local.onboarded || !remote.onboarded) {
    return local.onboarded && !remote.onboarded ? local : remote;
  }

  const catalog = mergeCatalog(base.catalog, local.catalog, remote.catalog);
  const valid = new Set(catalog.map((h) => h.id));
  const plan = mergeAssigned(base.assignedHabitIds, local.assignedHabitIds, remote.assignedHabitIds, valid);
  const endDate = local.today.date > remote.today.date ? local.today.date : remote.today.date;

  const merged = replay(base, [local, remote], endDate, catalog, plan);
  // Anything the replay does not model (slips, shield purchases, imports) shows up as the gap between
  // a side's real numbers and a replay of that side alone. Add both gaps back.
  const localOnly = replay(base, [local], local.today.date, catalog, local.assignedHabitIds);
  const remoteOnly = replay(base, [remote], remote.today.date, catalog, remote.assignedHabitIds);
  const gap = (field: 'elo' | 'honor' | 'freezes'): number =>
    local[field] - localOnly[field] + (remote[field] - remoteOnly[field]);

  const baseProg = getProgression(base);
  const bothDidHabits = (side: UserState) => new Set(side.today.rewardedHabitIds ?? []);
  const sharedToday =
    local.today.date === remote.today.date
      ? Array.from(bothDidHabits(local)).filter(
          (id) =>
            bothDidHabits(remote).has(id) &&
            !(base.today.date === local.today.date && bothDidHabits(base).has(id))
        ).length
      : 0;

  const removedNotes = new Set([...deletedVoiceNoteIds(base, local), ...deletedVoiceNoteIds(base, remote)]);
  const latest = [local, remote].filter((s) => s.today.date === endDate);
  const baseSameDay = base.today.date === endDate ? base.today : undefined;
  const addCounts = (field: 'urgesSurfed' | 'urgesTotal' | 'deepFocusMinutes' | 'honestSlipsWithCargo' | 'honestSlipsNoCargo' | 'lockBypasses') => {
    const origin = baseSameDay?.[field] ?? 0;
    return latest.reduce((sum, s) => sum + ((s.today[field] ?? 0) - origin), origin);
  };
  const progress: Record<string, number> = {};
  for (const s of latest) {
    for (const [id, n] of Object.entries(s.today.habitProgress ?? {})) {
      const origin = baseSameDay?.habitProgress?.[id] ?? 0;
      const other = latest.find((x) => x !== s)?.today.habitProgress?.[id] ?? origin;
      progress[id] = n === origin ? other : other === origin ? n : Math.max(n, other);
    }
  }

  const rhythms = [local.dailyRhythms, remote.dailyRhythms, base.dailyRhythms];
  const inReplay = new Set(merged.history.filter((h) => h.date >= base.today.date).map((h) => h.date));

  return {
    ...remote,
    onboarded: true,
    isWarmupDay: merged.isWarmupDay,
    simulatedHour: local.simulatedHour,
    primaryBottleneck: pick(base.primaryBottleneck, local.primaryBottleneck, remote.primaryBottleneck),
    onboardingSource: pick(base.onboardingSource, local.onboardingSource, remote.onboardingSource),
    onboardingAnswers: pick(base.onboardingAnswers, local.onboardingAnswers, remote.onboardingAnswers),
    onboardingMeta: pick(base.onboardingMeta, local.onboardingMeta, remote.onboardingMeta),
    startingElo: pick(base.startingElo, local.startingElo, remote.startingElo),
    elo: round2(clamp(merged.elo + gap('elo'), ELO_FLOOR_V2, 4000)),
    honor: round2(clamp(merged.honor + gap('honor'), MIN_HONOR_V2, MAX_HONOR_V2)),
    freezes: Math.round(clamp(merged.freezes + gap('freezes'), 0, MAX_FREEZES)),
    streak: merged.streak,
    longestStreak: Math.max(local.longestStreak, remote.longestStreak, merged.longestStreak),
    daysElapsed: Math.max(merged.daysElapsed, local.daysElapsed, remote.daysElapsed),
    assignedHabitIds: plan,
    catalog,
    today: {
      ...merged.today,
      urgesSurfed: addCounts('urgesSurfed'),
      urgesTotal: addCounts('urgesTotal'),
      deepFocusMinutes: addCounts('deepFocusMinutes'),
      honestSlipsWithCargo: addCounts('honestSlipsWithCargo'),
      honestSlipsNoCargo: addCounts('honestSlipsNoCargo'),
      lockBypasses: addCounts('lockBypasses'),
      microSuckDone: latest.some((s) => s.today.microSuckDone),
      microSuckResistance: latest.find((s) => s.today.microSuckResistance)?.today.microSuckResistance ?? null,
      habitProgress: { ...progress },
      rewardedHabitIds: Array.from(new Set(latest.flatMap((s) => s.today.rewardedHabitIds ?? []))),
    },
    history: [
      ...unionBy(local.history, remote.history, (h) => h.date).filter((h) => !inReplay.has(h.date)),
      ...merged.history.filter((h) => inReplay.has(h.date)),
    ].sort((a, b) => a.date.localeCompare(b.date)).slice(-365),
    eloSeries: unionBy(
      merged.eloSeries.filter((p) => p.date >= base.today.date),
      unionBy(local.eloSeries, remote.eloSeries, (p) => p.date),
      (p) => p.date
    ).sort((a, b) => a.date.localeCompare(b.date)).slice(-400),
    lastActiveDate: endDate,
    habitStats: { ...remote.habitStats, ...local.habitStats, ...merged.habitStats },
    eloLedger: unionBy(local.eloLedger ?? [], remote.eloLedger ?? [], ledgerKey)
      .sort(newestFirst((e) => e.timestamp))
      .slice(0, MAX_LEDGER_ENTRIES),
    circadian: pick(base.circadian, local.circadian, remote.circadian),
    innMode: pick(base.innMode, local.innMode, remote.innMode),
    microSuckTracker: pick(base.microSuckTracker, local.microSuckTracker, remote.microSuckTracker),
    dailyTargetOverride: pick(base.dailyTargetOverride, local.dailyTargetOverride, remote.dailyTargetOverride),
    systemMeta: pick(base.systemMeta, local.systemMeta, remote.systemMeta),
    profileCustomization: pick(base.profileCustomization, local.profileCustomization, remote.profileCustomization),
    akrasia: pick(base.akrasia, local.akrasia, remote.akrasia),
    quitPlans: mergeQuitPlans(base.quitPlans, local.quitPlans, remote.quitPlans),
    slipAutopsyPatches: mergeSlipAutopsyPatches(
      base.slipAutopsyPatches,
      local.slipAutopsyPatches,
      remote.slipAutopsyPatches
    ),
    comebackRoadmap: mergeComebackRoadmap(
      base.comebackRoadmap,
      local.comebackRoadmap,
      remote.comebackRoadmap
    ),
    outstandTourDone:
      Boolean(base.outstandTourDone || local.outstandTourDone || remote.outstandTourDone) || undefined,
    focusSessions: unionBy(local.focusSessions, remote.focusSessions, (s) => s.id, base.focusSessions)
      .sort(newestFirst((s) => s.completedAt))
      .slice(0, 200),
    urgeLogs: unionBy(local.urgeLogs, remote.urgeLogs, (u) => u.id)
      .sort(newestFirst((u) => u.timestamp))
      .slice(0, 300),
    slipLogs: unionBy(local.slipLogs ?? [], remote.slipLogs ?? [], (s) => s.id)
      .sort(newestFirst((s) => s.timestamp))
      .slice(0, 300),
    voiceNotes: unionBy(local.voiceNotes, remote.voiceNotes, (n) => n.id, base.voiceNotes)
      .filter((n) => !removedNotes.has(n.id))
      .sort(newestFirst((n) => n.createdAt))
      .slice(0, MAX_VOICE_NOTES),
    dailyRhythms: {
      shipLogs: unionBy(rhythms[0]?.shipLogs ?? [], rhythms[1]?.shipLogs ?? [], (s) => s.id)
        .sort(newestFirst((s) => s.timestamp))
        .slice(0, 200),
      failureResumes: unionBy(rhythms[0]?.failureResumes ?? [], rhythms[1]?.failureResumes ?? [], (f) => f.id)
        .sort(newestFirst((f) => f.timestamp))
        .slice(0, 200),
      dailyRituals: Object.fromEntries(
        unionBy(
          Object.entries(rhythms[0]?.dailyRituals ?? {}),
          Object.entries(rhythms[1]?.dailyRituals ?? {}),
          ([date]) => date,
          Object.entries(rhythms[2]?.dailyRituals ?? {})
        )
      ),
    },
    progression: mergeProgression(
      { ...DEFAULT_PROGRESSION_STATE, ...baseProg },
      getProgression(local),
      getProgression(remote),
      sharedToday
    ),
  };
}
