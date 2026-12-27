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

  return (
    <div
      role="region"
      aria-label="Active focus timer"
      className="mb-4 calm-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 border-[var(--sage-border)] shadow-sm animate-panel-in"
    >
      <button
        type="button"
        onClick={onOpenFocus}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <span
          aria-hidden="true"
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            timer.running ? 'bg-[var(--sage)] animate-pulse' : 'bg-[var(--amber)]'
          }`}
        />
        <span className="num text-[14px] font-semibold text-[var(--ink)] shrink-0">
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
          className="w-8 h-8 rounded-xl calm-btn-secondary flex items-center justify-center cursor-pointer"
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
          className="min-h-[32px] px-2.5 rounded-xl calm-btn-primary text-[11.5px] font-semibold cursor-pointer"
        >
          Open
        </button>
      </div>
    </div>
  );
});
