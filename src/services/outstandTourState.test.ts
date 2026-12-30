import test from 'node:test';
import assert from 'node:assert/strict';
import {
  markOutstandTourDoneOnState,
  shouldAutoShowOutstandTour,
} from './outstandTourState';
import type { UserState } from '../types';

test('shows Outstand once after onboarding or skipped setup', () => {
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: false, outstandTourDone: false },
      { skippedSetup: false, isRecalibrating: false, isAutostart: false, localDone: false }
    ),
    false
  );
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: true, outstandTourDone: false },
      { skippedSetup: false, isRecalibrating: false, isAutostart: false, localDone: false }
    ),
    true
  );
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: false, outstandTourDone: false },
      { skippedSetup: true, isRecalibrating: false, isAutostart: false, localDone: false }
    ),
    true
  );
});

test('never repeats Outstand when either local flag or synced flag is set', () => {
  // Guest finished tour on this device, then signs in to a new account whose state flag is unset
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: true, outstandTourDone: false },
      { skippedSetup: false, isRecalibrating: false, isAutostart: false, localDone: true }
    ),
    false
  );
  // Signed-in user finished tour on another device (synced flag true, local flag false)
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: true, outstandTourDone: true },
      { skippedSetup: false, isRecalibrating: false, isAutostart: false, localDone: false }
    ),
    false
  );
  // Do not interrupt recalibration or autostart
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: true, outstandTourDone: false },
      { skippedSetup: false, isRecalibrating: true, isAutostart: false, localDone: false }
    ),
    false
  );
  assert.equal(
    shouldAutoShowOutstandTour(
      { onboarded: true, outstandTourDone: false },
      { skippedSetup: false, isRecalibrating: false, isAutostart: true, localDone: false }
    ),
    false
  );
});

test('markOutstandTourDoneOnState sets flag idempotently', () => {
  const base = { onboarded: true } as UserState;
  const done = markOutstandTourDoneOnState(base);
  assert.equal(done.outstandTourDone, true);
  assert.equal(markOutstandTourDoneOnState(done), done);
});
