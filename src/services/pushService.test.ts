import test from 'node:test';
import assert from 'node:assert/strict';
import { urlBase64ToUint8Array } from './pushService';
import {
  buildFriendPushPayload,
  getLocalDateAndTime,
  isCronReminderDue,
  isValidFriendPushKind,
  isValidPushEndpoint,
  sanitizePushUrl,
  timingSafeSecretMatch,
} from '../../api/_lib/push';

test('urlBase64ToUint8Array decodes URL-safe base64 VAPID keys accurately', () => {
  // "Hello?" -> base64url "SGVsbG8_"
  const decoded = urlBase64ToUint8Array('SGVsbG8_');
  assert.deepEqual(Array.from(decoded), [72, 101, 108, 108, 111, 63]);
});

test('isValidPushEndpoint enforces HTTPS and blocks local/private SSRF targets', () => {
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'), true);
  assert.equal(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz'), true);
  assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc123'), false);
  assert.equal(isValidPushEndpoint('https://localhost/push'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1/push'), false);
  assert.equal(isValidPushEndpoint('https://192.168.1.5/push'), false);
  assert.equal(isValidPushEndpoint('https://10.0.0.1/push'), false);
  assert.equal(isValidPushEndpoint('https://172.16.0.1/push'), false);
  assert.equal(isValidPushEndpoint('https://user:pass@fcm.googleapis.com/push'), false);
  assert.equal(isValidPushEndpoint('not-a-url'), false);
});

test('sanitizePushUrl keeps only same-origin relative paths', () => {
  assert.equal(sanitizePushUrl('/profile'), '/profile');
  assert.equal(sanitizePushUrl('/neuron'), '/neuron');
  assert.equal(sanitizePushUrl('https://evil.example/steal'), '/');
  assert.equal(sanitizePushUrl('//evil.example/steal'), '/');
  assert.equal(sanitizePushUrl(null), '/');
});

test('buildFriendPushPayload returns privacy-safe alerts without leaking user content', () => {
  assert.equal(isValidFriendPushKind('dm'), true);
  assert.equal(isValidFriendPushKind('duel_invite'), true);
  assert.equal(isValidFriendPushKind('arbitrary'), false);

  const dm = buildFriendPushPayload('dm');
  assert.equal(dm.url, '/profile');
  assert.equal(dm.title, 'New message');

  const duel = buildFriendPushPayload('duel_invite');
  assert.equal(duel.urgent, true);
  assert.equal(duel.url, '/profile');
});

test('getLocalDateAndTime and isCronReminderDue respect subscription timezone and deduplicate', () => {
  // 2027-01-02T04:00:00Z = 2027-01-02 09:30 in Asia/Kolkata (+05:30)
  const instant = new Date('2027-01-02T04:00:00Z');
  const ist = getLocalDateAndTime(instant, 'Asia/Kolkata');
  assert.equal(ist.date, '2027-01-02');
  assert.equal(ist.time, '09:30');

  const badTz = getLocalDateAndTime(instant, 'Not/A_Zone');
  assert.equal(badTz.date, '2027-01-02');
  assert.equal(badTz.time, '04:00');

  const baseSub = {
    id: 'sub-1',
    user_id: 'u-1',
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    p256dh: 'p256dh-key-1234567890',
    auth: 'auth-key-1234',
    timezone: 'Asia/Kolkata',
    reminders_enabled: true,
    morning_time: '07:30',
    evening_enabled: true,
    evening_time: '21:30',
    last_morning_sent_date: null,
    last_evening_sent_date: null,
  };

  assert.deepEqual(isCronReminderDue(baseSub, instant), { slot: 'morning', localDate: '2027-01-02' });
  assert.equal(
    isCronReminderDue({ ...baseSub, last_morning_sent_date: '2027-01-02' }, instant),
    null
  );
  // 2027-01-02T16:30:00Z = 22:00 IST
  const eveningInstant = new Date('2027-01-02T16:30:00Z');
  assert.deepEqual(isCronReminderDue(baseSub, eveningInstant), {
    slot: 'evening',
    localDate: '2027-01-02',
  });
  assert.equal(
    isCronReminderDue({ ...baseSub, reminders_enabled: false }, eveningInstant),
    null
  );
});

test('timingSafeSecretMatch compares secrets strictly', () => {
  assert.equal(timingSafeSecretMatch('secret-123', 'secret-123'), true);
  assert.equal(timingSafeSecretMatch('secret-124', 'secret-123'), false);
  assert.equal(timingSafeSecretMatch('short', 'secret-123'), false);
  assert.equal(timingSafeSecretMatch('', ''), false);
});
