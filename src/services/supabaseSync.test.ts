import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState } from '../engine/eloEngine';
import { createComebackRoadmap } from '../engine/comebackRoadmapEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';
import { buildPushPayload, type SupabaseUserSummary } from './supabaseSync';

const USER: SupabaseUserSummary = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'test@example.com',
  displayName: 'Test User',
  avatarUrl: null,
};

test('buildPushPayload sets elo_credited boolean on urge_events rows', () => {
  const state = createFreshState(SAMPLE_TEST_HABITS, '2027-01-02');
  state.urgeLogs = [
    {
      id: 'urge_1',
      timestamp: '2027-01-02T10:00:00.000Z',
      trigger: 'Bored',
      outcome: 'surfed',
      durationSeconds: 60,
      targetApp: 'Reels',
    },
  ];

  const payload = buildPushPayload(USER, state, null);
  const urgeRows = payload.urge_events as Array<Record<string, unknown>>;
  assert.equal(urgeRows.length, 1);
  assert.equal(urgeRows[0]?.elo_credited, false);
});

test('buildPushPayload persists slipAutopsyPatches and comebackRoadmap in progression_state', () => {
  const state = createFreshState(SAMPLE_TEST_HABITS, '2027-01-02');
  state.slipAutopsyPatches = [
    {
      id: 'patch_1',
      planId: 'plan_1',
      date: '2027-01-02',
      createdAt: '2027-01-02T09:00:00.000Z',
      internalState: 'bored',
      contextTag: 'Late night',
      wantingRatingBefore: 8,
      likingRatingAfter: 2,
      loopholeCode: 'phone_in_reach',
      environmentalFix: 'Charge phone outside bedroom',
      ifThenRule: 'If 22:30 hits, put phone on kitchen counter.',
      checkpoints: { '2027-01-03': false },
      status: 'active',
    },
  ];
  state.comebackRoadmap = createComebackRoadmap({
    trackId: 'exam_deep_study',
    title: 'Finals Sprint',
    startDate: '2027-01-02',
    bedtimeCutoff: '22:00',
    workingTier: 1,
    woop: {
      wish: 'Finish exams calmly',
      outcome: 'Steady energy',
      innerObstacle: 'Checking phone',
      ifThenPlan: 'Park phone in hallway.',
    },
    capstoneTitle: 'Complete mock exams',
    capstoneMilestones: ['Set up schedule'],
  });

  const payload = buildPushPayload(USER, state, null);
  const prog = (payload.profile as Record<string, unknown>).progression_state as Record<string, unknown>;
  assert.ok(Array.isArray(prog.slipAutopsyPatches));
  assert.equal((prog.slipAutopsyPatches as unknown[]).length, 1);
  assert.equal((prog.comebackRoadmap as Record<string, unknown>).title, 'Finals Sprint');
});
