import { Clock } from 'lucide-react';
import { formatResetCountdown } from '../../data/aiModels';
import type { AiQuotaSnapshot } from '../../types';
import { ModelBadgeIcon } from './ModelBadgeIcon';

interface QuotaPanelProps {
  quota: AiQuotaSnapshot | null;
  isGuest: boolean;
  compact?: boolean;
}

/** Percentage-only daily allowance panel — never exposes raw token budgets or pool sizes. */
export function QuotaPanel({ quota, isGuest, compact = false }: QuotaPanelProps) {
  if (isGuest) {
    return (
      <div className="space-y-1.5">
        <p className="text-[12.5px] font-semibold text-[var(--ink)]">Preview mode</p>
        <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">
          Sign in to unlock Flamingo and Comeback with your daily allowance.
        </p>
      </div>
    );
  }

  const remainingPct = quota?.remainingPercent ?? 100;
  const usedPct = quota?.usedPercent ?? 0;
  const resetText = formatResetCountdown(quota?.resetAt);

  const barStyle =
    remainingPct <= 10
      ? 'bg-rose-500'
      : remainingPct <= 30
      ? 'bg-amber-500'
      : 'bg-[linear-gradient(90deg,var(--ai-accent),var(--ai-accent-2))]';

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[var(--ink)]">Daily allowance</span>
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] num">
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          Resets in {resetText}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[22px] font-semibold tracking-[-0.03em] text-[var(--ink)] num leading-none">
            {remainingPct}%
            <span className="ml-1.5 text-[12px] font-normal text-[var(--ink-muted)]">left</span>
          </span>
          <span className="text-[11.5px] text-[var(--ink-muted)] num">{usedPct}% used</span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--elevated)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ease-out ${barStyle}`}
            style={{ width: `${remainingPct}%` }}
          />
        </div>
      </div>

      {!compact && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <ModelBadgeIcon model="flamingo" size="xs" />
              Flamingo
            </span>
            <span className="text-[var(--ink-muted)]">Light usage</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <ModelBadgeIcon model="comeback" size="xs" />
              Comeback
            </span>
            <span className="text-[var(--ink-muted)]">Uses more</span>
          </div>
          <p className="text-[11px] leading-snug text-[var(--ink-muted)] pt-1">
            Both models share one daily allowance calculated by usage. Refreshes at midnight UTC.
          </p>
        </div>
      )}
    </div>
  );
}
