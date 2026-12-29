import {
  addAssignedHabit,
  MAX_ACTIVE_HABITS,
} from '../engine/eloEngine';
import { removeAssignedHabitV3, replaceAssignedHabits, swapAssignedHabitV3 } from '../engine/eloEngineV3';
import { canAccess, GUEST_MAX_ACTIVE_HABITS, type AuthRole } from './permissions';
import type { Habit, HabitPillar, HabitTimeWindow, UserState } from '../types';

export type AiHabitActionType =
  | 'add'
  | 'add_from_library'
  | 'edit'
  | 'swap'
  | 'delete'
  | 'view';

export interface AiHabitAction {
  type: AiHabitActionType;
  habitId?: string;
  targetName?: string;
  newHabitId?: string;
  name?: string;
  minutes?: number;
  actionSpec?: string;
  timeWindow?: HabitTimeWindow;
  pillar?: HabitPillar;
}

export interface AppliedHabitActionBadge {
  kind: 'added' | 'edited' | 'deleted' | 'swapped' | 'viewed' | 'skipped';
  label: string;
}

/** What the plan looked like before and after the AI's change. */
export interface HabitUndoSnapshot {
  before: { assignedHabitIds: string[]; catalog: Habit[] };
  after: { assignedHabitIds: string[]; catalog: Habit[] };
}

export interface ApplyHabitActionsResult {
  nextState: UserState;
  badges: AppliedHabitActionBadge[];
  skippedReasons: string[];
  mutated: boolean;
  undoSnapshot: HabitUndoSnapshot | null;
}

const VALID_PILLARS: readonly HabitPillar[] = [
  'Body & Energy',
  'Focus & Mind',
  'Discipline & Order',
  'Social & Voice',
  'Skill & Growth',
];

const VALID_WINDOWS: readonly HabitTimeWindow[] = ['morning', 'evening', 'anytime'];

const LIBRARY_HINT_RE =
  /\b(add|new|create|library|browse|suggest|recommend|swap|replace|switch|change|more|habit|study|read|sleep|walk|run|gym|pushup|squat|focus|phone|reel|scroll|screen|water|meditat|breath|journal|plan|desk|clean|morning|night|evening)\b/i;

function normalizePillar(raw?: string): HabitPillar {
  if (raw && VALID_PILLARS.includes(raw as HabitPillar)) return raw as HabitPillar;
  const q = (raw ?? '').toLowerCase();
  if (/body|energy|sleep|walk|run|fit|water|pushup|squat|stretch|diet/.test(q)) return 'Body & Energy';
  if (/social|voice|talk|friend|family|speak|greet|name/.test(q)) return 'Social & Voice';
  if (/skill|code|math|learn|read|write|lang|chess|project/.test(q)) return 'Skill & Growth';
  if (/disc|order|clean|desk|bed|phone|reel|scroll|screen|alarm|bag/.test(q)) return 'Discipline & Order';
  return 'Focus & Mind';
}

function normalizeWindow(raw?: string): HabitTimeWindow {
  if (raw && VALID_WINDOWS.includes(raw as HabitTimeWindow)) return raw as HabitTimeWindow;
  const q = (raw ?? '').toLowerCase();
  if (q.includes('morn')) return 'morning';
  if (q.includes('even') || q.includes('night') || q.includes('bed')) return 'evening';
  return 'anytime';
}

function parseMinutesFromHabit(habit: Habit): number {
  if (typeof habit.durationSeconds === 'number' && Number.isFinite(habit.durationSeconds) && habit.durationSeconds > 0) {
    return Math.max(1, Math.round(habit.durationSeconds / 60));
  }
  const m = habit.timeNeeded?.match(/(\d+)/);
  return m ? Math.max(1, Math.min(180, Number(m[1]))) : 10;
}

