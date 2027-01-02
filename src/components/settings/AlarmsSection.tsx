import { useState } from 'react';
import { AlarmClock, Plus, Trash2, Volume2 } from 'lucide-react';
import type { AlarmController } from '../../hooks/useAlarms';
import {
  ALARM_DAY_LABELS,
  ALARM_SOUNDS,
  formatAlarmDays,
  formatAlarmTime,
  type AlarmItem,
  type AlarmSoundId,
} from '../../services/alarmService';
import { previewAlarmSound } from '../../utils/alarmAudio';
import { Modal } from '../ui/Modal';

interface AlarmsSectionProps {
  alarms: AlarmController;
}

const BUTTON = 'min-h-[44px] px-4 rounded-xl text-[14px] font-medium cursor-pointer shrink-0 disabled:opacity-50';

function Switch({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="h-11 flex items-center shrink-0 cursor-pointer"
    >
      <span
        className={`h-7 w-12 rounded-full border p-0.5 flex items-center transition-colors duration-150 ${
          checked
            ? 'bg-[var(--amber)] border-[var(--amber)]'
            : 'bg-[var(--elevated)] border-[var(--ink-muted)]'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full block transition-transform duration-150 ease-out ${
            checked ? 'translate-x-5 bg-[var(--ink-on-accent)]' : 'bg-[var(--ink-muted)]'
          }`}
        />
      </span>
    </button>
  );
}

interface DraftState {
  editingId: string | null;
  time: string;
  label: string;
  days: number[];
  sound: AlarmSoundId;
  snoozeMinutes: 5 | 10 | 15;
}

