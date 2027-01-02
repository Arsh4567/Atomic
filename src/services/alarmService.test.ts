import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAlarm,
  formatAlarmDays,
  formatAlarmTime,
  getNextAlarmSummary,
  isAlarmDue,
  markAlarmFired,
  normalizeAlarm,
  snoozeAlarm,
} from './alarmService';

test('createAlarm and normalizeAlarm validate times, days, sounds, and snooze', () => {
  const alarm = createAlarm({ time: '06:45', label: 'Wake up', days: [1, 3, 5], sound: 'chime', snoozeMinutes: 10 });
  assert.equal(alarm.time, '06:45');
  assert.equal(alarm.label, 'Wake up');
  assert.deepEqual(alarm.days, [1, 3, 5]);
  assert.equal(alarm.sound, 'chime');
  assert.equal(alarm.snoozeMinutes, 10);
  assert.equal(alarm.enabled, true);

  assert.equal(normalizeAlarm({ time: '25:99' }), null);
  const allDays = normalizeAlarm({ time: '07:00', days: [0, 1, 2, 3, 4, 5, 6] });
  assert.deepEqual(allDays?.days, []);
});

test('isAlarmDue matches time and weekday and prevents double-firing in the same minute', () => {
  const alarm = createAlarm({ time: '07:30', days: [1, 2, 3, 4, 5] });
  // Monday 2027-01-04 07:30
  const mondayDue = new Date(2027, 0, 4, 7, 30, 5);
  assert.equal(isAlarmDue(alarm, mondayDue), true);

  const mondayEarly = new Date(2027, 0, 4, 7, 29, 59);
  assert.equal(isAlarmDue(alarm, mondayEarly), false);

  // Sunday 2027-01-03 07:30
  const sunday = new Date(2027, 0, 3, 7, 30, 0);
  assert.equal(isAlarmDue(alarm, sunday), false);

  // Same minute after firing should not re-trigger
  const fired = markAlarmFired(alarm, mondayDue);
  assert.equal(isAlarmDue(fired, new Date(2027, 0, 4, 7, 30, 40)), false);

  // Disabled alarm never fires
  assert.equal(isAlarmDue({ ...alarm, enabled: false }, mondayDue), false);
});

test('snoozeAlarm schedules a re-ring after snoozeMinutes', () => {
  const alarm = createAlarm({ time: '07:30', snoozeMinutes: 5 });
  const now = new Date(2027, 0, 4, 7, 30, 0);
  const snoozed = snoozeAlarm(alarm, now);
  assert.equal(isAlarmDue(snoozed, new Date(2027, 0, 4, 7, 34, 59)), false);
  assert.equal(isAlarmDue(snoozed, new Date(2027, 0, 4, 7, 35, 0)), true);
});

test('formatAlarmTime, formatAlarmDays, and getNextAlarmSummary format cleanly', () => {
  assert.equal(formatAlarmTime('00:05'), '12:05 AM');
  assert.equal(formatAlarmTime('12:30'), '12:30 PM');
  assert.equal(formatAlarmTime('19:00'), '7:00 PM');
  assert.equal(formatAlarmDays([]), 'Every day');
  assert.equal(formatAlarmDays([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(formatAlarmDays([0, 6]), 'Weekends');
  assert.equal(formatAlarmDays([1, 3, 5]), 'Mon, Wed, Fri');

  const now = new Date(2027, 0, 4, 7, 0, 0);
  const summary = getNextAlarmSummary(
    [
      createAlarm({ time: '09:30', enabled: true }),
      createAlarm({ time: '07:15', enabled: false }),
    ],
    now
  );
  assert.equal(summary, 'Next in 2h 30m');
  assert.equal(getNextAlarmSummary([], now), null);
});
