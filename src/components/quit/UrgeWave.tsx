import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Volume2, VolumeX, X } from 'lucide-react';
import { useBarColor } from '../../hooks/useBarColor';
import { useDialog } from '../../hooks/useDialog';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { pickDayOneVoice, pickLetterFromPast } from '../../services/manifestation';
import { WaveSound } from '../../services/waveSound';
import type { QuitPlan, VoiceNoteMeta } from '../../types';
import { triggerHaptic } from '../../utils/haptics';
import { PastSelfCard } from '../manifestation/PastSelfCard';
import { SkyScene } from '../sky/SkyScene';

interface UrgeWaveProps {
  plan: QuitPlan | null;
  voiceNotes?: VoiceNoteMeta[];
  userId?: string | null;
  /** Practice does not count as a beaten urge */
  practice?: boolean;
  /** The urge passed. Called once, when the person confirms it */
  onPassed: (seconds: number) => void;
  onSlip?: () => void;
  onGoToFocus?: () => void;
  onClose: () => void;
}

const TOTAL = 180;
const BREATH_IN = 4;
const BREATH_OUT = 6;

/** How strong the urge is over time: up fast, a peak after about a third, then a long way down. */
export const waveLevel = (t: number): number =>
  Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t)), 0.62)), 1.25);

/** 15 plain-English, science-backed cues (each <= 14 words) spanning 0s -> 180s. */
const CUES: Array<{ from: number; text: string }> = [
  { from: 0, text: 'The urge is rising. You do not need to fight or obey it.' },
  { from: 12, text: 'A craving is just a temporary wave of body signals, not a command.' },
  { from: 24, text: 'Notice where it sits in your body — chest, jaw, throat, or hands.' },
  { from: 36, text: 'Slow exhale tells your body there is no real emergency here.' },
  { from: 48, text: 'This is near the crest. No craving wave can climb forever.' },
  { from: 60, text: 'Drop your shoulders. Unclench your jaw. Let your hands rest open.' },
  { from: 72, text: 'Remember the gap: strong craving rarely matches how it feels afterward.' },
  { from: 84, text: 'Halfway through. Your calm, thinking mind is coming back online now.' },
  { from: 96, text: 'The wave has turned. Notice the edges starting to soften.' },
  { from: 108, text: 'Picture yourself 20 minutes from now, glad you stayed steady.' },
  { from: 120, text: 'Two minutes held. Every urge you ride out weakens the old pull.' },
  { from: 132, text: 'You are proving to yourself that you can feel discomfort and steer.' },
  { from: 144, text: 'Notice how much lighter the urge feels than it did a minute ago.' },
  { from: 156, text: 'The water is quieting down. Pick your next small step now.' },
  { from: 168, text: 'Almost done. You stayed in control the entire way through.' },
];

const BODY_SPOTS = ['Chest', 'Throat', 'Jaw', 'Hands', 'Stomach', 'Restless'] as const;
const FEELINGS = ['Stressed', 'Bored', 'Lonely', 'Tired', 'Anxious'] as const;

/**
 * "Ride the wave": three minutes that show an urge rising, peaking and falling, with slow breathing.
 * The water height follows the same curve as the text, so the picture is the lesson.
 */
