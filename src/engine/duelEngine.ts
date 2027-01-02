import type { DuelDurationDays, DuelMetric, FriendDuel, UserState } from '../types';

export interface DuelMetricMeta {
  id: DuelMetric;
  label: string;
  shortLabel: string;
  unit: string;
  defaultTitle: string;
}

export const DUEL_METRICS: ReadonlyArray<DuelMetricMeta> = [
  {
    id: 'focus_minutes',
    label: 'Focus minutes',
    shortLabel: 'Focus',
    unit: 'min',
    defaultTitle: 'Deep focus sprint',
  },
  {
    id: 'streak_days',
    label: 'Streak days',
    shortLabel: 'Streak',
    unit: 'd',
    defaultTitle: 'Streak battle',
  },
  {
    id: 'elo_gain',
    label: 'Elo climb',
    shortLabel: 'Elo',
    unit: 'Elo',
    defaultTitle: 'Elo duel',
  },
];

export const DUEL_DURATIONS: ReadonlyArray<{ days: DuelDurationDays; label: string }> = [
  { days: 1, label: '1 day' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
];

export function getDuelMetricMeta(metric: DuelMetric): DuelMetricMeta {
  return DUEL_METRICS.find((m) => m.id === metric) ?? DUEL_METRICS[0];
}

/**
 * Reads only non-sensitive aggregate progress from UserState.
 * Never reads quitPlans, slipAutopsyPatches, or voiceNotes transcripts.
 */
export function getUserMetricSnapshot(state: UserState, metric: DuelMetric): number {
  if (metric === 'focus_minutes') {
    return state.focusSessions.reduce((sum, s) => {
      if (s.status === 'abandoned' || s.kind === 'nsdr') return sum;
      const mins = Number.isFinite(s.durationMinutes) ? Math.max(0, s.durationMinutes) : 0;
      return sum + mins;
    }, 0);
  }
  if (metric === 'streak_days') {
    return Math.max(0, Math.floor(Number.isFinite(state.streak) ? state.streak : 0));
  }
  return Math.round(Number.isFinite(state.elo) ? state.elo : 850);
}

export function formatDuelValue(metric: DuelMetric, value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  const sign = safe > 0 ? '+' : '';
  if (metric === 'focus_minutes') return `${sign}${safe} min`;
  if (metric === 'streak_days') return `${sign}${safe}d`;
  return `${sign}${safe} Elo`;
}

export function formatDuelTimeLeft(endsAt: string | null, now: Date = new Date()): string {
  if (!endsAt) return '';
  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(endMs)) return '';
  const diffMs = endMs - now.getTime();
  if (diffMs <= 0) return 'Ended';
  const totalMins = Math.ceil(diffMs / 60_000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  if (hrs < 24) {
    const mins = totalMins % 60;
    return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
  }
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h left` : `${days}d left`;
}

export interface DuelProgressView {
  isChallenger: boolean;
  myProgress: number;
  oppProgress: number;
  mySharePct: number;
  oppSharePct: number;
  leader: 'me' | 'opponent' | 'tie';
  isExpired: boolean;
  timeLeftLabel: string;
}

export function computeDuelScore(startValue: number, currentValue: number, metric: DuelMetric): number {
  const delta = currentValue - startValue;
  if (metric === 'elo_gain') return Math.round(delta);
  return Math.max(0, Math.round(delta));
}

export function determineDuelWinnerId(duel: FriendDuel): string | null {
  const cScore = computeDuelScore(duel.challengerStart, duel.challengerCurrent, duel.metric);
  const oScore = computeDuelScore(duel.opponentStart, duel.opponentCurrent, duel.metric);
  if (cScore > oScore) return duel.challengerId;
  if (oScore > cScore) return duel.opponentId;
  return null;
}

export function computeDuelProgress(
  duel: FriendDuel,
  currentUserId: string,
  now: Date = new Date()
): DuelProgressView {
  const isChallenger = duel.challengerId === currentUserId;
  const cScore = computeDuelScore(duel.challengerStart, duel.challengerCurrent, duel.metric);
  const oScore = computeDuelScore(duel.opponentStart, duel.opponentCurrent, duel.metric);

  const myProgress = isChallenger ? cScore : oScore;
  const oppProgress = isChallenger ? oScore : cScore;

  // Offset bars cleanly if Elo deltas are negative
  const floor = Math.min(0, myProgress, oppProgress);
  const myMag = Math.max(0, myProgress - floor);
  const oppMag = Math.max(0, oppProgress - floor);
  const total = myMag + oppMag;

  const mySharePct = total === 0 ? 50 : Math.round((myMag / total) * 100);
  const oppSharePct = 100 - mySharePct;

  const leader: 'me' | 'opponent' | 'tie' =
    myProgress > oppProgress ? 'me' : oppProgress > myProgress ? 'opponent' : 'tie';

  const endMs = duel.endsAt ? Date.parse(duel.endsAt) : NaN;
  const isExpired = duel.status === 'active' && Number.isFinite(endMs) && now.getTime() >= endMs;

  return {
    isChallenger,
    myProgress,
    oppProgress,
    mySharePct,
    oppSharePct,
    leader,
    isExpired,
    timeLeftLabel:
      duel.status === 'active' ? formatDuelTimeLeft(duel.endsAt, now) : duel.status === 'completed' ? 'Finished' : '',
  };
}
