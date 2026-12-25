import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Shield } from 'lucide-react';
import { addDays, isProvisional, MAX_FREEZES } from '../engine/eloEngine';
import { useTiltPress } from '../hooks/useTiltPress';
import type { DayHistoryEntry } from '../types';
import { RollingScore } from './RollingScore';
import { SaveShieldRow } from './SaveShieldRow';
import { AppEmoji } from './ui/AppEmoji';

interface TelemetryHeroProps {
  elo: number;
  todayDelta: number;
  streak: number;
  freezes: number;
  daysElapsed: number;
  isWarmupDay: boolean;
  activeCount: number;
  doneCount: number;
  todayDate: string;
  history: DayHistoryEntry[];
  /** Increments strictly when a direct user tap modifies the score (suppresses roll on load/import). */
  scoreActionSeq: number;
  /** Increments strictly when a direct user tap raises completed main habits today 0 -> 1. */
  firstHabitPulseSeq: number;
}

const SegmentedDailyRing = memo(function SegmentedDailyRing({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  const safeTotal = Math.max(1, total);
  const clampedDone = Math.max(0, Math.min(safeTotal, done));
  const allDone = total > 0 && clampedDone >= safeTotal;

  const size = 116;
  const cx = size / 2;
  const cy = size / 2;
  const r = 46;
  const circumference = 2 * Math.PI * r;
  const gap = safeTotal === 1 ? 0 : safeTotal >= 5 ? 11 : 13;
  const segLen = Math.max(4, (circumference - gap * safeTotal) / safeTotal);

  return (
    <div
      data-testid="daily-progress-ring"
      className="relative w-[96px] h-[96px] sm:w-[116px] sm:h-[116px] shrink-0 select-none"
      role="img"
      aria-label={`${clampedDone} of ${safeTotal} tasks done today`}
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        fill="none"
        className="w-full h-full block"
        aria-hidden="true"
      >
        {Array.from({ length: safeTotal }).map((_, idx) => {
          const filled = idx < clampedDone;
          const angle = -90 + (idx * 360) / safeTotal;
          return (
            <g key={idx} transform={`rotate(${angle.toFixed(2)} ${cx} ${cy})`}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                stroke="var(--ring-track)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${segLen.toFixed(2)} ${circumference.toFixed(2)}`}
                strokeDashoffset="0"
              />
              <circle
                cx={cx}
                cy={cy}
                r={r}
                stroke="var(--sage)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${segLen.toFixed(2)} ${circumference.toFixed(2)}`}
                strokeDashoffset={filled ? '0' : segLen.toFixed(2)}
                strokeOpacity={filled ? 1 : 0}
                style={{
                  transition:
                    'stroke-dashoffset 460ms cubic-bezier(0.22, 1, 0.36, 1), stroke-opacity 220ms ease',
                }}
              />
            </g>
          );
        })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        {allDone ? (
          <Check
            className="w-7 h-7 sm:w-8 sm:h-8 text-[var(--sage)]"
            strokeWidth={2.5}
            aria-hidden="true"
          />
        ) : (
          <span
            data-testid="daily-ring-count"
            className="num text-[20px] sm:text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-none"
          >
            {clampedDone}/{safeTotal}
          </span>
        )}
        <span className="text-[9px] sm:text-[10px] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)] mt-1 leading-none">
          Today
        </span>
      </div>
    </div>
  );
});

const SevenDayRhythmStrip = memo(function SevenDayRhythmStrip({
  todayDate,
  history,
  isTodayConsistent,
}: {
  todayDate: string;
  history: DayHistoryEntry[];
  isTodayConsistent: boolean;
}) {
  const days = useMemo(() => {
    const byDate = new Map<string, DayHistoryEntry>();
    for (const h of history) {
      byDate.set(h.date, h);
    }

    const list: {
      date: string;
      letter: string;
      isToday: boolean;
      status: 'consistent' | 'save' | 'warmup' | 'inn' | 'missed' | 'pending' | 'empty';
      label: string;
    }[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = addDays(todayDate, -i);
      const parts = date.split('-').map(Number);
      const dt = new Date(parts[0], parts[1] - 1, parts[2]);
      const letter = dt.toLocaleDateString('en-US', { weekday: 'narrow' });
      const isToday = i === 0;

      if (isToday) {
        list.push({
          date,
          letter,
          isToday: true,
          status: isTodayConsistent ? 'consistent' : 'pending',
          label: isTodayConsistent ? `${date}: Done today` : `${date}: Today pending`,
        });
      } else {
        const entry = byDate.get(date);
        const status =
          entry?.outcome === 'consistent'
            ? 'consistent'
            : entry?.outcome === 'freeze'
            ? 'save'
            : entry?.outcome === 'inn'
            ? 'inn'
            : entry?.outcome === 'warmup'
            ? 'warmup'
            : entry?.outcome === 'missed'
            ? 'missed'
            : 'empty';
        const label =
          status === 'consistent'
            ? `${date}: Consistent`
            : status === 'save'
            ? `${date}: Save used`
            : status === 'inn'
            ? `${date}: Rest day`
            : status === 'warmup'
            ? `${date}: First day`
            : status === 'missed'
            ? `${date}: Missed`
            : `${date}: No entry`;
        list.push({ date, letter, isToday: false, status, label });
      }
    }
    return list;
  }, [todayDate, history, isTodayConsistent]);

  return (
    <div
      data-testid="rhythm-strip-7d"
      aria-label="Last 7 days rhythm"
      className="bento-tile rounded-[20px] px-3.5 py-3.5 h-full flex sm:flex-col items-center sm:items-start justify-between gap-2"
    >
      <span className="text-[10.5px] font-semibold tracking-[0.08em] uppercase text-[var(--ink-muted)] whitespace-nowrap shrink-0">
        7-day rhythm
      </span>

      <div className="flex items-center sm:w-full sm:justify-between gap-2 sm:gap-1">
        {days.map((d) => {
          const dotClass =
            d.status === 'consistent'
              ? 'bg-[var(--sage)] border-[var(--sage)]'
              : d.status === 'save'
              ? 'bg-[var(--slate)] border-[var(--slate)]'
              : d.status === 'inn'
              ? 'bg-[var(--amber-soft)] border-[var(--amber-border)]'
              : d.status === 'warmup'
              ? 'bg-[var(--slate-soft)] border-[var(--slate-border)]'
              : d.status === 'missed'
              ? 'bg-[var(--terracotta)] border-[var(--terracotta)]'
              : d.status === 'pending'
              ? 'bg-[var(--sage-soft)] border-[var(--ink-secondary)]'
              : 'bg-[var(--elevated)] border-[var(--border)]';

          return (
            <div
              key={d.date}
              title={d.label}
              aria-label={d.label}
              data-today={d.isToday ? 'true' : undefined}
              data-status={d.status}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border transition-colors duration-200 ${dotClass}`}
              />
              <span
                className={`num text-[10px] leading-none ${
                  d.isToday ? 'text-[var(--ink)] font-semibold' : 'text-[var(--ink-muted)]'
                }`}
              >
                {d.letter}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

export const TelemetryHero = memo(function TelemetryHero({
  elo,
  todayDelta,
  streak,
  freezes,
  daysElapsed,
  isWarmupDay,
  activeCount,
  doneCount,
  todayDate,
  history,
  scoreActionSeq,
  firstHabitPulseSeq,
}: TelemetryHeroProps) {
  const provisional = isProvisional(daysElapsed);
  const leftCount = Math.max(0, activeCount - doneCount);
  const allDone = activeCount > 0 && doneCount >= activeCount;

  const statusLine = allDone
    ? 'Day complete.'
    : doneCount >= 1
    ? `Secured · ${leftCount} left.`
    : 'Complete 1 task today.';

  const heroTilt = useTiltPress<HTMLDivElement>(1.8, 2);
  const [infoOpen, setInfoOpen] = useState(false);
  const [pulsing, setPulsing] = useState(false);
  const prevPulseSeqRef = useRef(firstHabitPulseSeq);
  const pulseTimerRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (firstHabitPulseSeq === prevPulseSeqRef.current || firstHabitPulseSeq === 0) return;
    prevPulseSeqRef.current = firstHabitPulseSeq;
    setPulsing(true);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setPulsing(false);
      pulseTimerRef.current = null;
    }, 580);
  }, [firstHabitPulseSeq]);

  useEffect(() => {
    if (!infoOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [infoOpen]);

  return (
    <section aria-label="Today summary" className="grid grid-cols-12 gap-2.5 sm:gap-3">
      {/* Bento Tile 1 (8 cols): Hero Rating */}
      <div
        {...heroTilt.tiltProps}
        className="col-span-12 sm:col-span-8 obsidian-hero-glow tilt-card bento-tile rounded-[22px] p-4 sm:p-6 flex flex-col justify-between gap-3"
      >
        <div className="tilt-glint" aria-hidden="true" />
        <div
          aria-hidden="true"
          data-testid="first-habit-pulse"
          className={`first-habit-pulse-overlay ${pulsing ? 'is-pulsing' : ''}`}
        />

        <div className="relative z-[1] flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Rating</span>

          {isWarmupDay ? (
            <span className="text-[11px] font-medium text-[var(--slate)]">· First day</span>
          ) : provisional ? (
            <span className="text-[11px] font-medium text-[var(--amber)]">· Adjusting</span>
          ) : null}

          {todayDelta !== 0 && (
            <span
              className={`num inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                todayDelta > 0
                  ? 'bg-[var(--sage-soft)] text-[var(--sage)]'
                  : 'bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
              }`}
            >
              {todayDelta > 0 ? `+${todayDelta}` : todayDelta}
            </span>
          )}
        </div>

        <div className="relative z-[1] flex items-start gap-2" data-testid="hud-elo">
          <RollingScore
            rating={elo}
            allowRoll={scoreActionSeq > 0}
            className="text-[46px] sm:text-[56px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none"
          />
          {provisional && (
            <div ref={popoverRef} className="relative self-start mt-1">
              <button
                type="button"
                aria-label="About adjusting rating"
                aria-expanded={infoOpen}
                data-testid="rating-info-btn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setInfoOpen((prev) => !prev)}
                className="w-7 h-7 rounded-full border border-[var(--border-strong)] bg-[var(--elevated)] hover:bg-[var(--surface-hover)] text-[12px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] flex items-center justify-center transition-ui active:scale-[0.92] cursor-pointer"
              >
                ?
              </button>
              {infoOpen && (
                <div
                  role="note"
                  data-testid="rating-info-popover"
                  className="absolute top-8 left-0 z-30 w-[224px] max-w-[min(240px,calc(100vw-48px))] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-solid)] p-3 text-[12px] text-[var(--ink-secondary)] leading-snug shadow-[var(--shadow-modal)]"
                >
                  Still adjusting during your first week so your rating settles fast.
                </div>
              )}
            </div>
          )}
        </div>

        <p
          data-testid="hero-coaching-line"
          className={`relative z-[1] text-[13px] leading-snug ${
            allDone ? 'text-[var(--sage)] font-medium' : 'text-[var(--ink-secondary)]'
          }`}
        >
          {statusLine}
        </p>
      </div>

      {/* Bento Tile 2 (4 cols): Segmented Daily Goal Ring */}
      <div className="col-span-12 sm:col-span-4 bento-tile rounded-[22px] p-4 sm:p-5 flex sm:flex-col items-center justify-between sm:justify-center gap-3">
        <div className="sm:hidden min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            Daily Goal
          </p>
          <p className="text-[13px] font-medium text-[var(--ink)] mt-0.5">
            {allDone ? 'All done' : `${leftCount} remaining`}
          </p>
        </div>
        <SegmentedDailyRing done={doneCount} total={activeCount} />
        <span className="hidden sm:inline text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--ink-muted)]">
          Daily progress
        </span>
      </div>

      {/* Bento Tile 3 (4 cols / 6 mobile): Streak */}
      <div className="col-span-6 sm:col-span-4 bento-tile rounded-[20px] px-3.5 py-3.5 flex items-center gap-2.5 min-w-0">
        <AppEmoji name="streak" size={32} active={streak > 0} />
        <div className="min-w-0">
          <div
            data-testid="hud-streak"
            className="num text-[14px] sm:text-[15px] font-semibold text-[var(--ink)] leading-tight whitespace-nowrap"
          >
            {streak}d streak
          </div>
          <div className="text-[10.5px] text-[var(--ink-muted)] leading-tight mt-0.5 truncate">
            {freezes >= MAX_FREEZES ? 'Freezes full' : 'Earn in Missions'}
          </div>
        </div>
      </div>

      {/* Bento Tile 4 (4 cols / 6 mobile): Saves */}
      <div className="col-span-6 sm:col-span-4 bento-tile rounded-[20px] px-3.5 py-3.5 flex flex-col justify-center gap-1.5 min-w-0">
        <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-[var(--sage)]" strokeWidth={2} aria-hidden="true" />
            Saves
          </span>
          <span data-testid="hud-freezes" className="num font-semibold text-[var(--ink)]">
            {freezes}/{MAX_FREEZES}
          </span>
        </div>
        <SaveShieldRow saves={freezes} max={MAX_FREEZES} interactive />
      </div>

      {/* Bento Tile 5 (4 cols / 12 mobile): 7-Day Rhythm */}
      <div className="col-span-12 sm:col-span-4 flex">
        <div className="w-full">
          <SevenDayRhythmStrip
            todayDate={todayDate}
            history={history}
            isTodayConsistent={doneCount >= 1}
          />
        </div>
      </div>
    </section>
  );
});

export { TelemetryHero as HudBar };
