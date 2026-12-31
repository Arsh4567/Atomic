import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Waves } from 'lucide-react';
import { useBarColor } from '../../hooks/useBarColor';
import { buildRoadmap, QUIT_LENGTH_DAYS, QUIT_STAGES, QUIT_STEP_COUNT } from '../../data/quitRoadmap';
import { getQuitTarget, QUIT_TARGETS } from '../../data/quitTargets';
import { lightForCleanDays, stageForDay } from '../../engine/quitEngine';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { QuitTargetId } from '../../types';
import { BrandMark } from '../habitVisuals';
import { HelpLines } from '../quit/HelpLines';
import { QUIT_ICONS } from '../quit/quitIcons';
import { UrgeWave } from '../quit/UrgeWave';
import { LampRoad } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { ScrollReveal } from '../ui/ScrollReveal';
import { SlipCompare } from './SlipCompare';
import { WaveCurve } from './WaveCurve';

interface LandingViewProps {
  onOpenAuth: () => void;
  onStart: (target: QuitTargetId | null) => void;
}

const WORDS = QUIT_TARGETS.filter((t) => t.id !== 'custom');
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Clear of the headline: in the right margin on wide screens, above the second line on phones */
const WIDE_MOON = [0.95, 0.83] as const;
const PHONE_MOON = [0.88, 0.872] as const;

