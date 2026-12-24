import { memo, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { evaluateOverworkGuardrail } from '../../services/ritualService';
import type { DailyRitualRecord, Habit, MorningPriority } from '../../types';

interface MorningRitualModalProps {
  open: boolean;
  habits: Habit[];
  ritual: DailyRitualRecord;
  onSave: (payload: {
    priorities: MorningPriority[];
    microSuckHabitId: string | null;
    availableHours: number;
  }) => void;
  onClose: () => void;
}

export const MorningRitualModal = memo(function MorningRitualModal({
  open,
  habits,
  ritual,
  onSave,
  onClose,
}: MorningRitualModalProps) {
  const [availableHours, setAvailableHours] = useState<number>(ritual.availableHours || 4);
  const [microSuckId, setMicroSuckId] = useState<string | null>(
    ritual.microSuckHabitId ?? habits[0]?.id ?? null
  );
  const [rows, setRows] = useState<MorningPriority[]>(() => {
    if (ritual.priorities.length > 0) return ritual.priorities;
    return [
      { id: 'p1', title: '', estimatedMinutes: 60 },
      { id: 'p2', title: '', estimatedMinutes: 45 },
      { id: 'p3', title: '', estimatedMinutes: 30 },
    ];
  });

  const guardrail = useMemo(
    () => evaluateOverworkGuardrail(rows.filter((r) => r.title.trim()), availableHours),
    [availableHours, rows]
  );

  if (!open) return null;

  const updateRow = (idx: number, patch: Partial<MorningPriority>) => {
    setRows((cur) => cur.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="morning-ritual-title"
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="calm-card w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="morning-ritual-modal"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--sage)]">
              Morning ritual · under 60s
            </p>
            <h2 id="morning-ritual-title" className="text-[20px] font-semibold text-[var(--ink)] mt-0.5">
              Plan a calm, realistic day
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close morning ritual"
            className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step 1: Top 1-3 Focus Priorities */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-[var(--ink)]">1. Top 1–3 focus priorities</span>
            <span className="num text-[var(--ink-muted)]">{guardrail.totalHours}h planned</span>
          </div>
          <div className="space-y-2">
            {rows.map((row, idx) => (
              <div key={row.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={row.title}
                  onChange={(e) => updateRow(idx, { title: e.target.value })}
                  placeholder={`Priority ${idx + 1}${idx === 0 ? ' (essential)' : ' (optional)'}`}
                  className="calm-input flex-1 min-h-[42px] rounded-xl px-3 text-[13px]"
                />
                <select
                  aria-label={`Priority ${idx + 1} minutes`}
                  value={row.estimatedMinutes}
                  onChange={(e) => updateRow(idx, { estimatedMinutes: Number(e.target.value) })}
                  className="calm-input min-h-[42px] rounded-xl px-2.5 text-[12px] num shrink-0"
                >
                  <option value={15}>15m</option>
                  <option value={30}>30m</option>
                  <option value={45}>45m</option>
                  <option value={60}>60m</option>
                  <option value={90}>90m</option>
                  <option value={120}>120m</option>
                  <option value={180}>180m</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Available deep-work window */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <label htmlFor="morning-avail-hours" className="font-medium text-[var(--ink)]">
              Available focus window
            </label>
            <span className="num text-[var(--ink-secondary)]">{availableHours}h</span>
          </div>
          <input
            id="morning-avail-hours"
            type="range"
            min={1}
            max={8}
            step={0.5}
            value={availableHours}
            onChange={(e) => setAvailableHours(Number(e.target.value))}
            className="w-full accent-[var(--sage)]"
          />
        </div>

        {/* Overwork Guardrail calm warning */}
        {guardrail.isOverworked && guardrail.warning && (
          <div
            role="alert"
            data-testid="overwork-guardrail-warning"
            className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] p-3.5 flex items-start gap-2.5 text-[12px] text-[var(--ink)] leading-snug"
          >
            <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{guardrail.warning}</span>
          </div>
        )}

        {/* Step 2: Pick today's 1 aMCC Micro-Suck */}
        <div className="space-y-2">
          <span className="block text-[12px] font-medium text-[var(--ink)]">
            2. Pick today&apos;s 1 aMCC Micro-Suck (small habit you resist)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {habits.map((h) => {
              const active = microSuckId === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMicroSuckId(active ? null : h.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-[12px] font-medium truncate cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
                      : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {h.name}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onSave({
              priorities: rows.filter((r) => r.title.trim()),
              microSuckHabitId: microSuckId,
              availableHours,
            });
            onClose();
          }}
          data-testid="save-morning-ritual-btn"
          className="calm-btn-primary w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold cursor-pointer transition-colors"
        >
          Lock in today&apos;s plan
        </button>
      </div>
    </div>,
    document.body
  );
});
