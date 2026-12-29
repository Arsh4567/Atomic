import { memo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  cancelPendingChange,
  createAkrasiaRule,
  DEFAULT_AKRASIA_STATE,
  formatCurfew,
  getAkrasiaCountdown,
  getLoosenedValue,
  parseCurfew,
  requestRuleChange,
  requestRuleDelete,
  type RuleStatus,
} from '../engine/akrasiaEngine';
import { addDays, isDateInInnMode, MICRO_SUCK_GRADUATION_DAYS, parseDateKey } from '../engine/eloEngine';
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

interface GuardrailsViewProps {
  state: UserState;
  habitMap: Map<string, Habit>;
  role: AuthRole;
  ruleStatuses: RuleStatus[];
  onSignIn: () => void;
  onUpdateAkrasia: (next: AkrasiaState) => void;
  onUpdateInnMode: (next: InnModeState) => void;
  onRateMicroSuck: (habitId: string, resistance: LimbicFriction) => void;
  onOpenManageHabits: () => void;
}

interface RuleTemplate {
  type: AkrasiaRuleType;
  option: string;
  label: string;
  value: string;
  unit: string;
  hint: string;
}

const RULE_TEMPLATES: RuleTemplate[] = [
  {
    type: 'bedtime_curfew',
    option: 'Phone off at night',
    label: 'Phone off at night',
    value: '22:30',
    unit: 'hour',
    hint: 'After this time, pausing before an app always takes the full 60 seconds.',
  },
  {
    type: 'min_focus_sprint',
    option: 'Minimum focus time',
    label: 'Daily focus time',
    value: '50',
    unit: 'min/day',
    hint: 'Counted from your Focus timer. Today shows it until you reach it.',
  },
  {
    type: 'screen_time_budget',
    option: 'Scrolling limit',
    label: 'Daily scrolling limit',
    value: '45',
    unit: 'min/day',
    hint: 'A reminder shown before you open an app. EloHabit cannot measure or block other apps.',
  },
  {
    type: 'commitment_contract',
    option: 'A promise to myself',
    label: 'No short videos',
    value: '1',
    unit: 'on/off',
    hint: 'A reminder shown before you open an app.',
  },
];

function describeValue(rule: AkrasiaRule, value = rule.value): string {
  if (rule.type === 'bedtime_curfew') return `from ${formatCurfew(value)}`;
  if (rule.stricterDirection === 'boolean') return value >= 1 ? 'On' : 'Off';
  return rule.type === 'min_focus_sprint' ? `at least ${value} min a day` : `up to ${value} min a day`;
}

