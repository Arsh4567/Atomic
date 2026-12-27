import { memo, useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { rewireAudio } from '../../services/rewireAudio';

interface DopamineWave3DProps {
  reducedMotion: boolean;
}

type WaveMode = 'reality' | 'myth';

/**
 * Evaluates normalized height [-1, 1] of the dopamine curve at x in [0, 1].
 * Reality: spikes hard BEFORE the habit (Craving), then crashes BELOW baseline after!
 * Myth: what people assume (flat until reward, then steady pleasure).
 */
function sampleCurve(x: number, mode: WaveMode): number {
  if (mode === 'myth') {
    const rise = Math.exp(-Math.pow((x - 0.68) / 0.18, 2));
    return rise * 0.85;
  }
  // Reality curve: sharp anticipation peak at x=0.33, sharp drop below baseline at x=0.66
  const cravingPeak = Math.exp(-Math.pow((x - 0.33) / 0.1, 2)) * 1.05;
  const postCrash = -Math.exp(-Math.pow((x - 0.66) / 0.14, 2)) * 0.62;
  return cravingPeak + postCrash;
}

function getPhaseReadout(progress: number, mode: WaveMode): { title: string; color: string } {
  if (mode === 'myth') {
    if (progress < 0.45) return { title: 'Waiting for reward...', color: '#94a3b8' };
    return { title: 'What we THINK happens: pure pleasure', color: '#38bdf8' };
  }
  if (progress < 0.22) return { title: 'Cue spotted (phone buzz / boredom)', color: '#38bdf8' };
  if (progress < 0.48) return { title: 'DOPAMINE SPIKE: intense craving BEFORE you act', color: '#fb7185' };
  if (progress < 0.8) return { title: 'HOLLOW CRASH: below baseline right after', color: '#f59e0b' };
  return { title: 'Brain craves another hit just to feel normal', color: '#c084fc' };
}

export const DopamineWave3D = memo(function DopamineWave3D({ reducedMotion }: DopamineWave3DProps) {
  const [mode, setMode] = useState<WaveMode>('reality');
  const [pulseCount, setPulseCount] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState<{ title: string; color: string }>({
    title: 'Tap "Fire Trigger Signal" to watch your brain chemistry',
    color: '#fb7185',
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<WaveMode>(mode);
  const pulsePosRef = useRef<number>(0.33);
  const pulsingRef = useRef<boolean>(false);

  useEffect(() => {
    modeRef.current = mode;
    setPhaseLabel(getPhaseReadout(pulsePosRef.current, mode));
  }, [mode]);

  const handleFireSignal = () => {
    rewireAudio.play('dopamine');
    pulsePosRef.current = 0.02;
    pulsingRef.current = true;
    setPulseCount((c) => c + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 320;
    let height = 186;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width);
      height = Math.max(150, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    let shimmer = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      shimmer += dt * 1.8;

      if (pulsingRef.current) {
        pulsePosRef.current += dt * 0.36;
        if (pulsePosRef.current >= 1) {
          pulsePosRef.current = 0.33;
          pulsingRef.current = false;
        }
        setPhaseLabel(getPhaseReadout(pulsePosRef.current, modeRef.current));
      }

      ctx.clearRect(0, 0, width, height);

      const padX = 20;
      const baselineY = height * 0.62;
      const amp = height * 0.4;
      const plotW = width - padX * 2;
      const activeMode = modeRef.current;

      // Subtle perspective holographic grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      for (let row = 0; row < 4; row += 1) {
        const y = 24 + (row * (height - 44)) / 3;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(width - padX, y);
        ctx.stroke();
      }

      // Baseline dashed line
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.beginPath();
      ctx.moveTo(padX, baselineY);
      ctx.lineTo(width - padX, baselineY);
      ctx.stroke();
      ctx.restore();

      // Baseline text label
      ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillText('NORMAL BASELINE', padX + 2, baselineY - 6);

      // Draw 3D layered depth ribbons (back ribbon + main glowing curve)
      const layers = [
        { offsetY: 10, alpha: 0.18, width: 1.5 },
        { offsetY: 5, alpha: 0.32, width: 2 },
        { offsetY: 0, alpha: 1, width: 3 },
      ];

      const gradient = ctx.createLinearGradient(padX, 0, width - padX, 0);
      if (activeMode === 'reality') {
        gradient.addColorStop(0, '#38bdf8');
        gradient.addColorStop(0.35, '#fb7185');
        gradient.addColorStop(0.68, '#f59e0b');
        gradient.addColorStop(1, '#c084fc');
      } else {
        gradient.addColorStop(0, '#64748b');
        gradient.addColorStop(0.65, '#38bdf8');
        gradient.addColorStop(1, '#34d399');
      }

      layers.forEach((layer) => {
        ctx.save();
        ctx.globalAlpha = layer.alpha;
        ctx.strokeStyle = gradient;
        ctx.lineWidth = layer.width;
        ctx.beginPath();
        const steps = 72;
        for (let i = 0; i <= steps; i += 1) {
          const xNorm = i / steps;
          const wobble = reducedMotion ? 0 : Math.sin(xNorm * 10 + shimmer) * 1.4;
          const x = padX + xNorm * plotW;
          const y = baselineY - sampleCurve(xNorm, activeMode) * amp + layer.offsetY + wobble;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      });

      // Vertical marker at "Action Taken"
      const actionX = padX + 0.48 * plotW;
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(actionX, 18);
      ctx.lineTo(actionX, height - 16);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.6)';
      ctx.font = '600 9.5px system-ui, sans-serif';
      ctx.fillText('HABIT DONE', actionX - 28, height - 6);

      // Glowing neural signal orb riding the curve
      const px = padX + pulsePosRef.current * plotW;
      const py = baselineY - sampleCurve(pulsePosRef.current, activeMode) * amp;

      const orbColor = activeMode === 'reality' ? '251, 113, 133' : '56, 189, 248';
      ctx.fillStyle = `rgba(${orbColor}, 0.25)`;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${orbColor}, 0.6)`;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion, pulseCount]);

  return (
    <div className="rewire-glass-strong rounded-2xl p-4 sm:p-5 space-y-3.5">
      {/* Mode Switcher */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex p-1 rounded-xl bg-slate-950/70 border border-white/10">
          <button
            type="button"
            onClick={() => {
              rewireAudio.play('tick');
              setMode('reality');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
              mode === 'reality'
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Brain Reality
          </button>
          <button
            type="button"
            onClick={() => {
              rewireAudio.play('tick');
              setMode('myth');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
              mode === 'myth'
                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            Common Myth
          </button>
        </div>

        <button
          type="button"
          onClick={handleFireSignal}
          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-rose-500/25 active:scale-95 transition-transform cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          Fire Trigger Signal
        </button>
      </div>

      {/* 3D Tilted Holographic Canvas */}
      <div
        className="relative rounded-xl bg-slate-950/75 border border-white/10 overflow-hidden"
        style={{
          transform: reducedMotion ? undefined : 'perspective(900px) rotateX(6deg)',
        }}
      >
        <canvas ref={canvasRef} className="w-full h-[186px] block" />
      </div>

      {/* Live Phase Status */}
      <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-950/60 border border-white/10">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: phaseLabel.color, boxShadow: `0 0 12px ${phaseLabel.color}` }}
        />
        <p className="text-[12.5px] font-medium text-slate-100 leading-snug">{phaseLabel.title}</p>
      </div>
    </div>
  );
});
