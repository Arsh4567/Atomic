import { memo, useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CalendarCheck,
  Check,
  Compass,
  Coffee,
  Mic,
  Moon,
  PencilLine,
  Plus,
  Shield,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { DAILY_DEEP_CAP_MINUTES, DEEP_BLOCK_LADDER } from '../../data/comebackTracks';
import {
  computeWeekAdherencePct,
  estimateAutomaticity,
  evaluateSundayCalibration,
  getEffectiveTier,
  getRoadmapPosition,
  getVisibleAnchors,
  isCircadianGuardrailActive,
  toggleRoadmapAnchor,
} from '../../engine/comebackRoadmapEngine';
import type { ComebackRoadmapState } from '../../types';
import { WoopOnboardingFlow } from './WoopOnboardingFlow';

interface ComebackRoadmapViewProps {
  roadmap?: ComebackRoadmapState;
  today: string;
  todayDeepMinutes?: number;
  simulatedHour?: number | null;
  initialTomorrowStep?: string;
  onSaveTomorrowStep?: (text: string) => void;
  onSaveRoadmap: (next: ComebackRoadmapState) => void;
  onStartFocusWithTarget: (minutes: number, label: string) => void;
  onOpenNeuron: () => void;
  onOpenFocus: () => void;
  onOpenManifestation: () => void;
}

const FRICTION_REASONS = [
  'Too much planned',
  'Phone / distraction',
  'Poor sleep',
  'Unclear first step',
  'Low energy',
] as const;

const FRICTION_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Easy',
  2: 'Smooth',
  3: 'Moderate',
  4: 'Heavy',
  5: 'Very hard',
};

