import { memo } from 'react';
import { LogOut, Settings, User } from 'lucide-react';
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
  coins?: number;
  level?: number;
  onSelectTab: (tab: AppTab) => void;
  onToggleMonkMode: () => void;
  onOpenAssistant: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
}

/**
 * Ultra-minimal, lag-free top bar.
 * Heavy feature clutter (sidebar groups, mobile 5-tab dock, extra icons, coin bars)
 * was removed so the workspace feels calm, fast, and uncluttered.
 */
export const Navigation = memo(function Navigation({
  activeTab,
  user,
  role,
  onSelectTab,
  onSignInGoogle,
  onSignOut,
}: NavigationProps) {
  return (
    <header
      className="sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="mx-auto w-full max-w-5xl h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
        {/* Brand home */}
        <button
          type="button"
          onClick={() => onSelectTab('today')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer min-h-[38px] active:scale-[0.98] transition-ui"
        >
          <BrandMark size={24} />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] whitespace-nowrap">
            EloHabit
          </span>
        </button>

        {/* Minimal right actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            aria-label="Profile"
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border-strong)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] border-transparent hover:bg-[var(--elevated)]'
            }`}
          >
            <User className="w-4 h-4" strokeWidth={1.85} />
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-label="Settings"
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border-strong)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] border-transparent hover:bg-[var(--elevated)]'
            }`}
          >
            <Settings className="w-4 h-4" strokeWidth={1.85} />
          </button>

          {role === 'member' ? (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[34px] px-3 rounded-full calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{user?.displayName || 'Sign out'}</span>
              <span className="sm:hidden">Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="min-h-[34px] px-3.5 rounded-full calm-btn-primary text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.96] transition-ui"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
});
