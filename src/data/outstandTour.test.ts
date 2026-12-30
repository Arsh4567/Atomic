import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTSTAND_GRUMPY_LINES,
  OUTSTAND_IDLE_NUDGE_LINES,
  OUTSTAND_IDLE_SAD_LINES,
  OUTSTAND_OFF_PAGE_LINES,
  OUTSTAND_POKE_LINES,
  OUTSTAND_TOUR_STEPS,
  pickLine,
} from '../data/outstandTour';

test('Outstand tour steps have unique ids, copy, and start on the left side', () => {
  assert.ok(OUTSTAND_TOUR_STEPS.length >= 5);
  assert.equal(OUTSTAND_TOUR_STEPS[0].preferredSide, 'left');
  const ids = new Set<string>();
  for (const step of OUTSTAND_TOUR_STEPS) {
    assert.ok(step.id.length > 0);
    assert.equal(ids.has(step.id), false, `duplicate step id: ${step.id}`);
    ids.add(step.id);
    assert.ok(step.title.length > 0);
    assert.ok(step.text.length > 0);
  }
});

test('cross-page steps never auto-complete on nav click and always have in-page targets', () => {
  const crossPage = OUTSTAND_TOUR_STEPS.filter((s) => s.targetTab !== null);
  assert.ok(crossPage.length >= 3);
  for (const step of crossPage) {
    assert.equal(
      Boolean(step.advanceOnTargetClick),
      false,
      `step "${step.id}" must not auto-complete when navigating to ${step.targetTab}`
    );
    assert.ok(step.pageSelectors && step.pageSelectors.length > 0, `${step.id} needs pageSelectors`);
    assert.ok(step.offPagePrompt && step.offPagePrompt.length > 0, `${step.id} needs offPagePrompt`);
    assert.ok(step.arrivalText && step.arrivalText.length > 0, `${step.id} needs arrivalText`);
  }
});

test('reactive dialogue pools are populated and pickLine wraps safely', () => {
  for (const pool of [
    OUTSTAND_OFF_PAGE_LINES,
    OUTSTAND_IDLE_NUDGE_LINES,
    OUTSTAND_IDLE_SAD_LINES,
    OUTSTAND_POKE_LINES,
    OUTSTAND_GRUMPY_LINES,
  ]) {
    assert.ok(pool.length >= 2);
    assert.ok(pickLine(pool, 0).length > 0);
    assert.ok(pickLine(pool, 99).length > 0);
    assert.ok(pickLine(pool, -3).length > 0);
  }
});
