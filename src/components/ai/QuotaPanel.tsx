import { Clock, ShieldCheck, Users } from 'lucide-react';
import {
  AI_DEFAULT_POOL_TOKENS,
  AI_DEFAULT_TARGET_USERS,
  AI_DEFAULT_USER_DAILY_TOKENS,
  AI_MODELS_META,
  formatResetCountdown,
  formatTokenCount,
} from '../../data/aiModels';
import type { AiQuotaSnapshot } from '../../types';
import { ModelBadgeIcon } from './ModelBadgeIcon';

interface QuotaPanelProps {
  quota: AiQuotaSnapshot | null;
  isGuest: boolean;
  compact?: boolean;
}

export function QuotaPanel({ quota, isGuest, compact = false }: QuotaPanelProps) {
  if (isGuest) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--ink)]">
          <ShieldCheck className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
          Guest preview mode
        </div>
        <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
          Sign in to unlock live Flamingo &amp; Comeback AI with your daily share of{' '}
          {formatTokenCount(AI_DEFAULT_USER_DAILY_TOKENS)} tokens (shared fairly across{' '}
          {AI_DEFAULT_TARGET_USERS} users).
        </p>
      </div>
    );
  }

  const userLimit = quota?.userEffectiveLimitTokens ?? AI_DEFAULT_USER_DAILY_TOKENS;
  const userBase = quota?.userDailyLimitTokens ?? AI_DEFAULT_USER_DAILY_TOKENS;
  const userUsed = quota?.userUsedTokens ?? 0;
  const userRemaining = quota?.userRemainingTokens ?? Math.max(0, userLimit - userUsed);
  const pct = userLimit > 0 ? Math.min(100, Math.round((userUsed / userLimit) * 100)) : 100;

  const flamingoUsed = quota?.flamingoCalls ?? 0;
  const flamingoMax = quota?.flamingoDailyLimit ?? AI_MODELS_META.flamingo.defaultDailyLimit;
  const comebackUsed = quota?.comebackCalls ?? 0;
  const comebackMax = quota?.comebackDailyLimit ?? AI_MODELS_META.comeback.defaultDailyLimit;

  const poolLimit = quota?.poolLimitTokens ?? AI_DEFAULT_POOL_TOKENS;
  const poolUsed = quota?.poolUsedTokens ?? 0;
  const poolPct = poolLimit > 0 ? Math.min(100, Math.round((poolUsed / poolLimit) * 100)) : 0;
  const targetUsers = quota?.targetUsers ?? AI_DEFAULT_TARGET_USERS;
  const activeUsers = quota?.activeUsersToday ?? 0;
  const resetText = formatResetCountdown(quota?.resetAt);

  const barColor =
    pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-[var(--ai-accent)]';

  return (
    <div
      className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[var(--ink)]">Daily allowance</span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] num">
          <Clock className="w-3 h-3" aria-hidden="true" />
          Resets {resetText}
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
          <span className="text-[var(--ink-secondary)] num font-medium">
            {formatTokenCount(userRemaining)} left
          </span>
          <span className="text-[var(--ink-muted)] num">
            {formatTokenCount(userUsed)} / {formatTokenCount(userBase)} tokens
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[var(--elevated)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--inset-well)] px-2.5 py-2 flex items-center gap-2 min-w-0">
          <ModelBadgeIcon model="flamingo" size="xs" />
          <div className="min-w-0 leading-tight">
            <p className="text-[10.5px] font-medium text-[var(--ink-muted)] truncate">Flamingo</p>
            <p className="text-[12px] font-semibold text-[var(--ink)] num">
              {Math.max(0, flamingoMax - flamingoUsed)}/{flamingoMax}
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--inset-well)] px-2.5 py-2 flex items-center gap-2 min-w-0">
          <ModelBadgeIcon model="comeback" size="xs" />
          <div className="min-w-0 leading-tight">
            <p className="text-[10.5px] font-medium text-[var(--ink-muted)] truncate">Comeback</p>
            <p className="text-[12px] font-semibold text-[var(--ink)] num">
              {Math.max(0, comebackMax - comebackUsed)}/{comebackMax}
            </p>
          </div>
        </div>
      </div>

      {!compact && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3" aria-hidden="true" />
              Fair share for {targetUsers} daily users
            </span>
            <span className="num">
              {activeUsers > 0 ? `${activeUsers} active · ` : ''}
              {poolPct}% pool
            </span>
          </div>
          <p className="text-[11px] leading-snug text-[var(--ink-muted)]">
            Comeback uses more tokens per run than Flamingo so the {formatTokenCount(poolLimit)} daily
            server pool stays distributed smoothly.
          </p>
        </div>
      )}
    </div>
  );
}
