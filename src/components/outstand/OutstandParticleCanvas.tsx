import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';

export interface ParticleBurstHandle {
  burst: (x: number, y: number, kind?: 'spark' | 'cloud' | 'celebrate') => void;
  shockwave: (x: number, y: number, color?: string) => void;
  trail: (x: number, y: number, vx?: number) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  glow: number;
  gravity: number;
  drag: number;
  ambient?: boolean;
  depth?: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface OutstandParticleCanvasProps {
  mode: 'tour' | 'ember-room';
  className?: string;
}

const SPARK_COLORS = ['#fef3c7', '#fde68a', '#fbbf24', '#fb923c', '#f97316'];
const CLOUD_COLORS = ['rgba(255,247,237,0.9)', 'rgba(254,243,199,0.75)', 'rgba(253,186,116,0.55)'];

export const OutstandParticleCanvas = forwardRef<ParticleBurstHandle, OutstandParticleCanvasProps>(
  function OutstandParticleCanvas({ mode, className = '' }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const reduced = usePrefersReducedMotion();
    const particlesRef = useRef<Particle[]>([]);
    const wavesRef = useRef<Shockwave[]>([]);
    const sizeRef = useRef({ w: 1, h: 1, dpr: 1 });

    useImperativeHandle(
      ref,
      () => ({
        burst(x, y, kind = 'spark') {
          if (reduced) return;
          const count = kind === 'celebrate' ? 38 : kind === 'cloud' ? 22 : 18;
          for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
            const speed =
              kind === 'celebrate'
                ? 2.2 + Math.random() * 5.8
                : kind === 'cloud'
                ? 1.0 + Math.random() * 3.8
                : 1.8 + Math.random() * 4.0;
            const colors = kind === 'cloud' ? CLOUD_COLORS : SPARK_COLORS;
            particlesRef.current.push({
              x,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - (kind === 'celebrate' ? 2.4 : 0.8),
              size: kind === 'cloud' ? 7 + Math.random() * 14 : 2.2 + Math.random() * 4.4,
              alpha: 1,
              life: 0,
              maxLife: kind === 'celebrate' ? 58 + Math.random() * 36 : 34 + Math.random() * 24,
              color: colors[i % colors.length],
              glow: kind === 'cloud' ? 12 : 14,
              gravity: kind === 'cloud' ? -0.02 : 0.085,
              drag: 0.96,
            });
          }
        },
        shockwave(x, y, color = 'rgba(251, 146, 60, 0.85)') {
          if (reduced) return;
          wavesRef.current.push({
            x,
            y,
            radius: 16,
            maxRadius: 190,
            alpha: 0.9,
            color,
          });
        },
        trail(x, y, vx = 0) {
          if (reduced) return;
          for (let i = 0; i < 3; i++) {
            particlesRef.current.push({
              x: x + (Math.random() - 0.5) * 20,
              y: y + (Math.random() - 0.5) * 20,
              vx: -vx * 0.12 + (Math.random() - 0.5) * 1.4,
              vy: -0.4 + (Math.random() - 0.5) * 1.2,
              size: 2.5 + Math.random() * 4.2,
              alpha: 0.92,
              life: 0,
              maxLife: 24 + Math.random() * 20,
              color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
              glow: 12,
              gravity: -0.015,
              drag: 0.94,
            });
          }
        },
      }),
      [reduced]
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resize = () => {
        const parent = canvas.parentElement;
        const w = mode === 'tour' ? window.innerWidth : parent?.clientWidth || 420;
        const h = mode === 'tour' ? window.innerHeight : parent?.clientHeight || 800;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        sizeRef.current = { w, h, dpr };
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      resize();
      window.addEventListener('resize', resize);

      // Seed ambient particles for depth
      const seedAmbient = () => {
        const { w, h } = sizeRef.current;
        const count = mode === 'ember-room' ? 46 : 16;
        for (let i = 0; i < count; i++) {
          const depth = Math.random(); // 0 = far bokeh, 1 = crisp near spark
          particlesRef.current.push({
            x: Math.random() * w,
            y: Math.random() * h,
            vx: (Math.random() - 0.5) * (0.18 + depth * 0.35),
            vy: -(0.18 + depth * 0.65),
            size: mode === 'ember-room' ? (depth < 0.25 ? 10 + Math.random() * 14 : 1.5 + depth * 2.8) : 1.6 + depth * 2.4,
            alpha: mode === 'ember-room' ? (depth < 0.25 ? 0.08 + Math.random() * 0.08 : 0.35 + depth * 0.45) : 0.22 + depth * 0.35,
            life: Math.random() * 200,
            maxLife: 240 + Math.random() * 180,
            color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
            glow: depth < 0.25 ? 24 : 8,
            gravity: 0,
            drag: 1,
            ambient: true,
            depth,
          });
        }
      };

      if (!reduced) seedAmbient();

      let raf = 0;
      const tick = () => {
        const { w, h } = sizeRef.current;
        ctx.clearRect(0, 0, w, h);

        if (!document.hidden) {
          // Shockwaves
          const nextWaves: Shockwave[] = [];
          for (const sw of wavesRef.current) {
            sw.radius += (sw.maxRadius - sw.radius) * 0.11;
            sw.alpha *= 0.91;
            if (sw.alpha > 0.03) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
              ctx.strokeStyle = sw.color;
              ctx.globalAlpha = sw.alpha;
              ctx.lineWidth = Math.max(1.2, 5 * sw.alpha);
              ctx.stroke();
              ctx.restore();
              nextWaves.push(sw);
            }
          }
          wavesRef.current = nextWaves;

          // Particles
          const alive: Particle[] = [];
          for (const p of particlesRef.current) {
            p.life += 1;
            p.vx *= p.drag;
            p.vy = p.vy * p.drag + p.gravity;
            p.x += p.vx;
            p.y += p.vy;

            let alpha = p.alpha;
            if (p.ambient) {
              // Wrap gently around viewport
              if (p.y < -30) {
                p.y = h + 20;
                p.x = Math.random() * w;
              }
              if (p.x < -30) p.x = w + 20;
              if (p.x > w + 30) p.x = -20;
              const twinkle = 0.72 + Math.sin(p.life * 0.045) * 0.28;
              alpha *= twinkle;
              alive.push(p);
            } else {
              const progress = p.life / p.maxLife;
              if (progress >= 1) continue;
              alpha *= 1 - progress * progress;
              alive.push(p);
            }

            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
            if (p.glow > 0 && p.size < 8) {
              ctx.shadowBlur = p.glow;
              ctx.shadowColor = p.color;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.8, p.size * (p.ambient ? 1 : 1 - (p.life / p.maxLife) * 0.45)), 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
            ctx.restore();
          }
          particlesRef.current = alive;
        }

        raf = requestAnimationFrame(tick);
      };

      if (!reduced) {
        raf = requestAnimationFrame(tick);
      }

      return () => {
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
      };
    }, [mode, reduced]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`pointer-events-none ${className}`}
      />
    );
  }
);
