import { memo } from 'react';
import {
  BarChart3,
  EyeOff,
  LayoutGrid,
  Mic,
  Settings,
  ShieldAlert,
  Timer,
  User,
} from 'lucide-react';
import { BrandMark, formatShortDate, getTimeGreeting } from './habitVisuals';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';

export type AppTab =
  | 'today'
  | 'focus'
  | 'sos'
  | 'voice'
  | 'progress'
  | 'profile'
  | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  activeDate: string;
  localHour: number;
  phaseInfo: CircadianPhaseInfo;
  monkModeActive: boolean;
  onSelectTab: (tab: AppTab) => void;
  onToggleMonkMode: () => void;
}

interface TabDef {
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
  isSos?: boolean;
}

const PRIMARY_TABS: TabDef[] = [
  { id: 'today', label: 'Today', shortLabel: 'Today', icon: LayoutGrid },
  { id: 'focus', label: 'Focus', shortLabel: 'Focus', icon: Timer },
  { id: 'sos', label: 'Urge SOS', shortLabel: 'SOS', icon: ShieldAlert, isSos: true },
  { id: 'voice', label: 'Voice', shortLabel: 'Voice', icon: Mic },
  { id: 'progress', label: 'Progress', shortLabel: 'Progress', icon: BarChart3 },
];

export const Navigation = memo(function Navigation({
  activeTab,
  activeDate,
  localHour,
  phaseInfo,
  monkModeActive,
  onSelectTab,
  onToggleMonkMode,
}: NavigationProps) {
  const formattedDate = formatShortDate(activeDate);
  const greeting = getTimeGreeting(localHour);

  return (
    <>
      {/* Desktop Slim Left Rail */}
      <aside
        aria-label="Primary sidebar"
        className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-[224px] z-30 border-r border-[var(--border)] desktop-header-surface md:backdrop-blur-md px-3.5 py-5"
      >
        <div className="flex items-center gap-2.5 px-2">
          <BrandMark size={24} />
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-tight text-[var(--ink)] leading-tight whitespace-nowrap">
              EloHabit
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
              {phaseInfo.label}
            </div>
          </div>
        </div>

        {/* Calm persistent Urge SOS trigger (1 tap from anywhere) */}
        <button
          type="button"
          onClick={() => onSelectTab('sos')}
          data-testid="hud-sos-trigger-desktop"
          aria-current={activeTab === 'sos' ? 'page' : undefined}
          className={`mt-5 w-full min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-2 text-[13px] font-semibold border transition-ui cursor-pointer active:scale-[0.98] ${
            activeTab === 'sos'
              ? 'bg-[var(--terracotta)] text-[var(--ink-on-accent)] border-[var(--terracotta)]'
              : 'calm-btn-sos'
          }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>Urge SOS</span>
        </button>

        {/* Primary navigation (Urge SOS trigger lives prominently above) */}
        <nav aria-label="Primary navigation" className="mt-5 flex flex-col gap-1 flex-1">
          {PRIMARY_TABS.filter((t) => !t.isSos).map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            const iconColor = active ? 'text-[var(--sage)]' : 'text-[var(--ink-muted)]';

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[40px] px-3 rounded-xl flex items-center gap-3 text-[13px] font-medium transition-ui cursor-pointer active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border border-transparent'
                }`}
              >
                <Icon className={`w-[17px] h-[17px] shrink-0 ${iconColor}`} strokeWidth={active ? 2.1 : 1.8} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Secondary workspace actions */}
        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col gap-1">
          <button
            type="button"
            onClick={onToggleMonkMode}
            aria-pressed={monkModeActive}
            data-testid="monk-toggle-desktop"
            className={`w-full min-h-[38px] px-3 rounded-xl flex items-center gap-3 text-[12px] font-medium border transition-ui cursor-pointer active:scale-[0.98] ${
              monkModeActive
                ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border-strong)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border-transparent'
            }`}
          >
            <EyeOff className="w-[15px] h-[15px] shrink-0" strokeWidth={1.8} />
            <span className="truncate">{monkModeActive ? 'Monk mode on' : 'Monk mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={`w-full min-h-[38px] px-3 rounded-xl flex items-center gap-3 text-[12px] font-medium border transition-ui cursor-pointer active:scale-[0.98] ${
              activeTab === 'profile'
                ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border-transparent'
            }`}
          >
            <User className="w-[15px] h-[15px] shrink-0" strokeWidth={1.8} />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`w-full min-h-[38px] px-3 rounded-xl flex items-center gap-3 text-[12px] font-medium border transition-ui cursor-pointer active:scale-[0.98] ${
              activeTab === 'settings'
                ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border-transparent'
            }`}
          >
            <Settings className="w-[15px] h-[15px] shrink-0" strokeWidth={1.8} />
            <span>Settings</span>
          </button>

          <div className="mt-2 px-3 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span className="truncate">{greeting}</span>
            <span className="num shrink-0">{formattedDate}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Clean Sticky Top Bar with Persistent Calm Urge SOS Trigger */}
      <header className="md:hidden sticky top-0 z-30 border-b border-[var(--border)] mobile-bar-surface">
        <div className="px-3.5 h-12 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <BrandMark size={20} />
            <span className="text-[14px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
              EloHabit
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('sos')}
              data-testid="hud-sos-trigger-mobile"
              className={`h-8 px-2.5 rounded-full flex items-center gap-1 text-[11px] font-semibold border transition-ui cursor-pointer whitespace-nowrap active:scale-[0.97] ${
                activeTab === 'sos'
                  ? 'bg-[var(--terracotta)] text-[var(--ink-on-accent)] border-[var(--terracotta)]'
                  : 'calm-btn-sos'
              }`}
              aria-label="Open Urge SOS"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>SOS</span>
            </button>

            <button
              type="button"
              onClick={onToggleMonkMode}
              aria-pressed={monkModeActive}
              aria-label={monkModeActive ? 'Disable monk mode' : 'Enable monk mode'}
              data-testid="monk-toggle-mobile"
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-ui cursor-pointer active:scale-[0.96] ${
                monkModeActive
                  ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border-strong)]'
                  : 'text-[var(--ink-secondary)] border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <EyeOff className="w-4 h-4" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              aria-label="Open profile"
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-ui cursor-pointer active:scale-[0.96] ${
                activeTab === 'profile'
                  ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border)]'
                  : 'text-[var(--ink-secondary)] border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <User className="w-4 h-4" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Open settings"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-ui cursor-pointer active:scale-[0.96] ${
                activeTab === 'settings'
                  ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border)]'
                  : 'text-[var(--ink-secondary)] border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <Settings className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Floating 5-Tab Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed left-2.5 right-2.5 bottom-dock-safe z-30 rounded-2xl border border-[var(--border)] mobile-dock-surface shadow-[var(--shadow-dock)] p-1.5"
      >
        <div className="grid grid-cols-5 gap-0.5">
          {PRIMARY_TABS.map(({ id, shortLabel, icon: Icon, isSos }) => {
            const active = activeTab === id;
            const iconColor = active
              ? isSos
                ? 'text-[var(--terracotta)]'
                : 'text-[var(--sage)]'
              : isSos
              ? 'text-[var(--terracotta)]'
              : 'text-[var(--ink-muted)]';

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[46px] px-0.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-ui active:scale-[0.96] cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 ${iconColor}`}
                  strokeWidth={active ? 2.2 : 1.8}
                />
                <span className="text-[11px] font-medium leading-none">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});
