import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { addDays, formatDateKey } from '../../engine/eloEngine';
import type { QuitStats } from '../../engine/quitEngine';
import {
  AUTOPSY_INTERNAL_STATES,
  AUTOPSY_LOOPHOLES,
  SLIP_RECOVERY_LINES,
  compileAutopsyPatch,
  createSlipAutopsyPatch,
} from '../../engine/slipAutopsyEngine';
import type {
  AutopsyInternalState,
  AutopsyLoophole,
  QuitPlan,
  SlipAutopsyPatch,
} from '../../types';
import { Modal } from '../ui/Modal';

interface SlipDialogProps {
  plan: QuitPlan;
  stats: QuitStats;
  /** Day to start with, when the person is answering for an earlier day */
  initialDate?: string;
  onSave: (input: { date: string; trigger: string; lesson: string }) => void;
  onSaveAutopsy?: (patch: SlipAutopsyPatch) => void;
  onClose: () => void;
}

const chip = (active: boolean) =>
  `min-h-[44px] px-3.5 rounded-full border text-[13.5px] font-medium cursor-pointer transition-ui ${
    active
      ? 'bg-[var(--btn-primary-bg)] border-transparent text-[var(--btn-primary-fg)] font-semibold'
      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
  }`;

/**
 * <60-second 3-Tap Slip Check-In:
 * Step 1: Day + How you felt + Craved vs. Actually Felt (1-10)
 * Step 2: What left the door open (loophole)
 * Step 3: Deploy 72-Hour Fix (editable setup fix + If-Then rule)
 */
