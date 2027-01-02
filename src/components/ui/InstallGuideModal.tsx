import { memo } from 'react';
import { Download, MoreVertical, PlusSquare, Share } from 'lucide-react';
import type { InstallPlatform } from '../../hooks/usePwaInstall';
import { Modal } from './Modal';

interface InstallGuideModalProps {
  open: boolean;
  platform: InstallPlatform;
  canPromptInstall: boolean;
  onClose: () => void;
  onPromptInstall: () => void;
}

export const InstallGuideModal = memo(function InstallGuideModal({
  open,
  platform,
  canPromptInstall,
  onClose,
  onPromptInstall,
}: InstallGuideModalProps) {
  const isIosSafari = platform === 'ios-safari';
  const isIosOther = platform === 'ios-other';
  const isDesktopSafari = platform === 'desktop-safari';
  const isDesktopChromium = platform === 'desktop-chromium';
  const isFirefox = platform === 'firefox';

  const steps: string[] = isIosSafari
    ? [
        'Tap the Share icon at the bottom (or top) of Safari.',
        'Scroll down and choose “Add to Home Screen”.',
        'Tap “Add” in the top-right corner.',
      ]
    : isIosOther
      ? [
          'Open this page in Safari (Apple only enables full Home Screen app install & notifications from Safari).',
          'Tap the Share icon in Safari.',
          'Choose “Add to Home Screen”, then tap “Add”.',
        ]
      : isDesktopSafari
        ? [
            'Open the File menu in Safari’s top menu bar.',
            'Click “Add to Dock…”.',
            'Click “Add” to pin EloHabit like a native app.',
          ]
        : isDesktopChromium
          ? [
              'Click the install icon on the right side of the address bar.',
              'Or open your browser menu (⋮) → “Save and share” / “Apps” → “Install EloHabit”.',
              'Click “Install” to open EloHabit in its own window.',
            ]
          : isFirefox
            ? [
                'On Android Firefox: tap the menu (⋮) and choose “Install” or “Add to Home screen”.',
                'On desktop Firefox: bookmark this tab, or open EloHabit in Chrome, Edge, or Safari to install it as an app.',
              ]
            : [
                'Tap your browser menu (⋮ or share button).',
                'Choose “Install app” or “Add to Home Screen”.',
                'Confirm to add EloHabit to your device.',
              ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="install-guide-title"
      title="Install EloHabit"
      maxWidthClass="sm:max-w-md"
      testId="install-guide-modal"
    >
      {!canPromptInstall && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--inset-well)] p-4 space-y-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] flex items-center gap-1.5">
            {isIosSafari || isIosOther ? (
              <Share className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
            ) : isDesktopSafari ? (
              <PlusSquare className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
            ) : (
              <MoreVertical className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
            )}
            Steps
          </p>

          <ol className="space-y-2">
            {steps.map((step, i) => (
              <li key={step} className="flex items-start gap-2.5 text-[13.5px] text-[var(--ink)] leading-snug">
                <span className="w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] text-[11px] font-semibold num flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[14px] font-medium cursor-pointer"
        >
          {canPromptInstall ? 'Not now' : 'Got it'}
        </button>
        {canPromptInstall && (
          <button
            type="button"
            onClick={() => {
              onPromptInstall();
              onClose();
            }}
            className="min-h-[44px] px-4 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Install now
          </button>
        )}
      </div>
    </Modal>
  );
});
