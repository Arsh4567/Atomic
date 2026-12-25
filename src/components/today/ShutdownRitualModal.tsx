import { memo, useEffect, useState } from 'react';
import { Moon } from 'lucide-react';
import type { DailyRitualRecord, ShipLogEntry } from '../../types';
import { Modal } from '../ui/Modal';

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

  useEffect(() => {
    if (!open) return;
    setTomorrowInbox(ritual.tomorrowInbox || '');
    setClosedConfirm(false);
  }, [open, ritual.tomorrowInbox]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="shutdown-ritual-title"
      eyebrow="End-of-day shutdown"
      title="Close loops & rest cleanly"
      testId="shutdown-ritual-modal"
    >
      {closedConfirm ? (
        <div className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] p-5 text-center space-y-2">
          <Moon className="w-6 h-6 text-[var(--sage)] mx-auto" aria-hidden="true" />
          <p className="text-[16px] font-semibold text-[var(--ink)]">
            Day closed — Dusk mode on for tonight.
          </p>
          <p className="text-[13px] text-[var(--ink-secondary)]">
            Your normal circadian schedule resumes automatically tomorrow morning.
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenIntercept}
              className="calm-btn-secondary min-h-[44px] px-3 rounded-xl text-[12px] font-medium cursor-pointer transition-colors"
            >
              Log an honest scroll slip
            </button>
            <button
              type="button"
              onClick={onOpenFailureResume}
              className="calm-btn-secondary min-h-[44px] px-3 rounded-xl text-[12px] font-medium cursor-pointer transition-colors"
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
    </Modal>
  );
});
