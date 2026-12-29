import { useCallback, useMemo, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { awardQuitRewards } from '../engine/missionsEngine';
import {
  clearQuitDay,
  completeQuitStep,
  endQuitPlan,
  fillQuitGap,
  getActiveQuitPlan,
  getQuitStats,
  markQuitDay,
  pendingMilestone,
  recordQuitSlip,
  resumeQuitPlan,
  startQuitPlan,
  updateQuitPlan,
  type QuitStats,
} from '../engine/quitEngine';
import type { QuitPlan, UserState } from '../types';

export interface QuitActions {
  start: (plan: QuitPlan) => void;
  markClean: (date: string) => void;
  undoDay: (date: string) => void;
  slip: (input: { date: string; trigger: string; lesson: string }) => void;
  fillGap: (dates: string[], slipDates: string[]) => void;
  completeStep: (stepId: string, note?: string, swap?: string) => void;
  edit: (patch: Partial<QuitPlan>) => void;
  celebrate: (day: number) => void;
  end: () => void;
  resume: (id: string) => void;
}

export interface QuitControls {
  plan: QuitPlan | null;
  stats: QuitStats | null;
  /** Milestone that is waiting to be shown */
  moment: number | null;
  /** Urges beaten since this plan began */
  urgesBeaten: number;
  past: QuitPlan[];
  actions: QuitActions;
}

/** Everything the screens need to read and change the quit roadmap. */
export function useQuitPlan(
  state: UserState,
  stateRef: RefObject<UserState>,
  setState: Dispatch<SetStateAction<UserState>>,
  onReward: (text: string) => void
): QuitControls {
  const today = state.today.date;
  const plan = useMemo(() => getActiveQuitPlan(state.quitPlans), [state.quitPlans]);
  const stats = useMemo(() => (plan ? getQuitStats(plan, today) : null), [plan, today]);
  const past = useMemo(
    () => (state.quitPlans ?? []).filter((p) => p.id !== plan?.id),
    [state.quitPlans, plan?.id]
  );
  const urgesBeaten = useMemo(() => {
    if (!plan) return 0;
    return state.urgeLogs.filter((u) => u.outcome === 'surfed' && u.timestamp >= plan.createdAt).length;
  }, [state.urgeLogs, plan]);

  const commit = useCallback(
    (next: UserState) => {
      stateRef.current = next;
      setState(next);
    },
    [setState, stateRef]
  );

  /** Changes the active plan, and pays XP when `reward` says the change earned some. */
  const change = useCallback(
    (fn: (p: QuitPlan) => QuitPlan, reward?: { kind: 'step' | 'clean-day'; text: string; when: (before: QuitPlan) => boolean }) => {
      const prev = stateRef.current;
      const active = getActiveQuitPlan(prev.quitPlans);
      if (!active) return;
      const updated = fn(active);
      if (updated === active) return;
      const next: UserState = { ...prev, quitPlans: updateQuitPlan(prev.quitPlans, active.id, () => updated) };
      if (reward?.when(active)) {
        const paid = awardQuitRewards(next, reward.kind);
        commit(paid.state);
        onReward(`${reward.text} +${paid.xpEarned} XP`);
      } else {
        commit(next);
      }
    },
    [commit, onReward, stateRef]
  );

  const actions = useMemo<QuitActions>(
    () => ({
      start: (newPlan) => {
        const prev = stateRef.current;
        commit({ ...prev, quitPlans: startQuitPlan(prev.quitPlans, newPlan) });
      },
      markClean: (date) =>
        change((p) => markQuitDay(p, date, 'clean'), {
          kind: 'clean-day',
          text: 'Lamp lit.',
          when: (p) => !p.days[date],
        }),
      undoDay: (date) => change((p) => clearQuitDay(p, date)),
      slip: (input) => change((p) => recordQuitSlip(p, input)),
      fillGap: (dates, slipDates) => change((p) => fillQuitGap(p, dates, slipDates)),
      completeStep: (stepId, note, swap) =>
        change((p) => ({ ...completeQuitStep(p, stepId, note), ...(swap?.trim() ? { swap: swap.trim().slice(0, 80) } : {}) }), {
          kind: 'step',
          text: 'Step done.',
          when: (p) => !p.steps[stepId],
        }),
      edit: (patch) => change((p) => ({ ...p, ...patch })),
      celebrate: (day) => change((p) => (p.celebrated >= day ? p : { ...p, celebrated: day })),
      end: () => change((p) => endQuitPlan(p)),
      resume: (id) => {
        const prev = stateRef.current;
        commit({ ...prev, quitPlans: resumeQuitPlan(prev.quitPlans, id) });
      },
    }),
    [change, commit, stateRef]
  );

  const moment = plan && stats ? pendingMilestone(plan, stats.cleanTotal) : null;
  return { plan, stats, moment, urgesBeaten, past, actions };
}
