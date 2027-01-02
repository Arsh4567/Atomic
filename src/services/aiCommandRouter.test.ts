import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState } from '../engine/eloEngine';
import { SAMPLE_TEST_HABITS } from '../test/fixtures/sampleHabits';
import { SLASH_COMMANDS, tryResolveLocalCommand } from './aiCommandRouter';

function makeState() {
  return createFreshState(SAMPLE_TEST_HABITS, '2026-12-27');
}

test('aiCommandRouter exposes slash commands and parses /focus with duration, task, and sound', () => {
  assert.ok(SLASH_COMMANDS.some((c) => c.command === '/focus'));
  const state = makeState();

  const res = tryResolveLocalCommand('/focus 45m physics brown noise', state, 30);
  assert.ok(res);
  assert.equal(res.actions.length, 1);
  const action = res.actions[0];
  assert.equal(action.type, 'start_focus');
  if (action.type === 'start_focus') {
    assert.equal(action.minutes, 45);
    assert.equal(action.taskName, 'physics');
    assert.equal(action.soundPreset, 'brown');
    assert.equal(action.autoStart, true);
  }
});

test('aiCommandRouter handles natural-language focus start, pause, resume, and reset', () => {
  const state = makeState();

  const startRes = tryResolveLocalCommand('start a 1h 30m focus block on deep reading with rain', state);
  assert.ok(startRes);
  assert.equal(startRes.actions[0]?.type, 'start_focus');
  if (startRes.actions[0]?.type === 'start_focus') {
    assert.equal(startRes.actions[0].minutes, 90);
    assert.equal(startRes.actions[0].soundPreset, 'pink');
    assert.equal(startRes.actions[0].taskName, 'deep reading');
  }

  const pauseRes = tryResolveLocalCommand('pause timer', state);
  assert.deepEqual(pauseRes?.actions, [{ type: 'control_focus', command: 'pause' }]);

  const resumeRes = tryResolveLocalCommand('resume the focus timer', state);
  assert.deepEqual(resumeRes?.actions, [{ type: 'control_focus', command: 'resume' }]);

  const resetRes = tryResolveLocalCommand('reset timer', state);
  assert.deepEqual(resetRes?.actions, [{ type: 'control_focus', command: 'reset' }]);
});

test('aiCommandRouter handles wave, theme, easy floor, rest day, clean day, and status', () => {
  const state = makeState();

  const wave = tryResolveLocalCommand('/wave', state);
  assert.deepEqual(wave?.actions, [{ type: 'open_modal', target: 'urge_wave' }]);
  assert.equal(wave?.closeDrawer, true);

  const dark = tryResolveLocalCommand('/dark', state);
  assert.deepEqual(dark?.actions, [{ type: 'set_theme', theme: 'dark' }]);

  const light = tryResolveLocalCommand('switch to light mode', state);
  assert.deepEqual(light?.actions, [{ type: 'set_theme', theme: 'light' }]);

  const easyOn = tryResolveLocalCommand('/easy on', state);
  assert.deepEqual(easyOn?.actions, [{ type: 'set_comeback_mode', chaosFloorActive: true }]);

  const easyOff = tryResolveLocalCommand('turn easy day floor off', state);
  assert.deepEqual(easyOff?.actions, [{ type: 'set_comeback_mode', chaosFloorActive: false }]);

  const rest = tryResolveLocalCommand('/rest', state);
  assert.deepEqual(rest?.actions, [{ type: 'set_comeback_mode', plannedRestToday: true }]);

  const clean = tryResolveLocalCommand('/clean', state);
  assert.deepEqual(clean?.actions, [{ type: 'mark_quit_clean' }]);

  const status = tryResolveLocalCommand('/status', state, 50);
  assert.ok(status);
  assert.equal(status.actions[0]?.type, 'view');
  assert.match(status.reply, /50m/);
});

test('aiCommandRouter handles tomorrow step, milestone, note, anchors, sleep times, and navigation', () => {
  const state = makeState();

  const tomorrow = tryResolveLocalCommand('/tomorrow Open textbook page 12', state);
  assert.deepEqual(tomorrow?.actions, [
    { type: 'save_tomorrow_step', text: 'Open textbook page 12' },
  ]);

  const milestone = tryResolveLocalCommand('/milestone Ship beta build', state);
  assert.deepEqual(milestone?.actions, [
    { type: 'add_capstone_milestone', label: 'Ship beta build' },
  ]);

  const note = tryResolveLocalCommand('/note Proud day | Stay steady tonight', state);
  assert.deepEqual(note?.actions, [
    { type: 'add_note', title: 'Proud day', text: 'Stay steady tonight' },
  ]);

  const anchorDone = tryResolveLocalCommand('check off morning reset', state);
  assert.deepEqual(anchorDone?.actions, [
    { type: 'toggle_comeback_anchor', anchorId: 'morning_primer', done: true },
  ]);

  const anchorUndo = tryResolveLocalCommand('uncheck deep focus', state);
  assert.deepEqual(anchorUndo?.actions, [
    { type: 'toggle_comeback_anchor', anchorId: 'deep_output', done: false },
  ]);

  const wake = tryResolveLocalCommand('set wake time to 6:30 am', state);
  assert.deepEqual(wake?.actions, [{ type: 'set_sleep_times', wakeTime: '06:30' }]);

  const bed = tryResolveLocalCommand('bedtime 10:45 pm', state);
  assert.deepEqual(bed?.actions, [{ type: 'set_sleep_times', bedTime: '22:45' }]);

  const nav = tryResolveLocalCommand('open settings', state);
  assert.deepEqual(nav?.actions, [{ type: 'navigate', tab: 'settings' }]);
  assert.equal(nav?.closeDrawer, true);

  const ledger = tryResolveLocalCommand('open elo ledger', state);
  assert.deepEqual(ledger?.actions, [{ type: 'open_modal', target: 'elo_ledger' }]);
  assert.equal(ledger?.closeDrawer, true);
});

test('aiCommandRouter lets complex multi-clause prompts fall through to Gemini', () => {
  const state = makeState();

  assert.equal(
    tryResolveLocalCommand('build me a 12-week comeback roadmap for exam prep', state),
    null
  );
  assert.equal(
    tryResolveLocalCommand('generate a 90-day quit plan for scrolling', state),
    null
  );
  assert.equal(
    tryResolveLocalCommand('why do i keep checking my phone at midnight?', state),
    null
  );
  assert.equal(
    tryResolveLocalCommand('start a 25m timer and also audit my week', state),
    null
  );
});
