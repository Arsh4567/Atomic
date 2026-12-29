import { memo, useState } from 'react';
import { ArrowRight, ChevronDown, PencilLine, Share2, Waves } from 'lucide-react';
import { QUIT_LENGTH_DAYS } from '../../data/quitRoadmap';
import { getQuitTarget } from '../../data/quitTargets';
import {
  formatMoneyBack,
  formatTimeBack,
  quitPlanName,
  type QuitStepView,
} from '../../engine/quitEngine';
import type { QuitControls } from '../../hooks/useQuitPlan';
import type { QuitTargetId } from '../../types';
import { CountUp } from '../ui/CountUp';
import { ScrollReveal } from '../ui/ScrollReveal';
import { DayAnswer } from './DayAnswer';
import { EditPlanDialog } from './EditPlanDialog';
import { HelpLines } from './HelpLines';
import { NightRoad } from './NightRoad';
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
}

/** The heart of the app: where you are, what to do next, and the whole road. */
export const RoadmapView = memo(function RoadmapView({
  quit,
  today,
  onUrge,
  onPractice,
  onNewPlan,
  onGoToFocus,
}: RoadmapViewProps) {
  const { plan, stats, actions, urgesBeaten, past } = quit;
  const [openStep, setOpenStep] = useState<QuitStepView | null>(null);
  const [editing, setEditing] = useState(false);

  if (!plan || !stats) return <QuitEmpty past={past} onPick={onNewPlan} onResume={actions.resume} />;
  const target = getQuitTarget(plan.targetId);
  const next = stats.nextStep;
  const phase = stats.currentDay <= 7 ? 0 : stats.currentDay <= 30 ? 1 : 2;

  return (
    <div className="space-y-9 pb-4">
      <QuitSky stats={stats} horizon={0.4} className="quit-sky-hero">
        <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-[15px] font-medium">Quitting {quitPlanName(plan)}</h1>
              <p className="mt-1">
                <CountUp value={stats.cleanTotal} className="sky-number text-[112px] sm:text-[150px]" />
              </p>
              <p className="text-[18px] sm:text-[20px] font-medium">
                {stats.cleanTotal === 1 ? 'clean day' : 'clean days'} of {QUIT_LENGTH_DAYS}
              </p>
              <p className="text-[15px] mt-0.5" data-testid="road-stage">
                {stats.arrived ? 'Morning. You made it.' : stats.stage.name}
              </p>
            </div>
            <div className="flex gap-2">
              {stats.cleanTotal > 0 && (
                <button type="button" onClick={() => void shareProgress(stats.cleanTotal)} aria-label="Share a picture of your progress" className="sky-icon-btn">
                  <Share2 className="w-[18px] h-[18px]" aria-hidden="true" />
                </button>
              )}
              <button type="button" onClick={() => setEditing(true)} aria-label="Edit your road" className="sky-icon-btn">
                <PencilLine className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </div>
          </div>
          <DayAnswer quit={quit} today={today} />
        </div>
      </QuitSky>

      <div className="grid sm:grid-cols-[1fr_auto] gap-3">
        {next ? (
          <button
            type="button"
            onClick={() => setOpenStep(next)}
            data-testid="next-step"
            className="calm-card card-hover-lift rounded-3xl p-5 flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <span className="min-w-0">
              <span className="block text-[13.5px] text-[var(--ink-muted)]">Your next step, {next.minutes} min</span>
              <span className="block font-display text-[21px] font-semibold leading-tight text-[var(--ink)] mt-0.5">{next.title}</span>
            </span>
            <span className="w-11 h-11 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] flex items-center justify-center shrink-0">
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </span>
          </button>
        ) : (
          <div className="calm-card rounded-3xl p-5">
            <p className="font-display text-[21px] font-semibold leading-tight text-[var(--ink)]">
              {stats.upcoming ? 'Nothing new today' : 'You finished every step'}
            </p>
            <p className="text-[14.5px] text-[var(--ink-secondary)] mt-1">
              {stats.upcoming
                ? `"${stats.upcoming.title}" opens on clean day ${stats.upcoming.day}. Today is only about today.`
                : 'Keep your rules, and keep counting for as long as it helps.'}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={onUrge}
          data-testid="urge-now"
          className="urge-btn rounded-3xl min-h-[72px] sm:min-h-0 px-7 text-[16px] font-semibold inline-flex sm:flex-col items-center justify-center gap-2.5 cursor-pointer"
        >
          <Waves className="w-6 h-6" aria-hidden="true" />
          I feel an urge
        </button>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-6">
        {[
          plan.minutesPerDay > 0
            ? { label: 'Time back', value: stats.minutesBack, format: formatTimeBack }
            : { label: 'Steps done', value: stats.stepsDone, format: (n: number) => `${Math.round(n)} of ${stats.steps.length}` },
          plan.moneyPerDay > 0
            ? { label: 'Money back', value: stats.moneyBack, format: (n: number) => formatMoneyBack(n, plan.currency) }
            : { label: 'Next lamp to reach', value: stats.nextMilestone ?? QUIT_LENGTH_DAYS, format: (n: number) => `Day ${Math.round(n)}` },
          { label: 'Longest run', value: stats.bestRun, format: (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'day' : 'days'}` },
          { label: 'Urges beaten', value: urgesBeaten, format: (n: number) => String(Math.round(n)) },
        ].map((item) => (
          <div key={item.label} className="flex flex-col-reverse justify-end">
            <dt className="text-[13.5px] text-[var(--ink-secondary)]">{item.label}</dt>
            <dd className="font-display text-[27px] font-semibold tracking-[-0.02em] text-[var(--ink)] tabular-nums">
              <CountUp value={item.value} format={item.format} />
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="road-title" className="space-y-4">
        <h2 id="road-title" className="text-[26px] font-semibold text-[var(--ink)]">
          The road
        </h2>
        <NightRoad steps={stats.steps} currentId={next?.id ?? null} onOpen={setOpenStep} />
      </section>

      <ScrollReveal>
        <section aria-labelledby="expect-title" className="space-y-4">
          <h2 id="expect-title" className="text-[26px] font-semibold text-[var(--ink)]">
            What it can feel like
          </h2>
          <ol className="space-y-4">
            {['First week', 'First month', 'After that'].map((label, i) => (
              <li key={label} className={`grid sm:grid-cols-[140px_1fr] gap-x-6 gap-y-0.5 ${i === phase ? '' : 'opacity-90'}`}>
                <p className="text-[15px] font-semibold text-[var(--ink)]">
                  {label}
                  {i === phase && <span className="ml-2 text-[13px] font-medium text-[var(--dawn-ink)]">You are here</span>}
                </p>
                <p className="text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">{target.expect[i]}</p>
              </li>
            ))}
          </ol>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section aria-labelledby="excuse-title" className="space-y-3">
          <h2 id="excuse-title" className="text-[26px] font-semibold text-[var(--ink)]">
            When your head argues back
          </h2>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {target.excuses.map(([thought, answer]) => (
              <li key={thought}>
                <details className="excuse group">
                  <summary className="min-h-[56px] py-3 flex items-center justify-between gap-4 cursor-pointer text-[16px] font-medium text-[var(--ink)]">
                    “{thought}”
                    <ChevronDown className="w-5 h-5 shrink-0 text-[var(--ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="pb-4 text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">{answer}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section aria-labelledby="help-title" className="calm-card rounded-3xl p-5 sm:p-7 space-y-3 text-[var(--ink)]">
          <h2 id="help-title" className="text-[22px] font-semibold">
            Talk to a person
          </h2>
          <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)]">
            {target.care ? `${target.care.text} ` : ''}
            This roadmap is self-help, not medical care. If you are in danger, call your local emergency number.
          </p>
          <HelpLines />
        </section>
      </ScrollReveal>

      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onNewPlan(null)}
          className="min-h-[48px] px-5 rounded-2xl calm-btn-secondary text-[15px] font-semibold cursor-pointer"
        >
          Quit something else
        </button>
        {past.length > 0 && <PastRoads past={past} onResume={actions.resume} />}
      </div>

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
      {editing && <EditPlanDialog plan={plan} onSave={actions.edit} onEnd={actions.end} onClose={() => setEditing(false)} />}
    </div>
  );
});
