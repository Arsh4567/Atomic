import { memo, useEffect, useMemo, useState } from 'react';
import { Award, Check, Coins, Flame, Shield, Sparkles, Trophy } from 'lucide-react';
import { MAX_FREEZES } from '../engine/eloEngine';
import {
  buildPreviewLeaderboard,
  COIN_SHOP_ITEMS,
  getLevelProgress,
  getMissionClaimKey,
  getMissionProgress,
  getProgression,
  MISSIONS_CATALOG,
} from '../engine/missionsEngine';
import type { AuthRole } from '../services/permissions';
import { fetchLeaderboardFromSupabase } from '../services/supabaseSync';
import type { LeaderboardEntry, MissionDifficulty, UserState } from '../types';
import { AppEmoji } from './ui/AppEmoji';
import { PageHeader } from './ui/PageHeader';
import { ScrollReveal } from './ui/ScrollReveal';

interface MissionsViewProps {
  state: UserState;
  role: AuthRole;
  displayName: string;
  onClaimMission: (missionId: string) => void;
  onPurchaseItem: (itemId: string) => void;
  onToggleLeaderboardOptIn: () => void;
}

type MissionsTab = 'missions' | 'leaderboard' | 'coins';

const DIFF_META: Record<MissionDifficulty, { label: string; badgeClass: string }> = {
  easy: {
    label: 'Easy',
    badgeClass: 'border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--ink-secondary)]',
  },
  moderate: {
    label: 'Moderate · Freeze',
    badgeClass: 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)]',
  },
  hard: {
    label: 'Hard · Freeze',
    badgeClass: 'border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]',
  },
};

