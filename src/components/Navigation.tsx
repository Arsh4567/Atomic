import { BarChart3, Crosshair, Settings } from 'lucide-react';

export type AppTab = 'today' | 'progress' | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  activeDate: string;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: { id: AppTab; label: string; icon: typeof Crosshair }[] = [
  { id: 'today', label: 'Today', icon: Crosshair },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Navigation({ activeTab, activeDate, onSelectTab }: NavigationProps) {
  return (
    <>
      {/* Desktop Top Navigation Bar (strict 3 zones) */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-[#1E293B] bg-[#0B0F17]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-6 h-14 flex items-center justify-between gap-8">
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            EloHabit
          </span>

          <nav aria-label="Primary navigation" className="flex items-center gap-6">
            {TABS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-white border-[#3B82F6]'
                      : 'text-[#94A3B8] border-transparent hover:text-[#F1F5F9]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <span className="num text-xs text-[#94A3B8] whitespace-nowrap shrink-0">
            {activeDate}
          </span>
        </div>
      </header>

      {/* Mobile Fixed Bottom 3-Tab Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#1E293B] bg-[#0B0F17]/95 backdrop-blur-sm pb-safe"
      >
        <div className="grid grid-cols-3 h-16">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-[#3B82F6]' : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
