import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAndFireSmartReminders, DEFAULT_REMINDER_PREFS, isTimeReached } from './reminders';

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

test('the evening check-in asks about the roadmap day once and never names the habit', async () => {
  const sent: Array<{ title: string; body: string; url: string }> = [];
  class FakeNotification {
    static permission = 'granted';
    constructor(title: string, options: { body: string; data: { url: string } }) {
      sent.push({ title, body: options.body, url: options.data.url });
    }
  }
  const store = new Map<string, string>([
    ['elohabit_daily_reminder_v1', JSON.stringify({ ...DEFAULT_REMINDER_PREFS, enabled: true, lastSentDate: '2026-12-27' })],
  ]);
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { window: g.window, Notification: g.Notification, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  g.window = { Notification: FakeNotification };
  g.Notification = FakeNotification;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  });
  try {
    const evening = new Date(2026, 11, 27, 21, 45, 0);
    // Roadmap day already answered
    assert.equal(await checkAndFireSmartReminders(false, '2026-12-27', evening), null);
    // Too early for evening check-in (morning already sent)
    assert.equal(await checkAndFireSmartReminders(true, '2026-12-27', new Date(2026, 11, 27, 12, 0, 0)), null);
    // Roadmap day has no answer yet
    assert.equal(await checkAndFireSmartReminders(true, '2026-12-27', evening), 'evening');
    assert.deepEqual(sent, [{ title: 'How was today?', body: "One tap lights today's lamp.", url: '/roadmap' }]);
    // Only once a day
    assert.equal(await checkAndFireSmartReminders(true, '2026-12-27', evening), null);
    assert.equal(sent.length, 1);
  } finally {
    g.window = saved.window;
    g.Notification = saved.Notification;
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage);
    else delete g.localStorage;
  }
});