export const MissionsView = memo(function MissionsView({
  state,
  role,
  displayName,
  onClaimMission,
  onPurchaseItem,
  onToggleLeaderboardOptIn,
}: MissionsViewProps) {
  const [tab, setTab] = useState<MissionsTab>('missions');
  const [remoteRows, setRemoteRows] = useState<LeaderboardEntry[] | null>(null);
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  const prog = useMemo(() => getProgression(state), [state.progression]);
  const levelInfo = useMemo(() => getLevelProgress(prog.xp), [prog.xp]);

  useEffect(() => {
    if (tab !== 'leaderboard' || role !== 'member') return;
    let active = true;
    void fetchLeaderboardFromSupabase().then((rows) => {
      if (active && rows && rows.length > 0) {
        setRemoteRows(rows);
      }
    });
    return () => {
      active = false;
    };
  }, [tab, role, prog.xp]);

  const leaderboard = useMemo(() => {
    if (role === 'member' && remoteRows && remoteRows.length > 0) {
      return remoteRows;
    }
    return buildPreviewLeaderboard(state, displayName);
  }, [role, remoteRows, state, displayName]);

  const isPreviewBoard = !(role === 'member' && remoteRows && remoteRows.length > 0);

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        emoji="missions"
        title="Missions"
        action={
          <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11.5px] font-medium text-[var(--ink-secondary)]">
            Side quests
          </span>
        }
      />

      {/* Bento Progression Summary Grid */}
      <section className="grid grid-cols-12 gap-2.5 sm:gap-3">
        <div className="col-span-12 sm:col-span-6 bento-tile obsidian-hero-glow rounded-[22px] p-4 sm:p-5 flex items-center gap-3.5">
          <AppEmoji name="xp" size={34} />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-[var(--ink)]">Lvl {levelInfo.level}</span>
              <span className="num text-[var(--ink-muted)]">
                {prog.xp} / {levelInfo.nextLevelXp} XP
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--inset-well)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--sage)] progress-sheen transition-all duration-300"
                style={{ width: `${levelInfo.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="col-span-6 sm:col-span-3 bento-tile rounded-[22px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
            <AppEmoji name="coin" size={20} staticIcon />
            <span>Coins</span>
          </div>
          <p className="num text-[24px] font-semibold text-[var(--ink)] leading-none">
            {prog.coins}
          </p>
        </div>

        <div className="col-span-6 sm:col-span-3 bento-tile rounded-[22px] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
            <Shield className="w-4 h-4 text-[var(--sage)] shrink-0" aria-hidden="true" />
            <span>Freezes</span>
          </div>
          <p className="num text-[24px] font-semibold text-[var(--ink)] leading-none">
            {state.freezes}/{MAX_FREEZES}
          </p>
        </div>
      </section>

      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Missions sections"
        className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-1 gap-0.5"
      >
        {(
          [
            { id: 'missions', label: 'Missions', icon: Sparkles },
            { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
            { id: 'coins', label: 'Coins', icon: Coins },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`min-h-[34px] px-3.5 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer border ${
                active
                  ? 'segment-active'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Missions */}
      {tab === 'missions' && (
        <div className="space-y-3" data-testid="missions-list">
          {MISSIONS_CATALOG.map((mission, idx) => {
            const current = getMissionProgress(state, mission);
            const claimKey = getMissionClaimKey(mission, state.today.date);
            const claimed = prog.claimedMissionIds.includes(claimKey);
            const ready = !claimed && current >= mission.target;
            const pct = Math.min(100, Math.round((current / Math.max(1, mission.target)) * 100));
            const meta = DIFF_META[mission.difficulty];

            return (
              <ScrollReveal key={mission.id} delayMs={Math.min(idx * 40, 160)}>
              <article
                className="bento-tile card-hover-lift rounded-[20px] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14.5px] font-semibold text-[var(--ink)]">
                        {mission.title}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[var(--ink-secondary)] leading-snug">
                      {mission.description}
                    </p>
                  </div>

                  {claimed ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)] text-[12px] font-semibold shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => onClaimMission(mission.id)}
                      data-testid={`claim-mission-${mission.id}`}
                      className={`min-h-[38px] px-3.5 rounded-xl text-[12.5px] font-semibold shrink-0 transition-ui ${
                        ready
                          ? 'btn-shimmer calm-btn-primary cursor-pointer'
                          : 'bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
                      }`}
                    >
                      {ready ? 'Claim reward' : `${Math.min(current, mission.target)}/${mission.target}`}
                    </button>
                  )}
                </div>

                {/* Progress & rewards */}
                <div className="space-y-2">
                  <div className="h-1.5 rounded-full bg-[var(--inset-well)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        claimed || ready ? 'bg-[var(--sage)]' : 'bg-[var(--slate)]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11.5px] num text-[var(--ink-muted)]">
                    <span>+{mission.xpReward} XP</span>
                    <span className="text-[var(--amber)]">+{mission.coinReward} Coins</span>
                    {mission.freezeReward > 0 && (
                      <span className="inline-flex items-center gap-1 text-[var(--slate)] font-semibold">
                        <Shield className="w-3 h-3" aria-hidden="true" />
                        +{mission.freezeReward} Freeze{mission.freezeReward > 1 ? 's' : ''}
                      </span>
                    )}
                    <span className="ml-auto capitalize">{mission.cadence}</span>
                  </div>
                </div>
              </article>
              </ScrollReveal>
            );
          })}
        </div>
      )}

      {/* Tab 2: Leaderboard */}
      {tab === 'leaderboard' && (
        <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="missions-leaderboard">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--ink)]">Leaderboard</h2>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                {isPreviewBoard
                  ? 'Showing local benchmark cohort until more signed-in members opt in.'
                  : 'Live opted-in member rankings by XP and Elo.'}
              </p>
            </div>
            {role === 'member' && (
              <button
                type="button"
                onClick={onToggleLeaderboardOptIn}
                className="min-h-[34px] px-3 rounded-lg calm-btn-secondary text-[11.5px] font-medium cursor-pointer"
              >
                {prog.leaderboardOptIn ? 'Visible on board' : 'Hidden from board'}
              </button>
            )}
          </div>

          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {leaderboard.map((row, index) => (
              <li
                key={row.userId}
                className={`py-3 flex items-center justify-between gap-3 ${
                  row.isCurrentUser ? 'px-2.5 -mx-2.5 rounded-xl bg-[var(--elevated)]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="num w-6 text-[12px] font-semibold text-[var(--ink-muted)] shrink-0">
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                      {row.displayName}
                      {row.isCurrentUser && (
                        <span className="ml-1.5 text-[11px] font-medium text-[var(--sage)]">(You)</span>
                      )}
                      {row.isPreview && (
                        <span className="ml-1.5 text-[10.5px] font-normal text-[var(--ink-muted)]">
                          benchmark
                        </span>
                      )}
                    </p>
                    <p className="num text-[11.5px] text-[var(--ink-muted)]">
                      Lvl {row.level} · Elo {row.elo}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 num text-[12px]">
                  <span className="inline-flex items-center gap-1 text-[var(--amber)]">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    {row.streak}d
                  </span>
                  <span className="font-semibold text-[var(--ink)]">{row.xp} XP</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tab 3: Coins & Cosmetic Unlocks */}
      {tab === 'coins' && (
        <div className="space-y-4" data-testid="missions-coins">
          <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[var(--ink)]">Crests &amp; Unlocks</h2>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                Earned through daily consistency and missions. Streak Freezes are never sold here — earn them via Moderate &amp; Hard Missions.
              </p>
            </div>

            {shopNotice && (
              <p role="status" className="text-[12px] font-medium text-[var(--sage)]">
                {shopNotice}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {COIN_SHOP_ITEMS.map((item) => {
                const owned = prog.unlockedItems.includes(item.id);
                const canAfford = prog.coins >= item.cost;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[var(--ink)] font-semibold text-[13px]">
                        <Award className="w-4 h-4 text-[var(--amber)] shrink-0" aria-hidden="true" />
                        {item.name}
                      </div>
                      <p className="text-[11.5px] text-[var(--ink-secondary)] leading-snug">
                        {item.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={owned || !canAfford}
                      onClick={() => {
                        onPurchaseItem(item.id);
                        setShopNotice(`Unlocked ${item.name}`);
                      }}
                      className={`min-h-[36px] px-3 rounded-lg text-[12px] font-semibold num transition-ui ${
                        owned
                          ? 'bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)]'
                          : canAfford
                          ? 'calm-btn-primary cursor-pointer'
                          : 'bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
                      }`}
                    >
                      {owned ? 'Owned' : `${item.cost} Coins`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-2.5">
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Recent Coin activity</h2>
            {prog.coinLedger.length === 0 ? (
              <p className="text-[12.5px] text-[var(--ink-muted)] py-2">
                Complete guided System sessions or claim Missions to start earning Coins.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {prog.coinLedger.slice(0, 10).map((entry) => (
                  <li key={entry.id} className="py-2 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="text-[var(--ink-secondary)] truncate">{entry.reason}</span>
                    <span
                      className={`num font-semibold shrink-0 ${
                        entry.amount >= 0 ? 'text-[var(--amber)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {entry.amount >= 0 ? `+${entry.amount}` : entry.amount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
});
