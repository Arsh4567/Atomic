import { memo, useMemo, useState } from 'react';
import { Calendar, Flame, Lock, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  applyMatureAkrasiaChanges,
  cancelPendingChange,
  createAkrasiaRule,
  DEFAULT_AKRASIA_STATE,
  getAkrasiaCountdown,
  requestRuleChange,
  requestRuleDelete,
} from '../engine/akrasiaEngine';
import {
  addDays,
  isDateInInnMode,
  MICRO_SUCK_GRADUATION_DAYS,
} from '../engine/eloEngine';
import { canAccess, type AuthRole } from '../services/permissions';
import type {
  AkrasiaRule,
  AkrasiaRuleType,
  AkrasiaState,
  Habit,
  InnModeState,
  LimbicFriction,
  UserState,
} from '../types';
import { FeatureGate } from './ui/FeatureGate';
import { PageHeader } from './ui/PageHeader';

interface GuardrailsViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  role: AuthRole;
  onSignIn: () => void;
  onUpdateAkrasia: (next: AkrasiaState) => void;
  onUpdateInnMode: (next: InnModeState) => void;
  onRateMicroSuck: (habitId: string, resistance: LimbicFriction) => void;
  onOpenManageHabits: () => void;
}

const RULE_TEMPLATES: { type: AkrasiaRuleType; label: string; value: number; unit: string }[] = [
  { type: 'screen_time_budget', label: 'Daily scroll cap', value: 45, unit: 'min/day' },
  { type: 'bedtime_curfew', label: 'Phone off curfew', value: 22.5, unit: 'hour (24h)' },
  { type: 'min_focus_sprint', label: 'Daily deep-work floor', value: 50, unit: 'min/day' },
  { type: 'commitment_contract', label: 'Zero short-form feeds', value: 1, unit: 'on/off' },
];

