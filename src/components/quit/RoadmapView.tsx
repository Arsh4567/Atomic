import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Lock,
  PencilLine,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Waves,
  X,
} from 'lucide-react';
import { QUIT_LENGTH_DAYS, QUIT_STAGES, type QuitStageId } from '../../data/quitRoadmap';
import { getQuitTarget } from '../../data/quitTargets';
import {
  formatMoneyBack,
  formatTimeBack,
  lightForCleanDays,
  quitPlanName,
  stageForDay,
  type QuitStepView,
} from '../../engine/quitEngine';
import type { QuitControls } from '../../hooks/useQuitPlan';
import {
  computeRollingIntegrityPct,
  getActivePatches,
} from '../../engine/slipAutopsyEngine';
import type { QuitTargetId, SlipAutopsyPatch } from '../../types';
import { playBreathChime } from '../../utils/chime';
import type { LampCheckpoint } from '../sky/LampRoad';
import { CountUp } from '../ui/CountUp';
import { DayAnswer } from './DayAnswer';
import { EditPlanDialog } from './EditPlanDialog';
import { HelpLines } from './HelpLines';
import { PastRoads, QuitEmpty } from './QuitEmpty';
import { QuitSky } from './QuitSky';
import { shareProgress } from './shareCard';
import { StepSheet } from './StepSheet';

interface RoadmapViewProps {
  quit: QuitControls;
  today: string;
  onUrge: () => void;
  onPractice: () => void;
  onNewPlan: (target: QuitTargetId | null) => void;
  onGoToFocus: () => void;
  onOpenAssistant: () => void;
  slipAutopsyPatches?: SlipAutopsyPatch[];
  onSaveAutopsy?: (patch: SlipAutopsyPatch) => void;
  onTogglePatchCheckpoint?: (patchId: string, dateKey: string, held: boolean) => void;
}

type DrawerTab = 'chapters' | 'guide' | 'support';

const HORIZON_TICKS: Array<{ id: QuitStageId; label: string; day: number }> = [
  { id: 'midnight', label: 'Midnight', day: 0 },
  { id: 'dark', label: 'Dark hours', day: 3 },
  { id: 'firstlight', label: 'First light', day: 7 },
  { id: 'dawn', label: 'Dawn', day: 30 },
  { id: 'sunrise', label: 'Sunrise', day: 90 },
];