/** The page is the product in one scroll: it starts at midnight and ends in the morning. */
export function LandingView({ onOpenAuth, onStart }: LandingViewProps) {
  useBarColor('#070b1c');
  const reduced = usePrefersReducedMotion();
  const [picked, setPicked] = useState<QuitTargetId | null>(null);
  const [wordIndex, setWordIndex] = useState(0);
  const [day, setDay] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [waveOpen, setWaveOpen] = useState(false);
  const lightRef = useRef(0);
  const [moon] = useState(() => (window.innerWidth >= 1024 ? WIDE_MOON : PHONE_MOON));
  const roadRef = useRef<HTMLElement | null>(null);

  const shownTarget = picked ? getQuitTarget(picked) : WORDS[wordIndex];
  const steps = useMemo(() => buildRoadmap(getQuitTarget(picked ?? 'scrolling')), [picked]);
  const stage = stageForDay(day);
  const stageSteps = steps.filter((s) => s.stage === stage.id).slice(0, 4);

  useEffect(() => {
    if (picked || reduced) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && window.scrollY < window.innerHeight) setWordIndex((i) => (i + 1) % WORDS.length);
    }, 2300);
    return () => window.clearInterval(timer);
  }, [picked, reduced]);

  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const road = roadRef.current;
      if (!road) return;
      const vh = window.innerHeight;
      const box = road.getBoundingClientRect();
      const along = clamp01(-box.top / Math.max(1, box.height - vh));
      const rest = document.documentElement.scrollHeight - vh - (window.scrollY + box.bottom - vh);
      const after = clamp01((vh - box.bottom) / Math.max(1, rest));
      const nextDay = Math.round(along * QUIT_LENGTH_DAYS);
      lightRef.current = lightForCleanDays(along * QUIT_LENGTH_DAYS) * 0.74 + after * 0.26;
      setDay(nextDay);
      setScrolled(window.scrollY > 24);
    };
    const onScroll = () => {
      if (raf === 0) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const closeWave = useCallback(() => setWaveOpen(false), []);
  const noop = useCallback(() => undefined, []);

  return (
    <div className="landing" data-testid="landing">
      <div className="fixed inset-0" aria-hidden="true">
        <SkyScene light={0} lightRef={lightRef} moon={moon} parallax />
        <LampRoad lit={day} staged={false} showNext={day < QUIT_LENGTH_DAYS} />
      </div>

      <header className={`landing-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <BrandMark size={26} />
            <span className="text-[17px] font-semibold tracking-[-0.02em]">EloHabit</span>
          </span>
          <button type="button" data-testid="landing-signin-btn" onClick={onOpenAuth} className="sky-btn-ghost !min-h-[44px] px-5">
            Sign in
          </button>
        </div>
      </header>

      <main className="relative z-10">
        <section className="landing-hero" aria-labelledby="landing-title">
          <h1 id="landing-title" className="landing-title">
            <span className="sr-only">Quit any addiction with a step by step roadmap</span>
            <span aria-hidden="true" className="block rise-in">
              I want to quit
            </span>
            <span aria-hidden="true" className="landing-word">
              <span key={shownTarget.id} className="landing-word-in text-[#ffd68a]">
                {shownTarget.id === 'custom' ? 'this' : shownTarget.name}
              </span>
            </span>
          </h1>
          <p className="landing-lead rise-in" style={{ animationDelay: '160ms' }}>
            Get a road of <strong className="text-[#ffd68a] font-bold">{QUIT_STEP_COUNT} small steps</strong>, from the urge you feel tonight to your <strong className="text-white font-bold">90th clean day</strong>.
          </p>
          <div className="rise-in flex flex-wrap items-center gap-x-5 gap-y-3" style={{ animationDelay: '280ms' }}>
            <button type="button" data-testid="start-journey-btn" onClick={() => onStart(picked)} className="sky-btn px-8">
              Build my road
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-[14.5px] text-white/90">Free. No account needed.</span>
          </div>
          <div className="landing-chips rise-in" style={{ animationDelay: '400ms' }} role="group" aria-label="Pick what you want to quit">
            {QUIT_TARGETS.map((t) => {
              const Icon = QUIT_ICONS[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={picked === t.id}
                  onClick={() => setPicked((p) => (p === t.id ? null : t.id))}
                  className={`sky-chip ${picked === t.id ? 'is-on' : ''}`}
                >
                  <Icon className="w-[17px] h-[17px]" strokeWidth={1.9} aria-hidden="true" />
                  {t.short}
                </button>
              );
            })}
          </div>
          <span className="landing-cue" aria-hidden="true">
            <ArrowDown className="w-5 h-5" />
          </span>
        </section>

        <section ref={roadRef} className="landing-road" aria-labelledby="road-heading">
          <div className="landing-road-pin">
            <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
              <h2 id="road-heading" className="sr-only">
                The road in five stages
              </h2>
              <div className="grid grid-cols-5 gap-1.5 max-w-md" aria-hidden="true">
                {QUIT_STAGES.map((s, i) => {
                  const end = QUIT_STAGES[i + 1]?.from ?? QUIT_LENGTH_DAYS + 1;
                  const fill = s.id === 'midnight' ? (day > 0 ? 1 : 0) : clamp01((day - s.from + 1) / (end - s.from));
                  return (
                    <span key={s.id} className="h-1 rounded-full bg-white/25 overflow-hidden">
                      <span className="block h-full rounded-full bg-[#ffd68a] origin-left" style={{ transform: `scaleX(${fill})` }} />
                    </span>
                  );
                })}
              </div>
              <div className="mt-5 sm:mt-8 grid lg:grid-cols-[1fr_minmax(0,430px)] gap-x-16 gap-y-4 items-start" aria-hidden="true">
                <div>
                  <p className="sky-number text-[clamp(88px,24vw,210px)]">{day}</p>
                  <div key={stage.id} className="stage-in">
                    <p className="sky-title text-[32px] sm:text-[52px]">{stage.name}</p>
                    <p className="text-[16px] sm:text-[18px] text-white/95 mt-1.5 max-w-md">
                      {stage.span}. {stage.text}
                    </p>
                  </div>
                </div>
                <ul key={`steps-${stage.id}`} className="landing-steps">
                  {stageSteps.map((s, i) => (
                    <li key={s.id} className="stage-in" style={{ animationDelay: `${80 + i * 70}ms` }}>
                      <span className="font-semibold">{s.title}</span>
                      <span className="text-white/85 tabular-nums whitespace-nowrap">{s.minutes} min</span>
                    </li>
                  ))}
                </ul>
              </div>
              {/* The same content as plain text for screen readers */}
              <ol className="sr-only">
                {QUIT_STAGES.map((s) => (
                  <li key={s.id}>
                    {s.name}, {s.span}. {s.text}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="landing-section" aria-labelledby="wave-heading">
          <ScrollReveal>
            <div className="landing-panel grid lg:grid-cols-2 gap-8 lg:gap-14 items-center">
              <div className="space-y-4">
                <h2 id="wave-heading" className="sky-title text-[34px] sm:text-[48px]">
                  An urge is a <span className="text-[#a5b4fc]">wave</span>. You can let it <span className="text-[#ffd68a]">pass</span>.
                </h2>
                <p className="text-[17px] leading-relaxed text-white/95">
                  It rises, it peaks, and it falls, even when you do nothing. When one comes, open <strong className="text-[#a5b4fc] font-bold">Neuron</strong> and ride it: <strong className="text-white font-semibold">three minutes</strong>, slow breathing, one line at a time.
                </p>
                <button type="button" onClick={() => setWaveOpen(true)} className="sky-btn px-7" data-testid="try-wave">
                  <Waves className="w-5 h-5" aria-hidden="true" />
                  Try one now
                </button>
              </div>
              <WaveCurve />
            </div>
          </ScrollReveal>
        </section>

        <section className="landing-section" aria-labelledby="slip-heading">
          <ScrollReveal>
            <div className="landing-panel space-y-7">
              <div className="space-y-4 max-w-2xl">
                <h2 id="slip-heading" className="sky-title text-[34px] sm:text-[48px]">
                  A slip is <span className="text-[#ffd68a]">one day</span>. <span className="text-[#fda4af]">Not the end.</span>
                </h2>
                <p className="text-[17px] leading-relaxed text-white/95">
                  A streak counter goes back to zero and tells you that nothing counted. Here, <strong className="text-[#ffd68a] font-bold">every clean day keeps its lamp</strong>. You note what set the slip off, change one thing, and walk on.
                </p>
              </div>
              <SlipCompare />
            </div>
          </ScrollReveal>
        </section>

        <section className="landing-section landing-end" aria-labelledby="end-heading">
          <ScrollReveal>
            <div className="landing-panel is-day space-y-6">
              <h2 id="end-heading" className="sky-title text-[42px] sm:text-[72px]">
                It gets <span className="text-[#b45309]">light</span>.
              </h2>
              <p className="text-[18px] leading-relaxed max-w-xl">
                Everything here is free for your <strong className="font-bold text-[#9a3412]">2027 comeback</strong>: the interactive night-lamp quit road &amp; neuroscience lab in <strong className="font-bold text-[#111629]">Neuron</strong>, your <strong className="font-bold text-[#111629]">Manifestation</strong> voice capsule, the <strong className="font-bold text-[#111629]">Focus Chamber</strong>, and your <strong className="font-bold text-[#111629]">AI Comeback Coach</strong>.
              </p>
              <div className="flex flex-wrap gap-3">
                <button type="button" data-testid="auth-guest-btn" onClick={() => onStart(picked)} className="sky-btn is-dark px-8">
                  Take the first step
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={onOpenAuth} className="min-h-[52px] px-5 text-[15.5px] font-semibold underline underline-offset-4 decoration-current/40 hover:decoration-current cursor-pointer">
                  Sign in to back it up
                </button>
              </div>
              <div className="pt-6 border-t border-current/15 space-y-3">
                <h3 className="text-[19px] font-semibold">Need a person right now?</h3>
                <HelpLines onSky />
                <p className="text-[14px] leading-relaxed max-w-2xl">
                  EloHabit is self-help for students, not medical care. If you drink heavily or use pills or other drugs, talk to a doctor before you stop, because stopping suddenly can be dangerous. If you are in danger, call your local emergency number.
                </p>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      {waveOpen && <UrgeWave plan={null} practice onPassed={noop} onClose={closeWave} />}
    </div>
  );
}
