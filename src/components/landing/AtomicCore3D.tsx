import { useEffect, useRef } from 'react';

interface AtomicCore3DProps {
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface OrbitalRing {
  radius: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  speed: number;
  nodeOffset: number;
  color: string;
  accent: string;
  width: number;
  ticks?: boolean;
}

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
}

function buildFibonacciSphere(count: number): Vec3[] {
  const pts: Vec3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    pts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
  }
  return pts;
}

function buildNearestPairs(pts: Vec3[], maxDist: number): [number, number][] {
  const pairs: [number, number][] = [];
  const maxD2 = maxDist * maxDist;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i].x - pts[j].x;
      const dy = pts[i].y - pts[j].y;
      const dz = pts[i].z - pts[j].z;
      if (dx * dx + dy * dy + dz * dz <= maxD2) {
        pairs.push([i, j]);
      }
    }
  }
  return pairs;
}

function rotateXYZ(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // X rotation
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;
  const x1 = p.x;

  // Y rotation
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;

  // Z rotation
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return {
    x: x2 * cz - y2 * sz,
    y: x2 * sz + y2 * cz,
    z: z2,
  };
}

const ORBIT_RINGS: OrbitalRing[] = [
  {
    radius: 1.28,
    tiltX: 1.12,
    tiltY: 0.28,
    tiltZ: 0.2,
    speed: 0.62,
    nodeOffset: 0.4,
    color: '52, 211, 153',
    accent: '167, 243, 208',
    width: 1.65,
  },
  {
    radius: 1.56,
    tiltX: 0.96,
    tiltY: -0.78,
    tiltZ: 0.65,
    speed: -0.44,
    nodeOffset: 2.3,
    color: '56, 189, 248',
    accent: '186, 230, 253',
    width: 1.35,
  },
  {
    radius: 1.86,
    tiltX: 1.32,
    tiltY: 0.56,
    tiltZ: -0.5,
    speed: 0.28,
    nodeOffset: 4.1,
    color: '148, 163, 184',
    accent: '52, 211, 153',
    width: 1.15,
    ticks: true,
  },
];

/**
 * Interactive 60fps 3D Atomic Obsidian & Emerald Core sculpture.
 * Zero dependencies, true 3D matrix depth occlusion, pointer parallax,
 * scroll-reactive tilt, click shockwave, and automatic offscreen pause.
 */
