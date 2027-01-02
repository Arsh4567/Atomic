import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createAlarm,
  getNextAlarmSummary,
  isAlarmDue,
  loadAlarms,
  markAlarmFired,
  saveAlarms,
  snoozeAlarm,
  sortAlarmsByTime,
  type AlarmItem,
  type AlarmSoundId,
} from '../services/alarmService';
import { sendHabitNotification } from '../services/reminders';
import { bindAlarmAudioUnlock, startAlarmRing, stopAlarmRing } from '../utils/alarmAudio';

export interface AlarmController {
  alarms: AlarmItem[];
  ringingAlarm: AlarmItem | null;
  isTestRing: boolean;
  nextAlarmSummary: string | null;
  addAlarm: (input: {
    label?: string;
    time: string;
    days?: number[];
    sound?: AlarmSoundId;
    snoozeMinutes?: 5 | 10 | 15;
  }) => AlarmItem;
  updateAlarm: (id: string, patch: Partial<Omit<AlarmItem, 'id'>>) => void;
  toggleAlarm: (id: string) => void;
  removeAlarm: (id: string) => void;
  stopRinging: () => void;
  snoozeRinging: () => void;
  triggerTestAlarm: (sound?: AlarmSoundId) => void;
}

export function useAlarms(): AlarmController {
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => sortAlarmsByTime(loadAlarms()));
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [isTestRing, setIsTestRing] = useState(false);

  const alarmsRef = useRef(alarms);
  alarmsRef.current = alarms;
  const ringingRef = useRef(ringingAlarm);
  ringingRef.current = ringingAlarm;

  const persist = useCallback((next: AlarmItem[]) => {
    const sorted = sortAlarmsByTime(next);
    alarmsRef.current = sorted;
    setAlarms(sorted);
    saveAlarms(sorted);
  }, []);

  useEffect(() => {
    return bindAlarmAudioUnlock();
  }, []);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'elohabit_alarms_v1') {
        const fresh = sortAlarmsByTime(loadAlarms());
        alarmsRef.current = fresh;
        setAlarms(fresh);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const ringNow = useCallback((alarm: AlarmItem, test = false) => {
    setIsTestRing(test);
    setRingingAlarm(alarm);
    startAlarmRing(alarm.sound);

    if (!test) {
      const label = alarm.label || 'Alarm';
      const isHidden =
        typeof document !== 'undefined' &&
        (document.visibilityState !== 'visible' ||
          (typeof document.hasFocus === 'function' && !document.hasFocus()));
      if (isHidden) {
        void sendHabitNotification(label, `It's ${alarm.time}. Tap to stop or snooze.`, {
          url: '/settings',
          tag: `elohabit-alarm-${alarm.id}`,
          renotify: true,
          urgent: true,
          actions: [{ action: 'open-settings', title: 'Stop / Snooze' }],
        });
      }
    }
  }, []);

  useEffect(() => {
    const checkAlarms = () => {
      if (ringingRef.current) return;
      const now = new Date();
      const due = alarmsRef.current.find((a) => isAlarmDue(a, now));
      if (!due) return;

      const fired = markAlarmFired(due, now);
      persist(alarmsRef.current.map((a) => (a.id === due.id ? fired : a)));
      ringNow(fired, false);
    };

    checkAlarms();
    const timer = window.setInterval(checkAlarms, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkAlarms();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [persist, ringNow]);

  useEffect(() => {
    return () => {
      stopAlarmRing();
    };
  }, []);

  const addAlarm = useCallback(
    (input: {
      label?: string;
      time: string;
      days?: number[];
      sound?: AlarmSoundId;
      snoozeMinutes?: 5 | 10 | 15;
    }) => {
      const created = createAlarm({ ...input, enabled: true });
      persist([...alarmsRef.current, created]);
      return created;
    },
    [persist]
  );

  const updateAlarm = useCallback(
    (id: string, patch: Partial<Omit<AlarmItem, 'id'>>) => {
      persist(
        alarmsRef.current.map((a) =>
          a.id === id
            ? {
                ...a,
                ...patch,
                // Reset last-fired & snooze when the user changes the time or re-enables
                lastFiredMinuteKey:
                  'time' in patch || 'enabled' in patch ? null : a.lastFiredMinuteKey,
                snoozeUntil: 'time' in patch || ('enabled' in patch && !patch.enabled) ? null : a.snoozeUntil,
              }
            : a
        )
      );
    },
    [persist]
  );

  const toggleAlarm = useCallback(
    (id: string) => {
      const target = alarmsRef.current.find((a) => a.id === id);
      if (!target) return;
      updateAlarm(id, { enabled: !target.enabled });
    },
    [updateAlarm]
  );

  const removeAlarm = useCallback(
    (id: string) => {
      persist(alarmsRef.current.filter((a) => a.id !== id));
      if (ringingRef.current?.id === id) {
        stopAlarmRing();
        setRingingAlarm(null);
        setIsTestRing(false);
      }
    },
    [persist]
  );

  const stopRinging = useCallback(() => {
    stopAlarmRing();
    setRingingAlarm(null);
    setIsTestRing(false);
  }, []);

  const snoozeRinging = useCallback(() => {
    const active = ringingRef.current;
    stopAlarmRing();
    setRingingAlarm(null);
    if (active && !isTestRing) {
      const snoozed = snoozeAlarm(active, new Date());
      persist(alarmsRef.current.map((a) => (a.id === active.id ? snoozed : a)));
    }
    setIsTestRing(false);
  }, [isTestRing, persist]);

  const triggerTestAlarm = useCallback(
    (sound: AlarmSoundId = 'lantern') => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const testAlarm = createAlarm({
        label: 'Test alarm',
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
        sound,
        snoozeMinutes: 5,
      });
      ringNow(testAlarm, true);
    },
    [ringNow]
  );

  const nextAlarmSummary = useMemo(() => getNextAlarmSummary(alarms), [alarms]);

  return {
    alarms,
    ringingAlarm,
    isTestRing,
    nextAlarmSummary,
    addAlarm,
    updateAlarm,
    toggleAlarm,
    removeAlarm,
    stopRinging,
    snoozeRinging,
    triggerTestAlarm,
  };
}
