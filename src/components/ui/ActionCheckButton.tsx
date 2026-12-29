import { useEffect, useRef, useState, type ReactNode } from 'react';

interface ActionCheckButtonProps {
  label: string;
  successLabel?: string;
  icon?: ReactNode;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  className?: string;
  dataTestId?: string;
  /** Duration in ms to show the animated checkmark morph before resetting (0 = stay until unmounted). */
  resetMs?: number;
  /** Optional controlled state to force success checkmark morph (e.g. saved/synced externally). */
  confirmed?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
}

/**
 * Tactile action button with spring-shrink tap, emerald pulse ring,
 * and smooth morph into an animated SVG checkmark.
 */
export function ActionCheckButton({
  label,
  successLabel = 'Saved',
  icon,
  variant = 'primary',
  disabled = false,
  className = '',
  dataTestId,
  resetMs = 1500,
  confirmed,
  onClick,
  type = 'button',
}: ActionCheckButtonProps) {
  const [internalDone, setInternalDone] = useState(false);
  const [pulseSeq, setPulseSeq] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isDone = confirmed !== undefined ? confirmed : internalDone;

  const handleClick = () => {
    if (disabled) return;
    onClick?.();
    if (confirmed === undefined) {
      setInternalDone(true);
      setPulseSeq((s) => s + 1);
      if (resetMs > 0) {
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          setInternalDone(false);
          timerRef.current = null;
        }, resetMs);
      }
    } else {
      setPulseSeq((s) => s + 1);
    }
  };

  const baseClass = isDone
    ? 'bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)]'
    : variant === 'primary'
    ? 'btn-shimmer calm-btn-primary border border-transparent'
    : 'calm-btn-secondary';

  return (
    <button
      key={pulseSeq > 0 && isDone ? `done-${pulseSeq}` : 'idle'}
      type={type}
      disabled={disabled}
      onClick={handleClick}
      data-testid={dataTestId}
      className={`min-h-[38px] px-4 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-ui cursor-pointer active:scale-[0.92] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${baseClass} ${
        isDone ? 'action-morph-success' : ''
      } ${className}`}
    >
      {isDone ? (
        <>
          <svg
            viewBox="0 0 20 20"
            className="w-4 h-4 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4.5 10.5L8.2 14.2L15.8 6.5"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="action-check-path"
            />
          </svg>
          <span>{successLabel}</span>
        </>
      ) : (
        <>
          {icon}
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
