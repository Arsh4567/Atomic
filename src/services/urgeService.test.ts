import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreshState, recordSlipEvent } from '../engine/eloEngine';
import { SAMPLE_TEST_HABITS as DEFAULT_HABITS_CATALOG } from '../test/fixtures/sampleHabits';
import {
  canCreditUrgeForElo,
  computeEscalatedPauseSeconds,
  computeUrgeCreditSummary,
  createUrgeEvent,
  getDailyUrgeTelemetry,
  parseInterceptQueryParams,
  pickDefaultIntervention,
  toLegacyUrgeLogEntry,
} from './urgeService';
import type { UrgeEventRecord } from '../types';

function makeEvent(overrides: Partial<UrgeEventRecord> = {}): UrgeEventRecord {
  const dateKey = overrides.dateKey ?? '2026-12-23';
  return {
    id: overrides.id ?? `ev-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: overrides.timestamp ?? `${dateKey}T15:20:00`,
    dateKey,
    targetApp: overrides.targetApp ?? 'Instagram',
    emotionTrigger: overrides.emotionTrigger ?? 'Bored',
    interventionType: overrides.interventionType ?? 'physiological_sigh',
    waitSeconds: overrides.waitSeconds ?? 15,
    outcome: overrides.outcome ?? 'surfed',
    eloCredited: overrides.eloCredited,
    positiveCargoAction: overrides.positiveCargoAction,
    note: overrides.note,
  };
}

test('escalating friction progresses 15 -> 30 -> 45 -> 60s and caps at 60s per app', () => {
  const day = '2026-12-23';
  const e1 = makeEvent({ targetApp: 'Instagram', dateKey: day });
  const e2 = makeEvent({ targetApp: 'instagram', dateKey: day });
  const e3 = makeEvent({ targetApp: 'Instagram', dateKey: day });
  const e4 = makeEvent({ targetApp: 'Instagram', dateKey: day });

  assert.equal(computeEscalatedPauseSeconds([], 'Instagram', 15, day), 15);
  assert.equal(computeEscalatedPauseSeconds([e1], 'Instagram', 15, day), 30);
  assert.equal(computeEscalatedPauseSeconds([e1, e2], 'Instagram', 15, day), 45);
  assert.equal(computeEscalatedPauseSeconds([e1, e2, e3], 'Instagram', 15, day), 60);
  assert.equal(computeEscalatedPauseSeconds([e1, e2, e3, e4], 'Instagram', 15, day), 60);

  // Different culprit app starts independently at base duration
  assert.equal(computeEscalatedPauseSeconds([e1, e2, e3], 'TikTok', 15, day), 15);

  // User-configurable base duration (30s -> 45s -> 60s)
  assert.equal(computeEscalatedPauseSeconds([], 'Reddit', 30, day), 30);
  assert.equal(computeEscalatedPauseSeconds([makeEvent({ targetApp: 'Reddit', dateKey: day })], 'Reddit', 30, day), 45);

  // Force 60s full cognitive pause override
  assert.equal(computeEscalatedPauseSeconds([], 'Instagram', 15, day, true), 60);
});

test('escalating friction and daily credits reset cleanly at midnight', () => {
  const yesterday = '2026-12-22';
  const today = '2026-12-23';
  const yesterdayEvents = [
    makeEvent({ targetApp: 'Instagram', dateKey: yesterday, outcome: 'surfed' }),
    makeEvent({ targetApp: 'Instagram', dateKey: yesterday, outcome: 'surfed' }),
    makeEvent({ targetApp: 'Instagram', dateKey: yesterday, outcome: 'surfed' }),
    makeEvent({ targetApp: 'Instagram', dateKey: yesterday, outcome: 'surfed' }),
  ];

  // Escalation starts fresh at 15s on the new calendar day
  assert.equal(computeEscalatedPauseSeconds(yesterdayEvents, 'Instagram', 15, today), 15);

  // Credit cap resets at midnight
  const summary = computeUrgeCreditSummary(yesterdayEvents, today);
  assert.equal(summary.surfedToday, 0);
  assert.equal(summary.creditedToday, 0);
  assert.equal(summary.remainingCredits, 3);
  assert.equal(summary.canCreditNext, true);
  assert.equal(canCreditUrgeForElo(yesterdayEvents, today), true);

  // Telemetry shows empty today
  const telemetry = getDailyUrgeTelemetry(yesterdayEvents, today);
  assert.equal(telemetry.totalEvents, 0);
  assert.equal(telemetry.surfedCount, 0);
});

test('urge-farming ELO cap allows at most 3 credited urges per day', () => {
  const now = new Date('2026-12-23T14:00:00');
  const events: UrgeEventRecord[] = [];

  for (let i = 1; i <= 5; i++) {
    const ev = createUrgeEvent({
      targetApp: 'Instagram',
      emotionTrigger: 'Bored',
      interventionType: 'physiological_sigh',
      waitSeconds: 15,
      outcome: 'surfed',
      existingEvents: events,
      now,
    });
    events.unshift(ev);
    if (i <= 3) {
      assert.equal(ev.eloCredited, true, `Urge #${i} should be credited`);
    } else {
      assert.equal(ev.eloCredited, false, `Urge #${i} should hit daily ELO cap`);
    }
  }

  const summary = computeUrgeCreditSummary(events, '2026-12-23');
  assert.equal(summary.surfedToday, 5);
  assert.equal(summary.creditedToday, 3);
  assert.equal(summary.remainingCredits, 0);
  assert.equal(summary.canCreditNext, false);
});

