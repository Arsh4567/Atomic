import { memo, useMemo } from 'react';
import { Flame, Shield, Snowflake } from 'lucide-react';
import {
  formatEloDisplay,
  getKFactor,
  isProvisional,
  MAX_FREEZES,
  MAX_HONOR,
} from '../engine/eloEngine';
import type { EloHistoryPoint } from '../types';

interface TelemetryHeroProps {
  elo: number;
  todayDelta: number;
  honor: number;
  streak: number;
  freezes: number;
  daysElapsed: number;
  isWarmupDay: boolean;
  eloSeries: EloHistoryPoint[];
}

const MicroSparkline = memo(function MicroSparkline({
  points,
  currentElo,
}: {
  points: EloHistoryPoint[];
  currentElo: number;
}) {
  const pathData = useMemo(() => {
    const vals = points.slice(-11).map((p) => p.elo);
    const last = vals[vals.length - 1];
    if (last === undefined || last !== currentElo) {
      vals.push(currentElo);
    }
    if (vals.length === 1) {
      vals.push(vals[0]);
    }

    const w = 132;
    const h = 42;
    const pad = 4;
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const range = Math.max(10, maxV - minV);

    const coords = vals.map((v, idx) => {
      const x = pad + (idx / (vals.length - 1)) * (w - pad * 2);
      const y = pad + (h - pad * 2) - ((v - minV) / range) * (h - pad * 2);
      return { x, y };
    });

    let line = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = (prev.x + curr.x) / 2;
      line += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    const lastPt = coords[coords.length - 1];
    const firstPt = coords[0];
    const area = `${line} L ${lastPt.x.toFixed(1)} ${h} L ${firstPt.x.toFixed(1)} ${h} Z`;
    const trendUp = vals[vals.length - 1] >= vals[0];
    return { line, area, lastPt, trendUp, w, h };
  }, [points, currentElo]);

  const strokeColor = pathData.trendUp ? '#10B981' : '#F43F5E';

  return (
    <svg
      width={pathData.w}
      height={pathData.h}
      viewBox={`0 0 ${pathData.w} ${pathData.h}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      <defs>
        <linearGradient id="eloSparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={pathData.area} fill="url(#eloSparkFill)" />
      <path
        d={pathData.line}
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={pathData.lastPt.x}
        cy={pathData.lastPt.y}
        r="3"
        fill={strokeColor}
        stroke="#111114"
        strokeWidth="1.5"
      />
    </svg>
  );
});

export const TelemetryHero = memo(function TelemetryHero({
  elo,
  todayDelta,
  honor,
  streak,
  freezes,
  daysElapsed,
  isWarmupDay,
  eloSeries,
}: TelemetryHeroProps) {
  const provisional = isProvisional(daysElapsed);
  const kFactor = getKFactor(honor, daysElapsed);
  const eloText = formatEloDisplay(elo, daysElapsed);
  const calibrationDay = Math.min(7, daysElapsed + 1);

  const honorPct = Math.max(0, Math.min(100, (honor / MAX_HONOR) * 100));
  const honorBarColor =
    honor >= 80 ? 'bg-[#10B981]' : honor >= 60 ? 'bg-[#F59E0B]' : 'bg-[#F43F5E]';
  const honorTextColor =
    honor >= 80 ? 'text-[#10B981]' : honor >= 60 ? 'text-[#F59E0B]' : 'text-[#F43F5E]';

  return (
    <section
      aria-label="Current rating telemetry"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3"
    >
      {/* Primary Rating Card (larger left tile) */}
      <div className="lg:col-span-6 obsidian-hero-glow rounded-2xl p-5 flex flex-col justify-between gap-4 min-h-[144px]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-medium text-[#A1A1AA]">
              Consistency Rating
            </span>
            {isWarmupDay ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[#38BDF8]/25 bg-[#38BDF8]/12 text-[11px] font-medium text-[#7DD3FC]">
                Warmup
              </span>
            ) : provisional ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[#F59E0B]/25 bg-[#F59E0B]/12 text-[11px] font-medium text-[#FBBF24]">
                Provisional
              </span>
            ) : (
              <span className="num inline-flex items-center px-2 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] text-[11px] font-medium text-[#A1A1AA]">
                K={kFactor}
              </span>
            )}
          </div>

          {todayDelta !== 0 && (
            <span
              className={`num inline-flex items-center px-2.5 py-0.5 rounded-full border text-[12px] font-semibold whitespace-nowrap ${
                todayDelta > 0
                  ? 'border-[#10B981]/25 bg-[#10B981]/12 text-[#34D399]'
                  : 'border-[#F43F5E]/25 bg-[#F43F5E]/12 text-[#FB7185]'
              }`}
            >
              {todayDelta > 0 ? `+${todayDelta}` : todayDelta} today
            </span>
          )}
        </div>

        <div className="flex items-end justify-between gap-4">
          <div>
            <div
              data-testid="hud-elo"
              className="num text-[44px] sm:text-[52px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-none"
            >
              {eloText}
            </div>

            {provisional ? (
              <div className="flex items-center gap-2 mt-3">
                <div
                  className="flex items-center gap-1"
                  aria-label={`Calibration day ${calibrationDay} of 7`}
                >
                  {Array.from({ length: 7 }).map((_, idx) => {
                    const filled = idx < daysElapsed;
                    const current = idx === daysElapsed && !isWarmupDay;
                    return (
                      <span
                        key={idx}
                        className={`h-1.5 rounded-full transition-colors ${
                          filled
                            ? 'w-3 bg-[#10B981]'
                            : current
                            ? 'w-3 bg-[#F59E0B]'
                            : 'w-1.5 bg-white/[0.14]'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="num text-[11px] text-[#71717A]">
                  {isWarmupDay ? 'Day 0 of 7' : `Day ${calibrationDay} of 7`}
                </span>
              </div>
            ) : (
              <p className="text-[12px] text-[#71717A] mt-2.5">
                Established rating
              </p>
            )}
          </div>

          <div className="pb-1">
            <MicroSparkline points={eloSeries} currentElo={elo} />
          </div>
        </div>
      </div>

      {/* 3 Compact Stat Tiles (right side on desktop, tidy 3-column strip on mobile) */}
      <div className="lg:col-span-6 grid grid-cols-3 gap-2.5 sm:gap-3">
        {/* Honor Tile */}
        <div className="obsidian-card rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-[12px] font-medium text-[#A1A1AA] truncate">
              Honor
            </span>
            <Shield className="w-3.5 h-3.5 text-[#71717A] hidden sm:block shrink-0" strokeWidth={1.9} aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-1 flex-wrap">
              <span
                data-testid="hud-honor"
                className={`num text-xl sm:text-2xl font-semibold tracking-[-0.03em] leading-none ${honorTextColor}`}
              >
                {honor}
              </span>
              <span className="num px-1.5 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.04] text-[10px] font-medium text-[#A1A1AA] leading-none">
                K={kFactor}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1C1C22] overflow-hidden">
              <div
                className={`h-full rounded-full ${honorBarColor} transition-transform duration-200 origin-left`}
                style={{ transform: `scaleX(${honorPct / 100})` }}
              />
            </div>
          </div>
        </div>

        {/* Streak Tile */}
        <div className="obsidian-card rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-[12px] font-medium text-[#A1A1AA] truncate">
              Streak
            </span>
            <span className="w-6 h-6 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/20 flex items-center justify-center shrink-0">
              <Flame className="w-3.5 h-3.5 text-[#F59E0B]" strokeWidth={2.1} aria-hidden="true" />
            </span>
          </div>

          <div>
            <div
              data-testid="hud-streak"
              className="num text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-none"
            >
              {streak}d
            </div>
            <p className="text-[10px] sm:text-[11px] text-[#71717A] mt-2 leading-none truncate">
              {streak >= 7 ? 'Freeze bonus active' : `${7 - (streak % 7)}d to +1 freeze`}
            </p>
          </div>
        </div>

        {/* Freezes Tile */}
        <div className="obsidian-card rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-[12px] font-medium text-[#A1A1AA] truncate">
              Freezes
            </span>
            <Snowflake className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" strokeWidth={2} aria-hidden="true" />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline gap-0.5 leading-none">
              <span
                data-testid="hud-freezes"
                className="num text-xl sm:text-2xl font-semibold tracking-[-0.03em] text-[#FAFAFA]"
              >
                {freezes}/{MAX_FREEZES}
              </span>
            </div>
            <div
              className="grid grid-cols-5 gap-1"
              aria-label={`${freezes} of ${MAX_FREEZES} freezes remaining`}
            >
              {Array.from({ length: MAX_FREEZES }).map((_, idx) => {
                const available = idx < freezes;
                return (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-colors duration-150 ${
                      available ? 'bg-[#38BDF8]' : 'bg-[#1C1C22]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

export { TelemetryHero as HudBar };
