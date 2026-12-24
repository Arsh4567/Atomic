import { memo, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { searchFailureResumes } from '../../services/ritualService';
import type { FailureResumeEntry } from '../../types';

interface FailureResumeDrawerProps {
  open: boolean;
  entries: FailureResumeEntry[];
  onAddEntry: (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => void;
  onClose: () => void;
}

export const FailureResumeDrawer = memo(function FailureResumeDrawer({
  open,
  entries,
  onAddEntry,
  onClose,
}: FailureResumeDrawerProps) {
  const [query, setQuery] = useState('');
  const [trigger, setTrigger] = useState('');
  const [loophole, setLoophole] = useState('');
  const [ruleUpgrade, setRuleUpgrade] = useState('');

  const filtered = useMemo(() => searchFailureResumes(entries, query), [entries, query]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trigger.trim() || !ruleUpgrade.trim()) return;
    onAddEntry({ trigger, loophole, ruleUpgrade });
    setTrigger('');
    setLoophole('');
    setRuleUpgrade('');
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="failure-resume-title"
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="calm-card w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
        data-testid="failure-resume-drawer"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
              Private operational ledger
            </p>
            <h2 id="failure-resume-title" className="text-[20px] font-semibold text-[var(--ink)] mt-0.5">
              Failure Resume
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5">
              Turns setbacks into environment upgrades — zero shame, stored locally.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Failure Resume"
            className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Add structured entry */}
        <form onSubmit={handleSubmit} className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3.5">
          <input
            type="text"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder="What happened? (Trigger)"
            data-testid="fr-trigger-input"
            className="calm-input w-full min-h-[40px] rounded-xl px-3 text-[13px]"
          />
          <input
            type="text"
            value={loophole}
            onChange={(e) => setLoophole(e.target.value)}
            placeholder="Environment loophole (e.g., phone next to pillow)"
            data-testid="fr-loophole-input"
            className="calm-input w-full min-h-[40px] rounded-xl px-3 text-[13px]"
          />
          <input
            type="text"
            value={ruleUpgrade}
            onChange={(e) => setRuleUpgrade(e.target.value)}
            placeholder="Rule upgrade for tomorrow (e.g., charge phone in hallway)"
            data-testid="fr-upgrade-input"
            className="calm-input w-full min-h-[40px] rounded-xl px-3 text-[13px]"
          />
          <button
            type="submit"
            disabled={!trigger.trim() || !ruleUpgrade.trim()}
            data-testid="fr-submit-btn"
            className={`w-full min-h-[42px] rounded-xl text-[13px] font-semibold transition-colors ${
              trigger.trim() && ruleUpgrade.trim()
                ? 'calm-btn-primary cursor-pointer'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
            }`}
          >
            Save Failure Resume entry
          </button>
        </form>

        {/* Search input */}
        {entries.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search triggers, loopholes, or upgrades…"
              className="calm-input w-full min-h-[40px] rounded-xl pl-9 pr-3 text-[13px]"
            />
          </div>
        )}

        {/* Structured Ledger */}
        {filtered.length === 0 ? (
          <p className="text-[12px] text-[var(--ink-muted)] text-center py-4">
            {entries.length === 0
              ? 'No entries yet. Whenever a boundary breaks, capture the loophole here.'
              : 'No matching entries found.'}
          </p>
        ) : (
          <ul className="space-y-2.5">
            {filtered.map((entry) => (
              <li
                key={entry.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5 space-y-1.5 text-[12px]"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] num">
                  <span>{entry.date}</span>
                  <span>Upgrade logged</span>
                </div>
                <p className="text-[var(--ink)] font-semibold">Trigger: {entry.trigger}</p>
                <p className="text-[var(--ink-secondary)]">Loophole: {entry.loophole}</p>
                <p className="text-[var(--sage)] font-medium">Tomorrow: {entry.ruleUpgrade}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>,
    document.body
  );
});
