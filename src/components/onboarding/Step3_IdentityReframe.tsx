import { ArrowRight, ChevronLeft } from 'lucide-react';
import { buildIdentityReframe, LIMITING_BELIEF_PRESETS } from '../../services/aiOnboarding';

interface Step3IdentityReframeProps {
  limitingBelief: string;
  identityHypothesis: string;
  onChangeBelief: (belief: string, autoHypothesis: string) => void;
  onChangeHypothesis: (hypothesis: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step3_IdentityReframe({
  limitingBelief,
  identityHypothesis,
  onChangeBelief,
  onChangeHypothesis,
  onBack,
  onNext,
}: Step3IdentityReframeProps) {
  return (
    <section className="space-y-6" aria-labelledby="step3-heading">
      <div className="space-y-2">
        <p className="text-[12px] text-[var(--ink-muted)]">
          Step 3 of 6 <span aria-hidden="true">·</span> Behaviors, not personality
        </p>
        <h1
          id="step3-heading"
          className="text-[26px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] [text-wrap:balance]"
        >
          Turn a rigid label into a 21-day test.
        </h1>
        <p className="text-[14px] sm:text-[15px] leading-relaxed text-[var(--ink-secondary)] max-w-[60ch]">
          Most stuck labels describe a repeated habit loop, not who you are. Pick one below or write your own.
        </p>
      </div>

      {/* Preset beliefs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {LIMITING_BELIEF_PRESETS.map((preset) => {
          const active = limitingBelief.trim().toLowerCase() === preset.belief.toLowerCase();
          return (
            <button
              key={preset.belief}
              type="button"
              aria-pressed={active}
              onClick={() => onChangeBelief(preset.belief, preset.hypothesis)}
              className={`min-h-[48px] px-4 py-3 rounded-xl border text-left text-[13px] sm:text-[14px] transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)] font-medium'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--ink)]'
              }`}
            >
              “{preset.belief}”
            </button>
          );
        })}
      </div>

      {/* Custom belief input + editable hypothesis */}
      <div className="calm-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="custom-belief" className="block text-[12px] font-medium text-[var(--ink-secondary)]">
            Or write the story you catch yourself repeating
          </label>
          <input
            id="custom-belief"
            type="text"
            value={limitingBelief}
            placeholder="e.g., I always lose momentum after 3 days."
            onChange={(e) => {
              const val = e.target.value;
              onChangeBelief(val, buildIdentityReframe(val));
            }}
            className="calm-input w-full min-h-[44px] px-3.5 rounded-xl text-[14px]"
          />
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <label htmlFor="reframed-hypothesis" className="block text-[12px] font-medium text-[var(--sage-strong)]">
            Your 21-day behavioral hypothesis (editable)
          </label>
          <textarea
            id="reframed-hypothesis"
            rows={3}
            value={identityHypothesis}
            onChange={(e) => onChangeHypothesis(e.target.value)}
            className="calm-input w-full p-3.5 rounded-xl text-[14px] leading-relaxed resize-none"
          />
          <p className="text-[12px] text-[var(--ink-muted)]">
            Stored strictly on your device. No guilt prompts or personality labels.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="calm-btn-secondary min-h-[48px] px-4 rounded-xl text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <button
          type="button"
          onClick={onNext}
          className="calm-btn-primary min-h-[48px] px-6 rounded-xl text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Build my 6-habit pack</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
