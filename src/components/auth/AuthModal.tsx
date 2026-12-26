import { useEffect } from 'react';
import { X } from 'lucide-react';
import { BrandMark } from '../habitVisuals';
import type { AuthProviderStatus } from '../../lib/supabase';
import { AuthPanel, type AuthPanelHandlers } from './AuthPanel';

interface AuthModalProps extends AuthPanelHandlers {
  open: boolean;
  configured: boolean;
  providerStatus: AuthProviderStatus;
  authError: string | null;
  authMessage: string | null;
  passwordRecovery?: boolean;
  onClose: () => void;
}

export function AuthModal({
  open,
  configured,
  providerStatus,
  authError,
  authMessage,
  passwordRecovery = false,
  onClose,
  ...handlers
}: AuthModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to EloHabit"
      data-testid="auth-modal"
    >
      <div
        className="absolute inset-0 bg-[var(--backdrop-scrim)] backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-[var(--surface-solid)]/95 backdrop-blur-xl border border-[var(--border-strong)] shadow-[var(--shadow-modal)] p-6 space-y-5 animate-panel-in max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandMark size={30} />
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] leading-tight">
                {passwordRecovery ? 'Reset password' : 'Sign in'}
              </h2>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                Sync your System across devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AuthPanel
          configured={configured}
          providerStatus={providerStatus}
          authError={authError}
          authMessage={authMessage}
          passwordRecovery={passwordRecovery}
          onAuthenticated={onClose}
          {...handlers}
        />
      </div>
    </div>
  );
}
