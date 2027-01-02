import type { DailyRhythmsState, FailureResumeEntry, UserState } from '../types';

const DEFAULT_DAILY_RHYTHMS: DailyRhythmsState = {
  shipLogs: [],
  failureResumes: [],
  dailyRituals: {},
};

/** Append a structured Failure Resume entry (Date | Trigger | Loophole | Rule Upgrade). */
export function addFailureResumeEntry(
  state: UserState,
  input: {
    trigger: string;
    loophole: string;
    ruleUpgrade: string;
    now?: Date;
  }
): UserState {
  const trigger = input.trigger.trim().slice(0, 200);
  const loophole = input.loophole.trim().slice(0, 240);
  const ruleUpgrade = input.ruleUpgrade.trim().slice(0, 240);
  if (!trigger || !ruleUpgrade) return state;

  const now = input.now ?? new Date();
  const rhythms = state.dailyRhythms ?? DEFAULT_DAILY_RHYTHMS;
  const entry: FailureResumeEntry = {
    id: `fr-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    date: state.today.date,
    timestamp: now.toISOString(),
    trigger,
    loophole: loophole || 'Unlogged environment friction',
    ruleUpgrade,
  };

  return {
    ...state,
    dailyRhythms: {
      ...rhythms,
      failureResumes: [entry, ...rhythms.failureResumes].slice(0, 200),
    },
  };
}
