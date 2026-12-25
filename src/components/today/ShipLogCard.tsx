import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock, Share2 } from 'lucide-react';
import { canAccess, type AuthRole } from '../../services/permissions';
import {
  buildProofOfWorkShareText,
  calculateProducerConsumerRatio,
  isProofShareUnlocked,
  SHIP_LOG_CATEGORIES,
} from '../../services/ritualService';
import type { ShipLogCategory, ShipLogEntry } from '../../types';
import { GoogleGlyph } from '../ui/FeatureGate';

interface ShipLogCardProps {
  shipLogs: ShipLogEntry[];
  todayDate: string;
  elo: number;
  focusMinutes: number;
  habitCreationMinutes: number;
  consumerMinutes: number;
  role?: AuthRole;
  onSignIn?: () => void;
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
  role = 'member',
  onSignIn,
  onAddShipLog,
  onChangeConsumerMinutes,
}: ShipLogCardProps) {
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<ShipLogCategory>('Work/Study');
  const [editingConsume, setEditingConsume] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shipSaved, setShipSaved] = useState(false);
  const shareTimerRef = useRef<number | null>(null);
  const shipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
      if (shipTimerRef.current !== null) {
        window.clearTimeout(shipTimerRef.current);
        shipTimerRef.current = null;
      }
    };
  }, []);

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

  const canShareProof = canAccess(role, 'proof_share');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    onAddShipLog(summary.trim(), category);
    setSummary('');
    setShipSaved(true);
    if (shipTimerRef.current !== null) window.clearTimeout(shipTimerRef.current);
    shipTimerRef.current = window.setTimeout(() => {
      setShipSaved(false);
      shipTimerRef.current = null;
    }, 1500);
  };

  const handleShareMilestone = async () => {
    if (!canShareProof || !shareStatus.unlocked || shipLogs.length === 0) return;
    setShareError(null);
    const text = buildProofOfWorkShareText(shipLogs[0], shareStatus.streakDays, elo);
    let copied = false;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        copied = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setShareCopied(true);
      if (shareTimerRef.current !== null) window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = window.setTimeout(() => {
        setShareCopied(false);
        shareTimerRef.current = null;
      }, 2600);
    } else {
      setShareError('Could not copy automatically. Please copy from a desktop browser.');
    }
  };

  return (
    <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="ship-log-card">
      <div className="space-y-0.5">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">
          Ship Log
        </h2>
        <p className="text-[12px] text-[var(--ink-secondary)]">
          What did you ship today?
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
            className="h-full bg-[var(--sage)] transition-[width] duration-300"
            style={{ width: `${ratio.producerPct}%` }}
          />
          <div
            className="h-full bg-[var(--terracotta)] opacity-75 transition-[width] duration-300"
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
          aria-label="What tangible thing did you ship or build today?"
          data-testid="ship-log-input"
          className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[13px]"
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
                className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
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
          disabled={!shipSaved && !summary.trim()}
          data-testid="ship-log-submit"
          className={`w-full min-h-[44px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-ui active:scale-[0.94] ${
            shipSaved
              ? 'bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)] action-morph-success cursor-default'
              : summary.trim()
              ? 'btn-shimmer calm-btn-primary cursor-pointer'
              : 'bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
          }`}
        >
          {shipSaved ? (
            <>
              <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
                <path
                  d="M4.5 10.5L8.2 14.2L15.8 6.5"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="action-check-path"
                />
              </svg>
              <span>Logged</span>
            </>
          ) : (
            'Log proof of work'
          )}
        </button>
      </form>

      {(todayShips.length > 0 || shipLogs.length > 0) && (
        <div className="border-t border-[var(--border-subtle)] pt-1 space-y-1">
          <ul className="divide-y divide-[var(--border-subtle)]">
            {(showAllHistory ? shipLogs.slice(0, 20) : todayShips.slice(0, 3)).map((item) => (
              <li key={item.id} className="py-2 text-[12px] flex items-baseline justify-between gap-2">
                <span className="text-[var(--ink)] truncate">{item.summary}</span>
                <span className="text-[11px] text-[var(--ink-muted)] shrink-0 num">
                  {showAllHistory && item.date !== todayDate ? `${item.date.slice(5)} · ` : ''}
                  {item.category}
                </span>
              </li>
            ))}
          </ul>

          {shipLogs.length > (showAllHistory ? 0 : Math.min(3, todayShips.length)) && (
            <button
              type="button"
              onClick={() => setShowAllHistory((v) => !v)}
              data-testid="ship-log-history-toggle"
              className="min-h-[34px] text-[11.5px] font-medium text-[var(--slate)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {showAllHistory ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Show today only</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="num">Show history ({Math.min(20, shipLogs.length)})</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Proof-Gated Sharing (unlocked strictly at 7 consecutive days + Google Account) */}
      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
        {!canShareProof ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              data-testid="proof-share-locked"
              className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sign in to unlock verified 7-day proof cards</span>
            </p>
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[32px] px-2.5 rounded-lg calm-btn-secondary text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <GoogleGlyph className="w-3 h-3" />
                Sign in
              </button>
            )}
          </div>
        ) : shareStatus.unlocked ? (
          <>
            <button
              type="button"
              onClick={() => void handleShareMilestone()}
              data-testid="proof-share-btn"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
            {shareError && (
              <p role="alert" className="text-[11px] text-[var(--terracotta)]">
                {shareError}
              </p>
            )}
          </>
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
