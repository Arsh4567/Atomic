import { memo } from 'react';
import { ArrowRight, Waves } from 'lucide-react';
import { QUIT_LENGTH_DAYS } from '../../data/quitRoadmap';
import { quitPlanShortName } from '../../engine/quitEngine';
import type { QuitControls } from '../../hooks/useQuitPlan';
import { SkyScene } from '../sky/SkyScene';
import { CountUp } from '../ui/CountUp';
import { DayAnswer } from './DayAnswer';
import { QuitSky } from './QuitSky';

interface QuitTodayCardProps {
  quit: QuitControls;
  today: string;
  onOpenRoadmap: () => void;
  onUrge: () => void;
}

/** The roadmap in one glance, on top of Today. */
const LOW_MOON = [0.86, 0.56] as const;
const MOON = [0.7, 0.84] as const;

export const QuitTodayCard = memo(function QuitTodayCard({ quit, today, onOpenRoadmap, onUrge }: QuitTodayCardProps) {
  const { plan, stats } = quit;

  if (!plan || !stats) {
    return (
      <section className="quit-sky quit-sky-empty">
        <SkyScene light={0.06} horizon={0.26} moon={LOW_MOON} />
        <div aria-hidden="true" className="quit-sky-shade" />
        <div className="relative z-10 p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="sky-title text-[26px] leading-tight">What do you want to quit?</h2>
            <p className="text-[15px] mt-1.5 max-w-sm">Pick one thing and get a road with 24 small steps out of it.</p>
          </div>
          <button type="button" onClick={onOpenRoadmap} className="sky-btn px-6" data-testid="start-roadmap">
            Build my roadmap
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-2.5">
      <QuitSky stats={stats} horizon={0.4} moon={MOON} className="quit-sky-compact">
        <div className="relative z-10 flex h-full flex-col justify-between gap-6 p-5 sm:p-6">
          <button type="button" onClick={onOpenRoadmap} className="flex items-start justify-between gap-3 text-left cursor-pointer">
            <span>
              <span className="flex items-baseline gap-2.5">
                <CountUp value={stats.cleanTotal} className="sky-number text-[72px]" />
                <span className="text-[17px] font-medium">of {QUIT_LENGTH_DAYS} clean days</span>
              </span>
              <span className="block text-[14px]">
                {quitPlanShortName(plan)} · {stats.stage.name}
              </span>
            </span>
            <span className="sky-icon-btn shrink-0">
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
              <span className="sr-only">Open the roadmap</span>
            </span>
          </button>
          <DayAnswer quit={quit} today={today} />
        </div>
      </QuitSky>
      <div className="grid grid-cols-[1fr_auto] gap-2.5">
        <button
          type="button"
          onClick={onOpenRoadmap}
          className="calm-card card-hover-lift min-h-[60px] rounded-2xl px-4 py-2.5 text-left cursor-pointer"
        >
          <span className="block text-[13px] text-[var(--ink-muted)]">{stats.nextStep ? 'Next step' : 'Next step opens on'}</span>
          <span className="block text-[15px] font-semibold text-[var(--ink)]">
            {stats.nextStep?.title ?? (stats.upcoming ? `Clean day ${stats.upcoming.day}` : 'All steps done')}
          </span>
        </button>
        <button
          type="button"
          onClick={onUrge}
          className="min-h-[60px] px-5 rounded-2xl urge-btn text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Waves className="w-5 h-5" aria-hidden="true" />
          Urge?
        </button>
      </div>
    </div>
  );
});