export const ComebackRoadmapView = memo(function ComebackRoadmapView({
  roadmap,
  today,
  todayDeepMinutes = 0,
  simulatedHour = null,
  initialTomorrowStep = '',
  onSaveTomorrowStep,
  onSaveRoadmap,
  onStartFocusWithTarget,
  onOpenNeuron,
  onOpenFocus,
  onOpenManifestation,
}: ComebackRoadmapViewProps) {
  const [building, setBuilding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [eveningOverride, setEveningOverride] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [selectedFrictionReason, setSelectedFrictionReason] = useState<string>('');
  const [newMilestoneText, setNewMilestoneText] = useState('');
  const [localTomorrowStep, setLocalTomorrowStep] = useState(initialTomorrowStep);
  const tomorrowStep = onSaveTomorrowStep ? initialTomorrowStep : localTomorrowStep;

  const nowMinutes = useMemo(() => {
    if (typeof simulatedHour === 'number' && Number.isFinite(simulatedHour)) {
      return simulatedHour * 60;
    }
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }, [simulatedHour]);

  // Empty state: Midnight Lantern Hero + Quick CTAs
  if (!roadmap || building) {
    if (building) {
      return (
        <div className="py-2 sm:py-4">
          <WoopOnboardingFlow
            today={today}
            onComplete={(created) => {
              onSaveRoadmap(created);
              setBuilding(false);
            }}
            onCancel={() => setBuilding(false)}
          />
        </div>
      );
    }

    return (
      <div className="space-y-6 animate-panel-in py-2 sm:py-6">
        <section className="calm-card relative overflow-hidden rounded-3xl p-6 sm:p-10 space-y-6">
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 70% 55% at 88% 12%, var(--amber-soft) 0%, transparent 62%), radial-gradient(ellipse 55% 45% at 10% 95%, var(--urge-soft) 0%, transparent 60%)',
            }}
          />
          <div className="relative z-10 max-w-xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              12-Week Comeback System
            </span>
            <h1 className="font-display text-[32px] sm:text-[46px] font-bold leading-[1.06] tracking-[-0.036em] text-[var(--ink)]">
              Build a calm <span className="type-accent-amber">12-week plan</span> that actually{' '}
              <span className="type-accent-sage">sticks</span>.
            </h1>
            <p className="text-[15px] sm:text-[16px] leading-relaxed text-[var(--ink-secondary)]">
              3 to 4 daily anchors, step-by-step focus blocks with built-in recovery weeks, and an automatic{' '}
              <strong className="type-accent-indigo">If–Then backup</strong> for rough days — built in 90 seconds with zero guilt.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setBuilding(true)}
                className="calm-btn-primary min-h-[48px] px-6 rounded-2xl text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Build my 12-week plan
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenNeuron}
                className="calm-btn-secondary min-h-[48px] px-5 rounded-2xl text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Brain className="w-4 h-4" aria-hidden="true" />
                Open Neuron
              </button>
            </div>
          </div>
        </section>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={onOpenFocus}
            className="calm-card card-hover-lift rounded-2xl p-5 text-left flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                Deep work
              </p>
              <p className="text-[16px] font-semibold text-[var(--ink)]">Focus Chamber</p>
              <p className="text-[13px] text-[var(--ink-secondary)]">
                Lock into calm, distraction-free focus blocks.
              </p>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--ink)]">
              <Timer className="w-5 h-5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenManifestation}
            className="calm-card card-hover-lift rounded-2xl p-5 text-left flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                Past self
              </p>
              <p className="text-[16px] font-semibold text-[var(--ink)]">Manifestation</p>
              <p className="text-[13px] text-[var(--ink-secondary)]">
                Record &ldquo;Me on day one&rdquo; and write a letter for tough moments.
              </p>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--ink)]">
              <Mic className="w-5 h-5" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (editing) {
    return (
      <div className="py-2 sm:py-4">
        <WoopOnboardingFlow
          today={today}
          initialRoadmap={roadmap}
          onComplete={(updated) => {
            onSaveRoadmap(updated);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  const pos = getRoadmapPosition(roadmap, today);
  const activeTier = getEffectiveTier(roadmap, today);
  const visibleAnchors = getVisibleAnchors(roadmap, today);
  const todayAnchors = roadmap.dailyAnchors[today] ?? {};
  const deepMinsToday = Math.max(todayDeepMinutes, roadmap.deepMinutesByDate[today] ?? 0);
  const capPct = Math.min(100, Math.round((deepMinsToday / DAILY_DEEP_CAP_MINUTES) * 100));
  const isPlannedRestToday = roadmap.plannedRestDates.includes(today);
  const autoStats = estimateAutomaticity(roadmap, today);
  const weekAdherence = computeWeekAdherencePct(roadmap, today);
  const eveningGuardActive =
    isCircadianGuardrailActive(nowMinutes, roadmap.bedtimeCutoff) && !eveningOverride;

  const latestFrictionScore =
    roadmap.frictionRatings.length > 0
      ? roadmap.frictionRatings[roadmap.frictionRatings.length - 1].score
      : null;

  const handleToggleAnchor = (anchorId: string) => {
    onSaveRoadmap(toggleRoadmapAnchor(roadmap, today, anchorId));
  };

  const handleToggleChaosFloor = () => {
    onSaveRoadmap({
      ...roadmap,
      chaosFloorActive: !roadmap.chaosFloorActive,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleTogglePlannedRest = () => {
    const exists = roadmap.plannedRestDates.includes(today);
    const nextDates = exists
      ? roadmap.plannedRestDates.filter((d) => d !== today)
      : [...roadmap.plannedRestDates, today].sort();
    onSaveRoadmap({
      ...roadmap,
      plannedRestDates: nextDates,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRateFriction = (score: 1 | 2 | 3 | 4 | 5) => {
    const filtered = roadmap.frictionRatings.filter((r) => r.week !== pos.weekNumber);
    onSaveRoadmap({
      ...roadmap,
      frictionRatings: [...filtered, { week: pos.weekNumber, score, date: today }].slice(-24),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleMilestone = (id: string) => {
    onSaveRoadmap({
      ...roadmap,
      capstoneMilestones: roadmap.capstoneMilestones.map((m) =>
        m.id === id ? { ...m, done: !m.done } : m
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newMilestoneText.trim();
    if (!label || roadmap.capstoneMilestones.length >= 5) return;
    onSaveRoadmap({
      ...roadmap,
      capstoneMilestones: [
        ...roadmap.capstoneMilestones,
        { id: `ms_${Date.now().toString(36)}`, label: label.slice(0, 120), done: false },
      ],
      updatedAt: new Date().toISOString(),
    });
    setNewMilestoneText('');
  };

  const handleRunSundayCalibration = () => {
    const { state: next } = evaluateSundayCalibration(
      roadmap,
      weekAdherence,
      weekAdherence < 60 ? selectedFrictionReason : undefined,
      today
    );
    onSaveRoadmap(next);
    setCalibrationOpen(false);
    setSelectedFrictionReason('');
  };

  const calibrationRecommendation =
    weekAdherence >= 85
      ? pos.isDeloadWeek
        ? 'Great recovery week — your +1 tier upgrade is banked for next week.'
        : `Ready to step up to Tier ${Math.min(7, roadmap.workingTier + 1)} (${DEEP_BLOCK_LADDER[Math.min(7, roadmap.workingTier + 1)].label}).`
      : weekAdherence >= 60
        ? `Hold steady at Tier ${roadmap.workingTier} (${DEEP_BLOCK_LADDER[roadmap.workingTier].label}) and let the rhythm lock in.`
        : `Step down gently to Tier ${Math.max(0, roadmap.workingTier - 1)} (${DEEP_BLOCK_LADDER[Math.max(0, roadmap.workingTier - 1)].label}) and remove the main blocker.`;

  // SVG coordinates for the 84-day automaticity curve (median 59-66 day mark highlighted)
  const curveDotX = 16 + (Math.min(84, autoStats.daysPracticed) / 84) * 268;
  const curveDotY = 76 - (autoStats.pct / 100) * 60;

  return (
    <div className="space-y-5 animate-panel-in pb-6">
      {/* TOP HUD */}
      <header className="calm-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-[0.06em] bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)]">
                Phase {pos.phase} · {pos.phaseName}
              </span>
              <span className="num text-[12px] font-semibold text-[var(--ink-secondary)]">
                Week {pos.weekNumber} / 12 · Day {pos.dayNumber} / 84
              </span>
              {pos.isDeloadWeek && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)]">
                  Recovery Week (-2 tiers)
                </span>
              )}
              {roadmap.reentryFloorDaysLeft > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--urge-soft)] border border-[var(--urge-border)] text-[var(--urge)]">
                  Easy Restart ({roadmap.reentryFloorDaysLeft}d left)
                </span>
              )}
            </div>
            <h1 className="font-display text-[26px] sm:text-[34px] font-bold tracking-[-0.032em] text-[var(--ink)] leading-tight">
              {roadmap.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit WOOP plan or switch track"
            className="min-h-[44px] px-3.5 rounded-xl calm-btn-secondary text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <PencilLine className="w-4 h-4" aria-hidden="true" />
            Edit Plan
          </button>
        </div>

        {/* Quick Mode Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={roadmap.chaosFloorActive}
            onClick={handleToggleChaosFloor}
            className={`min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-ui cursor-pointer ${
              roadmap.chaosFloorActive
                ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)]'
                : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            Easy Day Floor {roadmap.chaosFloorActive ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            aria-pressed={isPlannedRestToday}
            onClick={handleTogglePlannedRest}
            className={`min-h-[44px] px-3.5 rounded-xl border text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-ui cursor-pointer ${
              isPlannedRestToday
                ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
                : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
            {isPlannedRestToday ? 'Planned Rest Today' : 'Mark Rest Day'}
          </button>

          <button
            type="button"
            onClick={() => setCalibrationOpen((v) => !v)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] text-[12.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
            Sunday Check-In
          </button>
        </div>

        {/* Active WOOP If-Then Reminder */}
        {roadmap.woop.ifThenPlan && (
          <div className="rounded-2xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-4 py-2.5 text-[13px] text-[var(--ink-secondary)]">
            <span className="font-semibold text-[var(--amber)] mr-1.5">Backup rule:</span>
            {roadmap.woop.ifThenPlan}
          </div>
        )}
      </header>

      {/* EVENING WIND-DOWN MODE (Circadian Guardrail) */}
      {eveningGuardActive ? (
        <section
          role="region"
          aria-label="Evening wind-down mode"
          className="calm-card rounded-3xl p-5 sm:p-7 space-y-5 border-[var(--urge-border)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[var(--urge)] inline-flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                Evening Wind-Down · Cutoff {roadmap.bedtimeCutoff}
              </p>
              <h2 className="font-display text-[22px] sm:text-[26px] font-bold text-[var(--ink)]">
                Protect tomorrow’s energy tonight
              </h2>
              <p className="text-[13.5px] text-[var(--ink-secondary)]">
                Heavy planning is tucked away for the night. Finish your quick shutdown and let your brain rest.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEveningOverride(true)}
              className="min-h-[40px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer shrink-0"
            >
              Override for tonight
            </button>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={Boolean(todayAnchors.circadian_shutdown)}
              onClick={() => handleToggleAnchor('circadian_shutdown')}
              className={`w-full min-h-[52px] px-4 py-3 rounded-2xl border text-left flex items-center gap-3 transition-ui cursor-pointer ${
                todayAnchors.circadian_shutdown
                  ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                  : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink)]'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 ${
                  todayAnchors.circadian_shutdown
                    ? 'bg-[var(--sage)] border-transparent text-[var(--ink-on-accent)]'
                    : 'border-[var(--border-strong)]'
                }`}
              >
                {todayAnchors.circadian_shutdown && <Check className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" />}
              </span>
              <div>
                <p className="text-[14.5px] font-semibold">Park phone outside bed &amp; dim screens</p>
                <p className="text-[12.5px] text-[var(--ink-muted)]">
                  Removes late-night visual cues and protects deep sleep.
                </p>
              </div>
            </button>

            <div className="rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] p-4 space-y-2">
              <label htmlFor="tomorrow-first-step" className="block text-[13px] font-semibold text-[var(--ink)]">
                Tomorrow’s first 2-minute step
              </label>
              <input
                id="tomorrow-first-step"
                type="text"
                value={tomorrowStep}
                onChange={(e) => {
                  if (onSaveTomorrowStep) onSaveTomorrowStep(e.target.value);
                  else setLocalTomorrowStep(e.target.value);
                }}
                placeholder="e.g. Open chapter 4 and solve 2 warm-up problems"
                className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[14px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenNeuron}
              className="calm-btn-primary min-h-[46px] px-5 rounded-2xl text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Brain className="w-4 h-4" aria-hidden="true" />
              Autopilot Breaker (Open Neuron)
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* SUNDAY 10-MIN CHECK-IN DRAWER */}
          {calibrationOpen && (
            <section
              aria-label="Sunday 10-minute check-in"
              className="calm-card rounded-3xl p-5 sm:p-6 space-y-4 border-[var(--amber-border)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[var(--amber)]">
                    Sunday 10-Min Check-In · Week {pos.weekNumber}
                  </p>
                  <h2 className="text-[18px] font-bold text-[var(--ink)] mt-0.5">
                    7-day follow-through: <span className="num text-[var(--amber)]">{weekAdherence}%</span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCalibrationOpen(false)}
                  aria-label="Close check-in"
                  className="w-9 h-9 rounded-xl bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-[14px] text-[var(--ink-secondary)] leading-relaxed">
                {calibrationRecommendation}
              </p>

              {weekAdherence < 60 && (
                <div className="space-y-2">
                  <p className="text-[12.5px] font-semibold text-[var(--ink)]">
                    What got in the way most this week? (2-tap check)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {FRICTION_REASONS.map((reason) => {
                      const active = selectedFrictionReason === reason;
                      return (
                        <button
                          key={reason}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedFrictionReason(active ? '' : reason)}
                          className={`min-h-[40px] px-3.5 rounded-full text-[12.5px] font-medium border transition-ui cursor-pointer ${
                            active
                              ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)] font-semibold'
                              : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {reason}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleRunSundayCalibration}
                className="calm-btn-primary min-h-[46px] px-5 rounded-2xl text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                Apply next week’s focus load
              </button>
            </section>
          )}

          {/* 3-4 DAILY ANCHORS CARD + ACTIVE FOCUS TIER */}
          <section className="calm-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-bold text-[var(--ink)]">Today’s Daily Anchors</h2>
                <p className="text-[12.5px] text-[var(--ink-muted)]">
                  Active Focus Tier: <strong className="text-[var(--ink)]">{activeTier.label}</strong> ({activeTier.totalMinutes}m · {activeTier.note})
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartFocusWithTarget(activeTier.blocks[0] ?? 45, roadmap.title)}
                className="min-h-[44px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Timer className="w-4 h-4" aria-hidden="true" />
                Start {activeTier.blocks[0] ?? 45}m in Focus
              </button>
            </div>

            <div className="space-y-2">
              {visibleAnchors.map((anchor) => {
                const checked = Boolean(todayAnchors[anchor.id]);
                const desc =
                  anchor.id === 'deep_output'
                    ? `Target today: ${activeTier.label} (${activeTier.totalMinutes} min total).`
                    : anchor.shortDesc;
                return (
                  <button
                    key={anchor.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => handleToggleAnchor(anchor.id)}
                    className={`w-full min-h-[56px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-ui cursor-pointer ${
                      checked
                        ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                        : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[var(--sage)] border-transparent text-[var(--ink-on-accent)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {checked && <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-[14.5px] font-semibold ${checked ? 'line-through opacity-80' : ''}`}>
                          {anchor.label}
                        </p>
                        <p className="text-[12.5px] text-[var(--ink-secondary)] truncate sm:whitespace-normal">
                          {desc}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Daily 240m Cap Bar */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-secondary)] font-medium">Today’s deep focus vs. 4h healthy ceiling</span>
                <span className="num font-semibold text-[var(--ink)]">
                  {deepMinsToday} / {DAILY_DEEP_CAP_MINUTES}m
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--inset-well)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${capPct}%`,
                    background: capPct >= 90 ? 'var(--terracotta)' : 'var(--amber)',
                  }}
                />
              </div>
            </div>
          </section>

          {/* HABIT-LOCK CURVE (AUTOMATICITY) + 90-DAY FINISH LINE */}
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Automaticity Curve Meter */}
            <section className="calm-card rounded-3xl p-5 space-y-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                    Habit-Lock Progress
                  </p>
                  <h2 className="text-[16.5px] font-bold text-[var(--ink)] mt-0.5">
                    {autoStats.stageLabel} · <span className="num text-[var(--amber)]">{autoStats.pct}%</span>
                  </h2>
                </div>
                <span className="num text-[12px] text-[var(--ink-muted)] shrink-0">
                  {autoStats.daysPracticed} active {autoStats.daysPracticed === 1 ? 'day' : 'days'}
                </span>
              </div>

              {/* Clean Inline SVG Curve with Day 66 Median Marker */}
              <svg
                viewBox="0 0 300 94"
                className="w-full h-24 overflow-visible"
                role="img"
                aria-label={`Habit automaticity curve at ${autoStats.pct} percent after ${autoStats.daysPracticed} active days. Typical habits settle around day 59 to 66.`}
              >
                <line x1="16" y1="76" x2="284" y2="76" stroke="var(--border-strong)" strokeWidth="1" />
                {/* 66-day median vertical marker (66/84 * 268 + 16 = 226.6) */}
                <line
                  x1="227"
                  y1="14"
                  x2="227"
                  y2="76"
                  stroke="var(--sage)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
                <text x="227" y="10" textAnchor="middle" fill="var(--sage-strong)" fontSize="9.5" fontWeight="600">
                  Day 66 median
                </text>
                {/* Asymptotic curve */}
                <path
                  d="M 16 76 C 75 45, 145 22, 284 16"
                  fill="none"
                  stroke="var(--amber)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  opacity="0.45"
                />
                {/* Current position dot */}
                <circle cx={curveDotX} cy={curveDotY} r="5.5" fill="var(--amber)" stroke="var(--surface)" strokeWidth="2" />
                <text x="16" y="90" fill="var(--ink-muted)" fontSize="9.5">Day 1</text>
                <text x="284" y="90" textAnchor="end" fill="var(--ink-muted)" fontSize="9.5">Day 84</text>
              </svg>

              <p className="text-[12px] text-[var(--ink-muted)] leading-relaxed">
                {autoStats.medianNote}
              </p>

              {/* 1-Tap Weekly Start-Difficulty Rating (1-5) */}
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <p className="text-[12.5px] font-semibold text-[var(--ink)]">
                  How hard was it to start today? (1 = easy, 5 = heavy)
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {([1, 2, 3, 4, 5] as const).map((score) => {
                    const active = latestFrictionScore === score;
                    return (
                      <button
                        key={score}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleRateFriction(score)}
                        className={`min-h-[44px] rounded-xl border text-[12px] font-semibold flex flex-col items-center justify-center transition-ui cursor-pointer ${
                          active
                            ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)]'
                            : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <span className="num text-[14px] leading-none">{score}</span>
                        <span className="text-[9.5px] opacity-80 mt-0.5">{FRICTION_LABELS[score]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 90-Day Finish Line (Capstone) */}
            <section className="calm-card rounded-3xl p-5 space-y-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--sage-strong)]">
                  90-Day Finish Line
                </p>
                <h2 className="text-[16.5px] font-bold text-[var(--ink)] mt-0.5 leading-snug">
                  {roadmap.capstoneTitle}
                </h2>
              </div>

              <div className="space-y-2">
                {roadmap.capstoneMilestones.map((ms) => (
                  <button
                    key={ms.id}
                    type="button"
                    role="checkbox"
                    aria-checked={ms.done}
                    onClick={() => handleToggleMilestone(ms.id)}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-ui cursor-pointer ${
                      ms.done
                        ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                        : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                        ms.done
                          ? 'bg-[var(--sage)] border-transparent text-[var(--ink-on-accent)]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {ms.done && <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />}
                    </span>
                    <span className={`text-[13.5px] leading-snug ${ms.done ? 'line-through opacity-80' : ''}`}>
                      {ms.label}
                    </span>
                  </button>
                ))}
              </div>

              {roadmap.capstoneMilestones.length < 5 && (
                <form onSubmit={handleAddMilestone} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={120}
                    value={newMilestoneText}
                    onChange={(e) => setNewMilestoneText(e.target.value)}
                    placeholder="Add a milestone..."
                    aria-label="Add a 90-day finish line milestone"
                    className="calm-input flex-1 min-h-[44px] rounded-xl px-3.5 text-[13.5px]"
                  />
                  <button
                    type="submit"
                    aria-label="Add milestone"
                    className="min-h-[44px] px-3.5 rounded-xl calm-btn-secondary inline-flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
});
