import { memo } from 'react';
import { BarChart3, Flame, LayoutGrid, Settings, User } from 'lucide-react';
import { formatEloDisplay } from '../engine/eloEngine';
import { BrandMark, formatShortDate } from './habitVisuals';

export type AppTab = 'today' | 'progress' | 'profile' | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  activeDate: string;
  elo: number;
  streak: number;
  daysElapsed: number;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: { id: AppTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'today', label: 'Today', icon: LayoutGrid },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Navigation = memo(function Navigation({
  activeTab,
  activeDate,
  elo,
  streak,
  daysElapsed,
  onSelectTab,
}: NavigationProps) {
  const eloLabel = formatEloDisplay(elo, daysElapsed);
  const formattedDate = formatShortDate(activeDate);

  return (
    <>
      {/* Desktop Top Navigation Bar (4 segmented pill tabs) */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-white/[0.06] desktop-header-surface md:backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-6 h-14 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandMark size={24} />
            <span className="text-[15px] font-semibold tracking-tight text-[#FAFAFA] whitespace-nowrap">
              EloHabit
            </span>
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 p-1 rounded-full bg-[#111114] border border-white/[0.07]"
          >
            {TABS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                    active
                      ? 'bg-[#1E1E24] text-[#FAFAFA] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <span className="num px-3 py-1 rounded-full border border-white/[0.07] bg-[#111114] text-[12px] font-medium text-[#A1A1AA] whitespace-nowrap shrink-0">
            {formattedDate}
          </span>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar */}
      <header className="md:hidden sticky top-0 z-30 border-b border-white/[0.07] mobile-bar-surface">
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BrandMark size={22} />
            <span className="text-[15px] font-semibold tracking-tight text-[#FAFAFA] whitespace-nowrap">
              EloHabit
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="num inline-flex items-center px-2.5 py-1 rounded-full border border-white/[0.08] bg-[#111114] text-[12px] font-semibold text-[#FAFAFA] leading-none">
              {eloLabel}
            </span>
            <span className="num inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#F59E0B]/20 bg-[#F59E0B]/10 text-[12px] font-semibold text-[#FBBF24] leading-none">
              <Flame className="w-3 h-3 text-[#F59E0B]" strokeWidth={2.2} aria-hidden="true" />
              {streak}d
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Floating 4-Tab Bottom Dock (fits cleanly on 360px+ viewports) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed left-3 right-3 bottom-dock-safe z-40 rounded-2xl border border-white/[0.1] mobile-dock-surface shadow-[0_14px_36px_rgba(0,0,0,0.68),inset_0_1px_0_0_rgba(255,255,255,0.08)] p-1.5"
      >
        <div className="grid grid-cols-4 gap-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-ui active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1E1E24] text-[#FAFAFA] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]'
                    : 'text-[#71717A] hover:text-[#A1A1AA]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#FAFAFA]' : 'text-[#71717A]'}`}
                  strokeWidth={active ? 2.2 : 1.8}
                />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});
