import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLIP_RECOVERY_LINES,
  compileAutopsyPatch,
  computeRollingIntegrityPct,
  computeSensitizationGap,
  createSlipAutopsyPatch,
  getActivePatches,
  normalizeSlipAutopsyPatches,
  togglePatchCheckpoint,
} from './slipAutopsyEngine';

test('compileAutopsyPatch maps loophole, state, and context deterministically', () => {
  const res = compileAutopsyPatch({
    loopholeCode: 'phone_in_reach',
    internalState: 'tired',
    contextTag: 'In bed at night',
  });
  assert.match(res.environmentalFix, /21:30|bedroom/i);
  assert.match(res.environmentalFix, /In bed at night/);
  assert.match(res.ifThenRule, /^If .+, then I .+\.$/);
  assert.match(res.ifThenRule, /In bed at night/);
});

test('computeRollingIntegrityPct handles empty histories, slips, and 30-day window boundaries', () => {
  const empty = computeRollingIntegrityPct({}, '2026-12-31', 30);
  assert.deepEqual(empty, { pct: 100, cleanDays: 0, trackedDays: 0 });

  const days = {
    '2026-11-15': 'slip' as const, // outside 30-day window
    '2026-12-02': 'clean' as const, // inside 30-day window (day 1 of 30)
    '2026-12-10': 'clean' as const,
    '2026-12-20': 'slip' as const,
    '2026-12-31': 'clean' as const,
  };
  const res = computeRollingIntegrityPct(days, '2026-12-31', 30);
  assert.equal(res.trackedDays, 4);
  assert.equal(res.cleanDays, 3);
  assert.equal(res.pct, 75);
});

test('computeSensitizationGap calculates Wanting minus Liking accurately', () => {
  assert.deepEqual(computeSensitizationGap([]), {
    avgWanting: 0,
    avgLiking: 0,
    gap: 0,
    count: 0,
  });

  const p1 = createSlipAutopsyPatch({
    planId: 'plan_1',
    date: '2026-12-28',
    internalState: 'bored',
    contextTag: 'After school',
    wantingRatingBefore: 9,
    likingRatingAfter: 3,
    loopholeCode: 'no_swap_ready',
  });
  const p2 = createSlipAutopsyPatch({
    planId: 'plan_1',
    date: '2026-12-30',
    internalState: 'stressed',
    contextTag: 'Late night',
    wantingRatingBefore: 7,
    likingRatingAfter: 2,
    loopholeCode: 'late_night_alone',
  });

  const gap = computeSensitizationGap([p1, p2]);
  assert.equal(gap.count, 2);
  assert.equal(gap.avgWanting, 8);
  assert.equal(gap.avgLiking, 2.5);
  assert.equal(gap.gap, 5.5);
});

test('togglePatchCheckpoint transitions to patch_held at 3/3 and supports needs_stronger_friction', () => {
  let patch = createSlipAutopsyPatch({
    planId: 'plan_1',
    date: '2026-12-28',
    internalState: 'autopilot',
    contextTag: 'Desk',
    wantingRatingBefore: 8,
    likingRatingAfter: 3,
    loopholeCode: 'phone_in_reach',
  });

  assert.deepEqual(Object.keys(patch.checkpoints).sort(), [
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
  ]);
  assert.equal(patch.status, 'active');

  patch = togglePatchCheckpoint(patch, '2026-12-29', true);
  patch = togglePatchCheckpoint(patch, '2026-12-30', true);
  assert.equal(patch.status, 'active');

  patch = togglePatchCheckpoint(patch, '2026-12-31', true);
  assert.equal(patch.status, 'patch_held');

  const flagged = togglePatchCheckpoint(patch, '2026-12-31', false, true);
  assert.equal(flagged.status, 'needs_stronger_friction');
  assert.equal(flagged.checkpoints['2026-12-31'], false);
});

test('getActivePatches filters by planId, 72h window, and unresolved checkpoints', () => {
  const recent = createSlipAutopsyPatch({
    id: 'p_recent',
    planId: 'plan_a',
    date: '2026-12-29',
    createdAt: '2026-12-29T20:00:00.000Z',
    internalState: 'tired',
    contextTag: 'Night',
    wantingRatingBefore: 8,
    likingRatingAfter: 3,
    loopholeCode: 'late_night_alone',
  });
  let oldHeld = createSlipAutopsyPatch({
    id: 'p_old_held',
    planId: 'plan_a',
    date: '2026-12-10',
    createdAt: '2026-12-10T20:00:00.000Z',
    internalState: 'bored',
    contextTag: 'Desk',
    wantingRatingBefore: 7,
    likingRatingAfter: 4,
    loopholeCode: 'no_swap_ready',
  });
  oldHeld = togglePatchCheckpoint(oldHeld, '2026-12-11', true);
  oldHeld = togglePatchCheckpoint(oldHeld, '2026-12-12', true);
  oldHeld = togglePatchCheckpoint(oldHeld, '2026-12-13', true);

  const otherPlan = createSlipAutopsyPatch({
    id: 'p_other',
    planId: 'plan_b',
    date: '2026-12-30',
    createdAt: '2026-12-30T20:00:00.000Z',
    internalState: 'stressed',
    contextTag: 'Work',
    wantingRatingBefore: 8,
    likingRatingAfter: 2,
    loopholeCode: 'phone_in_reach',
  });

  const active = getActivePatches([recent, oldHeld, otherPlan], 'plan_a', '2026-12-31');
  assert.deepEqual(
    active.map((p) => p.id),
    ['p_recent']
  );
  assert.equal(SLIP_RECOVERY_LINES.length, 10);
});

test('normalizeSlipAutopsyPatches safely drops malformed entries and preserves valid patches', () => {
  const valid = createSlipAutopsyPatch({
    id: 'patch_ok',
    planId: 'plan_1',
    date: '2026-12-30',
    internalState: 'anxious',
    contextTag: 'Before exam',
    wantingRatingBefore: 9,
    likingRatingAfter: 2,
    loopholeCode: 'ignored_first_urge',
  });
  const normalized = normalizeSlipAutopsyPatches([null, { id: 'bad' }, valid]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].id, 'patch_ok');
  assert.equal(normalized[0].wantingRatingBefore, 9);
});
