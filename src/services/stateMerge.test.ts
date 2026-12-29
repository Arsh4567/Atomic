import assert from 'node:assert/strict';
import test from 'node:test';
import { createAutostartDemoState } from '../engine/eloEngine';
import { applyUnifiedDailyRollover, awardFocusEloV3, completeHabitV3, undoHabitV3 } from '../engine/eloEngineV3';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';
import type { UserState, VoiceNoteMeta } from '../types';
import {
  clearQuitDay,
  completeQuitStep,
  createQuitPlan,
  markQuitDay,
  recordQuitSlip,
  startQuitPlan,
  updateQuitPlan,
} from '../engine/quitEngine';
import { fingerprintState, mergeUserStates } from './stateMerge';

const DAY = '2026-12-27';

function baseState(): UserState {
  return {
    ...createAutostartDemoState(SAMPLE_TEST_HABITS, DAY),
    elo: 1000,
    isWarmupDay: false,
    daysElapsed: 10,
    honor: 75,
    streak: 3,
    freezes: 1,
    eloLedger: [],
    habitStats: {},
    history: [],
    voiceNotes: [],
  };
}
const complete = (s: UserState, id: string) => completeHabitV3(s, id, 0).state;
const done = (s: UserState) => Object.keys(s.today.completedDeltas).sort();
const note = (id: string, createdAt = `${DAY}T10:00:00.000Z`): VoiceNoteMeta => ({
  id,
  createdAt,
  title: id,
  transcript: '',
  durationSeconds: 0,
  hasAudio: false,
  mimeType: 'text/plain',
});

test('merge: a side that did not change never overwrites the other', () => {
  const base = baseState();
  const changed = complete(base, base.assignedHabitIds[1]);
  assert.equal(fingerprintState(mergeUserStates(base, base, changed)), fingerprintState(changed));
  assert.equal(fingerprintState(mergeUserStates(base, changed, base)), fingerprintState(changed));
});

test('merge: habits done on two devices are all kept, and each counts once', () => {
  const base = baseState();
  const [a, b, c] = base.assignedHabitIds;
  const phone = complete(complete(base, a), b);
  const laptop = complete(complete(base, b), c);
  const merged = mergeUserStates(base, phone, laptop);
  assert.deepEqual(done(merged), [a, b, c].sort());
  const oneDevice = complete(complete(complete(base, a), b), c);
  assert.ok(Math.abs(merged.elo - oneDevice.elo) <= 1, `${merged.elo} vs ${oneDevice.elo}`);
});

test('merge: undoing a habit on one device is not reversed by the other', () => {
  const start = baseState();
  const [a, b] = start.assignedHabitIds;
  const base = complete(start, a);
  const phone = undoHabitV3(base, a).state;
  const laptop = complete(base, b);
  assert.deepEqual(done(mergeUserStates(base, phone, laptop)), [b]);
});

test('merge: a day finished offline keeps the streak that the other device thought was lost', () => {
  const base = { ...baseState(), freezes: 0 };
  // The phone was offline and did a habit; the laptop rolled over to the next day without it
  const phone = complete(base, base.assignedHabitIds[0]);
  const laptop = applyUnifiedDailyRollover(base, '2026-12-28');
  assert.equal(laptop.streak, 0);
  const merged = mergeUserStates(base, phone, laptop);
  assert.equal(merged.today.date, '2026-12-28');
  assert.equal(merged.streak, 4);
  assert.equal(merged.history.filter((h) => h.date === DAY).length, 1);
});

test('merge: plan edits from both sides are combined', () => {
  const base = baseState();
  const extra = base.catalog.find((h) => !base.assignedHabitIds.includes(h.id))!.id;
  const removed = base.assignedHabitIds[0];
  const phone = { ...base, assignedHabitIds: [...base.assignedHabitIds, extra] };
  const laptop = { ...base, assignedHabitIds: base.assignedHabitIds.slice(1) };
  const merged = mergeUserStates(base, phone, laptop);
  assert.ok(merged.assignedHabitIds.includes(extra));
  assert.ok(!merged.assignedHabitIds.includes(removed));
});

