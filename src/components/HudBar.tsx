import { Snowflake } from 'lucide-react';
import { formatEloDisplay, getKFactor, isProvisional, MAX_FREEZES, MAX_HONOR } from '../engine/eloEngine';

interface HudBarProps {
  elo: number;
  todayDelta: number;
  flashDelta: { value: number; key: number } | null;
  honor: number;
  streak: number;
  freezes: number;
  daysElapsed: number;
  isWarmupDay: boolean;
}

export function HudBar({
  elo,
  todayDelta,
  flashDelta,
  honor,
  streak,
  freezes,
  daysElapsed,
  isWarmupDay,
}: HudBarProps) {
  const provisional = isProvisional(daysElapsed);
  const kFactor = getKFactor(honor, daysElapsed);
  const eloText = formatEloDisplay(elo, daysElapsed);

  const honorTone =
    honor >= 80 ? 'text-[#22C55E]' : honor >= 60 ? 'text-[#F59E0B]' : 'text-[#EF4444]';

  return (
    <section
      aria-label="Current rating scoreboard"
      className="border border-[#1E293B] bg-[#131A26] rounded-xl overflow-hidden"
    >
      {/* Prominent Scoreboard Elo Row */}
      <div className="px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8] mb-1">
            <span>Elo rating</span>
            {isWarmupDay ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#60A5FA] font-medium">Day 0 Warmup</span>
              </>
            ) : provisional ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#F59E0B]">Day {daysElapsed + 1}/7</span>
              </>
            ) : null}
          </div>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span
              data-testid="hud-elo"
              className="num text-4xl sm:text-5xl font-bold tracking-tight text-white leading-none"
            >
              {eloText}
            </span>
            {todayDelta !== 0 && (
              <span
                className={`num text-xs sm:text-sm font-semibold ${
                  todayDelta > 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {todayDelta > 0 ? `+${todayDelta}` : todayDelta} today
              </span>
            )}
          </div>
        </div>

        {/* Transient delta flash badge near Elo rating */}
        {flashDelta && (
          <div
            key={flashDelta.key}
            role="status"
            aria-live="polite"
            className={`num px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold shrink-0 transition-opacity ${
              flashDelta.value >= 0
                ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                : 'border-[#94A3B8]/30 bg-[#0B0F17] text-[#CBD5E1]'
            }`}
          >
            {flashDelta.value >= 0 ? `+${flashDelta.value} Elo` : `${flashDelta.value} Elo`}
          </div>
        )}
      </div>

      {/* Compact 3-Stat Strip Underneath */}
      <div className="grid grid-cols-3 divide-x divide-[#1E293B] border-t border-[#1E293B] bg-[#0F1520]">
        <div className="px-3 py-2.5 sm:px-6 sm:py-3 min-w-0">
          <div className="text-[11px] text-[#94A3B8] mb-0.5 leading-none">Honor</div>
          <div className="flex items-baseline gap-1.5 flex-wrap leading-none mt-1">
            <span data-testid="hud-honor" className={`num text-sm sm:text-base font-semibold ${honorTone}`}>
              {honor}/{MAX_HONOR}
            </span>
            <span className="num text-[11px] text-[#94A3B8]">
              K={kFactor}
            </span>
          </div>
        </div>

        <div className="px-3 py-2.5 sm:px-6 sm:py-3 min-w-0">
          <div className="text-[11px] text-[#94A3B8] mb-0.5 leading-none">Streak</div>
          <div className="num text-sm sm:text-base font-semibold text-[#F1F5F9] leading-none mt-1" data-testid="hud-streak">
            {streak}d
          </div>
        </div>

        <div className="px-3 py-2.5 sm:px-6 sm:py-3 min-w-0">
          <div className="flex items-baseline justify-between gap-1 text-[11px] text-[#94A3B8] leading-none">
            <span>Freezes</span>
            <span className="num text-[#CBD5E1]" data-testid="hud-freezes">
              {freezes}/{MAX_FREEZES}
            </span>
          </div>
          <div className="flex items-center gap-0.5 sm:gap-1 mt-1.5" aria-label={`${freezes} of ${MAX_FREEZES} freezes remaining`}>
            {Array.from({ length: MAX_FREEZES }).map((_, idx) => {
              const active = idx < freezes;
              return (
                <Snowflake
                  key={idx}
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-[#3B82F6]' : 'text-[#1E293B]'
                  }`}
                  strokeWidth={active ? 2.25 : 1.75}
                />
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
