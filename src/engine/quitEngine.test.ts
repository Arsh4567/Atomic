import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRoadmap, QUIT_LENGTH_DAYS, QUIT_MILESTONES, QUIT_STAGES, QUIT_STEP_COUNT } from '../data/quitRoadmap';
import { QUIT_TARGETS } from '../data/quitTargets';
import type { QuitPlan } from '../types';
import { addDays } from './eloEngine';
import {
  clearQuitDay,
  completeQuitStep,
  createQuitPlan,
  endQuitPlan,
  fillQuitGap,
  formatMoneyBack,
  formatTimeBack,
  getActiveQuitPlan,
  getQuitStats,
  lightForCleanDays,
  markQuitDay,
  normalizeQuitPlans,
  pendingMilestone,
  recordQuitSlip,
  resumeQuitPlan,
  startQuitPlan,
} from './quitEngine';

const START = '2026-12-01';
const plan = (over: Partial<Parameters<typeof createQuitPlan>[0]> = {}): QuitPlan =>
  createQuitPlan(
    {
      targetId: 'scrolling',
      startDate: START,
      rule: '',
      why: 'time',
      triggers: ['Bored'],
      minutesPerDay: 120,
      moneyPerDay: 2.5,
      currency: '$',
      ...over,
    },
    '2026-12-01T08:00:00.000Z'
  );
const clean = (p: QuitPlan, from: number, count: number): QuitPlan => {
  let next = p;
  for (let i = from; i < from + count; i += 1) next = markQuitDay(next, addDays(START, i), 'clean');
  return next;
};

test('content: every target gives a full roadmap with real text', () => {
  assert.equal(new Set(QUIT_TARGETS.map((t) => t.id)).size, QUIT_TARGETS.length);
  for (const target of QUIT_TARGETS) {
    const steps = buildRoadmap(target);
    assert.equal(steps.length, QUIT_STEP_COUNT);
    assert.equal(new Set(steps.map((s) => s.id)).size, steps.length);
    let prev = 0;
    for (const step of steps) {
      assert.ok(step.day >= prev && step.day <= QUIT_LENGTH_DAYS, `${target.id}/${step.id} is out of order`);
      prev = step.day;
      assert.ok(step.why.length > 20 && !step.why.includes('undefined'));
      if (step.kind === 'checklist') assert.ok(step.actions.length >= 3, `${target.id}/${step.id} needs actions`);
      if (step.kind === 'write') assert.ok(step.prompt && step.placeholder, `${step.id} needs a prompt`);
      const stage = QUIT_STAGES.filter((s) => step.day >= s.from).pop();
      assert.equal(step.stage, stage?.id, `${step.id} is in the wrong stage`);
    }
    assert.ok(target.triggers.length >= 4 && target.swaps.length >= 4 && target.excuses.length >= 3);
  }
});

test('content: alcohol and drugs ask people to see a doctor before they stop', () => {
  for (const id of ['alcohol', 'drugs']) {
    const target = QUIT_TARGETS.find((t) => t.id === id);
    assert.equal(target?.care?.level, 'doctor');
    assert.match(`${target?.care?.title} ${target?.care?.text}`, /doctor/);
    assert.match(target?.clear[0] ?? '', /doctor/);
  }
});

test('day 1: only the preparation steps and day 1 are open', () => {
  const s = getQuitStats(plan(), START);
  assert.equal(s.started, true);
  assert.equal(s.currentDay, 1);
  assert.equal(s.cleanTotal, 0);
  assert.deepEqual(s.unanswered, []);
  assert.deepEqual(s.steps.filter((x) => x.status === 'open').map((x) => x.id), ['loop', 'clear', 'swap', 'tell', 'day1']);
  assert.equal(s.upcoming?.id, 'wave');
});

test('before the start date: preparation is open, days are not', () => {
  const s = getQuitStats(plan({ startDate: addDays(START, 2) }), START);
  assert.equal(s.started, false);
  assert.equal(s.daysUntilStart, 2);
  assert.equal(s.steps.filter((x) => x.status === 'open').length, 4);
  assert.equal(s.stage.id, 'midnight');
  const early = markQuitDay(plan({ startDate: addDays(START, 2) }), START, 'clean');
  assert.deepEqual(early.days, {});
});

test('marking today does not open the step of tomorrow', () => {
  const p = clean(plan(), 0, 1);
  assert.equal(getQuitStats(p, START).upcoming?.id, 'wave');
  assert.equal(getQuitStats(p, addDays(START, 1)).nextStep?.id, 'loop');
  assert.equal(getQuitStats(p, addDays(START, 1)).upcoming?.id, 'worsthour');
});

test('a slip costs one day, never the progress so far', () => {
  let p = clean(plan(), 0, 12);
  const before = getQuitStats(p, addDays(START, 12));
  p = recordQuitSlip(p, { date: addDays(START, 12), trigger: 'Bored', lesson: 'Leave the phone outside' });
  const after = getQuitStats(p, addDays(START, 12));
  assert.equal(after.cleanTotal, 12);
  assert.equal(after.currentDay, before.currentDay);
  assert.equal(after.light, before.light);
  assert.equal(after.run, 0);
  assert.equal(after.bestRun, 12);
  assert.equal(after.steps.filter((x) => x.status === 'locked').length, before.steps.filter((x) => x.status === 'locked').length);
  p = markQuitDay(p, addDays(START, 13), 'clean');
  const next = getQuitStats(p, addDays(START, 13));
  assert.equal(next.cleanTotal, 13);
  assert.equal(next.run, 1);
  assert.equal(p.slips.length, 1);
});

