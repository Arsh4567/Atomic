import { memo, useEffect, useRef, useState } from 'react';
import { rewireAudio } from '../../services/rewireAudio';

interface SilkOscilloscopeProps {
  reducedMotion: boolean;
  onIntensityChange: (value: number) => void;
}

type ChaseState = 'idle' | 'chasing' | 'crashed';

export const SilkOscilloscope = memo(function SilkOscilloscope({
  reducedMotion,
  onIntensityChange,
}: SilkOscilloscopeProps) {
  const [chaseState, setChaseState] = useState<ChaseState>('idle');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holdingRef = useRef(false);
  const levelRef = useRef(0); // +1 = peak craving, -0.75 = post-habit crash
  const stateRef = useRef<ChaseState>('idle');

  const startHold = () => {
    holdingRef.current = true;
    stateRef.current = 'chasing';
    setChaseState('chasing');
    rewireAudio.startTension('chase');
  };

  const endHold = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    stateRef.current = 'crashed';
    setChaseState('crashed');
    levelRef.current = -0.82; // Brutal immediate drop below zero baseline
    onIntensityChange(0);
    rewireAudio.stopTension(true);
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
    let height = 160;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width);
      height = Math.max(130, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    let phase = 0;
    let lastNow = performance.now();
    let rafId = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;

      if (holdingRef.current) {
        levelRef.current = Math.min(1, levelRef.current + dt * 1.15);
        onIntensityChange(levelRef.current);
        rewireAudio.updateTension(levelRef.current, 'chase');
      } else {
        // Slowly drift back from crash (-0.82) toward cold empty baseline (-0.18)
        const restTarget = stateRef.current === 'crashed' ? -0.18 : 0;
        levelRef.current += (restTarget - levelRef.current) * dt * 1.4;
      }

      if (!reducedMotion) {
        phase += dt * (1.8 + Math.max(0, levelRef.current) * 6.5);
      }

      ctx.clearRect(0, 0, width, height);

      const midY = height * 0.56;
      const amp = height * 0.36;
      const lv = levelRef.current;

      // Hairline zero baseline
      ctx.strokeStyle = 'rgba(245, 243, 238, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      // 3 layered silk strands
      const strands = [
        { alpha: 0.22, width: 1, freq: 1.0, offset: 0.7 },
        { alpha: 0.42, width: 1.3, freq: 1.4, offset: 1.9 },
        { alpha: 0.95, width: 1.8, freq: 1.0, offset: 0 },
      ];

      const color =
        lv > 0.08
          ? `232, 93, 63` // Molten ember during craving
          : lv < -0.22
          ? `148, 163, 184` // Cold ash during crash
          : `245, 243, 238`; // Bone silk at rest

      strands.forEach((s) => {
        ctx.strokeStyle = `rgba(${color}, ${s.alpha})`;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        const steps = 80;
        for (let i = 0; i <= steps; i += 1) {
          const xNorm = i / steps;
          const x = xNorm * width;
          // Bell envelope so wave tapers smoothly into edges
          const env = Math.sin(xNorm * Math.PI);
          const peakShift = Math.exp(-Math.pow((xNorm - 0.5) / 0.24, 2));
          const harmonic =
            Math.sin(xNorm * Math.PI * 4 * s.freq + phase + s.offset) *
            (0.06 + Math.abs(lv) * 0.16);
          const y = midY - (lv * peakShift + harmonic) * amp * env;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion, onIntensityChange]);

  return (
    <div className="w-full flex flex-col items-center gap-6">
      {/* Full-bleed Silk Wave */}
      <div className="w-full max-w-xl relative">
        <canvas ref={canvasRef} className="w-full h-[156px] block" />
        <div className="flex items-center justify-between px-1 mt-1">
          <span className="rewire-mono text-[10px] text-[#f5f3ee]/45">BASELINE</span>
          <span
            className="rewire-mono text-[10px] transition-colors duration-300"
            style={{
              color:
                chaseState === 'chasing'
                  ? '#e85d3f'
                  : chaseState === 'crashed'
                  ? '#94a3b8'
                  : 'rgba(245,243,238,0.45)',
            }}
          >
            {chaseState === 'chasing'
              ? 'WANTING SPIKE'
              : chaseState === 'crashed'
              ? 'POST-HIT CRASH'
              : 'IDLE'}
          </span>
        </div>
      </div>

      {/* Tactile Press-and-Hold Ring */}
      <button
        type="button"
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        className="rewire-magnetic-ring w-32 h-32 flex flex-col items-center justify-center text-center cursor-pointer touch-none"
        style={{
          borderColor:
            chaseState === 'chasing'
              ? 'rgba(232, 93, 63, 0.85)'
              : 'rgba(245, 243, 238, 0.28)',
          boxShadow:
            chaseState === 'chasing'
              ? '0 0 44px rgba(232, 93, 63, 0.35)'
              : undefined,
        }}
      >
        <span className="rewire-halo-pulse" aria-hidden="true" />
        <span className="rewire-mono text-[10px] text-[#f5f3ee]/90 leading-relaxed">
          {chaseState === 'chasing' ? 'RELEASE' : 'HOLD TO'}
          <br />
          {chaseState === 'chasing' ? 'TO FEEL CRASH' : 'CHASE HIT'}
        </span>
      </button>

      {/* Post-Crash Minimal Revelation */}
      <p className="text-[13.5px] sm:text-[14.5px] text-[#f5f3ee]/70 text-center max-w-sm min-h-[24px] transition-opacity duration-500">
        {chaseState === 'crashed'
          ? 'It spikes before you act. It leaves you emptier right after.'
          : chaseState === 'chasing'
          ? 'Feel the pull rising before any reward arrives...'
          : 'Press and hold the ring, then let go.'}
      </p>
    </div>
  );
});
