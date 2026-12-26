import { memo, useCallback, useState, type MouseEvent } from 'react';
import {
  ArrowRight,
  Compass,
  Flame,
  Repeat2,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { BrandMark } from './habitVisuals';
import { AtomicCore3D } from './landing/AtomicCore3D';
import { ClickCardBurst, type BurstEvent } from './landing/ClickCardBurst';
import { ScrollReveal } from './ui/ScrollReveal';

interface AuthLandingViewProps {
  onOpenAuth: () => void;
  onContinueGuest: () => void;
}

const OFFER_CARDS = [
  {
    id: 'comeback',
    span: 'md:col-span-7',
    tag: '2027 Comeback',
    title: 'Make the biggest comeback in 2027.',
    line: 'One year of daily proof beats a decade of plans.',
    icon: Flame,
    featured: true,
  },
  {
    id: 'ten-day-trap',
    span: 'md:col-span-5',
    tag: 'The 10-Day Trap',
    title: 'Why people fail after 10 days.',
    line: 'Motivation expires. Friction stays.',
    icon: ShieldCheck,
    featured: false,
  },
  {
    id: 'roadmap',
    span: 'md:col-span-4',
    tag: 'Roadmap',
    title: 'Roadmap to success.',
    line: 'You fall to the level of your systems. Stack small wins.',
    icon: Compass,
    featured: false,
  },
  {
    id: 'consistency',
    span: 'md:col-span-4',
    tag: 'Consistency',
    title: 'How to build consistency.',
    line: 'Never miss twice. Show up even at 10%.',
    icon: Repeat2,
    featured: false,
  },
  {
    id: 'discipline',
    span: 'md:col-span-4',
    tag: 'Discipline',
    title: 'Learn the art of discipline.',
    line: 'Choose what you want most over what you want now.',
    icon: Target,
    featured: false,
  },
  {
    id: 'identity',
    span: 'md:col-span-8',
    tag: 'Identity',
    title: 'You get what you repeat.',
    line: 'Every action is a quiet vote for who you become.',
    icon: Sparkles,
    featured: false,
  },
] as const;

export const AuthLandingView = memo(function AuthLandingView({
  onOpenAuth,
  onContinueGuest,
}: AuthLandingViewProps) {
  const [burst, setBurst] = useState<BurstEvent | null>(null);
  const [hasClicked, setHasClicked] = useState(false);

  const handleScreenClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [role="dialog"]')) {
      return;
    }
    setHasClicked(true);
    setBurst({ seq: Date.now(), x: e.clientX, y: e.clientY });
    window.dispatchEvent(new CustomEvent('elohabit:core-pulse'));
  }, []);

  const handleDismissBurst = useCallback(() => {
    setBurst(null);
  }, []);

  return (
    <div
      onClick={handleScreenClick}
      className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col cursor-crosshair"
    >
      {/* Minimal monochrome top navbar */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface cursor-default"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto w-full max-w-6xl h-16 px-5 sm:px-8 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2.5 min-w-0">
            <BrandMark size={26} />
            <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              EloHabit
            </span>
          </a>

          <div className="flex items-center gap-3 sm:gap-5">
            <a
              href="#what-we-offer"
              className="hidden sm:inline text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
            >
              What we offer
            </a>
            <button
              type="button"
              onClick={onOpenAuth}
              data-testid="landing-signin-btn"
              className="min-h-[38px] px-4 rounded-full calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.96]"
            >
              Sign in
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Stark Black & White Hero with Monochrome Liquid-Chrome 3D Core */}
        <section className="mx-auto w-full max-w-6xl px-5 sm:px-8 pt-8 pb-16 sm:pt-12 sm:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--sage-soft)] text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink)]">
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              EloHabit · 2027
            </div>

            <h1 className="text-[40px] sm:text-[56px] lg:text-[62px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-[1.03] [text-wrap:balance]">
              Build discipline that doesn&apos;t break.
            </h1>

            <p className="text-[16px] sm:text-[18px] text-[var(--ink-secondary)] leading-relaxed max-w-[38ch] mx-auto lg:mx-0">
              Systems over motivation. Proof over promises.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenAuth}
                data-testid="landing-get-started-btn"
                className="btn-shimmer min-h-[48px] px-6 rounded-full calm-btn-primary text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-[0.96]"
              >
                Get started
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onContinueGuest}
                data-testid="auth-guest-btn"
                className="min-h-[48px] px-5 rounded-full calm-btn-secondary text-[13.5px] font-medium cursor-pointer active:scale-[0.96]"
              >
                Preview as guest
              </button>
            </div>

            {/* Subtle discovery hint for the colorful click burst */}
            <p
              className={`text-[11.5px] tracking-[0.04em] text-[var(--ink-muted)] inline-flex items-center gap-2 transition-opacity duration-500 ${
                hasClicked ? 'opacity-40' : 'opacity-100'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white/70 animate-pulse" aria-hidden="true" />
              Click anywhere on the screen
            </p>
          </div>

          {/* 3D Monochrome Chrome Sculpture */}
          <div className="lg:col-span-6 order-1 lg:order-2 flex items-center justify-center">
            <div className="relative w-full max-w-[460px] lg:max-w-[560px] aspect-square">
              <AtomicCore3D />
            </div>
          </div>
        </section>

        {/* What We Offer — Crisp Monochrome Bento Cards */}
        <section
          id="what-we-offer"
          className="mx-auto w-full max-w-6xl px-5 sm:px-8 pb-20 sm:pb-28 space-y-8 sm:space-y-10"
        >
          <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
                What we offer
              </p>
              <h2 className="text-[30px] sm:text-[42px] font-semibold tracking-[-0.035em] text-[var(--ink)] leading-[1.08]">
                Sharp tools. Zero noise.
              </h2>
            </div>
            <p className="text-[14px] text-[var(--ink-muted)] max-w-[34ch]">
              Intensity makes a story. Consistency changes a life.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
            {OFFER_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <ScrollReveal key={card.id} delayMs={idx * 40} className={card.span}>
                  <article
                    className={`h-full rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 bento-tile card-hover-lift ${
                      card.featured ? 'obsidian-hero-glow' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--inset-well)] text-[11px] font-medium tracking-[0.04em] uppercase text-[var(--ink-secondary)]">
                        {card.tag}
                      </span>
                      <span className="w-10 h-10 rounded-2xl bg-[var(--sage-soft)] border border-[var(--border-strong)] flex items-center justify-center shrink-0">
                        <Icon className="w-4.5 h-4.5 text-[var(--ink)]" strokeWidth={1.9} aria-hidden="true" />
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <h3
                        className={`font-semibold tracking-[-0.03em] text-[var(--ink)] leading-[1.12] [text-wrap:balance] ${
                          card.featured ? 'text-[28px] sm:text-[34px]' : 'text-[22px] sm:text-[25px]'
                        }`}
                      >
                        {card.title}
                      </h3>
                      <p className="text-[14.5px] sm:text-[15.5px] text-[var(--ink-secondary)] leading-relaxed max-w-[44ch]">
                        {card.line}
                      </p>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}

            {/* Final Action Bento Tile */}
            <ScrollReveal delayMs={240} className="md:col-span-4">
              <article className="h-full rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 border border-[var(--border-strong)] bg-white/[0.04] transition-transform duration-200 hover:-translate-y-0.5">
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
                    Day 1
                  </p>
                  <h3 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-[1.12]">
                    Start before you feel ready.
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="btn-shimmer w-full min-h-[46px] px-5 rounded-full calm-btn-primary text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.96]"
                >
                  Begin now
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </article>
            </ScrollReveal>
          </div>
        </section>
      </main>

      {/* Quiet minimal footer */}
      <footer className="border-t border-[var(--border-subtle)] py-7 px-5 sm:px-8 cursor-default">
        <div className="mx-auto w-full max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-2">
            <BrandMark size={18} />
            <span className="font-medium text-[var(--ink-secondary)]">EloHabit</span>
            <span>·</span>
            <span>Systems beat willpower.</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenAuth}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onContinueGuest}
              className="hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Preview
            </button>
          </div>
        </div>
      </footer>

      {/* Colorful Glowing Side-Spread Cards bursting out on screen click */}
      <ClickCardBurst burst={burst} onDismiss={handleDismissBurst} />
    </div>
  );
});
