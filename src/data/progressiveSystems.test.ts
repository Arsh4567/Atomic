import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSystemHabits,
  CAPACITY_QUESTIONS,
  computeWellBeingScore,
  CRUCIBLE_PLANS,
  formatOffsetClock,
  formatRelativeOffset,
  PROGRESSIVE_SYSTEMS,
  SAFETY_SCREENING_ITEMS,
  scoreCapacityIndex,
} from './progressiveSystems';
import { getHabitSessionSeconds } from './habitsCatalog';

test('all 10 Progressive Systems enforce PDF biological guardrails', () => {
  assert.equal(PROGRESSIVE_SYSTEMS.length, 10);
  for (let i = 0; i < PROGRESSIVE_SYSTEMS.length; i++) {
    const sys = PROGRESSIVE_SYSTEMS[i];
    assert.equal(sys.tier, i + 1);
    assert.equal(sys.sleepFloorHours, 7.5);
    assert.ok(sys.deepWorkMinutes <= 240, `Tier ${sys.tier} exceeded 240m ceiling`);
    assert.equal(sys.blocks.length, 4, `Tier ${sys.tier} must have 4 chained blocks`);
    if (sys.tier >= 8) {
      assert.equal(sys.earnedUnlockOnly, true);
    } else {
      assert.equal(sys.earnedUnlockOnly, false);
    }
    if (sys.trainJumpRatio !== null) {
      assert.ok(
        sys.trainJumpRatio >= 1.09 && sys.trainJumpRatio <= 1.2,
        `Tier ${sys.tier} trainJumpRatio ${sys.trainJumpRatio} outside 1.09–1.20`
      );
    }
  }
});

test('60-second Capacity Index applies Goldilocks Safety Cap strictly at Tier 7', () => {
  assert.equal(CAPACITY_QUESTIONS.length, 5);
  assert.equal(scoreCapacityIndex({ sleep: 4, focus: 4, training: 4, digital: 4, schedule: 4 }).recommendedTier, 2);
  assert.equal(scoreCapacityIndex({ sleep: 0, focus: 0, training: 0, digital: 0, schedule: 0 }).recommendedTier, 1);
  assert.equal(scoreCapacityIndex({ sleep: 12, focus: 12, training: 12, digital: 4, schedule: 4 }).recommendedTier, 4);
  const maxRes = scoreCapacityIndex({ sleep: 20, focus: 20, training: 20, digital: 20, schedule: 20 });
  assert.equal(maxRes.score, 100);
  assert.equal(maxRes.recommendedTier, 7, 'Must never assign Tiers 8–10 on Day 1');
});

test('buildSystemHabits shifts wake-anchored offsets and builds valid guided timer steps', () => {
  assert.equal(formatOffsetClock('07:00', 120), '09:00');
  assert.equal(formatRelativeOffset(390), 'T+6:30');
  const { habits, meta } = buildSystemHabits(PROGRESSIVE_SYSTEMS[0], '07:00');
  assert.equal(habits.length, 4);
  assert.equal(meta.targetDailyCount, 4);
  assert.ok(habits[0].name.includes('07:00'));
  assert.ok(habits[1].name.includes('09:00'));
  for (const h of habits) {
    assert.ok(h.steps && h.steps.length >= 2);
    assert.ok(getHabitSessionSeconds(h) >= 600);
  }
});

test('all 3 Crucible Plans and 4 Safety Screening items match PDF specs', () => {
  assert.equal(CRUCIBLE_PLANS.length, 3);
  assert.deepEqual(
    CRUCIBLE_PLANS.map((p) => p.days),
    [10, 21, 90]
  );
  assert.equal(CRUCIBLE_PLANS[0].rules.length, 7);
  assert.equal(CRUCIBLE_PLANS[1].rules.length, 8);
  assert.equal(CRUCIBLE_PLANS[2].phases.length, 3);
  assert.equal(SAFETY_SCREENING_ITEMS.length, 4);
});

test('computeWellBeingScore calculates Sleep - Fatigue - DOMS - Stress accurately', () => {
  assert.deepEqual(
    computeWellBeingScore({ sleep: 6, fatigue: 2, soreness: 2, stress: 2 }),
    { score: 0, deloadRecommended: false }
  );
  assert.deepEqual(
    computeWellBeingScore({ sleep: 1, fatigue: 6, soreness: 6, stress: 5 }),
    { score: -16, deloadRecommended: true }
  );
});
