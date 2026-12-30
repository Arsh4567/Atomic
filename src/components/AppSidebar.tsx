import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  LayoutGrid,
  ListChecks,
  Lock,
  PanelLeftClose,
  Settings,
  Timer,
  Trophy,
  User,
  type LucideIcon,
} from 'lucide-react';
import outstandWelcome from '../assets/mascot/outstand-welcome.webp';
import type { AuthRole } from '../services/permissions';
import type { AppTab } from './Navigation';
import { BrandMark } from './habitVisuals';

interface AppSidebarProps {
  open: boolean;
  activeTab: AppTab;
  displayName: string | null;
  avatarUrl: string | null;
  role: AuthRole;
  elo: number;
  streak: number;
  readyMissions: number;
  onClose: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenInterceptor: () => void;
  onOpenAssistant: () => void;
  onOpenEloLedger: () => void;
  onSignIn: () => void;
}

interface SidebarRowItem {
  key: string;
  label: string;
  tab?: AppTab;
  iconSrc?: string;
  icon?: LucideIcon;
  badge?: string;
  onClick: () => void;
}

export const AppSidebar = memo(function AppSidebar({
  open,
  activeTab,
  displayName,
  avatarUrl,
  role,
  elo,
  streak,
  readyMissions,
  onClose,
  onSelectTab,
  onOpenInterceptor,
  onOpenAssistant,
  onOpenEloLedger,
  onSignIn,
}: AppSidebarProps) {
  const [rendered, setRendered] = useState(open);
  const [entered, setEntered] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  // Mount smoothly on open, keep mounted briefly on close for exit animation
  useEffect(() => {
    if (open) {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
      setRendered(true);
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setEntered(true);
          closeBtnRef.current?.focus({ preventScroll: true });
        });
      });
      return () => cancelAnimationFrame(raf);
    }

    setEntered(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
      lastFocusedRef.current?.focus?.({ preventScroll: true });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Escape to close & lock page scroll while open
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    if (open) document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [rendered, open, onClose]);

  if (!rendered || typeof document === 'undefined') return null;

  const navigate = (fn: () => void) => () => {
    onClose();
    fn();
  };

  const groups: Array<{ title: string; items: SidebarRowItem[] }> = [
    {
      title: 'Daily',
      items: [
        { key: 'today', label: 'Today', tab: 'today', iconSrc: '/icons/nav-today.webp?v=4', onClick: navigate(() => onSelectTab('today')) },
        { key: 'roadmap', label: 'Roadmap', tab: 'roadmap', iconSrc: '/icons/nav-roadmap.webp?v=1', onClick: navigate(() => onSelectTab('roadmap')) },
        { key: 'sos', label: 'Urge help', tab: 'sos', iconSrc: '/icons/urge-shield.webp?v=4', onClick: navigate(() => onSelectTab('sos')) },
        { key: 'focus', label: 'Focus', tab: 'focus', iconSrc: '/icons/focus-timer.webp?v=4', onClick: navigate(() => onSelectTab('focus')) },
      ],
    },
    {
      title: 'Your plan',
      items: [
        { key: 'progress', label: 'Edit habits', tab: 'progress', icon: ListChecks, onClick: navigate(() => onSelectTab('progress')) },
        { key: 'systems', label: 'Habit systems', tab: 'systems', icon: LayoutGrid, onClick: navigate(() => onSelectTab('systems')) },
      ],
    },
    {
      title: 'Control',
      items: [
        { key: 'intercept', label: 'Pause before an app', icon: Timer, onClick: navigate(onOpenInterceptor) },
        { key: 'guardrails', label: 'Rules and rest days', tab: 'guardrails', icon: Lock, onClick: navigate(() => onSelectTab('guardrails')) },
      ],
    },
    {
      title: 'Workspace',
      items: [
        { key: 'voice', label: 'Journal', tab: 'voice', icon: BookOpen, onClick: navigate(() => onSelectTab('voice')) },
        {
          key: 'missions',
          label: 'Missions and shop',
          tab: 'missions',
          icon: Trophy,
          badge: readyMissions > 0 ? `${readyMissions}` : undefined,
          onClick: navigate(() => onSelectTab('missions')),
        },
        { key: 'settings', label: 'Settings', tab: 'settings', icon: Settings, onClick: navigate(() => onSelectTab('settings')) },
      ],
    },
  ];

  let staggerCounter = 0;

  return createPortal(
    <div className="fixed inset-0 z-50 flex" aria-hidden={!open}>
      {/* Blurred Dim Backdrop */}
      <div
        className="chatgpt-sidebar-backdrop absolute inset-0"
        data-open={entered ? 'true' : 'false'}
        onClick={onClose}
      />

      {/* Slide-out Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Navigation sidebar"
        data-open={entered ? 'true' : 'false'}
        className="chatgpt-sidebar relative z-10 h-full w-[280px] max-w-[84vw] flex flex-col"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {/* Top Row: Brand + Collapse */}
        <div className="h-14 px-3.5 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={navigate(() => onSelectTab('today'))}
            className="flex items-center gap-2.5 px-1.5 py-1.5 rounded-xl hover:bg-[var(--elevated)] transition-ui cursor-pointer"
          >
            <BrandMark size={24} />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              EloHabit
            </span>
          </button>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            title="Close sidebar (Ctrl+B)"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] active:scale-95 transition-ui cursor-pointer"
          >
            <PanelLeftClose className="w-[19px] h-[19px]" strokeWidth={1.8} />
          </button>
        </div>

        {/* Primary Quick Action (like ChatGPT's New Chat button) */}
        <div
          className="px-3 pb-3 shrink-0 chatgpt-sidebar-reveal"
          style={{ '--sb-i': 0 } as CSSProperties}
        >
          <button
            type="button"
            onClick={navigate(onOpenAssistant)}
            className="chatgpt-sidebar-coach-btn w-full min-h-[42px] px-3.5 rounded-xl flex items-center gap-2.5 text-[13.5px] font-medium text-[var(--ink)] cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-[radial-gradient(circle,rgba(251,146,60,0.30),rgba(234,88,12,0.10))] border border-orange-400/35 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={outstandWelcome}
                alt=""
                aria-hidden="true"
                className="w-6 h-6 object-contain drop-shadow-[0_2px_4px_rgba(234,88,12,0.45)]"
              />
            </span>
            <span className="flex-1 text-left">Outstand Coach</span>
          </button>
        </div>

        {/* Scrollable Navigation Groups */}
        <nav
          aria-label="Sidebar navigation"
          className="flex-1 overflow-y-auto sidebar-scroll px-2.5 pb-4 space-y-5"
        >
          {groups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                {group.title}
              </p>
              {group.items.map((item) => {
                const active = Boolean(item.tab && activeTab === item.tab);
                const Icon = item.icon;
                staggerCounter += 1;
                return (
                  <button
                    key={item.key}
                    type="button"
                    data-tour={item.tab ? `sidebar-${item.tab}` : undefined}
                    onClick={item.onClick}
                    aria-current={active ? 'page' : undefined}
                    style={{ '--sb-i': Math.min(staggerCounter, 10) } as CSSProperties}
                    className={`chatgpt-sidebar-item chatgpt-sidebar-reveal group relative w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-3 text-[13.5px] text-left cursor-pointer ${
                      active
                        ? 'bg-[var(--elevated)] text-[var(--ink)] font-semibold'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--elevated)]/70 hover:text-[var(--ink)] font-medium'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[var(--sage-strong)]"
                      />
                    )}

                    {item.iconSrc ? (
                      <img
                        src={item.iconSrc}
                        alt=""
                        className={`w-[20px] h-[20px] object-contain shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                          active ? '' : 'opacity-80 group-hover:opacity-100'
                        }`}
                      />
                    ) : Icon ? (
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                          active ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] group-hover:text-[var(--ink)]'
                        }`}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    ) : null}

                    <span className="min-w-0 flex-1 truncate">{item.label}</span>

                    {item.badge && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[11px] font-semibold num text-[var(--sage-strong)] inline-flex items-center justify-center">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Sticky Account Card (ChatGPT-style footer) */}
        <div className="p-2.5 border-t border-[var(--border)] shrink-0">
          {role === 'member' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={navigate(() => onSelectTab('profile'))}
                className="chatgpt-sidebar-item flex-1 min-w-0 min-h-[48px] px-2.5 py-1.5 rounded-xl flex items-center gap-2.5 hover:bg-[var(--elevated)] text-left cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full border border-[var(--border)] bg-[var(--elevated)] overflow-hidden flex items-center justify-center shrink-0 text-[var(--ink-secondary)]">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-[var(--ink)] truncate leading-tight">
                    {displayName || 'Your Profile'}
                  </span>
                  <span className="block text-[11.5px] text-[var(--ink-muted)] num truncate leading-tight mt-0.5">
                    {elo} Elo · {streak}d streak
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={navigate(onOpenEloLedger)}
                aria-label="Open Elo ledger"
                title="Elo ledger"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--elevated)] transition-ui cursor-pointer shrink-0"
              >
                <img src="/icons/streak-flame.webp" alt="" className="w-4 h-4 object-contain" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-[var(--ink)] leading-tight">Guest mode</p>
                <p className="text-[11px] text-[var(--ink-muted)] num leading-tight mt-0.5">
                  {elo} Elo · {streak}d streak
                </p>
              </div>
              <button
                type="button"
                onClick={navigate(onSignIn)}
                className="min-h-[34px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Sign in
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
});
