import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { addDays, formatDateKey } from '../../engine/eloEngine';
import type { QuitStats } from '../../engine/quitEngine';
import type { QuitPlan } from '../../types';
import { Modal } from '../ui/Modal';

interface SlipDialogProps {
  plan: QuitPlan;
  stats: QuitStats;
  /** Day to start with, when the person is answering for an earlier day */
  initialDate?: string;
  onSave: (input: { date: string; trigger: string; lesson: string }) => void;
  onClose: () => void;
}

const LESSONS = [
  'Leave the room as soon as the urge starts',
  'Keep my phone out of reach at that hour',
  'Go to bed earlier',
  'Message someone before I decide',
] as const;

const chip = (active: boolean) =>
  `min-h-[44px] px-4 rounded-full border text-[14px] font-medium cursor-pointer transition-ui ${
    active ? 'bg-[var(--ink)] border-[var(--ink)] text-[var(--canvas)]' : 'border-[var(--border-strong)] text-[var(--ink)]'
  }`;

/** A slip is information. Three short questions, then back on the road. */
export function SlipDialog({ plan, stats, initialDate, onSave, onClose }: SlipDialogProps) {
  const today = formatDateKey();
  const yesterday = addDays(today, -1);
  const [date, setDate] = useState(initialDate ?? today);
  const [trigger, setTrigger] = useState('');
  const [lesson, setLesson] = useState('');
  const [saved, setSaved] = useState(false);
  const triggers = useMemo(
    () => Array.from(new Set([...plan.triggers, 'Tired', 'Stressed', 'Bored', 'With friends'])).slice(0, 8),
    [plan.triggers]
  );
  // The counted days after saving: a day that was already marked clean is taken back
  const kept = saved ? stats.cleanTotal : stats.cleanTotal - (plan.days[date] === 'clean' ? 1 : 0);

  if (saved) {
    return (
      <Modal open onClose={onClose} titleId="slip-title" title="You are still on the road" testId="slip-dialog">
        <p className="text-[16px] leading-relaxed text-[var(--ink-secondary)]">
          {kept > 0
            ? `That was one day. The ${kept === 1 ? 'clean day' : `${kept} clean days`} before it still ${kept === 1 ? 'counts' : 'count'}, and so does every step you finished.`
            : 'That was one day. The road is still here, and so is every step you finished.'}
        </p>
        {lesson.trim() && (
          <p className="rounded-2xl bg-[var(--elevated)] px-4 py-3 text-[15px] text-[var(--ink)]">Next time: {lesson.trim()}</p>
        )}
        <p className="text-[14px] text-[var(--ink-secondary)]">
          If slips keep coming, that is a good reason to talk to a doctor or counsellor. It is not a verdict on you.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[52px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          Back to the road
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      titleId="slip-title"
      title="Thanks for being honest"
      subtitle="A slip pauses the count for one day. It does not send you back."
      testId="slip-dialog"
    >
      <fieldset className="space-y-2.5">
        <legend className="text-[14px] font-semibold text-[var(--ink)]">Which day was it?</legend>
        <div className="flex flex-wrap gap-2">
          {[today, ...(yesterday >= plan.startDate ? [yesterday] : []), ...(initialDate && initialDate < yesterday ? [initialDate] : [])].map((d) => (
            <button key={d} type="button" aria-pressed={date === d} onClick={() => setDate(d)} className={chip(date === d)}>
              {d === today ? 'Today' : d === yesterday ? 'Yesterday' : d}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2.5">
        <legend className="text-[14px] font-semibold text-[var(--ink)]">What set it off?</legend>
        <div className="flex flex-wrap gap-2">
          {triggers.map((t) => (
            <button key={t} type="button" aria-pressed={trigger === t} onClick={() => setTrigger(trigger === t ? '' : t)} className={chip(trigger === t)}>
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2.5">
        <label className="block space-y-2">
          <span className="block text-[14px] font-semibold text-[var(--ink)]">One thing you will do differently</span>
          <input
            value={lesson}
            onChange={(e) => setLesson(e.target.value)}
            maxLength={240}
            placeholder="Tap an idea or write your own"
            className="calm-input w-full min-h-[50px] rounded-2xl px-4 text-[16px]"
          />
        </label>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {LESSONS.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => setLesson(idea)}
              className="min-h-[36px] text-left text-[13.5px] text-[var(--ink-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink)] cursor-pointer"
            >
              {idea}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          onSave({ date, trigger, lesson });
          setSaved(true);
        }}
        className="w-full min-h-[52px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold cursor-pointer"
      >
        Save and keep going
      </button>
    </Modal>
  );
}
