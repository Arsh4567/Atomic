import { memo } from 'react';
import { ChevronLeft } from 'lucide-react';
import { getHonorBand, HonorWaterRing } from './HonorWaterRing';

interface HonorScoreViewProps {
  score: number;
  isPreviewing: boolean;
  onBack: () => void;
  onResetPreview: () => void;
}

export const HonorScoreView = memo(function HonorScoreView({
  score,
  isPreviewing,
  onBack,
  onResetPreview,
}: HonorScoreViewProps) {
  const band = getHonorBand(score);

  return (
    <div className="min-h-[100dvh] obsidian-canvas text-[#FAFAFA] flex flex-col animate-subpage-in">
      {/* Focused Sub-Page Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] mobile-bar-surface md:backdrop-blur-md">
        <div className="mx-auto max-w-2xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="w-24 flex justify-start shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-2 -ml-1 rounded-xl flex items-center gap-0.5 text-[14px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#17171C] active:scale-[0.97] transition-ui cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
              Profile
            </button>
          </div>

          <h1 className="text-[15px] font-semibold tracking-tight text-[#FAFAFA] whitespace-nowrap text-center">
            Honor Score
          </h1>

          <div className="w-24 flex justify-end shrink-0">
            {isPreviewing && (
              <button
                type="button"
                onClick={onResetPreview}
                className="min-h-[34px] px-2.5 py-1 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[11px] font-medium text-[#FBBF24] hover:bg-[#F59E0B]/20 active:scale-[0.97] transition-ui cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-xl px-4 sm:px-6 py-7 sm:py-10 flex flex-col justify-between gap-8">
        {/* Centerpiece Gauge + Status */}
        <section className="flex flex-col items-center text-center space-y-5 pt-2">
          <HonorWaterRing score={score} />

          <div className="space-y-2.5">
            <span
              data-testid="honor-status-pill"
              className={`inline-flex items-center px-3.5 py-1 rounded-full border text-[12px] font-semibold leading-none ${band.pillClasses}`}
            >
              {band.label}
            </span>

            <p className="text-[14px] text-[#A1A1AA] max-w-[36ch] leading-relaxed mx-auto">
              {band.description}
            </p>
          </div>
        </section>

        {/* Clean Bottom Context Block */}
        <section className="obsidian-card rounded-2xl p-5 sm:p-6 space-y-5">
          <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
            Your Honor score grows when you stay consistent with your habits. High Honor boosts your rating gains, while missed days without Saves slow them down.
          </p>

          <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            <li className="py-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[#FAFAFA]">Complete at least 1 habit today</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[#10B981]/25 bg-[#10B981]/12 text-[12px] font-semibold text-[#34D399] shrink-0">
                +2
              </span>
            </li>
            <li className="py-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[#FAFAFA]">Miss a day with a Save left</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[#38BDF8]/25 bg-[#38BDF8]/12 text-[12px] font-semibold text-[#7DD3FC] shrink-0">
                0
              </span>
            </li>
            <li className="pt-3 flex items-center justify-between gap-4 text-[13px]">
              <span className="text-[#FAFAFA]">Miss a day with no Saves left</span>
              <span className="num px-2.5 py-0.5 rounded-full border border-[#F43F5E]/25 bg-[#F43F5E]/12 text-[12px] font-semibold text-[#FB7185] shrink-0">
                -5
              </span>
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
});
