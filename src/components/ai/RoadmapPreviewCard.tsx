import { AlertTriangle, ArrowRight, Compass, Repeat, Undo2 } from 'lucide-react';
import { formatMoneyBack, formatTimeBack } from '../../engine/quitEngine';
import type { AiRoadmapPreview } from '../../types';

interface RoadmapPreviewCardProps {
  preview: AiRoadmapPreview;
  canUndo: boolean;
  onOpenRoadmap?: () => void;
  onUndo?: () => void;
}

export function RoadmapPreviewCard({
  preview,
  canUndo,
  onOpenRoadmap,
  onUndo,
}: RoadmapPreviewCardProps) {
  const yearlyHours = Math.round((preview.minutesPerDay * 90) / 60);
  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden shadow-[var(--shadow-card)]">
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--inset-well)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[var(--ai-accent-soft)] border border-[var(--ai-accent-border)] text-[var(--ai-accent)] inline-flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
              90-day roadmap created
            </p>
            <p className="text-[14px] font-semibold text-[var(--ink)] truncate">
              Quitting {preview.title}
            </p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--sage-soft)] text-[var(--sage-strong)] border border-[var(--sage-border)] shrink-0">
          Active
        </span>
      </div>

      <div className="p-4 space-y-3 text-[13px]">
        <div>
          <p className="text-[11px] font-semibold text-[var(--ink-muted)] uppercase tracking-[0.04em]">
            Daily rule
          </p>
          <p className="text-[var(--ink)] mt-0.5 leading-snug">{preview.rule}</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
            <p className="text-[11px] font-medium text-[var(--ink-muted)] inline-flex items-center gap-1">
              <Repeat className="w-3 h-3" aria-hidden="true" />
              Healthy swap
            </p>
            <p className="text-[var(--ink)] font-medium mt-0.5">{preview.swap}</p>
          </div>
          <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3 py-2">
            <p className="text-[11px] font-medium text-[var(--ink-muted)]">
              Estimated 90-day reclaim
            </p>
            <p className="text-[var(--ink)] font-medium mt-0.5 num">
              {preview.minutesPerDay > 0 ? formatTimeBack(preview.minutesPerDay * 90) : `${yearlyHours}h`}
              {preview.moneyPerDay > 0
                ? ` · ${formatMoneyBack(preview.moneyPerDay * 90, preview.currency)}`
                : ''}
            </p>
          </div>
        </div>

        {preview.triggers.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {preview.triggers.slice(0, 6).map((t) => (
              <span
                key={t}
                className="px-2.5 py-0.5 rounded-full text-[11px] bg-[var(--elevated)] border border-[var(--border)] text-[var(--ink-secondary)]"
              >
                {t}
              </span>
            ))}
          </div>
        )}

        {preview.careNote && (
          <div className="rounded-xl border border-amber-500/35 bg-[var(--amber-soft)] px-3 py-2.5 flex items-start gap-2 text-[12px] text-[var(--ink)]">
            <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">{preview.careNote.title}</p>
              <p className="text-[var(--ink-secondary)] mt-0.5 leading-snug">{preview.careNote.text}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {onOpenRoadmap && (
            <button
              type="button"
              onClick={onOpenRoadmap}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg-hover)] text-[var(--btn-primary-fg)] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-ui"
            >
              Open Roadmap
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink)] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-ui"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
