import type { ReactNode } from 'react';
import { AppEmoji, type AppEmojiName } from './AppEmoji';

interface PageHeaderProps {
  emoji?: AppEmojiName;
  icon?: ReactNode;
  title: string;
  active?: boolean;
  action?: ReactNode;
}

/**
 * Single unified header template used across every page in EloHabit:
 * [Custom Animated Emoji] + [Short 1–2 word title] + [Compact Right Action/Pill]
 */
export function PageHeader({ emoji, icon, title, active = false, action }: PageHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 px-0.5 pb-1">
      <div className="flex items-center gap-2.5 min-w-0">
        {emoji ? (
          <AppEmoji name={emoji} size={34} active={active} />
        ) : icon ? (
          <span className="w-8 h-8 rounded-xl bg-[var(--elevated)] border border-[var(--border)] flex items-center justify-center shrink-0">
            {icon}
          </span>
        ) : null}
        <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.03em] leading-none text-[var(--ink)] truncate">
          {title}
        </h1>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </header>
  );
}
