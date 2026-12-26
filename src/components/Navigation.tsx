import { memo, useState } from 'react';
import {
  BarChart3,
  Cloud,
  CloudOff,
  Layers,
  Loader2,
  LogOut,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import type { AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { SyncStatus } from '../types';
import { BrandMark, formatShortDate, getTimeGreeting } from './habitVisuals';
import { AppEmoji, type AppEmojiName } from './ui/AppEmoji';
import { GoogleGlyph } from './ui/FeatureGate';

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

interface TabDef {
  id: AppTab;
  label: string;
  shortLabel: string;
  emoji?: AppEmojiName;
  icon?: typeof BarChart3;
  isSos?: boolean;
}

const DAILY_TABS: TabDef[] = [
  { id: 'today', label: 'System', shortLabel: 'System', emoji: 'system' },
  { id: 'focus', label: 'Focus', shortLabel: 'Focus', emoji: 'focus' },
  { id: 'voice', label: 'Voice', shortLabel: 'Voice', emoji: 'voice' },
];

const PLAN_TABS: TabDef[] = [
  { id: 'systems', label: 'Blueprints', shortLabel: 'Plans', icon: Layers },
  { id: 'progress', label: 'Stats', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'guardrails', label: 'Rules', shortLabel: 'Rules', icon: ShieldCheck },
];

const MOBILE_TABS: TabDef[] = [
  { id: 'today', label: 'System', shortLabel: 'System', emoji: 'system' },
  { id: 'focus', label: 'Focus', shortLabel: 'Focus', emoji: 'focus' },
  { id: 'sos', label: 'SOS', shortLabel: 'SOS', emoji: 'sos', isSos: true },
  { id: 'guardrails', label: 'Rules', shortLabel: 'Rules', icon: ShieldCheck },
  { id: 'missions', label: 'Missions', shortLabel: 'Quest', emoji: 'missions' },
];

function SyncBadge({ status }: { status: SyncStatus }) {
  if (status === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--slate)]">
        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
        Syncing
      </span>
    );
  }
  if (status === 'synced') {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--sage)]">
        <Cloud className="w-3 h-3" aria-hidden="true" />
        Synced
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--terracotta)]">
        <CloudOff className="w-3 h-3" aria-hidden="true" />
        Error
      </span>
    );
  }
  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--amber)]">
        <CloudOff className="w-3 h-3" aria-hidden="true" />
        Offline
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--ink-muted)]">
      Local
    </span>
  );
}