test('URL query-param parsing handles shortcuts, aliases, hash params, and sanitization', () => {
  assert.deepEqual(parseInterceptQueryParams('?app=instagram&source=shortcut'), {
    app: 'Instagram',
    rawApp: 'instagram',
    source: 'shortcut',
    suggestedMode: 'standard',
  });

  assert.deepEqual(parseInterceptQueryParams('?app=yt&source=chrome_ext&mode=full60'), {
    app: 'YouTube',
    rawApp: 'yt',
    source: 'chrome_ext',
    suggestedMode: 'full60',
  });

  assert.deepEqual(parseInterceptQueryParams('', '#/intercept?app=my-custom_app&source=widget'), {
    app: 'My Custom App',
    rawApp: 'my-custom_app',
    source: 'widget',
    suggestedMode: 'standard',
  });

  const empty = parseInterceptQueryParams('');
  assert.equal(empty.app, 'this app');
  assert.equal(empty.source, 'app');

  const dirty = parseInterceptQueryParams('?app=<script>tiktok</script>&source=ios!@#');
  assert.equal(dirty.app.includes('<'), false);
  assert.equal(dirty.source, 'ios');
});

test('default intervention auto-routes Anxious and Overwhelmed to 3-3-3 Grounding and rotates otherwise', () => {
  assert.equal(pickDefaultIntervention('Anxious'), 'grounding_333');
  assert.equal(pickDefaultIntervention('Overwhelmed'), 'grounding_333');
  assert.equal(pickDefaultIntervention('Bored'), 'physiological_sigh');
  assert.equal(pickDefaultIntervention('Bored', ['physiological_sigh']), 'panoramic_vision');
});

test('daily urge telemetry summarizes surfed count, top emotion trigger, and peak window', () => {
  const day = '2026-12-23';
  const events: UrgeEventRecord[] = [
    makeEvent({ dateKey: day, timestamp: `${day}T15:05:00`, emotionTrigger: 'Overwhelmed', outcome: 'surfed' }),
    makeEvent({ dateKey: day, timestamp: `${day}T15:40:00`, emotionTrigger: 'Overwhelmed', outcome: 'surfed' }),
    makeEvent({ dateKey: day, timestamp: `${day}T14:55:00`, emotionTrigger: 'Overwhelmed', outcome: 'surfed' }),
    makeEvent({ dateKey: day, timestamp: `${day}T11:10:00`, emotionTrigger: 'Bored', outcome: 'surfed' }),
    makeEvent({ dateKey: day, timestamp: `${day}T15:50:00`, emotionTrigger: 'Tired', outcome: 'honest_slip_cargo' }),
  ];

  const telemetry = getDailyUrgeTelemetry(events, day);
  assert.equal(telemetry.surfedCount, 4);
  assert.equal(telemetry.creditedSurfedCount, 3);
  assert.equal(telemetry.slipsWithCargo, 1);
  assert.equal(telemetry.topTrigger, 'Overwhelmed');
  assert.match(telemetry.summaryText, /^Today: 4 urges surfed · Top trigger: Overwhelmed \(/);

  const legacy = toLegacyUrgeLogEntry(events[4]);
  assert.equal(legacy.outcome, 'slipped');
  assert.equal(legacy.eventOutcome, 'honest_slip_cargo');
});

test('Positive Replacement Cargo halves ELO slip penalty from -3.0 to -1.5 with 0 Honor loss', () => {
  const base = createFreshState(DEFAULT_HABITS_CATALOG, '2026-12-23');
  const startElo = base.elo;
  const startHonor = base.honor;

  const withCargo = recordSlipEvent(base, {
    id: 'slip-1',
    type: 'honestSlipWithCargo',
    positiveCargo: 'Drink Full Glass of Water',
    trigger: 'Overwhelmed',
  });
  assert.equal(withCargo.elo, startElo - 1.5);
  assert.equal(withCargo.honor, startHonor);

  const withoutCargo = recordSlipEvent(base, {
    id: 'slip-2',
    type: 'honestSlipNoCargo',
    trigger: 'Bored',
  });
  assert.equal(withoutCargo.elo, startElo - 3.0);
  assert.equal(withoutCargo.honor, startHonor - 1.5);
});
