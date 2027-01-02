import { memo } from 'react';
import { PanelLeft, SquarePen, Trash2 } from 'lucide-react';
import { formatRelativeTime } from '../../services/aiChatStore';
import type { AiChatThread, AiQuotaSnapshot } from '../../types';
import { ModelBadgeIcon } from './ModelBadgeIcon';
import { QuotaPanel } from './QuotaPanel';

interface AiSidebarProps {
  open: boolean;
  threads: AiChatThread[];
  activeThreadId: string | null;
  quota: AiQuotaSnapshot | null;
  isGuest: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelectThread: (thread: AiChatThread) => void;
  onDeleteThread: (threadId: string) => void;
}

export const AiSidebar = memo(function AiSidebar({
  open,
  threads,
  activeThreadId,
  quota,
  isGuest,
  onClose,
  onNewChat,
  onSelectThread,
  onDeleteThread,
}: AiSidebarProps) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-[var(--backdrop-scrim)] backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className="ai-studio-sidebar relative z-40 flex flex-col h-full"
        data-open={open ? 'true' : 'false'}
        aria-label="Chats"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="h-14 px-3 flex items-center justify-between gap-2 shrink-0">
          <span className="px-2 text-[13.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Chats
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse sidebar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-ui cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pb-3 shrink-0">
          <button
            type="button"
            onClick={onNewChat}
            className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--elevated)] text-[13px] font-medium text-[var(--ink)] flex items-center gap-2 transition-ui cursor-pointer"
          >
            <SquarePen className="w-3.5 h-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
            New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ai-scroll px-2 pb-3 space-y-0.5">
          {threads.length === 0 ? (
            <p className="px-3 py-2 text-[12px] text-[var(--ink-muted)]">No chats yet.</p>
          ) : (
            threads.map((t) => {
              const isActive = t.id === activeThreadId;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 transition-ui ${
                    isActive
                      ? 'bg-[var(--ai-accent-soft)] text-[var(--ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectThread(t)}
                    className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <ModelBadgeIcon model={t.model} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium truncate leading-snug">
                        {t.title}
                      </span>
                      <span className="block text-[10.5px] text-[var(--ink-muted)] leading-tight">
                        {formatRelativeTime(t.updatedAt)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThread(t.id)}
                    aria-label={`Delete ${t.title}`}
                    className="w-7 h-7 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center text-[var(--ink-muted)] hover:text-rose-500 transition-ui cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="p-3.5 border-t border-[var(--border-subtle)] shrink-0">
          <QuotaPanel quota={quota} isGuest={isGuest} compact />
        </div>
      </aside>
    </>
  );
});
