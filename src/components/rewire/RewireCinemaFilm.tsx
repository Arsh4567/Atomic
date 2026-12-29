import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@fontsource-variable/syne';
import { Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { rewireAudio, type RewireSfx } from '../../services/rewireAudio';
import { ObsidianFluidShader } from './ObsidianFluidShader';

interface RewireCinemaFilmProps {
  open: boolean;
  reducedMotion: boolean;
  onClose: () => void;
}

interface FilmScene {
  id: number;
  duration: number; // seconds
  shaderAct: number; // 0..4 palette
  intensity: number;
  sfx: RewireSfx;
  kicker: string;
  accent: string;
}

// Total duration = 26.5 seconds (fast, punchy, zero filler)
const FILM_SCENES: readonly FilmScene[] = [
  { id: 0, duration: 3.1, shaderAct: 0, intensity: 0.25, sfx: 'portal', kicker: 'THE TRUTH', accent: '#f5f3ee' },
  { id: 1, duration: 3.4, shaderAct: 1, intensity: 0.65, sfx: 'chapter', kicker: 'WHY IT TRAPS YOU', accent: '#ff5a3c' },
  { id: 2, duration: 3.8, shaderAct: 1, intensity: 0.9, sfx: 'crash', kicker: 'THE DOPAMINE LIE', accent: '#ff5a3c' },
  { id: 3, duration: 3.5, shaderAct: 2, intensity: 0.55, sfx: 'synapse', kicker: 'THE 4-STEP LOOP', accent: '#cbd5e1' },
  { id: 4, duration: 3.1, shaderAct: 3, intensity: 0.45, sfx: 'chapter', kicker: 'HOW TO QUIT · 01', accent: '#f5c26b' },
  { id: 5, duration: 3.1, shaderAct: 3, intensity: 0.55, sfx: 'chapter', kicker: 'HOW TO QUIT · 02', accent: '#f5c26b' },
  { id: 6, duration: 3.1, shaderAct: 4, intensity: 0.65, sfx: 'synapse', kicker: 'HOW TO QUIT · 03', accent: '#34d399' },
  { id: 7, duration: 3.4, shaderAct: 4, intensity: 0.95, sfx: 'lock', kicker: 'YOUR MOVE', accent: '#fbbf24' },
];

export const RewireCinemaFilm = memo(function RewireCinemaFilm({
  open,
  reducedMotion,
  onClose,
}: RewireCinemaFilmProps) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [sceneProgress, setSceneProgress] = useState(0); // 0..1 within active scene
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [warpCount, setWarpCount] = useState(1);
  const [soundOn, setSoundOn] = useState<boolean>(() => rewireAudio.isEnabled());

  const elapsedInSceneRef = useRef(0);
  const sceneIdxRef = useRef(0);
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);

  const exitNativeFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  const handleClose = useCallback(() => {
    rewireAudio.dispose();
    exitNativeFullscreen();
    onClose();
  }, [exitNativeFullscreen, onClose]);

  const jumpToScene = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(FILM_SCENES.length - 1, nextIdx));
    sceneIdxRef.current = clamped;
    elapsedInSceneRef.current = 0;
    finishedRef.current = false;
    setSceneIdx(clamped);
    setSceneProgress(0);
    setFinished(false);
    setPaused(false);
    pausedRef.current = false;
    setWarpCount((w) => w + 1);
    rewireAudio.play(FILM_SCENES[clamped].sfx);
  }, []);

  // Lock body scroll, try native fullscreen, and start audio on open
  useEffect(() => {
    if (!open) return;

    sceneIdxRef.current = 0;
    elapsedInSceneRef.current = 0;
    pausedRef.current = false;
    finishedRef.current = false;
    setSceneIdx(0);
    setSceneProgress(0);
    setPaused(false);
    setFinished(false);
    setWarpCount((w) => w + 1);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Request real browser fullscreen on mobile/desktop when triggered from user tap
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {
      // fallback to fixed 100dvh portal overlay
    }

    if (rewireAudio.isEnabled()) {
      rewireAudio.play('portal');
      rewireAudio.startAmbient();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === ' ') {
        e.preventDefault();
        pausedRef.current = !pausedRef.current;
        setPaused(pausedRef.current);
      }
      if (e.key === 'ArrowRight') jumpToScene(sceneIdxRef.current + 1);
      if (e.key === 'ArrowLeft') jumpToScene(sceneIdxRef.current - 1);
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      rewireAudio.dispose();
      exitNativeFullscreen();
    };
  }, [open, handleClose, exitNativeFullscreen, jumpToScene]);

  // Smooth auto-play timeline engine
  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;

      if (!pausedRef.current && !finishedRef.current && !document.hidden) {
        const current = FILM_SCENES[sceneIdxRef.current];
        elapsedInSceneRef.current += dt;
        const pct = Math.min(1, elapsedInSceneRef.current / current.duration);
        setSceneProgress(pct);

        if (elapsedInSceneRef.current >= current.duration) {
          if (sceneIdxRef.current < FILM_SCENES.length - 1) {
            const next = sceneIdxRef.current + 1;
            sceneIdxRef.current = next;
            elapsedInSceneRef.current = 0;
            setSceneIdx(next);
            setSceneProgress(0);
            setWarpCount((w) => w + 1);
            rewireAudio.play(FILM_SCENES[next].sfx);
          } else {
            finishedRef.current = true;
            setFinished(true);
            setSceneProgress(1);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const scene = FILM_SCENES[sceneIdx] ?? FILM_SCENES[0];

  const togglePause = () => {
    if (finishedRef.current) {
      jumpToScene(0);
      return;
    }
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    rewireAudio.play('tick');
  };

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = rewireAudio.toggleEnabled();
    setSoundOn(next);
    if (next) rewireAudio.startAmbient();
  };

  return createPortal(
    <div className="rewire-film-overlay flex flex-col" role="dialog" aria-modal="true" aria-label="Rewire Film">
      {/* Real-time WebGL Liquid Obsidian Shader */}
      <ObsidianFluidShader
        act={scene.shaderAct}
        intensity={scene.intensity}
        warpTrigger={warpCount}
        reducedMotion={reducedMotion}
      />

      {/* Subtle cinema flash on scene cuts */}
      <div key={`flash-${sceneIdx}`} className="rewire-cut-flash" aria-hidden="true" />

      {/* Top Safe-Area Progress Bars + Controls */}
      <div
        className="relative z-20 px-4 sm:px-8 pt-3 sm:pt-5 space-y-3 max-w-2xl w-full mx-auto"
        style={{ paddingTop: 'max(0.9rem, env(safe-area-inset-top, 0.9rem))' }}
      >
        {/* 8-Segment Auto-Playing Story Progress Rail */}
        <div className="grid grid-cols-8 gap-1.5">
          {FILM_SCENES.map((s, i) => {
            const fill = i < sceneIdx ? 100 : i === sceneIdx ? sceneProgress * 100 : 0;
            return (
              <button
                key={s.id}
                type="button"
                aria-label={`Jump to scene ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  jumpToScene(i);
                }}
                className="h-1 rounded-full bg-white/20 overflow-hidden cursor-pointer"
              >
                <span
                  className="block h-full bg-white rounded-full"
                  style={{ width: `${fill}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Minimal Top Controls */}
        <div className="flex items-center justify-between gap-2">
          <span className="rewire-kicker text-[10px] text-white/65">
            REWIRE · {sceneIdx + 1}/{FILM_SCENES.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
              className="w-9 h-9 rounded-full bg-black/45 border border-white/20 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-white/50" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePause();
              }}
              aria-label={paused ? 'Play' : 'Pause'}
              className="w-9 h-9 rounded-full bg-black/45 border border-white/20 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClose();
              }}
              aria-label="Close film"
              className="h-9 px-3.5 rounded-full bg-white text-black text-[11px] font-extrabold tracking-wider uppercase inline-flex items-center gap-1 cursor-pointer"
            >
              <span>EXIT</span>
              <X className="w-3.5 h-3.5" strokeWidth={2.8} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Tap-to-Pause / Left-Right Skip Stage */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-6 sm:px-10">
        {/* Left / Center / Right invisible tap zones (like Reels/Stories) */}
        <button
          type="button"
          aria-label="Previous scene"
          onClick={() => jumpToScene(sceneIdx - 1)}
          className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-pointer"
        />
        <button
          type="button"
          aria-label={paused ? 'Resume film' : 'Pause film'}
          onClick={togglePause}
          className="absolute inset-y-0 left-1/4 right-1/4 z-10 cursor-pointer"
        />
        <button
          type="button"
          aria-label="Next scene"
          onClick={() => {
            if (sceneIdx < FILM_SCENES.length - 1) jumpToScene(sceneIdx + 1);
            else handleClose();
          }}
          className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-pointer"
        />

        {/* Animated Kinetic Scene Container */}
        <div
          key={scene.id}
          className={`w-full max-w-xl text-center pointer-events-none ${
            paused ? '' : 'rewire-camera-push'
          }`}
        >
          <p
            className="rewire-kicker text-[11px] sm:text-[12px] mb-4 rewire-slam"
            style={{ color: scene.accent }}
          >
            {scene.kicker}
          </p>

          {/* SCENE 0 */}
          {scene.id === 0 && (
            <div className="space-y-4">
              <h1 className="rewire-impact text-[48px] sm:text-[74px] text-white rewire-slam rewire-slam-d1">
                STOP BLAMING
                <br />
                <span className="text-white/55">YOURSELF.</span>
              </h1>
              <p className="text-[16px] sm:text-[19px] font-medium text-white/80 rewire-slam rewire-slam-d2">
                You are not weak. Your brain is stuck on repeat.
              </p>
            </div>
          )}

          {/* SCENE 1 */}
          {scene.id === 1 && (
            <div className="space-y-4">
              <h1 className="rewire-impact text-[44px] sm:text-[68px] text-white rewire-slam rewire-slam-d1">
                YOU DON&apos;T WANT
                <br />
                <span style={{ color: '#ff5a3c' }}>THE APP.</span>
              </h1>
              <p className="text-[16px] sm:text-[19px] font-medium text-white/80 rewire-slam rewire-slam-d2">
                Your brain just wants a fast escape from boredom or stress.
              </p>
            </div>
          )}

          {/* SCENE 2: Animated Dopamine Spike & Crash */}
          {scene.id === 2 && (
            <div className="space-y-5">
              <h1 className="rewire-impact text-[40px] sm:text-[62px] text-white rewire-slam rewire-slam-d1">
                FEELS GOOD <span style={{ color: '#ff5a3c' }}>BEFORE.</span>
                <br />
                <span className="text-white/55">EMPTY AFTER.</span>
              </h1>

              {/* Self-drawing spike & crash visual */}
              <svg viewBox="0 0 340 96" className="w-full max-w-md mx-auto h-[88px]" aria-hidden="true">
                <line x1="0" y1="54" x2="340" y2="54" stroke="rgba(255,255,255,0.2)" strokeDasharray="4 4" />
                <path
                  d="M 8 54 C 65 54, 92 8, 128 8 C 164 8, 186 88, 232 88 C 270 88, 296 62, 332 58"
                  fill="none"
                  stroke="#ff5a3c"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  className="rewire-draw-spike"
                />
              </svg>

              <p className="text-[15px] sm:text-[18px] font-medium text-white/75 rewire-slam rewire-slam-d2">
                That empty drop makes you chase one more hit.
              </p>
            </div>
          )}

          {/* SCENE 3: 4-Step Loop Beat Slam */}
          {scene.id === 3 && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                <div className="py-4 px-3 rounded-2xl bg-white/8 border border-white/15 rewire-beat-1">
                  <span className="rewire-impact text-[28px] sm:text-[34px] text-white">1. SEE IT</span>
                </div>
                <div className="py-4 px-3 rounded-2xl bg-white/8 border border-white/15 rewire-beat-2">
                  <span className="rewire-impact text-[28px] sm:text-[34px] text-[#ff5a3c]">2. WANT IT</span>
                </div>
                <div className="py-4 px-3 rounded-2xl bg-white/8 border border-white/15 rewire-beat-3">
                  <span className="rewire-impact text-[28px] sm:text-[34px] text-white">3. DO IT</span>
                </div>
                <div className="py-4 px-3 rounded-2xl bg-white/8 border border-white/15 rewire-beat-4">
                  <span className="rewire-impact text-[28px] sm:text-[34px] text-[#fbbf24]">4. REPEAT</span>
                </div>
              </div>
              <p className="text-[16px] sm:text-[18px] font-medium text-white/80 rewire-slam rewire-slam-d2">
                Break just ONE step, and the habit dies.
              </p>
            </div>
          )}

          {/* SCENE 4: Rule 1 */}
          {scene.id === 4 && (
            <div className="space-y-4">
              <h1 className="rewire-impact text-[52px] sm:text-[80px] text-white rewire-slam rewire-slam-d1">
                HIDE <span style={{ color: '#f5c26b' }}>IT.</span>
              </h1>
              <p className="text-[17px] sm:text-[20px] font-medium text-white/85 max-w-md mx-auto rewire-slam rewire-slam-d2">
                Put your phone in another room. If your eyes don&apos;t see it, your brain won&apos;t crave it.
              </p>
            </div>
          )}

          {/* SCENE 5: Rule 2 */}
          {scene.id === 5 && (
            <div className="space-y-4">
              <h1 className="rewire-impact text-[46px] sm:text-[74px] text-white rewire-slam rewire-slam-d1">
                MAKE IT <span style={{ color: '#f5c26b' }}>HARD.</span>
              </h1>
              <p className="text-[17px] sm:text-[20px] font-medium text-white/85 max-w-md mx-auto rewire-slam rewire-slam-d2">
                Log out. Hide the app. Just 20 seconds of extra effort wakes up your real mind.
              </p>
            </div>
          )}

          {/* SCENE 6: Rule 3 */}
          {scene.id === 6 && (
            <div className="space-y-4">
              <h1 className="rewire-impact text-[50px] sm:text-[78px] text-white rewire-slam rewire-slam-d1">
                SWAP <span style={{ color: '#34d399' }}>IT.</span>
              </h1>
              <p className="text-[17px] sm:text-[20px] font-medium text-white/85 max-w-md mx-auto rewire-slam rewire-slam-d2">
                Never sit still fighting an urge. Drink water, stand up, or start 2 minutes of real work.
              </p>
            </div>
          )}

          {/* SCENE 7: Finale */}
          {scene.id === 7 && (
            <div className="space-y-5">
              <h1 className="rewire-impact text-[48px] sm:text-[76px] text-white rewire-slam rewire-slam-d1">
                BREAK THE LOOP.
                <br />
                <span style={{ color: '#fbbf24' }}>OWN YOUR MIND.</span>
              </h1>
              <p className="text-[16px] sm:text-[18px] font-medium text-white/80 rewire-slam rewire-slam-d2">
                Every time you say no, you build a stronger brain.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar: Replay / Done when finished, or subtle tap hint while playing */}
      <div
        className="relative z-20 px-6 pb-6 max-w-md w-full mx-auto text-center"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 1.5rem))' }}
      >
        {finished ? (
          <div className="flex items-center justify-center gap-3 rewire-slam">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 min-h-[48px] px-6 rounded-full bg-white text-black text-[13px] font-extrabold tracking-wider uppercase cursor-pointer"
            >
              Start Rewiring
            </button>
            <button
              type="button"
              onClick={() => jumpToScene(0)}
              className="min-h-[48px] px-4 rounded-full bg-white/12 border border-white/25 text-white text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Replay
            </button>
          </div>
        ) : (
          <p className="rewire-kicker text-[9.5px] text-white/45">
            {paused ? 'PAUSED · TAP CENTER TO RESUME' : 'TAP CENTER TO PAUSE · TAP EDGES TO SKIP'}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
});
