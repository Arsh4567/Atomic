import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { skyGradient } from './skyPalette';
import { SKY_FRAGMENT, SKY_VERTEX } from './skyShader';

interface SkySceneProps {
  /** 0 = midnight, 1 = morning */
  light: number;
  /** Scroll-driven pages write here on every frame, without a React render. Wins over `light`. */
  lightRef?: RefObject<number>;
  /** Where the horizon sits, measured from the bottom (0 to 1) */
  horizon?: number;
  /** Where the moon starts, from the bottom left (0 to 1), so it stays clear of text */
  moon?: readonly [number, number];
  /** Let the hills shift a little with the pointer */
  parallax?: boolean;
  className?: string;
}

const HIGH_RIGHT = [0.85, 0.83] as const;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

/**
 * The sky that runs through the whole app: midnight at the start, morning after 90 clean days.
 * One full-screen triangle, no 3D library. It draws at about 30 frames a second, stops when it is
 * off screen, lowers its own resolution on slow phones, and is a plain gradient without WebGL.
 */
export const SkyScene = memo(function SkyScene({
  light,
  lightRef,
  horizon = 0.36,
  moon = HIGH_RIGHT,
  parallax = false,
  className = '',
}: SkySceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetRef = useRef(light);
  const placeRef = useRef({ hz: horizon, x: moon[0], y: moon[1] });
  const wakeRef = useRef<() => void>(() => undefined);
  const reducedMotion = usePrefersReducedMotion();
  const [moonX, moonY] = moon;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    targetRef.current = light;
    placeRef.current = { hz: horizon, x: moonX, y: moonY };
    wakeRef.current();
  }, [horizon, light, moonX, moonY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, SKY_VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, SKY_FRAGMENT);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const at = (name: string) => gl.getUniformLocation(prog, name);
    const u = { res: at('u_res'), px: at('u_px'), time: at('u_time'), light: at('u_light'), hz: at('u_hz'), shift: at('u_shift'), moon: at('u_moon') };

    const place = { ...placeRef.current };
    let scale = Math.min(window.devicePixelRatio || 1, 1.5);
    let current = lightRef?.current ?? targetRef.current;
    let time = 20;
    let raf = 0;
    let pause = 0;
    let slept = false;
    let last = 0;
    let visible = true;
    let lost = false;
    let shown = false;
    let sized = false;
    let slowFrames = 0;
    // The page may write lightRef just after a frame was drawn, so a still sky draws a few more
    let trailing = 0;
    let still = reducedMotion;
    const shift = { x: 0, y: 0, tx: 0, ty: 0 };

    const resize = () => {
      const w = Math.max(2, Math.round(canvas.clientWidth * scale));
      const h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (sized && canvas.width === w && canvas.height === h) return;
      sized = true;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.res, w, h);
      gl.uniform1f(u.px, scale);
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible || lost || document.hidden) return;
      const target = lightRef?.current ?? targetRef.current;
      const goal = placeRef.current;
      const settling = Math.abs(goal.hz - place.hz) + Math.abs(goal.x - place.x) + Math.abs(goal.y - place.y) > 0.001;
      const moving = settling || Math.abs(target - current) > 0.0008 || Math.abs(shift.tx - shift.x) + Math.abs(shift.ty - shift.y) > 0.004;
      const since = now - last;
      const dt = last > 0 ? Math.min(0.1, since / 1000) : 0.016;
      last = now;
      if (!still) time += dt;
      const ease = 1 - Math.exp(-dt * (lightRef ? 9 : 1.9));
      current = reducedMotion ? target : current + (target - current) * ease;
      const glide = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.2);
      place.hz += (goal.hz - place.hz) * glide;
      place.x += (goal.x - place.x) * glide;
      place.y += (goal.y - place.y) * glide;
      shift.x += (shift.tx - shift.x) * (1 - Math.exp(-dt * 3));
      shift.y += (shift.ty - shift.y) * (1 - Math.exp(-dt * 3));

      resize();
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.light, current);
      gl.uniform1f(u.hz, place.hz);
      gl.uniform2f(u.moon, place.x, place.y);
      gl.uniform2f(u.shift, shift.x, shift.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!shown) {
        shown = true;
        setReady(true);
      }

      // Too slow for this phone: draw fewer pixels, and in the end only when something changes
      if (since > (slept ? 90 : 55) && since < 400) slowFrames += 1;
      else slowFrames = Math.max(0, slowFrames - 0.5);
      if (slowFrames > 10) {
        slowFrames = 0;
        if (scale > 0.55) scale = Math.max(0.5, scale * 0.65);
        else still = true;
      }
      if (trailing > 0) trailing -= 1;
      slept = !moving && trailing === 0;
      if (!slept) raf = requestAnimationFrame(frame);
      // Slow drift needs 30 frames a second at most, so the page sleeps in between
      else if (!still) pause = window.setTimeout(next, 26);
    };

    const next = () => {
      pause = 0;
      if (raf === 0) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (pause !== 0) {
        window.clearTimeout(pause);
        next();
        return;
      }
      if (raf === 0 && visible && !lost && !document.hidden) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    wakeRef.current = wake;

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(wake);
    ro.observe(canvas);

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      shift.tx = (e.clientX / window.innerWidth - 0.5) * -2;
      shift.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      wake();
    };
    if (parallax && !reducedMotion) window.addEventListener('pointermove', onPointer, { passive: true });
    const onScroll = () => {
      trailing = 4;
      wake();
    };
    if (lightRef) window.addEventListener('scroll', onScroll, { passive: true });
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
      setReady(false);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    document.addEventListener('visibilitychange', wake);
    wake();

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(pause);
      wakeRef.current = () => undefined;
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', onScroll);
      canvas.removeEventListener('webglcontextlost', onLost);
      document.removeEventListener('visibilitychange', wake);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [lightRef, parallax, reducedMotion]);

  return (
    <div aria-hidden="true" className={`absolute inset-0 overflow-hidden ${className}`} style={{ background: skyGradient(light, horizon) }}>
      <canvas ref={canvasRef} className={`sky-canvas ${ready ? 'is-ready' : ''}`} />
    </div>
  );
});
