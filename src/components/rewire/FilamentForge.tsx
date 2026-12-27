import { memo, useEffect, useRef, useState } from 'react';
import { REWIRE_LOOPS } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

interface FilamentForgeProps {
  initialLoop?: string;
  reducedMotion: boolean;
  onIntensityChange: (value: number) => void;
  onCommitRewire: (loopName: string) => void;
  onGoToFocus: () => void;
  onExit: () => void;
}

interface DustSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  r: number;
}

export const FilamentForge = memo(function FilamentForge({
  initialLoop = '',
  reducedMotion,
  onIntensityChange,
  onCommitRewire,
  onGoToFocus,
  onExit,
}: FilamentForgeProps) {
  const [selectedLoop, setSelectedLoop] = useState<string>(initialLoop || REWIRE_LOOPS[0]);
  const [forged, setForged] = useState(false);
  const [progress, setProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holdingRef = useRef(false);
  const progressRef = useRef(0);
  const forgedRef = useRef(false);
  const sparksRef = useRef<DustSpark[]>([]);

  const startHold = () => {
    if (forgedRef.current) return;
    holdingRef.current = true;
    rewireAudio.startTension('forge');
  };

  const endHold = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    if (!forgedRef.current) {
      rewireAudio.stopTension(false);
    }
  };

  useEffect(() => {
    return () => {
      rewireAudio.stopTension(false);
      onIntensityChange(0);
    };
  }, [onIntensityChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 340;
    let height = 132;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width);
      height = Math.max(115, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let lastNow = performance.now();
    let t = 0;
    let rafId = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;
      t += dt;

      if (!forgedRef.current) {
        if (holdingRef.current) {
          progressRef.current = Math.min(1, progressRef.current + dt * 0.68);
          onIntensityChange(progressRef.current);
          rewireAudio.updateTension(progressRef.current, 'forge');
          setProgress(progressRef.current);

          if (progressRef.current >= 1) {
            forgedRef.current = true;
            holdingRef.current = false;
            rewireAudio.stopTension(false);
            rewireAudio.play('lock');
            setForged(true);
            onIntensityChange(0.55);
            onCommitRewire(selectedLoop);

            // Shatter the old ember wire into drifting dust sparks
            const sparks: DustSpark[] = [];
            for (let i = 0; i < 42; i += 1) {
              sparks.push({
                x: (i / 42) * width,
                y: height * 0.28 + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 48,
                vy: -14 - Math.random() * 44,
                alpha: 0.9,
                r: 1 + Math.random() * 1.8,
              });
            }
            sparksRef.current = sparks;
          }
        } else if (progressRef.current > 0) {
          progressRef.current = Math.max(0, progressRef.current - dt * 1.2);
          onIntensityChange(progressRef.current);
          setProgress(progressRef.current);
        }
      }

      ctx.clearRect(0, 0, width, height);

      const p = progressRef.current;

      // Top Filament: Old Loop (trembles as p rises, disappears once shattered)
      if (!forgedRef.current) {
        const oldY = height * 0.28;
        ctx.strokeStyle = `rgba(232, 93, 63, ${(0.85 - p * 0.55).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, 2.2 - p * 1.4);
        ctx.beginPath();
        const segs = 48;
        for (let i = 0; i <= segs; i += 1) {
          const xn = i / segs;
          const jitter =
            holdingRef.current && !reducedMotion
              ? (Math.random() - 0.5) * (3 + p * 14)
              : Math.sin(xn * 18 + t * 2) * 1.4;
          const x = xn * width;
          const y = oldY + jitter;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Drifting shattered sparks from old wire
      if (sparksRef.current.length > 0) {
        for (let i = sparksRef.current.length - 1; i >= 0; i -= 1) {
          const sp = sparksRef.current[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.alpha -= dt * 0.55;
          if (sp.alpha <= 0) {
            sparksRef.current.splice(i, 1);
            continue;
          }
          ctx.fillStyle = `rgba(232, 93, 63, ${sp.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Bottom Filament: New Identity Wire (ignites across width in molten gold)
      const newY = height * 0.72;
      const goldAlpha = 0.22 + p * 0.78;
      const goldWidth = 1 + p * 2.6;

      // Soft outer bloom
      if (p > 0.15) {
        ctx.strokeStyle = `rgba(230, 194, 139, ${(p * 0.28).toFixed(3)})`;
        ctx.lineWidth = goldWidth * 4.5;
        ctx.beginPath();
        ctx.moveTo(0, newY);
        ctx.lineTo(width, newY);
        ctx.stroke();
      }

      ctx.strokeStyle = `rgba(245, 224, 180, ${goldAlpha.toFixed(3)})`;
      ctx.lineWidth = goldWidth;
      ctx.beginPath();
      const segs = 60;
      for (let i = 0; i <= segs; i += 1) {
        const xn = i / segs;
        const x = xn * width;
        const wave = reducedMotion ? 0 : Math.sin(xn * Math.PI * 2 - t * 3.2) * (1.2 + p * 2.5);
        const y = newY + wave * Math.sin(xn * Math.PI);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (!reducedMotion || holdingRef.current || sparksRef.current.length > 0) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion, onIntensityChange, onCommitRewire, selectedLoop]);

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  return (
    <div className="w-full max-w-lg mx-auto flex flex-col items-center gap-6">
      {/* Suspended Dual Filament Canvas */}
      <div className="w-full">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="rewire-mono text-[9.5px] text-[#e85d3f]/75">
            {forged ? 'OLD LOOP SEVERED' : 'OLD WIRE'}
          </span>
          <span className="rewire-mono text-[9.5px] text-[#e6c28b]">
            {forged ? 'NEW WIRE FORGED' : 'NEW IDENTITY'}
          </span>
        </div>
        <canvas ref={canvasRef} className="w-full h-[126px] block" />
      </div>

      {forged ? (
        <div className="text-center space-y-5 rewire-fade">
          <div className="space-y-1.5">
            <p className="rewire-serif italic text-[32px] text-[#f5f3ee] leading-none">
              New wire forged.
            </p>
            <p className="text-[13px] text-[#f5f3ee]/60">
              {selectedLoop} logged. XP &amp; Coins credited.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                rewireAudio.play('chapter');
                onGoToFocus();
              }}
              className="px-6 py-3 rounded-full bg-[#f5f3ee] text-[#050507] rewire-mono text-[10.5px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              ENTER FOCUS
            </button>
            <button
              type="button"
              onClick={() => {
                rewireAudio.play('tick');
                onExit();
              }}
              className="px-5 py-3 rounded-full border border-[#f5f3ee]/25 text-[#f5f3ee]/80 rewire-mono text-[10.5px] hover:border-[#f5f3ee]/55 transition-colors cursor-pointer"
            >
              DONE
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Minimal Hairline Loop Selector */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {REWIRE_LOOPS.map((loop) => {
              const active = selectedLoop === loop;
              return (
                <button
                  key={loop}
                  type="button"
                  onClick={() => {
                    rewireAudio.play('tick');
                    setSelectedLoop(loop);
                  }}
                  className={`px-3 py-1 rounded-full text-[11.5px] border transition-all cursor-pointer ${
                    active
                      ? 'border-[#e6c28b]/80 bg-[#e6c28b]/12 text-[#f5f3ee]'
                      : 'border-[#f5f3ee]/14 text-[#f5f3ee]/50 hover:text-[#f5f3ee]/80'
                  }`}
                >
                  {loop}
                </button>
              );
            })}
          </div>

          {/* Sculpted Hold-to-Forge Ring */}
          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={endHold}
            onPointerLeave={endHold}
            onPointerCancel={endHold}
            className="rewire-magnetic-ring w-32 h-32 flex items-center justify-center cursor-pointer touch-none"
          >
            <svg
              className="absolute inset-0 w-full h-full -rotate-90"
              viewBox="0 0 128 128"
              aria-hidden="true"
            >
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke="rgba(230, 194, 139, 0.9)"
                strokeWidth="1.5"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="rewire-mono text-[10px] text-[#f5f3ee]/90 text-center leading-relaxed">
              HOLD TO
              <br />
              REWIRE
            </span>
          </button>
        </>
      )}
    </div>
  );
});
