import { memo, useMemo, useState } from 'react';
import { ArrowRight, Check, Play, Sparkles, Waves } from 'lucide-react';
import { formatDateKey } from '../engine/eloEngine';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { REWIRE_LOOPS } from '../data/rewireContent';
import { pickDayOneVoice, pickLetterFromPast } from '../services/manifestation';
import type { UrgeLogEntry, VoiceNoteMeta } from '../types';
import { PastSelfCard } from './manifestation/PastSelfCard';
import { RewireCinemaFilm } from './rewire/RewireCinemaFilm';
import { SkyScene } from './sky/SkyScene';

interface UrgeSosViewProps {
  logs: UrgeLogEntry[];
  voiceNotes?: VoiceNoteMeta[];
  userId?: string | null;
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
  onOpenManifestation?: () => void;
  onExit?: () => void;
  onOpenInterceptor?: () => void;
  onStartWave: () => void;
}

const SIMPLE_RULES = [
  {
    num: '01',
    title: 'Hide the trigger',
    desc: 'Put your phone in another room. If you do not see it, you stop craving it.',
  },
  {
    num: '02',
    title: 'Add 20 seconds of effort',
    desc: 'Log out or remove the app from your home screen. Extra effort breaks autopilot.',
  },
  {
    num: '03',
    title: 'Swap the action right away',
    desc: 'Stand up, drink water, or start 2 minutes of study so your mind shifts fast.',
  },
] as const;

/** High on the right, clear of the text on a narrow phone */
const MOON = [0.87, 0.98] as const;

