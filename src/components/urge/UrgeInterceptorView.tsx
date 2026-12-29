import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Mic,
  ShieldCheck,
  Sparkles,
  Wind,
} from 'lucide-react';
import type { RuleStatus } from '../../engine/akrasiaEngine';
import { formatDateKey } from '../../engine/eloEngine';
import {
  appendUrgeEvent,
  computeEscalatedPauseSeconds,
  computeUrgeCreditSummary,
  createUrgeEvent,
  DEFAULT_URGE_SETTINGS,
  getDailyUrgeTelemetry,
  loadActiveReInterventionReminder,
  loadUrgeEvents,
  loadUrgeSettings,
  parseInterceptQueryParams,
  pickDefaultIntervention,
  POSITIVE_CARGO_ACTIONS,
  saveReInterventionReminder,
  saveUrgeSettings,
  SLIP_PENALTY_NO_CARGO,
  SLIP_PENALTY_WITH_CARGO,
  toLegacyUrgeLogEntry,
  URGE_EMOTION_TRIGGERS,
  URGE_INTERVENTIONS,
} from '../../services/urgeService';
import type {
  PositiveCargoAction,
  ReInterventionReminder,
  SlipEventType,
  UrgeEventRecord,
  UrgeInterventionType,
  UrgeLogEntry,
  UrgeSettings,
} from '../../types';
import { GroundingAndVent } from './GroundingAndVent';
import { IntentionTyping } from './IntentionTyping';
import { MirrorCheckIn } from './MirrorCheckIn';
import { PanoramicVisionReset } from './PanoramicVisionReset';
import { PhysiologicalSighPacer } from './PhysiologicalSighPacer';
import { UrgeTelemetryStrip } from './UrgeTelemetryStrip';

