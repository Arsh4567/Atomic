import { memo, useEffect, useMemo, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';
import { getFocusAudioEngine, type SoundscapeMode } from '../services/focusAudio';
import { getSessionLocalDate } from '../services/focusService';
import type { AuthRole } from '../services/permissions';
import type { FocusSessionRecord, FocusSoundPreset } from '../types';
import { formatDateKey } from '../engine/eloEngine';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteSession: (record: FocusSessionRecord) => void;
  onUpdateResumeNote?: (sessionId: string, note: string) => void;
}

const PRESETS = [
  { minutes: 15, label: '15 min', sub: 'Quick start' },
  { minutes: 25, label: '25 min', sub: 'Classic study' },
  { minutes: 50, label: '50 min', sub: 'Deep block' },
] as const;

const SOUND_OPTIONS: { id: FocusSoundPreset; label: string }[] = [
  { id: 'none', label: 'Silent' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'pink', label: 'Soft Rain' },
  { id: 'gamma_40hz', label: '40Hz Focus' },
];

function formatTimer(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const FocusView = memo(function FocusView({
  sessions,
  onCompleteSession,
}: FocusViewProps) {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(25);
  const [taskName, setTaskName] = useState<string>('');
  const [soundPreset, setSoundPreset] = useState<FocusSoundPreset>('none');
  const [volume, setVolume] = useState<number>(0.45);
  const [justFinished, setJustFinished] = useState<boolean>(false);

  const totalSeconds = selectedMinutes * 60;

  const { secondsLeft, running, start, pause, reset } = useCountdown({
    initialSeconds: totalSeconds,
    onComplete: () => {
      const audio = getFocusAudioEngine();
      audio.stopSoundscape();
      audio.playChime('complete', true);
      setJustFinished(true);
      onCompleteSession({
        id: `focus_${Date.now().toString(36)}`,
        completedAt: new Date().toISOString(),
        durationMinutes: selectedMinutes,
        intention: taskName.trim() || `${selectedMinutes} min study block`,
        status: 'completed',
        kind: 'focus',
        soundPreset,
      });
    },
  });

  // Reset countdown cleanly when preset duration changes while idle
  useEffect(() => {
    reset(selectedMinutes * 60);
    setJustFinished(false);
  }, [selectedMinutes, reset]);

  // Keep Web Audio soundscape synced with running state & selected preset
  useEffect(() => {
    const audio = getFocusAudioEngine();
    if (running && soundPreset !== 'none') {
      audio.startSoundscape(soundPreset as SoundscapeMode, volume);
    } else {
      audio.stopSoundscape();
    }
    return () => {
      audio.stopSoundscape();
    };
  }, [running, soundPreset]);

  useEffect(() => {
    getFocusAudioEngine().setVolume(volume);
  }, [volume]);

  const handleToggleRun = () => {
    const audio = getFocusAudioEngine();
    audio.unlock();
    if (running) {
      pause();
    } else {
      const restarting = justFinished || secondsLeft <= 0;
      setJustFinished(false);
      if (restarting || secondsLeft === totalSeconds) {
        audio.playChime('start', true);
      }
      if (restarting) {
        start(totalSeconds);
      } else {
        start();
      }
    }
  };

  const handleReset = () => {
    pause();
    getFocusAudioEngine().stopSoundscape();
    reset(selectedMinutes * 60);
    setJustFinished(false);
  };

  const todayKey = formatDateKey();
  const { todayMinutes, recentSessions } = useMemo(() => {
    const valid = sessions.filter((s) => s.status !== 'abandoned' && s.kind !== 'nsdr');
    const mins = valid
      .filter((s) => getSessionLocalDate(s) === todayKey)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return { todayMinutes: mins, recentSessions: valid.slice(0, 3) };
  }, [sessions, todayKey]);

  const elapsed = Math.max(0, totalSeconds - secondsLeft);
  const progress = totalSeconds > 0 ? Math.min(1, elapsed / totalSeconds) : 0;
  const ringRadius = 86;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);

  return (
    <div className="space-y-5 animate-panel-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/focus-timer.webp"
            alt="Study focus timer"
            width={44}
            height={44}
            className="w-11 h-11 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Study Focus
            </h1>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              One task. Phone down. Zero distractions.
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[11.5px] font-semibold num shrink-0">
          {todayMinutes}m today
        </span>
      </header>

      {/* Main Timer Card */}
      <section className="calm-card rounded-2xl p-5 sm:p-6 space-y-5">
        {/* Preset Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
          {PRESETS.map((p) => {
            const active = selectedMinutes === p.minutes;
            return (
              <button
                key={p.minutes}
                type="button"
                disabled={running}
                onClick={() => setSelectedMinutes(p.minutes)}
                className={`min-h-[38px] rounded-lg text-[12.5px] font-medium transition-ui border ${
                  active
                    ? 'segment-active'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                } ${running ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Single Task Input */}
        <input
          type="text"
          maxLength={80}
          placeholder="What are you studying or working on?"
          value={taskName}
          onChange={(e) => setTaskName(e.target.value)}
          className="calm-input w-full min-h-[42px] rounded-xl px-3.5 text-[13.5px] text-center"
        />

        {/* Circular Timer Ring */}
        <div className="flex flex-col items-center py-2">
          <div className="relative w-52 h-52 flex items-center justify-center">
            <svg className="w-52 h-52 -rotate-90" viewBox="0 0 200 200" aria-hidden="true">
              <circle
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke="var(--ring-track)"
                strokeWidth="7"
              />
              <circle
                cx="100"
                cy="100"
                r={ringRadius}
                fill="none"
                stroke="var(--sage)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-500 ease-linear"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="num text-[42px] font-semibold tracking-[-0.04em] text-[var(--ink)] leading-none">
                {formatTimer(secondsLeft)}
              </span>
              <span className="text-[12px] font-medium text-[var(--ink-muted)] mt-2">
                {justFinished
                  ? 'Session complete!'
                  : running
                  ? 'Stay locked in'
                  : 'Press Start to begin'}
              </span>
            </div>
          </div>
        </div>

        {/* Play / Pause / Reset Controls */}
        <div className="flex items-center justify-center gap-2.5 max-w-xs mx-auto">
          <button
            type="button"
            onClick={handleToggleRun}
            className="flex-1 min-h-[46px] px-6 rounded-xl calm-btn-primary text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {running ? (
              <>
                <Pause className="w-4 h-4" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                {elapsed > 0 && !justFinished ? 'Resume' : 'Start Focus'}
              </>
            )}
          </button>

          {(elapsed > 0 || justFinished) && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="min-h-[46px] w-12 rounded-xl calm-btn-secondary flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Focus Sound Bar */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold text-[var(--ink)] flex items-center gap-2">
            {soundPreset === 'none' ? (
              <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--sage)]" />
            )}
            Focus Sound
          </h2>
          <span className="text-[11.5px] text-[var(--ink-muted)]">
            Plays automatically while timer runs
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SOUND_OPTIONS.map((opt) => {
            const active = soundPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  getFocusAudioEngine().unlock();
                  setSoundPreset(opt.id);
                }}
                className={`min-h-[36px] px-3 rounded-xl text-[12.5px] font-medium border transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                    : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {soundPreset !== 'none' && (
          <div className="flex items-center gap-3 pt-1">
            <span className="text-[12px] text-[var(--ink-muted)]">Volume</span>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="focus-range flex-1"
              aria-label="Focus sound volume"
            />
            <span className="num text-[11.5px] text-[var(--ink-muted)] w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        )}
      </section>

      {/* Recent Completed Sessions */}
      {recentSessions.length > 0 && (
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-2.5">
          <h2 className="text-[13px] font-semibold text-[var(--ink-secondary)]">
            Recent sessions
          </h2>
          <div className="space-y-2">
            {recentSessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--inset-well)] px-3.5 py-2.5 border border-[var(--border-subtle)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Check className="w-3.5 h-3.5 text-[var(--sage)] shrink-0" strokeWidth={2.5} />
                  <span className="text-[13px] text-[var(--ink)] truncate">{s.intention}</span>
                </div>
                <span className="num text-[12px] font-medium text-[var(--ink-muted)] shrink-0">
                  {s.durationMinutes} min
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});