function shortDate(key: string): string {
  return parseDateKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const CARD = 'calm-card rounded-3xl p-5 sm:p-6 space-y-4';
const INPUT = 'calm-input w-full min-h-[46px] rounded-xl px-3 text-[14px] disabled:opacity-60';
const LABEL = 'block text-[13px] font-medium text-[var(--ink-secondary)] mb-1.5';

export const GuardrailsView = memo(function GuardrailsView({
  state,
  habitMap,
  role,
  ruleStatuses,
  onSignIn,
  onUpdateAkrasia,
  onUpdateInnMode,
  onRateMicroSuck,
  onOpenManageHabits,
}: GuardrailsViewProps) {
  const canEditRules = canAccess(role, 'akrasia_rules');
  const canEditInn = canAccess(role, 'inn_mode');
  const akrasia = state.akrasia ?? DEFAULT_AKRASIA_STATE;

  const [template, setTemplate] = useState<RuleTemplate>(RULE_TEMPLATES[0]);
  const [newLabel, setNewLabel] = useState(RULE_TEMPLATES[0].label);
  const [newValue, setNewValue] = useState(RULE_TEMPLATES[0].value);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const inn = state.innMode ?? { active: false, startDate: null, endDate: null };
  const resting = isDateInInnMode(inn, state.today.date);
  const [innStart, setInnStart] = useState(inn.startDate ?? state.today.date);
  const [innEnd, setInnEnd] = useState(inn.endDate ?? addDays(state.today.date, 2));
  const [innReason, setInnReason] = useState(inn.reason ?? '');

  const tracker = state.microSuckTracker;
  const hardHabitId =
    tracker?.habitId ??
    state.assignedHabitIds.find((id) => habitMap.get(id)?.isMicroSuckCandidate) ??
    state.assignedHabitIds[0] ??
    null;
  const hardHabit = hardHabitId ? habitMap.get(hardHabitId) ?? null : null;
  const ratedToday = tracker?.lastRatedDate === state.today.date ? tracker.lastResistance : null;

  const selectTemplate = (type: AkrasiaRuleType) => {
    const next = RULE_TEMPLATES.find((t) => t.type === type) ?? RULE_TEMPLATES[0];
    setTemplate(next);
    setNewLabel(next.label);
    setNewValue(next.value);
    setRuleError(null);
  };

  const addRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditRules) return;
    const label = newLabel.trim();
    if (!label) {
      setRuleError('Give the rule a short name.');
      return;
    }
    let value: number | null = 1;
    if (template.type === 'bedtime_curfew') {
      value = parseCurfew(newValue);
    } else if (template.type !== 'commitment_contract') {
      const n = Number(newValue);
      value = newValue.trim() && Number.isFinite(n) && n >= 1 && n <= 1440 ? Math.round(n) : null;
    }
    if (value === null) {
      setRuleError(
        template.type === 'bedtime_curfew' ? 'Choose a time.' : 'Enter minutes between 1 and 1440.'
      );
      return;
    }
    setRuleError(null);
    onUpdateAkrasia({
      ...akrasia,
      rules: [
        ...akrasia.rules,
        createAkrasiaRule({
          id: `akr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: template.type,
          label,
          value,
          unit: template.unit,
        }),
      ],
    });
  };

  const submitRest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditInn) return;
    if (inn.active) {
      onUpdateInnMode({ active: false, startDate: null, endDate: null, reason: '' });
      return;
    }
    onUpdateInnMode({
      active: true,
      startDate: innStart,
      endDate: innEnd >= innStart ? innEnd : innStart,
      reason: innReason.trim().slice(0, 80) || 'Planned rest',
    });
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <header>
        <h1 className="text-[26px] font-bold text-[var(--ink)]">Rules and rest days</h1>
        <p className="text-[14px] text-[var(--ink-secondary)] mt-1">
          Set limits now that you cannot undo on impulse later.
        </p>
      </header>

      <section className={CARD}>
        <div>
          <h2 className="text-[17px] font-semibold text-[var(--ink)]">Your rules</h2>
          <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
            New rules start right away. Loosening or removing one takes 7 days.
          </p>
        </div>

        {!canEditRules && <FeatureGate permission="akrasia_rules" onSignIn={onSignIn} compact />}

        {akrasia.rules.length > 0 && (
          <ul className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {akrasia.rules.map((rule) => {
              const pending = akrasia.pendingQueue.find((p) => p.ruleId === rule.id);
              const status = ruleStatuses.find((r) => r.ruleId === rule.id);
              return (
                <li key={rule.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-[var(--ink)]">{rule.label}</p>
                      <p className="num text-[13px] text-[var(--ink-muted)]">
                        {describeValue(rule)}
                        {status?.status === 'met' && ' · done today'}
                        {status?.status === 'due' && ' · not reached yet today'}
                        {status?.status === 'breached' && ' · active now'}
                      </p>
                    </div>
                    {canEditRules && !pending && (
                      <div className="flex items-center gap-1 shrink-0">
                        {rule.stricterDirection !== 'boolean' && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAkrasia(
                                requestRuleChange(akrasia, rule.id, getLoosenedValue(rule), Date.now()).state
                              )
                            }
                            className="min-h-[40px] px-3 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
                          >
                            Loosen
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onUpdateAkrasia(requestRuleDelete(akrasia, rule.id, Date.now()).state)}
                          aria-label={`Remove ${rule.label} in 7 days`}
                          title="Remove in 7 days"
                          className="w-10 h-10 rounded-xl text-[var(--ink-muted)] hover:text-[var(--terracotta)] hover:bg-[var(--elevated)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {pending && (
                    <div className="flex items-center justify-between gap-3 text-[13px] text-[var(--ink-secondary)]">
                      <span className="num">
                        {pending.kind === 'delete'
                          ? 'Will be removed'
                          : `Changes to ${describeValue(rule, pending.proposedValue ?? rule.value)}`}
                        , {getAkrasiaCountdown(pending).badgeLabel}
                      </span>
                      {canEditRules && (
                        <button
                          type="button"
                          onClick={() => onUpdateAkrasia(cancelPendingChange(akrasia, pending.id).state)}
                          className="min-h-[40px] px-3 rounded-xl calm-btn-secondary font-medium cursor-pointer shrink-0"
                        >
                          Keep the rule
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {canEditRules && (
          <form onSubmit={addRule} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="rule-type" className={LABEL}>
                  Kind of rule
                </label>
                <select
                  id="rule-type"
                  value={template.type}
                  onChange={(e) => selectTemplate(e.target.value as AkrasiaRuleType)}
                  className={INPUT}
                >
                  {RULE_TEMPLATES.map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rule-label" className={LABEL}>
                  {template.type === 'commitment_contract' ? 'What do you promise?' : 'Name'}
                </label>
                <input
                  id="rule-label"
                  type="text"
                  maxLength={60}
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className={INPUT}
                />
              </div>
              {template.type !== 'commitment_contract' && (
                <div>
                  <label htmlFor="rule-value" className={LABEL}>
                    {template.type === 'bedtime_curfew' ? 'Starts at' : 'Minutes a day'}
                  </label>
                  <input
                    id="rule-value"
                    type={template.type === 'bedtime_curfew' ? 'time' : 'number'}
                    min={template.type === 'bedtime_curfew' ? undefined : 1}
                    max={template.type === 'bedtime_curfew' ? undefined : 1440}
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className={`${INPUT} num`}
                  />
                </div>
              )}
            </div>
            <p className="text-[13px] text-[var(--ink-muted)]">{template.hint}</p>
            {ruleError && (
              <p role="alert" className="text-[13px] text-[var(--terracotta)] font-medium">
                {ruleError}
              </p>
            )}
            <button
              type="submit"
              className="calm-btn-primary w-full sm:w-auto min-h-[46px] px-6 rounded-xl text-[14px] font-semibold cursor-pointer"
            >
              Add rule
            </button>
          </form>
        )}
      </section>

      <section className={CARD}>
        <div>
          <h2 className="text-[17px] font-semibold text-[var(--ink)]">Time off</h2>
          <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
            Ill, travelling or in exams? Your streak and Elo are frozen on these days.
          </p>
        </div>

        {!canEditInn && <FeatureGate permission="inn_mode" onSignIn={onSignIn} compact />}

        {inn.active && inn.startDate && inn.endDate ? (
          <form onSubmit={submitRest} className="flex items-center justify-between gap-3">
            <p className="text-[15px] font-medium text-[var(--ink)]">
              {resting ? 'Resting until' : `From ${shortDate(inn.startDate)} to`} {shortDate(inn.endDate)}
            </p>
            <button
              type="submit"
              disabled={!canEditInn}
              className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[14px] font-semibold cursor-pointer disabled:opacity-50"
            >
              {resting ? 'End now' : 'Cancel'}
            </button>
          </form>
        ) : (
          canEditInn && (
            <form onSubmit={submitRest} className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="inn-start" className={LABEL}>
                    First day
                  </label>
                  <input
                    id="inn-start"
                    type="date"
                    required
                    min={state.today.date}
                    value={innStart}
                    onChange={(e) => setInnStart(e.target.value)}
                    className={`${INPUT} num`}
                  />
                </div>
                <div>
                  <label htmlFor="inn-end" className={LABEL}>
                    Last day
                  </label>
                  <input
                    id="inn-end"
                    type="date"
                    required
                    min={innStart}
                    value={innEnd}
                    onChange={(e) => setInnEnd(e.target.value)}
                    className={`${INPUT} num`}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="inn-reason" className={LABEL}>
                    Reason (optional)
                  </label>
                  <input
                    id="inn-reason"
                    type="text"
                    maxLength={80}
                    value={innReason}
                    onChange={(e) => setInnReason(e.target.value)}
                    className={INPUT}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="calm-btn-primary w-full sm:w-auto min-h-[46px] px-6 rounded-xl text-[14px] font-semibold cursor-pointer"
              >
                Plan time off
              </button>
            </form>
          )
        )}
      </section>

      {hardHabit && (
        <section className={CARD}>
          <div>
            <h2 className="text-[17px] font-semibold text-[var(--ink)]">How hard was {hardHabit.name} today?</h2>
            <p className="text-[13.5px] text-[var(--ink-secondary)] mt-1">
              Rate it 1 (easy) for {MICRO_SUCK_GRADUATION_DAYS} days in a row and it is time for something harder.
              {(tracker?.consecutiveLowResistanceDays ?? 0) > 0 &&
                ` You are on day ${tracker?.consecutiveLowResistanceDays}.`}
            </p>
          </div>

          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Difficulty from 1 to 5">
            {([1, 2, 3, 4, 5] as LimbicFriction[]).map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={ratedToday === level}
                aria-label={level === 1 ? '1, easy' : level === 5 ? '5, very hard' : String(level)}
                onClick={() => onRateMicroSuck(hardHabit.id, level)}
                className={`min-h-[48px] rounded-xl num text-[15px] font-semibold transition-ui cursor-pointer ${
                  ratedToday === level ? 'calm-btn-primary' : 'calm-btn-secondary'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-[12px] text-[var(--ink-muted)]" aria-hidden="true">
            <span>Easy</span>
            <span>Very hard</span>
          </div>

          {tracker?.graduationPrompted && (
            <button
              type="button"
              onClick={onOpenManageHabits}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[14px] font-semibold cursor-pointer"
            >
              This has become easy. Choose a harder habit
            </button>
          )}
        </section>
      )}
    </div>
  );
});
