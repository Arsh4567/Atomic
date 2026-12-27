import { memo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from './habitVisuals';
import { AtomicCore3D } from './landing/AtomicCore3D';
import { JourneyPresentation } from './landing/JourneyPresentation';

interface AuthLandingViewProps {
  onOpenAuth: () => void;
  onContinueGuest: () => void;
}

/**
 * Stark, ultra-clean Black & White landing page.
 * Zero extra paragraphs or clutter. Clicking "Start your journey" launches
 * the full-screen glowing sliding card presentation.
 */
export const AuthLandingView = memo(function AuthLandingView({
  onOpenAuth,
  onContinueGuest,
}: AuthLandingViewProps) {
  const [journeyOpen, setJourneyOpen] = useState(false);

  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col">
      {/* Minimal monochrome top navbar */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto w-full max-w-6xl h-16 px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark size={26} />
            <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              EloHabit
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            data-testid="landing-signin-btn"
            className="min-h-[38px] px-4 rounded-full calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.96]"
          >
            Sign in
          </button>
        </div>
      </header>

      {/* Pure Full-Viewport Hero */}
      <main className="flex-1 flex items-center">
        <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          <div className="lg:col-span-6 space-y-7 text-center lg:text-left order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--sage-soft)] text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--sage)]" />
              EloHabit · 2027
            </div>

            <h1 className="text-[42px] sm:text-[58px] lg:text-[66px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-[1.02] [text-wrap:balance]">
              Build discipline that doesn&apos;t break.
            </h1>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                onClick={() => setJourneyOpen(true)}
                data-testid="start-journey-btn"
                className="btn-shimmer min-h-[50px] px-7 rounded-full calm-btn-primary text-[14.5px] font-semibold inline-flex items-center gap-2.5 cursor-pointer active:scale-[0.96]"
              >
                Start your journey
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onContinueGuest}
                data-testid="auth-guest-btn"
                className="min-h-[50px] px-5 rounded-full calm-btn-secondary text-[13.5px] font-medium cursor-pointer active:scale-[0.96]"
              >
                Preview as guest
              </button>
            </div>
          </div>

          {/* Monochrome Liquid-Chrome 3D Core */}
          <div className="lg:col-span-6 order-1 lg:order-2 flex items-center justify-center">
            <div
              onClick={() => window.dispatchEvent(new CustomEvent('elohabit:core-pulse'))}
              className="relative w-full max-w-[440px] lg:max-w-[560px] aspect-square"
            >
              <AtomicCore3D />
            </div>
          </div>
        </section>
      </main>

      {/* Full-Screen Sliding Cards Presentation (opens ONLY via "Start your journey") */}
      <JourneyPresentation
        open={journeyOpen}
        onClose={() => setJourneyOpen(false)}
        onFinishAuth={() => {
          setJourneyOpen(false);
          onOpenAuth();
        }}
        onFinishGuest={() => {
          setJourneyOpen(false);
          onContinueGuest();
        }}
      />
    </div>
  );
});
