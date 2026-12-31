import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Compass, ShieldCheck, Sparkles } from 'lucide-react';
import { COMEBACK_TRACKS, getComebackTrack } from '../../data/comebackTracks';
import { createComebackRoadmap } from '../../engine/comebackRoadmapEngine';
import type { ComebackRoadmapState, ComebackTrackId } from '../../types';

interface WoopOnboardingFlowProps {
  today: string;
  initialRoadmap?: ComebackRoadmapState;
  onComplete: (roadmap: ComebackRoadmapState) => void;
  onCancel?: () => void;
}

const TOTAL_STEPS = 6;

const QUICK_OBSTACLES = [
  'Checking my phone when I feel stuck or tired',
  'Putting off the first 5 minutes until it feels too late',
  'Staying up late and waking up drained',
  'Trying to do too much on day one and burning out',
] as const;

const QUICK_PLANS = [
  'park my phone in another room and start a 25-minute block',
  'stand up, drink water, and do just the first 2-minute step',
  'close every extra tab and open only my main task',
  'switch to my Easy Day floor instead of skipping the whole day',
] as const;

export function WoopOnboardingFlow({
  today,
  initialRoadmap,
  onComplete,
  onCancel,
}: WoopOnboardingFlowProps) {
  const [step, setStep] = useState<number>(1);
  const [trackId, setTrackId] = useState<ComebackTrackId>(
    initialRoadmap?.trackId ?? 'exam_deep_study'
  );
  const selectedTrack = useMemo(() => getComebackTrack(trackId), [trackId]);

  const [title, setTitle] = useState(initialRoadmap?.title ?? '');
  const [wish, setWish] = useState(initialRoadmap?.woop.wish ?? '');
  const [outcome, setOutcome] = useState(initialRoadmap?.woop.outcome ?? '');
  const [innerObstacle, setInnerObstacle] = useState(initialRoadmap?.woop.innerObstacle ?? '');
  const [thenAction, setThenAction] = useState(() => {
    const existing = initialRoadmap?.woop.ifThenPlan ?? '';
    const match = existing.match(/then I\s+(.+)\.?$/i);
    return match ? match[1].replace(/\.$/, '') : '';
  });
  const [capstoneTitle, setCapstoneTitle] = useState(initialRoadmap?.capstoneTitle ?? '');
  const [bedtimeCutoff, setBedtimeCutoff] = useState(initialRoadmap?.bedtimeCutoff ?? '21:30');
  const [startingTier, setStartingTier] = useState(initialRoadmap?.workingTier ?? 1);

  const compiledIfThen = useMemo(() => {
    const obs = innerObstacle.trim() || 'my usual blocker hits';
    const act = thenAction.trim() || QUICK_PLANS[0];
    return `If ${obs}, then I ${act.replace(/\.$/, '')}.`;
  }, [innerObstacle, thenAction]);

  const canAdvance = () => {
    if (step === 2) return wish.trim().length >= 3;
    if (step === 3) return outcome.trim().length >= 3;
    if (step === 4) return innerObstacle.trim().length >= 3;
    if (step === 5) return thenAction.trim().length >= 3;
    return true;
  };

  const handleFinish = () => {
    const finalCapstone = capstoneTitle.trim() || selectedTrack.capstoneExample;
    if (initialRoadmap) {
      onComplete({
        ...initialRoadmap,
        trackId,
        title: title.trim() || selectedTrack.name,
        bedtimeCutoff,
        workingTier: startingTier,
        woop: {
          wish: wish.trim() || initialRoadmap.woop.wish,
          outcome: outcome.trim() || initialRoadmap.woop.outcome,
          innerObstacle: innerObstacle.trim() || initialRoadmap.woop.innerObstacle,
          ifThenPlan: compiledIfThen,
        },
        capstoneTitle: finalCapstone,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const created = createComebackRoadmap({
      trackId,
      title: title.trim() || selectedTrack.name,
      startDate: today,
      bedtimeCutoff,
      workingTier: startingTier,
      woop: {
        wish: wish.trim() || `Stay consistent on ${selectedTrack.name}`,
        outcome: outcome.trim() || 'Feel proud, calm, and in control of my days',
        innerObstacle: innerObstacle.trim() || QUICK_OBSTACLES[0],
        ifThenPlan: compiledIfThen,
      },
      capstoneTitle: finalCapstone,
      capstoneMilestones: selectedTrack.defaultMilestones,
    });
    onComplete(created);
  };

  return (
    <section
      aria-label="90-second comeback plan builder"
      className="calm-card rounded-3xl p-5 sm:p-8 space-y-6 max-w-2xl mx-auto animate-panel-in"
    >
      {/* Top Progress Header */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[var(--amber)]">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            Step {step} of {TOTAL_STEPS} · 90-second plan
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[36px] px-3 rounded-xl text-[12.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
        <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-ui ${
                idx + 1 <= step ? 'bg-[var(--amber)]' : 'bg-[var(--border)]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* STEP 1: Track Picker */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Pick your <span className="type-accent-amber">12-week focus</span>
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Choose one main lane. Keeping your plan focused on 3–4 daily anchors is what makes it stick.
            </p>
          </div>
          <div className="grid gap-2.5">
            {COMEBACK_TRACKS.map((track) => {
              const active = trackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTrackId(track.id);
                    if (!title.trim() || COMEBACK_TRACKS.some((t) => t.name === title)) {
                      setTitle(track.name);
                    }
                  }}
                  className={`min-h-[60px] p-4 rounded-2xl border text-left transition-ui flex items-center justify-between gap-3 cursor-pointer ${
                    active
                      ? 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--ink)]'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[15px] font-semibold">{track.name}</p>
                    <p className="text-[12.5px] text-[var(--ink-secondary)]">{track.tagline}</p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                      active
                        ? 'bg-[var(--amber)] border-transparent text-[var(--ink-on-accent)]'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2: Wish (Main Goal) */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              What is your <span className="type-accent-amber">main goal</span> for the next 12 weeks?
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Keep it real and challenging — something that will genuinely change your year.
            </p>
          </div>
          <label className="block space-y-2">
            <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Your 12-week goal (Wish)
            </span>
            <textarea
              rows={3}
              maxLength={180}
              value={wish}
              onChange={(e) => setWish(e.target.value)}
              placeholder={`e.g. ${selectedTrack.capstoneExample}`}
              className="calm-input w-full rounded-2xl px-4 py-3 text-[15.5px] leading-relaxed"
              autoFocus
            />
          </label>
        </div>
      )}

      {/* STEP 3: Best Outcome */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              What is the <span className="type-accent-sage">best result</span> if you pull this off?
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Picture how your mornings, confidence, and peace of mind will feel 90 days from now.
            </p>
          </div>
          <label className="block space-y-2">
            <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Best outcome
            </span>
            <textarea
              rows={3}
              maxLength={180}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="e.g. Calm before exams, proud of my effort, and sleeping on time every night"
              className="calm-input w-full rounded-2xl px-4 py-3 text-[15.5px] leading-relaxed"
              autoFocus
            />
          </label>
        </div>
      )}

      {/* STEP 4: Inner Obstacle */}
      {step === 4 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              What <span className="type-accent-indigo">inner habit</span> usually gets in your way?
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Be honest about the real moment you tend to drift — naming it now takes away its surprise.
            </p>
          </div>
          <label className="block space-y-2">
            <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Main inner blocker (Obstacle)
            </span>
            <textarea
              rows={2}
              maxLength={180}
              value={innerObstacle}
              onChange={(e) => setInnerObstacle(e.target.value)}
              placeholder="Tap one below or write your own"
              className="calm-input w-full rounded-2xl px-4 py-3 text-[15.5px] leading-relaxed"
              autoFocus
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {QUICK_OBSTACLES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setInnerObstacle(item)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-full text-left text-[12.5px] font-medium bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STEP 5: If-Then Backup Shield */}
      {step === 5 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Build your <span className="type-accent-amber">If–Then backup</span>
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Decide your exact next move right now so you do not have to debate yourself later.
            </p>
          </div>
          <label className="block space-y-2">
            <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              Then I immediately…
            </span>
            <input
              type="text"
              maxLength={180}
              value={thenAction}
              onChange={(e) => setThenAction(e.target.value)}
              placeholder="Tap a move below or write your own"
              className="calm-input w-full min-h-[48px] rounded-2xl px-4 text-[15.5px]"
              autoFocus
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {QUICK_PLANS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setThenAction(item)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-full text-left text-[12.5px] font-medium bg-[var(--inset-well)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                {item}
              </button>
            ))}
          </div>
          {/* Live Compiled If-Then Preview */}
          <div className="rounded-2xl bg-[var(--amber-soft)] border border-[var(--amber-border)] p-4 space-y-1">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Your automatic backup rule
            </p>
            <p className="text-[14.5px] font-medium text-[var(--ink)] leading-relaxed">
              &ldquo;{compiledIfThen}&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* STEP 6: Day-90 Finish Line & Evening Cutoff */}
      {step === 6 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
              Set your <span className="type-accent-sage">90-day finish line</span>
            </h2>
            <p className="text-[14px] text-[var(--ink-secondary)]">
              Pick one clear deliverable and your evening screen cutoff so sleep protects your momentum.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Plan name
              </span>
              <input
                type="text"
                maxLength={80}
                value={title || selectedTrack.name}
                onChange={(e) => setTitle(e.target.value)}
                className="calm-input w-full min-h-[46px] rounded-2xl px-4 text-[15px]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                90-day finish line
              </span>
              <input
                type="text"
                maxLength={140}
                value={capstoneTitle}
                onChange={(e) => setCapstoneTitle(e.target.value)}
                placeholder={selectedTrack.capstoneExample}
                className="calm-input w-full min-h-[46px] rounded-2xl px-4 text-[15px]"
              />
            </label>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Evening wind-down time
                </span>
                <input
                  type="time"
                  value={bedtimeCutoff}
                  onChange={(e) => setBedtimeCutoff(e.target.value || '21:30')}
                  className="calm-input w-full min-h-[46px] rounded-2xl px-4 text-[15px] num"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                  Starting daily focus load
                </span>
                <select
                  value={startingTier}
                  onChange={(e) => setStartingTier(Number(e.target.value))}
                  className="calm-input w-full min-h-[46px] rounded-2xl px-3.5 text-[14.5px]"
                >
                  <option value={0}>Tier 0 · 1 × 25m (Easy start)</option>
                  <option value={1}>Tier 1 · 1 × 45m (Recommended)</option>
                  <option value={2}>Tier 2 · 1 × 60m (Steady hour)</option>
                  <option value={3}>Tier 3 · 2 × 45m (90m total)</option>
                </select>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Footer */}
      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="min-h-[48px] px-4 rounded-2xl calm-btn-secondary text-[14px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
        ) : (
          <div />
        )}

        {step < TOTAL_STEPS ? (
          <button
            type="button"
            disabled={!canAdvance()}
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
            className="min-h-[48px] px-6 rounded-2xl calm-btn-primary text-[14.5px] font-semibold inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Next
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[48px] px-6 rounded-2xl calm-btn-primary text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {initialRoadmap ? 'Save plan updates' : 'Launch 12-week plan'}
          </button>
        )}
      </div>
    </section>
  );
}
