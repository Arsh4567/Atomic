import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlarmClock, BellOff, Clock } from 'lucide-react';
import { formatAlarmTime, type AlarmItem } from '../services/alarmService';

interface AlarmRingingModalProps {
  alarm: AlarmItem | null;
  isTest?: boolean;
  onStop: () => void;
  onSnooze: () => void;
}

/**
 * Full-screen interrupting modal rendered in the native top layer (<dialog>)
 * when a scheduled alarm rings. Uses transform/opacity-only pulse animation.
 */
export function AlarmRingingModal({ alarm, isTest = false, onStop, onSnooze }: AlarmRingingModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const stopBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (alarm) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      stopBtnRef.current?.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [alarm]);

  if (!alarm) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby="alarm-ringing-title"
      onCancel={(e) => {
        e.preventDefault();
        onStop();
      }}
      className="fixed inset-0 m-auto w-[min(92vw,24rem)] p-0 rounded-3xl bg-transparent border-0 outline-none overscroll-contain backdrop:overflow-hidden backdrop:bg-[var(--backdrop-scrim)] backdrop:backdrop-blur-sm"
    >
      <div className="calm-card rounded-3xl p-6 text-center space-y-5 shadow-[var(--shadow-modal)] border border-[var(--amber-border)]">
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[var(--amber-soft)] border border-[var(--amber-border)] animate-ping opacity-40"
          />
          <span className="relative w-16 h-16 rounded-full bg-[var(--amber)] text-[var(--ink-on-accent)] flex items-center justify-center shadow-[0_6px_20px_-4px_var(--amber-glow)]">
            <AlarmClock className="w-8 h-8" aria-hidden="true" />
          </span>
        </div>

        <div className="space-y-1">
          <p className="num text-[38px] font-bold tracking-tight text-[var(--ink)] leading-none">
            {formatAlarmTime(alarm.time)}
          </p>
          <h2 id="alarm-ringing-title" className="text-[16px] font-semibold text-[var(--ink-secondary)]">
            {alarm.label || (isTest ? 'Test alarm' : 'Alarm')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2.5 pt-1">
          <button
            ref={stopBtnRef}
            type="button"
            onClick={onStop}
            className="min-h-[52px] w-full rounded-2xl calm-btn-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <BellOff className="w-4 h-4" aria-hidden="true" />
            Stop alarm
          </button>
          <button
            type="button"
            onClick={onSnooze}
            className="min-h-[46px] w-full rounded-2xl calm-btn-secondary text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            Snooze {alarm.snoozeMinutes} min
          </button>
        </div>
      </div>
    </dialog>,
    document.body
  );
}
