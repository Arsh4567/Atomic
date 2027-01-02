import { memo, useState } from 'react';
import { Check, ChevronDown, Compass, Copy, Eye, Sparkle } from 'lucide-react';
import { AI_MODELS_META } from '../../data/aiModels';
import type { AiModalTarget, AiModelId, AiNavTarget, AssistantMessage } from '../../types';
import { ActionReceiptCard } from './ActionReceiptCard';
import { ModelBadgeIcon } from './ModelBadgeIcon';
import { RoadmapPreviewCard } from './RoadmapPreviewCard';
import { SafeMarkdown } from './SafeMarkdown';

interface AiMessageBubbleProps {
  message: AssistantMessage;
  canUndo: boolean;
  copied: boolean;
  onCopy: (id: string, text: string) => void;
  onUndo: (id: string) => void;
  onOpenTab?: (tab: AiNavTarget) => void;
  onOpenModal?: (target: AiModalTarget) => void;
}

export const AiMessageBubble = memo(function AiMessageBubble({
  message: m,
  canUndo,
  copied,
  onCopy,
  onUndo,
  onOpenTab,
  onOpenModal,
}: AiMessageBubbleProps) {
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const msgModel: AiModelId = m.model ?? 'flamingo';

  if (m.role === 'user') {
    return (
      <div className="flex justify-end ai-msg-in">
        <div
          data-model={msgModel}
          className="ai-user-bubble max-w-[85%] sm:max-w-[74%] rounded-[20px] rounded-br-md px-4 py-2.5 text-[14.5px] leading-[1.55] whitespace-pre-wrap break-words"
        >
          {m.content}
        </div>
      </div>
    );
  }

  const hasReceipts = Boolean(m.actionReceipts && m.actionReceipts.length > 0);
  const legacyBadges = !hasReceipts
    ? (m.actions ?? []).filter((a) => !(m.roadmapPreview && a.kind === 'roadmap'))
    : [];

  return (
    <div className="ai-msg-in space-y-2.5">
      <div className="flex items-center gap-2">
        <ModelBadgeIcon model={msgModel} size="xs" />
        <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
          {AI_MODELS_META[msgModel].label}
        </span>
        {m.source === 'local' && m.latencyMs === 0 && (
          <span className="text-[11px] text-[var(--ink-muted)]">· Instant</span>
        )}
      </div>

      {m.thinkingSummary && (
        <div>
          <button
            type="button"
            onClick={() => setThoughtOpen((v) => !v)}
            aria-expanded={thoughtOpen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-ui cursor-pointer"
          >
            <Sparkle className="w-3 h-3 text-[var(--ai-accent)]" aria-hidden="true" />
            <span>
              {thoughtOpen ? 'Hide thinking' : 'Show thinking'}
              {m.latencyMs && m.latencyMs >= 800 ? ` · ${(m.latencyMs / 1000).toFixed(1)}s` : ''}
            </span>
            <ChevronDown
              className={`w-3 h-3 text-[var(--ink-muted)] transition-transform duration-150 ${
                thoughtOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {thoughtOpen && (
            <div className="mt-2 ml-1 ai-thinking-rail text-[12.5px] leading-relaxed text-[var(--ink-muted)] whitespace-pre-wrap">
              {m.thinkingSummary}
            </div>
          )}
        </div>
      )}

      <SafeMarkdown content={m.content} />

      {hasReceipts && m.actionReceipts && (
        <ActionReceiptCard
          receipts={m.actionReceipts}
          canUndo={canUndo && !m.roadmapPreview}
          onUndo={() => onUndo(m.id)}
          onOpenTab={onOpenTab}
          onOpenModal={onOpenModal}
        />
      )}

      {m.roadmapPreview && (
        <div className="pt-0.5">
          <RoadmapPreviewCard
            preview={m.roadmapPreview}
            canUndo={canUndo}
            onOpenRoadmap={onOpenTab ? () => onOpenTab('sos') : undefined}
            onUndo={() => onUndo(m.id)}
          />
        </div>
      )}

      {legacyBadges.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {legacyBadges.map((act, i) => (
            <span
              key={i}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium border ${
                act.kind === 'deleted' || act.kind === 'skipped'
                  ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                  : act.kind === 'viewed'
                    ? 'bg-[var(--elevated)] border-[var(--border)] text-[var(--ink-secondary)]'
                    : act.kind === 'roadmap'
                      ? 'bg-[var(--slate-soft)] border-[var(--slate-border)] text-[var(--slate)]'
                      : 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--sage-strong)]'
              }`}
            >
              {act.kind === 'viewed' ? (
                <Eye className="w-3 h-3" aria-hidden="true" />
              ) : act.kind === 'roadmap' ? (
                <Compass className="w-3 h-3" aria-hidden="true" />
              ) : act.kind === 'skipped' ? null : (
                <Check className="w-3 h-3" aria-hidden="true" />
              )}
              {act.label}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-[11.5px] text-[var(--ink-muted)]">
        <button
          type="button"
          onClick={() => onCopy(m.id, m.content)}
          aria-label="Copy response"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--elevated)] hover:text-[var(--ink)] transition-ui cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[var(--sage-strong)]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
});