test('undoing an answer also removes the slip note of that day', () => {
  let p = recordQuitSlip(clean(plan(), 0, 2), { date: addDays(START, 2), trigger: 'x', lesson: 'y' });
  p = clearQuitDay(p, addDays(START, 2));
  assert.equal(p.slips.length, 0);
  assert.equal(p.days[addDays(START, 2)], undefined);
});

test('days away are asked about, not guessed', () => {
  const p = clean(plan(), 0, 2);
  const today = addDays(START, 6);
  const s = getQuitStats(p, today);
  assert.deepEqual(s.unanswered, [2, 3, 4, 5].map((i) => addDays(START, i)));
  assert.equal(s.cleanTotal, 2);
  assert.equal(s.run, 0);
  const filled = fillQuitGap(p, s.unanswered, [addDays(START, 4)]);
  const f = getQuitStats(filled, today);
  assert.deepEqual(f.unanswered, []);
  assert.equal(f.cleanTotal, 5);
  assert.equal(f.run, 1);
  assert.equal(f.bestRun, 4);
});

test('90 clean days bring the morning', () => {
  const p = clean(plan(), 0, 90);
  const s = getQuitStats(p, addDays(START, 89));
  assert.equal(s.arrived, true);
  assert.equal(s.light, 1);
  assert.equal(s.steps.filter((x) => x.status === 'locked').length, 0);
  assert.equal(s.nextMilestone, null);
  assert.equal(s.minutesBack, 90 * 120);
  assert.equal(s.moneyBack, 225);
  assert.equal(lightForCleanDays(0), 0);
  assert.equal(lightForCleanDays(500), 1);
});

test('milestones are celebrated once, and only the highest one after a gap', () => {
  const p = clean(plan(), 0, 8);
  assert.equal(pendingMilestone(p, 8), 7);
  assert.equal(pendingMilestone({ ...p, celebrated: 7 }, 8), null);
  assert.equal(pendingMilestone(p, 0), null);
  assert.deepEqual(QUIT_MILESTONES.map((m) => m.day), [...QUIT_MILESTONES.map((m) => m.day)].sort((a, b) => a - b));
});

test('steps keep their first date when the note changes', () => {
  let p = completeQuitStep(plan(), 'loop', 'in bed', '2026-12-01T10:00:00.000Z');
  p = completeQuitStep(p, 'loop', 'in bed at 11', '2026-12-05T10:00:00.000Z');
  assert.deepEqual(p.steps.loop, { doneAt: '2026-12-01T10:00:00.000Z', note: 'in bed at 11' });
  assert.equal(completeQuitStep(p, 'nope'), p);
});

test('one active plan at a time, and an old one can be picked up again', () => {
  const first = clean(plan(), 0, 5);
  const second = createQuitPlan({ ...plan(), targetId: 'gaming', startDate: '2026-12-10' }, '2026-12-10T08:00:00.000Z');
  let plans = startQuitPlan([first], second);
  assert.equal(getActiveQuitPlan(plans)?.id, second.id);
  assert.ok(plans.find((p) => p.id === first.id)?.endedAt);

  plans = resumeQuitPlan(plans, first.id, '2026-12-20T12:00:00.000Z');
  const active = getActiveQuitPlan(plans);
  assert.equal(active?.id, first.id);
  const s = getQuitStats(active as QuitPlan, '2026-12-20');
  assert.equal(s.cleanTotal, 5);
  assert.deepEqual(s.unanswered, []);
  assert.equal(getActiveQuitPlan([endQuitPlan(first)]), null);
  assert.equal(getActiveQuitPlan(undefined), null);
});

test('saved data: damaged plans are dropped, good ones survive a round trip', () => {
  const good = completeQuitStep(recordQuitSlip(clean(plan(), 0, 3), { date: addDays(START, 3), trigger: 'a', lesson: 'b' }), 'loop', 'x');
  const round = normalizeQuitPlans(JSON.parse(JSON.stringify([good])));
  assert.deepEqual(round, [good]);
  const bad = normalizeQuitPlans([
    null,
    { id: 'x' },
    { ...good, id: 'y', targetId: 'nope' },
    { ...good, id: 'z', startDate: 'soon' },
    { ...good, id: 'ok', days: { __proto__: 'clean', '2026-12-01': 'maybe', '2026-12-02': 'clean' }, steps: { hack: { doneAt: 'x' } }, minutesPerDay: 1e9, slips: 'no' },
  ]);
  assert.equal(bad.length, 1);
  assert.deepEqual(bad[0].days, { '2026-12-02': 'clean' });
  assert.deepEqual(bad[0].steps, {});
  assert.deepEqual(bad[0].slips, []);
  assert.equal(bad[0].minutesPerDay, 960);
  assert.deepEqual(normalizeQuitPlans('nope'), []);
});

test('time and money are easy to read', () => {
  assert.equal(formatTimeBack(45), '45 min');
  assert.equal(formatTimeBack(150), '2.5 h');
  assert.equal(formatTimeBack(60 * 72), '3 days');
  assert.equal(formatMoneyBack(12.5, '€'), '€12.50');
  assert.equal(formatMoneyBack(30, '₹'), '₹30');
});
