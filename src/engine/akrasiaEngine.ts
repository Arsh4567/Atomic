import type {
  AkrasiaPendingChange,
  AkrasiaRule,
  AkrasiaRuleType,
  AkrasiaState,
  AkrasiaStricterDirection,
} from '../types';

export const AKRASIA_DELAY_DAYS = 7;
export const AKRASIA_DELAY_MS = AKRASIA_DELAY_DAYS * 86_400_000;

export const DEFAULT_AKRASIA_STATE: AkrasiaState = {
  rules: [],
  pendingQueue: [],
};

const DEFAULT_RULE_DIRECTION: Record<AkrasiaRuleType, AkrasiaStricterDirection> = {
  screen_time_budget: 'lower',
  bedtime_curfew: 'lower',
  min_focus_sprint: 'higher',
  commitment_contract: 'boolean',
};

const DEFAULT_RULE_UNIT: Record<AkrasiaRuleType, string> = {
  screen_time_budget: 'min/day',
  bedtime_curfew: 'hour',
  min_focus_sprint: 'min',
  commitment_contract: 'active',
};

export interface CreateAkrasiaRuleInput {
  id: string;
  type: AkrasiaRuleType;
  label: string;
  value: number;
  unit?: string;
  locked?: boolean;
  stricterDirection?: AkrasiaStricterDirection;
}

export interface AkrasiaActionResult {
  state: AkrasiaState;
  status: 'applied_immediately' | 'queued_7_days' | 'unchanged' | 'not_found' | 'cancelled';
  pendingChange?: AkrasiaPendingChange;
}

export interface AkrasiaCountdown {
  ready: boolean;
  remainingMs: number;
  daysLeft: number;
  hoursLeft: number;
  minutesLeft: number;
  badgeLabel: string;
}

/** Return an empty AkrasiaState. */
export function createEmptyAkrasiaState(): AkrasiaState {
  return { rules: [], pendingQueue: [] };
}

