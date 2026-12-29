import type { CSSProperties } from 'react';
import { QUIT_STEP_COUNT } from '../../data/quitRoadmap';
import { QUIT_TARGETS } from '../../data/quitTargets';
import { quitPlanShortName } from '../../engine/quitEngine';
import type { QuitPlan, QuitTargetId } from '../../types';
import { LampRoad } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { QUIT_ICONS } from './quitIcons';

interface QuitEmptyProps {
  past: QuitPlan[];
  onPick: (target: QuitTargetId) => void;
  onResume: (id: string) => void;
}

/** Beside the title, clear of the buttons */
const MOON = [0.86, 0.95] as const;

/** The roadmap screen before there is a road. */
export function QuitEmpty({ past, onPick, onResume }: QuitEmptyProps) {
  return (
    <div className="space-y-8">
      <section className="quit-sky min-h-[78svh] sm:min-h-[620px]" aria-labelledby="empty-title">
        <SkyScene light={0.04} horizon={0.26} moon={MOON} parallax />
        <LampRoad lit={0} horizon={0.26} />
        <div className="relative z-10 p-5 sm:p-8 space-y-5">
          <div>
            <h1 id="empty-title" className="sky-title text-[38px] sm:text-[56px]">
              I want to quit
            </h1>
            <p className="text-[16px] mt-2.5 max-w-md">
              Pick one. You get {QUIT_STEP_COUNT} small steps and 90 lamps to light, one for every clean day.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {QUIT_TARGETS.map((t, i) => {
              const Icon = QUIT_ICONS[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`pick-${t.id}`}
                  onClick={() => onPick(t.id)}
                  className="sky-chip stagger-item"
                  style={{ '--stagger-i': i } as CSSProperties}
                >
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} aria-hidden="true" />
                  {t.short}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      {past.length > 0 && <PastRoads past={past} onResume={onResume} />}
    </div>
  );
}

export function PastRoads({ past, onResume }: { past: QuitPlan[]; onResume: (id: string) => void }) {
  return (
    <section aria-labelledby="past-title" className="space-y-1">
      <h2 id="past-title" className="text-[20px] font-semibold text-[var(--ink)]">
        Earlier roads
      </h2>
      <ul className="divide-y divide-[var(--border-subtle)]">
        {past.map((p) => {
          const clean = Object.values(p.days).filter((d) => d === 'clean').length;
          return (
            <li key={p.id} className="min-h-[64px] py-2 flex items-center justify-between gap-4">
              <span className="min-w-0">
                <span className="block text-[15.5px] font-medium text-[var(--ink)]">{quitPlanShortName(p)}</span>
                <span className="block text-[13.5px] text-[var(--ink-muted)]">
                  {clean} clean {clean === 1 ? 'day' : 'days'}, {Object.keys(p.steps).length} steps done
                </span>
              </span>
              <button
                type="button"
                onClick={() => onResume(p.id)}
                className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[14px] font-semibold cursor-pointer shrink-0"
              >
                Pick it up
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
