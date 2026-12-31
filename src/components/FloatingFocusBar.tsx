import { memo } from 'react';
import { Pause, Play } from 'lucide-react';
import {
  formatDurationSummary,
  formatFocusClock,
  type FocusTimerController,
} from '../hooks/useFocusTimer';

interface FloatingFocusBarProps {
  timer: FocusTimerController;
  onOpenFocus: () => void;
}

export const FloatingFocusBar = memo(function FloatingFocusBar({
  timer,
  onOpenFocus,
}: FloatingFocusBarProps) {
  if (!timer.isSessionInProgress) return null;

  const elapsed = Math.max(0, timer.totalSeconds - timer.secondsLeft);
  const progressPct = timer.totalSeconds > 0 ? Math.min(100, Math.max(0, (elapsed / timer.totalSeconds) * 100)) : 0;

  return (
    <div
      role="region"
      aria-label="Active focus timer"
      className="relative overflow-hidden mb-4 calm-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 border-[var(--amber-border)] shadow-[var(--shadow-card)] animate-panel-in"
    >
      <button
        type="button"
        onClick={onOpenFocus}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer min-h-[36px]"
      >
        <span
          aria-hidden="true"
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            timer.running
              ? 'bg-[var(--amber)] shadow-[0_0_8px_var(--amber-glow)] animate-pulse'
              : 'bg-[var(--ink-muted)]'
          }`}
        />
        <span className="num text-[14.5px] font-semibold text-[var(--ink)] shrink-0">
          {formatFocusClock(timer.secondsLeft)}
        </span>
        <span className="text-[12.5px] text-[var(--ink-secondary)] truncate">
          {timer.taskName.trim() || `${formatDurationSummary(timer.selectedSeconds)} focus`}
          {!timer.running ? ' (paused)' : ''}
        </span>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={timer.toggleRun}
          aria-label={timer.running ? 'Pause focus timer' : 'Resume focus timer'}
          className="w-9 h-9 rounded-xl calm-btn-secondary flex items-center justify-center cursor-pointer"
        >
          {timer.running ? (
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenFocus}
          className="min-h-[36px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer"
        >
          Open
        </button>
      </div>

      {/* Warm lantern progress hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--border-subtle)]"
      >
        <span
          className="block h-full bg-gradient-to-r from-[var(--amber)] to-[var(--lantern-bright)] transition-[width] duration-500 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </span>
    </div>
  );
});