export const GuardrailsView = memo(function GuardrailsView({
  state,
  habitMap,
  role,
  onSignIn,
  onUpdateAkrasia,
  onUpdateInnMode,
  onRateMicroSuck,
  onOpenManageHabits,
}: GuardrailsViewProps) {
  const canEditRules = canAccess(role, 'akrasia_rules');
  const canEditInn = canAccess(role, 'inn_mode');

  const akrasiaRaw = state.akrasia ?? DEFAULT_AKRASIA_STATE;
  const matured = useMemo(() => applyMatureAkrasiaChanges(akrasiaRaw), [akrasiaRaw]);
  const akrasia = matured.state;

  const [newType, setNewType] = useState<AkrasiaRuleType>('screen_time_budget');
  const [newLabel, setNewLabel] = useState('Daily scroll cap');
  const [newValue, setNewValue] = useState('45');
  const [ruleError, setRuleError] = useState<string | null>(null);

  const inn = state.innMode ?? { active: false, startDate: null, endDate: null };
  const innActiveToday = isDateInInnMode(inn, state.today.date);
  const [innStart, setInnStart] = useState(inn.startDate ?? state.today.date);
  const [innEnd, setInnEnd] = useState(inn.endDate ?? addDays(state.today.date, 2));
  const [innReason, setInnReason] = useState(inn.reason ?? 'Recovery / travel');

  const tracker = state.microSuckTracker;
  const activeMicroId =
    tracker?.habitId ??
    state.assignedHabitIds.find((id) => habitMap.get(id)?.isMicroSuckCandidate) ??
    state.assignedHabitIds[0] ??
    null;
  const microHabit = activeMicroId ? habitMap.get(activeMicroId) ?? null : null;

  const handleSelectTemplate = (type: AkrasiaRuleType) => {
    const tpl = RULE_TEMPLATES.find((t) => t.type === type);
    setNewType(type);
    if (tpl) {
      setNewLabel(tpl.label);
      setNewValue(String(tpl.value));
    }
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditRules) return;
    setRuleError(null);
    const numVal = Number(newValue);
    if (!Number.isFinite(numVal) || numVal < 0) {
      setRuleError('Enter a valid non-negative number.');
      return;
    }
    const label = newLabel.trim();
    if (!label) {
      setRuleError('Add a short rule name.');
      return;
    }
    const tpl = RULE_TEMPLATES.find((t) => t.type === newType);
    const created = createAkrasiaRule({
      id: `akr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: newType,
      label,
      value: newType === 'commitment_contract' ? (numVal >= 1 ? 1 : 0) : numVal,
      unit: tpl?.unit ?? '',
    });
    onUpdateAkrasia({
      ...akrasia,
      rules: [...akrasia.rules, created],
    });
    setNewLabel('');
  };

  const handleWeakenRequest = (rule: AkrasiaRule) => {
    if (!canEditRules) return;
    setRuleError(null);
    const weakerValue =
      rule.stricterDirection === 'boolean'
        ? 0
        : rule.stricterDirection === 'lower'
        ? rule.value + 15
        : Math.max(0, rule.value - 15);
    const res = requestRuleChange(
      akrasia,
      rule.id,
      weakerValue,
      Date.now(),
      'Scheduled 7-day cooling review'
    );
    if (res.status === 'not_found') {
      setRuleError('Rule was not found.');
      return;
    }
    onUpdateAkrasia(res.state);
  };

  const handleDeleteRequest = (rule: AkrasiaRule) => {
    if (!canEditRules) return;
    setRuleError(null);
    const res = requestRuleDelete(
      akrasia,
      rule.id,
      Date.now(),
      'Scheduled removal after 7-day delay'
    );
    if (res.status === 'not_found') {
      setRuleError('Rule was not found.');
      return;
    }
    onUpdateAkrasia(res.state);
  };

  const handleToggleInn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditInn) return;
    if (inn.active) {
      onUpdateInnMode({ active: false, startDate: null, endDate: null, reason: '' });
      return;
    }
    const end = innEnd >= innStart ? innEnd : innStart;
    onUpdateInnMode({
      active: true,
      startDate: innStart,
      endDate: end,
      reason: innReason.trim().slice(0, 80) || 'Planned rest',
    });
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        icon={<ShieldCheck className="w-4 h-4 text-[var(--slate)]" aria-hidden="true" />}
        title="Rules"
        action={
          <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11.5px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
            {akrasia.rules.length} locked
          </span>
        }
      />

      {/* 1. Akrasia Locked Rules */}
      <section className="obsidian-card rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--slate)]" aria-hidden="true" />
              Akrasia commitment rules
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)]">
              Tightening takes effect immediately. Weakening or deleting waits 7 days so impulse cannot override you.
            </p>
          </div>
          <span className="num text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--slate-soft)] border border-[var(--slate-border)] text-[var(--slate)] whitespace-nowrap">
            {akrasia.rules.length} active
          </span>
        </div>

        {!canEditRules && (
          <FeatureGate permission="akrasia_rules" onSignIn={onSignIn} compact />
        )}

        {matured.appliedCount > 0 && (
          <button
            type="button"
            disabled={!canEditRules}
            onClick={() => onUpdateAkrasia(matured.state)}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)] text-[12px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {matured.appliedCount} matured rule change(s) ready — tap to apply
          </button>
        )}

        <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          <select
            aria-label="Commitment rule type"
            value={newType}
            disabled={!canEditRules}
            onChange={(e) => handleSelectTemplate(e.target.value as AkrasiaRuleType)}
            className="calm-input sm:col-span-4 min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
          >
            {RULE_TEMPLATES.map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            aria-label="Rule label"
            disabled={!canEditRules}
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Rule name"
            className="calm-input sm:col-span-4 min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
          />

          <input
            type="number"
            aria-label="Rule threshold value"
            disabled={!canEditRules}
            step="any"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            className="calm-input num sm:col-span-2 min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!canEditRules}
            className="calm-btn-primary sm:col-span-2 min-h-[44px] px-3 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Lock
          </button>
        </form>

        {ruleError && (
          <p role="alert" className="text-[12px] text-[var(--terracotta)] font-medium">
            {ruleError}
          </p>
        )}

        {akrasia.rules.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)] py-3 text-center">
            No locked commitments yet. Start with one clear boundary above.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {akrasia.rules.map((rule) => {
              const pending = akrasia.pendingQueue.filter((p) => p.ruleId === rule.id);
              return (
                <li key={rule.id} className="py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--ink)]">{rule.label}</p>
                      <p className="num text-[12px] text-[var(--ink-secondary)]">
                        {rule.stricterDirection === 'boolean'
                          ? rule.value >= 1
                            ? 'Enabled (strict)'
                            : 'Disabled'
                          : `${rule.value} ${rule.unit}`}
                      </p>
                    </div>
                    {canEditRules && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleWeakenRequest(rule)}
                          className="min-h-[38px] px-3 rounded-lg calm-btn-secondary text-[12px] font-medium cursor-pointer"
                        >
                          Loosen (7d)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRequest(rule)}
                          aria-label={`Schedule deletion of ${rule.label}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg calm-btn-secondary text-[var(--ink-muted)] hover:text-[var(--terracotta)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {pending.map((change) => {
                    const countdown = getAkrasiaCountdown(change);
                    return (
                      <div
                        key={change.id}
                        className="rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="text-[var(--ink)]">
                          Pending {change.kind} ·{' '}
                          <span className="num font-semibold text-[var(--amber)]">{countdown.badgeLabel}</span>
                        </span>
                        <button
                          type="button"
                          disabled={!canEditRules}
                          onClick={() => onUpdateAkrasia(cancelPendingChange(akrasia, change.id).state)}
                          className="min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 2. Inn Mode (Protected Rest Days) */}
      <section className="obsidian-card rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--sage)]" aria-hidden="true" />
              Inn Mode (rest protection)
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)]">
              Pause Elo, streak, Honor, and Save Shield drain during planned illness, exams, or travel.
            </p>
          </div>
          {innActiveToday && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)] text-[11px] font-semibold whitespace-nowrap">
              Active today
            </span>
          )}
        </div>

        {!canEditInn && <FeatureGate permission="inn_mode" onSignIn={onSignIn} compact />}

        <form onSubmit={handleToggleInn} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="inn-start" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
              Start date
            </label>
            <input
              id="inn-start"
              type="date"
              disabled={!canEditInn || inn.active}
              value={innStart}
              onChange={(e) => setInnStart(e.target.value)}
              className="calm-input num w-full min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
            />
          </div>
          <div>
            <label htmlFor="inn-end" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
              End date
            </label>
            <input
              id="inn-end"
              type="date"
              disabled={!canEditInn || inn.active}
              value={innEnd}
              min={innStart}
              onChange={(e) => setInnEnd(e.target.value)}
              className="calm-input num w-full min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
            />
          </div>
          <div>
            <label htmlFor="inn-reason" className="block text-[11px] font-medium text-[var(--ink-secondary)] mb-1">
              Reason
            </label>
            <input
              id="inn-reason"
              type="text"
              disabled={!canEditInn || inn.active}
              value={innReason}
              onChange={(e) => setInnReason(e.target.value)}
              placeholder="Travel, recovery…"
              className="calm-input w-full min-h-[44px] rounded-xl px-3 text-[13px] disabled:opacity-50"
            />
          </div>

          <div className="sm:col-span-3 flex items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ink-muted)] num">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              {inn.active && inn.startDate && inn.endDate
                ? `${inn.startDate} → ${inn.endDate}`
                : 'Not scheduled'}
            </span>
            <button
              type="submit"
              disabled={!canEditInn}
              className={`min-h-[44px] px-4 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                inn.active ? 'calm-btn-secondary' : 'calm-btn-primary'
              }`}
            >
              {inn.active ? 'Exit Inn Mode' : 'Activate Inn Mode'}
            </button>
          </div>
        </form>
      </section>

      {/* 3. Micro-Suck Resistance & 14-Day Graduation */}
      <section className="obsidian-card rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[15px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <Flame className="w-4 h-4 text-[var(--amber)]" aria-hidden="true" />
              Micro-Suck resistance tracker
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)]">
              Rate daily mental friction (1 = effortless, 5 = brutal). At 1/5 for {MICRO_SUCK_GRADUATION_DAYS} straight days, graduate to a harder rep.
            </p>
          </div>
          <span className="num text-[12px] font-semibold text-[var(--amber)] whitespace-nowrap">
            {tracker?.consecutiveLowResistanceDays ?? 0}/{MICRO_SUCK_GRADUATION_DAYS}d
          </span>
        </div>

        {microHabit ? (
          <div className="space-y-3">
            <div className="rounded-xl calm-well px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold text-[var(--ink)]">{microHabit.name}</p>
                <p className="text-[12px] text-[var(--ink-secondary)]">{microHabit.actionSpec}</p>
              </div>
              {tracker?.lastRatedDate === state.today.date && tracker.lastResistance && (
                <span className="num px-2.5 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage)] text-[11px] font-semibold whitespace-nowrap">
                  Today: {tracker.lastResistance}/5
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Rate today's friction from 1 to 5">
              {([1, 2, 3, 4, 5] as LimbicFriction[]).map((level) => {
                const selected =
                  tracker?.lastRatedDate === state.today.date && tracker.lastResistance === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onRateMicroSuck(microHabit.id, level)}
                    className={`min-h-[44px] rounded-xl border num text-[14px] font-semibold transition-ui cursor-pointer ${
                      selected
                        ? 'calm-btn-primary border-transparent'
                        : 'calm-btn-secondary'
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>

            {tracker?.graduationPrompted && (
              <div className="rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] font-medium text-[var(--ink)]">
                  Ready to graduate — this habit felt effortless for {MICRO_SUCK_GRADUATION_DAYS} days.
                </p>
                <button
                  type="button"
                  onClick={onOpenManageHabits}
                  className="min-h-[38px] px-3.5 rounded-lg calm-btn-primary text-[12px] font-semibold cursor-pointer"
                >
                  Upgrade habit
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-[13px] text-[var(--ink-muted)]">Assign a habit in Progress to track resistance.</p>
        )}
      </section>
    </div>
  );
});