export interface UrgeInterceptorViewProps {
  ruleStatuses: RuleStatus[];
  onUrgeSurfed: (event: UrgeEventRecord, legacyEntry: UrgeLogEntry, eloCredited: boolean) => void;
  onRecordSlip: (
    event: UrgeEventRecord,
    legacyEntry: UrgeLogEntry,
    slipType: SlipEventType,
    positiveCargo?: string,
    trigger?: string
  ) => void;
  onLogBypass: (event: UrgeEventRecord, legacyEntry: UrgeLogEntry) => void;
  onAddFailureResume?: (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => void;
  onOpenVoice: () => void;
  onOpenFocus: () => void;
  onReturnToday: () => void;
}

type Stage = 1 | 2 | 3 | 4;
type CompletedView = 'none' | 'surfed' | 'slip_saved' | 'bypass_saved';

export const UrgeInterceptorView = memo(function UrgeInterceptorView({
  ruleStatuses,
  onUrgeSurfed,
  onRecordSlip,
  onLogBypass,
  onAddFailureResume,
  onOpenVoice,
  onOpenFocus,
  onReturnToday,
}: UrgeInterceptorViewProps) {
  const parsedParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { app: 'this app', rawApp: '', source: 'app', suggestedMode: 'standard' as const };
    }
    return parseInterceptQueryParams(window.location.search, window.location.hash);
  }, []);

  const todayKey = useMemo(() => formatDateKey(), []);
  const [events, setEvents] = useState<UrgeEventRecord[]>(() => loadUrgeEvents());
  const [settings, setSettings] = useState<UrgeSettings>(() => loadUrgeSettings());
  const [activeReminder, setActiveReminder] = useState<ReInterventionReminder | null>(() =>
    loadActiveReInterventionReminder()
  );

  const [stage, setStage] = useState<Stage>(1);
  const [forceFull60, setForceFull60] = useState<boolean>(parsedParams.suggestedMode === 'full60');
  const [selectedTrigger, setSelectedTrigger] = useState<string>('');
  const [intervention, setIntervention] = useState<UrgeInterventionType>('physiological_sigh');
  const [stage2Done, setStage2Done] = useState<boolean>(false);
  const [intentionNote, setIntentionNote] = useState<string>('');
  const [showPermissionPanel, setShowPermissionPanel] = useState<boolean>(false);
  const [reinterventionMinutes, setReinterventionMinutes] = useState<5 | 10 | 15>(10);
  const [selectedCargo, setSelectedCargo] = useState<PositiveCargoAction | null>(null);
  const [resumeLine, setResumeLine] = useState<string>('');
  const [completedView, setCompletedView] = useState<CompletedView>('none');
  const [lastOutcomeSummary, setLastOutcomeSummary] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const [showSettingsRow, setShowSettingsRow] = useState(false);

  // Opening an app past the user's own curfew always gets the longest pause
  const breaksRule = ruleStatuses.some((r) => r.status === 'breached');
  const waitSeconds = useMemo(
    () =>
      computeEscalatedPauseSeconds(
        events,
        parsedParams.app,
        settings.basePauseSeconds,
        todayKey,
        forceFull60 || breaksRule
      ),
    [events, forceFull60, breaksRule, parsedParams.app, settings.basePauseSeconds, todayKey]
  );

  const telemetry = useMemo(
    () => getDailyUrgeTelemetry(events, todayKey),
    [events, todayKey]
  );
  const creditSummary = useMemo(
    () => computeUrgeCreditSummary(events, todayKey),
    [events, todayKey]
  );

  useEffect(() => {
    saveUrgeSettings(settings);
  }, [settings]);

  const handleStage2Complete = useCallback(() => {
    setStage2Done(true);
  }, []);

  const handlePickTrigger = (trigger: string) => {
    setSelectedTrigger(trigger);
    const prevInterventions = events.slice(0, 3).map((e) => e.interventionType);
    setIntervention(pickDefaultIntervention(trigger, prevInterventions));
  };

  const handleStartPause = () => {
    if (!selectedTrigger) {
      setSelectedTrigger('Autopilot Habit');
      const prevInterventions = events.slice(0, 3).map((e) => e.interventionType);
      setIntervention(pickDefaultIntervention('Autopilot Habit', prevInterventions));
    }
    setStage2Done(false);
    setStage(2);
  };

  const handleSetBaseDuration = (secs: UrgeSettings['basePauseSeconds']) => {
    setForceFull60(false);
    setSettings((prev) => ({ ...prev, basePauseSeconds: secs }));
  };

  const handleToggleSound = useCallback(() => {
    setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const handleToggleHaptics = useCallback(() => {
    setSettings((prev) => ({ ...prev, hapticsEnabled: !prev.hapticsEnabled }));
  }, []);

  const handleUrgeSurfed = () => {
    const newEvent = createUrgeEvent({
      targetApp: parsedParams.app,
      source: parsedParams.source,
      emotionTrigger: selectedTrigger || 'Autopilot Habit',
      interventionType: intervention,
      waitSeconds,
      outcome: 'surfed',
      note: intentionNote || undefined,
      existingEvents: events,
    });
    const nextEvents = appendUrgeEvent(newEvent);
    setEvents(nextEvents);
    saveReInterventionReminder(null);
    setActiveReminder(null);
    onUrgeSurfed(newEvent, toLegacyUrgeLogEntry(newEvent), Boolean(newEvent.eloCredited));
    setCompletedView('surfed');
    setLastOutcomeSummary({
      title: newEvent.eloCredited
        ? 'Urge surfed · counted for today'
        : 'Urge surfed (daily cap 3/3 reached)',
      detail: newEvent.eloCredited
        ? `Logged privately on your device. Counts toward today's urge-surf ratio (${Math.max(0, creditSummary.remainingCredits - 1)} credited slot(s) left today).`
        : 'Still counted in your daily urges surfed — zero farming, full real-world momentum.',
    });
  };

  const handleAllowConsciousOpen = () => {
    const now = new Date();
    const remindAt = new Date(now.getTime() + reinterventionMinutes * 60_000).toISOString();
    const reminder: ReInterventionReminder = {
      app: parsedParams.app,
      durationMinutes: reinterventionMinutes,
      startedAt: now.toISOString(),
      remindAt,
      trigger: selectedTrigger || 'Autopilot Habit',
    };
    saveReInterventionReminder(reminder);
    setActiveReminder(reminder);

    const newEvent = createUrgeEvent({
      targetApp: parsedParams.app,
      source: parsedParams.source,
      emotionTrigger: selectedTrigger || 'Autopilot Habit',
      interventionType: intervention,
      waitSeconds,
      outcome: 'bypassed',
      note: intentionNote || undefined,
      reinterventionMinutes,
      existingEvents: events,
    });
    const nextEvents = appendUrgeEvent(newEvent);
    setEvents(nextEvents);
    onLogBypass(newEvent, toLegacyUrgeLogEntry(newEvent));
    setCompletedView('bypass_saved');
    setLastOutcomeSummary({
      title: `Conscious window set (${reinterventionMinutes} min)`,
      detail: `No shame. Return to EloHabit when your ${reinterventionMinutes}-minute check-in arrives, or log a recovery action if you over-scroll.`,
    });
  };

  const handleSubmitCargoSlip = () => {
    if (!selectedCargo) return;
    const trimmedResume = resumeLine.trim();
    const finalCargo =
      selectedCargo === 'Write 1 Failure-Resume Line' && trimmedResume
        ? `Failure-Resume: ${trimmedResume}`
        : selectedCargo;

    if (selectedCargo === 'Write 1 Failure-Resume Line' && trimmedResume && onAddFailureResume) {
      onAddFailureResume({
        trigger: selectedTrigger || 'Autopilot Habit',
        loophole: parsedParams.app,
        ruleUpgrade: trimmedResume,
      });
    }

    const newEvent = createUrgeEvent({
      targetApp: parsedParams.app,
      source: parsedParams.source,
      emotionTrigger: selectedTrigger || 'Autopilot Habit',
      interventionType: intervention,
      waitSeconds,
      outcome: 'honest_slip_cargo',
      positiveCargoAction: finalCargo,
      note: intentionNote || undefined,
      existingEvents: events,
    });
    const nextEvents = appendUrgeEvent(newEvent);
    setEvents(nextEvents);
    saveReInterventionReminder(null);
    setActiveReminder(null);
    onRecordSlip(
      newEvent,
      toLegacyUrgeLogEntry(newEvent),
      'honestSlipWithCargo',
      finalCargo,
      selectedTrigger || 'Autopilot Habit'
    );
    setCompletedView('slip_saved');
    setLastOutcomeSummary({
      title: `Honest slip + recovery action (${SLIP_PENALTY_WITH_CARGO} Elo)`,
      detail: `Completed "${finalCargo}". Penalty halved from ${SLIP_PENALTY_NO_CARGO} to ${SLIP_PENALTY_WITH_CARGO} Elo with 0 Honor loss.`,
    });
  };

  const handleSubmitPlainSlip = () => {
    const newEvent = createUrgeEvent({
      targetApp: parsedParams.app,
      source: parsedParams.source,
      emotionTrigger: selectedTrigger || 'Autopilot Habit',
      interventionType: intervention,
      waitSeconds,
      outcome: 'honest_slip_only',
      note: intentionNote || undefined,
      existingEvents: events,
    });
    const nextEvents = appendUrgeEvent(newEvent);
    setEvents(nextEvents);
    saveReInterventionReminder(null);
    setActiveReminder(null);
    onRecordSlip(
      newEvent,
      toLegacyUrgeLogEntry(newEvent),
      'honestSlipNoCargo',
      undefined,
      selectedTrigger || 'Autopilot Habit'
    );
    setCompletedView('slip_saved');
    setLastOutcomeSummary({
      title: `Honest slip logged (${SLIP_PENALTY_NO_CARGO} Elo)`,
      detail: 'Thank you for being honest. Close the screen, drink water, and step away calmly.',
    });
  };

  const reminderExpired = useMemo(() => {
    if (!activeReminder) return false;
    return new Date(activeReminder.remindAt).getTime() <= Date.now();
  }, [activeReminder]);

  return (
    <main
      className="relative z-[1] min-h-[100dvh] px-4 py-6 sm:px-6 sm:py-10 flex flex-col items-center justify-center"
      data-testid="urge-interceptor-view"
    >
      <div className="w-full max-w-lg space-y-4">
        {/* Top calm bar */}
        <header className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={onReturnToday}
            className="min-h-[40px] px-2.5 -ml-2.5 rounded-lg text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Today</span>
          </button>

          <p className="text-[12px] text-[var(--ink-muted)] num whitespace-nowrap">
            {completedView === 'none' ? `Stage ${stage} of 4` : 'Complete'}
            {' · '}
            {parsedParams.app}
          </p>

          <button
            type="button"
            onClick={() => setShowSettingsRow((v) => !v)}
            aria-expanded={showSettingsRow}
            className="min-h-[40px] px-2.5 -mr-2.5 rounded-lg text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="num">{waitSeconds}s</span>
          </button>
        </header>

        {/* Optional base duration popover row */}
        {showSettingsRow && (
          <div className="calm-card rounded-2xl p-4 space-y-2.5 text-left">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium text-[var(--ink)]">Base pause duration</span>
              <span className="text-[var(--ink-secondary)]">Escalates +15s per repeat today</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([15, 30, 45, 60] as const).map((sec) => {
                const active = !forceFull60 && settings.basePauseSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSetBaseDuration(sec)}
                    className={`min-h-[40px] rounded-lg border text-[13px] font-medium num transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                        : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Returning from a conscious permission window */}
        {activeReminder && completedView === 'none' && stage === 1 && (
          <div
            role="status"
            className="calm-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border-[var(--amber-border)]"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-[13px] font-semibold text-[var(--ink)]">
                {reminderExpired
                  ? `${activeReminder.app} check-in arrived`
                  : `Active ${activeReminder.durationMinutes}-min window for ${activeReminder.app}`}
              </p>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                Did you stop cleanly, or want a 60s recovery action?
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedTrigger(activeReminder.trigger);
                setStage(4);
              }}
              className="calm-btn-secondary min-h-[40px] px-3 rounded-xl text-[12px] font-medium cursor-pointer shrink-0 transition-colors"
            >
              Log slip &amp; recover
            </button>
          </div>
        )}

        {/* Main Card */}
        <section className="calm-card rounded-3xl p-5 sm:p-7 space-y-6">
          {/* Hairline step progress */}
          {completedView === 'none' && (
            <div
              className="h-1 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden"
              aria-hidden="true"
            >
              <div
                className="h-full bg-[var(--sage)] origin-left transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${(stage / 4).toFixed(3)})` }}
              />
            </div>
          )}

          {/* Completion & Stopping Cue View */}
          {completedView !== 'none' && lastOutcomeSummary && (
            <div className="space-y-5 text-center" data-testid="intercept-complete-view">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--sage-soft)] border border-[var(--sage-border)] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[var(--sage-strong)]" aria-hidden="true" />
              </div>

              <div className="space-y-1.5">
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
                  {lastOutcomeSummary.title}
                </h1>
                <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed max-w-[44ch] mx-auto">
                  {lastOutcomeSummary.detail}
                </p>
              </div>

              <div
                role="status"
                className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-4 py-3.5"
              >
                <p className="text-[14px] font-semibold text-[var(--sage-strong)]">
                  Goal met — close this tab and live offline.
                </p>
              </div>

              {completedView === 'surfed' && (
                <div className="space-y-2.5 text-left">
                  <p className="text-[12px] font-medium text-[var(--ink-muted)]">
                    Optional 1-tap scroll replacement
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onOpenVoice}
                      className="calm-btn-secondary min-h-[46px] px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Mic className="w-4 h-4 text-[var(--slate)] shrink-0" aria-hidden="true" />
                      <span className="truncate">2-min Voice Drill</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenFocus}
                      className="calm-btn-secondary min-h-[46px] px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Wind className="w-4 h-4 text-[var(--sage-strong)] shrink-0" aria-hidden="true" />
                      <span className="truncate">10-min NSDR</span>
                    </button>
                    <button
                      type="button"
                      onClick={onReturnToday}
                      className="calm-btn-secondary min-h-[46px] px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-4 h-4 text-[var(--amber)] shrink-0" aria-hidden="true" />
                      <span className="truncate">30s Ignition on habit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLastOutcomeSummary({
                          title: 'Phone down. Real life is waiting.',
                          detail: 'You can safely close this browser tab right now.',
                        });
                      }}
                      className="min-h-[46px] px-3.5 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Put phone down</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onReturnToday}
                className="calm-btn-primary w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold cursor-pointer transition-colors"
              >
                Back to Today
              </button>
            </div>
          )}

          {/* STAGE 1 — Catch & Name the Feeling */}
          {completedView === 'none' && stage === 1 && (
            <div className="space-y-5" data-testid="intercept-stage-1">
              <div className="space-y-2 text-center">
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Before opening <span className="font-semibold text-[var(--ink)]">{parsedParams.app}</span>
                  {parsedParams.source !== 'app' ? ` · via ${parsedParams.source}` : ''}
                </p>
                <h1 className="text-[23px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-[1.2] text-[var(--ink)] [text-wrap:balance]">
                  Pause. What are you actually feeling right now?
                </h1>
                <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                  Naming the emotion lowers autopilot urge before you decide.
                </p>
              </div>

              <div
                className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-2"
                role="group"
                aria-label="Emotion trigger"
              >
                {URGE_EMOTION_TRIGGERS.map((trigger, idx) => {
                  const active = selectedTrigger === trigger;
                  const isLastOdd = idx === URGE_EMOTION_TRIGGERS.length - 1;
                  return (
                    <button
                      key={trigger}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handlePickTrigger(trigger)}
                      data-testid={`trigger-chip-${trigger.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                        isLastOdd ? 'col-span-2 sm:col-span-1' : ''
                      } ${
                        active
                          ? 'segment-active text-[var(--sage-strong)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {trigger}
                    </button>
                  );
                })}
              </div>

              {ruleStatuses.length > 0 && (
                <div className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-left">
                  <p className="text-[13px] font-semibold text-[var(--ink)]">Rules you set for yourself</p>
                  <ul className="mt-1 space-y-0.5 text-[13px] text-[var(--ink-secondary)]">
                    {ruleStatuses.map((r) => (
                      <li key={r.ruleId}>{r.text}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Pause option pill strip */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[var(--ink-secondary)] num">
                  Pause timer: <strong className="text-[var(--ink)]">{waitSeconds}s</strong>
                  {breaksRule
                    ? ' (past your curfew)'
                    : waitSeconds > DEFAULT_URGE_SETTINGS.basePauseSeconds && !forceFull60
                    ? ' (longer each time today)'
                    : ''}
                </span>
                <button
                  type="button"
                  aria-pressed={forceFull60}
                  onClick={() => setForceFull60((v) => !v)}
                  className={`min-h-[36px] px-3 rounded-lg border font-medium transition-colors cursor-pointer ${
                    forceFull60
                      ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {forceFull60 ? '60s full pause on' : 'Use 60s pause'}
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartPause}
                data-testid="start-stage2-btn"
                className="calm-btn-primary w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Start {waitSeconds}s pause</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* STAGE 2 — Somatic Regulation & Anti-Fatigue Variety */}
          {completedView === 'none' && stage === 2 && (
            <div className="space-y-5" data-testid="intercept-stage-2">
              <div className="space-y-1 text-center">
                <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                  {URGE_INTERVENTIONS.find((i) => i.id === intervention)?.label}
                </h1>
                <p className="text-[12px] sm:text-[13px] text-[var(--ink-secondary)]">
                  {URGE_INTERVENTIONS.find((i) => i.id === intervention)?.subtitle}
                </p>
              </div>

              {/* 5-intervention switcher (scroll-safe on 360px) */}
              <div
                className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-1"
                role="tablist"
                aria-label="Choose calming exercise"
              >
                {URGE_INTERVENTIONS.map((item) => {
                  const active = intervention === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setIntervention(item.id);
                        setStage2Done(false);
                      }}
                      data-testid={`intervention-tab-${item.id}`}
                      className={`min-h-[40px] px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer truncate ${
                        active
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>

              {intervention === 'physiological_sigh' && (
                <PhysiologicalSighPacer
                  totalSeconds={waitSeconds}
                  soundEnabled={settings.soundEnabled}
                  hapticsEnabled={settings.hapticsEnabled}
                  onToggleSound={handleToggleSound}
                  onToggleHaptics={handleToggleHaptics}
                  onComplete={handleStage2Complete}
                />
              )}

              {intervention === 'panoramic_vision' && (
                <PanoramicVisionReset
                  totalSeconds={Math.max(30, waitSeconds)}
                  onComplete={handleStage2Complete}
                />
              )}

              {intervention === 'mirror_checkin' && (
                <MirrorCheckIn
                  totalSeconds={waitSeconds}
                  targetApp={parsedParams.app}
                  onComplete={handleStage2Complete}
                />
              )}

              {intervention === 'intention_typing' && (
                <IntentionTyping
                  totalSeconds={waitSeconds}
                  targetApp={parsedParams.app}
                  onNoteChange={setIntentionNote}
                  onComplete={handleStage2Complete}
                />
              )}

              {intervention === 'grounding_333' && (
                <GroundingAndVent
                  totalSeconds={waitSeconds}
                  onComplete={handleStage2Complete}
                />
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStage(3)}
                  data-testid="go-stage3-btn"
                  className={`w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    stage2Done
                      ? 'calm-btn-primary'
                      : 'calm-btn-secondary'
                  }`}
                >
                  <span>{stage2Done ? 'Continue to conscious choice' : 'Ready — skip to choice'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setStage(1)}
                  className="w-full min-h-[40px] text-[12px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                >
                  Change emotion tag
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3 — Conscious Choice Gate */}
          {completedView === 'none' && stage === 3 && (
            <div className="space-y-5" data-testid="intercept-stage-3">
              <div className="space-y-2 text-center">
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Tagged: <span className="font-medium text-[var(--ink)]">{selectedTrigger || 'Autopilot Habit'}</span>
                  {' · '}
                  {parsedParams.app}
                </p>
                <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
                  Now choose with a clear head.
                </h1>
                <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                  Zero shame either way. Protecting your attention counts as a real win.
                </p>
              </div>

              <button
                type="button"
                onClick={handleUrgeSurfed}
                data-testid="urge-surfed-btn"
                className="w-full min-h-[54px] px-5 rounded-xl border border-[var(--sage-border)] bg-[var(--sage-strong)] text-[var(--ink-on-accent)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-95"
              >
                <Check className="w-4 h-4" strokeWidth={2.4} aria-hidden="true" />
                <span>I&apos;m Good — Return to Real Life (+Urge Surfed)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPermissionPanel((v) => !v)}
                aria-expanded={showPermissionPanel}
                data-testid="still-open-btn"
                className="w-full min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)] text-[13px] font-medium cursor-pointer transition-colors"
              >
                I Still Want to Open {parsedParams.app}
              </button>

              {showPermissionPanel && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--inset-well)] p-4 space-y-4 text-left">
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-[var(--ink)]">
                      Guilt-free permission — pick a gentle check-in timer:
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {([5, 10, 15] as const).map((min) => {
                        const active = reinterventionMinutes === min;
                        return (
                          <button
                            key={min}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setReinterventionMinutes(min)}
                            className={`min-h-[42px] rounded-xl border text-[13px] font-medium num cursor-pointer transition-colors ${
                              active
                                ? 'border-[var(--slate-border)] bg-[var(--slate-soft)] text-[var(--slate)]'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {min} min
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleAllowConsciousOpen}
                      className="calm-btn-secondary w-full min-h-[44px] px-4 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
                    >
                      Open for {reinterventionMinutes} min with check-in
                    </button>
                    <button
                      type="button"
                      onClick={() => setStage(4)}
                      data-testid="open-stage4-btn"
                      className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)] text-[13px] font-semibold cursor-pointer transition-colors"
                    >
                      Log an honest slip &amp; do 60s recovery
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setStage(2)}
                className="w-full min-h-[38px] text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
              >
                Back to calming exercise
              </button>
            </div>
          )}

          {/* STAGE 4 — Post-Slip Huberman Positive Replacement Cargo */}
          {completedView === 'none' && stage === 4 && (
            <div className="space-y-5" data-testid="intercept-stage-4">
              <div className="space-y-2 text-center">
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] [text-wrap:balance]">
                  Add one 60-second recovery action
                </h1>
                <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                  Honest logging protects your Honor. Doing one quick constructive rep cuts the slip penalty in half:{' '}
                  <span className="num font-semibold text-[var(--ink)]">
                    {SLIP_PENALTY_NO_CARGO} → {SLIP_PENALTY_WITH_CARGO} Elo
                  </span>
                  .
                </p>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label="Positive replacement action">
                {POSITIVE_CARGO_ACTIONS.map((action) => {
                  const active = selectedCargo === action;
                  return (
                    <button
                      key={action}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedCargo(action)}
                      data-testid={`cargo-option-${action.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 text-[13px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                          : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <span>{action}</span>
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[var(--sage-strong)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedCargo === 'Write 1 Failure-Resume Line' && (
                <div className="space-y-1.5 text-left">
                  <label
                    htmlFor="failure-resume-input"
                    className="block text-[12px] font-medium text-[var(--ink-secondary)]"
                  >
                    One calm lesson from this slip
                  </label>
                  <input
                    id="failure-resume-input"
                    type="text"
                    value={resumeLine}
                    onChange={(e) => setResumeLine(e.target.value)}
                    placeholder="e.g., Scrolling hit right when I felt stuck on a draft."
                    className="calm-input w-full min-h-[44px] px-3.5 rounded-xl text-[14px]"
                  />
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={!selectedCargo}
                  onClick={handleSubmitCargoSlip}
                  data-testid="submit-cargo-slip-btn"
                  className={`w-full min-h-[48px] px-5 rounded-xl text-[14px] font-semibold transition-colors ${
                    selectedCargo
                      ? 'calm-btn-primary cursor-pointer'
                      : 'bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-muted)] cursor-not-allowed'
                  }`}
                >
                  Complete action ({SLIP_PENALTY_WITH_CARGO} Elo · 0 Honor)
                </button>
                <button
                  type="button"
                  onClick={handleSubmitPlainSlip}
                  data-testid="submit-plain-slip-btn"
                  className="w-full min-h-[42px] px-4 rounded-xl text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                >
                  Log honest slip without action ({SLIP_PENALTY_NO_CARGO} Elo · -1.5 Honor)
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Compact Telemetry Strip */}
        <UrgeTelemetryStrip telemetry={telemetry} compact />
      </div>
    </main>
  );
});
