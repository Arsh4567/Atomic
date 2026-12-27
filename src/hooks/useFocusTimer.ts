import { useCallback, useEffect, useRef, useState } from 'react';
import { useCountdown } from './useCountdown';
import { getFocusAudioEngine, type SoundscapeMode } from '../services/focusAudio';
import { sendFocusCompleteNotification } from '../services/reminders';
import type { FocusSessionRecord, FocusSoundPreset } from '../types';

export interface FocusTimerController {
  selectedMinutes: number;
  taskName: string;
  soundPreset: FocusSoundPreset;
  volume: number;
  justFinished: boolean;
  secondsLeft: number;
  totalSeconds: number;
  running: boolean;
  isSessionInProgress: boolean;
  selectMinutes: (minutes: number) => void;
  setTaskName: (name: string) => void;
  setSoundPreset: (preset: FocusSoundPreset) => void;
  setVolume: (vol: number) => void;
  toggleRun: () => void;
  resetTimer: () => void;
}

export function formatFocusClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function useFocusTimer(
  onCompleteSession: (record: FocusSessionRecord) => void
): FocusTimerController {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(25);
  const [taskName, setTaskName] = useState<string>('');
  const [soundPreset, setSoundPresetState] = useState<FocusSoundPreset>('none');
  const [volume, setVolumeState] = useState<number>(0.45);
  const [justFinished, setJustFinished] = useState<boolean>(false);

  const selectedMinutesRef = useRef(selectedMinutes);
  selectedMinutesRef.current = selectedMinutes;
  const taskNameRef = useRef(taskName);
  taskNameRef.current = taskName;
  const soundPresetRef = useRef(soundPreset);
  soundPresetRef.current = soundPreset;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const onCompleteRef = useRef(onCompleteSession);
  onCompleteRef.current = onCompleteSession;

  const totalSeconds = selectedMinutes * 60;

  const { secondsLeft, running, start, pause, reset } = useCountdown({
    initialSeconds: totalSeconds,
    onComplete: () => {
      const audio = getFocusAudioEngine();
      audio.stopSoundscape();
      audio.playChime('complete', true);
      setJustFinished(true);
      const mins = selectedMinutesRef.current;
      void sendFocusCompleteNotification(mins);
      onCompleteRef.current({
        id: `focus_${Date.now().toString(36)}`,
        completedAt: new Date().toISOString(),
        durationMinutes: mins,
        intention: taskNameRef.current.trim() || `${mins} min study block`,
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

  const selectMinutes = useCallback(
    (minutes: number) => {
      if (running) return;
      setSelectedMinutes(minutes);
      reset(minutes * 60);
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
      const targetTotal = selectedMinutesRef.current * 60;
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

  const resetTimer = useCallback(() => {
    pause();
    getFocusAudioEngine().stopSoundscape();
    reset(selectedMinutesRef.current * 60);
    setJustFinished(false);
  }, [pause, reset]);

  const isSessionInProgress = running || (!justFinished && secondsLeft > 0 && secondsLeft < totalSeconds);

  return {
    selectedMinutes,
    taskName,
    soundPreset,
    volume,
    justFinished,
    secondsLeft,
    totalSeconds,
    running,
    isSessionInProgress,
    selectMinutes,
    setTaskName,
    setSoundPreset,
    setVolume,
    toggleRun,
    resetTimer,
  };
}
