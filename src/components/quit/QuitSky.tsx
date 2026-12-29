import type { CSSProperties, ReactNode } from 'react';
import { LampRoad } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { DARK_TEXT_FROM } from '../sky/skyPalette';
import type { QuitStats } from '../../engine/quitEngine';

interface QuitSkyProps {
  stats: QuitStats;
  horizon: number;
  moon?: readonly [number, number];
  className?: string;
  children: ReactNode;
}

/** The framed sky on Today and on the roadmap. It moves between the two screens as one object. */
export function QuitSky({ stats, horizon, moon, className = '', children }: QuitSkyProps) {
  return (
    <section
      aria-label="Your progress"
      className={`quit-sky ${stats.light >= DARK_TEXT_FROM ? 'is-bright' : ''} ${className}`}
    >
      <SkyScene light={stats.light} horizon={horizon} moon={moon} parallax />
      <LampRoad lit={stats.cleanTotal} horizon={horizon} showNext={stats.started && stats.todayMark === null} />
      <div
        aria-hidden="true"
        className="quit-sky-shade"
        style={{ '--shade': Math.min(1, Math.max(0, (stats.light - 0.45) / 0.3)).toFixed(2) } as CSSProperties}
      />
      {children}
    </section>
  );
}