/** Full-viewport living roadmap: the WebGL sky and interactive night-lamp road IS the home screen. */
export const RoadmapView = memo(function RoadmapView({
  quit,
  today,
  onUrge,
  onPractice,
  onNewPlan,
  onGoToFocus,
  onOpenAssistant,
  slipAutopsyPatches = [],
  onSaveAutopsy,
  onTogglePatchCheckpoint,
}: RoadmapViewProps) {
  const { plan, stats, actions, urgesBeaten, past } = quit;
  const [openStep, setOpenStep] = useState<QuitStepView | null>(null);
  const [editing, setEditing] = useState(false);

  // Interactive sky scrubber & lantern preview state
  const [scrubDay, setScrubDay] = useState<number | null>(null);
  const [mobileScrubberOpen, setMobileScrubberOpen] = useState(false);
  const [hoveredCheckpoint, setHoveredCheckpoint] = useState<LampCheckpoint | null>(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<LampCheckpoint | null>(null);
  const [justLitDay, setJustLitDay] = useState<number | null>(null);
  const igniteTimerRef = useRef<number | null>(null);

  // Below-stage tabbed panels
  const [activeDrawerTab, setActiveDrawerTab] = useState<DrawerTab>('chapters');
  const [stageFilter, setStageFilter] = useState<QuitStageId | 'all'>('all');

  useEffect(() => {
    return () => {
      if (igniteTimerRef.current !== null) window.clearTimeout(igniteTimerRef.current);
    };
  }, []);

  const handleIgniteLamp = useCallback((nextCleanDay: number) => {
    setScrubDay(null);
    setSelectedCheckpoint(null);
    setJustLitDay(nextCleanDay);
    playBreathChime('complete', true);
    if (igniteTimerRef.current !== null) window.clearTimeout(igniteTimerRef.current);
    igniteTimerRef.current = window.setTimeout(() => {
      setJustLitDay(null);
      igniteTimerRef.current = null;
    }, 1800);
  }, []);

  // Compute weathered side-cairn positions along the 90-day road (preserving every clean lamp)
  const slipDays = useMemo(() => {
    if (!plan) return [];
    const indices: number[] = [];
    let cleanSoFar = 0;
    for (const date of Object.keys(plan.days).sort()) {
      const mark = plan.days[date];
      if (mark === 'clean') {
        cleanSoFar += 1;
      } else if (mark === 'slip') {
        const pos = Math.min(QUIT_LENGTH_DAYS - 1, Math.max(0, cleanSoFar));
        if (!indices.includes(pos)) indices.push(pos);
      }
    }
    return indices;
  }, [plan]);

  const checkpoints = useMemo<LampCheckpoint[]>(() => {
    if (!stats) return [];
    const currentId = stats.nextStep?.id ?? null;
    return stats.steps.map((s) => ({
      id: s.id,
      day: s.day,
      title: s.title,
      stage: s.stage,
      status: s.status,
      minutes: s.minutes,
      hasNote: Boolean(s.record?.note),
      isCurrent: s.id === currentId,
    }));
  }, [stats]);

  const handleHoverCheckpoint = useCallback((cp: LampCheckpoint | null) => {
    setHoveredCheckpoint(cp);
  }, []);

  const handleSelectCheckpoint = useCallback((cp: LampCheckpoint) => {
    setSelectedCheckpoint((prev) => (prev?.id === cp.id ? null : cp));
  }, []);

  const rollingIntegrity = useMemo(
    () => (plan ? computeRollingIntegrityPct(plan.days, today, 30) : null),
    [plan, today]
  );

  const activePatches = useMemo(
    () => (plan ? getActivePatches(slipAutopsyPatches, plan.id, today) : []),
    [plan, slipAutopsyPatches, today]
  );

  if (!plan || !stats) {
    return <QuitEmpty past={past} onPick={onNewPlan} onResume={actions.resume} />;
  }

  const target = getQuitTarget(plan.targetId);
  const next = stats.nextStep;
  const phase = stats.currentDay <= 7 ? 0 : stats.currentDay <= 30 ? 1 : 2;

  // Determine active preview day: scrubber wins, then pinned lantern, then hovered lantern
  const activePreviewCard = selectedCheckpoint ?? hoveredCheckpoint;
  const effectivePreviewDay =
    scrubDay !== null
      ? scrubDay
      : selectedCheckpoint !== null
        ? selectedCheckpoint.day
        : hoveredCheckpoint !== null
          ? hoveredCheckpoint.day
          : null;

  const isPreviewing = effectivePreviewDay !== null;
  const shownDay = effectivePreviewDay ?? stats.cleanTotal;
  const shownStage = stageForDay(effectivePreviewDay !== null ? effectivePreviewDay : stats.currentDay);
  const displayLight = effectivePreviewDay !== null ? lightForCleanDays(effectivePreviewDay) : stats.light;

  const previewStepView = activePreviewCard
    ? stats.steps.find((s) => s.id === activePreviewCard.id) ?? null
    : null;
  const isPreviewStepAhead =
    previewStepView !== null && previewStepView.status !== 'done' && effectivePreviewDay !== null && previewStepView.day <= effectivePreviewDay;

  const filteredSteps =
    stageFilter === 'all' ? stats.steps : stats.steps.filter((s) => s.stage === stageFilter);

  const handleStageSelect = (stageId: QuitStageId | 'all') => {
    setStageFilter(stageId);
    if (stageId === 'all') {
      setScrubDay(null);
      return;
    }
    const found = QUIT_STAGES.find((s) => s.id === stageId);
    if (found) setScrubDay(found.from);
  };

  return (
    <div className="space-y-6 pb-6">
      {/* FULL-VIEWPORT LIVING ROADMAP STAGE */}
      <QuitSky
        stats={stats}
        horizon={0.44}
        displayLight={displayLight}
        className="quit-sky-stage"
        lampProps={{
          mode: 'interactive',
          checkpoints,
          activeDay: stats.cleanTotal,
          previewDay: effectivePreviewDay,
          selectedCheckpointId: activePreviewCard?.id ?? null,
          slipDays,
          justLitDay,
          onHoverCheckpoint: handleHoverCheckpoint,
          onSelectCheckpoint: handleSelectCheckpoint,
        }}
      >
        <div className="relative z-10 flex h-full flex-col justify-between p-3 sm:p-5 pointer-events-none">
          {/* TOP FLOATING GLASS HUD */}
          <div className="space-y-2 sm:space-y-2.5 pointer-events-auto">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="roadmap-glass-pill px-3.5 py-2 sm:px-5 sm:py-3 max-w-[min(100%,420px)] min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h1 className="text-[11.5px] sm:text-[13px] font-semibold tracking-[0.01em] uppercase opacity-90 truncate">
                    Quitting {quitPlanName(plan)}
                  </h1>
                  <span
                    data-testid="road-stage"
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] sm:text-[11.5px] font-semibold bg-amber-300/20 border border-amber-200/35 text-amber-100 shrink-0"
                  >
                    {stats.arrived && !isPreviewing ? 'Morning · Arrived' : shownStage.name}
                  </span>
                </div>

                <div className="mt-0.5 sm:mt-1 flex items-baseline gap-2">
                  <span className="sky-number text-[32px] sm:text-[52px]">
                    Day {isPreviewing ? shownDay : <CountUp value={stats.cleanTotal} />}
                  </span>
                  <span className="text-[14px] sm:text-[19px] font-medium opacity-80 tabular-nums">
                    / {QUIT_LENGTH_DAYS}
                  </span>
                  {rollingIntegrity && rollingIntegrity.trackedDays > 0 && !isPreviewing && (
                    <span
                      title={`${rollingIntegrity.cleanDays} clean of ${rollingIntegrity.trackedDays} logged days in the last 30 days`}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] sm:text-[12px] font-semibold bg-emerald-300/20 border border-emerald-200/35 text-emerald-100 tabular-nums"
                    >
                      30d: {rollingIntegrity.pct}%
                    </span>
                  )}
                  {isPreviewing && (
                    <button
                      type="button"
                      onClick={() => {
                        setScrubDay(null);
                        setSelectedCheckpoint(null);
                        setHoveredCheckpoint(null);
                      }}
                      className="ml-0.5 inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[11px] font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Today ({stats.cleanTotal})
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileScrubberOpen((v) => !v)}
                  aria-expanded={mobileScrubberOpen}
                  aria-label="Toggle sky timeline preview"
                  className={`sky-icon-btn sm:hidden !w-10 !h-10 ${mobileScrubberOpen || scrubDay !== null ? '!border-amber-200/60 !bg-amber-300/20' : ''}`}
                >
                  <SlidersHorizontal className="w-[16px] h-[16px]" aria-hidden="true" />
                </button>
                {stats.cleanTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => void shareProgress(stats.cleanTotal)}
                    aria-label="Share a picture of your progress"
                    className="sky-icon-btn !w-10 !h-10 sm:!w-11 sm:!h-11"
                  >
                    <Share2 className="w-[17px] h-[17px]" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label="Edit your road"
                  className="sky-icon-btn !w-10 !h-10 sm:!w-11 sm:!h-11"
                >
                  <PencilLine className="w-[17px] h-[17px]" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* PREVIEW TIMELINE SCRUBBER (collapsible pill on mobile, always open on sm+) */}
            <div className={`${mobileScrubberOpen ? 'block' : 'hidden'} sm:block roadmap-glass-pill px-3.5 py-2 sm:px-4 sm:py-2.5 max-w-md`}>
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-[11.5px] font-medium text-white/85 mb-0.5">
                <label htmlFor="roadmap-scrubber" className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Preview sky &amp; lamps</span>
                </label>
                <span className="tabular-nums text-amber-200 font-semibold">
                  {scrubDay !== null ? `Preview · Day ${scrubDay}` : `Live · Day ${stats.cleanTotal}`}
                </span>
              </div>
              <input
                id="roadmap-scrubber"
                type="range"
                min={0}
                max={QUIT_LENGTH_DAYS}
                value={scrubDay ?? stats.cleanTotal}
                aria-label="Preview roadmap timeline from day 0 to day 90"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSelectedCheckpoint(null);
                  setScrubDay(val);
                }}
                style={{ '--fill': `${((scrubDay ?? stats.cleanTotal) / QUIT_LENGTH_DAYS) * 100}%` } as CSSProperties}
                className="sky-range !h-5 sm:!h-6"
              />
              <div className="flex justify-between text-[9.5px] sm:text-[10px] tabular-nums -mt-0.5 px-0.5" aria-hidden="true">
                {HORIZON_TICKS.map((tick) => {
                  const active = shownStage.id === tick.id;
                  return (
                    <span
                      key={tick.id}
                      className={active ? 'text-amber-200 font-semibold' : 'text-white/55'}
                    >
                      {tick.label}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* BOTTOM FLOATING MISSION DECK + DOCKED LANTERN PREVIEW SLOT (zero layout shift) */}
          <div className="relative sm:static pointer-events-auto">
            {previewStepView && (
              <div
                className="roadmap-preview-slot pointer-events-auto rise-in"
                role="region"
                aria-label="Selected lantern preview"
              >
                <div className="roadmap-glass-card p-3 sm:p-4 space-y-2 text-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 flex-wrap">
                        <span>{previewStepView.day === 0 ? 'Prep' : `Day ${previewStepView.day}`}</span>
                        <span>·</span>
                        <span className="capitalize">
                          {previewStepView.status === 'done'
                            ? 'Completed'
                            : isPreviewStepAhead
                              ? 'Preview'
                              : previewStepView.status === 'open'
                                ? 'Ready'
                                : 'Locked'}
                        </span>
                        <span>·</span>
                        <span>{previewStepView.minutes} min</span>
                      </div>
                      <h2 className="font-display text-[15.5px] sm:text-[17px] font-semibold leading-snug text-white mt-0.5 truncate sm:whitespace-normal">
                        {previewStepView.title}
                      </h2>
                    </div>
                    {selectedCheckpoint && (
                      <button
                        type="button"
                        onClick={() => setSelectedCheckpoint(null)}
                        aria-label="Close preview"
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/85 shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <p className="hidden sm:block text-[13px] leading-relaxed text-white/85 line-clamp-2">
                    {previewStepView.record?.note ? `“${previewStepView.record.note}”` : previewStepView.why}
                  </p>

                  {previewStepView.status !== 'locked' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenStep(previewStepView);
                        setSelectedCheckpoint(null);
                      }}
                      className="w-full min-h-[36px] sm:min-h-[40px] px-3.5 rounded-xl bg-amber-200 hover:bg-amber-100 text-[#1b1436] text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {previewStepView.status === 'done' ? 'Review reflection' : 'Open step'}
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11.5px] sm:text-[12px] text-white/75 inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Unlocks on clean day {previewStepView.day}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenStep(previewStepView);
                          setSelectedCheckpoint(null);
                        }}
                        className="text-[11.5px] font-semibold text-amber-200 hover:text-amber-100 underline underline-offset-2 shrink-0 cursor-pointer"
                      >
                        Peek
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="roadmap-mission-deck p-2.5 sm:p-4 space-y-2 sm:space-y-3">
              {/* 1. Daily Clean / Slip Check-In */}
              <DayAnswer quit={quit} today={today} onIgniteLamp={handleIgniteLamp} onSaveAutopsy={onSaveAutopsy} />

              {/* 2. One Next Directive + Tactical Triggers */}
              <div className="grid sm:grid-cols-[1fr_auto] gap-2 sm:gap-2.5 items-stretch">
                {next ? (
                  <button
                    type="button"
                    onClick={() => setOpenStep(next)}
                    data-testid="next-step"
                    className="roadmap-directive-btn rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block text-[10.5px] sm:text-[11.5px] font-semibold uppercase tracking-[0.04em] text-amber-200/90">
                        Next directive · {next.minutes} min
                      </span>
                      <span className="block font-display text-[15px] sm:text-[18px] font-semibold leading-tight text-white mt-0.5 truncate">
                        {next.title}
                      </span>
                    </span>
                    <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-amber-200 text-[#1b1436] flex items-center justify-center shrink-0">
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <div className="roadmap-directive-btn rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-3">
                    <p className="font-display text-[14.5px] sm:text-[16px] font-semibold text-white">
                      {stats.upcoming ? 'Today is only about today' : 'All 24 steps complete'}
                    </p>
                    <p className="text-[12px] sm:text-[12.5px] text-white/80 mt-0.5 truncate">
                      {stats.upcoming
                        ? `“${stats.upcoming.title}” opens on clean day ${stats.upcoming.day}.`
                        : 'Keep your rules and light lamps as long as it helps.'}
                    </p>
                  </div>
                )}

                {/* Quick Tactical Triggers */}
                <div className="grid grid-cols-3 sm:flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={onUrge}
                    data-testid="urge-now"
                    className="roadmap-tactical-btn is-urge min-h-[40px] sm:min-h-[46px] px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Waves className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Urge</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoToFocus}
                    className="roadmap-tactical-btn min-h-[40px] sm:min-h-[46px] px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Timer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Focus</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="roadmap-tactical-btn min-h-[40px] sm:min-h-[46px] px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl text-[12px] sm:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">Coach</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </QuitSky>

      {/* CLINICAL SAFETY BANNER (prominent for doctor-level and helpful for note-level targets) */}
      {target.care && (
        <section
          role={target.care.level === 'doctor' ? 'alert' : 'note'}
          aria-label={target.care.title}
          className={`rounded-2xl p-4 sm:p-5 border space-y-2 ${
            target.care.level === 'doctor'
              ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)]'
              : 'bg-[var(--amber-soft)] border-[var(--amber-border)]'
          }`}
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                target.care.level === 'doctor' ? 'text-[var(--terracotta)]' : 'text-[var(--amber)]'
              }`}
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <p className="text-[14px] font-semibold text-[var(--ink)]">{target.care.title}</p>
              <p className="text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                {target.care.text}
              </p>
              {(target.care.level === 'doctor' || target.id === 'gambling') && (
                <a
                  href="https://findahelpline.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--ink)] underline underline-offset-4 hover:opacity-80 pt-0.5"
                >
                  Find a free local helpline (findahelpline.com)
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ACTIVE 72-HOUR FIX STRIP */}
      {activePatches.length > 0 && (
        <section aria-label="Active 72-hour fixes" className="space-y-2.5">
          {activePatches.map((patch) => {
            const dates = Object.keys(patch.checkpoints).sort();
            const isHeld = patch.status === 'patch_held';
            return (
              <div
                key={patch.id}
                className="calm-card rounded-2xl p-4 sm:p-5 space-y-3 border-[var(--amber-border)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    72-hour fix · {patch.date}
                  </span>
                  {isHeld ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)]">
                      <Check className="w-3 h-3" strokeWidth={2.6} aria-hidden="true" />
                      Patch held
                    </span>
                  ) : (
                    <span className="text-[11.5px] text-[var(--ink-muted)]">
                      Tap each day you hold this fix
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-[14px] font-semibold text-[var(--ink)]">{patch.environmentalFix}</p>
                  <p className="text-[13px] text-[var(--ink-secondary)]">{patch.ifThenRule}</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {dates.map((dKey, idx) => {
                    const checked = Boolean(patch.checkpoints[dKey]);
                    return (
                      <button
                        key={dKey}
                        type="button"
                        aria-pressed={checked}
                        disabled={!onTogglePatchCheckpoint}
                        onClick={() => onTogglePatchCheckpoint?.(patch.id, dKey, !checked)}
                        className={`min-h-[44px] px-3 rounded-xl border text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-ui cursor-pointer disabled:cursor-default ${
                          checked
                            ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                            : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <Check
                          className={`w-3.5 h-3.5 ${checked ? 'opacity-100' : 'opacity-30'}`}
                          strokeWidth={2.6}
                          aria-hidden="true"
                        />
                        <span>Day {idx + 1}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* COMPACT STATS BAR */}
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          plan.minutesPerDay > 0
            ? { label: 'Time back', value: stats.minutesBack, format: formatTimeBack }
            : { label: 'Steps done', value: stats.stepsDone, format: (n: number) => `${Math.round(n)} / ${stats.steps.length}` },
          plan.moneyPerDay > 0
            ? { label: 'Money back', value: stats.moneyBack, format: (n: number) => formatMoneyBack(n, plan.currency) }
            : { label: 'Next milestone', value: stats.nextMilestone ?? QUIT_LENGTH_DAYS, format: (n: number) => `Day ${Math.round(n)}` },
          { label: 'Longest run', value: stats.bestRun, format: (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'day' : 'days'}` },
          { label: 'Urges beaten', value: urgesBeaten, format: (n: number) => String(Math.round(n)) },
        ].map((item) => (
          <div key={item.label} className="calm-card rounded-2xl px-4 py-3 flex flex-col-reverse justify-end">
            <dt className="text-[12px] text-[var(--ink-muted)] mt-0.5">{item.label}</dt>
            <dd className="font-display text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)] tabular-nums">
              <CountUp value={item.value} format={item.format} />
            </dd>
          </div>
        ))}
      </dl>

      {/* BELOW-STAGE COMPACT TABBED PANELS */}
      <section aria-label="Roadmap details" className="space-y-4">
        <div
          role="tablist"
          aria-label="Roadmap sections"
          className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl bg-[var(--inset-well)] border border-[var(--border)]"
        >
          {(
            [
              { id: 'chapters', label: `Stages & ${stats.steps.length} steps` },
              { id: 'guide', label: 'What to expect & excuses' },
              { id: 'support', label: 'Helplines & plans' },
            ] as const
          ).map((tab) => {
            const active = activeDrawerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveDrawerTab(tab.id)}
                className={`min-h-[40px] px-4 rounded-xl text-[13.5px] font-semibold transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-solid)] text-[var(--ink)] shadow-sm border border-[var(--border)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STAGES & ALL 24 STEPS (synced with LampRoad above; locked steps can be peeked) */}
        {activeDrawerTab === 'chapters' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by stage">
              <button
                type="button"
                onClick={() => handleStageSelect('all')}
                className={`min-h-[38px] px-3.5 rounded-full text-[12.5px] font-semibold border transition-ui cursor-pointer ${
                  stageFilter === 'all'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] border-transparent'
                    : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)]'
                }`}
              >
                All stages
              </button>
              {QUIT_STAGES.map((stage) => {
                const active = stageFilter === stage.id;
                const countDone = stats.steps.filter((s) => s.stage === stage.id && s.status === 'done').length;
                const countTotal = stats.steps.filter((s) => s.stage === stage.id).length;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => handleStageSelect(stage.id)}
                    className={`min-h-[38px] px-3.5 rounded-full text-[12.5px] font-semibold border transition-ui cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] border-transparent'
                        : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span>{stage.name}</span>
                    <span className="text-[11px] opacity-75 tabular-nums">
                      {countDone}/{countTotal}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredSteps.map((step) => {
                const isCurrent = step.id === next?.id;
                const isDone = step.status === 'done';
                const isLocked = step.status === 'locked';
                return (
                  <button
                    key={step.id}
                    type="button"
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') {
                        setHoveredCheckpoint(checkpoints.find((c) => c.id === step.id) ?? null);
                      }
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') setHoveredCheckpoint(null);
                    }}
                    onClick={() => setOpenStep(step)}
                    className={`calm-card rounded-2xl p-4 text-left transition-ui flex flex-col justify-between gap-2.5 card-hover-lift cursor-pointer ${
                      isLocked ? 'opacity-75 hover:opacity-100' : ''
                    } ${isCurrent ? 'ring-2 ring-[var(--amber)] border-transparent' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-muted)] tabular-nums">
                        {step.day === 0 ? 'Prep' : `Day ${step.day}`} · {step.minutes} min
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-amber-300/25 text-[var(--amber)]'
                            : isCurrent
                              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]'
                              : 'bg-[var(--inset-well)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5" strokeWidth={2.6} aria-hidden="true" />
                        ) : isLocked ? (
                          <Lock className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </div>
                    <div>
                      <p className="font-display text-[16px] font-semibold text-[var(--ink)] leading-snug">
                        {step.title}
                      </p>
                      <p className="text-[12.5px] text-[var(--ink-secondary)] mt-1 line-clamp-2">
                        {step.record?.note ? `“${step.record.note}”` : step.why}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: WHAT TO EXPECT & EXCUSES */}
        {activeDrawerTab === 'guide' && (
          <div className="grid lg:grid-cols-2 gap-4">
            <section aria-labelledby="expect-title" className="calm-card rounded-3xl p-5 sm:p-6 space-y-4">
              <h2 id="expect-title" className="text-[19px] font-semibold text-[var(--ink)]">
                What it can feel like
              </h2>
              <ol className="space-y-4">
                {['First week', 'First month', 'After that'].map((label, i) => (
                  <li key={label} className={`space-y-1 ${i === phase ? '' : 'opacity-85'}`}>
                    <p className="text-[14px] font-semibold text-[var(--ink)]">
                      {label}
                      {i === phase && (
                        <span className="ml-2 text-[12px] font-semibold text-[var(--dawn-ink)]">
                          You are here
                        </span>
                      )}
                    </p>
                    <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                      {target.expect[i]}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="excuse-title" className="calm-card rounded-3xl p-5 sm:p-6 space-y-3">
              <h2 id="excuse-title" className="text-[19px] font-semibold text-[var(--ink)]">
                When your head argues back
              </h2>
              <ul className="divide-y divide-[var(--border)]">
                {target.excuses.map(([thought, answer]) => (
                  <li key={thought}>
                    <details className="excuse group">
                      <summary className="min-h-[48px] py-2.5 flex items-center justify-between gap-3 cursor-pointer text-[14.5px] font-medium text-[var(--ink)]">
                        “{thought}”
                        <ChevronDown
                          className="w-4 h-4 shrink-0 text-[var(--ink-muted)] transition-transform group-open:rotate-180"
                          aria-hidden="true"
                        />
                      </summary>
                      <p className="pb-3 text-[14px] leading-relaxed text-[var(--ink-secondary)]">
                        {answer}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {/* TAB 3: SUPPORT & PLANS */}
        {activeDrawerTab === 'support' && (
          <div className="space-y-4">
            <section aria-labelledby="help-title" className="calm-card rounded-3xl p-5 sm:p-6 space-y-3 text-[var(--ink)]">
              <h2 id="help-title" className="text-[19px] font-semibold">
                Talk to a person
              </h2>
              <p className="text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
                {target.care ? `${target.care.text} ` : ''}
                This roadmap is self-help, not medical care. If you are in danger, call your local emergency number.
              </p>
              <HelpLines />
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNewPlan(null)}
                className="min-h-[46px] px-5 rounded-2xl calm-btn-secondary text-[14.5px] font-semibold cursor-pointer"
              >
                Quit something else
              </button>
            </div>

            {past.length > 0 && <PastRoads past={past} onResume={actions.resume} />}
          </div>
        )}
      </section>

      {openStep && (
        <StepSheet
          key={openStep.id}
          step={stats.steps.find((s) => s.id === openStep.id) ?? openStep}
          plan={plan}
          onComplete={actions.completeStep}
          onStartWave={onPractice}
          onGoToFocus={onGoToFocus}
          onClose={() => setOpenStep(null)}
        />
      )}
      {editing && (
        <EditPlanDialog
          plan={plan}
          onSave={actions.edit}
          onEnd={actions.end}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
});
