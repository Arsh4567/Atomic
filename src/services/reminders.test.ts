import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_REMINDER_PREFS, isTimeReached } from './reminders';

test('DEFAULT_REMINDER_PREFS configures morning kickoff, evening streak-saver, badge, and focus alerts', () => {
  assert.equal(DEFAULT_REMINDER_PREFS.time, '07:30');
  assert.equal(DEFAULT_REMINDER_PREFS.eveningEnabled, true);
  assert.equal(DEFAULT_REMINDER_PREFS.eveningTime, '21:30');
  assert.equal(DEFAULT_REMINDER_PREFS.appBadgeEnabled, true);
  assert.equal(DEFAULT_REMINDER_PREFS.focusAlertEnabled, true);
});

test('isTimeReached evaluates HH:MM boundaries accurately', () => {
  const morning = new Date(2026, 11, 27, 7, 30, 0);
  const before = new Date(2026, 11, 27, 7, 29, 0);
  const evening = new Date(2026, 11, 27, 21, 45, 0);
  assert.equal(isTimeReached('07:30', morning), true);
  assert.equal(isTimeReached('07:30', before), false);
  assert.equal(isTimeReached('21:30', evening), true);
  assert.equal(isTimeReached('22:00', evening), false);
  assert.equal(isTimeReached('invalid', evening), false);
});
