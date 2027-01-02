import { memo, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { REWIRE_LOOPS } from '../../data/rewireContent';
import type { QuitControls } from '../../hooks/useQuitPlan';
import type { UrgeLogEntry } from '../../types';

interface NeuroscienceLabProps {
  quit: QuitControls;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
}

const ROOM_AUDIT_KEY = 'elohabit.roomAudit.v1';

export const NeuroscienceLab = memo(function NeuroscienceLab({
  quit,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
}: NeuroscienceLabProps) {
  const [selectedLoop, setSelectedLoop] = useState<string>(initialTrigger || REWIRE_LOOPS[0]);
  const [loggedWin, setLoggedWin] = useState(false);

  const roomAuditItems = useMemo(() => {
    const swapLabel = quit.plan?.swap
      ? `Backup ready: "${quit.plan.swap}"`
      : 'Backup ready (water, book, shoes)';
    return [
      { id: 'phone_out', label: 'Phone out of reach' },
      { id: 'apps_logged_out', label: 'Apps logged out or hidden' },
      { id: 'swap_visible', label: swapLabel },
      { id: 'water_shoes', label: 'Water or shoes ready' },
    ];
  }, [quit.plan?.swap]);

  const [roomChecks, setRoomChecks] = useState<Record<string, boolean>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(ROOM_AUDIT_KEY) : null;
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ROOM_AUDIT_KEY, JSON.stringify(roomChecks));
      }
    } catch {
      // ignore storage errors
    }
  }, [roomChecks]);

  const roomCheckedCount = roomAuditItems.filter((item) => roomChecks[item.id]).length;

  const handleLogWin = () => {
    const entry: UrgeLogEntry = {
      id: `neuron_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      trigger: selectedLoop,
      outcome: 'surfed',
      durationSeconds: 60,
      targetApp: selectedLoop,
      eventOutcome: 'surfed',
      positiveCargoAction: 'Beat urge in Neuron',
    };
    onLogUrge(entry);
    setLoggedWin(true);
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {/* Instant Loop Breaker Log */}
      {loggedWin ? (
        <section className="calm-card rounded-2xl p-5 flex flex-col justify-between gap-4 border-[var(--sage-border)]">
          <p className="text-[15px] font-semibold text-[var(--ink)] inline-flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--sage-strong)] shrink-0" aria-hidden="true" />
            Win logged.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToFocus}
              className="min-h-[42px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Start Focus
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLoggedWin(false)}
              className="min-h-[42px] px-3 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
            >
              Log another
            </button>
          </div>
        </section>
      ) : (
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">Log an urge beaten</h3>
            <div className="flex flex-wrap gap-2">
              {REWIRE_LOOPS.map((loop) => {
                const isSelected = selectedLoop === loop;
                return (
                  <button
                    key={loop}
                    type="button"
                    onClick={() => setSelectedLoop(loop)}
                    className={`min-h-[36px] px-3.5 rounded-full text-[12.5px] font-medium border transition-ui cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--urge-soft)] border-[var(--urge-border)] text-[var(--urge)] font-semibold'
                        : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {loop}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogWin}
            className="w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer"
          >
            <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            Beat it
          </button>
        </section>
      )}

      {/* Room Check */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[var(--sage-strong)]" aria-hidden="true" />
            Room check
          </h3>
          <span className="num text-[12px] font-semibold text-[var(--sage-strong)] shrink-0">
            {roomCheckedCount}/{roomAuditItems.length}
          </span>
        </div>
        <div className="space-y-2">
          {roomAuditItems.map((item) => {
            const checked = Boolean(roomChecks[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() =>
                  setRoomChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                }
                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-ui cursor-pointer ${
                  checked
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                    : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                    checked
                      ? 'bg-[var(--sage)] border-transparent text-[var(--ink-on-accent)]'
                      : 'border-[var(--border-strong)] bg-transparent'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />}
                </span>
                <span className={`text-[13px] leading-snug ${checked ? 'line-through opacity-80' : ''}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
});
