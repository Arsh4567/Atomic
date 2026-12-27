import { memo, useEffect, useRef } from 'react';

interface ObsidianFluidShaderProps {
  act: number;
  intensity: number; // 0..1 continuous interactive heat / forge energy
  warpTrigger: number;
  reducedMotion: boolean;
}

// 5 curated museum-grade monochrome + single-accent palettes (RGB 0..1)
const ACT_PALETTES: readonly { primary: [number, number, number]; accent: [number, number, number] }[] = [
  // Act 0 — Void Obsidian & Cool Silver
  { primary: [0.16, 0.19, 0.25], accent: [0.68, 0.74, 0.82] },
  // Act 1 — The Dopamine Lie (Charcoal & Molten Ember)
  { primary: [0.22, 0.08, 0.07], accent: [0.91, 0.36, 0.24] },
  // Act 2 — The Loop (Deep Slate & Liquid Mercury)
  { primary: [0.14, 0.17, 0.23], accent: [0.78, 0.83, 0.90] },
  // Act 3 — The 4 Laws (Obsidian & Champagne Bone)
  { primary: [0.16, 0.15, 0.12], accent: [0.88, 0.78, 0.62] },
  // Act 4 — Rewire (Midnight & Molten Gold)
  { primary: [0.15, 0.13, 0.08], accent: [0.95, 0.76, 0.42] },
];

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Domain-warped liquid obsidian silk shader (1 draw call, GPU hardware upscaled)
const FRAGMENT_SHADER = `
precision mediump float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_pointer;
uniform vec3 u_colA;
uniform vec3 u_colB;
uniform float u_intensity;
uniform float u_warp;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);

  // Subtle radial lens warp on act transitions and hold-tension
  float dist = length(p);
  p *= 1.0 - (u_warp * 0.22 + u_intensity * 0.12) * exp(-dist * 1.4);

  // Subtle pointer attraction
  vec2 ptr = (u_pointer - 0.5) * 0.45;
  p -= ptr * exp(-length(p - ptr) * 1.8) * 0.25;

  float t = u_time * (0.14 + u_intensity * 0.14);

  // Two-layer domain warping for liquid obsidian silk
  vec2 q = vec2(
    fbm(p * 1.6 + vec2(t * 0.7, -t * 0.4)),
    fbm(p * 1.6 + vec2(-t * 0.5, t * 0.6) + vec2(5.2, 1.3))
  );

  vec2 r = vec2(
    fbm(p * 2.1 + 2.2 * q + vec2(1.7, 9.2) + t * 0.35),
    fbm(p * 2.1 + 2.2 * q + vec2(8.3, 2.8) - t * 0.28)
  );

  float f = fbm(p * 1.9 + 1.9 * r);

  // Specular silk ridges
  float ridge = pow(clamp(1.0 - abs(f * 2.0 - 1.0), 0.0, 1.0), 3.4);
  float veil = smoothstep(0.18, 0.88, f);

  // Base void obsidian -> primary silk -> luminous metallic accent ridge
  vec3 col = vec3(0.022, 0.023, 0.028);
  col = mix(col, u_colA, veil * (0.72 + u_intensity * 0.35));
  col += u_colB * ridge * (0.28 + u_intensity * 0.58 + u_warp * 0.35);

  // Soft studio vignette so editorial type always pops
  float vig = smoothstep(1.38, 0.18, dist);
  col *= (0.42 + 0.58 * vig);

  // Fine 35mm organic film grain
  float grain = (hash(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.032;
  col += grain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export const ObsidianFluidShader = memo(function ObsidianFluidShader({
  act,
  intensity,
  warpTrigger,
  reducedMotion,
}: ObsidianFluidShaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actRef = useRef(act);
  const intensityRef = useRef(intensity);
  const warpRef = useRef(0);
  const pointerRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 });

  useEffect(() => {
    actRef.current = act;
  }, [act]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    if (warpTrigger > 0) {
      warpRef.current = 1.0;
    }
  }, [warpTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }
    gl.useProgram(prog);

    // Single fullscreen triangle (3 vertices = fastest possible WebGL quad)
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uPointer = gl.getUniformLocation(prog, 'u_pointer');
    const uColA = gl.getUniformLocation(prog, 'u_colA');
    const uColB = gl.getUniformLocation(prog, 'u_colB');
    const uIntensity = gl.getUniformLocation(prog, 'u_intensity');
    const uWarp = gl.getUniformLocation(prog, 'u_warp');

    // Render at 0.72x CSS pixels (GPU upscales smoothly like soft 35mm cinema, 60fps on Redmi 13C)
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 1.0) * 0.72;
      const w = Math.max(160, Math.floor(rect.width * scale));
      const h = Math.max(160, Math.floor(rect.height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const onPointer = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerRef.current.tx = Math.max(0, Math.min(1, e.clientX / w));
      pointerRef.current.ty = Math.max(0, Math.min(1, 1 - e.clientY / h));
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const initPal = ACT_PALETTES[actRef.current] ?? ACT_PALETTES[0];
    const colA: [number, number, number] = [...initPal.primary];
    const colB: [number, number, number] = [...initPal.accent];
    let curIntensity = 0;
    let simTime = 12.0; // Start mid-flow so first frame already has silk ridges
    let lastNow = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;
      if (!reducedMotion) {
        simTime += dt;
      }

      const pal = ACT_PALETTES[actRef.current] ?? ACT_PALETTES[0];
      for (let i = 0; i < 3; i += 1) {
        colA[i] = lerp(colA[i], pal.primary[i], dt * 2.4);
        colB[i] = lerp(colB[i], pal.accent[i], dt * 2.4);
      }

      curIntensity = lerp(curIntensity, intensityRef.current, dt * 6.0);
      warpRef.current = lerp(warpRef.current, 0, dt * 3.4);
      pointerRef.current.x = lerp(pointerRef.current.x, pointerRef.current.tx, dt * 3.0);
      pointerRef.current.y = lerp(pointerRef.current.y, pointerRef.current.ty, dt * 3.0);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, simTime);
      gl.uniform2f(uPointer, pointerRef.current.x, pointerRef.current.y);
      gl.uniform3f(uColA, colA[0], colA[1], colA[2]);
      gl.uniform3f(uColB, colB[0], colB[1], colB[2]);
      gl.uniform1f(uIntensity, curIntensity);
      gl.uniform1f(uWarp, warpRef.current);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else if (!reducedMotion) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-0"
      style={{ background: '#050507' }}
    />
  );
});