export function AtomicCore3D({ className = '' }: AtomicCore3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const lattice = buildFibonacciSphere(76);
    const latticePairs = buildNearestPairs(lattice, 0.56);
    const stars: Star[] = Array.from({ length: 64 }, (_, i) => {
      const seed = Math.sin(i * 12.9898) * 43758.5453;
      const frac = (n: number) => n - Math.floor(n);
      return {
        x: (frac(seed) - 0.5) * 4.4,
        y: (frac(Math.sin(i * 78.233) * 19412.1) - 0.5) * 3.8,
        z: frac(Math.sin(i * 39.425) * 28191.7) * 2.2 - 1.1,
        size: 0.7 + frac(Math.sin(i * 91.7) * 12832.3) * 1.4,
        alpha: 0.16 + frac(Math.sin(i * 51.3) * 9921.4) * 0.42,
      };
    });

    let width = 1;
    let height = 1;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Interactive state (lerped for buttery inertia)
    let targetTiltX = 0;
    let targetTiltY = 0;
    let currentTiltX = 0;
    let currentTiltY = 0;
    let scrollFactor = 0;
    let pulseStart = -10;
    let time = 0;
    let rafId: number | null = null;
    let inView = true;
    let tabVisible = document.visibilityState !== 'hidden';
    let lastTs = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      targetTiltY = nx * 0.34;
      targetTiltX = ny * 0.24;
    };

    const onScroll = () => {
      scrollFactor = Math.min(1, Math.max(0, window.scrollY / 680));
    };

    const onPulse = () => {
      pulseStart = time;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    canvas.addEventListener('pointerdown', onPulse);

    const project = (p: Vec3, cx: number, cy: number, unit: number) => {
      const fov = 4.6;
      const persp = fov / (fov - p.z * 0.85);
      return {
        x: cx + p.x * unit * persp,
        y: cy + p.y * unit * persp,
        z: p.z,
        s: persp,
      };
    };

    const drawRingPass = (
      ring: OrbitalRing,
      pass: 'back' | 'front',
      t: number,
      cx: number,
      cy: number,
      unit: number,
      camRx: number,
      camRy: number
    ) => {
      const segments = 96;
      const rx = ring.tiltX + camRx + Math.sin(t * 0.22 + ring.nodeOffset) * 0.06;
      const ry = ring.tiltY + camRy + t * ring.speed * 0.14;
      const rz = ring.tiltZ + Math.cos(t * 0.17 + ring.nodeOffset) * 0.04;

      // Subtle ring track segments split by depth pass
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const p0 = rotateXYZ(
          { x: Math.cos(a0) * ring.radius, y: Math.sin(a0) * ring.radius, z: 0 },
          rx,
          ry,
          rz
        );
        const p1 = rotateXYZ(
          { x: Math.cos(a1) * ring.radius, y: Math.sin(a1) * ring.radius, z: 0 },
          rx,
          ry,
          rz
        );
        const midZ = (p0.z + p1.z) * 0.5;
        if ((pass === 'back' && midZ >= 0) || (pass === 'front' && midZ < 0)) continue;

        const q0 = project(p0, cx, cy, unit);
        const q1 = project(p1, cx, cy, unit);
        const depth = Math.max(0.15, Math.min(1, (midZ + ring.radius) / (ring.radius * 2)));

        ctx.beginPath();
        ctx.moveTo(q0.x, q0.y);
        ctx.lineTo(q1.x, q1.y);
        ctx.strokeStyle = `rgba(${ring.color}, ${(pass === 'front' ? 0.22 + depth * 0.42 : 0.06 + depth * 0.16).toFixed(3)})`;
        ctx.lineWidth = ring.width * (pass === 'front' ? 0.85 + depth * 0.35 : 0.72);
        ctx.stroke();

        // Precision watch-style ticks on outer ring
        if (ring.ticks && i % 4 === 0 && pass === 'front') {
          const inner = rotateXYZ(
            { x: Math.cos(a0) * (ring.radius - 0.065), y: Math.sin(a0) * (ring.radius - 0.065), z: 0 },
            rx,
            ry,
            rz
          );
          const qi = project(inner, cx, cy, unit);
          ctx.beginPath();
          ctx.moveTo(q0.x, q0.y);
          ctx.lineTo(qi.x, qi.y);
          ctx.strokeStyle = `rgba(${ring.accent}, ${(0.25 + depth * 0.4).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Orbiting luminous comet nodes (2 per ring on opposite arcs)
      const headAngles = [t * ring.speed + ring.nodeOffset, t * ring.speed + ring.nodeOffset + Math.PI];
      for (const head of headAngles) {
        const trailSteps = 18;
        for (let k = trailSteps; k >= 0; k--) {
          const frac = k / trailSteps;
          const a = head - frac * (ring.speed >= 0 ? 0.78 : -0.78);
          const p = rotateXYZ(
            { x: Math.cos(a) * ring.radius, y: Math.sin(a) * ring.radius, z: 0 },
            rx,
            ry,
            rz
          );
          if ((pass === 'back' && p.z >= 0) || (pass === 'front' && p.z < 0)) continue;
          const q = project(p, cx, cy, unit);
          const intensity = (1 - frac) * (pass === 'front' ? 1 : 0.42);
          ctx.beginPath();
          ctx.arc(q.x, q.y, (1.4 + (1 - frac) * 2.4) * q.s, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${ring.accent}, ${(intensity * 0.55).toFixed(3)})`;
          ctx.fill();
        }

        const pHead = rotateXYZ(
          { x: Math.cos(head) * ring.radius, y: Math.sin(head) * ring.radius, z: 0 },
          rx,
          ry,
          rz
        );
        if ((pass === 'back' && pHead.z < 0) || (pass === 'front' && pHead.z >= 0)) {
          const qh = project(pHead, cx, cy, unit);
          const glowR = (pass === 'front' ? 18 : 11) * qh.s;
          const g = ctx.createRadialGradient(qh.x, qh.y, 0, qh.x, qh.y, glowR);
          g.addColorStop(0, `rgba(255, 255, 255, ${pass === 'front' ? 0.95 : 0.4})`);
          g.addColorStop(0.28, `rgba(${ring.accent}, ${pass === 'front' ? 0.85 : 0.3})`);
          g.addColorStop(1, `rgba(${ring.color}, 0)`);
          ctx.beginPath();
          ctx.arc(qh.x, qh.y, glowR, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        }
      }
    };

    const drawCoreSphere = (cx: number, cy: number, unit: number, t: number) => {
      const r = unit * 0.72;
      const breathe = 1 + Math.sin(t * 1.45) * 0.018;
      const sr = r * breathe;

      // Ambient deep emerald outer halo
      const halo = ctx.createRadialGradient(cx, cy, sr * 0.35, cx, cy, sr * 2.6);
      halo.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
      halo.addColorStop(0.4, 'rgba(56, 189, 248, 0.09)');
      halo.addColorStop(1, 'rgba(11, 15, 23, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, sr * 2.6, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Main sculpted obsidian-emerald glass sphere
      const body = ctx.createRadialGradient(
        cx - sr * 0.32,
        cy - sr * 0.34,
        sr * 0.08,
        cx,
        cy,
        sr
      );
      body.addColorStop(0, 'rgba(52, 211, 153, 0.42)');
      body.addColorStop(0.22, 'rgba(19, 64, 58, 0.90)');
      body.addColorStop(0.56, 'rgba(13, 22, 36, 0.96)');
      body.addColorStop(0.86, 'rgba(10, 15, 24, 0.98)');
      body.addColorStop(1, 'rgba(52, 211, 153, 0.55)');

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, sr, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.fill();
      ctx.clip();

      // Internal drifting liquid-emerald caustic band
      const bandX = cx + Math.sin(t * 0.7) * sr * 0.28;
      const bandY = cy + Math.cos(t * 0.55) * sr * 0.22;
      const caustic = ctx.createRadialGradient(bandX, bandY, 0, bandX, bandY, sr * 0.85);
      caustic.addColorStop(0, 'rgba(110, 231, 183, 0.36)');
      caustic.addColorStop(0.45, 'rgba(16, 185, 129, 0.14)');
      caustic.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = caustic;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Cool sky secondary subsurface reflection (bottom right)
      const rim = ctx.createRadialGradient(
        cx + sr * 0.46,
        cy + sr * 0.48,
        0,
        cx + sr * 0.46,
        cy + sr * 0.48,
        sr * 0.75
      );
      rim.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      rim.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Studio specular highlight crescent (top left)
      const spec = ctx.createRadialGradient(
        cx - sr * 0.36,
        cy - sr * 0.38,
        sr * 0.02,
        cx - sr * 0.32,
        cy - sr * 0.34,
        sr * 0.42
      );
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      spec.addColorStop(0.32, 'rgba(209, 250, 229, 0.18)');
      spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spec;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Inner crisp core nucleus
      const nuc = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr * 0.24);
      nuc.addColorStop(0, 'rgba(236, 253, 245, 0.92)');
      nuc.addColorStop(0.38, 'rgba(52, 211, 153, 0.58)');
      nuc.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, sr * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = nuc;
      ctx.fill();

      ctx.restore();

      // Razor-sharp Fresnel glass outline
      ctx.beginPath();
      ctx.arc(cx, cy, sr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Expanding click shockwave ring
      const pulseAge = t - pulseStart;
      if (pulseAge >= 0 && pulseAge < 1.35) {
        const p = pulseAge / 1.35;
        const ease = 1 - Math.pow(1 - p, 3);
        ctx.beginPath();
        ctx.arc(cx, cy, sr + ease * unit * 1.4, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${((1 - p) * 0.55).toFixed(3)})`;
        ctx.lineWidth = 2.2 * (1 - p);
        ctx.stroke();
      }
    };

    const renderFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      // Lerp interactive camera tilt
      currentTiltX += (targetTiltX - currentTiltX) * 0.06;
      currentTiltY += (targetTiltY - currentTiltY) * 0.06;

      const camRx = currentTiltX + scrollFactor * 0.28;
      const camRy = currentTiltY + scrollFactor * 0.42;

      const minDim = Math.min(width, height);
      const unit = minDim * (0.235 - scrollFactor * 0.025);
      const cx = width * 0.5;
      const cy = height * 0.5 + scrollFactor * 18;

      // 1. Parallax depth starfield
      for (const s of stars) {
        const p = rotateXYZ(
          {
            x: s.x,
            y: s.y,
            z: ((s.z + t * 0.055 + 1.1) % 2.2) - 1.1,
          },
          camRx * 0.35,
          camRy * 0.35,
          0
        );
        const q = project(p, cx, cy, unit * 0.92);
        if (q.x < -10 || q.x > width + 10 || q.y < -10 || q.y > height + 10) continue;
        const fade = Math.max(0.05, Math.min(1, (p.z + 1.1) / 2.2));
        ctx.beginPath();
        ctx.arc(q.x, q.y, s.size * q.s * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(203, 213, 225, ${(s.alpha * fade).toFixed(3)})`;
        ctx.fill();
      }

      // 2. Transform geodesic lattice points
      const latticeRx = t * 0.14 + camRx;
      const latticeRy = t * 0.22 + camRy;
      const projectedLattice = lattice.map((pt) => {
        const r = rotateXYZ(
          { x: pt.x * 1.02, y: pt.y * 1.02, z: pt.z * 1.02 },
          latticeRx,
          latticeRy,
          0.12
        );
        return project(r, cx, cy, unit);
      });

      // Back geodesic wireframe
      ctx.lineWidth = 0.7;
      for (const [i, j] of latticePairs) {
        const a = projectedLattice[i];
        const b = projectedLattice[j];
        if ((a.z + b.z) * 0.5 >= 0) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.stroke();
      }

      // 3. Back halves of 3D orbital rings
      for (const ring of ORBIT_RINGS) {
        drawRingPass(ring, 'back', t, cx, cy, unit, camRx, camRy);
      }

      // 4. Sculpted obsidian-emerald glass sphere core
      drawCoreSphere(cx, cy, unit, t);

      // 5. Front geodesic wireframe + luminous vertices
      ctx.lineWidth = 0.85;
      for (const [i, j] of latticePairs) {
        const a = projectedLattice[i];
        const b = projectedLattice[j];
        const mz = (a.z + b.z) * 0.5;
        if (mz < 0) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(52, 211, 153, ${(0.07 + mz * 0.22).toFixed(3)})`;
        ctx.stroke();
      }
      for (const pt of projectedLattice) {
        if (pt.z < 0.05) continue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.35 * pt.s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(167, 243, 208, ${(0.18 + pt.z * 0.55).toFixed(3)})`;
        ctx.fill();
      }

      // 6. Front halves of 3D orbital rings & glowing comet nodes
      for (const ring of ORBIT_RINGS) {
        drawRingPass(ring, 'front', t, cx, cy, unit, camRx, camRy);
      }
    };

    if (prefersReduced) {
      renderFrame(1.4);
      return () => {
        ro.disconnect();
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('scroll', onScroll);
        canvas.removeEventListener('pointerdown', onPulse);
      };
    }

    const tick = (ts: number) => {
      rafId = null;
      if (!inView || !tabVisible) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      time += dt;
      renderFrame(time);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== null || !inView || !tabVisible) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        if (inView) startLoop();
        else stopLoop();
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    const onVisibility = () => {
      tabVisible = document.visibilityState !== 'hidden';
      if (tabVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    startLoop();

    return () => {
      stopLoop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      canvas.removeEventListener('pointerdown', onPulse);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Interactive 3D Atomic Discipline Core"
      role="img"
      className={`w-full h-full block cursor-pointer select-none ${className}`}
    />
  );
}
