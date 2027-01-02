import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CloudOff, Loader2, PanelLeft, User } from 'lucide-react';
import outstandWelcome from '../assets/mascot/outstand-welcome.webp';
import type { AuthRole } from '../services/permissions';
import type { SyncStatus } from '../types';
import { BrandMark } from './habitVisuals';

export type AppTab =
  | 'focus'
  | 'sos'
  | 'voice'
  | 'profile'
  | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  assistantOpen?: boolean;
  avatarUrl: string | null;
  role: AuthRole;
  syncStatus: SyncStatus;
  syncError: string | null;
  elo: number;
  streak: number;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenEloLedger: () => void;
  onOpenAssistant: () => void;
  onSignIn: () => void;
  onRetrySync: () => void;
}

const CORE_TABS: { id: AppTab; label: string; iconSrc: string }[] = [
  { id: 'sos', label: 'Neuron', iconSrc: '/icons/urge-shield.webp?v=4' },
  { id: 'focus', label: 'Focus', iconSrc: '/icons/focus-timer.webp?v=4' },
];

export const Navigation = memo(function Navigation({
  activeTab,
  assistantOpen = false,
  avatarUrl,
  role,
  syncStatus,
  syncError,
  elo,
  streak,
  sidebarOpen,
  onToggleSidebar,
  onSelectTab,
  onOpenEloLedger,
  onOpenAssistant,
  onSignIn,
  onRetrySync,
}: NavigationProps) {
  const prevEloRef = useRef<number>(elo);
  const [eloPulse, setEloPulse] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (elo === prevEloRef.current) return;
    setEloPulse(elo > prevEloRef.current ? 'up' : 'down');
    prevEloRef.current = elo;
    const timer = window.setTimeout(() => setEloPulse(null), 600);
    return () => window.clearTimeout(timer);
  }, [elo]);

  const tabIndex = assistantOpen ? -1 : CORE_TABS.findIndex((t) => t.id === activeTab);

  // The marker behind the active tab slides from one tab to the next
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const [marker, setMarker] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const nav = desktopNavRef.current;
    if (!nav) return;
    const place = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      setMarker(active && active.offsetWidth > 0 ? { x: active.offsetLeft, w: active.offsetWidth } : null);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeTab, assistantOpen]);
  const syncProblem = role === 'member' && (syncStatus === 'offline' || syncStatus === 'error');

  const desktopTab = (active: boolean) =>
    `nav-tab-btn relative min-h-[38px] px-3.5 rounded-lg text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap ${
      active ? 'text-[var(--ink)] font-semibold' : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
    }`;
  const mobileTab = (active: boolean) =>
    `relative min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11.5px] transition-ui cursor-pointer ${
      active ? 'text-[var(--ink)] font-semibold' : 'text-[var(--ink-muted)] font-medium'
    }`;

  return (
    <>
      <header
        className="app-header sticky top-0 z-30 border-b border-[var(--border)] desktop-header-surface"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="mx-auto w-full max-w-5xl h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              data-tour="menu"
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
              title="Menu (Ctrl+B)"
              className={`relative w-11 h-11 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center border transition-ui active:scale-95 cursor-pointer ${
                sidebarOpen
                  ? 'bg-[var(--elevated)] border-[var(--amber-border)] text-[var(--ink)]'
                  : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)]'
              }`}
            >
              <PanelLeft className="w-[19px] h-[19px]" strokeWidth={1.8} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('sos')}
              className="flex items-center gap-2 cursor-pointer min-h-[44px] shrink-0"
            >
              <BrandMark size={24} />
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">EloHabit</span>
            </button>
          </div>

          <nav
            ref={desktopNavRef}
            aria-label="Main"
            className="relative hidden md:flex items-center gap-1 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)] shadow-[inset_0_1px_0_var(--hairline-top)]"
          >
            {marker && (
              <span
                aria-hidden="true"
                className="nav-pill segment-active left-0 top-1 h-[38px] rounded-lg"
                style={{ width: marker.w, transform: `translateX(${marker.x}px)` }}
              />
            )}
            {CORE_TABS.map((item) => {
              const active = !assistantOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={item.id}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={desktopTab(active)}
                >
                  <img src={item.iconSrc} alt="" className="w-[22px] h-[22px] object-contain nav-icon-3d" />
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              data-tour="coach"
              onClick={onOpenAssistant}
              aria-current={assistantOpen ? 'page' : undefined}
              className={desktopTab(assistantOpen)}
            >
              <img
                src={outstandWelcome}
                alt=""
                aria-hidden="true"
                className="w-[24px] h-[24px] object-contain drop-shadow-[0_2px_6px_rgba(245,185,81,0.45)]"
              />
              Coach
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'member' && syncStatus === 'syncing' && (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--ink-muted)]" role="status" aria-label="Saving" />
            )}
            <button
              type="button"
              data-tour="elo"
              onClick={onOpenEloLedger}
              aria-label={`Rating ${elo} Elo, ${streak}-day streak. Open history`}
              className={`min-h-[38px] px-3 rounded-full bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--amber-border)] shadow-[inset_0_1px_0_var(--hairline-top)] inline-flex items-center gap-2 text-[13px] text-[var(--ink)] transition-ui cursor-pointer whitespace-nowrap ${
                eloPulse === 'up' ? 'animate-elo-bump-up' : eloPulse === 'down' ? 'animate-elo-bump-down' : ''
              }`}
            >
              <span className="num font-semibold">{elo}</span>
              <span className="inline-flex items-center gap-0.5 num font-semibold text-[var(--amber)]">
                <img src="/icons/streak-flame.webp" alt="" className="w-4 h-4 object-contain" />
                {streak}
              </span>
            </button>

            {role === 'member' ? (
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                aria-label="Your profile"
                aria-current={activeTab === 'profile' ? 'page' : undefined}
                className={`w-10 h-10 rounded-full border overflow-hidden flex items-center justify-center bg-[var(--elevated)] text-[var(--ink-secondary)] transition-ui cursor-pointer ${
                  activeTab === 'profile'
                    ? 'border-[var(--amber)] ring-2 ring-[var(--amber-soft)]'
                    : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                }`}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[38px] px-3.5 rounded-full calm-btn-primary text-[13px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {syncProblem && (
          <div
            role="status"
            className="border-t border-[var(--amber-border)] bg-[var(--surface-solid)] px-4 sm:px-6 py-2"
          >
            <div className="mx-auto max-w-5xl flex items-center gap-2.5 text-[13px] text-[var(--ink)]">
              <CloudOff className="w-4 h-4 shrink-0 text-[var(--amber)]" aria-hidden="true" />
              <p className="flex-1 min-w-0">
                {syncStatus === 'offline'
                  ? 'You are offline. Changes are saved here and will sync later.'
                  : `Not synced yet. ${syncError ?? 'Your changes are safe on this device.'}`}
              </p>
              {syncStatus === 'error' && (
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="min-h-[36px] px-2 font-semibold text-[var(--amber)] underline underline-offset-2 cursor-pointer shrink-0"
                >
                  Try again
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {!assistantOpen && (
        <nav aria-label="Main" className="app-dock md:hidden fixed inset-x-0 bottom-0 z-30 mobile-dock-surface pb-safe">
          <div className="relative mx-auto max-w-md grid grid-cols-2 pt-1.5">
            <span
              aria-hidden="true"
              className="nav-pill left-0 top-0 w-1/2 flex justify-center"
              style={{ transform: `translateX(${Math.max(0, tabIndex) * 100}%)`, opacity: tabIndex < 0 ? 0 : 1 }}
            >
              <span className="w-10 h-[3px] rounded-b-full bg-[var(--amber)] shadow-[0_2px_10px_var(--amber-glow)]" />
            </span>
            {CORE_TABS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={item.id}
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={mobileTab(active)}
                >
                  <img
                    src={item.iconSrc}
                    alt=""
                    className={`w-[26px] h-[26px] object-contain nav-icon-3d transition-opacity ${active ? 'opacity-100' : 'opacity-65'}`}
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
});
