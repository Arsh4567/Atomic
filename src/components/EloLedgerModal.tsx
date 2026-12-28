import { memo, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Shield,
  Sparkles,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react';
import { getKFactor } from '../engine/eloEngine';
import { getRankTier, MAX_DAILY_FOCUS_ELO, MAX_DAILY_URGE_ELO } from '../engine/eloEngineV3';
import type { EloLedgerEntry, UserState } from '../types';

interface EloLedgerModalProps {
  open: boolean;
  state: UserState;
  onClose: () => void;
}

function formatEntryTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getEntryIcon(type: EloLedgerEntry['type']) {
  if (type === 'focus') return <Timer className="w-3.5 h-3.5 text-[var(--slate)]" />;
  if (type === 'rewire') return <Shield className="w-3.5 h-3.5 text-[var(--terracotta)]" />;
  if (type === 'shield') return <Shield className="w-3.5 h-3.5 text-[var(--amber)]" />;
  if (type === 'habit') return <Sparkles className="w-3.5 h-3.5 text-[var(--sage-strong)]" />;
  return <TrendingUp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />;
}

export const EloLedgerModal = memo(function EloLedgerModal({
  open,
  state,
  onClose,
}: EloLedgerModalProps) {
  const [filter, setFilter] = useState<'all' | 'habit' | 'focus' | 'rewire'>('all');

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const roundedElo = Math.round(state.elo);
  const tier = useMemo(() => getRankTier(state.elo), [state.elo]);
  const activeK = useMemo(() => getKFactor(state.honor, state.daysElapsed), [state.honor, state.daysElapsed]);

  const todayNetDelta = useMemo(() => {
    const habitSum = Object.values(state.today.completedDeltas).reduce((s, d) => s + d, 0);
    const focusSum = state.today.focusEloAwarded ?? 0;
    const urgeSum = state.today.urgeEloAwarded ?? 0;
    return Math.round((habitSum + focusSum + urgeSum) * 10) / 10;
  }, [state.today.completedDeltas, state.today.focusEloAwarded, state.today.urgeEloAwarded]);

  const sparkline = useMemo(() => {
    const recent = state.eloSeries.slice(-13);
    const pts =
      recent.length > 0 && recent[recent.length - 1].date === state.today.date
        ? [...recent.slice(0, -1), { date: state.today.date, elo: state.elo }]
        : [...recent, { date: state.today.date, elo: state.elo }];
    if (pts.length < 2) return null;
    const values = pts.map((p) => p.elo);
    const min = Math.min(...values) - 10;
    const max = Math.max(...values) + 10;
    const span = Math.max(20, max - min);
    const width = 280;
    const height = 56;
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * width;
      const y = height - ((p.elo - min) / span) * (height - 8) - 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return {
      width,
      height,
      polyline: coords.join(' '),
      area: `0,${height} ${coords.join(' ')} ${width},${height}`,
      last: coords[coords.length - 1].split(',').map(Number),
    };
  }, [state.eloSeries, state.today.date, state.elo]);

  const ledger = state.eloLedger ?? [];
  const filteredLedger = useMemo(
    () => (filter === 'all' ? ledger : ledger.filter((e) => e.type === filter)),
    [ledger, filter]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--backdrop-scrim)] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="elo-ledger-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-in w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--surface-solid)] border border-[var(--border-strong)] shadow-[var(--shadow-modal)] overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div>
            <h2
              id="elo-ledger-title"
              className="dashboard-hero-title text-[20px] font-bold text-[var(--ink)]"
            >
              Elo Rating &amp; Ledger
            </h2>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              Unified Elo v3: every point earned stays locked in.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Elo Ledger"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain-sheet p-5 space-y-5">
          {/* Top Rating Hero + Rank Progress */}
          <div className="rounded-2xl p-4 bg-[var(--inset-well)] border border-[var(--border)] space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="num text-[34px] font-bold tracking-[-0.04em] text-[var(--ink)] leading-none">
                    {roundedElo}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold">
                    {tier.title}
                  </span>
                  {todayNetDelta !== 0 && (
                    <span
                      className={`num text-[12px] font-semibold inline-flex items-center gap-0.5 ${
                        todayNetDelta > 0 ? 'text-[var(--sage-strong)]' : 'text-[var(--terracotta)]'
                      }`}
                    >
                      {todayNetDelta > 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {todayNetDelta > 0 ? `+${todayNetDelta}` : todayNetDelta} today
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[var(--ink-secondary)] mt-1.5">
                  {tier.nextTitle && tier.nextMinElo
                    ? `${Math.max(0, tier.nextMinElo - roundedElo)} Elo to ${tier.nextTitle} (${tier.nextMinElo})`
                    : 'Top rank reached: Grandmaster'}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[12px] font-semibold num">
                  <Flame className="w-3.5 h-3.5" />
                  {state.streak}d
                </span>
              </div>
            </div>

            {/* Tier Progress Bar */}
            <div
              role="progressbar"
              aria-valuenow={tier.progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Rank progress toward ${tier.nextTitle ?? 'Grandmaster'}: ${tier.progressPct}%`}
              className="h-2 w-full rounded-full bg-[var(--surface)] border border-[var(--border-subtle)] overflow-hidden"
            >
              <div
                className="progress-bar-fill h-full rounded-full bg-gradient-to-r from-[#047857] to-[#10B981]"
                style={{ width: `${tier.progressPct}%` }}
              />
            </div>

            {/* Sparkline */}
            {sparkline && (
              <div className="pt-1">
                <svg
                  viewBox={`0 0 ${sparkline.width} ${sparkline.height}`}
                  className="w-full h-14 overflow-visible"
                  aria-label="Elo progression trend"
                >
                  <defs>
                    <linearGradient id="eloSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--sage)" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="var(--sage)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon points={sparkline.area} fill="url(#eloSparkFill)" />
                  <polyline
                    fill="none"
                    stroke="var(--sage)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkline.polyline}
                  />
                  <circle
                    cx={sparkline.last[0]}
                    cy={sparkline.last[1]}
                    r="3.5"
                    fill="var(--sage-strong)"
                  />
                </svg>
              </div>
            )}

            {/* Fair System Telemetry Strip */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] px-2.5 py-2 text-center">
                <p className="text-[10.5px] text-[var(--ink-muted)] font-medium">K-Factor</p>
                <p className="num text-[14px] font-semibold text-[var(--ink)]">K={activeK}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] px-2.5 py-2 text-center">
                <p className="text-[10.5px] text-[var(--ink-muted)] font-medium">Consistency</p>
                <p className="num text-[14px] font-semibold text-[var(--ink)]">
                  {Math.round(state.honor)}%
                </p>
              </div>
              <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] px-2.5 py-2 text-center">
                <p className="text-[10.5px] text-[var(--ink-muted)] font-medium">Shields</p>
                <p className="num text-[14px] font-semibold text-[var(--ink)]">{state.freezes}</p>
              </div>
            </div>
          </div>

          {/* Daily Fair Caps Summary */}
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)] px-0.5">
            <span>
              Focus bonus today:{' '}
              <strong className="num text-[var(--ink-secondary)]">
                +{state.today.focusEloAwarded ?? 0}/{MAX_DAILY_FOCUS_ELO}
              </strong>
            </span>
            <span>
              Rewire bonus today:{' '}
              <strong className="num text-[var(--ink-secondary)]">
                +{state.today.urgeEloAwarded ?? 0}/{MAX_DAILY_URGE_ELO}
              </strong>
            </span>
          </div>

          {/* Live Ledger */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[12.5px] font-semibold text-[var(--ink-secondary)]">
                Recent Elo Activity
              </h3>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--inset-well)] border border-[var(--border)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'habit', label: 'Habits' },
                    { id: 'focus', label: 'Focus' },
                    { id: 'rewire', label: 'Rewire' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-ui ${
                      filter === tab.id
                        ? 'segment-active'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="rounded-2xl p-5 text-center bg-[var(--inset-well)] border border-[var(--border-subtle)]">
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  {ledger.length === 0
                    ? 'Complete a habit, focus block, or Rewire session to see your live Elo ledger here.'
                    : `No ${filter} Elo entries recorded yet.`}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredLedger.slice(0, 25).map((entry) => {
                  const positive = entry.delta >= 0;
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl px-3.5 py-2.5 bg-[var(--inset-well)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
                          {getEntryIcon(entry.type)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[var(--ink)] truncate">
                            {entry.label}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] num">
                            {entry.date}
                            {formatEntryTime(entry.timestamp)
                              ? ` · ${formatEntryTime(entry.timestamp)}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`num text-[13px] font-semibold ${
                            positive ? 'text-[var(--sage-strong)]' : 'text-[var(--terracotta)]'
                          }`}
                        >
                          {positive ? `+${entry.delta}` : entry.delta}
                        </p>
                        <p className="num text-[10.5px] text-[var(--ink-muted)]">
                          {Math.round(entry.eloAfter)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
