import { Snowflake } from 'lucide-react';
import { formatEloDisplay, getKFactor, isProvisional, MAX_FREEZES } from '../engine/eloEngine';

interface HudBarProps {
  elo: number;
  todayDelta: number;
  honor: number;
  streak: number;
  freezes: number;
  daysElapsed: number;
}

export function HudBar({ elo, todayDelta, honor, streak, freezes, daysElapsed }: HudBarProps) {
  const provisional = isProvisional(daysElapsed);
  const kFactor = getKFactor(honor, daysElapsed);
  const eloText = formatEloDisplay(elo, daysElapsed);

  const honorTone =
    honor >= 80 ? 'text-[#22C55E]' : honor >= 60 ? 'text-[#F59E0B]' : 'text-[#EF4444]';

  return (
    <section
      aria-label="Current rating summary"
      className="border border-[#1E293B] bg-[#131A26] rounded-xl p-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        {/* Dominant focal anchor: Elo */}
        <div className="min-w-[120px]">
          <div className="flex items-center gap-2 text-xs text-[#94A3B8] mb-1">
            <span>Elo rating</span>
            {provisional && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#F59E0B]">Day {daysElapsed + 1}/7</span>
              </>
            )}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span
              data-testid="hud-elo"
              className="num text-4xl sm:text-5xl font-bold tracking-tight text-white leading-none"
            >
              {eloText}
            </span>
            {todayDelta !== 0 && (
              <span
                className={`num text-sm font-semibold ${
                  todayDelta > 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {todayDelta > 0 ? `+${todayDelta}` : todayDelta} today
              </span>
            )}
          </div>
        </div>

        {/* Secondary compact tactical metrics */}
        <div className="flex items-end gap-5 sm:gap-8">
          <div>
            <div className="text-xs text-[#94A3B8] mb-1.5">Honor</div>
            <div className="flex items-baseline gap-2">
              <span data-testid="hud-honor" className={`num text-lg sm:text-xl font-semibold leading-none ${honorTone}`}>
                {honor}
              </span>
              <span className="num text-xs text-[#94A3B8] leading-none">
                K={kFactor}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-[#94A3B8] mb-1.5">Streak</div>
            <div className="num text-lg sm:text-xl font-semibold leading-none text-[#F1F5F9]" data-testid="hud-streak">
              {streak}d
            </div>
          </div>

          <div>
            <div className="flex items-baseline gap-1.5 text-xs text-[#94A3B8] mb-1.5 leading-none">
              <span>Freezes</span>
              <span className="num text-[#CBD5E1]" data-testid="hud-freezes">
                {freezes}/{MAX_FREEZES}
              </span>
            </div>
            <div className="flex items-center gap-1 h-[18px] sm:h-[20px]" aria-label={`${freezes} of ${MAX_FREEZES} freezes remaining`}>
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
      </div>
    </section>
  );
}
