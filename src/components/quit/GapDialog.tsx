import { useState } from 'react';
import { parseDateKey } from '../../engine/eloEngine';
import { Modal } from '../ui/Modal';

interface GapDialogProps {
  dates: string[];
  onSave: (slipDates: string[]) => void;
  onClose: () => void;
}

/** Asked after some days away. Nothing is assumed in either direction. */
export function GapDialog({ dates, onSave, onClose }: GapDialogProps) {
  const [slips, setSlips] = useState<ReadonlySet<string>>(new Set());
  const toggle = (d: string) =>
    setSlips((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  const clean = dates.length - slips.size;

  return (
    <Modal
      open
      onClose={onClose}
      titleId="gap-title"
      title="How did these days go?"
      subtitle="Tap the days that were not clean. Leave the rest."
      testId="gap-dialog"
    >
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 max-h-[46dvh] overflow-y-auto p-0.5">
        {dates.map((d) => {
          const slip = slips.has(d);
          const date = parseDateKey(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={slip}
              aria-label={`${date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}: ${slip ? 'slip' : 'clean'}`}
              onClick={() => toggle(d)}
              className={`min-h-[60px] rounded-2xl border text-center cursor-pointer transition-ui ${
                slip
                  ? 'border-[var(--border-strong)] bg-[var(--elevated)] text-[var(--ink-secondary)]'
                  : 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--ink)]'
              }`}
            >
              <span className="block text-[12px]">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className="block text-[14px] font-semibold num">{date.getDate()}</span>
              <span className="block text-[11.5px]">{slip ? 'slip' : 'clean'}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => {
          onSave([...slips]);
          onClose();
        }}
        className="w-full min-h-[52px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold cursor-pointer"
      >
        {slips.size === 0
          ? `All ${dates.length} were clean`
          : `Save: ${clean} clean, ${slips.size} ${slips.size === 1 ? 'slip' : 'slips'}`}
      </button>
    </Modal>
  );
}
