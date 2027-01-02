import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import {
  createFreshState,
  LOCK_BYPASS_CHEAT_ELO,
  LOCK_BYPASS_CHEAT_HONOR,
} from '../engine/eloEngine';
import type { FocusSessionRecord } from '../types';
import { applyFocusSessionToState, updateFocusResumeNote } from './focusService';
import { migrateV1ToV2 } from './storage';

const makeRecord = (overrides: Partial<FocusSessionRecord> = {}): FocusSessionRecord => ({
  id: `focus-${Math.random().toString(36).slice(2, 8)}`,
  completedAt: '2026-12-23T11:00:00',
  durationMinutes: 25,
  intention: 'Focused work block',
  status: 'completed',
  kind: 'focus',
  ...overrides,
});

test('applyFocusSessionToState credits Producer Minutes, penalizes strict quits, and ignores NSDR', () => {
  const day = '2026-12-23';
  const fresh = createFreshState(DEFAULT_HABITS_CATALOG, day);

  const completed = makeRecord({ id: 'c1', durationMinutes: 25, intention: 'Write parser tests' });
  const afterComplete = applyFocusSessionToState(fresh, completed);
  assert.equal(afterComplete.today.deepFocusMinutes, 25);

  const nsdr = makeRecord({ id: 'n1', durationMinutes: 10, kind: 'nsdr', intention: 'NSDR' });
  const afterNsdr = applyFocusSessionToState(afterComplete, nsdr);
  assert.equal(afterNsdr.today.deepFocusMinutes, 25);
  assert.equal(afterNsdr.focusSessions.length, 2);

  const strictQuit = makeRecord({
    id: 'q1',
    durationMinutes: 12,
    status: 'abandoned',
    strictMode: true,
    intention: 'Deep draft',
  });
  const afterStrictQuit = applyFocusSessionToState(afterNsdr, strictQuit);
  assert.equal(afterStrictQuit.elo, fresh.elo + LOCK_BYPASS_CHEAT_ELO);
  assert.equal(afterStrictQuit.honor, fresh.honor + LOCK_BYPASS_CHEAT_HONOR);
  assert.equal(afterStrictQuit.today.lockBypasses, 1);

  const casualQuit = makeRecord({
    id: 'q2',
    durationMinutes: 6,
    status: 'abandoned',
    strictMode: false,
  });
  const afterCasualQuit = applyFocusSessionToState(afterStrictQuit, casualQuit);
  assert.equal(afterCasualQuit.elo, afterStrictQuit.elo);
  assert.equal(afterCasualQuit.honor, afterStrictQuit.honor);
});

test('updateFocusResumeNote persists through storage migration', () => {
  const day = '2026-12-23';
  const fresh = createFreshState(DEFAULT_HABITS_CATALOG, day);
  const completed = makeRecord({ id: 'r1', durationMinutes: 50, breakMinutes: 10, strictMode: true });
  const withSession = applyFocusSessionToState(fresh, completed);
  const updatedSessions = updateFocusResumeNote(
    withSession.focusSessions,
    completed.id,
    'Next: test fade-out ramp'
  );
  assert.equal(updatedSessions[0]?.resumeNote, 'Next: test fade-out ramp');

  const migrated = migrateV1ToV2({ ...withSession, focusSessions: updatedSessions });
  assert.equal(migrated.valid, true);
  assert.equal(migrated.state?.focusSessions[0]?.resumeNote, 'Next: test fade-out ramp');
});
