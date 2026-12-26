import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Flame,
  Pause,
  Play,
  Repeat2,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';

interface SlideSpec {
  id: string;
  indexLabel: string;
  tag: string;
  title: string;
  subtitle: string;
  accent: string;
  glow: string;
  soft: string;
  aura: string;
  icon: typeof Flame;
}

const SLIDES: SlideSpec[] = [
  {
    id: 'comeback',
    indexLabel: '01',
    tag: '2027 Comeback',
    title: 'Make the biggest comeback in 2027.',
    subtitle: 'One year of daily proof beats a decade of plans.',
    accent: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.45)',
    soft: 'rgba(34, 211, 238, 0.14)',
    aura: 'rgba(34, 211, 238, 0.16)',
    icon: Flame,
  },
  {
    id: 'trap',
    indexLabel: '02',
    tag: 'The 10-Day Trap',
    title: 'Why people quit after 10 days.',
    subtitle: 'Motivation fades. Friction stays.',
    accent: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.45)',
    soft: 'rgba(168, 85, 247, 0.14)',
    aura: 'rgba(168, 85, 247, 0.16)',
    icon: ShieldCheck,
  },
  {
    id: 'roadmap',
    indexLabel: '03',
    tag: 'Roadmap',
    title: 'Roadmap to success.',
    subtitle: 'You fall to the level of your systems.',
    accent: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.45)',
    soft: 'rgba(245, 158, 11, 0.14)',
    aura: 'rgba(245, 158, 11, 0.16)',
    icon: Compass,
  },
  {
    id: 'consistency',
    indexLabel: '04',
    tag: 'Consistency',
    title: 'How to build consistency.',
    subtitle: 'Never miss twice. Show up even at 10%.',
    accent: '#10B981',
    glow: 'rgba(16, 185, 129, 0.45)',
    soft: 'rgba(16, 185, 129, 0.14)',
    aura: 'rgba(16, 185, 129, 0.16)',
    icon: Repeat2,
  },
  {
    id: 'discipline',
    indexLabel: '05',
    tag: 'Discipline',
    title: 'Learn the art of discipline.',
    subtitle: 'Choose what you want most over what you want now.',
    accent: '#F43F5E',
    glow: 'rgba(244, 63, 94, 0.45)',
    soft: 'rgba(244, 63, 94, 0.14)',
    aura: 'rgba(244, 63, 94, 0.16)',
    icon: Target,
  },
  {
    id: 'identity',
    indexLabel: '06',
    tag: 'Identity',
    title: 'You get what you repeat.',
    subtitle: 'Every day is a vote for who you become.',
    accent: '#6366F1',
    glow: 'rgba(99, 102, 241, 0.48)',
    soft: 'rgba(99, 102, 241, 0.15)',
    aura: 'rgba(99, 102, 241, 0.18)',
    icon: Sparkles,
  },
];

const AUTO_ADVANCE_MS = 4500;

interface JourneyPresentationProps {
  open: boolean;
  onClose: () => void;
  onFinishAuth: () => void;
  onFinishGuest: () => void;
}

/**
 * Full-screen keynote-style sliding card presentation.
 * Launched strictly when the user clicks "Start your journey".
 */