function findMatchingHabit(
  habits: Habit[],
  habitId?: string,
  targetName?: string
): Habit | undefined {
  if (habitId) {
    const byId = habits.find((h) => h.id === habitId);
    if (byId) return byId;
  }
  const needle = (targetName ?? '').trim().toLowerCase();
  if (!needle) return undefined;
  const exact = habits.find((h) => h.name.toLowerCase() === needle);
  if (exact) return exact;
  const contains = habits.find(
    (h) => h.name.toLowerCase().includes(needle) || needle.includes(h.name.toLowerCase())
  );
  if (contains) return contains;
  const words = needle.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return undefined;
  let best: Habit | undefined;
  let bestScore = 0;
  for (const h of habits) {
    const lower = h.name.toLowerCase();
    const score = words.filter((w) => lower.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return bestScore > 0 ? best : undefined;
}

/**
 * Picks up to `max` unassigned library habits relevant to the user's prompt.
 * Returns an empty array for unrelated chat so zero extra tokens are wasted.
 */
export function selectLibraryMatches(
  catalog: Habit[],
  assignedIds: string[],
  userMessage: string,
  max = 6
): Array<{ id: string; name: string; minutes: number; pillar: string }> {
  const msg = userMessage.trim().toLowerCase();
  if (!msg || !LIBRARY_HINT_RE.test(msg)) return [];

  const assignedSet = new Set(assignedIds);
  const tokens = msg
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored: Array<{ habit: Habit; score: number }> = [];
  for (const habit of catalog) {
    if (assignedSet.has(habit.id)) continue;
    const hay = `${habit.name} ${habit.pillar} ${habit.fixesProblem} ${habit.timeWindow}`.toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (habit.name.toLowerCase().includes(t)) score += 3;
      else if (hay.includes(t)) score += 1;
    }
    if (score > 0) scored.push({ habit, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map(({ habit }) => ({
    id: habit.id,
    name: habit.name,
    minutes: parseMinutesFromHabit(habit),
    pillar: habit.pillar,
  }));
}

/** Builds a compact snapshot of the user's assigned habits for the AI prompt. */
export function buildCompactAssignedHabits(state: UserState) {
  const map = new Map(state.catalog.map((h) => [h.id, h]));
  return state.assignedHabitIds
    .map((id) => map.get(id))
    .filter((h): h is Habit => Boolean(h))
    .map((h) => ({
      id: h.id,
      name: h.name,
      minutes: parseMinutesFromHabit(h),
      window: h.timeWindow,
      done: Object.prototype.hasOwnProperty.call(state.today.completedDeltas, h.id),
      actionSpec: h.actionSpec ? h.actionSpec.slice(0, 80) : undefined,
    }));
}

/**
 * Undo the AI's change to the plan, and nothing else. Habits completed, Elo earned and edits made
 * since then stay. If a habit the AI added was already completed today, that completion is reversed.
 */
export function restoreHabitUndoSnapshot(state: UserState, snapshot: HabitUndoSnapshot): UserState {
  const { before, after } = snapshot;
  const beforeById = new Map(before.catalog.map((h) => [h.id, h]));
  const afterById = new Map(after.catalog.map((h) => [h.id, h]));

  const catalog = state.catalog
    .filter((h) => beforeById.has(h.id) || !afterById.has(h.id)) // drop habits the AI created
    .map((h) => {
      const old = beforeById.get(h.id);
      const changed = old && JSON.stringify(old) !== JSON.stringify(afterById.get(h.id));
      const untouchedSince = JSON.stringify(h) === JSON.stringify(afterById.get(h.id));
      return changed && untouchedSince ? old : h;
    });

  const added = new Set(after.assignedHabitIds.filter((id) => !before.assignedHabitIds.includes(id)));
  const removed = before.assignedHabitIds.filter((id) => !after.assignedHabitIds.includes(id));
  const ids = state.assignedHabitIds.filter((id) => !added.has(id));
  for (const id of removed) {
    if (!ids.includes(id)) ids.splice(Math.min(before.assignedHabitIds.indexOf(id), ids.length), 0, id);
  }
  // Undo completions against the catalog that still holds the AI's habits
  const planned = replaceAssignedHabits(state, ids);
  return { ...planned, catalog };
}

/**
 * Safely applies validated AI habit actions to UserState.
 * Respects role caps (6 max for members, 3 max for guests) and min-3 Elo safety floor.
 */
export function applyHabitActions(
  state: UserState,
  rawActions: AiHabitAction[],
  role: AuthRole = 'member'
): ApplyHabitActionsResult {
  const maxActive = canAccess(role, 'full_plan_edit')
    ? MAX_ACTIVE_HABITS
    : GUEST_MAX_ACTIVE_HABITS;

  let current = state;
  const badges: AppliedHabitActionBadge[] = [];
  const skippedReasons: string[] = [];
  let mutated = false;

  for (const action of rawActions.slice(0, 4)) {
    if (!action || typeof action !== 'object') continue;

    if (action.type === 'view') {
      badges.push({
        kind: 'viewed',
        label: `Showing ${current.assignedHabitIds.length} habits`,
      });
      continue;
    }

    const assignedHabits = current.assignedHabitIds
      .map((id) => current.catalog.find((h) => h.id === id))
      .filter((h): h is Habit => Boolean(h));

    if (action.type === 'add') {
      const cleanName = (action.name ?? '').trim().slice(0, 60);
      if (!cleanName) continue;
      const existingLib = current.catalog.find(
        (h) => h.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existingLib && current.assignedHabitIds.includes(existingLib.id)) {
        skippedReasons.push(`"${existingLib.name}" is already in your daily habits.`);
        badges.push({ kind: 'skipped', label: `Already added: ${existingLib.name}` });
        continue;
      }
      if (current.assignedHabitIds.length >= maxActive) {
        const msg =
          role === 'guest'
            ? `Guest mode allows up to ${maxActive} habits. Sign in to add up to ${MAX_ACTIVE_HABITS}, or ask me to swap one.`
            : `You already have ${maxActive}/${maxActive} active habits. Ask me to swap or remove one first.`;
        skippedReasons.push(msg);
        badges.push({ kind: 'skipped', label: `Limit ${maxActive}/${maxActive}` });
        continue;
      }

      const mins = Math.max(1, Math.min(180, Math.round(Number(action.minutes) || 10)));
      const newHabit: Habit = existingLib
        ? { ...existingLib }
        : {
            id: `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            pillar: normalizePillar(action.pillar || cleanName),
            tier: mins <= 5 ? 1 : mins <= 25 ? 2 : 3,
            tierLabel: mins <= 5 ? 'Tiny' : mins <= 25 ? 'Standard' : 'Hard',
            habitElo: mins <= 5 ? 600 : mins <= 25 ? 1000 : 1400,
            name: cleanName,
            actionSpec:
              (action.actionSpec ?? '').trim().slice(0, 140) ||
              `Spend ${mins} focused minutes on ${cleanName}.`,
            timeNeeded: `${mins} min`,
            durationSeconds: mins * 60,
            coreBenefit: 'Builds steady daily momentum.',
            fixesProblem: 'Inconsistency',
            contextTag: 'Daily',
            timeWindow: normalizeWindow(action.timeWindow || cleanName),
          };

      const nextCatalog = existingLib ? current.catalog : [...current.catalog, newHabit];
      current = addAssignedHabit({ ...current, catalog: nextCatalog }, newHabit.id, maxActive);
      mutated = true;
      badges.push({ kind: 'added', label: `Added "${newHabit.name}"` });
      continue;
    }

    if (action.type === 'add_from_library') {
      const target = findMatchingHabit(
        current.catalog,
        action.newHabitId || action.habitId,
        action.name || action.targetName
      );
      if (!target) {
        skippedReasons.push('Could not find that habit in the library.');
        badges.push({ kind: 'skipped', label: 'Habit not found' });
        continue;
      }
      if (current.assignedHabitIds.includes(target.id)) {
        skippedReasons.push(`"${target.name}" is already in your daily list.`);
        badges.push({ kind: 'skipped', label: `Already added: ${target.name}` });
        continue;
      }
      if (current.assignedHabitIds.length >= maxActive) {
        skippedReasons.push(
          role === 'guest'
            ? `Guest mode allows up to ${maxActive} habits. Sign in for up to ${MAX_ACTIVE_HABITS}, or ask me to swap one.`
            : `You are at ${maxActive}/${maxActive} active habits. Ask me to swap or remove one first.`
        );
        badges.push({ kind: 'skipped', label: `Limit ${maxActive}/${maxActive}` });
        continue;
      }
      current = addAssignedHabit(current, target.id, maxActive);
      mutated = true;
      badges.push({ kind: 'added', label: `Added "${target.name}"` });
      continue;
    }

    if (action.type === 'edit') {
      const target = findMatchingHabit(assignedHabits, action.habitId, action.targetName);
      if (!target) {
        skippedReasons.push(`Could not find "${action.targetName || action.habitId || 'that habit'}" in your list.`);
        badges.push({ kind: 'skipped', label: 'Habit not found' });
        continue;
      }
      const nextName = (action.name ?? '').trim().slice(0, 60) || target.name;
      const hasMinutes =
        action.minutes !== undefined && Number.isFinite(Number(action.minutes)) && Number(action.minutes) > 0;
      const nextMinutes = hasMinutes
        ? Math.max(1, Math.min(180, Math.round(Number(action.minutes))))
        : undefined;
      const nextSpec = (action.actionSpec ?? '').trim().slice(0, 140) || target.actionSpec;
      const nextWindow = action.timeWindow ? normalizeWindow(action.timeWindow) : target.timeWindow;
      const nextPillar = action.pillar ? normalizePillar(action.pillar) : target.pillar;

      const updated: Habit = {
        ...target,
        name: nextName,
        actionSpec: nextSpec,
        timeWindow: nextWindow,
        pillar: nextPillar,
        ...(nextMinutes !== undefined
          ? { timeNeeded: `${nextMinutes} min`, durationSeconds: nextMinutes * 60 }
          : {}),
      };

      current = {
        ...current,
        catalog: current.catalog.map((h) => (h.id === target.id ? updated : h)),
      };
      mutated = true;
      const detail =
        nextName !== target.name
          ? `Renamed to "${nextName}"`
          : nextMinutes !== undefined
          ? `Updated "${updated.name}" (${nextMinutes}m)`
          : `Updated "${updated.name}"`;
      badges.push({ kind: 'edited', label: detail });
      continue;
    }

    if (action.type === 'swap') {
      const oldHabit = findMatchingHabit(assignedHabits, action.habitId, action.targetName);
      const newHabit = findMatchingHabit(
        current.catalog,
        action.newHabitId,
        action.name
      );
      if (!oldHabit || !newHabit) {
        skippedReasons.push('Could not match both habits for the swap.');
        badges.push({ kind: 'skipped', label: 'Swap not matched' });
        continue;
      }
      const next = swapAssignedHabitV3(current, oldHabit.id, newHabit.id);
      if (next === current) {
        skippedReasons.push(`Could not swap "${oldHabit.name}" with "${newHabit.name}".`);
        badges.push({ kind: 'skipped', label: 'Swap skipped' });
        continue;
      }
      current = next;
      mutated = true;
      badges.push({ kind: 'swapped', label: `Swapped "${oldHabit.name}" for "${newHabit.name}"` });
      continue;
    }

    if (action.type === 'delete') {
      const target = findMatchingHabit(assignedHabits, action.habitId, action.targetName);
      if (!target) {
        skippedReasons.push(`Could not find "${action.targetName || action.habitId || 'that habit'}" in your list.`);
        badges.push({ kind: 'skipped', label: 'Habit not found' });
        continue;
      }
      if (current.assignedHabitIds.length <= 3) {
        skippedReasons.push(`Keep at least 3 daily habits. Ask me to swap "${target.name}" for another one instead.`);
        badges.push({ kind: 'skipped', label: 'Min 3 habits' });
        continue;
      }
      current = removeAssignedHabitV3(current, target.id);
      mutated = true;
      badges.push({ kind: 'deleted', label: `Removed "${target.name}"` });
    }
  }

  return {
    nextState: current,
    badges,
    skippedReasons,
    mutated,
    undoSnapshot: mutated
      ? {
          before: { assignedHabitIds: state.assignedHabitIds, catalog: state.catalog },
          after: { assignedHabitIds: current.assignedHabitIds, catalog: current.catalog },
        }
      : null,
  };
}
