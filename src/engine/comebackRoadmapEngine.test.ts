import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_DEEP_CAP_MINUTES, DEEP_BLOCK_LADDER } from '../data/comebackTracks';
import {
  createComebackRoadmap,
  estimateAutomaticity,
  evaluateReentryFloor,
  evaluateSundayCalibration,
  getEffectiveTier,
  getRoadmapPosition,
  isCircadianGuardrailActive,
  normalizeComebackRoadmap,
  recordRoadmapDeepMinutes,
  toggleRoadmapAnchor,
} from './comebackRoadmapEngine';

function makeBaseRoadmap() {
  return createComebackRoadmap({
    trackId: 'exam_deep_study',
    startDate: '2027-01-01',
    bedtimeCutoff: '21:30',
    woop: {
      wish: 'Finish syllabus calmly',
      outcome: 'Walk into exams confident',
      innerObstacle: 'Late-night scrolling when tired',
      ifThenPlan: 'If I feel tired at 9:30 pm, then I park my phone outside.',
    },
    capstoneTitle: 'Complete 6 full mock papers',
    workingTier: 3,
  });
}

test('Sunday calibration thresholds at 85, 84, 60, and 59 enforce exact tier changes', () => {
  const base = makeBaseRoadmap();

  const up = evaluateSundayCalibration(base, 85, undefined, '2027-01-14');
  assert.equal(up.action, 'PROGRESS_OVERLOAD');
  assert.equal(up.state.workingTier, 4);

  const holdHigh = evaluateSundayCalibration(base, 84, undefined, '2027-01-14');
  assert.equal(holdHigh.action, 'CONSOLIDATE_HOLD');
  assert.equal(holdHigh.state.workingTier, 3);

  const holdLow = evaluateSundayCalibration(base, 60, undefined, '2027-01-14');
  assert.equal(holdLow.action, 'CONSOLIDATE_HOLD');
  assert.equal(holdLow.state.workingTier, 3);

  const down = evaluateSundayCalibration(base, 59, 'Poor sleep', '2027-01-14');
  assert.equal(down.action, 'DEESCALATE_AND_AUDIT');
  assert.equal(down.state.workingTier, 2);
  assert.equal(down.state.lastDecision?.frictionReason, 'Poor sleep');
});

test('Deload weeks (Week 6 and Week 9) drop effective tier by -2 and bank preDeloadEarnedUpgrade', () => {
  const base = { ...makeBaseRoadmap(), workingTier: 4 };

  // Day 36 = Week 6 (Deload)
  const w6Pos = getRoadmapPosition(base, '2027-02-05');
  assert.equal(w6Pos.weekNumber, 6);
  assert.equal(w6Pos.phase, 2);
  assert.equal(w6Pos.isDeloadWeek, true);
  assert.equal(getEffectiveTier(base, '2027-02-05').tier, 2);

  // Earning >= 85% during deload banks upgrade instead of jumping mid-deload
  const duringDeload = evaluateSundayCalibration(base, 90, undefined, '2027-02-05');
  assert.equal(duringDeload.action, 'PROGRESS_OVERLOAD');
  assert.equal(duringDeload.state.workingTier, 4);
  assert.equal(duringDeload.state.preDeloadEarnedUpgrade, true);

  // Holding in Week 7 cashes in the banked preDeloadEarnedUpgrade
  const w7Hold = evaluateSundayCalibration(duringDeload.state, 75, undefined, '2027-02-14');
  assert.equal(w7Hold.action, 'CONSOLIDATE_HOLD');
  assert.equal(w7Hold.state.workingTier, 5);
  assert.equal(w7Hold.state.preDeloadEarnedUpgrade, false);

  // Day 57 = Week 9 (Deload)
  const w9Pos = getRoadmapPosition(base, '2027-02-26');
  assert.equal(w9Pos.weekNumber, 9);
  assert.equal(w9Pos.isDeloadWeek, true);
});