function defaultAlarmTime(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() + 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AlarmsSection({ alarms }: AlarmsSectionProps) {
  const [draft, setDraft] = useState<DraftState | null>(null);

  const openNew = () => {
    setDraft({
      editingId: null,
      time: defaultAlarmTime(),
      label: '',
      days: [],
      sound: 'lantern',
      snoozeMinutes: 5,
    });
  };

  const openEdit = (item: AlarmItem) => {
    setDraft({
      editingId: item.id,
      time: item.time,
      label: item.label,
      days: [...item.days],
      sound: item.sound,
      snoozeMinutes: item.snoozeMinutes,
    });
  };

  const toggleDay = (day: number) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const has = prev.days.includes(day);
      const next = has ? prev.days.filter((d) => d !== day) : [...prev.days, day].sort((a, b) => a - b);
      return { ...prev, days: next.length === 7 ? [] : next };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.time) return;
    if (draft.editingId) {
      alarms.updateAlarm(draft.editingId, {
        time: draft.time,
        label: draft.label.trim(),
        days: draft.days,
        sound: draft.sound,
        snoozeMinutes: draft.snoozeMinutes,
      });
    } else {
      alarms.addAlarm({
        time: draft.time,
        label: draft.label.trim(),
        days: draft.days,
        sound: draft.sound,
        snoozeMinutes: draft.snoozeMinutes,
      });
    }
    setDraft(null);
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-[14px] font-semibold text-[var(--ink-secondary)]">Alarms</h2>
        {alarms.nextAlarmSummary && (
          <span className="num text-[12.5px] font-medium text-[var(--amber)]">
            {alarms.nextAlarmSummary}
          </span>
        )}
      </div>

      <div className="calm-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        {alarms.alarms.map((item) => {
          const soundLabel = ALARM_SOUNDS.find((s) => s.id === item.sound)?.label ?? 'Lantern';
          const detailParts = [
            item.label || null,
            formatAlarmDays(item.days),
            soundLabel,
            item.snoozeUntil ? 'Snoozed' : null,
          ].filter(Boolean);

          return (
            <div
              key={item.id}
              className="px-4 sm:px-5 py-3.5 min-h-[68px] flex items-center justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => openEdit(item)}
                className="min-w-0 flex-1 text-left cursor-pointer group"
                aria-label={`Edit alarm at ${formatAlarmTime(item.time)}`}
              >
                <p
                  className={`num text-[22px] font-semibold leading-tight transition-colors ${
                    item.enabled ? 'text-[var(--ink)] group-hover:text-[var(--amber)]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {formatAlarmTime(item.time)}
                </p>
                <p className="text-[13px] text-[var(--ink-muted)] truncate mt-0.5">
                  {detailParts.join(' · ')}
                </p>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <Switch
                  checked={item.enabled}
                  label={`${item.label || 'Alarm'} at ${formatAlarmTime(item.time)}`}
                  onToggle={() => alarms.toggleAlarm(item.id)}
                />
                <button
                  type="button"
                  onClick={() => alarms.removeAlarm(item.id)}
                  aria-label={`Delete alarm at ${formatAlarmTime(item.time)}`}
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--terracotta)] hover:bg-[var(--terracotta-soft)] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <AlarmClock className="w-4 h-4 text-[var(--amber)] shrink-0" aria-hidden="true" />
            <span className="text-[13px] text-[var(--ink-muted)]">
              {alarms.alarms.length === 0 ? 'No alarms set' : 'Rings while app is open'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => alarms.triggerTestAlarm(alarms.alarms[0]?.sound ?? 'lantern')}
              className={`${BUTTON} calm-btn-secondary`}
            >
              Test ring
            </button>
            <button
              type="button"
              onClick={openNew}
              className={`${BUTTON} calm-btn-primary inline-flex items-center gap-1.5`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add alarm
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        titleId="alarm-editor-title"
        title={draft?.editingId ? 'Edit alarm' : 'New alarm'}
        maxWidthClass="sm:max-w-md"
      >
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="alarm-time" className="block text-[13px] font-medium text-[var(--ink-secondary)] mb-1.5">
                Time
              </label>
              <input
                id="alarm-time"
                type="time"
                required
                value={draft.time}
                onChange={(e) => setDraft({ ...draft, time: e.target.value })}
                className="calm-input num w-full min-h-[52px] rounded-2xl px-4 text-[22px] font-semibold"
              />
            </div>

            <div>
              <label htmlFor="alarm-label" className="block text-[13px] font-medium text-[var(--ink-secondary)] mb-1.5">
                Label (optional)
              </label>
              <input
                id="alarm-label"
                type="text"
                maxLength={40}
                value={draft.label}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                placeholder="Wake up"
                className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[14px]"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Repeat · {formatAlarmDays(draft.days)}
              </legend>
              <div className="grid grid-cols-7 gap-1.5">
                {ALARM_DAY_LABELS.map((d) => {
                  const selected = draft.days.includes(d.day);
                  return (
                    <button
                      key={d.day}
                      type="button"
                      aria-pressed={selected}
                      aria-label={d.name}
                      onClick={() => toggleDay(d.day)}
                      className={`min-h-[42px] rounded-xl text-[13px] font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--amber)] border-[var(--amber)] text-[var(--ink-on-accent)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-2">
              <p className="text-[13px] font-medium text-[var(--ink-secondary)]">Ring tone</p>
              <div className="flex items-center gap-2">
                <div className="grid grid-cols-3 gap-1.5 flex-1 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
                  {ALARM_SOUNDS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={draft.sound === s.id}
                      onClick={() => {
                        setDraft({ ...draft, sound: s.id });
                        previewAlarmSound(s.id);
                      }}
                      className={`min-h-[38px] rounded-lg text-[13px] font-medium border transition-colors cursor-pointer ${
                        draft.sound === s.id ? 'segment-active' : 'border-transparent text-[var(--ink-secondary)]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => previewAlarmSound(draft.sound)}
                  aria-label="Preview alarm sound"
                  className="w-11 h-11 rounded-xl calm-btn-secondary flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[13px] font-medium text-[var(--ink-secondary)]">Snooze</p>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
                {([5, 10, 15] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={draft.snoozeMinutes === mins}
                    onClick={() => setDraft({ ...draft, snoozeMinutes: mins })}
                    className={`min-h-[38px] rounded-lg text-[13px] font-medium num border transition-colors cursor-pointer ${
                      draft.snoozeMinutes === mins
                        ? 'segment-active'
                        : 'border-transparent text-[var(--ink-secondary)]'
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {draft.editingId ? (
                <button
                  type="button"
                  onClick={() => {
                    alarms.removeAlarm(draft.editingId!);
                    setDraft(null);
                  }}
                  className={`${BUTTON} calm-btn-danger`}
                >
                  Delete
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className={`${BUTTON} calm-btn-secondary`}
                >
                  Cancel
                </button>
                <button type="submit" className={`${BUTTON} calm-btn-primary`}>
                  Save alarm
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
