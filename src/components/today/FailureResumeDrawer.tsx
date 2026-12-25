import { memo, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { searchFailureResumes } from '../../services/ritualService';
import type { FailureResumeEntry } from '../../types';
import { Modal } from '../ui/Modal';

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
  const [trigger, setTrigger] = useState('');
  const [loophole, setLoophole] = useState('');
  const [ruleUpgrade, setRuleUpgrade] = useState('');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => searchFailureResumes(entries, query), [entries, query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trigger.trim() || !ruleUpgrade.trim()) return;
    onAddEntry({ trigger, loophole, ruleUpgrade });
    setTrigger('');
    setLoophole('');
    setRuleUpgrade('');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="failure-resume-title"
      eyebrow="Private operational ledger"
      title="Failure Resume"
      subtitle="Turns setbacks into environment upgrades — zero shame, stored securely."
      maxWidthClass="sm:max-w-xl"
      testId="failure-resume-drawer"
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3.5"
      >
        <input
          type="text"
          aria-label="Trigger"
          value={trigger}
          onChange={(e) => setTrigger(e.target.value)}
          placeholder="What happened? (Trigger)"
          data-testid="fr-trigger-input"
          className="calm-input w-full min-h-[44px] rounded-xl px-3 text-[13px]"
        />
        <input
          type="text"
          aria-label="Environment loophole"
          value={loophole}
          onChange={(e) => setLoophole(e.target.value)}
          placeholder="Environment loophole (e.g., phone next to pillow)"
          data-testid="fr-loophole-input"
          className="calm-input w-full min-h-[44px] rounded-xl px-3 text-[13px]"
        />
        <input
          type="text"
          aria-label="Rule upgrade for tomorrow"
          value={ruleUpgrade}
          onChange={(e) => setRuleUpgrade(e.target.value)}
          placeholder="Rule upgrade for tomorrow (e.g., charge phone in hallway)"
          data-testid="fr-upgrade-input"
          className="calm-input w-full min-h-[44px] rounded-xl px-3 text-[13px]"
        />
        <button
          type="submit"
          disabled={!trigger.trim() || !ruleUpgrade.trim()}
          data-testid="fr-submit-btn"
          className={`w-full min-h-[44px] rounded-xl text-[13px] font-semibold transition-colors ${
            trigger.trim() && ruleUpgrade.trim()
              ? 'calm-btn-primary cursor-pointer'
              : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
          }`}
        >
          Save Failure Resume entry
        </button>
      </form>

      {entries.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search Failure Resume entries"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search triggers, loopholes, or upgrades…"
            className="calm-input w-full min-h-[44px] rounded-xl pl-9 pr-3 text-[13px]"
          />
        </div>
      )}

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
              {entry.loophole.trim() && (
                <p className="text-[var(--ink-secondary)]">Loophole: {entry.loophole}</p>
              )}
              <p className="text-[var(--sage)] font-medium">Tomorrow: {entry.ruleUpgrade}</p>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
});
