import { memo, useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import type { AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { SyncStatus } from '../types';
import { BrandMark } from './habitVisuals';

export type AppTab =
  | 'today'
  | 'systems'
  | 'focus'
  | 'sos'
  | 'voice'
  | 'progress'
  | 'guardrails'
  | 'missions'
  | 'profile'
  | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  activeDate: string;
  localHour: number;
  phaseInfo: CircadianPhaseInfo;
  monkModeActive: boolean;
  user: SupabaseUserSummary | null;
  role: AuthRole;
  syncStatus: SyncStatus;
  elo?: number;
  streak?: number;
  coins?: number;
  level?: number;
  onSelectTab: (tab: AppTab) => void;
  onOpenEloLedger?: () => void;
  onToggleMonkMode: () => void;
  onOpenAssistant: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

const CORE_TABS: { id: AppTab; label: string; iconSrc: string; danger?: boolean }[] = [
  { id: 'today', label: 'Today', iconSrc: '/icons/nav-today.webp?v=4' },
  { id: 'sos', label: 'Rewire', iconSrc: '/icons/urge-shield.webp?v=4', danger: true },
  { id: 'focus', label: 'Focus', iconSrc: '/icons/focus-timer.webp?v=4' },
  { id: 'profile', label: 'Profile', iconSrc: '/icons/nav-profile.webp?v=4' },
];

export const Navigation = memo(function Navigation({
  activeTab,
  user,
  role,
  elo = 1000,
  streak = 0,
  onSelectTab,
  onOpenEloLedger,
  onSignInGoogle,
  onSignOut,
}: NavigationProps) {
  const prevEloRef = useRef<number>(Math.round(elo));
  const [eloPulse, setEloPulse] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    const rounded = Math.round(elo);
    if (rounded === prevEloRef.current) return;
    const dir = rounded > prevEloRef.current ? 'up' : 'down';
    prevEloRef.current = rounded;
    setEloPulse(dir);
    const timer = window.setTimeout(() => setEloPulse(null), 600);
    return () => window.clearTimeout(timer);
  }, [elo]);

  return (
    <>
      <header
        className="sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto w-full max-w-5xl h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-2 min-w-0 cursor-pointer min-h-[38px] active:scale-[0.98] transition-ui shrink-0"
          >
            <BrandMark size={23} />
            <span className="text-[14.5px] sm:text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] whitespace-nowrap">
              EloHabit
            </span>
          </button>

          {/* Center (Desktop/Tablet): 4 clean core tabs + subtle side Missions button */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]"
          >
            {CORE_TABS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`nav-tab-btn min-h-[34px] px-3 rounded-lg text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap border ${
                    isActive
                      ? 'segment-active'
                      : item.danger
                      ? 'border-transparent text-[var(--terracotta)] hover:bg-[var(--terracotta-soft)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <img
                    src={item.iconSrc}
                    alt=""
                    aria-hidden="true"
                    className={`w-[22px] h-[22px] object-contain shrink-0 nav-icon-3d transition-transform ${
                      isActive ? 'scale-105' : 'opacity-95'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <span className="w-px h-4 bg-[var(--border)] mx-0.5" aria-hidden="true" />

            {/* Side feature: Missions & XP */}
            <button
              type="button"
              onClick={() => onSelectTab('missions')}
              aria-current={activeTab === 'missions' ? 'page' : undefined}
              title="Missions & XP"
              className={`nav-tab-btn min-h-[34px] px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap border ${
                activeTab === 'missions'
                  ? 'segment-active'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <img
                src="/icons/win-trophy.webp?v=4"
                alt=""
                aria-hidden="true"
                className="w-[22px] h-[22px] object-contain shrink-0 nav-icon-3d"
              />
              <span>Missions</span>
            </button>
          </nav>

          {/* Right: Compact Elo + Streak pill, Mobile Missions icon, Settings, Auth */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => (onOpenEloLedger ? onOpenEloLedger() : onSelectTab('profile'))}
              aria-label={`Elo rating ${Math.round(elo)}, ${streak} day streak. Open Elo Ledger`}
              title="Open Elo Ledger & rank progress"
              className={`min-h-[32px] px-2.5 rounded-full bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] inline-flex items-center gap-1 sm:gap-1.5 text-[12px] font-medium text-[var(--ink)] transition-ui cursor-pointer whitespace-nowrap ${
                eloPulse === 'up'
                  ? 'animate-elo-bump-up'
                  : eloPulse === 'down'
                  ? 'animate-elo-bump-down'
                  : ''
              }`}
            >
              <span className="num font-semibold">{Math.round(elo)}</span>
              <span className="hidden sm:inline text-[11px] text-[var(--ink-muted)]">Elo</span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 num font-semibold text-[var(--amber)]">
                <img
                  src="/icons/streak-flame.webp"
                  alt=""
                  aria-hidden="true"
                  className="w-3.5 h-3.5 object-contain shrink-0"
                />
                {streak}d
              </span>
            </button>

            {/* Mobile-only side button for Missions & XP */}
            <button
              type="button"
              onClick={() => onSelectTab('missions')}
              aria-label="Missions and XP"
              aria-current={activeTab === 'missions' ? 'page' : undefined}
              className={`md:hidden w-8 h-8 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
                activeTab === 'missions'
                  ? 'bg-[var(--elevated)] border-[var(--border-strong)]'
                  : 'border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <img
                src="/icons/win-trophy.webp?v=4"
                alt=""
                aria-hidden="true"
                className="w-[22px] h-[22px] object-contain nav-icon-3d"
              />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              aria-label="Settings"
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[var(--elevated)] border-[var(--border-strong)]'
                  : 'border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <img
                src="/icons/nav-settings.webp?v=4"
                alt=""
                aria-hidden="true"
                className="w-[22px] h-[22px] object-contain nav-icon-3d"
              />
            </button>

            {role === 'member' ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="min-h-[30px] sm:min-h-[32px] px-2 sm:px-3 rounded-full calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{user?.displayName || 'Sign out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="min-h-[30px] sm:min-h-[32px] px-2.5 sm:px-3 rounded-full calm-btn-primary text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 mobile-dock-surface pb-safe"
      >
        <div className="mx-auto max-w-md grid grid-cols-4 gap-1 px-2 pt-1.5">
          {CORE_TABS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-ui cursor-pointer ${
                  isActive
                    ? item.danger
                      ? 'bg-[var(--terracotta-soft)] text-[var(--terracotta)] font-semibold'
                      : 'bg-[var(--elevated)] text-[var(--ink)] font-semibold'
                    : item.danger
                    ? 'text-[var(--terracotta)]'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  aria-hidden="true"
                  className={`w-[26px] h-[26px] object-contain nav-icon-3d transition-transform ${
                    isActive ? 'scale-110' : 'opacity-95'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});
