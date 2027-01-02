import type { AkrasiaRule, AkrasiaState } from '../types';

export const DEFAULT_AKRASIA_STATE: AkrasiaState = {
  rules: [],
  pendingQueue: [],
};

/**
 * Apply any queued weaken/delete changes whose 7-day cooling period has expired.
 * Pure & safe to run repeatedly on boot, midnight rollover, or sync.
 */
export function applyMatureAkrasiaChanges(
  state: AkrasiaState,
  nowMs: number = Date.now()
): { state: AkrasiaState; appliedCount: number } {
  if (!state.pendingQueue.length) {
    return { state, appliedCount: 0 };
  }

  let rules: AkrasiaRule[] = state.rules;
  const remainingQueue = [];
  let appliedCount = 0;

  for (const item of state.pendingQueue) {
    const effMs = Date.parse(item.effectiveAt);
    if (!Number.isFinite(effMs) || effMs > nowMs) {
      remainingQueue.push(item);
      continue;
    }

    if (item.kind === 'delete') {
      const prevLen = rules.length;
      rules = rules.filter((r) => r.id !== item.ruleId);
      if (rules.length < prevLen) appliedCount += 1;
    } else if (
      item.kind === 'weaken' &&
      typeof item.proposedValue === 'number' &&
      Number.isFinite(item.proposedValue)
    ) {
      const targetIso = new Date(nowMs).toISOString();
      let matched = false;
      rules = rules.map((r) => {
        if (r.id !== item.ruleId) return r;
        matched = true;
        const val =
          r.stricterDirection === 'boolean'
            ? item.proposedValue! >= 1
              ? 1
              : 0
            : Math.max(0, item.proposedValue!);
        return { ...r, value: val, updatedAt: targetIso };
      });
      if (matched) appliedCount += 1;
    }
  }

  if (remainingQueue.length === state.pendingQueue.length) {
    return { state, appliedCount: 0 };
  }

  return {
    state: { rules, pendingQueue: remainingQueue },
    appliedCount,
  };
}

/** Decimal hour (22.5) as a clock time (22:30). */
function formatCurfew(value: number): string {
  const mins = Math.round((((value % 24) + 24) % 24) * 60) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export interface RuleStatus {
  ruleId: string;
  text: string;
  /** met: kept today · due: still to do · breached: opening an app now would break it · info: reminder */
  status: 'met' | 'due' | 'breached' | 'info';
}

/**
 * What each rule means right now. A web app cannot see or block other apps, so a screen budget can
 * only be a reminder. The curfew and the focus floor can really be checked.
 */
export function getRuleStatuses(
  state: AkrasiaState | undefined,
  now: { hour: number; focusMinutesToday: number; wakeHour?: number }
): RuleStatus[] {
  const wake = now.wakeHour ?? 5;
  return (state?.rules ?? []).flatMap((rule): RuleStatus[] => {
    switch (rule.type) {
      case 'bedtime_curfew': {
        // The curfew runs until wake time, so 01:00 still counts as after a 22:30 curfew
        const start = rule.value % 24;
        const on =
          start > wake ? now.hour >= start || now.hour < wake : now.hour >= start && now.hour < wake;
        return [
          {
            ruleId: rule.id,
            text: on
              ? `It is past your ${formatCurfew(rule.value)} phone curfew`
              : `Phone off at ${formatCurfew(rule.value)}`,
            status: on ? 'breached' : 'info',
          },
        ];
      }
      case 'min_focus_sprint': {
        const met = now.focusMinutesToday >= rule.value;
        return [
          {
            ruleId: rule.id,
            text: `${Math.round(now.focusMinutesToday)} of ${rule.value} focus minutes today`,
            status: met ? 'met' : 'due',
          },
        ];
      }
      case 'commitment_contract':
        return rule.value >= 1 ? [{ ruleId: rule.id, text: `You promised: ${rule.label}`, status: 'info' }] : [];
      case 'screen_time_budget':
        return [{ ruleId: rule.id, text: `Your limit: ${rule.value} minutes a day`, status: 'info' }];
    }
  });
}
