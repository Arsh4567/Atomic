import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState } from '../engine/eloEngine';
import { createQuitPlan } from '../engine/quitEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';
import {
  applyAppActions,
  buildCompactAppContext,
  buildLocalStatusSummary,
  restoreAppUndoSnapshot,
} from './aiAppActions';
import { GUEST_MAX_WRITTEN_NOTES } from './permissions';

function makeState() {
  return createFreshState(SAMPLE_TEST_HABITS, '2026-12-27');
}

test('buildCompactAppContext never leaks private quitPlans, slipAutopsyPatches, or voiceNotes', () => {
  const state = makeState();
  state.quitPlans = [
    createQuitPlan({
      targetId: 'scrolling',
      startDate: '2026-12-20',
      rule: 'No short-form feeds after 21:00',
      triggers: ['secret trigger phrase'],
      minutesPerDay: 45,
      moneyPerDay: 0,
      currency: 'USD',
      why: 'private secret reason',
    }),
  ];
  state.slipAutopsyPatches = [
    {
      id: 'patch_1',
      planId: state.quitPlans[0].id,
      date: '2026-12-26',
      createdAt: '2026-12-26T00:00:00.000Z',
      internalState: 'tired',
      contextTag: 'private slip trigger',
      wantingRatingBefore: 8,
      likingRatingAfter: 2,
      loopholeCode: 'phone_in_reach',
      environmentalFix: 'Charge phone in kitchen',
      ifThenRule: 'secret patch rule',
      checkpoints: {},
      status: 'active',
    },
  ];
  state.voiceNotes = [
    {
      id: 'note_1',
      createdAt: '2026-12-26T00:00:00.000Z',
      title: 'Private Letter',
      transcript: 'super confidential journal text',
      durationSeconds: 0,
      hasAudio: false,
      mimeType: 'text/plain',
    },
  ];

  const ctx = buildCompactAppContext({
    state,
    activeTab: 'roadmap',
    displayName: 'Alex',
    isLight: false,
    focusRunning: true,
    focusTask: 'Deep math',
    focusMinutesLeft: 18,
    todayDeepMinutes: 42,
  });

  const serialized = JSON.stringify(ctx);
  assert.doesNotMatch(serialized, /quitPlans|secret trigger|private secret reason/);
  assert.doesNotMatch(serialized, /slipAutopsyPatches|private slip trigger|secret patch rule/);
  assert.doesNotMatch(serialized, /voiceNotes|super confidential journal text|Private Letter/);
  assert.equal(ctx.theme, 'dark');
  assert.equal(ctx.focusRunning, true);
  assert.equal(ctx.todayDeepMinutes, 42);
});

test('applyAppActions updates theme, sleep times, tomorrow step, and reverts cleanly on Undo', () => {
  const state = makeState();
  const prevWake = state.circadian.wakeTime;
  const prevBed = state.circadian.bedTime;
  const prevThemePref = state.circadian.themePreference;

  const res = applyAppActions(
    state,
    [
      { type: 'set_theme', theme: 'light' },
      { type: 'set_sleep_times', wakeTime: '06:30', bedTime: '22:15' },
      { type: 'save_tomorrow_step', text: 'Write 1 paragraph before phone' },
    ],
    'member'
  );

  assert.equal(res.mutated, true);
  assert.equal(res.nextState.circadian.themePreference, 'daylight');
  assert.equal(res.nextState.circadian.autoCircadian, false);
  assert.equal(res.nextState.circadian.wakeTime, '06:30');
  assert.equal(res.nextState.circadian.bedTime, '22:15');
  assert.equal(
    res.nextState.dailyRhythms?.dailyRituals[state.today.date]?.tomorrowInbox,
    'Write 1 paragraph before phone'
  );
  assert.equal(res.receipts.length, 3);
  assert.ok(res.undoSnapshot);

  const undone = restoreAppUndoSnapshot(res.nextState, res.undoSnapshot!);
  assert.equal(undone.circadian.themePreference, prevThemePref);
  assert.equal(undone.circadian.wakeTime, prevWake);
  assert.equal(undone.circadian.bedTime, prevBed);
  assert.equal(undone.dailyRhythms?.dailyRituals[state.today.date]?.tomorrowInbox, undefined);
});

test('applyAppActions rejects invalid sleep times without mutating state', () => {
  const state = makeState();
  const res = applyAppActions(
    state,
    [{ type: 'set_sleep_times', wakeTime: '25:99' }],
    'member'
  );
  assert.equal(res.mutated, false);
  assert.equal(res.skippedReasons.length, 1);
  assert.equal(res.receipts[0]?.kind, 'skipped');
});

