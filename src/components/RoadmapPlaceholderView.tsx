import { memo } from 'react';
import { ArrowRight, Brain, Compass, Mic, Timer } from 'lucide-react';

interface RoadmapPlaceholderViewProps {
  onOpenNeuron: () => void;
  onOpenFocus: () => void;
  onOpenManifestation: () => void;
}

/**
 * Clean `/roadmap` canvas after shifting the 90-day night-lamp quit road into `/neuron`.
 * Ready for the new Roadmap logic without inventing placeholder mechanics.
 */
export const RoadmapPlaceholderView = memo(function RoadmapPlaceholderView({
  onOpenNeuron,
  onOpenFocus,
  onOpenManifestation,
}: RoadmapPlaceholderViewProps) {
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
            Roadmap · Rebuild in progress
          </span>
          <h1 className="font-display text-[32px] sm:text-[46px] font-bold leading-[1.06] tracking-[-0.036em] text-[var(--ink)]">
            Your quit-habit roadmap now lives in <span className="type-accent-amber">Neuron</span>.
          </h1>
          <p className="text-[15.5px] sm:text-[16.5px] leading-relaxed text-[var(--ink-secondary)]">
            The <strong className="type-accent-amber">90-day night-lamp road</strong>, daily check-ins, and{' '}
            <strong className="type-accent-indigo">neuroscience reset tools</strong> are now together under{' '}
            <span className="font-semibold text-[var(--ink)]">/neuron</span>. This canvas is ready for your new{' '}
            <strong className="text-[var(--ink)]">2027 Roadmap</strong> logic.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenNeuron}
              className="calm-btn-primary min-h-[48px] px-6 rounded-2xl text-[14.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Brain className="w-4 h-4" aria-hidden="true" />
              Open Neuron
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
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
              Lock into distraction-free sprints with soundscapes.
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
              Record &ldquo;Me on day one&rdquo; and write a letter for urges.
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[var(--inset-well)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--ink)]">
            <Mic className="w-5 h-5" aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  );
});
