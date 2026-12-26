import { useEffect, useRef } from 'react';

interface Palette {
  primary: [number, number, number];
  secondary: [number, number, number];
  synapseAlpha: number;
  speed: number;
}

const BEAT_PALETTES: Palette[] = [
  // 0: Intro typing — glowing electric white & cool cyan
  { primary: [186, 230, 253], secondary: [255, 255, 255], synapseAlpha: 0.16, speed: 0.7 },
  // 1: Neuroscience — violet & electric cyan synaptic network
  { primary: [56, 189, 248], secondary: [168, 85, 247], synapseAlpha: 0.42, speed: 1.05 },
  // 2: 15 December cloud — deep crimson red mist
  { primary: [239, 68, 68], secondary: [185, 28, 28], synapseAlpha: 0.12, speed: 0.45 },
  // 3: 100kg break — intense ember red & amber tension
  { primary: [244, 63, 94], secondary: [245, 158, 11], synapseAlpha: 0.22, speed: 1.2 },
  // 4: We offer the solution — stark radiant white spotlight
  { primary: [255, 255, 255], secondary: [228, 228, 231], synapseAlpha: 0.14, speed: 0.65 },
  // 5: Guided step-by-step roadmap — trust emerald green & sapphire blue
  { primary: [16, 185, 129], secondary: [14, 165, 233], synapseAlpha: 0.30, speed: 0.85 },
  // 6: Start journey together — expansive white, cyan & emerald zenith
  { primary: [255, 255, 255], secondary: [56, 189, 248], synapseAlpha: 0.28, speed: 0.9 },
];

interface NodePt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

