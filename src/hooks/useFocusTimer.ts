import { useCallback, useEffect, useRef, useState } from 'react';
import { useCountdown } from './useCountdown';
import { getFocusAudioEngine, type SoundscapeMode } from '../services/focusAudio';
import { sendFocusCompleteNotification } from '../services/reminders';
import type { FocusSessionRecord, FocusSoundPreset } from '../types';

export const MAX_FOCUS_HOURS = 24;
export const MAX_FOCUS_SECONDS = MAX_FOCUS_HOURS * 3600; // 24:00:00 (86,400s)

export interface FocusHMS {
  hours: number;
  minutes: number;
  seconds: number;
}

export interface FocusTimerController {
  selectedSeconds: number;
  selectedMinutes: number;
  taskName: string;
  soundPreset: FocusSoundPreset;
  volume: number;
  justFinished: boolean;
  secondsLeft: number;
  totalSeconds: number;
  running: boolean;
  isSessionInProgress: boolean;
  canStart: boolean;
  setDurationSeconds: (seconds: number) => void;
  selectMinutes: (minutes: number) => void;
  addSeconds: (delta: number) => void;
  setTaskName: (name: string) => void;
  setSoundPreset: (preset: FocusSoundPreset) => void;
  setVolume: (vol: number) => void;
  toggleRun: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  startWithConfig: (opts: {
    seconds: number;
    taskName?: string;
    soundPreset?: FocusSoundPreset;
    autoStart?: boolean;
  }) => void;
}

/** Clamp any raw second count into the valid 0:00:00 – 24:00:00 range. */
export function clampFocusSeconds(totalSec: number): number {
  if (!Number.isFinite(totalSec)) return 0;
  return Math.min(MAX_FOCUS_SECONDS, Math.max(0, Math.round(totalSec)));
}