export function UrgeWave({
  plan,
  voiceNotes = [],
  userId = null,
  practice = false,
  onPassed,
  onSlip,
  onGoToFocus,
  onClose,
}: UrgeWaveProps) {
  useBarColor('#0a1030');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const soundRef = useRef<WaveSound | null>(null);
  const elapsedRef = useRef(0);
  const [seconds, setSeconds] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const [phase, setPhase] = useState<'ride' | 'passed'>('ride');
  const [bodySpot, setBodySpot] = useState<string | null>(null);
  const [feeling, setFeeling] = useState<string | null>(null);
  const [startStrength, setStartStrength] = useState<number | null>(null);
  const [urgeStrength, setUrgeStrength] = useState(7);
  const reducedMotion = usePrefersReducedMotion();
  const dayOneVoice = pickDayOneVoice(voiceNotes);
  const letterFromPast = pickLetterFromPast(voiceNotes);
  useDialog(true, panelRef, onClose);

  const pass = useCallback(() => {
    triggerHaptic([18, 60, 28]);
    setPhase('passed');
    onPassed(Math.max(1, Math.round(elapsedRef.current)));
  }, [onPassed]);
  const passRef = useRef(pass);
  passRef.current = pass;

  useEffect(
    () => () => {
      soundRef.current?.stop();
    },
    []
  );

  // Clock and water
  useEffect(() => {
    if (phase !== 'ride') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    let raf = 0;
    let last = performance.now();
    let shownSecond = -1;

    const draw = (time: number, level: number) => {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const layers = [
        { depth: 0, color: 'rgba(108, 92, 178, 0.5)' },
        { depth: 1, color: 'rgba(52, 66, 142, 0.72)' },
        { depth: 2, color: 'rgba(20, 30, 82, 0.94)' },
      ];
      for (const { depth, color } of layers) {
        const base = h * (0.86 - 0.5 * level) + depth * h * 0.055;
        const amp = (7 + level * 26) * (1 - depth * 0.22);
        const drift = time * (0.55 + depth * 0.28);
        const len = Math.max(260, w * 0.62) * (1 - depth * 0.16);
        const y = (x: number) => {
          const a = (x / len) * Math.PI * 2;
          return (
            base -
            amp *
              (Math.sin(a + drift) +
                0.34 * Math.sin(a * 2 + drift * 2 + 0.6) +
                0.18 * Math.sin(a * 0.47 - drift * 0.7))
          );
        };
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, y(x));
        ctx.lineTo(w, h);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, base - amp, 0, h);
        fill.addColorStop(0, color);
        fill.addColorStop(1, 'rgba(8, 12, 40, 0.98)');
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.beginPath();
        for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, y(x));
        ctx.strokeStyle = `rgba(255, 214, 170, ${0.16 + level * 0.3 - depth * 0.06})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (dt < 1.5) elapsedRef.current += dt;
      const t = elapsedRef.current;
      const level = waveLevel(t / TOTAL);
      const second = Math.floor(t);
      if (!reducedMotion || second !== shownSecond) draw(reducedMotion ? 1 : t, level);
      if (second !== shownSecond) {
        shownSecond = second;
        setSeconds(second);
        soundRef.current?.setLevel(level);
      }
      if (t >= TOTAL) {
        passRef.current();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, reducedMotion]);

  const toggleSound = () => {
    if (soundOn) {
      soundRef.current?.stop();
      soundRef.current = null;
      setSoundOn(false);
      return;
    }
    const sound = new WaveSound();
    if (!sound.start()) return;
    sound.setLevel(waveLevel(elapsedRef.current / TOTAL));
    soundRef.current = sound;
    setSoundOn(true);
  };

  const handleStrengthChange = (val: number) => {
    if (startStrength === null) setStartStrength(urgeStrength);
    setUrgeStrength(val);
  };

  const cycle = seconds % (BREATH_IN + BREATH_OUT);
  const breathingIn = cycle < BREATH_IN;
  const cue = CUES.filter((c) => seconds >= c.from).pop() ?? CUES[0];
  const left = Math.max(0, TOTAL - seconds);
  const passed = phase === 'passed';

  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="wave-title"
      data-testid="urge-wave"
      className="wave-overlay always-dark overflow-y-auto"
    >
      <SkyScene light={passed ? 0.55 : 0.08 + 0.3 * (seconds / TOTAL)} horizon={0.2} />
      <canvas ref={canvasRef} aria-hidden="true" className={`wave-water ${passed ? 'is-calm' : ''}`} />

      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top)+12px)]">
        <button type="button" onClick={toggleSound} aria-pressed={soundOn} aria-label="Sea sound" className="sky-icon-btn">
          {soundOn ? <Volume2 className="w-5 h-5" aria-hidden="true" /> : <VolumeX className="w-5 h-5" aria-hidden="true" />}
        </button>
        {!passed && (
          <span className="num text-[15px] text-white/90" aria-hidden="true">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="sky-icon-btn">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {passed ? (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 gap-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/35 text-emerald-200 text-[12px] font-semibold">
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            Wave Surfed
          </span>
          <h2 id="wave-title" className="sky-title text-[40px] sm:text-[58px] rise-in">
            It passed.
          </h2>
          <p className="text-[16.5px] leading-relaxed text-white/90 max-w-sm rise-in" style={{ animationDelay: '100ms' }}>
            {practice
              ? 'That is what an urge does, every time. Now you know the shape of it.'
              : 'You felt the pull and steered past it. Lock in your next move while your head is clear.'}
          </p>
          {(feeling || bodySpot || startStrength !== null) && (
            <p className="text-[13px] text-amber-200/90 tabular-nums">
              {[
                feeling ? `Felt: ${feeling}` : null,
                bodySpot ? `In: ${bodySpot}` : null,
                startStrength !== null ? `Strength: ${startStrength} → ${urgeStrength}/10` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2 rise-in" style={{ animationDelay: '180ms' }}>
            {onGoToFocus && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToFocus();
                }}
                className="sky-btn px-7 inline-flex items-center gap-1.5"
              >
                Jump to Focus
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={onClose} className={onGoToFocus ? 'sky-btn-ghost px-7' : 'sky-btn px-10'}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-5 px-5 py-3 text-center">
            <div className={`breath-orb ${breathingIn ? 'is-in' : 'is-out'}`} aria-hidden="true">
              <span>{breathingIn ? 'Breathe in' : 'Breathe out'}</span>
            </div>
            <h2 id="wave-title" className="sr-only">
              Ride the wave. Breathe in for 4 seconds, out for 6 seconds.
            </h2>
            <p
              key={cue.from}
              aria-live="polite"
              className="wave-cue text-[18px] sm:text-[21px] leading-snug font-medium text-white max-w-[22rem] sm:max-w-md"
            >
              {cue.text}
            </p>

            {/* Quick 1-Tap Feeling + Body Spot Check (zero typing, <5s) */}
            <div className="w-full max-w-md rounded-2xl bg-black/30 backdrop-blur-md border border-white/12 p-3 space-y-2.5 text-left">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-200/85">
                  Name it in 1 tap (helps calm the pull)
                </p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="How you feel right now">
                  {FEELINGS.map((f) => {
                    const active = feeling === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFeeling(active ? null : f)}
                        className={`min-h-[34px] px-2.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-300/25 border-amber-200/70 text-amber-100'
                            : 'bg-white/5 border-white/15 text-white/80 hover:bg-white/10'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Where you feel it in your body">
                  {BODY_SPOTS.map((spot) => {
                    const active = bodySpot === spot;
                    return (
                      <button
                        key={spot}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setBodySpot(active ? null : spot)}
                        className={`min-h-[32px] px-2.5 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-400/30 border-indigo-200/70 text-indigo-100'
                            : 'bg-white/5 border-white/12 text-white/75 hover:bg-white/10'
                        }`}
                      >
                        {spot}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live 1-10 Urge Strength Slider */}
              <div className="pt-1 border-t border-white/10 space-y-1">
                <div className="flex items-center justify-between text-[12px]">
                  <label htmlFor="urge-strength-slider" className="text-white/80 font-medium">
                    Urge strength right now
                  </label>
                  <span className="num font-semibold text-amber-200">
                    {startStrength !== null && startStrength !== urgeStrength
                      ? `${startStrength} → ${urgeStrength} / 10`
                      : `${urgeStrength} / 10`}
                  </span>
                </div>
                <input
                  id="urge-strength-slider"
                  type="range"
                  min={1}
                  max={10}
                  value={urgeStrength}
                  onChange={(e) => handleStrengthChange(Number(e.target.value))}
                  aria-label="Urge strength from 1 to 10"
                  className="sky-range w-full !h-5"
                />
              </div>
            </div>
          </div>

          <div className="relative z-10 px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] mx-auto w-full max-w-md space-y-2.5">
            <PastSelfCard
              dayOneVoice={dayOneVoice}
              letter={letterFromPast}
              userId={userId}
              compact
            />
            {(plan?.swap || plan?.why) && (
              <p className="text-center text-[14px] text-white/90">
                {plan.swap ? `Your backup move: ${plan.swap}` : `Your reason: ${plan.why}`}
              </p>
            )}
            {/* Graceful Exit Hatch — immediate credit, zero guilt */}
            <button type="button" onClick={pass} className="sky-btn w-full">
              Wave Surfed — Lock In Redirect
            </button>
            {onSlip && !practice && (
              <button
                type="button"
                onClick={onSlip}
                className="w-full min-h-[44px] text-[14px] text-white/80 hover:text-white cursor-pointer"
              >
                I slipped (log a 3-day fix)
              </button>
            )}
          </div>
        </>
      )}
    </div>,
    document.body
  );
}
