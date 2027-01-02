import { memo } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';

interface UpdateReadyBannerProps {
  visible: boolean;
  onRefresh: () => void;
}

/** Shown when a new service worker release is waiting so users can refresh safely without breaking timers/chunks. */
export const UpdateReadyBanner = memo(function UpdateReadyBanner({
  visible,
  onRefresh,
}: UpdateReadyBannerProps) {
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-update-banner"
      className="border-b border-[var(--amber-border)] bg-[var(--surface-solid)] px-4 sm:px-6 py-2"
    >
      <div className="mx-auto max-w-5xl flex items-center justify-between gap-3 text-[13px] text-[var(--ink)]">
        <span className="flex items-center gap-2 min-w-0">
          <RefreshCw className="w-4 h-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
          <span className="truncate font-medium">A new version of EloHabit is ready.</span>
        </span>
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-[36px] px-3 rounded-lg calm-btn-primary text-[12.5px] font-semibold cursor-pointer shrink-0"
        >
          Refresh
        </button>
      </div>
    </div>
  );
});

interface InstallPromptBannerProps {
  visible: boolean;
  canPromptInstall: boolean;
  onInstall: () => void;
  onOpenGuide: () => void;
  onDismiss: () => void;
}

/** Subtle, dismissible inline card inviting users to install EloHabit on their Home Screen or Dock. */
export const InstallPromptBanner = memo(function InstallPromptBanner({
  visible,
  canPromptInstall,
  onInstall,
  onOpenGuide,
  onDismiss,
}: InstallPromptBannerProps) {
  if (!visible) return null;
  return (
    <aside
      aria-label="Install EloHabit"
      data-testid="pwa-install-banner"
      className="calm-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border border-[var(--amber-border)] mb-4"
    >
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="/icons/app-icon-192.png?v=2"
          alt=""
          className="w-10 h-10 rounded-xl shrink-0 border border-[var(--border)]"
        />
        <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
          Install EloHabit
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={canPromptInstall ? onInstall : onOpenGuide}
          className="min-h-[40px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {canPromptInstall ? 'Install' : 'How'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss install banner"
          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] cursor-pointer transition-ui"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
});