test('2 missed active days activate Re-Entry Floor, plannedRestDates exempts days, and completing restores normal tier', () => {
  let state = makeBaseRoadmap();
  state = toggleRoadmapAnchor(state, '2027-01-01', 'morning_primer', true);

  // Missed Jan 2 & Jan 3 -> on Jan 4, Re-Entry Floor activates (2 days)
  const floored = evaluateReentryFloor(state, '2027-01-04');
  assert.equal(floored.reentryFloorDaysLeft, 2);
  assert.equal(getEffectiveTier(floored, '2027-01-04').tier, 0);

  // Planned rest day on Jan 3 exempts it, so only 1 active day missed -> no floor
  const withRest = { ...state, plannedRestDates: ['2027-01-03'] };
  const notFloored = evaluateReentryFloor(withRest, '2027-01-04');
  assert.equal(notFloored.reentryFloorDaysLeft, 0);

  // Completing an anchor on Jan 4 and Jan 5 restores normal tier
  const afterDay1 = toggleRoadmapAnchor(floored, '2027-01-04', 'morning_primer', true);
  assert.equal(afterDay1.reentryFloorDaysLeft, 1);
  const afterDay2 = toggleRoadmapAnchor(afterDay1, '2027-01-05', 'morning_primer', true);
  assert.equal(afterDay2.reentryFloorDaysLeft, 0);
  assert.equal(getEffectiveTier(afterDay2, '2027-01-05').tier, 3);
});

test('Deep block ladder and daily recording enforce the 240m hard cap', () => {
  assert.equal(DEEP_BLOCK_LADDER.length, 8);
  assert.equal(DEEP_BLOCK_LADDER[7].totalMinutes, DAILY_DEEP_CAP_MINUTES);

  let state = makeBaseRoadmap();
  state = recordRoadmapDeepMinutes(state, '2027-01-02', 180);
  state = recordRoadmapDeepMinutes(state, '2027-01-02', 120);
  assert.equal(state.deepMinutesByDate['2027-01-02'], 240);
});

test('estimateAutomaticity scales with practice and friction and references 59-66 day median (not 21 days)', () => {
  let state = makeBaseRoadmap();
  const day0 = estimateAutomaticity(state, '2027-01-01');
  assert.equal(day0.pct, 0);
  assert.match(day0.medianNote, /59–66/);
  assert.doesNotMatch(day0.medianNote, /21/);

  for (let i = 0; i < 45; i += 1) {
    const d = `2027-01-${String((i % 28) + 1).padStart(2, '0')}`;
    state = toggleRoadmapAnchor(state, i < 28 ? d : `2027-02-${String(i - 27).padStart(2, '0')}`, 'morning_primer', true);
  }
  const highFriction = estimateAutomaticity(
    { ...state, frictionRatings: [{ week: 6, score: 5, date: '2027-02-15' }] },
    '2027-02-20'
  );
  const lowFriction = estimateAutomaticity(
    { ...state, frictionRatings: [{ week: 6, score: 1, date: '2027-02-15' }] },
    '2027-02-20'
  );
  assert.ok(lowFriction.pct > highFriction.pct);
});

test('isCircadianGuardrailActive handles evening activation and midnight wrap cleanly', () => {
  // Cutoff 21:30 -> arms 60m prior at 20:30 (1230m) through 04:59 (299m)
  assert.equal(isCircadianGuardrailActive(20 * 60 + 29, '21:30'), false);
  assert.equal(isCircadianGuardrailActive(20 * 60 + 30, '21:30'), true);
  assert.equal(isCircadianGuardrailActive(23 * 60 + 45, '21:30'), true);
  assert.equal(isCircadianGuardrailActive(0 * 60 + 15, '21:30'), true);
  assert.equal(isCircadianGuardrailActive(4 * 60 + 59, '21:30'), true);
  assert.equal(isCircadianGuardrailActive(5 * 60, '21:30'), false);
  assert.equal(isCircadianGuardrailActive(14 * 60, '21:30'), false);
});

test('normalizeComebackRoadmap rejects invalid payloads and round-trips valid state', () => {
  assert.equal(normalizeComebackRoadmap(null), undefined);
  assert.equal(normalizeComebackRoadmap({ trackId: 'exam_deep_study' }), undefined);

  const valid = makeBaseRoadmap();
  const normalized = normalizeComebackRoadmap(valid);
  assert.ok(normalized);
  assert.equal(normalized.trackId, 'exam_deep_study');
  assert.equal(normalized.workingTier, 3);
});