/** Split total seconds into { hours, minutes, seconds } in 0..24, 0..59, 0..59. */
export function splitFocusHMS(totalSec: number): FocusHMS {
  const safe = clampFocusSeconds(totalSec);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

/** Combine H/M/S inputs cleanly, capping 24h at exactly 24:00:00. */
export function combineFocusHMS(hours: number, minutes: number, seconds: number): number {
  const h = Number.isFinite(hours) ? Math.min(MAX_FOCUS_HOURS, Math.max(0, Math.floor(hours))) : 0;
  if (h >= MAX_FOCUS_HOURS) return MAX_FOCUS_SECONDS;
  const m = Number.isFinite(minutes) ? Math.min(59, Math.max(0, Math.floor(minutes))) : 0;
  const s = Number.isFinite(seconds) ? Math.min(59, Math.max(0, Math.floor(seconds))) : 0;
  return clampFocusSeconds(h * 3600 + m * 60 + s);
}

/** Format clock string: H:MM:SS when >= 1 hour (up to 24:00:00), MM:SS below 1 hour. */
export function formatFocusClock(totalSec: number): string {
  const { hours, minutes, seconds } = splitFocusHMS(totalSec);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Human-readable duration summary (e.g. "24h", "1h 30m", "25m", "45s"). */
export function formatDurationSummary(totalSec: number): string {
  const { hours, minutes, seconds } = splitFocusHMS(totalSec);
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 && hours === 0) parts.push(`${seconds}s`);
  return parts.length > 0 ? parts.join(' ') : '0s';
}

/** Format wall-clock ETA label like "16:45" or "4:45 PM" using user locale. */
export function formatEndsAtTime(secondsLeft: number, nowMs: number = Date.now()): string {
  const target = new Date(nowMs + Math.max(0, Math.round(secondsLeft)) * 1000);
  try {
    return target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
  }
}

export function useFocusTimer(
  onCompleteSession: (record: FocusSessionRecord) => void
): FocusTimerController {
  const [selectedSeconds, setSelectedSeconds] = useState<number>(25 * 60);
  const [taskName, setTaskName] = useState<string>('');
  const [soundPreset, setSoundPresetState] = useState<FocusSoundPreset>('none');
  const [volume, setVolumeState] = useState<number>(0.45);
  const [justFinished, setJustFinished] = useState<boolean>(false);

  const selectedSecondsRef = useRef(selectedSeconds);
  selectedSecondsRef.current = selectedSeconds;
  const taskNameRef = useRef(taskName);
  taskNameRef.current = taskName;
  const soundPresetRef = useRef(soundPreset);
  soundPresetRef.current = soundPreset;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const onCompleteRef = useRef(onCompleteSession);
  onCompleteRef.current = onCompleteSession;

  const totalSeconds = selectedSeconds;
  const selectedMinutes = Math.round(selectedSeconds / 60);

  const { secondsLeft, running, start, pause, reset } = useCountdown({
    initialSeconds: totalSeconds,
    onComplete: () => {
      const audio = getFocusAudioEngine();
      audio.stopSoundscape();
      audio.playChime('complete', true);
      setJustFinished(true);
      const durSec = selectedSecondsRef.current;
      const mins = Math.max(1, Math.round(durSec / 60));
      const label = formatDurationSummary(durSec);
      void sendFocusCompleteNotification(mins);
      onCompleteRef.current({
        id: `focus_${Date.now().toString(36)}`,
        completedAt: new Date().toISOString(),
        durationMinutes: mins,
        intention: taskNameRef.current.trim() || `${label} focus block`,
        status: 'completed',
        kind: 'focus',
        soundPreset: soundPresetRef.current,
      });
    },
  });

  // Keep Web Audio soundscape alive across tab switches while timer runs
  useEffect(() => {
    const audio = getFocusAudioEngine();
    if (running && soundPreset !== 'none') {
      audio.startSoundscape(soundPreset as SoundscapeMode, volumeRef.current);
    } else {
      audio.stopSoundscape();
    }
  }, [running, soundPreset]);

  // Clean up audio only when the entire app unmounts
  useEffect(() => {
    return () => {
      getFocusAudioEngine().stopSoundscape();
    };
  }, []);

  const setVolume = useCallback((vol: number) => {
    setVolumeState(vol);
    getFocusAudioEngine().setVolume(vol);
  }, []);

  const setSoundPreset = useCallback((preset: FocusSoundPreset) => {
    getFocusAudioEngine().unlock();
    setSoundPresetState(preset);
  }, []);

  const setDurationSeconds = useCallback(
    (seconds: number) => {
      if (running) return;
      const clamped = clampFocusSeconds(seconds);
      setSelectedSeconds(clamped);
      reset(clamped);
      setJustFinished(false);
    },
    [running, reset]
  );

  const selectMinutes = useCallback(
    (minutes: number) => {
      setDurationSeconds(minutes * 60);
    },
    [setDurationSeconds]
  );

  const addSeconds = useCallback(
    (delta: number) => {
      if (running) return;
      const next = clampFocusSeconds(selectedSecondsRef.current + delta);
      setSelectedSeconds(next);
      reset(next);
      setJustFinished(false);
    },
    [running, reset]
  );

  const toggleRun = useCallback(() => {
    const audio = getFocusAudioEngine();
    audio.unlock();
    if (running) {
      pause();
    } else {
      const targetTotal = selectedSecondsRef.current;
      if (targetTotal <= 0) return;
      const restarting = justFinished || secondsLeft <= 0;
      setJustFinished(false);
      if (restarting || secondsLeft === targetTotal) {
        audio.playChime('start', true);
      }
      if (restarting) {
        start(targetTotal);
      } else {
        start();
      }
    }
  }, [running, pause, justFinished, secondsLeft, start]);

  const pauseTimer = useCallback(() => {
    if (running) pause();
  }, [running, pause]);

  const resumeTimer = useCallback(() => {
    if (running) return;
    const targetTotal = selectedSecondsRef.current;
    if (targetTotal <= 0) return;
    const audio = getFocusAudioEngine();
    audio.unlock();
    const restarting = justFinished || secondsLeft <= 0;
    setJustFinished(false);
    if (restarting || secondsLeft === targetTotal) {
      audio.playChime('start', true);
    }
    if (restarting) {
      start(targetTotal);
    } else {
      start();
    }
  }, [running, justFinished, secondsLeft, start]);

  const startWithConfig = useCallback(
    (opts: {
      seconds: number;
      taskName?: string;
      soundPreset?: FocusSoundPreset;
      autoStart?: boolean;
    }) => {
      const clamped = clampFocusSeconds(opts.seconds);
      selectedSecondsRef.current = clamped;
      setSelectedSeconds(clamped);
      if (opts.taskName !== undefined) {
        taskNameRef.current = opts.taskName;
        setTaskName(opts.taskName);
      }
      if (opts.soundPreset !== undefined) {
        getFocusAudioEngine().unlock();
        soundPresetRef.current = opts.soundPreset;
        setSoundPresetState(opts.soundPreset);
      }
      setJustFinished(false);
      if (opts.autoStart && clamped > 0) {
        const audio = getFocusAudioEngine();
        audio.unlock();
        audio.playChime('start', true);
        start(clamped);
      } else {
        reset(clamped);
      }
    },
    [start, reset]
  );

  const resetTimer = useCallback(() => {
    pause();
    getFocusAudioEngine().stopSoundscape();
    reset(selectedSecondsRef.current);
    setJustFinished(false);
  }, [pause, reset]);

  const canStart = selectedSeconds > 0;
  const isSessionInProgress =
    running || (!justFinished && secondsLeft > 0 && secondsLeft < totalSeconds);

  return {
    selectedSeconds,
    selectedMinutes,
    taskName,
    soundPreset,
    volume,
    justFinished,
    secondsLeft,
    totalSeconds,
    running,
    isSessionInProgress,
    canStart,
    setDurationSeconds,
    selectMinutes,
    addSeconds,
    setTaskName,
    setSoundPreset,
    setVolume,
    toggleRun,
    pauseTimer,
    resumeTimer,
    resetTimer,
    startWithConfig,
  };
}
