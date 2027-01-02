import { isValidHHMM } from './reminders';

export type AlarmSoundId = 'lantern' | 'chime' | 'pulse';

export interface AlarmItem {
  id: string;
  label: string;
  /** 24-hour HH:MM string, e.g. "07:30" */
  time: string;
  enabled: boolean;
  /** Days of week (0=Sun..6=Sat). Empty means every day. */
  days: number[];
  sound: AlarmSoundId;
  snoozeMinutes: 5 | 10 | 15;
  /** YYYY-MM-DDTHH:MM key of the last scheduled minute that fired */
  lastFiredMinuteKey: string | null;
  /** ISO timestamp when a snoozed alarm should ring again */
  snoozeUntil: string | null;
}

export const ALARM_SOUNDS: ReadonlyArray<{ id: AlarmSoundId; label: string }> = [
  { id: 'lantern', label: 'Lantern' },
  { id: 'chime', label: 'Chime' },
  { id: 'pulse', label: 'Pulse' },
];

export const ALARM_DAY_LABELS: ReadonlyArray<{ day: number; short: string; name: string }> = [
  { day: 0, short: 'S', name: 'Sun' },
  { day: 1, short: 'M', name: 'Mon' },
  { day: 2, short: 'T', name: 'Tue' },
  { day: 3, short: 'W', name: 'Wed' },
  { day: 4, short: 'T', name: 'Thu' },
  { day: 5, short: 'F', name: 'Fri' },
  { day: 6, short: 'S', name: 'Sat' },
];

const STORAGE_KEY = 'elohabit_alarms_v1';
const MAX_ALARMS = 12;

function isValidSound(v: unknown): v is AlarmSoundId {
  return v === 'lantern' || v === 'chime' || v === 'pulse';
}

function isValidSnooze(v: unknown): v is 5 | 10 | 15 {
  return v === 5 || v === 10 || v === 15;
}

function normalizeDays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  const unique = Array.from(
    new Set(
      days
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
  return unique.length === 7 ? [] : unique;
}

export function normalizeAlarm(raw: Partial<AlarmItem>): AlarmItem | null {
  if (!isValidHHMM(raw.time)) return null;
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim()
      : `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    label: typeof raw.label === 'string' ? raw.label.trim().slice(0, 40) : '',
    time: raw.time,
    enabled: raw.enabled !== false,
    days: normalizeDays(raw.days),
    sound: isValidSound(raw.sound) ? raw.sound : 'lantern',
    snoozeMinutes: isValidSnooze(raw.snoozeMinutes) ? raw.snoozeMinutes : 5,
    lastFiredMinuteKey:
      typeof raw.lastFiredMinuteKey === 'string' ? raw.lastFiredMinuteKey : null,
    snoozeUntil: typeof raw.snoozeUntil === 'string' ? raw.snoozeUntil : null,
  };
}

export function createAlarm(input: {
  label?: string;
  time: string;
  days?: number[];
  sound?: AlarmSoundId;
  snoozeMinutes?: 5 | 10 | 15;
  enabled?: boolean;
}): AlarmItem {
  const normalized = normalizeAlarm({
    id: `alarm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: input.label ?? '',
    time: isValidHHMM(input.time) ? input.time : '07:00',
    days: input.days ?? [],
    sound: input.sound ?? 'lantern',
    snoozeMinutes: input.snoozeMinutes ?? 5,
    enabled: input.enabled ?? true,
    lastFiredMinuteKey: null,
    snoozeUntil: null,
  });
  return normalized!;
}

export function loadAlarms(): AlarmItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (item && typeof item === 'object' ? normalizeAlarm(item as Partial<AlarmItem>) : null))
      .filter((item): item is AlarmItem => item !== null)
      .slice(0, MAX_ALARMS);
  } catch {
    return [];
  }
}

export function saveAlarms(alarms: AlarmItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(alarms.slice(0, MAX_ALARMS)));
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export function getAlarmMinuteKey(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function getAlarmHHMM(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function isAlarmDue(alarm: AlarmItem, now: Date = new Date()): boolean {
  if (!alarm.enabled) return false;

  if (alarm.snoozeUntil) {
    const snoozeMs = Date.parse(alarm.snoozeUntil);
    if (Number.isFinite(snoozeMs) && now.getTime() >= snoozeMs) {
      return true;
    }
  }

  const currentHHMM = getAlarmHHMM(now);
  if (alarm.time !== currentHHMM) return false;

  if (alarm.days.length > 0 && !alarm.days.includes(now.getDay())) {
    return false;
  }

  const minuteKey = getAlarmMinuteKey(now);
  if (alarm.lastFiredMinuteKey === minuteKey) return false;

  return true;
}

export function markAlarmFired(alarm: AlarmItem, now: Date = new Date()): AlarmItem {
  return {
    ...alarm,
    lastFiredMinuteKey: getAlarmMinuteKey(now),
    snoozeUntil: null,
  };
}

export function snoozeAlarm(alarm: AlarmItem, now: Date = new Date()): AlarmItem {
  const nextMs = now.getTime() + alarm.snoozeMinutes * 60_000;
  return {
    ...alarm,
    lastFiredMinuteKey: getAlarmMinuteKey(now),
    snoozeUntil: new Date(nextMs).toISOString(),
  };
}

export function sortAlarmsByTime(alarms: AlarmItem[]): AlarmItem[] {
  return [...alarms].sort((a, b) => a.time.localeCompare(b.time));
}

export function formatAlarmDays(days: number[]): string {
  const clean = normalizeDays(days);
  if (clean.length === 0) return 'Every day';
  if (clean.length === 5 && clean.every((d, i) => d === i + 1)) return 'Weekdays';
  if (clean.length === 2 && clean[0] === 0 && clean[1] === 6) return 'Weekends';
  return clean
    .map((d) => ALARM_DAY_LABELS.find((item) => item.day === d)?.name ?? '')
    .filter(Boolean)
    .join(', ');
}

export function formatAlarmTime(hhmm: string): string {
  if (!isValidHHMM(hhmm)) return hhmm;
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getNextTriggerDate(alarm: AlarmItem, now: Date = new Date()): Date | null {
  if (!alarm.enabled) return null;

  if (alarm.snoozeUntil) {
    const snoozeMs = Date.parse(alarm.snoozeUntil);
    if (Number.isFinite(snoozeMs)) {
      return new Date(Math.max(snoozeMs, now.getTime()));
    }
  }

  if (!isValidHHMM(alarm.time)) return null;
  const [h, m] = alarm.time.split(':').map(Number);

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      h,
      m,
      0,
      0
    );
    if (candidate.getTime() <= now.getTime()) continue;
    if (alarm.days.length === 0 || alarm.days.includes(candidate.getDay())) {
      return candidate;
    }
  }
  return null;
}

export function getNextAlarmSummary(alarms: AlarmItem[], now: Date = new Date()): string | null {
  let soonest: Date | null = null;
  for (const alarm of alarms) {
    const next = getNextTriggerDate(alarm, now);
    if (next && (!soonest || next.getTime() < soonest.getTime())) {
      soonest = next;
    }
  }
  if (!soonest) return null;

  const diffMin = Math.max(1, Math.ceil((soonest.getTime() - now.getTime()) / 60_000));
  if (diffMin < 60) return `Next in ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs < 24) return mins > 0 ? `Next in ${hrs}h ${mins}m` : `Next in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `Next in ${days}d ${remHrs}h` : `Next in ${days}d`;
}