interface PulseSpark {
  a: number;
  b: number;
  t: number;
  speed: number;
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

/**
 * Persistent 60fps ambient light-field + synaptic particle network.
 * Smoothly morphs color, aura intensity, and neural firing rate per active message beat.
 */
export function JourneyBackdropCanvas({ activeBeat }: { activeBeat: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beatRef = useRef(activeBeat);
  beatRef.current = activeBeat;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 1;
    let height = 1;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const count = width < 640 ? 28 : 44;
    const nodes: NodePt[] = Array.from({ length: count }, (_, i) => {
      const frac = (n: number) => n - Math.floor(n);
      const s1 = frac(Math.sin(i * 12.9898) * 43758.5453);
      const s2 = frac(Math.sin(i * 78.233) * 19412.1);
      const s3 = frac(Math.sin(i * 39.425) * 28191.7);
      const s4 = frac(Math.sin(i * 91.7) * 12832.3);
      return {
        x: s1 * width,
        y: s2 * height,
        vx: (s3 - 0.5) * 22,
        vy: (s4 - 0.5) * 18,
        r: 1.2 + s3 * 1.9,
        phase: s4 * Math.PI * 2,
      };
    });

    const sparks: PulseSpark[] = [];
    let pR = BEAT_PALETTES[0].primary[0];
    let pG = BEAT_PALETTES[0].primary[1];
    let pB = BEAT_PALETTES[0].primary[2];
    let sR = BEAT_PALETTES[0].secondary[0];
    let sG = BEAT_PALETTES[0].secondary[1];
    let sB = BEAT_PALETTES[0].secondary[2];
    let synAlpha = BEAT_PALETTES[0].synapseAlpha;
    let speedMult = BEAT_PALETTES[0].speed;

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsed = 0;

    const renderFrame = (dt: number) => {
      const target = BEAT_PALETTES[Math.min(BEAT_PALETTES.length - 1, Math.max(0, beatRef.current))];
      const k = Math.min(1, dt * 3.2);
      pR = lerp(pR, target.primary[0], k);
      pG = lerp(pG, target.primary[1], k);
      pB = lerp(pB, target.primary[2], k);
      sR = lerp(sR, target.secondary[0], k);
      sG = lerp(sG, target.secondary[1], k);
      sB = lerp(sB, target.secondary[2], k);
      synAlpha = lerp(synAlpha, target.synapseAlpha, k);
      speedMult = lerp(speedMult, target.speed, k);

      elapsed += dt;

      // Deep velvet black base
      ctx.fillStyle = '#030305';
      ctx.fillRect(0, 0, width, height);

      // Dual drifting volumetric aurora glows
      const ax1 = width * (0.5 + Math.sin(elapsed * 0.24) * 0.16);
      const ay1 = height * (0.44 + Math.cos(elapsed * 0.19) * 0.11);
      const rad1 = Math.max(width, height) * 0.52;
      const g1 = ctx.createRadialGradient(ax1, ay1, 0, ax1, ay1, rad1);
      g1.addColorStop(0, `rgba(${Math.round(pR)}, ${Math.round(pG)}, ${Math.round(pB)}, 0.20)`);
      g1.addColorStop(0.45, `rgba(${Math.round(pR)}, ${Math.round(pG)}, ${Math.round(pB)}, 0.06)`);
      g1.addColorStop(1, 'rgba(3, 3, 5, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const ax2 = width * (0.5 - Math.cos(elapsed * 0.18) * 0.22);
      const ay2 = height * (0.58 + Math.sin(elapsed * 0.22) * 0.14);
      const rad2 = Math.max(width, height) * 0.44;
      const g2 = ctx.createRadialGradient(ax2, ay2, 0, ax2, ay2, rad2);
      g2.addColorStop(0, `rgba(${Math.round(sR)}, ${Math.round(sG)}, ${Math.round(sB)}, 0.14)`);
      g2.addColorStop(0.5, `rgba(${Math.round(sR)}, ${Math.round(sG)}, ${Math.round(sB)}, 0.03)`);
      g2.addColorStop(1, 'rgba(3, 3, 5, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Move synaptic nodes smoothly
      for (const n of nodes) {
        n.x += n.vx * dt * speedMult;
        n.y += n.vy * dt * speedMult;
        if (n.x < -30) n.x = width + 30;
        else if (n.x > width + 30) n.x = -30;
        if (n.y < -30) n.y = height + 30;
        else if (n.y > height + 30) n.y = -30;
      }

      // Draw crisp neural connections & spawn synaptic sparks on Neuroscience beat
      const maxDist = width < 640 ? 115 : 165;
      const maxD2 = maxDist * maxDist;
      ctx.lineWidth = 0.8;

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 > maxD2) continue;
          const falloff = 1 - Math.sqrt(d2) / maxDist;
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.strokeStyle = `rgba(${Math.round(pR)}, ${Math.round(pG)}, ${Math.round(pB)}, ${(falloff * synAlpha).toFixed(3)})`;
          ctx.stroke();

          if (beatRef.current === 1 && sparks.length < 18 && Math.random() < 0.0022) {
            sparks.push({ a: i, b: j, t: 0, speed: 1.4 + Math.random() * 1.4 });
          }
        }
      }

      // Render glowing synaptic signal sparks racing along axons
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.t += dt * sp.speed;
        if (sp.t >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const na = nodes[sp.a];
        const nb = nodes[sp.b];
        const sx = na.x + (nb.x - na.x) * sp.t;
        const sy = na.y + (nb.y - na.y) * sp.t;
        const glow = Math.sin(sp.t * Math.PI);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4 * glow + 0.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(glow * 0.92).toFixed(3)})`;
        ctx.fill();
      }

      // Luminous drifting nodes
      for (const n of nodes) {
        const pulse = 0.55 + Math.sin(elapsed * 2.1 + n.phase) * 0.35;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${Math.round(sR)}, ${Math.round(sG)}, ${Math.round(sB)}, ${(pulse * (synAlpha + 0.28)).toFixed(3)})`;
        ctx.fill();
      }
    };

    if (prefersReduced) {
      renderFrame(0.016);
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const tick = (ts: number) => {
      rafId = null;
      if (document.visibilityState === 'hidden') return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      renderFrame(dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (rafId === null) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
