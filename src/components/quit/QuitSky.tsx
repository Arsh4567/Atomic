import type { CSSProperties, ReactNode } from 'react';
import { LampRoad, type LampRoadProps } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { DARK_TEXT_FROM } from '../sky/skyPalette';
import type { QuitStats } from '../../engine/quitEngine';

interface QuitSkyProps {
  stats: QuitStats;
  horizon: number;
  moon?: readonly [number, number];
  /** Optional light override (0..1) when scrubbing or previewing another day's sky */
  displayLight?: number;
  /** Optional overrides passed straight to LampRoad (interactive lanterns, scrubber, slips, ignition) */
  lampProps?: Partial<LampRoadProps>;
  className?: string;
  children: ReactNode;
}

/** The living sky and night-lamp road stage. */
export function QuitSky({
  stats,
  horizon,
  moon,
  displayLight,
  lampProps,
  className = '',
  children,
}: QuitSkyProps) {
  const effectiveLight = displayLight ?? stats.light;
  return (
    <section
      aria-label="Your progress"
      className={`quit-sky ${effectiveLight >= DARK_TEXT_FROM ? 'is-bright' : ''} ${className}`}
    >
      <SkyScene light={effectiveLight} horizon={horizon} moon={moon} parallax />
      <LampRoad
        lit={stats.cleanTotal}
        horizon={horizon}
        showNext={stats.started && stats.todayMark === null}
        {...lampProps}
      />
      <div
        aria-hidden="true"
        className="quit-sky-shade"
        style={{ '--shade': Math.min(1, Math.max(0, (effectiveLight - 0.45) / 0.3)).toFixed(2) } as CSSProperties}
      />
      {children}
    </section>
  );
}
