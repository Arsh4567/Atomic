import { memo } from 'react';
import { Lock } from 'lucide-react';
import { getPermissionMeta, type PermissionKey } from '../../services/permissions';

interface FeatureGateProps {
  permission: PermissionKey;
  onSignIn: () => void;
  compact?: boolean;
}

export function GoogleGlyph({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

/**
 * Calm inline prompt shown when a Guest accesses a Google Account feature.
 */
export const FeatureGate = memo(function FeatureGate({
  permission,
  onSignIn,
  compact = false,
}: FeatureGateProps) {
  const meta = getPermissionMeta(permission);

  if (compact) {
    return (
      <div
        data-testid={`feature-gate-${permission}`}
        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-[var(--shadow-card)]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[var(--elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
            <Lock className="w-3 h-3 text-[var(--ink-secondary)]" aria-hidden="true" />
          </span>
          <span className="text-[12px] text-[var(--ink-secondary)] leading-snug">
            <strong className="font-medium text-[var(--ink)]">{meta.title}</strong> · {meta.guestAllowance}
          </span>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[32px] px-3 rounded-lg calm-btn-secondary text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <GoogleGlyph className="w-3.5 h-3.5" />
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid={`feature-gate-${permission}`}
      className="obsidian-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3 min-w-0">
        <span className="w-9 h-9 rounded-xl bg-[var(--elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
          <Lock className="w-4 h-4 text-[var(--ink-secondary)]" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-[14px] font-semibold text-[var(--ink)]">{meta.title}</p>
          <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
            {meta.description}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)]">{meta.guestAllowance}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onSignIn}
        className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
        Sign in
      </button>
    </div>
  );
});