export function SlipDialog({
  plan,
  stats,
  initialDate,
  onSave,
  onSaveAutopsy,
  onClose,
}: SlipDialogProps) {
  const today = formatDateKey();
  const yesterday = addDays(today, -1);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [date, setDate] = useState(initialDate ?? today);
  const [internalState, setInternalState] = useState<AutopsyInternalState>('stressed');
  const [trigger, setTrigger] = useState('');
  const [wantingBefore, setWantingBefore] = useState(8);
  const [likingAfter, setLikingAfter] = useState(3);
  const [loophole, setLoophole] = useState<AutopsyLoophole>('phone_in_reach');
  const [envFix, setEnvFix] = useState('');
  const [ifThenRule, setIfThenRule] = useState('');
  const [savedPatch, setSavedPatch] = useState<SlipAutopsyPatch | null>(null);

  const triggers = useMemo(
    () => Array.from(new Set([...plan.triggers, 'Late at night', 'Alone', 'After a rough moment'])).slice(0, 8),
    [plan.triggers]
  );

  const kept = savedPatch
    ? stats.cleanTotal
    : stats.cleanTotal - (plan.days[date] === 'clean' ? 1 : 0);

  const recoveryLine = useMemo(() => {
    const idx = (plan.slips.length + kept) % SLIP_RECOVERY_LINES.length;
    return SLIP_RECOVERY_LINES[Math.abs(idx)];
  }, [plan.slips.length, kept]);

  const goToStep3 = (chosenLoophole: AutopsyLoophole) => {
    setLoophole(chosenLoophole);
    const compiled = compileAutopsyPatch({
      loopholeCode: chosenLoophole,
      internalState,
      contextTag: trigger,
    });
    setEnvFix(compiled.environmentalFix);
    setIfThenRule(compiled.ifThenRule);
    setStep(3);
  };

  const handleDeployPatch = () => {
    const patch = createSlipAutopsyPatch({
      planId: plan.id,
      date,
      internalState,
      contextTag: trigger || internalState,
      wantingRatingBefore: wantingBefore,
      likingRatingAfter: likingAfter,
      loopholeCode: loophole,
      environmentalFix: envFix,
      ifThenRule,
    });
    onSave({
      date,
      trigger: trigger || internalState,
      lesson: patch.ifThenRule || patch.environmentalFix,
    });
    onSaveAutopsy?.(patch);
    setSavedPatch(patch);
  };

  if (savedPatch) {
    return (
      <Modal
        open
        onClose={onClose}
        titleId="slip-title"
        title="72-hour fix is live"
        testId="slip-dialog"
      >
        <div
          role="status"
          className="rounded-2xl bg-[var(--sage-soft)] border border-[var(--sage-border)] px-4 py-3.5 text-[15px] leading-relaxed text-[var(--ink)] font-medium"
        >
          {recoveryLine}
        </div>

        <p className="text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
          {kept > 0
            ? `Your ${kept === 1 ? '1 clean day' : `${kept} clean days`} before this still count, and every step you finished stays yours.`
            : 'Every step you finished stays yours. Tomorrow is a fresh day with a stronger setup.'}
        </p>

        <div className="rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] p-4 space-y-2 text-[13.5px]">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Next 3 days
          </p>
          <p className="text-[var(--ink)] font-medium">{savedPatch.environmentalFix}</p>
          <p className="text-[var(--ink-secondary)]">{savedPatch.ifThenRule}</p>
        </div>

        <p className="text-[13px] text-[var(--ink-muted)]">
          If slips keep repeating, talking with a doctor or counsellor is a smart step — never a verdict on you.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[50px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          Back to your road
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
      title={
        step === 1
          ? 'Quick Slip Check-In (1/3)'
          : step === 2
            ? 'What left the door open? (2/3)'
            : 'Lock in your 72-hour fix (3/3)'
      }
      subtitle="No shame and no Day-0 wipe. Spot the leak in under a minute and patch it."
      testId="slip-dialog"
    >
      {/* Compact 3-step progress bar */}
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className={`h-1.5 rounded-full transition-ui ${
              n <= step ? 'bg-[var(--amber)]' : 'bg-[var(--border)]'
            }`}
          />
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-[13px] font-semibold text-[var(--ink)]">Which day?</legend>
            <div className="flex flex-wrap gap-2">
              {[
                today,
                ...(yesterday >= plan.startDate ? [yesterday] : []),
                ...(initialDate && initialDate < yesterday ? [initialDate] : []),
              ].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={date === d}
                  onClick={() => setDate(d)}
                  className={chip(date === d)}
                >
                  {d === today ? 'Today' : d === yesterday ? 'Yesterday' : d}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-[13px] font-semibold text-[var(--ink)]">How were you feeling?</legend>
            <div className="flex flex-wrap gap-1.5">
              {AUTOPSY_INTERNAL_STATES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={internalState === s.id}
                  onClick={() => setInternalState(s.id)}
                  className={chip(internalState === s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-[13px] font-semibold text-[var(--ink)]">
              Situation <span className="text-[var(--ink-muted)] font-normal">(optional)</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {triggers.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={trigger === t}
                  onClick={() => setTrigger(trigger === t ? '' : t)}
                  className={chip(trigger === t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Craving Before vs Actual Feeling After */}
          <div className="rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--ink)]">
                Craving vs. how it actually felt
              </span>
              <span className="num text-[12px] font-semibold text-[var(--amber)]">
                Craved {wantingBefore}/10 · Felt {likingAfter}/10
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[12px] text-[var(--ink-secondary)]">
                <label htmlFor="slip-wanting">How strong was the craving before?</label>
                <span className="num font-semibold text-[var(--ink)]">{wantingBefore}/10</span>
              </div>
              <input
                id="slip-wanting"
                type="range"
                min={1}
                max={10}
                value={wantingBefore}
                onChange={(e) => setWantingBefore(Number(e.target.value))}
                className="focus-range w-full"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[12px] text-[var(--ink-secondary)]">
                <label htmlFor="slip-liking">How good did it actually feel after?</label>
                <span className="num font-semibold text-[var(--ink)]">{likingAfter}/10</span>
              </div>
              <input
                id="slip-liking"
                type="range"
                min={1}
                max={10}
                value={likingAfter}
                onChange={(e) => setLikingAfter(Number(e.target.value))}
                className="focus-range w-full"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full min-h-[50px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Next: Spot the leak
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="grid gap-2">
            {AUTOPSY_LOOPHOLES.map((item) => {
              const active = loophole === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToStep3(item.id)}
                  className={`min-h-[52px] px-4 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-ui cursor-pointer ${
                    active
                      ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--ink)]'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div>
                    <p className="text-[14.5px] font-semibold">{item.label}</p>
                    <p className="text-[12px] text-[var(--ink-muted)]">{item.hint}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setStep(1)}
            className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="patch-env-fix" className="block text-[13px] font-semibold text-[var(--ink)]">
              Setup fix for the next 72 hours
            </label>
            <textarea
              id="patch-env-fix"
              rows={2}
              maxLength={260}
              value={envFix}
              onChange={(e) => setEnvFix(e.target.value)}
              className="calm-input w-full rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="patch-if-then" className="block text-[13px] font-semibold text-[var(--ink)]">
              If–Then backup rule
            </label>
            <textarea
              id="patch-if-then"
              rows={2}
              maxLength={260}
              value={ifThenRule}
              onChange={(e) => setIfThenRule(e.target.value)}
              className="calm-input w-full rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[50px] px-4 rounded-2xl calm-btn-secondary text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={handleDeployPatch}
              className="flex-1 min-h-[50px] px-5 rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
              Save 72-hour fix
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
