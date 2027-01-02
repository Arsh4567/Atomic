import { memo } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Info,
  Moon,
  NotebookPen,
  Settings,
  ShieldAlert,
  Timer,
  Undo2,
  Waves,
} from 'lucide-react';
import type { AiActionReceipt, AiModalTarget, AiNavTarget } from '../../types';

interface ActionReceiptCardProps {
  receipts: AiActionReceipt[];
  canUndo: boolean;
  onUndo?: () => void;
  onOpenTab?: (tab: AiNavTarget) => void;
  onOpenModal?: (target: AiModalTarget) => void;
}

function receiptIcon(kind: AiActionReceipt['kind']) {
  switch (kind) {
    case 'focus':
      return <Timer className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />;
    case 'modal':
      return <Waves className="w-3.5 h-3.5 text-[var(--urge)]" aria-hidden="true" />;
    case 'theme':
      return <Moon className="w-3.5 h-3.5 text-[var(--slate)]" aria-hidden="true" />;
    case 'settings':
      return <Settings className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />;
    case 'roadmap':
      return <Compass className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />;
    case 'note':
      return <NotebookPen className="w-3.5 h-3.5 text-[var(--slate)]" aria-hidden="true" />;
    case 'anchor':
    case 'clean':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[var(--sage-strong)]" aria-hidden="true" />;
    case 'skipped':
      return <ShieldAlert className="w-3.5 h-3.5 text-[var(--terracotta)]" aria-hidden="true" />;
    case 'navigate':
      return <ArrowUpRight className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />;
    default:
      return <Info className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />;
  }
}

export const ActionReceiptCard = memo(function ActionReceiptCard({
  receipts,
  canUndo,
  onUndo,
  onOpenTab,
  onOpenModal,
}: ActionReceiptCardProps) {
  if (receipts.length === 0) return null;

  return (
    <div
      data-testid="ai-action-receipts"
      className="rounded-2xl border border-[var(--border)] bg-[var(--ai-glass-strong)] divide-y divide-[var(--border-subtle)] overflow-hidden"
    >
      {receipts.map((rc) => {
        const hasJump = Boolean((rc.openTab && onOpenTab) || (rc.openModal && onOpenModal));
        return (
          <div
            key={rc.id}
            className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 shrink-0">{receiptIcon(rc.kind)}</span>
              <div className="min-w-0">
                <p
                  className={`text-[12.5px] font-medium leading-snug ${
                    rc.kind === 'skipped' ? 'text-[var(--terracotta)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {rc.label}
                </p>
                {rc.detail && (
                  <p className="text-[11.5px] text-[var(--ink-muted)] truncate leading-tight mt-0.5">
                    {rc.detail}
                  </p>
                )}
              </div>
            </div>

            {hasJump && (
              <button
                type="button"
                onClick={() => {
                  if (rc.openModal && onOpenModal) onOpenModal(rc.openModal);
                  else if (rc.openTab && onOpenTab) onOpenTab(rc.openTab);
                }}
                className="min-h-[30px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-ui"
              >
                Open
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}

      {canUndo && onUndo && (
        <div className="px-3.5 py-2 bg-[var(--inset-well)] flex items-center justify-end">
          <button
            type="button"
            onClick={onUndo}
            className="min-h-[28px] px-2.5 rounded-lg text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface)] inline-flex items-center gap-1 cursor-pointer transition-ui"
          >
            <Undo2 className="w-3 h-3" aria-hidden="true" />
            Undo
          </button>
        </div>
      )}
    </div>
  );
});