export function JourneyPresentation({
  open,
  onClose,
  onFinishAuth,
  onFinishGuest,
}: JourneyPresentationProps) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [entered, setEntered] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = SLIDES.length;
  const current = SLIDES[active];
  const isLast = active === count - 1;

  const goNext = useCallback(() => {
    setActive((i) => (i < count - 1 ? i + 1 : i));
  }, [count]);

  const goPrev = useCallback(() => {
    setActive((i) => (i > 0 ? i - 1 : i));
  }, []);

  // Reset cleanly on open & trigger smooth mount entrance
  useEffect(() => {
    if (!open) {
      setEntered(false);
      return;
    }
    setActive(0);
    setPaused(false);
    const id = window.requestAnimationFrame(() => setEntered(true));
    document.body.style.overflow = 'hidden';
    return () => {
      window.cancelAnimationFrame(id);
      document.body.style.overflow = '';
    };
  }, [open]);

  // Auto-advance timer (pauses on last slide or when user pauses)
  useEffect(() => {
    if (!open || paused || isLast) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const id = window.setTimeout(() => {
      setActive((i) => (i < count - 1 ? i + 1 : i));
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(id);
  }, [open, active, paused, isLast, count]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, goNext, goPrev]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Start your journey presentation"
      data-testid="journey-presentation"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const dx = endX - touchStartX.current;
        touchStartX.current = null;
        if (dx < -48) goNext();
        else if (dx > 48) goPrev();
      }}
      style={{
        opacity: entered ? 1 : 0,
        transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className="fixed inset-0 z-50 bg-[#050505] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Crossfading ambient neon aura tied to active slide */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(ellipse 60% 52% at 50% 48%, ${current.aura}, transparent 72%)`,
          transition: 'background-image 600ms ease',
        }}
      />

      {/* Top minimal chrome */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-[12px] text-white/65 num">
          <span className="font-semibold text-white">{current.indexLabel}</span>
          <span>/</span>
          <span>0{count}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume presentation' : 'Pause presentation'}
            className="w-9 h-9 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/12 flex items-center justify-center text-white/80 hover:text-white cursor-pointer transition-colors"
          >
            {paused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            data-testid="journey-close-btn"
            aria-label="Close presentation"
            className="min-h-[36px] px-3.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/12 text-[12px] font-medium text-white/80 hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Exit</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Center 3D Sliding Card Stage */}
      <div
        className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8"
        style={{ perspective: '1400px' }}
      >
        <div className="relative w-full max-w-[600px] h-[340px] sm:h-[380px] flex items-center justify-center">
          {SLIDES.map((slide, idx) => {
            const offset = idx - active;
            const abs = Math.abs(offset);
            const isCenter = offset === 0;
            const hidden = abs > 2;
            const Icon = slide.icon;

            const tx =
              offset === 0
                ? '0%'
                : offset === -1
                ? '-78%'
                : offset === 1
                ? '78%'
                : offset < 0
                ? '-135%'
                : '135%';
            const scale = isCenter ? 1 : abs === 1 ? 0.80 : 0.64;
            const rotY = offset === 0 ? 0 : offset < 0 ? 22 : -22;
            const opacity = isCenter ? 1 : abs === 1 ? 0.42 : 0;

            return (
              <article
                key={slide.id}
                data-testid={`journey-slide-${slide.id}`}
                data-active={isCenter ? 'true' : 'false'}
                onClick={() => {
                  if (!isCenter && abs <= 2) setActive(idx);
                }}
                style={{
                  transform: `translate3d(${tx}, 0, ${isCenter ? 0 : -120}px) scale(${scale}) rotateY(${rotY}deg)`,
                  opacity,
                  zIndex: isCenter ? 20 : 10 - abs,
                  pointerEvents: hidden ? 'none' : 'auto',
                  transition:
                    'transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 500ms ease',
                  borderColor: isCenter ? slide.accent : 'rgba(255, 255, 255, 0.14)',
                  backgroundImage: `radial-gradient(ellipse 95% 85% at 18% -10%, ${
                    isCenter ? slide.soft : 'rgba(255,255,255,0.03)'
                  }, rgba(10, 10, 12, 0.96) 72%)`,
                  boxShadow: isCenter
                    ? `0 0 0 1px ${slide.soft}, 0 0 60px ${slide.glow}, 0 32px 80px rgba(0, 0, 0, 0.82), inset 0 1px 0 rgba(255, 255, 255, 0.22)`
                    : '0 20px 50px rgba(0, 0, 0, 0.65)',
                }}
                className={`absolute inset-0 rounded-[28px] border p-7 sm:p-11 flex flex-col justify-between ${
                  !isCenter ? 'cursor-pointer' : ''
                }`}
              >
                {/* Top badge & icon */}
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.09em] border"
                    style={{
                      color: slide.accent,
                      borderColor: isCenter ? slide.accent : 'rgba(255,255,255,0.16)',
                      backgroundColor: slide.soft,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: slide.accent,
                        boxShadow: `0 0 10px ${slide.accent}`,
                      }}
                    />
                    {slide.tag}
                  </span>

                  <span
                    className="w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: isCenter ? `${slide.accent}66` : 'rgba(255,255,255,0.14)',
                      backgroundColor: slide.soft,
                    }}
                  >
                    <Icon
                      className="w-5 h-5"
                      style={{ color: slide.accent }}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                  </span>
                </div>

                {/* Punchy centered headline */}
                <div className="space-y-4">
                  <h2 className="text-[30px] sm:text-[42px] font-semibold tracking-[-0.035em] text-white leading-[1.06] [text-wrap:balance]">
                    {slide.title}
                  </h2>
                  <p className="text-[15px] sm:text-[17px] text-white/70 leading-relaxed max-w-[38ch]">
                    {slide.subtitle}
                  </p>
                </div>

                {/* Bottom card accent rule */}
                <div className="flex items-center justify-between gap-4">
                  <div className="h-[2px] flex-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      key={`${slide.id}-${paused ? 'p' : 'r'}-${isCenter ? 'c' : 'o'}`}
                      className={isCenter && !paused && !isLast ? 'journey-bar-fill' : ''}
                      style={{
                        height: '100%',
                        width: isCenter ? (isLast ? '100%' : undefined) : '0%',
                        backgroundColor: slide.accent,
                        boxShadow: `0 0 12px ${slide.accent}`,
                        animationDuration: `${AUTO_ADVANCE_MS}ms`,
                      }}
                    />
                  </div>
                  <span className="num text-[11px] font-medium text-white/45">
                    {slide.indexLabel}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Bottom Controls + Finale Action */}
      <footer className="relative z-20 w-full max-w-6xl mx-auto px-5 sm:px-8 pb-8 pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Progress dots */}
        <div className="flex items-center gap-2" role="tablist" aria-label="Presentation slides">
          {SLIDES.map((s, idx) => {
            const on = idx === active;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={`Slide ${idx + 1}: ${s.tag}`}
                onClick={() => setActive(idx)}
                style={{
                  width: on ? 30 : 8,
                  backgroundColor: on ? s.accent : 'rgba(255,255,255,0.22)',
                  boxShadow: on ? `0 0 12px ${s.glow}` : 'none',
                  transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1), background-color 260ms ease',
                }}
                className="h-2 rounded-full cursor-pointer"
              />
            );
          })}
        </div>

        {/* Prev / Next or Begin Day 1 */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={active === 0}
            onClick={goPrev}
            aria-label="Previous slide"
            className="w-11 h-11 rounded-full border border-white/18 bg-white/[0.05] hover:bg-white/12 flex items-center justify-center text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {!isLast ? (
            <button
              type="button"
              onClick={goNext}
              data-testid="journey-next-btn"
              className="min-h-[44px] px-5 rounded-full bg-white hover:bg-zinc-200 text-[#050505] text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-all"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onFinishGuest}
                className="min-h-[44px] px-4 rounded-full border border-white/20 bg-white/[0.06] hover:bg-white/12 text-white text-[13px] font-medium cursor-pointer transition-colors"
              >
                Preview
              </button>
              <button
                type="button"
                onClick={onFinishAuth}
                data-testid="journey-begin-btn"
                className="min-h-[44px] px-5 rounded-full bg-white hover:bg-zinc-200 text-[#050505] text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-all shadow-[0_0_28px_rgba(255,255,255,0.28)]"
              >
                Begin Day 1
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
