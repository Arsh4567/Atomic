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
  width: number;
  alpha: number;
  ticks?: boolean;
  arcCount?: number;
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
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;
  const x1 = p.x;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return {
    x: x2 * cz - y2 * sz,
    y: x2 * sz + y2 * cz,
    z: z2,
  };
}

const ORBIT_RINGS: OrbitalRing[] = [
  { radius: 1.18, tiltX: 1.16, tiltY: 0.22, tiltZ: 0.14, speed: 0.72, nodeOffset: 0.2, width: 1.5, alpha: 0.9, arcCount: 2 },
  { radius: 1.44, tiltX: 0.88, tiltY: -0.84, tiltZ: 0.56, speed: -0.52, nodeOffset: 1.9, width: 1.3, alpha: 0.72, arcCount: 2 },
  { radius: 1.72, tiltX: 1.34, tiltY: 0.58, tiltZ: -0.44, speed: 0.34, nodeOffset: 3.7, width: 1.1, alpha: 0.62, ticks: true, arcCount: 2 },
  { radius: 1.96, tiltX: 1.5, tiltY: -0.18, tiltZ: 0.28, speed: -0.18, nodeOffset: 5.1, width: 0.85, alpha: 0.38, arcCount: 1 },
];

/**
 * Monochrome Liquid-Chrome 3D Gyroscopic Core (Black & White luxury aesthetic).
 * Zero dependencies, true 3D matrix depth occlusion, double counter-rotating
 * geodesic shells, equatorial wave ribbon, pointer inertia, scroll tilt & shockwave.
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

    const outerLattice = buildFibonacciSphere(64);
    const outerPairs = buildNearestPairs(outerLattice, 0.58);
    const innerLattice = buildFibonacciSphere(42);
    const stars: Star[] = Array.from({ length: 78 }, (_, i) => {
      const frac = (n: number) => n - Math.floor(n);
      return {
        x: (frac(Math.sin(i * 12.9898) * 43758.5453) - 0.5) * 4.8,
        y: (frac(Math.sin(i * 78.233) * 19412.1) - 0.5) * 4.0,
        z: frac(Math.sin(i * 39.425) * 28191.7) * 2.4 - 1.2,
        size: 0.6 + frac(Math.sin(i * 91.7) * 12832.3) * 1.45,
        alpha: 0.14 + frac(Math.sin(i * 51.3) * 9921.4) * 0.45,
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
      targetTiltY = nx * 0.36;
      targetTiltX = ny * 0.26;
    };

    const onScroll = () => {
      scrollFactor = Math.min(1, Math.max(0, window.scrollY / 700));
    };

    const onGlobalPulse = () => {
      pulseStart = time;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('elohabit:core-pulse', onGlobalPulse);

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
      const rx = ring.tiltX + camRx + Math.sin(t * 0.22 + ring.nodeOffset) * 0.07;
      const ry = ring.tiltY + camRy + t * ring.speed * 0.16;
      const rz = ring.tiltZ + Math.cos(t * 0.18 + ring.nodeOffset) * 0.05;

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
        ctx.strokeStyle = `rgba(255, 255, 255, ${((pass === 'front' ? 0.14 + depth * 0.34 : 0.04 + depth * 0.11) * ring.alpha).toFixed(3)})`;
        ctx.lineWidth = ring.width * (pass === 'front' ? 0.8 + depth * 0.35 : 0.65);
        ctx.stroke();

        // Watch-style precision vernier ticks
        if (ring.ticks && i % 3 === 0 && pass === 'front') {
          const tickLen = i % 12 === 0 ? 0.095 : 0.048;
          const inner = rotateXYZ(
            { x: Math.cos(a0) * (ring.radius - tickLen), y: Math.sin(a0) * (ring.radius - tickLen), z: 0 },
            rx,
            ry,
            rz
          );
          const qi = project(inner, cx, cy, unit);
          ctx.beginPath();
          ctx.moveTo(q0.x, q0.y);
          ctx.lineTo(qi.x, qi.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.22 + depth * 0.5).toFixed(3)})`;
          ctx.lineWidth = i % 12 === 0 ? 1.2 : 0.8;
          ctx.stroke();
        }
      }

      // Sleek continuous liquid-light comet arcs racing around each plane
      const count = ring.arcCount ?? 2;
      for (let idx = 0; idx < count; idx++) {
        const head = t * ring.speed + ring.nodeOffset + (idx * Math.PI * 2) / count;
        const trailSteps = 32;
        const stepSpan = (ring.speed >= 0 ? 1.05 : -1.05) / trailSteps;
        for (let k = trailSteps; k > 0; k--) {
          const frac = k / trailSteps;
          const a0 = head - k * stepSpan;
          const a1 = head - (k - 1) * stepSpan;
          const p0 = rotateXYZ({ x: Math.cos(a0) * ring.radius, y: Math.sin(a0) * ring.radius, z: 0 }, rx, ry, rz);
          const p1 = rotateXYZ({ x: Math.cos(a1) * ring.radius, y: Math.sin(a1) * ring.radius, z: 0 }, rx, ry, rz);
          const mz = (p0.z + p1.z) * 0.5;
          if ((pass === 'back' && mz >= 0) || (pass === 'front' && mz < 0)) continue;
          const q0 = project(p0, cx, cy, unit);
          const q1 = project(p1, cx, cy, unit);
          const intensity = Math.pow(1 - frac, 1.35) * (pass === 'front' ? 0.92 : 0.34);
          ctx.beginPath();
          ctx.moveTo(q0.x, q0.y);
          ctx.lineTo(q1.x, q1.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${intensity.toFixed(3)})`;
          ctx.lineWidth = (1.1 + (1 - frac) * 2.4) * q1.s;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        const pHead = rotateXYZ(
          { x: Math.cos(head) * ring.radius, y: Math.sin(head) * ring.radius, z: 0 },
          rx,
          ry,
          rz
        );
        if ((pass === 'back' && pHead.z < 0) || (pass === 'front' && pHead.z >= 0)) {
          const qh = project(pHead, cx, cy, unit);
          const glowR = (pass === 'front' ? 20 : 10) * qh.s;
          const g = ctx.createRadialGradient(qh.x, qh.y, 0, qh.x, qh.y, glowR);
          g.addColorStop(0, `rgba(255, 255, 255, ${pass === 'front' ? 0.98 : 0.42})`);
          g.addColorStop(0.28, `rgba(228, 228, 231, ${pass === 'front' ? 0.55 : 0.18})`);
          g.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.beginPath();
          ctx.arc(qh.x, qh.y, glowR, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        }
      }
    };

    const drawWaveRibbon = (
      pass: 'back' | 'front',
      t: number,
      cx: number,
      cy: number,
      unit: number,
      camRx: number,
      camRy: number
    ) => {
      const steps = 110;
      const rx = 1.18 + camRx * 0.7;
      const ry = camRy * 0.7 - t * 0.12;
      for (let i = 0; i < steps; i++) {
        const a0 = (i / steps) * Math.PI * 2;
        const a1 = ((i + 1) / steps) * Math.PI * 2;
        const r0 = 1.32 + Math.sin(a0 * 6 + t * 2.2) * 0.06;
        const r1 = 1.32 + Math.sin(a1 * 6 + t * 2.2) * 0.06;
        const zOff0 = Math.cos(a0 * 4 - t * 1.6) * 0.08;
        const zOff1 = Math.cos(a1 * 4 - t * 1.6) * 0.08;
        const p0 = rotateXYZ({ x: Math.cos(a0) * r0, y: Math.sin(a0) * r0, z: zOff0 }, rx, ry, 0);
        const p1 = rotateXYZ({ x: Math.cos(a1) * r1, y: Math.sin(a1) * r1, z: zOff1 }, rx, ry, 0);
        const mz = (p0.z + p1.z) * 0.5;
        if ((pass === 'back' && mz >= 0) || (pass === 'front' && mz < 0)) continue;
        const q0 = project(p0, cx, cy, unit);
        const q1 = project(p1, cx, cy, unit);
        ctx.beginPath();
        ctx.moveTo(q0.x, q0.y);
        ctx.lineTo(q1.x, q1.y);
        ctx.strokeStyle = `rgba(255, 255, 255, ${pass === 'front' ? '0.24' : '0.07'})`;
        ctx.lineWidth = pass === 'front' ? 1.15 : 0.7;
        ctx.stroke();
      }
    };

    const drawCoreSphere = (cx: number, cy: number, unit: number, t: number) => {
      const breathe = 1 + Math.sin(t * 1.6) * 0.02;
      const sr = unit * 0.70 * breathe;

      // Crisp studio backlight halo (pure silver/white)
      const halo = ctx.createRadialGradient(cx, cy, sr * 0.3, cx, cy, sr * 2.75);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      halo.addColorStop(0.32, 'rgba(212, 212, 216, 0.08)');
      halo.addColorStop(1, 'rgba(5, 5, 5, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, sr * 2.75, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Machined obsidian liquid-chrome orb
      const body = ctx.createRadialGradient(
        cx - sr * 0.34,
        cy - sr * 0.36,
        sr * 0.04,
        cx,
        cy,
        sr
      );
      body.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
      body.addColorStop(0.16, 'rgba(130, 130, 140, 0.38)');
      body.addColorStop(0.42, 'rgba(22, 22, 26, 0.96)');
      body.addColorStop(0.84, 'rgba(6, 6, 8, 0.99)');
      body.addColorStop(1, 'rgba(255, 255, 255, 0.42)');

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, sr, 0, Math.PI * 2);
      ctx.fillStyle = body;
      ctx.fill();
      ctx.clip();

      // Sweeping chrome caustic reflection
      const sweepX = cx + Math.sin(t * 0.85) * sr * 0.38;
      const sweepY = cy + Math.cos(t * 0.6) * sr * 0.24;
      const caustic = ctx.createRadialGradient(sweepX, sweepY, 0, sweepX, sweepY, sr * 0.78);
      caustic.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
      caustic.addColorStop(0.42, 'rgba(161, 161, 170, 0.08)');
      caustic.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = caustic;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Opposite silver bounce rim (bottom right)
      const rim = ctx.createRadialGradient(
        cx + sr * 0.52,
        cy + sr * 0.54,
        0,
        cx + sr * 0.52,
        cy + sr * 0.54,
        sr * 0.68
      );
      rim.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
      rim.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Crisp studio softbox specular crescent (top left)
      const spec = ctx.createRadialGradient(
        cx - sr * 0.38,
        cy - sr * 0.40,
        sr * 0.01,
        cx - sr * 0.32,
        cy - sr * 0.34,
        sr * 0.40
      );
      spec.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      spec.addColorStop(0.28, 'rgba(255, 255, 255, 0.22)');
      spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spec;
      ctx.fillRect(cx - sr, cy - sr, sr * 2, sr * 2);

      // Concentric inner pulse ring & bright nucleus
      ctx.beginPath();
      ctx.arc(cx, cy, sr * (0.28 + Math.sin(t * 2.1) * 0.03), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const nuc = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr * 0.20);
      nuc.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      nuc.addColorStop(0.42, 'rgba(212, 212, 216, 0.45)');
      nuc.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, sr * 0.20, 0, Math.PI * 2);
      ctx.fillStyle = nuc;
      ctx.fill();

      ctx.restore();

      // Razor-sharp pure white Fresnel rim outline
      ctx.beginPath();
      ctx.arc(cx, cy, sr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Double expanding shockwave pulse on any screen click
      const pulseAge = t - pulseStart;
      if (pulseAge >= 0 && pulseAge < 1.35) {
        const p = pulseAge / 1.35;
        const ease = 1 - Math.pow(1 - p, 3);
        ctx.beginPath();
        ctx.arc(cx, cy, sr + ease * unit * 1.55, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${((1 - p) * 0.65).toFixed(3)})`;
        ctx.lineWidth = 2.0 * (1 - p);
        ctx.stroke();

        if (pulseAge > 0.12) {
          const p2 = (pulseAge - 0.12) / 1.23;
          const ease2 = 1 - Math.pow(1 - p2, 3);
          ctx.beginPath();
          ctx.arc(cx, cy, sr + ease2 * unit * 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${((1 - p2) * 0.35).toFixed(3)})`;
          ctx.lineWidth = 1.1 * (1 - p2);
          ctx.stroke();
        }
      }
    };

    const renderFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      currentTiltX += (targetTiltX - currentTiltX) * 0.065;
      currentTiltY += (targetTiltY - currentTiltY) * 0.065;

      const camRx = currentTiltX + scrollFactor * 0.28;
      const camRy = currentTiltY + scrollFactor * 0.45;
      const minDim = Math.min(width, height);
      const unit = minDim * (0.232 - scrollFactor * 0.02);
      const cx = width * 0.5;
      const cy = height * 0.5 + scrollFactor * 14;

      // 1. Monochrome depth starfield
      for (const s of stars) {
        const p = rotateXYZ(
          { x: s.x, y: s.y, z: ((s.z + t * 0.065 + 1.2) % 2.4) - 1.2 },
          camRx * 0.32,
          camRy * 0.32,
          0
        );
        const q = project(p, cx, cy, unit * 0.92);
        if (q.x < -10 || q.x > width + 10 || q.y < -10 || q.y > height + 10) continue;
        const fade = Math.max(0.05, Math.min(1, (p.z + 1.2) / 2.4));
        ctx.beginPath();
        ctx.arc(q.x, q.y, s.size * q.s * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(s.alpha * fade).toFixed(3)})`;
        ctx.fill();
      }

      // 2. Outer geodesic shell projection
      const projOuter = outerLattice.map((pt) =>
        project(
          rotateXYZ({ x: pt.x * 1.06, y: pt.y * 1.06, z: pt.z * 1.06 }, t * 0.16 + camRx, t * 0.24 + camRy, 0.14),
          cx,
          cy,
          unit
        )
      );

      // Inner counter-rotating micro-dot lattice
      const projInner = innerLattice.map((pt) =>
        project(
          rotateXYZ({ x: pt.x * 0.84, y: pt.y * 0.84, z: pt.z * 0.84 }, -t * 0.22 + camRx, -t * 0.3 + camRy, -0.1),
          cx,
          cy,
          unit
        )
      );

      // Back wireframe
      ctx.lineWidth = 0.65;
      for (const [i, j] of outerPairs) {
        const a = projOuter[i];
        const b = projOuter[j];
        if ((a.z + b.z) * 0.5 >= 0) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.stroke();
      }

      // 3. Back wave ribbon + orbital rings
      drawWaveRibbon('back', t, cx, cy, unit, camRx, camRy);
      for (const ring of ORBIT_RINGS) {
        drawRingPass(ring, 'back', t, cx, cy, unit, camRx, camRy);
      }

      // 4. Sculpted monochrome liquid-chrome glass orb
      drawCoreSphere(cx, cy, unit, t);

      // 5. Front inner micro-dots
      for (const pt of projInner) {
        if (pt.z < 0) continue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.05 * pt.s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.18 + pt.z * 0.42).toFixed(3)})`;
        ctx.fill();
      }

      // 6. Front geodesic wireframe + silver nodes
      ctx.lineWidth = 0.82;
      for (const [i, j] of outerPairs) {
        const a = projOuter[i];
        const b = projOuter[j];
        const mz = (a.z + b.z) * 0.5;
        if (mz < 0) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.06 + mz * 0.24).toFixed(3)})`;
        ctx.stroke();
      }
      for (const pt of projOuter) {
        if (pt.z < 0.04) continue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.4 * pt.s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.28 + pt.z * 0.65).toFixed(3)})`;
        ctx.fill();
      }

      // 7. Front wave ribbon + orbital rings
      drawWaveRibbon('front', t, cx, cy, unit, camRx, camRy);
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
        window.removeEventListener('elohabit:core-pulse', onGlobalPulse);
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
      window.removeEventListener('elohabit:core-pulse', onGlobalPulse);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Interactive 3D Monochrome Chrome Atomic Core"
      role="img"
      className={`w-full h-full block cursor-pointer select-none ${className}`}
    />
  );
}
