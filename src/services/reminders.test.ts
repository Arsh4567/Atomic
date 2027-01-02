import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAndFireSmartReminders,
  DEFAULT_REMINDER_PREFS,
  isTimeReached,
  isValidHHMM,
  loadReminderPrefs,
  sendFocusCompleteNotification,
} from './reminders';

test('DEFAULT_REMINDER_PREFS configures morning kickoff, evening streak-saver, badge, and focus alerts', () => {
  assert.equal(DEFAULT_REMINDER_PREFS.time, '07:30');
  assert.equal(DEFAULT_REMINDER_PREFS.eveningEnabled, true);
  assert.equal(DEFAULT_REMINDER_PREFS.eveningTime, '21:30');
  assert.equal(DEFAULT_REMINDER_PREFS.appBadgeEnabled, true);
  assert.equal(DEFAULT_REMINDER_PREFS.focusAlertEnabled, true);
});

test('isValidHHMM strictly validates 00:00 through 23:59', () => {
  assert.equal(isValidHHMM('00:00'), true);
  assert.equal(isValidHHMM('07:30'), true);
  assert.equal(isValidHHMM('23:59'), true);
  assert.equal(isValidHHMM('24:00'), false);
  assert.equal(isValidHHMM('25:99'), false);
  assert.equal(isValidHHMM('9:30'), false);
  assert.equal(isValidHHMM('invalid'), false);
  assert.equal(isValidHHMM(null), false);
});

test('isTimeReached evaluates HH:MM boundaries accurately', () => {
  const morning = new Date(2026, 11, 27, 7, 30, 0);
  const before = new Date(2026, 11, 27, 7, 29, 0);
  const evening = new Date(2026, 11, 27, 21, 45, 0);
  assert.equal(isTimeReached('07:30', morning), true);
  assert.equal(isTimeReached('07:30', before), false);
  assert.equal(isTimeReached('21:30', evening), true);
  assert.equal(isTimeReached('22:00', evening), false);
  assert.equal(isTimeReached('25:99', evening), false);
  assert.equal(isTimeReached('invalid', evening), false);
});

test('loadReminderPrefs rejects out-of-range HH:MM values', () => {
  const store = new Map<string, string>([
    [
      'elohabit_daily_reminder_v1',
      JSON.stringify({ ...DEFAULT_REMINDER_PREFS, time: '99:99', eveningTime: '24:30' }),
    ],
  ]);
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  try {
    const prefs = loadReminderPrefs();
    assert.equal(prefs.time, DEFAULT_REMINDER_PREFS.time);
    assert.equal(prefs.eveningTime, DEFAULT_REMINDER_PREFS.eveningTime);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as Record<string, unknown>).localStorage;
  }
});

test('the evening check-in asks about the roadmap day once and never names the habit', async () => {
  const sent: Array<{ title: string; body: string; url: string; badge?: string }> = [];
  class FakeNotification {
    static permission = 'granted';
    constructor(title: string, options: { body: string; badge?: string; data: { url: string } }) {
      sent.push({ title, body: options.body, badge: options.badge, url: options.data.url });
    }
  }
  const store = new Map<string, string>([
    [
      'elohabit_daily_reminder_v1',
      JSON.stringify({ ...DEFAULT_REMINDER_PREFS, enabled: true }),
    ],
  ]);
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = {
    window: g.window,
    Notification: g.Notification,
    localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
  };
  g.window = { Notification: FakeNotification };
  g.Notification = FakeNotification;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  try {
    const evening = new Date(2026, 11, 27, 21, 45, 0);
    // Roadmap day already answered
    assert.equal(await checkAndFireSmartReminders(false, '2026-12-27', evening), null);
    // Evening fires once and marks morning slot too so morning doesn't nag 1 min later
    assert.equal(await checkAndFireSmartReminders(true, '2026-12-27', evening), 'evening');
    assert.deepEqual(sent, [
      {
        title: 'How was today?',
        body: "One tap lights today's lamp.",
        badge: '/icons/badge-96.png?v=1',
        url: '/neuron',
      },
    ]);
    assert.equal(await checkAndFireSmartReminders(true, '2026-12-27', evening), null);
    assert.equal(sent.length, 1);
  } finally {
    g.window = saved.window;
    g.Notification = saved.Notification;
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage);
    else delete g.localStorage;
  }
});

test('sendFocusCompleteNotification skips when document is visible and focused unless forced', async () => {
  const sent: string[] = [];
  class FakeNotification {
    static permission = 'granted';
    constructor(title: string) {
      sent.push(title);
    }
  }
  const store = new Map<string, string>([
    ['elohabit_daily_reminder_v1', JSON.stringify({ ...DEFAULT_REMINDER_PREFS, focusAlertEnabled: true })],
  ]);
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = {
    window: g.window,
    document: g.document,
    Notification: g.Notification,
    localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
  };
  g.window = { Notification: FakeNotification };
  g.Notification = FakeNotification;
  g.document = { visibilityState: 'visible', hasFocus: () => true };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  try {
    const skipped = await sendFocusCompleteNotification(25);
    assert.equal(skipped.ok, false);
    assert.equal(sent.length, 0);

    const forced = await sendFocusCompleteNotification(25, { force: true });
    assert.equal(forced.ok, true);
    assert.equal(sent.length, 1);

    g.document = { visibilityState: 'hidden', hasFocus: () => false };
    const background = await sendFocusCompleteNotification(25);
    assert.equal(background.ok, true);
    assert.equal(sent.length, 2);
  } finally {
    g.window = saved.window;
    g.document = saved.document;
    g.Notification = saved.Notification;
    if (saved.localStorage) Object.defineProperty(globalThis, 'localStorage', saved.localStorage);
    else delete g.localStorage;
  }
});
