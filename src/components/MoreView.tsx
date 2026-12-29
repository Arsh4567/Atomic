import { memo } from 'react';
import {
  BookOpen,
  ChevronRight,
  LayoutGrid,
  ListChecks,
  Lock,
  Settings,
  Sparkles,
  Timer,
  Trophy,
  User,
  type LucideIcon,
} from 'lucide-react';
import type { AppTab } from './Navigation';

interface MoreViewProps {
  readyMissions: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenInterceptor: () => void;
  onOpenAssistant: () => void;
}

interface Item {
  icon: LucideIcon;
  title: string;
  text: string;
  badge?: string;
  onClick: () => void;
}

/** Everything that is not used daily, in one place, so no feature is hidden behind a URL. */
export const MoreView = memo(function MoreView({
  readyMissions,
  onSelectTab,
  onOpenInterceptor,
  onOpenAssistant,
}: MoreViewProps) {
  const go = (tab: AppTab) => () => onSelectTab(tab);
  const groups: Array<{ title: string; items: Item[] }> = [
    {
      title: 'Your plan',
      items: [
        { icon: ListChecks, title: 'Edit habits', text: 'Add, swap or reorder your daily habits', onClick: go('progress') },
        { icon: LayoutGrid, title: 'Habit systems', text: 'Ready-made sets, or import your own', onClick: go('systems') },
        { icon: Sparkles, title: 'AI coach', text: 'Ask for advice or edit your plan by chat', onClick: onOpenAssistant },
      ],
    },
    {
      title: 'Stay in control',
      items: [
        { icon: Timer, title: 'Pause before an app', text: 'A short wait before you open something tempting', onClick: onOpenInterceptor },
        { icon: Lock, title: 'Rules and rest days', text: 'Limits you cannot loosen for 7 days, and time off', onClick: go('guardrails') },
      ],
    },
    {
      title: 'You',
      items: [
        { icon: BookOpen, title: 'Journal', text: 'Voice and written notes, private to you', onClick: go('voice') },
        {
          icon: Trophy,
          title: 'Missions and shop',
          text: 'Extra goals, coins and streak shields',
          badge: readyMissions > 0 ? `${readyMissions} to claim` : undefined,
          onClick: go('missions'),
        },
        { icon: User, title: 'Profile and friends', text: 'Your stats, look and messages', onClick: go('profile') },
        { icon: Settings, title: 'Settings', text: 'Theme, reminders, account and backups', onClick: go('settings') },
      ],
    },
  ];

  return (
    <div className="space-y-7 animate-panel-in">
      <h1 className="text-[26px] font-bold text-[var(--ink)]">More</h1>
      {groups.map((group) => (
        <section key={group.title} className="space-y-2.5">
          <h2 className="text-[14px] font-semibold text-[var(--ink-secondary)] px-1">{group.title}</h2>
          <ul className="calm-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
            {group.items.map(({ icon: Icon, title, text, badge, onClick }) => (
              <li key={title}>
                <button
                  type="button"
                  onClick={onClick}
                  className="w-full min-h-[64px] px-4 py-3 flex items-center gap-4 text-left cursor-pointer hover:bg-[var(--elevated)] transition-ui"
                >
                  <Icon className="w-5 h-5 text-[var(--ink-secondary)] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-[var(--ink)]">{title}</span>
                    <span className="block text-[13px] text-[var(--ink-muted)]">{text}</span>
                  </span>
                  {badge && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--sage-soft)] text-[12px] font-semibold text-[var(--sage-strong)] whitespace-nowrap">
                      {badge}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
});