export const UrgeSosView = memo(function UrgeSosView({
  logs,
  voiceNotes = [],
  userId = null,
  todayDate,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
  onOpenManifestation,
  onStartWave,
}: UrgeSosViewProps) {
  const [filmOpen, setFilmOpen] = useState(false);
  const [selectedLoop, setSelectedLoop] = useState<string>(initialTrigger || REWIRE_LOOPS[0]);
  const [loggedWin, setLoggedWin] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  const dayOneVoice = useMemo(() => pickDayOneVoice(voiceNotes), [voiceNotes]);
  const letterFromPast = useMemo(() => pickLetterFromPast(voiceNotes), [voiceNotes]);

  const activeDate = todayDate ?? formatDateKey();
  const wonToday = useMemo(() => {
    return logs.filter((l) => {
      const dt = new Date(l.timestamp);
      const localDay = Number.isNaN(dt.getTime()) ? l.timestamp.slice(0, 10) : formatDateKey(dt);
      return localDay === activeDate && (l.outcome === 'surfed' || l.outcome === 'redirected');
    }).length;
  }, [logs, activeDate]);

  const handleLogWin = () => {
    const entry: UrgeLogEntry = {
      id: `rewire_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      trigger: selectedLoop,
      outcome: 'surfed',
      durationSeconds: 26,
      targetApp: selectedLoop,
      eventOutcome: 'surfed',
      positiveCargoAction: 'Broke the loop in Rewire',
    };
    onLogUrge(entry);
    setLoggedWin(true);
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <header className="flex items-end justify-between gap-3">
        <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight text-[var(--ink)]">Neuron</h1>
        {wonToday > 0 && (
          <p className="text-[14px] font-semibold text-[var(--sage-strong)] num shrink-0">
            {wonToday} beaten today
          </p>
        )}
      </header>

      <section className="quit-sky" aria-labelledby="wave-start">
        <SkyScene light={0.2} horizon={0.2} moon={MOON} />
        <div aria-hidden="true" className="quit-sky-shade" />
        <div className="relative z-10 p-6 sm:p-9 min-h-[340px] flex flex-col justify-between gap-8">
          <div>
            <h2 id="wave-start" className="sky-title text-[36px] sm:text-[52px]">
              It will pass. Ride it out.
            </h2>
            <p className="text-[16.5px] leading-relaxed mt-3 max-w-sm">
              Three minutes, slow breathing, nothing to win. Start as soon as you feel the pull.
            </p>
          </div>
          <button type="button" onClick={onStartWave} data-testid="start-wave" data-tour-page="urge-wave" className="sky-btn w-full sm:w-auto sm:self-start sm:px-10">
            <Waves className="w-5 h-5" aria-hidden="true" />
            Start the wave
          </button>
        </div>
      </section>

      <PastSelfCard
        dayOneVoice={dayOneVoice}
        letter={letterFromPast}
        userId={userId}
        onOpenManifestation={onOpenManifestation}
      />

      {/* Optional 26-Second Full-Screen Cinema Experience Card */}
      <section className="relative overflow-hidden rounded-2xl bg-[#07070b] text-white p-5 sm:p-6 border border-white/12 shadow-xl">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 85% 20%, rgba(255, 90, 60, 0.34), transparent 55%), radial-gradient(circle at 15% 85%, rgba(251, 191, 36, 0.2), transparent 50%)',
          }}
        />

        <div className="relative z-10 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="rewire-kicker text-[10px] text-amber-300">
              26-SECOND FILM
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-semibold text-white/80">
              With sound
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="rewire-impact text-[26px] sm:text-[34px] text-white leading-[0.98]">
              WHY YOU CAN&apos;T STOP.
              <br />
              <span className="text-white/60">AND HOW TO QUIT.</span>
            </h2>
            <p className="text-[13px] text-white/75 max-w-md leading-relaxed">
              A fast 26-second visual film that shows how bad habits trick your brain and the 3 simple rules to break them.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setFilmOpen(true)}
            className="min-h-[46px] px-5 rounded-full bg-white text-black hover:bg-white/90 text-[13px] font-extrabold tracking-wide uppercase inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Watch 26s Film
          </button>
        </div>
      </section>

      {/* 3 Beginner-Friendly Rules (Always Visible Without Watching Film) */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 className="text-[14px] font-semibold text-[var(--ink)]">
          3 simple rules to quit any bad habit
        </h2>
        <div className="space-y-2.5">
          {SIMPLE_RULES.map((rule) => (
            <div
              key={rule.num}
              className="flex items-start gap-3 p-3 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)]"
            >
              <span className="text-[11px] font-bold text-[var(--terracotta)] mt-0.5 shrink-0 num">
                {rule.num}
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[var(--ink)] leading-snug">
                  {rule.title}
                </p>
                <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                  {rule.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Instant Loop Breaker Log (Zero 1-Minute Timer!) */}
      {loggedWin ? (
        <section className="calm-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-[var(--sage-border)]">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-[var(--sage-strong)] shrink-0 mt-0.5" />
            <div>
              <p className="text-[14.5px] font-semibold text-[var(--ink)]">
                Loop broken. Instant XP &amp; Coins added.
              </p>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                Lock this win in with a quick Focus session.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToFocus}
              className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Start Focus
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLoggedWin(false)}
              className="min-h-[40px] px-3 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
            >
              Log Another
            </button>
          </div>
        </section>
      ) : (
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">
            Beat an urge just now? Log it here
          </h2>
          <div className="flex flex-wrap gap-2">
            {REWIRE_LOOPS.map((loop) => {
              const active = selectedLoop === loop;
              return (
                <button
                  key={loop}
                  type="button"
                  onClick={() => setSelectedLoop(loop)}
                  className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-medium border transition-ui cursor-pointer ${
                    active
                      ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {loop}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleLogWin}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--sage-strong)] hover:bg-[var(--sage-strong)] text-[var(--ink-on-accent)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer"
          >
            <Check className="w-4 h-4" strokeWidth={2.5} />
            I Broke The Loop
          </button>
        </section>
      )}

      {/* True Full-Screen Auto-Playing 26s Film Portal */}
      <RewireCinemaFilm
        open={filmOpen}
        reducedMotion={prefersReducedMotion}
        onClose={() => setFilmOpen(false)}
      />
    </div>
  );
});