/** Build a typed Akrasia rule with calibrated direction defaults. */
export function createAkrasiaRule(
  input: CreateAkrasiaRuleInput,
  nowMs: number = Date.now()
): AkrasiaRule {
  const nowIso = new Date(nowMs).toISOString();
  const stricterDirection = input.stricterDirection ?? DEFAULT_RULE_DIRECTION[input.type];
  const safeValue =
    stricterDirection === 'boolean'
      ? input.value >= 1
        ? 1
        : 0
      : Math.max(0, Number.isFinite(input.value) ? input.value : 0);

  return {
    id: input.id,
    type: input.type,
    label: input.label.trim() || 'Anti-addiction boundary',
    value: safeValue,
    unit: input.unit?.trim() || DEFAULT_RULE_UNIT[input.type],
    locked: input.locked ?? true,
    stricterDirection,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Determine whether moving from `rule.value` to `proposedValue` strengthens the rule.
 *  - 'lower'   (e.g., screen-time budget, bedtime curfew): lower number = stricter.
 *  - 'higher'  (e.g., minimum focus sprint): higher number = stricter.
 *  - 'boolean' (e.g., commitment contract): 1 (active) = stricter than 0 (inactive).
 */
export function isRuleStrengthening(rule: AkrasiaRule, proposedValue: number): boolean {
  if (!Number.isFinite(proposedValue)) return false;
  if (rule.stricterDirection === 'lower') {
    return proposedValue < rule.value;
  }
  if (rule.stricterDirection === 'higher') {
    return proposedValue > rule.value;
  }
  return proposedValue >= 1 && rule.value < 1;
}

/** Add a new anti-addiction rule immediately (creating a boundary never waits 7 days). */
export function addAkrasiaRule(
  state: AkrasiaState,
  input: CreateAkrasiaRuleInput,
  nowMs: number = Date.now()
): AkrasiaActionResult {
  const exists = state.rules.some((r) => r.id === input.id);
  if (exists) {
    return { state, status: 'unchanged' };
  }
  const rule = createAkrasiaRule(input, nowMs);
  return {
    state: {
      ...state,
      rules: [...state.rules, rule],
    },
    status: 'applied_immediately',
  };
}

/**
 * Request changing a rule's value.
 *  - Unlocked rules OR strengthening changes apply IMMEDIATELY (and clear pending weaken/delete for that rule).
 *  - Locked rules being weakened/relaxed enter the 7-day Akrasia Queue (effectiveAt = now + 7 days).
 */
export function requestRuleChange(
  state: AkrasiaState,
  ruleId: string,
  proposedValue: number,
  nowMs: number = Date.now(),
  reason?: string
): AkrasiaActionResult {
  const rule = state.rules.find((r) => r.id === ruleId);
  if (!rule) {
    return { state, status: 'not_found' };
  }
  if (!Number.isFinite(proposedValue)) {
    return { state, status: 'unchanged' };
  }

  const normalizedProposed =
    rule.stricterDirection === 'boolean' ? (proposedValue >= 1 ? 1 : 0) : Math.max(0, proposedValue);

  if (normalizedProposed === rule.value) {
    return { state, status: 'unchanged' };
  }

  const strengthening = isRuleStrengthening(rule, normalizedProposed);
  if (!rule.locked || strengthening) {
    const nowIso = new Date(nowMs).toISOString();
    return {
      state: {
        rules: state.rules.map((r) =>
          r.id === ruleId ? { ...r, value: normalizedProposed, updatedAt: nowIso } : r
        ),
        // Strengthening a rule automatically cancels any queued weak-moment relaxation for it
        pendingQueue: state.pendingQueue.filter((p) => p.ruleId !== ruleId),
      },
      status: 'applied_immediately',
    };
  }

  const requestedAt = new Date(nowMs).toISOString();
  const effectiveAt = new Date(nowMs + AKRASIA_DELAY_MS).toISOString();
  const pendingChange: AkrasiaPendingChange = {
    id: `akr_${ruleId}_${nowMs}`,
    ruleId,
    kind: 'weaken',
    proposedValue: normalizedProposed,
    requestedAt,
    effectiveAt,
    reason: reason?.trim() || undefined,
  };

  // Replace any older pending change for the same rule so the 7-day clock resets cleanly
  const nextQueue = [...state.pendingQueue.filter((p) => p.ruleId !== ruleId), pendingChange];

  return {
    state: {
      ...state,
      pendingQueue: nextQueue,
    },
    status: 'queued_7_days',
    pendingChange,
  };
}

/**
 * Request locking a rule immediately.
 * Unlocking a locked rule is treated as weakening and enters the 7-day queue indirectly via delete/weaken.
 */
export function lockAkrasiaRule(
  state: AkrasiaState,
  ruleId: string,
  nowMs: number = Date.now()
): AkrasiaActionResult {
  const rule = state.rules.find((r) => r.id === ruleId);
  if (!rule) return { state, status: 'not_found' };
  if (rule.locked) return { state, status: 'unchanged' };
  const nowIso = new Date(nowMs).toISOString();
  return {
    state: {
      ...state,
      rules: state.rules.map((r) => (r.id === ruleId ? { ...r, locked: true, updatedAt: nowIso } : r)),
    },
    status: 'applied_immediately',
  };
}

/**
 * Request deleting a rule.
 *  - Unlocked rule: deleted immediately.
 *  - Locked rule: enters the 7-day Akrasia Queue (effectiveAt = now + 7 days).
 */
export function requestRuleDelete(
  state: AkrasiaState,
  ruleId: string,
  nowMs: number = Date.now(),
  reason?: string
): AkrasiaActionResult {
  const rule = state.rules.find((r) => r.id === ruleId);
  if (!rule) {
    return { state, status: 'not_found' };
  }

  if (!rule.locked) {
    return {
      state: {
        rules: state.rules.filter((r) => r.id !== ruleId),
        pendingQueue: state.pendingQueue.filter((p) => p.ruleId !== ruleId),
      },
      status: 'applied_immediately',
    };
  }

  const requestedAt = new Date(nowMs).toISOString();
  const effectiveAt = new Date(nowMs + AKRASIA_DELAY_MS).toISOString();
  const pendingChange: AkrasiaPendingChange = {
    id: `akr_del_${ruleId}_${nowMs}`,
    ruleId,
    kind: 'delete',
    requestedAt,
    effectiveAt,
    reason: reason?.trim() || undefined,
  };

  return {
    state: {
      ...state,
      pendingQueue: [...state.pendingQueue.filter((p) => p.ruleId !== ruleId), pendingChange],
    },
    status: 'queued_7_days',
    pendingChange,
  };
}

/** Cancel a pending 7-day relaxation or deletion request. */
export function cancelPendingChange(
  state: AkrasiaState,
  pendingId: string
): AkrasiaActionResult {
  const exists = state.pendingQueue.some((p) => p.id === pendingId);
  if (!exists) return { state, status: 'not_found' };
  return {
    state: {
      ...state,
      pendingQueue: state.pendingQueue.filter((p) => p.id !== pendingId),
    },
    status: 'cancelled',
  };
}

/**
 * Apply all pending Akrasia changes whose 7-day cooldown has elapsed (effectiveAt <= nowMs).
 * Pure and idempotent.
 */
export function applyMatureAkrasiaChanges(
  state: AkrasiaState,
  nowMs: number = Date.now()
): { state: AkrasiaState; appliedCount: number } {
  let rules = state.rules;
  const remainingQueue: AkrasiaPendingChange[] = [];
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
    } else if (item.kind === 'weaken' && typeof item.proposedValue === 'number' && Number.isFinite(item.proposedValue)) {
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

  if (appliedCount === 0) {
    return { state, appliedCount: 0 };
  }

  return {
    state: { rules, pendingQueue: remainingQueue },
    appliedCount,
  };
}

/** Compute live countdown badge data for a queued Akrasia change. */
export function getAkrasiaCountdown(
  pending: AkrasiaPendingChange,
  nowMs: number = Date.now()
): AkrasiaCountdown {
  const effMs = Date.parse(pending.effectiveAt);
  const remainingMs = Number.isFinite(effMs) ? Math.max(0, effMs - nowMs) : AKRASIA_DELAY_MS;
  if (remainingMs <= 0) {
    return {
      ready: true,
      remainingMs: 0,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      badgeLabel: 'Ready to apply',
    };
  }

  const daysLeft = Math.floor(remainingMs / 86_400_000);
  const hoursLeft = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  const minutesLeft = Math.floor((remainingMs % 3_600_000) / 60_000);

  let badgeLabel: string;
  if (daysLeft > 0) {
    badgeLabel = `${daysLeft}d ${hoursLeft}h left`;
  } else if (hoursLeft > 0) {
    badgeLabel = `${hoursLeft}h ${minutesLeft}m left`;
  } else {
    badgeLabel = `${Math.max(1, minutesLeft)}m left`;
  }

  return {
    ready: false,
    remainingMs,
    daysLeft,
    hoursLeft,
    minutesLeft,
    badgeLabel,
  };
}
