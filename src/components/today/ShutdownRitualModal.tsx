import { memo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Moon, X } from 'lucide-react';
import type { DailyRitualRecord, ShipLogEntry } from '../../types';

interface ShutdownRitualModalProps {
  open: boolean;
  ritual: DailyRitualRecord;
  todayShips: ShipLogEntry[];
  completedHabitCount: number;
  activeHabitCount: number;
  onOpenFailureResume: () => void;
  onOpenIntercept: () => void;
  onCloseDay: (tomorrowInbox: string) => void;
  onClose: () => void;
}

export const ShutdownRitualModal = memo(function ShutdownRitualModal({
  open,
  ritual,
  todayShips,
  completedHabitCount,
  activeHabitCount,
  onOpenFailureResume,
  onOpenIntercept,
  onCloseDay,
  onClose,
}: ShutdownRitualModalProps) {
  const [tomorrowInbox, setTomorrowInbox] = useState(ritual.tomorrowInbox || '');
  const [closedConfirm, setClosedConfirm] = useState(false);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shutdown-ritual-title"
      className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="calm-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="shutdown-ritual-modal"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
              End-of-day shutdown
            </p>
            <h2 id="shutdown-ritual-title" className="text-[20px] font-semibold text-[var(--ink)] mt-0.5">
              Close loops &amp; rest cleanly
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shutdown ritual"
            className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {closedConfirm ? (
          <div className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] p-5 text-center space-y-2">
            <Moon className="w-6 h-6 text-[var(--sage)] mx-auto" aria-hidden="true" />
            <p className="text-[16px] font-semibold text-[var(--ink)]">
              Day closed — Phase-3 Dusk active.
            </p>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Goal met — close this app, dim the lights, and enjoy real rest tonight.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="calm-btn-primary mt-3 min-h-[44px] px-5 rounded-xl text-[13px] font-semibold cursor-pointer"
            >
              Goodnight
            </button>
          </div>
        ) : (
          <>
            {/* 1. Review today's Ship Log & habits */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3.5 space-y-1.5 text-[12px]">
              <p className="font-semibold text-[var(--ink)] num">
                {completedHabitCount}/{activeHabitCount} habits done · {todayShips.length} shipped item
                {todayShips.length === 1 ? '' : 's'}
              </p>
              {todayShips.length > 0 ? (
                <p className="text-[var(--ink-secondary)] truncate">Latest: {todayShips[0].summary}</p>
              ) : (
                <p className="text-[var(--ink-muted)]">No Ship Log entry yet today — showing up still counts.</p>
              )}
            </div>

            {/* 2. Capture loose ends onto tomorrow's inbox */}
            <div className="space-y-1.5">
              <label htmlFor="tomorrow-inbox" className="block text-[12px] font-medium text-[var(--ink)]">
                Tomorrow&apos;s inbox (unload loose thoughts so your brain stops ruminating)
              </label>
              <textarea
                id="tomorrow-inbox"
                rows={3}
                value={tomorrowInbox}
                onChange={(e) => setTomorrowInbox(e.target.value)}
                placeholder="Write unfinished tasks or reminders for tomorrow morning…"
                className="calm-input w-full rounded-xl p-3 text-[13px] resize-none"
              />
            </div>

            {/* 3. Honest slip & Failure Resume shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenIntercept}
                className="calm-btn-secondary min-h-[42px] px-3 rounded-xl text-[12px] font-medium cursor-pointer transition-colors"
              >
                Log an honest scroll slip
              </button>
              <button
                type="button"
                onClick={onOpenFailureResume}
                className="calm-btn-secondary min-h-[42px] px-3 rounded-xl text-[12px] font-medium cursor-pointer transition-colors"
              >
                Add Failure Resume entry
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onCloseDay(tomorrowInbox);
                setClosedConfirm(true);
              }}
              data-testid="close-day-dusk-btn"
              className="calm-btn-primary w-full min-h-[50px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Moon className="w-4 h-4" aria-hidden="true" />
              <span>Close Day &amp; Enter Dusk</span>
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
});
