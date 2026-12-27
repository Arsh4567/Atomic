import { memo, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDateKey } from '../engine/eloEngine';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { REWIRE_CHAPTERS } from '../data/rewireContent';
import { rewireAudio } from '../services/rewireAudio';
import type { UrgeLogEntry } from '../types';
import { RewireCosmosCanvas } from './rewire/RewireCosmosCanvas';
import { DopamineWave3D } from './rewire/DopamineWave3D';
import { HabitLoopOrbit3D } from './rewire/HabitLoopOrbit3D';
import { AtomicLawsDeck3D } from './rewire/AtomicLawsDeck3D';
import { NeuroplasticityBridge3D } from './rewire/NeuroplasticityBridge3D';

interface UrgeSosViewProps {
  logs: UrgeLogEntry[];
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
  onOpenInterceptor?: () => void;
}

export const UrgeSosView = memo(function UrgeSosView({
  logs,
  todayDate,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
}: UrgeSosViewProps) {
  const [stage, setStage] = useState(0);
  const [warpPulse, setWarpPulse] = useState(0);
  const [soundOn, setSoundOn] = useState<boolean>(() => rewireAudio.isEnabled());
  const prefersReducedMotion = usePrefersReducedMotion();

  // Stop ambient space drone cleanly when leaving the Rewire tab
  useEffect(() => {
    return () => {
      rewireAudio.dispose();
    };
  }, []);

  const activeDate = todayDate ?? formatDateKey();
  const totalRewired = useMemo(
    () => logs.filter((l) => l.outcome === 'surfed' || l.outcome === 'redirected').length,
    [logs]
  );

  const rewiredToday = useMemo(() => {
    return logs.filter((l) => {
      const dt = new Date(l.timestamp);
      const localDay = Number.isNaN(dt.getTime()) ? l.timestamp.slice(0, 10) : formatDateKey(dt);
      return localDay === activeDate && (l.outcome === 'surfed' || l.outcome === 'redirected');
    }).length;
  }, [logs, activeDate]);

  const currentChapter = REWIRE_CHAPTERS[stage] ?? REWIRE_CHAPTERS[0];

  const goToStage = (nextStage: number, isPortalEntry = false) => {
    const clamped = Math.max(0, Math.min(REWIRE_CHAPTERS.length - 1, nextStage));
    setStage(clamped);
    setWarpPulse((w) => w + 1);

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
  };

  const handleToggleSound = () => {
    const next = rewireAudio.toggleEnabled();
    setSoundOn(next);
    if (next && stage > 0) {
      rewireAudio.startAmbient();
    }
  };

  const handleCommitRewire = (loopName: string, frictionMove: string) => {
    const entry: UrgeLogEntry = {
      id: `rewire_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      trigger: loopName,
      outcome: 'surfed',
      durationSeconds: 30,
      targetApp: loopName,
      eventOutcome: 'surfed',
      positiveCargoAction: frictionMove,
    };
    onLogUrge(entry);
  };

  const nebulaBg = `radial-gradient(circle at 22% 18%, rgba(${currentChapter.rgbPrimary.join(',')}, 0.28) 0%, transparent 52%), radial-gradient(circle at 80% 78%, rgba(${currentChapter.rgbSecondary.join(',')}, 0.24) 0%, transparent 54%)`;

  return (
    <div className="rewire-chamber min-h-[580px] sm:min-h-[640px] flex flex-col">
      {/* 3D Perspective Neural Cosmos Background */}
      <RewireCosmosCanvas
        stage={stage}
        reducedMotion={prefersReducedMotion}
        warpPulse={warpPulse}
      />

      {/* Dynamic Chapter-Reactive Nebula Glow */}
      <div
        aria-hidden="true"
        className="rewire-nebula-glow"
        style={{ background: nebulaBg }}
      />

      {/* Foreground Content */}
      <div className="relative z-10 flex-1 flex flex-col p-4 sm:p-6 gap-5">
        {/* Top Floating HUD */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/20 shrink-0"
              style={{
                background: `linear-gradient(135deg, ${currentChapter.accent}35, rgba(15,23,42,0.85))`,
                boxShadow: `0 0 20px ${currentChapter.accent}45`,
              }}
            >
              <Brain className="w-4.5 h-4.5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-bold tracking-[0.14em] uppercase text-white">
                  REWIRE
                </span>
                {rewiredToday > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-bold">
                    {rewiredToday} today
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Atomic Habits · Neuroscience Engine
              </p>
            </div>
          </div>

          {/* Premium Audio Toggle */}
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Mute Rewire sound effects' : 'Enable Rewire sound effects'}
            className={`min-h-[36px] px-3 rounded-full border text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              soundOn
                ? 'bg-sky-500/18 border-sky-400/45 text-sky-100'
                : 'bg-white/6 border-white/15 text-slate-400 hover:text-slate-200'
            }`}
          >
            {soundOn ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                <span>Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Muted</span>
              </>
            )}
          </button>
        </header>

        {/* Interactive Chapter Warp Rail */}
        <nav aria-label="Rewire chapters" className="grid grid-cols-5 gap-1.5">
          {REWIRE_CHAPTERS.map((chap) => {
            const active = chap.id === stage;
            const passed = chap.id < stage;
            return (
              <button
                key={chap.id}
                type="button"
                onClick={() => goToStage(chap.id, stage === 0 && chap.id > 0)}
                className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                  active
                    ? 'bg-white/14 border-white/35 text-white shadow-sm'
                    : passed
                    ? 'bg-white/6 border-white/15 text-slate-200 hover:bg-white/10'
                    : 'bg-slate-950/45 border-white/8 text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className="block text-[9.5px] font-bold tracking-widest"
                  style={{ color: active ? chap.accent : undefined }}
                >
                  {chap.code}
                </span>
                <span className="block text-[11px] font-semibold truncate mt-0.5">
                  {chap.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Active 3D Stage Content */}
        <div key={stage} className="flex-1 flex flex-col justify-center rewire-stage-enter">
          {/* STAGE 0: THE PORTAL */}
          {stage === 0 && (
            <section className="flex flex-col items-center text-center py-3 sm:py-6 space-y-6">
              {/* 3D Holographic Gyro Core */}
              <div className="rewire-gyro-scene" aria-hidden="true">
                <div className="rewire-gyro-stage">
                  <div className="rewire-gyro-ring rewire-gyro-ring-1" />
                  <div className="rewire-gyro-ring rewire-gyro-ring-2" />
                  <div className="rewire-gyro-ring rewire-gyro-ring-3" />
                  <div className="rewire-gyro-core" />
                </div>
              </div>

              <div className="space-y-2.5 max-w-md">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-300">
                  Step Inside Your Mind
                </p>
                <h1 className="text-[26px] sm:text-[32px] font-extrabold tracking-[-0.03em] text-white leading-[1.12]">
                  You are not weak. Your brain is running an old loop.
                </h1>
                <p className="text-[13.5px] sm:text-[14.5px] text-slate-300 leading-relaxed">
                  See why bad habits hijack your focus through neuroscience, then break any habit permanently using the 4 Laws of Atomic Habits.
                </p>
              </div>

              <div className="w-full max-w-xs space-y-2.5">
                <button
                  type="button"
                  onClick={() => goToStage(1, true)}
                  className="w-full min-h-[50px] px-6 rounded-2xl rewire-cta-primary text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4.5 h-4.5" />
                  Enter Rewire World
                  <ArrowRight className="w-4.5 h-4.5" />
                </button>
                <p className="text-[11.5px] text-slate-400">
                  Best experienced with sound on · 4 interactive 3D scenes
                </p>
              </div>
            </section>
          )}

          {/* STAGE 1: THE DOPAMINE LIE */}
          {stage === 1 && (
            <section className="space-y-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-rose-300">
                  Chapter 01 · Why Bad Habits Feel Impossible To Stop
                </p>
                <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-white leading-tight">
                  The Dopamine Lie
                </h2>
                <p className="text-[13.5px] text-slate-300 leading-relaxed">
                  Most people think dopamine is the chemical of pleasure. Neuroscience proves it is actually the chemical of <strong className="text-white">craving and anticipation</strong>.
                </p>
              </div>

              <DopamineWave3D reducedMotion={prefersReducedMotion} />

              <div className="rewire-glass rounded-2xl p-4 space-y-2 border-rose-400/30">
                <p className="text-[13px] font-bold text-white">
                  The Trap: Why you feel empty right after scrolling
                </p>
                <p className="text-[13px] text-slate-300 leading-relaxed">
                  Your dopamine hits its peak <strong className="text-rose-200">before</strong> you even open the app. The moment you give in, dopamine drops below normal. That hollow feeling tricks your brain into chasing one more hit just to feel okay again.
                </p>
              </div>
            </section>
          )}

          {/* STAGE 2: THE 4-STEP HABIT LOOP */}
          {stage === 2 && (
            <section className="space-y-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-purple-300">
                  Chapter 02 · How Autopilot Hijacks Your Day
                </p>
                <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-white leading-tight">
                  The 4-Step Habit Loop
                </h2>
                <p className="text-[13.5px] text-slate-300 leading-relaxed">
                  Every bad habit runs on the exact same 4-stage neural circuit. You do not need superhero willpower. Break <strong className="text-white">one single link</strong> and the whole machine stops.
                </p>
              </div>

              <HabitLoopOrbit3D reducedMotion={prefersReducedMotion} />
            </section>
          )}

          {/* STAGE 3: ATOMIC HABITS 4 LAWS INVERTED */}
          {stage === 3 && (
            <section className="space-y-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                  Chapter 03 · How To Quit Any Bad Habit
                </p>
                <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-white leading-tight">
                  The 4 Laws of Atomic Habits (Inverted)
                </h2>
                <p className="text-[13.5px] text-slate-300 leading-relaxed">
                  James Clear proved that winners do not rely on willpower. They redesign their environment so bad habits starve automatically.
                </p>
              </div>

              <AtomicLawsDeck3D />
            </section>
          )}

          {/* STAGE 4: NEUROPLASTICITY & REWIRE BLUEPRINT */}
          {stage === 4 && (
            <section className="space-y-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                  Chapter 04 · Permanent Brain Change
                </p>
                <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] text-white leading-tight">
                  Rewire Your Neural Highway
                </h2>
                <p className="text-[13.5px] text-slate-300 leading-relaxed">
                  You never erase an old habit wire overnight. You build a stronger, brighter road right beside it until your brain chooses the new identity on autopilot.
                </p>
              </div>

              <NeuroplasticityBridge3D
                totalRewired={totalRewired}
                initialLoop={initialTrigger}
                onCommitRewire={handleCommitRewire}
                onGoToFocus={onGoToFocus}
              />
            </section>
          )}
        </div>

        {/* Bottom Chapter Stepper */}
        {stage > 0 && (
          <footer className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => goToStage(stage - 1)}
              className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 text-[13px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            <span className="text-[11.5px] font-semibold text-slate-400">
              Scene {stage} of {REWIRE_CHAPTERS.length - 1}
            </span>

            {stage < REWIRE_CHAPTERS.length - 1 ? (
              <button
                type="button"
                onClick={() => goToStage(stage + 1)}
                className="min-h-[42px] px-4 rounded-xl rewire-cta-primary text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                Next Scene
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStage(0)}
                className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-[13px] font-semibold cursor-pointer"
              >
                Replay Portal
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
});
