import { memo, useEffect, useRef } from 'react';
import { REWIRE_CHAPTERS } from '../../data/rewireContent';

interface RewireCosmosCanvasProps {
  stage: number;
  reducedMotion: boolean;
  warpPulse: number;
}

interface StarNode {
  x: number;
  y: number;
  z: number;
  size: number;
  tint: 0 | 1;
}

const NODE_COUNT = 62;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export const RewireCosmosCanvas = memo(function RewireCosmosCanvas({
  stage,
  reducedMotion,
  warpPulse,
}: RewireCosmosCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetStageRef = useRef(stage);
  const warpBoostRef = useRef(1);
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
    targetStageRef.current = stage;
  }, [stage]);

  useEffect(() => {
    if (warpPulse > 0) {
      warpBoostRef.current = 5.4;
    }
  }, [warpPulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nodes: StarNode[] = Array.from({ length: NODE_COUNT }, (_, i) => ({
      x: (Math.random() * 2 - 1) * 1.25,
      y: (Math.random() * 2 - 1) * 1.15,
      z: 0.25 + Math.random() * 1.95,
      size: 1.2 + Math.random() * 2.1,
      tint: i % 2 === 0 ? 0 : 1,
    }));

    const initMeta = REWIRE_CHAPTERS[targetStageRef.current] ?? REWIRE_CHAPTERS[0];
    const curPrimary = [...initMeta.rgbPrimary];
    const curSecondary = [...initMeta.rgbSecondary];

    let width = 360;
    let height = 520;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width);
      height = Math.max(240, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointerRef.current.tx = Math.max(-1, Math.min(1, nx));
      pointerRef.current.ty = Math.max(-1, Math.min(1, ny));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;

      const meta = REWIRE_CHAPTERS[targetStageRef.current] ?? REWIRE_CHAPTERS[0];
      for (let i = 0; i < 3; i += 1) {
        curPrimary[i] = lerp(curPrimary[i], meta.rgbPrimary[i], dt * 3.2);
        curSecondary[i] = lerp(curSecondary[i], meta.rgbSecondary[i], dt * 3.2);
      }

      warpBoostRef.current = lerp(warpBoostRef.current, 1, dt * 3.8);
      pointerRef.current.x = lerp(pointerRef.current.x, pointerRef.current.tx, dt * 3.5);
      pointerRef.current.y = lerp(pointerRef.current.y, pointerRef.current.ty, dt * 3.5);

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5 + pointerRef.current.x * 22;
      const cy = height * 0.45 + pointerRef.current.y * 16;
      const focal = Math.min(width, height) * 0.62;
      const speed = (reducedMotion ? 0 : 0.24) * warpBoostRef.current;

      const projected: { sx: number; sy: number; r: number; alpha: number; tint: 0 | 1 }[] = [];

      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        n.z -= dt * speed;
        if (n.z <= 0.14) {
          n.z = 2.15;
          n.x = (Math.random() * 2 - 1) * 1.25;
          n.y = (Math.random() * 2 - 1) * 1.15;
        }

        const invZ = 1 / n.z;
        const sx = cx + n.x * focal * invZ;
        const sy = cy + n.y * focal * invZ;

        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;

        const r = Math.min(4.2, n.size * invZ * 0.72);
        const alpha = Math.max(0.08, Math.min(0.9, (2.2 - n.z) * 0.48));
        projected.push({ sx, sy, r, alpha, tint: n.tint });
      }

      const pRgb = `${Math.round(curPrimary[0])}, ${Math.round(curPrimary[1])}, ${Math.round(curPrimary[2])}`;
      const sRgb = `${Math.round(curSecondary[0])}, ${Math.round(curSecondary[1])}, ${Math.round(curSecondary[2])}`;

      // Draw delicate neural synapse filaments between nearby nodes
      const maxDistSq = 105 * 105;
      ctx.lineWidth = 0.85;
      for (let i = 0; i < projected.length; i += 1) {
        const a = projected[i];
        for (let j = i + 1; j < projected.length; j += 1) {
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            const strength = (1 - dSq / maxDistSq) * Math.min(a.alpha, b.alpha) * 0.34;
            ctx.strokeStyle = `rgba(${a.tint === 0 ? pRgb : sRgb}, ${strength.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw luminous 3D nodes + warp streaks during transitions
      const streakFactor = Math.max(0, warpBoostRef.current - 1.15) * 6;
      for (let i = 0; i < projected.length; i += 1) {
        const p = projected[i];
        const rgb = p.tint === 0 ? pRgb : sRgb;

        if (streakFactor > 0.5) {
          const vx = (p.sx - cx) * 0.04 * streakFactor;
          const vy = (p.sy - cy) * 0.04 * streakFactor;
          ctx.strokeStyle = `rgba(${rgb}, ${(p.alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, p.r * 0.7);
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy);
          ctx.lineTo(p.sx - vx, p.sy - vy);
          ctx.stroke();
        }

        // Outer soft halo
        ctx.fillStyle = `rgba(${rgb}, ${(p.alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.r * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp glowing core
        ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else if (!reducedMotion) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
    />
  );
});
