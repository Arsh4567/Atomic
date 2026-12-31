import { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { QUIT_LENGTH_DAYS } from '../../data/quitRoadmap';
import type { QuitControls } from '../../hooks/useQuitPlan';
import type { SlipAutopsyPatch } from '../../types';
import { hapticHabitToggle } from '../../utils/haptics';
import { GapDialog } from './GapDialog';
import { SlipDialog } from './SlipDialog';

interface DayAnswerProps {
  quit: QuitControls;
  today: string;
  /** Fires right when a clean day is marked so the road can ignite that lamp */
  onIgniteLamp?: (nextCleanDay: number) => void;
  onSaveAutopsy?: (patch: SlipAutopsyPatch) => void;
}

/** The one question of the day: was it clean? It also asks about days that were missed. */
export function DayAnswer({ quit, today, onIgniteLamp, onSaveAutopsy }: DayAnswerProps) {
  const { plan, stats, actions } = quit;
  const [slipDate, setSlipDate] = useState<string | null>(null);
  const [gapOpen, setGapOpen] = useState(false);
  if (!plan || !stats) return null;

  const gap = stats.unanswered;
  const clean = (date: string) => {
    hapticHabitToggle();
    actions.markClean(date);
    if (stats.cleanTotal < QUIT_LENGTH_DAYS) {
      onIgniteLamp?.(Math.min(QUIT_LENGTH_DAYS, stats.cleanTotal + 1));
    }
  };

  let body;
  if (!stats.started) {
    body = (
      <>
        <p className="text-[13.5px] sm:text-[14.5px]">
          Day 1 is {stats.daysUntilStart === 1 ? 'tomorrow' : `in ${stats.daysUntilStart} days`}. Use the time to get ready.
        </p>
        <button type="button" onClick={() => actions.edit({ startDate: today })} className="sky-btn-ghost w-full !min-h-[44px] sm:!min-h-[50px]">
          Start today instead
        </button>
      </>
    );
  } else if (gap.length > 1) {
    body = (
      <>
        <p className="text-[13.5px] sm:text-[14.5px]">Welcome back. {gap.length} days are still open.</p>
        <button type="button" onClick={() => setGapOpen(true)} className="sky-btn w-full !min-h-[46px] sm:!min-h-[52px]">
          Fill in the days
        </button>
      </>
    );
  } else if (gap.length === 1) {
    body = (
      <>
        <p className="text-[13.5px] sm:text-[14.5px]">First, about yesterday. Was it clean?</p>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button type="button" onClick={() => clean(gap[0])} className="sky-btn !min-h-[46px] sm:!min-h-[52px] !text-[15px]" data-testid="mark-yesterday">
            <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
            Yes, it was
          </button>
          <button type="button" onClick={() => setSlipDate(gap[0])} className="sky-btn-ghost !min-h-[46px] sm:!min-h-[52px] px-4 sm:px-5 !text-[14px]">
            I slipped
          </button>
        </div>
      </>
    );
  } else if (stats.todayMark === null) {
    body = (
      <div className="grid grid-cols-[1fr_auto] gap-2" data-tour-page="roadmap-clean">
        <button type="button" onClick={() => clean(today)} className="sky-btn !min-h-[46px] sm:!min-h-[52px] !text-[15px]" data-testid="mark-today">
          <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
          Today was clean
        </button>
        <button type="button" onClick={() => setSlipDate(today)} className="sky-btn-ghost !min-h-[46px] sm:!min-h-[52px] px-4 sm:px-5 !text-[14px]">
          I slipped
        </button>
      </div>
    );
  } else {
    const isClean = stats.todayMark === 'clean';
    body = (
      <div className="flex items-center justify-between gap-3 min-h-[42px] sm:min-h-[46px] rise-in" data-tour-page="roadmap-clean">
        <p className="text-[14px] sm:text-[15.5px] font-medium" data-testid="day-answered">
          {isClean
            ? `Lamp ${stats.cleanTotal} is lit. See you tomorrow.`
            : stats.cleanTotal > 0
              ? `Today does not count. The other ${stats.cleanTotal} still ${stats.cleanTotal === 1 ? 'does' : 'do'}.`
              : 'Today does not count. Tomorrow can be day 1.'}
        </p>
        <button type="button" onClick={() => actions.undoDay(today)} className="sky-icon-btn shrink-0 !w-10 !h-10 sm:!w-11 sm:!h-11" aria-label="Undo the answer for today">
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-2">{body}</div>
      {slipDate && (
        <SlipDialog plan={plan} stats={stats} initialDate={slipDate} onSave={actions.slip} onSaveAutopsy={onSaveAutopsy} onClose={() => setSlipDate(null)} />
      )}
      {gapOpen && gap.length > 0 && (
        <GapDialog dates={gap} onSave={(slips) => actions.fillGap(gap, slips)} onClose={() => setGapOpen(false)} />
      )}
    </>
  );
}
