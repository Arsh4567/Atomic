import { memo } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from './habitVisuals';

interface AuthLandingViewProps {
  onOpenAuth: () => void;
  onContinueGuest: () => void;
}

const HIGHLIGHTS = [
  {
    icon: '/icons/streak-flame.webp',
    title: 'One clear daily path',
    desc: 'Pick 3 to 5 simple habits and run guided timers so you actually finish them.',
  },
  {
    icon: '/icons/urge-shield.webp',
    title: 'Beat urges in 60 seconds',
    desc: 'Stop mindless Reels and Shorts with a calm breathing reset and instant swap.',
  },
  {
    icon: '/icons/focus-timer.webp',
    title: 'Distraction-free study room',
    desc: 'Clean 25m and 50m study blocks with built-in Brown Noise and Soft Rain.',
  },
] as const;

export const AuthLandingView = memo(function AuthLandingView({
  onOpenAuth,
  onContinueGuest,
}: AuthLandingViewProps) {
  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col">
      {/* Clean Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto w-full max-w-5xl h-15 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <BrandMark size={25} />
            <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              EloHabit
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            data-testid="landing-signin-btn"
            className="min-h-[36px] px-4 rounded-full calm-btn-primary text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
          >
            Sign in
          </button>
        </div>
      </header>

      {/* Clean Hero + 3 Feature Cards (Zero heavy WebGL lag) */}
      <main className="flex-1 flex items-center">
        <section className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[11.5px] font-semibold text-[var(--sage-strong)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--sage)]" />
              Built for students &amp; self-improvement
            </div>

            <h1 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-[1.06]">
              Quit bad habits. Follow one clear path.
            </h1>

            <p className="text-[15px] sm:text-[16px] text-[var(--ink-secondary)] max-w-md mx-auto lg:mx-0 leading-relaxed">
              No clutter, no confusing charts. Just your daily habits, an interactive 3D Rewire guide to break bad habits,
              and a calm study timer.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenAuth}
                data-testid="start-journey-btn"
                className="min-h-[48px] px-6 rounded-xl calm-btn-primary text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                Start free
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onContinueGuest}
                data-testid="auth-guest-btn"
                className="min-h-[48px] px-5 rounded-xl calm-btn-secondary text-[14px] font-medium cursor-pointer"
              >
                Try as guest
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {HIGHLIGHTS.map((item) => (
              <div
                key={item.title}
                className="calm-card rounded-2xl p-4 sm:p-5 flex items-center gap-4"
              >
                <img
                  src={item.icon}
                  alt={item.title}
                  width={48}
                  height={48}
                  className="w-12 h-12 object-contain shrink-0 select-none"
                />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">{item.title}</h2>
                  <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
});
