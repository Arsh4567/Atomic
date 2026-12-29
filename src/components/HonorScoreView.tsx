import { memo } from 'react';
import { ChevronLeft } from 'lucide-react';
import { getHonorBand, HonorWaterRing } from './HonorWaterRing';

interface HonorScoreViewProps {
  score: number;
  onBack: () => void;
}

export const HonorScoreView = memo(function HonorScoreView({
  score,
  onBack,
}: HonorScoreViewProps) {
  const band = getHonorBand(score);

  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[var(--ink)] flex flex-col animate-subpage-in">
      {/* Focused Sub-Page Header */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--border)] mobile-bar-surface md:backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto max-w-2xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="w-24 flex justify-start shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-2 -ml-1 rounded-xl flex items-center gap-0.5 text-[14px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-[0.97] transition-ui cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
              Profile
            </button>
          </div>

          <h1 className="text-[15px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap text-center">
            Consistency
          </h1>

          <div className="w-24 shrink-0" />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-xl px-4 sm:px-6 py-7 sm:py-10 flex flex-col justify-between gap-8">
        <section className="flex flex-col items-center text-center space-y-5 pt-2">
          <HonorWaterRing score={score} />

          <div className="space-y-2.5">
            <span
              data-testid="honor-status-pill"
              className={`inline-flex items-center px-3.5 py-1 rounded-full border text-[12px] font-semibold leading-none ${band.pillClasses}`}
            >
              {band.label}
            </span>

            <p className="text-[14px] text-[var(--ink-secondary)] max-w-[36ch] leading-relaxed mx-auto">
              {band.description}
            </p>
          </div>
        </section>

        <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-5">
          <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
            This shows how steady you have been lately. Recent days count the most, so one bad day fades quickly. The higher it is, the faster your Elo grows.
          </p>

          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            <li className="py-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[var(--ink)]">A day with your habits done</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[12px] font-semibold text-[var(--sage-strong)] shrink-0">
                Goes up
              </span>
            </li>
            <li className="py-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[var(--ink)]">Time off, or a streak shield used</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[var(--slate-border)] bg-[var(--slate-soft)] text-[12px] font-semibold text-[var(--slate)] shrink-0">
                No change
              </span>
            </li>
            <li className="py-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[var(--ink)]">A slip you logged honestly</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[12px] font-semibold text-[var(--amber)] shrink-0">
                No change
              </span>
            </li>
            <li className="pt-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[var(--ink)]">Skipping a pause or quitting strict focus</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[12px] font-semibold text-[var(--terracotta)] shrink-0">
                −4
              </span>
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
});
