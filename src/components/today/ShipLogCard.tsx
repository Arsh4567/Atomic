import { memo, useMemo, useState } from 'react';
import { Check, Lock, Share2 } from 'lucide-react';
import {
  buildProofOfWorkShareText,
  calculateProducerConsumerRatio,
  isProofShareUnlocked,
  SHIP_LOG_CATEGORIES,
} from '../../services/ritualService';
import type { ShipLogCategory, ShipLogEntry } from '../../types';

interface ShipLogCardProps {
  shipLogs: ShipLogEntry[];
  todayDate: string;
  elo: number;
  focusMinutes: number;
  habitCreationMinutes: number;
  consumerMinutes: number;
  onAddShipLog: (summary: string, category: ShipLogCategory) => void;
  onChangeConsumerMinutes: (minutes: number) => void;
}

export const ShipLogCard = memo(function ShipLogCard({
  shipLogs,
  todayDate,
  elo,
  focusMinutes,
  habitCreationMinutes,
  consumerMinutes,
  onAddShipLog,
  onChangeConsumerMinutes,
}: ShipLogCardProps) {
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<ShipLogCategory>('Work/Study');
  const [editingConsume, setEditingConsume] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const todayShips = useMemo(
    () => shipLogs.filter((s) => s.date === todayDate),
    [shipLogs, todayDate]
  );

  const ratio = useMemo(
    () =>
      calculateProducerConsumerRatio({
        focusMinutes,
        habitCreationMinutes,
        consumerMinutes,
      }),
    [consumerMinutes, focusMinutes, habitCreationMinutes]
  );

  const shareStatus = useMemo(
    () => isProofShareUnlocked(shipLogs, todayDate),
    [shipLogs, todayDate]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    onAddShipLog(summary.trim(), category);
    setSummary('');
  };

  const handleShareMilestone = async () => {
    if (!shareStatus.unlocked || shipLogs.length === 0) return;
    const text = buildProofOfWorkShareText(shipLogs[0], shareStatus.streakDays, elo);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 2600);
      }
    } catch {
      // Clipboard fallback ignored safely
    }
  };

  return (
    <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="ship-log-card">
      <div className="space-y-0.5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">
          Build, don&apos;t talk · Ship Log
        </h2>
        <p className="text-[12px] text-[var(--ink-secondary)]">
          What tangible thing did you ship or build today?
        </p>
      </div>

      {/* Producer vs Consumer Ratio Bar */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-[var(--ink)] num">{ratio.label}</span>
          <button
            type="button"
            onClick={() => setEditingConsume((v) => !v)}
            className="text-[var(--slate)] font-medium cursor-pointer hover:underline whitespace-nowrap"
          >
            Phone: <span className="num">{consumerMinutes}m</span>
          </button>
        </div>

        <div
          className="h-2 w-full rounded-full bg-[var(--surface)] overflow-hidden flex"
          role="img"
          aria-label={`Producer ${ratio.producerPct} percent, Consumer ${ratio.consumerPct} percent`}
        >
          <div
            className="h-full bg-[var(--sage)] transition-transform duration-300"
            style={{ width: `${ratio.producerPct}%` }}
          />
          <div
            className="h-full bg-[var(--terracotta)] opacity-75 transition-transform duration-300"
            style={{ width: `${ratio.consumerPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] num">
          <span>Created {ratio.producerMinutes}m</span>
          <span>Consumed {ratio.consumerMinutes}m</span>
        </div>

        {editingConsume && (
          <div className="flex items-center gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
            <label htmlFor="consume-mins-range" className="text-[11px] text-[var(--ink-secondary)] whitespace-nowrap">
              Est. scroll min
            </label>
            <input
              id="consume-mins-range"
              type="range"
              min={0}
              max={300}
              step={15}
              value={consumerMinutes}
              onChange={(e) => onChangeConsumerMinutes(Number(e.target.value))}
              className="flex-1 accent-[var(--terracotta)]"
            />
            <span className="num text-[11px] text-[var(--ink)] w-9 text-right">{consumerMinutes}m</span>
          </div>
        )}
      </div>

      {/* Add Ship Log Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <input
          type="text"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="e.g., Shipped onboarding tests, ran 3km"
          data-testid="ship-log-input"
          className="calm-input w-full min-h-[42px] rounded-xl px-3.5 text-[13px]"
        />

        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ship log category">
          {SHIP_LOG_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setCategory(cat)}
                className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
                    : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={!summary.trim()}
          data-testid="ship-log-submit"
          className={`w-full min-h-[40px] px-4 rounded-xl text-[13px] font-semibold transition-colors ${
            summary.trim()
              ? 'calm-btn-primary cursor-pointer'
              : 'bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
          }`}
        >
          Log proof of work
        </button>
      </form>

      {todayShips.length > 0 && (
        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-1">
          {todayShips.slice(0, 3).map((item) => (
            <li key={item.id} className="py-2 text-[12px] flex items-baseline justify-between gap-2">
              <span className="text-[var(--ink)] truncate">{item.summary}</span>
              <span className="text-[11px] text-[var(--ink-muted)] shrink-0">{item.category}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Proof-Gated Sharing (unlocked strictly at 7 consecutive days) */}
      <div className="pt-2 border-t border-[var(--border-subtle)]">
        {shareStatus.unlocked ? (
          <button
            type="button"
            onClick={() => void handleShareMilestone()}
            data-testid="proof-share-btn"
            className="w-full min-h-[40px] px-3.5 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {shareCopied ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Milestone card copied</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy 7-day proof card</span>
              </>
            )}
          </button>
        ) : (
          <p
            data-testid="proof-share-locked"
            className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 num"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{shareStatus.label}</span>
          </p>
        )}
      </div>
    </section>
  );
});