test('applyAppActions adds Manifestation notes, enforces guest cap, and undoes added notes', () => {
  const state = makeState();
  const added = applyAppActions(
    state,
    [{ type: 'add_note', title: 'Stay grounded', text: 'Remember why you started.' }],
    'guest'
  );
  assert.equal(added.mutated, true);
  assert.equal(added.nextState.voiceNotes.length, 1);
  assert.equal(added.effects.addedNotes?.length, 1);

  const undone = restoreAppUndoSnapshot(added.nextState, added.undoSnapshot!);
  assert.equal(undone.voiceNotes.length, 0);

  const cappedState = makeState();
  cappedState.voiceNotes = Array.from({ length: GUEST_MAX_WRITTEN_NOTES }, (_, i) => ({
    id: `n_${i}`,
    createdAt: '2026-12-27T00:00:00.000Z',
    title: `Note ${i}`,
    transcript: 'Body',
    durationSeconds: 0,
    hasAudio: false,
    mimeType: 'text/plain',
  }));
  const blocked = applyAppActions(
    cappedState,
    [{ type: 'add_note', title: 'Too many', text: 'Blocked for guests.' }],
    'guest'
  );
  assert.equal(blocked.mutated, false);
  assert.equal(blocked.receipts[0]?.kind, 'skipped');
});

test('applyAppActions builds 12-week plan, toggles anchors, switches modes, and enforces 5/5 milestone cap', () => {
  const state = makeState();
  const created = applyAppActions(
    state,
    [
      {
        type: 'create_comeback_plan',
        trackId: 'exam_deep_study',
        title: 'Finals Sprint',
        wish: 'Pass every exam calmly',
        outcome: 'Proud and rested',
        innerObstacle: 'Late-night scrolling',
        ifThenPlan: 'If 22:00 hits, phone goes in the kitchen.',
      },
      { type: 'toggle_comeback_anchor', anchorId: 'morning_primer', done: true },
      { type: 'set_comeback_mode', chaosFloorActive: true, plannedRestToday: true, bedtimeCutoff: '22:00' },
    ],
    'member'
  );

  assert.equal(created.mutated, true);
  const rm = created.nextState.comebackRoadmap;
  assert.ok(rm);
  assert.equal(rm.title, 'Finals Sprint');
  assert.equal(rm.dailyAnchors[state.today.date]?.morning_primer, true);
  assert.equal(rm.chaosFloorActive, true);
  assert.equal(rm.bedtimeCutoff, '22:00');
  assert.ok(rm.plannedRestDates.includes(state.today.date));

  const undone = restoreAppUndoSnapshot(created.nextState, created.undoSnapshot!);
  assert.equal(undone.comebackRoadmap, undefined);

  // Fill milestones to 5/5 cap and verify 6th is skipped
  let current = created.nextState;
  while ((current.comebackRoadmap?.capstoneMilestones.length ?? 0) < 5) {
    const r = applyAppActions(current, [{ type: 'add_capstone_milestone', label: 'Extra step' }], 'member');
    assert.equal(r.mutated, true);
    current = r.nextState;
  }
  const overCap = applyAppActions(current, [{ type: 'add_capstone_milestone', label: 'Too many' }], 'member');
  assert.equal(overCap.mutated, false);
  assert.equal(overCap.receipts[0]?.kind, 'skipped');
});

test('applyAppActions emits start_focus effect and handles mark_quit_clean safely', () => {
  const state = makeState();
  const focusRes = applyAppActions(
    state,
    [{ type: 'start_focus', minutes: 50, taskName: 'System design', soundPreset: 'brown', autoStart: true }],
    'member'
  );
  assert.equal(focusRes.mutated, false);
  assert.deepEqual(focusRes.effects.startFocus, {
    minutes: 50,
    taskName: 'System design',
    soundPreset: 'brown',
    autoStart: true,
  });

  // No active quit plan → skipped with receipt
  const noPlan = applyAppActions(state, [{ type: 'mark_quit_clean' }], 'member');
  assert.equal(noPlan.effects.markQuitClean, undefined);
  assert.equal(noPlan.receipts[0]?.kind, 'skipped');

  // With active quit plan → triggers local callback effect
  state.quitPlans = [
    createQuitPlan({
      targetId: 'scrolling',
      startDate: '2026-12-20',
      rule: 'No feeds in bed',
      triggers: [],
      minutesPerDay: 30,
      moneyPerDay: 0,
      currency: 'USD',
      why: 'Focus',
    }),
  ];
  const withPlan = applyAppActions(state, [{ type: 'mark_quit_clean' }], 'member');
  assert.equal(withPlan.effects.markQuitClean, true);
  assert.equal(withPlan.receipts[0]?.kind, 'clean');

  const summary = buildLocalStatusSummary({ state, todayDeepMinutes: 35, includePrivateQuitDay: false });
  assert.doesNotMatch(summary, /Quit Road/);
  assert.match(summary, /35m/);
});

test('applyAppActions delegates generate_roadmap to aiHabitActions and supports Undo', () => {
  const state = makeState();
  const res = applyAppActions(
    state,
    [
      {
        type: 'generate_roadmap',
        targetId: 'scrolling',
        why: 'Get my mornings back',
        triggers: ['Waking up bored'],
        minutesPerDay: 40,
      },
    ],
    'member'
  );

  assert.equal(res.mutated, true);
  assert.ok(res.roadmapPreview);
  assert.ok(res.nextState.quitPlans && res.nextState.quitPlans.length >= 1);
  assert.ok(res.undoSnapshot?.habitUndo);

  const undone = restoreAppUndoSnapshot(res.nextState, res.undoSnapshot!);
  assert.equal(undone.quitPlans?.length ?? 0, 0);
});
