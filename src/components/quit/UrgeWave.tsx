import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX, X } from 'lucide-react';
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
  onClose: () => void;
}

const TOTAL = 180;
const BREATH_IN = 4;
const BREATH_OUT = 6;

/** How strong the urge is over time: up fast, a peak after about a third, then a long way down. */
export const waveLevel = (t: number): number => Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t)), 0.62)), 1.25);

const CUES: Array<{ from: number; text: string }> = [
  { from: 0, text: 'It is rising. You do not have to do anything about it.' },
  { from: 22, text: 'Where do you feel it? Chest, hands, stomach? Just look.' },
  { from: 46, text: 'This is close to the top. It cannot keep climbing.' },
  { from: 72, text: 'Loosen your jaw. Drop your shoulders.' },
  { from: 96, text: 'It has turned. Feel it lose some weight.' },
  { from: 124, text: 'You are still here, and you did not act on it.' },
  { from: 152, text: 'The water is getting quiet.' },
];

/**
 * "Ride the wave": three minutes that show an urge rising, peaking and falling, with slow breathing.
 * The water height follows the same curve as the text, so the picture is the lesson.
 */
export function UrgeWave({ plan, voiceNotes = [], userId = null, practice = false, onPassed, onSlip, onClose }: UrgeWaveProps) {
  useBarColor('#0a1030');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const soundRef = useRef<WaveSound | null>(null);
  const elapsedRef = useRef(0);
  const [seconds, setSeconds] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const [phase, setPhase] = useState<'ride' | 'passed'>('ride');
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
          // A second, shifted wave sharpens the crests
          return base - amp * (Math.sin(a + drift) + 0.34 * Math.sin(a * 2 + drift * 2 + 0.6) + 0.18 * Math.sin(a * 0.47 - drift * 0.7));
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
      // A closed tab or locked phone must not finish the wave for you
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
      className="wave-overlay always-dark"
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
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 gap-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">
          <h2 id="wave-title" className="sky-title text-[44px] sm:text-[64px] rise-in">
            It passed.
          </h2>
          <p className="text-[17px] leading-relaxed text-white/90 max-w-sm rise-in" style={{ animationDelay: '120ms' }}>
            {practice
              ? 'That is what an urge does, every time. Now you know the shape of it.'
              : 'You felt it and did not act on it. The next one will know you a little better.'}
          </p>
          <button type="button" onClick={onClose} className="sky-btn mt-3 px-10 rise-in" style={{ animationDelay: '240ms' }}>
            Done
          </button>
        </div>
      ) : (
        <>
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-7 px-6 text-center">
            <div className={`breath-orb ${breathingIn ? 'is-in' : 'is-out'}`} aria-hidden="true">
              <span>{breathingIn ? 'Breathe in' : 'Breathe out'}</span>
            </div>
            <h2 id="wave-title" className="sr-only">
              Ride the wave. Breathe in for 4 seconds, out for 6 seconds.
            </h2>
            <p key={cue.from} aria-live="polite" className="wave-cue text-[19px] sm:text-[22px] leading-snug font-medium text-white max-w-[21rem] sm:max-w-md">
              {cue.text}
            </p>
          </div>

          <div className="relative z-10 px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] mx-auto w-full max-w-md space-y-3">
            <PastSelfCard
              dayOneVoice={dayOneVoice}
              letter={letterFromPast}
              userId={userId}
              compact
            />
            {(plan?.swap || plan?.why) && (
              <p className="text-center text-[14.5px] text-white/90">
                {plan.swap ? `Your swap: ${plan.swap}` : `Your reason: ${plan.why}`}
              </p>
            )}
            <button type="button" onClick={pass} className="sky-btn w-full">
              It passed
            </button>
            {onSlip && !practice && (
              <button type="button" onClick={onSlip} className="w-full min-h-[44px] text-[14.5px] text-white/85 hover:text-white cursor-pointer">
                I slipped
              </button>
            )}
          </div>
        </>
      )}
    </div>,
    document.body
  );
}