export const Navigation = memo(function Navigation({
  activeTab,
  activeDate,
  localHour,
  phaseInfo,
  monkModeActive,
  user,
  role,
  syncStatus,
  coins = 0,
  level = 1,
  onSelectTab,
  onToggleMonkMode,
  onOpenAssistant,
  onSignInGoogle,
  onSignOut,
}: NavigationProps) {
  const formattedDate = formatShortDate(activeDate);
  const greeting = getTimeGreeting(localHour);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const renderNavBtn = ({ id, label, emoji, icon: Icon }: TabDef) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={active ? 'page' : undefined}
        className={`w-full min-h-[32px] px-2.5 rounded-xl flex items-center gap-2.5 text-[13px] font-medium transition-ui cursor-pointer active:scale-[0.98] ${
          active
            ? 'nav-active-rail bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border)]'
            : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border border-transparent'
        }`}
      >
        {emoji ? (
          <AppEmoji name={emoji} size={20} active={active} staticIcon={!active} />
        ) : Icon ? (
          <Icon
            className={`w-[16px] h-[16px] mx-[2px] shrink-0 ${
              active ? 'text-[var(--sage)]' : 'text-[var(--ink-muted)]'
            }`}
            strokeWidth={active ? 2.1 : 1.8}
            aria-hidden="true"
          />
        ) : null}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <>
      {/* Desktop Obsidian Left Sidebar — fits cleanly at 1280x800 with zero scrollbar */}
      <aside
        aria-label="Primary sidebar"
        className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-[236px] z-30 border-r border-[var(--border)] desktop-header-surface md:backdrop-blur-md px-3 py-3"
      >
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-2">
          <BrandMark size={24} />
          <div className="min-w-0">
            <div className="text-[14.5px] font-semibold tracking-tight text-[var(--ink)] leading-tight whitespace-nowrap">
              EloHabit
            </div>
            <div className="text-[10.5px] text-[var(--ink-muted)] truncate mt-0.5">
              {phaseInfo.phase === 1 ? 'Morning' : phaseInfo.phase === 2 ? 'Focus' : 'Dusk'}
            </div>
          </div>
        </div>

        {/* Calm persistent SOS trigger */}
        <button
          type="button"
          onClick={() => onSelectTab('sos')}
          data-testid="hud-sos-trigger-desktop"
          aria-current={activeTab === 'sos' ? 'page' : undefined}
          className={`mt-2.5 w-full min-h-[34px] px-3 rounded-xl flex items-center justify-center gap-2 text-[13px] font-semibold border transition-ui cursor-pointer active:scale-[0.98] ${
            activeTab === 'sos'
              ? 'bg-[var(--terracotta)] text-[var(--ink-on-accent)] border-[var(--terracotta)]'
              : 'calm-btn-sos'
          }`}
        >
          <AppEmoji name="sos" size={18} active={activeTab === 'sos'} />
          <span>SOS</span>
        </button>

        {/* Grouped Navigation */}
        <nav aria-label="Primary navigation" className="mt-2.5 flex-1 flex flex-col gap-1.5 overflow-y-auto sidebar-scroll">
          <div className="space-y-0.5">
            <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              Daily
            </p>
            {DAILY_TABS.map(renderNavBtn)}
          </div>

          <div className="space-y-0.5">
            <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              Plan
            </p>
            {PLAN_TABS.map(renderNavBtn)}
          </div>

          <div className="space-y-0.5">
            <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              Side
            </p>
            {renderNavBtn({ id: 'missions', label: 'Missions', shortLabel: 'Quest', emoji: 'missions' })}
            <button
              type="button"
              onClick={onOpenAssistant}
              data-testid="assistant-trigger-desktop"
              className="w-full min-h-[32px] px-2.5 rounded-xl flex items-center gap-2.5 text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border border-transparent transition-ui cursor-pointer active:scale-[0.98]"
            >
              <AppEmoji name="ai" size={20} staticIcon />
              <span className="truncate">AI</span>
            </button>
          </div>

          <div className="space-y-0.5">
            <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-muted)]">
              App
            </p>
            <button
              type="button"
              onClick={onToggleMonkMode}
              aria-pressed={monkModeActive}
              data-testid="monk-toggle-desktop"
              className={`w-full min-h-[32px] px-2.5 rounded-xl flex items-center gap-2.5 text-[13px] font-medium border transition-ui cursor-pointer active:scale-[0.98] ${
                monkModeActive
                  ? 'bg-[var(--elevated)] text-[var(--ink)] border-[var(--border-strong)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border-transparent'
              }`}
            >
              <AppEmoji name="monk" size={20} active={monkModeActive} staticIcon={!monkModeActive} />
              <span className="truncate">{monkModeActive ? 'Monk on' : 'Monk'}</span>
            </button>
            {renderNavBtn({ id: 'profile', label: 'Profile', shortLabel: 'Profile', icon: User })}
            {renderNavBtn({ id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings })}
          </div>
        </nav>

        {/* Bottom Account & Subtle Currency Card */}
        <div className="mt-2 pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-2.5 space-y-2">
            <div className="flex items-center gap-2 min-w-0">
              {user?.avatarUrl && !avatarFailed ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                  className="w-8 h-8 rounded-full object-cover border border-[var(--border-strong)] shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full bg-[var(--elevated)] border border-[var(--border-strong)] flex items-center justify-center text-[12px] font-semibold text-[var(--ink)] shrink-0"
                >
                  {user ? user.displayName.slice(0, 1).toUpperCase() : 'G'}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-[var(--ink)] truncate leading-tight">
                  {user ? user.displayName : 'Guest'}
                </p>
                <SyncBadge status={role === 'member' ? syncStatus : 'guest'} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectTab('missions')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[11px] num text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-ui"
            >
              <span className="inline-flex items-center gap-1.5">
                <AppEmoji name="xp" size={16} staticIcon />
                Lvl {level}
              </span>
              <span className="inline-flex items-center gap-1 text-[var(--amber)] font-medium">
                <AppEmoji name="coin" size={16} staticIcon />
                {coins}
              </span>
            </button>

            {role === 'member' ? (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[32px] px-2.5 rounded-lg calm-btn-secondary text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="btn-shimmer w-full min-h-[34px] px-2.5 rounded-lg calm-btn-secondary text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                Sign in
              </button>
            )}
          </div>

          <div className="px-1 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
            <span className="truncate">{greeting}</span>
            <span className="num shrink-0">{formattedDate}</span>
          </div>
        </div>
      </aside>

      {/* Mobile Clean Sticky Top Bar */}
      <header
        className="md:hidden sticky top-0 z-30 border-b border-[var(--border)] mobile-bar-surface backdrop-blur-md"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="px-3 h-13 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onSelectTab('today')}
            className="flex items-center gap-2 min-w-0 cursor-pointer min-h-[40px]"
          >
            <BrandMark size={20} />
            <span className="text-[14px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
              EloHabit
            </span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onOpenAssistant}
              aria-label="Open AI assistant"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--elevated)] transition-ui cursor-pointer"
            >
              <AppEmoji name="ai" size={20} staticIcon />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('voice')}
              aria-label="Open voice journal"
              aria-current={activeTab === 'voice' ? 'page' : undefined}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
                activeTab === 'voice'
                  ? 'bg-[var(--elevated)] border-[var(--border)]'
                  : 'border-transparent hover:bg-[var(--elevated)]'
              }`}
            >
              <AppEmoji name="voice" size={20} staticIcon />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              aria-label="Open profile"
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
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
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-ui cursor-pointer ${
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
        className="md:hidden fixed left-2.5 right-2.5 bottom-dock-safe z-30 rounded-2xl border border-[var(--border)] mobile-dock-surface backdrop-blur-md shadow-[var(--shadow-dock)] p-1.5"
      >
        <div className="grid grid-cols-5 gap-0.5">
          {MOBILE_TABS.map(({ id, shortLabel, emoji, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] px-0.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-ui active:scale-[0.96] cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--elevated)] text-[var(--ink)] border border-[var(--border)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)] border border-transparent'
                }`}
              >
                {emoji ? (
                  <AppEmoji name={emoji} size={20} active={active} staticIcon={!active} />
                ) : Icon ? (
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-[var(--sage)]' : 'text-[var(--ink-muted)]'}`}
                    strokeWidth={active ? 2.2 : 1.8}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="text-[10.5px] font-medium leading-none">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});
