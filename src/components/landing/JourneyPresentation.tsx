import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Pause, Play, X } from 'lucide-react';
import { JourneyBackdropCanvas } from './JourneyBackdropCanvas';

const INTRO_TEXT = 'Hi, you may be wondering why should you use our website?';
const BEAT_COUNT = 7;

interface JourneyPresentationProps {
  open: boolean;
  onClose: () => void;
  onFinishAuth: () => void;
  onFinishGuest: () => void;
}

/**
 * Full-screen one-page AAA animated message experience.
 * No logos, no card tag badges, no extra paragraphs — pure kinetic typography,
 * morphing neural light field, volumetric floating red cloud widget, heavy 100kg drop,
 * radiant white spotlight solution, and emerald/blue trust roadmap.
 */
export function JourneyPresentation({
  open,
  onClose,
  onFinishAuth,
  onFinishGuest,
}: JourneyPresentationProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const beatRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeBeat, setActiveBeat] = useState(0);
  const [seenBeats, setSeenBeats] = useState<number[]>([0]);
  const [typedCount, setTypedCount] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [entered, setEntered] = useState(false);

  const prefersReduced =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const scrollToBeat = useCallback((idx: number) => {
    const safeIdx = Math.max(0, Math.min(BEAT_COUNT - 1, idx));
    const el = beatRefs.current[safeIdx];
    if (el) {
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
    }
    setActiveBeat(safeIdx);
    setSeenBeats((prev) => (prev.includes(safeIdx) ? prev : [...prev, safeIdx]));
  }, [prefersReduced]);

  // Mount fade + body scroll lock + reset state
  useEffect(() => {
    if (!open) {
      setEntered(false);
      setAutoPlay(false);
      return;
    }
    setActiveBeat(0);
    setSeenBeats([0]);
    setTypedCount(prefersReduced ? INTRO_TEXT.length : 0);
    setAutoPlay(false);

    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;

    const raf = window.requestAnimationFrame(() => setEntered(true));
    document.body.style.overflow = 'hidden';
    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = '';
    };
  }, [open, prefersReduced]);

  // Typing animation on Beat 0
  useEffect(() => {
    if (!open || prefersReduced) return;
    if (typedCount >= INTRO_TEXT.length) return;
    const ch = INTRO_TEXT[typedCount] ?? '';
    const delay = ch === ',' || ch === '?' ? 160 : ch === ' ' ? 42 : 28 + Math.random() * 24;
    const id = window.setTimeout(() => setTypedCount((n) => n + 1), delay);
    return () => window.clearTimeout(id);
  }, [open, typedCount, prefersReduced]);

  // IntersectionObserver tracking active & revealed decks while smoothly scrolling
  useEffect(() => {
    if (!open || !scrollerRef.current) return;
    const root = scrollerRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.beatIndex;
          const idx = Number(raw);
          if (!Number.isInteger(idx)) continue;
          if (entry.isIntersecting && entry.intersectionRatio > 0.25) {
            setSeenBeats((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
          }
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            bestRatio = entry.intersectionRatio;
            bestIdx = idx;
          }
        }
        if (bestIdx >= 0) {
          setActiveBeat(bestIdx);
        }
      },
      { root, threshold: [0.25, 0.45, 0.65, 0.85] }
    );

    for (const el of beatRefs.current) {
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [open]);

  // Optional auto-play gliding down like a film
  useEffect(() => {
    if (!open || !autoPlay) return;
    if (activeBeat >= BEAT_COUNT - 1) {
      setAutoPlay(false);
      return;
    }
    const waitMs =
      activeBeat === 0 ? 4400 : activeBeat === 3 ? 5200 : activeBeat === 5 ? 4600 : 3800;
    const id = window.setTimeout(() => scrollToBeat(activeBeat + 1), waitMs);
    return () => window.clearTimeout(id);
  }, [open, autoPlay, activeBeat, scrollToBeat]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        setAutoPlay(false);
        scrollToBeat(activeBeat + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setAutoPlay(false);
        scrollToBeat(activeBeat - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, activeBeat, onClose, scrollToBeat]);

  if (!open) return null;

  const hasSeen = (idx: number) => prefersReduced || seenBeats.includes(idx);
  const typedText = INTRO_TEXT.slice(0, typedCount);
  const isTypingDone = typedCount >= INTRO_TEXT.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive journey message"
      data-testid="journey-presentation"
      style={{
        opacity: entered ? 1 : 0,
        transition: 'opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="fixed inset-0 z-50 bg-[#030305] text-white overflow-hidden"
    >
      {/* Persistent 60fps morphing neural light field */}
      <JourneyBackdropCanvas activeBeat={activeBeat} />

      {/* Ultra-minimal close button (zero logos or headers) */}
      <button
        type="button"
        onClick={onClose}
        data-testid="journey-close-btn"
        aria-label="Close"
        className="fixed top-5 right-5 sm:top-7 sm:right-7 z-40 w-10 h-10 rounded-full border border-white/15 bg-black/45 hover:bg-white/15 backdrop-blur-md flex items-center justify-center text-white/75 hover:text-white cursor-pointer transition-colors"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Razor-thin minimal vertical progress rail on right edge */}
      <nav
        aria-label="Story progress"
        className="hidden sm:flex fixed right-7 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-2.5"
      >
        {Array.from({ length: BEAT_COUNT }).map((_, i) => {
          const isOn = activeBeat === i;
          const color =
            i === 1
              ? '#38BDF8'
              : i === 2
              ? '#EF4444'
              : i === 3
              ? '#F43F5E'
              : i === 5
              ? '#10B981'
              : '#FFFFFF';
          return (
            <button
              key={i}
              type="button"
              onClick={() => {
                setAutoPlay(false);
                scrollToBeat(i);
              }}
              aria-label={`Go to section ${i + 1}`}
              style={{
                height: isOn ? 28 : 8,
                backgroundColor: isOn ? color : 'rgba(255,255,255,0.22)',
                boxShadow: isOn ? `0 0 12px ${color}` : 'none',
                transition: 'height 340ms cubic-bezier(0.22, 1, 0.36, 1), background-color 280ms ease',
              }}
              className="w-[3px] rounded-full cursor-pointer"
            />
          );
        })}
      </nav>

      {/* Subtle bottom-right Auto/Next pill */}
      <div className="fixed bottom-5 right-5 sm:bottom-7 sm:right-7 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAutoPlay((v) => !v)}
          data-testid="journey-autoplay-btn"
          aria-label={autoPlay ? 'Pause auto-scroll' : 'Auto-play story'}
          className="min-h-[38px] px-3.5 rounded-full border border-white/15 bg-black/50 hover:bg-white/12 backdrop-blur-md text-[12px] font-medium text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          <span>{autoPlay ? 'Pause' : 'Play'}</span>
        </button>

        {activeBeat < BEAT_COUNT - 1 && (
          <button
            type="button"
            onClick={() => {
              setAutoPlay(false);
              scrollToBeat(activeBeat + 1);
            }}
            data-testid="journey-next-btn"
            aria-label="Next section"
            className="w-[38px] h-[38px] rounded-full bg-white hover:bg-zinc-200 text-[#050505] flex items-center justify-center cursor-pointer active:scale-[0.94] transition-all shadow-[0_0_24px_rgba(255,255,255,0.22)]"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Single continuous scrollable page of smooth sliding decks */}
      <div
        ref={scrollerRef}
        data-testid="journey-scroller"
        className="relative z-10 h-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory"
      >
        {/* BEAT 0: Typing Animation + Glowing Background & Font */}
        <section
          ref={(el) => {
            beatRefs.current[0] = el;
          }}
          data-beat-index={0}
          data-testid="journey-beat-0"
          className="relative min-h-[100dvh] snap-center flex flex-col items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className="max-w-4xl mx-auto">
            <h1 className="aaa-glow-font text-[34px] sm:text-[54px] lg:text-[66px] font-semibold tracking-[-0.038em] leading-[1.12] [text-wrap:balance] min-h-[2.4em]">
              <span>{typedText}</span>
              <span
                aria-hidden="true"
                className={`aaa-typing-cursor ${isTypingDone ? 'is-idle' : ''}`}
              />
            </h1>
          </div>

          <button
            type="button"
            onClick={() => scrollToBeat(1)}
            aria-label="Scroll down"
            style={{ opacity: isTypingDone ? 0.65 : 0 }}
            className="absolute bottom-10 left-1/2 -translate-x-1/2 text-white/60 hover:text-white transition-opacity duration-700 cursor-pointer aaa-scroll-cue"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        </section>

        {/* BEAT 1: Neuroscience Highlight */}
        <section
          ref={(el) => {
            beatRefs.current[1] = el;
          }}
          data-beat-index={1}
          data-testid="journey-beat-1"
          className="relative min-h-[100dvh] snap-center flex items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-5xl mx-auto aaa-deck ${hasSeen(1) ? 'is-in' : ''}`}>
            <h2 className="text-[32px] sm:text-[52px] lg:text-[64px] font-medium tracking-[-0.035em] leading-[1.16] text-white/90 [text-wrap:balance]">
              <span className="block aaa-word-slide" style={{ transitionDelay: '40ms' }}>
                Unlike other fancy websites,
              </span>
              <span className="block mt-3 sm:mt-4 aaa-word-slide" style={{ transitionDelay: '180ms' }}>
                we believe in{' '}
                <span className="aaa-neuro-highlight" data-testid="highlight-neuroscience">
                  neuroscience
                </span>
                <span className="text-white">.</span>
              </span>
            </h2>
          </div>
        </section>

        {/* BEAT 2: Volumetric Floating Cloud Widget with Red Text (15 December) */}
        <section
          ref={(el) => {
            beatRefs.current[2] = el;
          }}
          data-beat-index={2}
          data-testid="journey-beat-2"
          className="relative min-h-[100dvh] snap-center flex items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-4xl mx-auto aaa-deck ${hasSeen(2) ? 'is-in' : ''}`}>
            <div className="aaa-cloud-float relative inline-block">
              {/* Soft outer red mist glow behind the cloud */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-10 sm:-inset-16 rounded-full opacity-75"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 58% at 50% 50%, rgba(239, 68, 68, 0.28), transparent 72%)',
                }}
              />

              {/* Sculpted seamless billowing cloud widget */}
              <div
                data-testid="cloud-december-widget"
                className="aaa-cloud-widget relative px-14 pt-20 pb-16 sm:px-28 sm:pt-32 sm:pb-24"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 920 460"
                  preserveAspectRatio="none"
                  className="aaa-cloud-svg pointer-events-none absolute inset-0 w-full h-full overflow-visible z-0"
                >
                  <defs>
                    <linearGradient id="aaaCloudFill" x1="50%" y1="0%" x2="50%" y2="100%">
                      <stop offset="0%" stopColor="#2a1018" />
                      <stop offset="48%" stopColor="#17080d" />
                      <stop offset="100%" stopColor="#0d0407" />
                    </linearGradient>
                    <radialGradient id="aaaCloudCoreGlow" cx="50%" cy="62%" r="48%">
                      <stop offset="0%" stopColor="rgba(239, 68, 68, 0.24)" />
                      <stop offset="55%" stopColor="rgba(185, 28, 28, 0.08)" />
                      <stop offset="100%" stopColor="rgba(185, 28, 28, 0)" />
                    </radialGradient>
                    <linearGradient id="aaaCloudStroke" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="rgba(252, 165, 165, 0.46)" />
                      <stop offset="50%" stopColor="rgba(248, 113, 113, 0.30)" />
                      <stop offset="100%" stopColor="rgba(220, 38, 38, 0.22)" />
                    </linearGradient>
                    <clipPath id="aaaCloudClip">
                      <path d="M 156 366 C 66 364, 28 286, 66 218 C 90 174, 138 154, 184 162 C 182 98, 230 56, 294 58 C 326 60, 352 74, 372 94 C 398 34, 452 14, 512 22 C 566 30, 610 68, 624 118 C 668 92, 728 98, 762 140 C 780 162, 786 186, 782 206 C 850 212, 892 264, 874 318 C 860 358, 816 376, 760 370 C 718 410, 646 420, 582 396 C 528 438, 434 446, 368 410 C 302 426, 214 412, 156 366 Z" />
                    </clipPath>
                  </defs>
                  {/* Unified seamless cloud body */}
                  <path
                    d="M 156 366 C 66 364, 28 286, 66 218 C 90 174, 138 154, 184 162 C 182 98, 230 56, 294 58 C 326 60, 352 74, 372 94 C 398 34, 452 14, 512 22 C 566 30, 610 68, 624 118 C 668 92, 728 98, 762 140 C 780 162, 786 186, 782 206 C 850 212, 892 264, 874 318 C 860 358, 816 376, 760 370 C 718 410, 646 420, 582 396 C 528 438, 434 446, 368 410 C 302 426, 214 412, 156 366 Z"
                    fill="url(#aaaCloudFill)"
                    stroke="url(#aaaCloudStroke)"
                    strokeWidth="1.25"
                    vectorEffect="non-scaling-stroke"
                  />
                  {/* Soft volumetric crimson glow clipped inside the unified silhouette */}
                  <rect
                    x="0"
                    y="0"
                    width="920"
                    height="460"
                    fill="url(#aaaCloudCoreGlow)"
                    clipPath="url(#aaaCloudClip)"
                  />
                </svg>

                <h2 className="relative z-10 aaa-cloud-red-text max-w-[18ch] mx-auto text-[21px] sm:text-[34px] lg:text-[40px] font-semibold tracking-[-0.03em] leading-[1.24] [text-wrap:balance]">
                  Do you wonder why every New Year resolution ends on{' '}
                  <span className="aaa-date-pulse whitespace-nowrap">15 December</span>?
                </h2>
              </div>
            </div>
          </div>
        </section>

        {/* BEAT 3: Not lazy — 100kg first day of gym — break & motivation ends */}
        <section
          ref={(el) => {
            beatRefs.current[3] = el;
          }}
          data-beat-index={3}
          data-testid="journey-beat-3"
          className="relative min-h-[100dvh] snap-center flex items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-4xl mx-auto space-y-8 sm:space-y-10 aaa-deck ${hasSeen(3) ? 'is-in' : ''}`}>
            <p className="text-[26px] sm:text-[38px] lg:text-[44px] font-semibold tracking-[-0.03em] text-white aaa-word-slide" style={{ transitionDelay: '60ms' }}>
              It&apos;s not because you are lazy.
            </p>

            <div className="space-y-5 aaa-word-slide" style={{ transitionDelay: '220ms' }}>
              <p className="text-[21px] sm:text-[30px] lg:text-[34px] font-normal tracking-[-0.02em] text-white/80 leading-[1.35] [text-wrap:balance]">
                You are trying to change everything in one day, which is like doing{' '}
                <span className={`aaa-kg-slam ${hasSeen(3) ? 'is-slammed' : ''}`}>100kg</span> on
                your first day of gym.
              </p>

              {/* Minimal abstract overload bar slamming to 100% */}
              <div className="mx-auto max-w-xs h-[4px] rounded-full bg-white/10 overflow-hidden">
                <div className={`aaa-overload-fill ${hasSeen(3) ? 'is-filled' : ''}`} />
              </div>
            </div>

            <p className="text-[22px] sm:text-[32px] lg:text-[38px] font-medium tracking-[-0.028em] text-white/75 leading-[1.3] aaa-word-slide" style={{ transitionDelay: '480ms' }}>
              You will likely{' '}
              <span className={`aaa-break-word ${hasSeen(3) ? 'is-broken' : ''}`}>break</span> and
              the motivation will{' '}
              <span className="text-white/45 italic">end quickly.</span>
            </p>
          </div>
        </section>

        {/* BEAT 4: We offer the solution. (Bold, Strong, Pure Spotlight) */}
        <section
          ref={(el) => {
            beatRefs.current[4] = el;
          }}
          data-beat-index={4}
          data-testid="journey-beat-4"
          className="relative min-h-[100dvh] snap-center flex items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-5xl mx-auto w-full flex flex-col items-center gap-7 sm:gap-9 aaa-deck ${hasSeen(4) ? 'is-in' : ''}`}>
            <span
              aria-hidden="true"
              className={`aaa-laser-rule ${hasSeen(4) ? 'is-drawn' : ''}`}
            />

            <h2
              data-testid="highlight-solution"
              className={`aaa-solution-title text-[46px] sm:text-[74px] lg:text-[94px] font-extrabold tracking-[-0.048em] leading-[1.0] [text-wrap:balance] ${
                hasSeen(4) ? 'is-lit' : ''
              }`}
            >
              We offer the solution.
            </h2>

            <span
              aria-hidden="true"
              className={`aaa-laser-rule ${hasSeen(4) ? 'is-drawn' : ''}`}
              style={{ transitionDelay: '180ms' }}
            />
          </div>
        </section>

        {/* BEAT 5: Guided step-by-step roadmap (Trust Emerald Green & Sapphire Blue) */}
        <section
          ref={(el) => {
            beatRefs.current[5] = el;
          }}
          data-beat-index={5}
          data-testid="journey-beat-5"
          className="relative min-h-[100dvh] snap-center flex items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-5xl mx-auto w-full space-y-12 sm:space-y-14 aaa-deck ${hasSeen(5) ? 'is-in' : ''}`}>
            <h2 className="text-[28px] sm:text-[46px] lg:text-[58px] font-semibold tracking-[-0.032em] leading-[1.2] text-white/92 [text-wrap:balance]">
              After long research, we built a{' '}
              <span className="aaa-trust-highlight" data-testid="highlight-roadmap">
                guided step by step roadmap
              </span>{' '}
              for you.
            </h2>

            {/* Pure minimal abstract glowing trust trajectory (zero icons/logos/text clutter) */}
            <div className="mx-auto w-full max-w-2xl px-2" aria-hidden="true">
              <svg viewBox="0 0 600 68" className="w-full h-auto overflow-visible">
                <defs>
                  <linearGradient id="trustLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="52%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                  <filter id="trustGlow" x="-10%" y="-80%" width="120%" height="260%">
                    <feGaussianBlur stdDeviation="4" result="b" />
                    <feMerge>
                      <feMergeNode in="b" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                {/* Faint guide track */}
                <path
                  d="M 24 54 C 130 54, 155 40, 210 38 C 280 35, 315 22, 390 20 C 460 18, 500 10, 576 10"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Animated glowing progress draw */}
                <path
                  d="M 24 54 C 130 54, 155 40, 210 38 C 280 35, 315 22, 390 20 C 460 18, 500 10, 576 10"
                  fill="none"
                  stroke="url(#trustLineGrad)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  filter="url(#trustGlow)"
                  className={`aaa-roadmap-stroke ${hasSeen(5) ? 'is-drawn' : ''}`}
                />
                {/* 4 pure luminous step nodes */}
                {[
                  { cx: 24, cy: 54, c: '#10B981', delay: '120ms' },
                  { cx: 210, cy: 38, c: '#06B6D4', delay: '480ms' },
                  { cx: 390, cy: 20, c: '#0EA5E9', delay: '840ms' },
                  { cx: 576, cy: 10, c: '#3B82F6', delay: '1180ms' },
                ].map((pt, i) => (
                  <g
                    key={i}
                    style={{
                      opacity: hasSeen(5) ? 1 : 0,
                      transformOrigin: `${pt.cx}px ${pt.cy}px`,
                      transform: hasSeen(5) ? 'scale(1)' : 'scale(0.2)',
                      transition: `opacity 400ms ease ${pt.delay}, transform 500ms cubic-bezier(0.16, 1, 0.3, 1) ${pt.delay}`,
                    }}
                  >
                    <circle cx={pt.cx} cy={pt.cy} r="10" fill={pt.c} opacity="0.24" />
                    <circle cx={pt.cx} cy={pt.cy} r="5" fill="#FFFFFF" stroke={pt.c} strokeWidth="2.5" />
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </section>

        {/* BEAT 6: Finale — Let's start this journey together. */}
        <section
          ref={(el) => {
            beatRefs.current[6] = el;
          }}
          data-beat-index={6}
          data-testid="journey-beat-6"
          className="relative min-h-[100dvh] snap-center flex flex-col items-center justify-center px-6 sm:px-12 text-center"
        >
          <div className={`max-w-4xl mx-auto space-y-10 aaa-deck ${hasSeen(6) ? 'is-in' : ''}`}>
            <h2 className="aaa-finale-text text-[40px] sm:text-[64px] lg:text-[78px] font-semibold tracking-[-0.042em] leading-[1.06] [text-wrap:balance]">
              Let&apos;s start this journey together.
            </h2>

            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={onFinishAuth}
                data-testid="journey-begin-btn"
                className="btn-shimmer min-h-[54px] px-8 rounded-full bg-white hover:bg-zinc-200 text-[#050505] text-[15px] font-semibold inline-flex items-center gap-2.5 cursor-pointer active:scale-[0.96] transition-all shadow-[0_0_40px_rgba(255,255,255,0.30)]"
              >
                Begin now
                <ArrowRight className="w-4.5 h-4.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onFinishGuest}
                className="min-h-[54px] px-6 rounded-full border border-white/20 bg-white/[0.05] hover:bg-white/12 text-white/90 text-[14px] font-medium cursor-pointer active:scale-[0.96] transition-all"
              >
                Preview as guest
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
