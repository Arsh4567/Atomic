import { useState } from 'react';
import { getQuitTarget } from '../../data/quitTargets';
import type { QuitPlan } from '../../types';
import { Modal } from '../ui/Modal';
import { CURRENCIES } from './currency';

interface EditPlanDialogProps {
  plan: QuitPlan;
  onSave: (patch: Partial<QuitPlan>) => void;
  onEnd: () => void;
  onClose: () => void;
}

const field = 'calm-input w-full min-h-[50px] rounded-2xl px-4 text-[16px]';

export function EditPlanDialog({ plan, onSave, onEnd, onClose }: EditPlanDialogProps) {
  const [rule, setRule] = useState(plan.rule);
  const [why, setWhy] = useState(plan.why);
  const [swap, setSwap] = useState(plan.swap);
  const [minutes, setMinutes] = useState(String(plan.minutesPerDay));
  const [money, setMoney] = useState(String(plan.moneyPerDay));
  const [currency, setCurrency] = useState(plan.currency);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const target = getQuitTarget(plan.targetId);

  if (confirmEnd) {
    return (
      <Modal open onClose={onClose} titleId="edit-plan-title" title="Stop this road?">
        <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)]">
          Your clean days, notes and steps are kept. You can pick it up again at any time, or start a new road for something else.
        </p>
        <div className="grid gap-2.5">
          <button type="button" onClick={() => setConfirmEnd(false)} className="min-h-[50px] rounded-2xl calm-btn-primary text-[15px] font-semibold cursor-pointer">
            Keep walking
          </button>
          <button
            type="button"
            onClick={() => {
              onEnd();
              onClose();
            }}
            className="min-h-[50px] rounded-2xl calm-btn-secondary text-[15px] font-semibold cursor-pointer"
          >
            Stop this road
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} titleId="edit-plan-title" title="Edit your road" testId="edit-plan">
      <label className="block space-y-2">
        <span className="block text-[14px] font-semibold text-[var(--ink)]">A clean day means</span>
        <textarea value={rule} onChange={(e) => setRule(e.target.value)} rows={2} maxLength={200} className={`${field} py-3 resize-none`} />
      </label>
      <label className="block space-y-2">
        <span className="block text-[14px] font-semibold text-[var(--ink)]">Why I am doing this</span>
        <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={280} className={field} />
      </label>
      <label className="block space-y-2">
        <span className="block text-[14px] font-semibold text-[var(--ink)]">When the urge comes, I will</span>
        <input value={swap} onChange={(e) => setSwap(e.target.value)} maxLength={80} placeholder={target.swaps[0]} className={field} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-2">
          <span className="block text-[14px] font-semibold text-[var(--ink)]">Minutes a day it took</span>
          <input value={minutes} onChange={(e) => setMinutes(e.target.value)} type="number" min={0} max={960} inputMode="numeric" className={field} />
        </label>
        <div className="space-y-2">
          <span className="block text-[14px] font-semibold text-[var(--ink)]">Money a day</span>
          <div className="flex gap-2">
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" className="calm-input min-h-[50px] rounded-2xl px-2 text-[16px]">
              {Array.from(new Set([currency, ...CURRENCIES])).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input value={money} onChange={(e) => setMoney(e.target.value)} type="number" min={0} inputMode="decimal" aria-label="Money a day" className={`${field} min-w-0`} />
          </div>
        </div>
      </div>
      <div className="grid gap-2.5">
        <button
          type="button"
          onClick={() => {
            onSave({
              rule: rule.trim() || target.rule,
              why: why.trim(),
              swap: swap.trim(),
              minutesPerDay: Math.min(960, Math.max(0, Math.round(Number(minutes) || 0))),
              moneyPerDay: Math.min(1_000_000, Math.max(0, Number(money) || 0)),
              currency,
            });
            onClose();
          }}
          className="min-h-[52px] rounded-2xl calm-btn-primary text-[15px] font-semibold cursor-pointer"
        >
          Save
        </button>
        <button type="button" onClick={() => setConfirmEnd(true)} className="min-h-[44px] text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer">
          Stop this road
        </button>
      </div>
    </Modal>
  );
}
