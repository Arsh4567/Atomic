import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_FOCUS_SECONDS,
  clampFocusSeconds,
  combineFocusHMS,
  formatDurationSummary,
  formatFocusClock,
  splitFocusHMS,
} from './useFocusTimer';

test('clampFocusSeconds enforces 0:00:00 to 24:00:00 bounds', () => {
  assert.equal(clampFocusSeconds(-50), 0);
  assert.equal(clampFocusSeconds(Number.NaN), 0);
  assert.equal(clampFocusSeconds(0), 0);
  assert.equal(clampFocusSeconds(1500.4), 1500);
  assert.equal(clampFocusSeconds(MAX_FOCUS_SECONDS + 123), 86400);
});

test('splitFocusHMS and combineFocusHMS round-trip and cap 24h cleanly', () => {
  assert.deepEqual(splitFocusHMS(0), { hours: 0, minutes: 0, seconds: 0 });
  assert.deepEqual(splitFocusHMS(3665), { hours: 1, minutes: 1, seconds: 5 });
  assert.deepEqual(splitFocusHMS(86400), { hours: 24, minutes: 0, seconds: 0 });

  assert.equal(combineFocusHMS(0, 25, 0), 1500);
  assert.equal(combineFocusHMS(2, 15, 30), 8130);
  assert.equal(combineFocusHMS(24, 59, 59), 86400);
  assert.equal(combineFocusHMS(30, 10, 10), 86400);
  assert.equal(combineFocusHMS(-1, -5, -9), 0);
});

test('formatFocusClock renders MM:SS under 1h and H:MM:SS up to 24:00:00', () => {
  assert.equal(formatFocusClock(0), '00:00');
  assert.equal(formatFocusClock(45), '00:45');
  assert.equal(formatFocusClock(1500), '25:00');
  assert.equal(formatFocusClock(3600), '1:00:00');
  assert.equal(formatFocusClock(3665), '1:01:05');
  assert.equal(formatFocusClock(86400), '24:00:00');
});

test('formatDurationSummary produces compact human labels', () => {
  assert.equal(formatDurationSummary(0), '0s');
  assert.equal(formatDurationSummary(45), '45s');
  assert.equal(formatDurationSummary(90), '1m 30s');
  assert.equal(formatDurationSummary(1500), '25m');
  assert.equal(formatDurationSummary(3600), '1h');
  assert.equal(formatDurationSummary(5400), '1h 30m');
  assert.equal(formatDurationSummary(86400), '24h');
});
