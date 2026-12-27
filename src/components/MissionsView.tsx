import { memo, useMemo } from 'react';
import { Award, Check, Coins, Shield, ShoppingBag, Sparkles } from 'lucide-react';
import { MAX_FREEZES } from '../engine/eloEngine';
import {
  COIN_SHOP_ITEMS,
  getLevelProgress,
  getMissionClaimKey,
  getMissionProgress,
  getProgression,
  MISSIONS_CATALOG,
} from '../engine/missionsEngine';
import type { AuthRole } from '../services/permissions';
import type { UserState } from '../types';

interface MissionsViewProps {
  state: UserState;
  role: AuthRole;
  displayName: string;
  onClaimMission: (missionId: string) => void;
  onPurchaseItem: (itemId: string) => void;
  onToggleLeaderboardOptIn: () => void;
}

export const MissionsView = memo(function MissionsView({
  state,
  onClaimMission,
  onPurchaseItem,
}: MissionsViewProps) {
  const prog = useMemo(() => getProgression(state), [state.progression]);
  const levelInfo = useMemo(() => getLevelProgress(prog.xp), [prog.xp]);
  const claimedSet = useMemo(() => new Set(prog.claimedMissionIds), [prog.claimedMissionIds]);
  const unlockedSet = useMemo(() => new Set(prog.unlockedItems), [prog.unlockedItems]);

  const levelPct = levelInfo.progressPct;
  const xpIntoLevel = Math.max(0, prog.xp - levelInfo.currentLevelXp);
  const xpSpan = Math.max(100, levelInfo.nextLevelXp - levelInfo.currentLevelXp);

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/win-trophy.webp"
            alt="Missions trophy"
            width={44}
            height={44}
            className="w-11 h-11 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Missions &amp; Rewards
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Earn XP, Coins, and Save Shields for staying consistent.
            </p>
          </div>
        </div>
      </header>

      {/* Level, Coins & Freezes Card */}
      <section className="calm-card rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--sage)]">
              Level {prog.level}
            </p>
            <p className="num text-[22px] font-semibold text-[var(--ink)]">
              {prog.xp} <span className="text-[13px] font-medium text-[var(--ink-muted)]">XP</span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 num">
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              {prog.coins} Coins
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-[var(--slate-soft)] border border-[var(--slate-border)] text-[var(--slate)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 num">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              {state.freezes}/{MAX_FREEZES} Shields
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="h-2 w-full rounded-full bg-[var(--inset-well)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--sage)] transition-all duration-500"
              style={{ width: `${levelPct}%` }}
            />
          </div>
          <p className="text-[11.5px] text-[var(--ink-muted)] num">
            {xpIntoLevel} / {xpSpan} XP to Level {levelInfo.level + 1}
          </p>
        </div>
      </section>

      {/* Clean Missions List */}
      <section className="space-y-2.5">
        <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)] px-0.5">
          Available missions
        </h2>

        <div className="space-y-2.5">
          {MISSIONS_CATALOG.map((m) => {
            const current = getMissionProgress(state, m);
            const claimKey = getMissionClaimKey(m, state.today.date);
            const claimed = claimedSet.has(claimKey);
            const ready = !claimed && current >= m.target;
            const pct = m.target > 0 ? Math.min(100, Math.round((current / m.target) * 100)) : 0;

            return (
              <div
                key={m.id}
                className={`rounded-2xl p-4 space-y-3 transition-ui ${
                  claimed ? 'obsidian-row-done' : 'calm-card'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-[14.5px] font-semibold text-[var(--ink)]">{m.title}</p>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--inset-well)] border border-[var(--border)] text-[11px] font-medium text-[var(--ink-secondary)] num">
                        +{m.xpReward} XP
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[11px] font-medium text-[var(--amber)] num">
                        +{m.coinReward} Coins
                      </span>
                      {m.freezeReward > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--slate-soft)] border border-[var(--slate-border)] text-[11px] font-medium text-[var(--slate)] num">
                          +{m.freezeReward} Shield
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                      {m.description}
                    </p>
                  </div>

                  {claimed ? (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                      Claimed
                    </span>
                  ) : ready ? (
                    <button
                      type="button"
                      onClick={() => onClaimMission(m.id)}
                      className="min-h-[34px] px-3.5 rounded-xl calm-btn-primary text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Claim
                    </button>
                  ) : (
                    <span className="num text-[12px] font-medium text-[var(--ink-muted)] shrink-0">
                      {Math.min(current, m.target)}/{m.target}
                    </span>
                  )}
                </div>

                {!claimed && (
                  <div className="h-1.5 w-full rounded-full bg-[var(--inset-well)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--sage)] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Coin Shop */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)] inline-flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
            Coin Shop
          </h2>
          <span className="text-[11.5px] text-[var(--ink-muted)] num">
            Balance: {prog.coins} Coins
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {COIN_SHOP_ITEMS.map((item) => {
            const isShield = item.category === 'consumable' && item.id === 'save_shield';
            const owned = !isShield && unlockedSet.has(item.id);
            const shieldFull = isShield && state.freezes >= MAX_FREEZES;
            const canAfford = prog.coins >= item.cost;
            const disabled = owned || shieldFull || !canAfford;

            return (
              <div
                key={item.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-3 transition-ui ${
                  owned ? 'obsidian-row-done' : 'calm-card'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
                      {isShield ? (
                        <Shield className="w-4 h-4 text-[var(--slate)] shrink-0" aria-hidden="true" />
                      ) : (
                        <Award className="w-4 h-4 text-[var(--sage)] shrink-0" aria-hidden="true" />
                      )}
                      {item.name}
                    </p>
                  </div>
                  <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="num text-[12px] font-semibold text-[var(--amber)]">
                    {item.cost} Coins
                  </span>

                  {owned ? (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold inline-flex items-center gap-1">
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                      Owned
                    </span>
                  ) : shieldFull ? (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] text-[11.5px] font-medium">
                      Max {MAX_FREEZES}/{MAX_FREEZES}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onPurchaseItem(item.id)}
                      className="min-h-[32px] px-3.5 rounded-xl calm-btn-primary text-[12px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {canAfford ? 'Buy' : `Need ${item.cost - prog.coins}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
});
