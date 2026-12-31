import { memo, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Shared accessible modal / mobile bottom-sheet with:
 * - Escape key dismissal
 * - Body scroll lock while open
 * - Basic Tab focus trapping & restore-focus-on-close
 * - Semantic circadian backdrop scrim
 */
export const Modal = memo(function Modal({
  open,
  onClose,
  titleId,
  eyebrow,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-lg',
  testId,
  children,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialog(open, panelRef, onClose);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] bg-[var(--backdrop-scrim)] backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-contain-sheet"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        data-testid={testId}
        onClick={(e) => e.stopPropagation()}
        className={`calm-card w-full ${maxWidthClass} rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 max-h-[90dvh] overflow-y-auto space-y-5 outline-none shadow-[var(--shadow-modal)]`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--amber)]">
                {eyebrow}
              </p>
            )}
            <h2 id={titleId} className="text-[20px] font-semibold text-[var(--ink)] mt-0.5 leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--inset-well)] hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer shrink-0 transition-ui"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
});
