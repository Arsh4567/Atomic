import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, RefreshCw, Swords, Trash2, Trophy, X } from 'lucide-react';
import {
  computeDuelProgress,
  DUEL_DURATIONS,
  DUEL_METRICS,
  formatDuelValue,
  getDuelMetricMeta,
} from '../../engine/duelEngine';
import {
  acceptFriendDuel,
  createFriendDuel,
  declineFriendDuel,
  deleteFriendDuel,
  fetchFriendDuels,
  subscribeToFriendDuels,
  syncMyDuelScores,
} from '../../services/duelService';
import { notifyFriendPush } from '../../services/pushService';
import type {
  DuelDurationDays,
  DuelMetric,
  FriendDuel,
  FriendshipRecord,
  UserState,
} from '../../types';
import { FramedAvatar } from './ProfileBannerCard';

interface FriendDuelsPanelProps {
  currentUserId: string;
  userState: UserState;
  friends: FriendshipRecord[];
  preselectedFriendId?: string | null;
  onClearPreselected?: () => void;
  onPendingCountChange?: (count: number) => void;
  onNeedFriends?: () => void;
}

export function FriendDuelsPanel({
  currentUserId,
  userState,
  friends,
  preselectedFriendId,
  onClearPreselected,
  onPendingCountChange,
  onNeedFriends,
}: FriendDuelsPanelProps) {
  const [duels, setDuels] = useState<FriendDuel[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(Boolean(preselectedFriendId));
  const [opponentId, setOpponentId] = useState<string>(
    preselectedFriendId ?? friends[0]?.profile.userId ?? ''
  );
  const [metric, setMetric] = useState<DuelMetric>('focus_minutes');
  const [durationDays, setDurationDays] = useState<DuelDurationDays>(3);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (preselectedFriendId) {
      setOpponentId(preselectedFriendId);
      setComposerOpen(true);
    }
  }, [preselectedFriendId]);

  useEffect(() => {
    if (!opponentId && friends.length > 0) {
      setOpponentId(friends[0].profile.userId);
    }
  }, [friends, opponentId]);

  const loadDuels = useCallback(async () => {
    const res = await fetchFriendDuels(currentUserId);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setErrorMsg(null);
    setDuels(res.data);

    const incomingPending = res.data.filter(
      (d) => d.status === 'pending' && d.opponentId === currentUserId
    ).length;
    onPendingCountChange?.(incomingPending);

    // Sync live progress silently for active duels
    const updated = await syncMyDuelScores(currentUserId, res.data, userState);
    if (updated) {
      const fresh = await fetchFriendDuels(currentUserId);
      if (!fresh.error) {
        setDuels(fresh.data);
        const count = fresh.data.filter(
          (d) => d.status === 'pending' && d.opponentId === currentUserId
        ).length;
        onPendingCountChange?.(count);
      }
    }
  }, [currentUserId, userState, onPendingCountChange]);

  useEffect(() => {
    setLoading(true);
    void loadDuels();
  }, [loadDuels]);

  useEffect(() => {
    return subscribeToFriendDuels(currentUserId, () => {
      void loadDuels();
    });
  }, [currentUserId, loadDuels]);

  const handleRefresh = async () => {
    setSyncing(true);
    setNotice(null);
    await loadDuels();
    setSyncing(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opponentId || creating) return;
    setCreating(true);
    setErrorMsg(null);
    setNotice(null);
    const res = await createFriendDuel({
      challengerId: currentUserId,
      opponentId,
      metric,
      durationDays,
      title,
      state: userState,
    });
    setCreating(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not send duel.');
      return;
    }
    setTitle('');
    setComposerOpen(false);
    onClearPreselected?.();
    setNotice('Duel sent.');
    void notifyFriendPush(opponentId, 'duel_invite');
    await loadDuels();
  };

  const handleAccept = async (duel: FriendDuel) => {
    setBusyId(duel.id);
    setErrorMsg(null);
    const res = await acceptFriendDuel(duel, userState);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not accept duel.');
      return;
    }
    setNotice('Duel started.');
    void notifyFriendPush(duel.challengerId, 'duel_accepted');
    await loadDuels();
  };

  const handleDecline = async (duelId: string) => {
    setBusyId(duelId);
    setErrorMsg(null);
    const res = await declineFriendDuel(duelId);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not decline duel.');
      return;
    }
    await loadDuels();
  };

  const handleDelete = async (duelId: string) => {
    setBusyId(duelId);
    setErrorMsg(null);
    const res = await deleteFriendDuel(duelId);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not remove duel.');
      return;
    }
    await loadDuels();
  };

  const handleRematch = (duel: FriendDuel) => {
    setOpponentId(duel.opponentProfile.userId);
    setMetric(duel.metric);
    setDurationDays(duel.durationDays);
    setTitle(duel.title);
    setComposerOpen(true);
  };

  const { activeDuels, incomingInvites, outgoingInvites, pastDuels } = useMemo(() => {
    const active: FriendDuel[] = [];
    const incoming: FriendDuel[] = [];
    const outgoing: FriendDuel[] = [];
    const past: FriendDuel[] = [];
    for (const d of duels) {
      if (d.status === 'active') active.push(d);
      else if (d.status === 'pending' && d.opponentId === currentUserId) incoming.push(d);
      else if (d.status === 'pending') outgoing.push(d);
      else past.push(d);
    }
    return { activeDuels: active, incomingInvites: incoming, outgoingInvites: outgoing, pastDuels: past };
  }, [duels, currentUserId]);

  const canCreate = friends.length > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (!canCreate) {
              onNeedFriends?.();
              return;
            }
            setComposerOpen((o) => !o);
            if (composerOpen) onClearPreselected?.();
          }}
          className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Swords className="w-4 h-4" aria-hidden="true" />
          {composerOpen ? 'Close' : 'New duel'}
        </button>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={syncing}
          className="min-h-[40px] px-3 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          aria-label="Sync duel scores"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          Sync
        </button>
      </div>

      {(errorMsg || notice) && (
        <p
          role={errorMsg ? 'alert' : 'status'}
          className={`px-3.5 py-2.5 rounded-xl text-[13px] font-medium ${
            errorMsg
              ? 'bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
              : 'bg-[var(--sage-soft)] text-[var(--sage-strong)]'
          }`}
        >
          {errorMsg ?? notice}
        </p>
      )}

      {composerOpen && canCreate && (
        <form onSubmit={(e) => void handleCreate(e)} className="calm-card rounded-2xl p-4 space-y-3.5">
          <div>
            <label htmlFor="duel-friend" className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-1.5">
              Friend
            </label>
            <select
              id="duel-friend"
              value={opponentId}
              onChange={(e) => setOpponentId(e.target.value)}
              className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
            >
              {friends.map((f) => (
                <option key={f.profile.userId} value={f.profile.userId}>
                  {f.profile.displayName}
                  {f.profile.username ? ` (@${f.profile.username})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <p className="text-[12.5px] font-medium text-[var(--ink-secondary)]">Challenge</p>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
              {DUEL_METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={metric === m.id}
                  onClick={() => setMetric(m.id)}
                  className={`min-h-[38px] rounded-lg text-[12.5px] font-semibold border cursor-pointer transition-colors ${
                    metric === m.id ? 'segment-active' : 'border-transparent text-[var(--ink-secondary)]'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[12.5px] font-medium text-[var(--ink-secondary)]">Length</p>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
              {DUEL_DURATIONS.map((d) => (
                <button
                  key={d.days}
                  type="button"
                  aria-pressed={durationDays === d.days}
                  onClick={() => setDurationDays(d.days)}
                  className={`min-h-[38px] rounded-lg text-[12.5px] font-semibold num border cursor-pointer transition-colors ${
                    durationDays === d.days ? 'segment-active' : 'border-transparent text-[var(--ink-secondary)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="duel-title" className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-1.5">
              Title (optional)
            </label>
            <input
              id="duel-title"
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={getDuelMetricMeta(metric).defaultTitle}
              className="calm-input w-full min-h-[42px] rounded-xl px-3 text-[13.5px]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false);
                onClearPreselected?.();
              }}
              className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !opponentId}
              className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {creating ? 'Sending…' : 'Send duel'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-center text-[13px] text-[var(--ink-muted)] py-8">Loading duels...</p>
      ) : incomingInvites.length === 0 &&
        activeDuels.length === 0 &&
        outgoingInvites.length === 0 &&
        pastDuels.length === 0 ? (
        <div className="text-center py-8 space-y-2">
          <Swords className="w-8 h-8 text-[var(--ink-muted)] mx-auto" aria-hidden="true" />
          <p className="text-[14.5px] font-semibold text-[var(--ink)]">
            {friends.length === 0 ? 'Add a friend to duel' : 'No duels yet'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {incomingInvites.length > 0 && (
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                Invites ({incomingInvites.length})
              </p>
              {incomingInvites.map((duel) => {
                const meta = getDuelMetricMeta(duel.metric);
                return (
                  <div key={duel.id} className="calm-card rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FramedAvatar
                        avatarUrl={duel.opponentProfile.avatarUrl}
                        displayName={duel.opponentProfile.displayName}
                        frameId={duel.opponentProfile.frameId}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-[var(--ink)] truncate">{duel.title}</p>
                        <p className="text-[12px] text-[var(--ink-muted)] truncate">
                          {duel.opponentProfile.displayName} · {meta.label} · {duel.durationDays}d
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === duel.id}
                        onClick={() => void handleAccept(duel)}
                        className="flex-1 min-h-[40px] rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === duel.id}
                        onClick={() => void handleDecline(duel.id)}
                        className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeDuels.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                Active ({activeDuels.length})
              </p>
              {activeDuels.map((duel) => {
                const prog = computeDuelProgress(duel, currentUserId);
                const meta = getDuelMetricMeta(duel.metric);
                return (
                  <div key={duel.id} className="calm-card rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FramedAvatar
                          avatarUrl={duel.opponentProfile.avatarUrl}
                          displayName={duel.opponentProfile.displayName}
                          frameId={duel.opponentProfile.frameId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[var(--ink)] truncate">{duel.title}</p>
                          <p className="text-[12px] text-[var(--ink-muted)] truncate">
                            vs {duel.opponentProfile.displayName} · {meta.shortLabel}
                          </p>
                        </div>
                      </div>
                      <span className="num text-[12px] font-medium text-[var(--amber)] shrink-0">
                        {prog.timeLeftLabel}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[12.5px] font-semibold num">
                        <span className={prog.leader === 'me' ? 'text-[var(--amber)]' : 'text-[var(--ink)]'}>
                          You {formatDuelValue(duel.metric, prog.myProgress)}
                        </span>
                        <span
                          className={
                            prog.leader === 'opponent' ? 'text-[var(--sage-strong)]' : 'text-[var(--ink-secondary)]'
                          }
                        >
                          {formatDuelValue(duel.metric, prog.oppProgress)} {duel.opponentProfile.displayName.split(' ')[0]}
                        </span>
                      </div>

                      <div
                        className="h-2.5 rounded-full overflow-hidden bg-[var(--inset-well)] flex"
                        role="img"
                        aria-label={`You ${formatDuelValue(duel.metric, prog.myProgress)}, ${duel.opponentProfile.displayName} ${formatDuelValue(duel.metric, prog.oppProgress)}`}
                      >
                        <div
                          className="h-full bg-[var(--amber)] transition-[width] duration-300"
                          style={{ width: `${prog.mySharePct}%` }}
                        />
                        <div
                          className="h-full bg-[var(--sage)] transition-[width] duration-300"
                          style={{ width: `${prog.oppSharePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {outgoingInvites.length > 0 && (
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                Waiting ({outgoingInvites.length})
              </p>
              {outgoingInvites.map((duel) => {
                const meta = getDuelMetricMeta(duel.metric);
                return (
                  <div key={duel.id} className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">{duel.title}</p>
                      <p className="text-[12px] text-[var(--ink-muted)] truncate">
                        {duel.opponentProfile.displayName} · {meta.shortLabel} · {duel.durationDays}d
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === duel.id}
                      onClick={() => void handleDelete(duel.id)}
                      className="min-h-[38px] px-3 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {pastDuels.length > 0 && (
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                Past ({pastDuels.length})
              </p>
              {pastDuels.map((duel) => {
                const prog = computeDuelProgress(duel, currentUserId);
                const won = duel.status === 'completed' && duel.winnerId === currentUserId;
                const lost =
                  duel.status === 'completed' && duel.winnerId !== null && duel.winnerId !== currentUserId;
                const badgeText =
                  duel.status === 'declined' ? 'Declined' : won ? 'Won' : lost ? 'Lost' : 'Tie';
                return (
                  <div key={duel.id} className="calm-card rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">{duel.title}</p>
                        <p className="text-[12px] text-[var(--ink-muted)] truncate num">
                          vs {duel.opponentProfile.displayName} · {formatDuelValue(duel.metric, prog.myProgress)} /{' '}
                          {formatDuelValue(duel.metric, prog.oppProgress)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                          won
                            ? 'bg-[var(--amber-soft)] text-[var(--amber)]'
                            : lost
                              ? 'bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
                              : 'bg-[var(--inset-well)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {won && <Trophy className="w-3 h-3" aria-hidden="true" />}
                        {badgeText}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      {friends.some((f) => f.profile.userId === duel.opponentProfile.userId) && (
                        <button
                          type="button"
                          onClick={() => handleRematch(duel)}
                          className="min-h-[34px] px-3 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer"
                        >
                          Rematch
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === duel.id}
                        onClick={() => void handleDelete(duel.id)}
                        aria-label={`Remove ${duel.title}`}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--terracotta)] hover:bg-[var(--terracotta-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
