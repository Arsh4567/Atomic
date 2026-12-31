import { useState } from 'react';
import { Check, Copy, Lock, Send, Timer, Waves } from 'lucide-react';
import { getQuitTarget } from '../../data/quitTargets';
import { formatDateKey } from '../../engine/eloEngine';
import { buildTellMessage, type QuitStepView } from '../../engine/quitEngine';
import type { QuitPlan } from '../../types';
import { hapticHabitToggle } from '../../utils/haptics';
import { Modal } from '../ui/Modal';

interface StepSheetProps {
  step: QuitStepView;
  plan: QuitPlan;
  onComplete: (stepId: string, note?: string, swap?: string) => void;
  onStartWave: () => void;
  onGoToFocus: () => void;
  onClose: () => void;
}

const primary =
  'w-full min-h-[52px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed';
const secondary =
  'min-h-[48px] px-4 rounded-2xl calm-btn-secondary text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer';

/** One step of the road: why it matters, what to do, and a place to write it down. */
export function StepSheet({ step, plan, onComplete, onStartWave, onGoToFocus, onClose }: StepSheetProps) {
  const done = step.status === 'done';
  const locked = step.status === 'locked';
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set(done ? step.actions.map((_, i) => i) : []));
  const [note, setNote] = useState(step.record?.note ?? '');
  const [swap, setSwap] = useState(plan.swap);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState(() => buildTellMessage(plan.startDate, formatDateKey()));

  const toggle = (i: number) => {
    hapticHabitToggle();
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const share = () => {
    void navigator.share({ text: message }).catch(() => undefined);
  };

  const finish = (withNote?: string, withSwap?: string) => {
    onComplete(step.id, withNote, withSwap);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      titleId="quit-step-title"
      title={step.title}
      subtitle={`${step.day === 0 ? 'Before you start' : `Clean day ${step.day}`} · about ${step.minutes} min`}
      testId="quit-step-sheet"
    >
      {locked && (
        <p className="flex items-center gap-2.5 rounded-2xl bg-[var(--elevated)] px-4 py-3 text-[14px] text-[var(--ink-secondary)]">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          Opens on clean day {step.day}. A look ahead is fine.
        </p>
      )}
      <p className="text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">{step.why}</p>

      {step.kind === 'checklist' && !locked ? (
        <ul className="space-y-2">
          {step.actions.map((action, i) => (
            <li key={action} className="stagger-item" style={{ '--stagger-i': i } as React.CSSProperties}>
              <button
                type="button"
                role="checkbox"
                aria-checked={ticked.has(i)}
                onClick={() => toggle(i)}
                className={`w-full min-h-[56px] px-4 py-3 rounded-2xl border text-left flex items-start gap-3 cursor-pointer transition-ui ${
                  ticked.has(i) ? 'border-[var(--sage-border)] bg-[var(--sage-soft)]' : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <span
                  className={`mt-px w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    ticked.has(i)
                      ? 'bg-[var(--sage-strong)] border-[var(--sage-strong)] text-[var(--ink-on-accent)]'
                      : 'border-[var(--ink-muted)]'
                  }`}
                >
                  {ticked.has(i) && <Check className="w-3.5 h-3.5 animate-check-pop" strokeWidth={3} aria-hidden="true" />}
                </span>
                <span className="text-[15px] text-[var(--ink)]">{action}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        step.actions.length > 0 && (
          <ul className="space-y-2.5">
            {step.actions.map((action) => (
              <li key={action} className="flex gap-3 text-[15px] text-[var(--ink)]">
                <span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-[var(--dawn)] shrink-0" aria-hidden="true" />
                {action}
              </li>
            ))}
          </ul>
        )
      )}

      {!locked && step.kind === 'checklist' && (
        <button type="button" className={primary} disabled={ticked.size === 0} onClick={() => finish()}>
          <Check className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" />
          {done ? 'Close' : ticked.size >= step.actions.length ? 'Done' : 'Done for now'}
        </button>
      )}

      {!locked && step.kind === 'write' && (
        <div className="space-y-3">
          <label className="block space-y-2">
            <span className="block text-[14px] font-semibold text-[var(--ink)]">{step.prompt}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              maxLength={600}
              placeholder={step.placeholder}
              className="calm-input w-full rounded-2xl px-4 py-3 text-[16px] leading-relaxed resize-none"
            />
          </label>
          <button type="button" className={primary} disabled={note.trim().length < 2} onClick={() => finish(note)}>
            {done ? 'Save changes' : 'Save and finish'}
          </button>
          {!done && (
            <button
              type="button"
              onClick={() => finish()}
              className="w-full min-h-[44px] text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              I thought about it, without writing
            </button>
          )}
        </div>
      )}

      {!locked && step.kind === 'swap' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ideas">
            {getQuitTarget(plan.targetId).swaps.map((idea) => (
              <button
                key={idea}
                type="button"
                aria-pressed={swap === idea}
                onClick={() => setSwap(idea)}
                className={`min-h-[44px] px-4 rounded-full border text-[14px] font-medium cursor-pointer transition-ui ${
                  swap === idea
                    ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)] font-semibold'
                    : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                }`}
              >
                {idea}
              </button>
            ))}
          </div>
          <label className="block space-y-2">
            <span className="block text-[14px] font-semibold text-[var(--ink)]">When the urge comes, I will...</span>
            <input
              value={swap}
              onChange={(e) => setSwap(e.target.value)}
              maxLength={80}
              placeholder="or write your own"
              className="calm-input w-full min-h-[50px] rounded-2xl px-4 text-[16px]"
            />
          </label>
          <button type="button" className={primary} disabled={swap.trim().length < 2} onClick={() => finish(undefined, swap)}>
            This is my swap
          </button>
        </div>
      )}

      {!locked && step.kind === 'share' && (
        <div className="space-y-3">
          <label className="block space-y-2">
            <span className="block text-[14px] font-semibold text-[var(--ink)]">Your message</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              maxLength={400}
              className="calm-input w-full rounded-2xl px-4 py-3 text-[15px] leading-relaxed resize-none"
            />
          </label>
          <div className="flex gap-2">
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button type="button" onClick={share} className={`${secondary} flex-1`}>
                <Send className="w-4 h-4" aria-hidden="true" />
                Send
              </button>
            )}
            <button type="button" onClick={() => void copy()} className={`${secondary} flex-1`}>
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <button type="button" className={primary} onClick={() => finish()}>
            {done ? 'Close' : 'I told someone'}
          </button>
        </div>
      )}

      {!locked && step.kind === 'wave' && (
        <div className="space-y-2">
          <button
            type="button"
            className={primary}
            onClick={() => {
              onClose();
              onStartWave();
            }}
          >
            <Waves className="w-4 h-4" aria-hidden="true" />
            {done ? 'Practise again' : 'Start the 3-minute wave'}
          </button>
        </div>
      )}

      {!locked && step.kind === 'focus' && (
        <div className="space-y-2.5">
          <button
            type="button"
            className={primary}
            onClick={() => {
              onClose();
              onGoToFocus();
            }}
          >
            <Timer className="w-4 h-4" aria-hidden="true" />
            Open the focus timer
          </button>
          {!done && (
            <button type="button" className={`${secondary} w-full`} onClick={() => finish()}>
              I finished my block
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