test('merge: notes added on both sides stay and deleted ones do not come back', () => {
  const base = { ...baseState(), voiceNotes: [note('old'), note('gone')] };
  const phone = { ...base, voiceNotes: [note('phone'), note('old'), note('gone')] };
  const laptop = { ...base, voiceNotes: [note('laptop'), note('old')] };
  const ids = mergeUserStates(base, phone, laptop).voiceNotes.map((n) => n.id).sort();
  assert.deepEqual(ids, ['laptop', 'old', 'phone']);
});

test('merge: focus Elo from both devices is added', () => {
  const base = baseState();
  const phone = awardFocusEloV3(base, 25, 'Study').state;
  const laptop = complete(base, base.assignedHabitIds[1]);
  const merged = mergeUserStates(base, phone, laptop);
  const expected = base.elo + (phone.elo - base.elo) + (laptop.elo - base.elo);
  assert.ok(phone.elo > base.elo);
  assert.ok(Math.abs(merged.elo - expected) <= 1, `${merged.elo} vs ${expected}`);
});

test('merge: running it again on its own result changes nothing', () => {
  const base = baseState();
  const phone = complete(base, base.assignedHabitIds[0]);
  const laptop = complete(base, base.assignedHabitIds[1]);
  const merged = mergeUserStates(base, phone, laptop);
  assert.equal(fingerprintState(mergeUserStates(merged, merged, merged)), fingerprintState(merged));
  assert.equal(fingerprintState(mergeUserStates(laptop, merged, laptop)), fingerprintState(merged));
});

function quitBase(): UserState {
  const plan = createQuitPlan(
    {
      targetId: 'gaming',
      startDate: '2026-12-20',
      rule: '',
      why: 'time',
      triggers: [],
      minutesPerDay: 60,
      moneyPerDay: 0,
      currency: '$',
    },
    '2026-12-20T08:00:00.000Z'
  );
  return { ...baseState(), quitPlans: [markQuitDay(plan, '2026-12-20', 'clean')] };
}
const onPlan = (s: UserState, fn: Parameters<typeof updateQuitPlan>[2]): UserState => ({
  ...s,
  quitPlans: updateQuitPlan(s.quitPlans, s.quitPlans?.[0].id ?? '', fn),
});

test('merge: roadmap work done on two devices is kept from both', () => {
  const base = quitBase();
  const phone = onPlan(base, (p) => completeQuitStep(markQuitDay(p, '2026-12-21', 'clean'), 'loop', 'in bed'));
  const laptop = onPlan(base, (p) => completeQuitStep({ ...p, why: 'marks' }, 'clear'));
  const merged = mergeUserStates(base, phone, laptop).quitPlans?.[0];
  assert.deepEqual(merged?.days, { '2026-12-20': 'clean', '2026-12-21': 'clean' });
  assert.deepEqual(Object.keys(merged?.steps ?? {}).sort(), ['clear', 'loop']);
  assert.equal(merged?.why, 'marks');
});

test('merge: slip beats clean for the same day, and an undone answer stays undone', () => {
  const base = quitBase();
  const phone = onPlan(base, (p) => markQuitDay(p, '2026-12-21', 'clean'));
  const laptop = onPlan(base, (p) => recordQuitSlip(p, { date: '2026-12-21', trigger: 'x', lesson: 'y' }));
  const merged = mergeUserStates(base, phone, laptop);
  assert.equal(merged.quitPlans?.[0].days['2026-12-21'], 'slip');
  assert.equal(merged.quitPlans?.[0].slips.length, 1);

  const undone = onPlan(merged, (p) => clearQuitDay(p, '2026-12-21'));
  const other = onPlan(merged, (p) => completeQuitStep(p, 'tell'));
  const again = mergeUserStates(merged, undone, other).quitPlans?.[0];
  assert.equal(again?.days['2026-12-21'], undefined);
  assert.equal(again?.slips.length, 0);
  assert.ok(again?.steps.tell);
});

test('merge: a plan started on one device survives work on the other', () => {
  const base = baseState();
  const plan = quitBase().quitPlans?.[0];
  assert.ok(plan);
  const phone: UserState = { ...base, quitPlans: startQuitPlan(base.quitPlans, plan) };
  const laptop = complete(base, base.assignedHabitIds[0]);
  const merged = mergeUserStates(base, phone, laptop);
  assert.equal(merged.quitPlans?.length, 1);
  assert.equal(done(merged).length, 1);
});
