import { memo, useCallback, useEffect, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { REWIRE_ACTS } from '../data/rewireContent';
import { rewireAudio } from '../services/rewireAudio';
import type { UrgeLogEntry } from '../types';
import { ObsidianFluidShader } from './rewire/ObsidianFluidShader';
import { SilkOscilloscope } from './rewire/SilkOscilloscope';
import { MercuryLoopDial } from './rewire/MercuryLoopDial';
import { MonolithLaws } from './rewire/MonolithLaws';
import { FilamentForge } from './rewire/FilamentForge';

interface UrgeSosViewProps {
  logs: UrgeLogEntry[];
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
  onExit?: () => void;
  onOpenInterceptor?: () => void;
}

export const UrgeSosView = memo(function UrgeSosView({
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
  onExit,
}: UrgeSosViewProps) {
  const [act, setAct] = useState(0);
  const [warpTrigger, setWarpTrigger] = useState(0);
  const [intensity, setIntensity] = useState(0);
  const [soundOn, setSoundOn] = useState<boolean>(() => rewireAudio.isEnabled());
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onExit) {
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      rewireAudio.dispose();
    };
  }, [onExit]);

  const goToAct = useCallback(
    (next: number, isPortalEntry = false) => {
      const clamped = Math.max(0, Math.min(REWIRE_ACTS.length - 1, next));
      setAct(clamped);
      setIntensity(0);
      setWarpTrigger((w) => w + 1);

      if (soundOn) {
        if (isPortalEntry) {
          rewireAudio.play('portal');
          rewireAudio.startAmbient();
        } else {
          rewireAudio.play('chapter');
          if (clamped > 0 && !rewireAudio.isAmbientActive()) {
            rewireAudio.startAmbient();
          }
        }
      }
    },
    [soundOn]
  );

  const handleToggleSound = () => {
    const next = rewireAudio.toggleEnabled();
    setSoundOn(next);
    if (next && act > 0) {
      rewireAudio.startAmbient();
    }
  };

  const handleExit = useCallback(() => {
    rewireAudio.dispose();
    if (onExit) {
      onExit();
    } else {
      onGoToFocus();
    }
  }, [onExit, onGoToFocus]);

  const handleCommitRewire = useCallback(
    (loopName: string) => {
      const entry: UrgeLogEntry = {
        id: `rewire_${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        trigger: loopName,
        outcome: 'surfed',
        durationSeconds: 30,
        targetApp: loopName,
        eventOutcome: 'surfed',
        positiveCargoAction: 'Forged new neural wire in Rewire',
      };
      onLogUrge(entry);
    },
    [onLogUrge]
  );

  const currentAct = REWIRE_ACTS[act] ?? REWIRE_ACTS[0];

  return (
    <div className="rewire-fullscreen flex flex-col">
      {/* Real-Time WebGL Liquid Obsidian Shader */}
      <ObsidianFluidShader
        act={act}
        intensity={intensity}
        warpTrigger={warpTrigger}
        reducedMotion={prefersReducedMotion}
      />

      {/* Foreground Cinema Layer */}
      <div
        className="relative z-10 flex-1 flex flex-col justify-between px-5 sm:px-10 py-5 sm:py-7 max-w-4xl w-full mx-auto"
        style={{
          paddingTop: 'max(1.25rem, env(safe-area-inset-top, 1.25rem))',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 1.25rem))',
        }}
      >
        {/* Top Architectural Hairline Bar */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="rewire-mono text-[11px] font-semibold text-[#f5f3ee]">REWIRE</span>
            <span className="w-6 h-px bg-[#f5f3ee]/20" aria-hidden="true" />
            <span className="rewire-mono text-[10px] text-[#f5f3ee]/45">
              {currentAct.numeral} · {currentAct.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundOn ? 'Mute audio' : 'Enable audio'}
              className="h-9 px-3 rounded-full border border-[#f5f3ee]/16 bg-[#050507]/35 backdrop-blur-md text-[#f5f3ee]/75 hover:text-[#f5f3ee] hover:border-[#f5f3ee]/40 inline-flex items-center gap-1.5 rewire-mono text-[9.5px] transition-colors cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{soundOn ? 'AUDIO' : 'MUTED'}</span>
            </button>

            <button
              type="button"
              onClick={handleExit}
              aria-label="Exit Rewire"
              className="w-9 h-9 rounded-full border border-[#f5f3ee]/16 bg-[#050507]/35 backdrop-blur-md text-[#f5f3ee]/75 hover:text-[#f5f3ee] hover:border-[#f5f3ee]/40 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Center Monumental Stage */}
        <main key={act} className="flex-1 flex flex-col items-center justify-center py-6">
          {/* ACT 0: THE VOID */}
          {act === 0 && (
            <section className="flex flex-col items-center text-center gap-10 max-w-xl">
              <div className="space-y-2">
                <span className="rewire-mask">
                  <span className="rewire-rise rewire-mono text-[10.5px] text-[#f5f3ee]/50">
                    NEUROSCIENCE · ATOMIC HABITS
                  </span>
                </span>
                <h1 className="rewire-serif italic text-[46px] sm:text-[68px] text-[#f5f3ee] leading-[0.98] pt-2">
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d1">You are not weak.</span>
                  </span>
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d2 text-[#f5f3ee]/65">
                      Your brain is on autopilot.
                    </span>
                  </span>
                </h1>
              </div>

              <button
                type="button"
                onClick={() => goToAct(1, true)}
                className="rewire-magnetic-ring w-32 h-32 flex items-center justify-center cursor-pointer rewire-fade"
              >
                <span className="rewire-halo-pulse" aria-hidden="true" />
                <span className="rewire-mono text-[11px] font-semibold text-[#f5f3ee]">ENTER</span>
              </button>
            </section>
          )}

          {/* ACT 1: THE DOPAMINE LIE */}
          {act === 1 && (
            <section className="w-full flex flex-col items-center text-center gap-7">
              <div className="space-y-1">
                <span className="rewire-mask">
                  <span className="rewire-rise rewire-mono text-[10px] text-[#e85d3f]">
                    01 · WHY YOU CANNOT STOP
                  </span>
                </span>
                <h2 className="rewire-serif italic text-[38px] sm:text-[54px] text-[#f5f3ee] leading-[1.02]">
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d1">Dopamine is not pleasure.</span>
                  </span>
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d2 text-[#f5f3ee]/60">
                      It is the hunger.
                    </span>
                  </span>
                </h2>
              </div>

              <SilkOscilloscope
                reducedMotion={prefersReducedMotion}
                onIntensityChange={setIntensity}
              />
            </section>
          )}

          {/* ACT 2: THE 4-STEP LOOP */}
          {act === 2 && (
            <section className="w-full flex flex-col items-center text-center gap-7">
              <div className="space-y-1">
                <span className="rewire-mask">
                  <span className="rewire-rise rewire-mono text-[10px] text-[#c7d2e0]">
                    02 · THE AUTOPILOT CIRCUIT
                  </span>
                </span>
                <h2 className="rewire-serif italic text-[38px] sm:text-[52px] text-[#f5f3ee] leading-[1.02]">
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d1">Break one link.</span>
                  </span>
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d2 text-[#f5f3ee]/60">
                      The whole loop dies.
                    </span>
                  </span>
                </h2>
              </div>

              <MercuryLoopDial />
            </section>
          )}

          {/* ACT 3: ATOMIC HABITS 4 LAWS */}
          {act === 3 && (
            <section className="w-full flex flex-col items-center text-center gap-4">
              <span className="rewire-mask">
                <span className="rewire-rise rewire-mono text-[10px] text-[#e6c28b]">
                  03 · HOW TO QUIT ANY HABIT
                </span>
              </span>
              <MonolithLaws />
            </section>
          )}

          {/* ACT 4: NEUROPLASTICITY FORGE */}
          {act === 4 && (
            <section className="w-full flex flex-col items-center text-center gap-6">
              <div className="space-y-1">
                <span className="rewire-mask">
                  <span className="rewire-rise rewire-mono text-[10px] text-[#e6c28b]">
                    04 · NEUROPLASTICITY
                  </span>
                </span>
                <h2 className="rewire-serif italic text-[38px] sm:text-[52px] text-[#f5f3ee] leading-[1.02]">
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d1">Starve the old wire.</span>
                  </span>
                  <span className="rewire-mask">
                    <span className="rewire-rise rewire-rise-d2 text-[#f5f3ee]/60">
                      Forge the new one.
                    </span>
                  </span>
                </h2>
              </div>

              <FilamentForge
                initialLoop={initialTrigger}
                reducedMotion={prefersReducedMotion}
                onIntensityChange={setIntensity}
                onCommitRewire={handleCommitRewire}
                onGoToFocus={onGoToFocus}
                onExit={handleExit}
              />
            </section>
          )}
        </main>

        {/* Bottom Architectural Scrubber & Next Control */}
        <footer className="flex items-center justify-between gap-4 pt-3 border-t border-[#f5f3ee]/10">
          <button
            type="button"
            disabled={act === 0}
            onClick={() => goToAct(act - 1)}
            className="rewire-mono text-[10px] text-[#f5f3ee]/60 hover:text-[#f5f3ee] disabled:opacity-20 transition-colors cursor-pointer py-2 pr-3"
          >
            PREV
          </button>

          {/* 5 Minimal Progress Ticks */}
          <div className="flex items-center gap-2.5" role="tablist" aria-label="Rewire acts">
            {REWIRE_ACTS.map((item) => {
              const isCurrent = item.id === act;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={item.label}
                  onClick={() => goToAct(item.id, act === 0 && item.id > 0)}
                  className="py-2 px-1 cursor-pointer group"
                >
                  <span
                    className={`block h-[2px] rounded-full transition-all duration-500 ${
                      isCurrent
                        ? 'w-7 bg-[#f5f3ee]'
                        : 'w-2.5 bg-[#f5f3ee]/25 group-hover:bg-[#f5f3ee]/55'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={act === REWIRE_ACTS.length - 1}
            onClick={() => goToAct(act + 1, act === 0)}
            className="rewire-mono text-[10px] text-[#f5f3ee] hover:opacity-75 disabled:opacity-20 transition-opacity cursor-pointer py-2 pl-3"
          >
            NEXT
          </button>
        </footer>
      </div>
    </div>
  );
});
