import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Check, ChevronRight, Cloud, CloudOff, Share2, SlidersHorizontal, Target } from 'lucide-react';
import { COIN_SHOP_ITEMS, getProgression } from '../engine/missionsEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import type { AuthRole } from '../services/permissions';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { SyncStatus, UserState } from '../types';

interface ProfileViewProps {
  state: UserState;
  displayedHonor: number;
  isPreviewingHonor: boolean;
  phaseInfo: CircadianPhaseInfo;
  user?: SupabaseUserSummary | null;
  role?: AuthRole;
  syncStatus?: SyncStatus;
  onSignIn?: () => void;
  onOpenDeepCalibration?: () => void;
  onOpenHonorPage: () => void;
  onEditPlan: () => void;
}

function getRankTitle(elo: number): string {
  if (elo >= 1600) return 'Master';
  if (elo >= 1300) return 'Sharp';
  if (elo >= 1050) return 'Steady';
  return 'Rising';
}

export const ProfileView = memo(function ProfileView({
  state,
  displayedHonor,
  user,
  role = 'guest',
  syncStatus = 'guest',
  onSignIn,
  onOpenHonorPage,
  onEditPlan,
}: ProfileViewProps) {
  const roundedElo = Math.round(state.elo);
  const rankTitle = getRankTitle(roundedElo);
  const [copiedRank, setCopiedRank] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const topCrest = useMemo(() => {
    const unlocked = new Set(getProgression(state).unlockedItems);
    const crests = COIN_SHOP_ITEMS.filter((i) => i.category === 'crest' && unlocked.has(i.id));
    return crests.length > 0 ? crests[crests.length - 1] : null;
  }, [state.progression]);

  const handleShareRank = async () => {
    const crestLine = topCrest ? ` | Crest: ${topCrest.name}` : '';
    const text = `EloHabit Progress: ${roundedElo} Elo (${rankTitle}${crestLine}) | ${state.streak}-day streak | ${Math.round(displayedHonor)}% consistency`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My EloHabit Rank', text });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedRank(true);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedRank(false), 2200);
      }
    } catch {
      // Ignore canceled share dialog
    }
  };

  const last14Days = useMemo(() => {
    const map = new Map(state.history.map((h) => [h.date, h.outcome]));
    const days: { date: string; status: 'done' | 'missed' | 'empty' }[] = [];
    const parts = state.today.date.split('-').map(Number);
    const today =
      parts.length === 3 && parts.every((n) => Number.isFinite(n))
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (key === state.today.date) {
        const doneAny = Object.keys(state.today.completedDeltas).length > 0;
        days.push({ date: key, status: doneAny ? 'done' : 'empty' });
      } else {
        const outcome = map.get(key);
        if (outcome === 'consistent' || outcome === 'warmup' || outcome === 'freeze' || outcome === 'inn') {
          days.push({ date: key, status: 'done' });
        } else if (outcome === 'missed') {
          days.push({ date: key, status: 'missed' });
        } else {
          days.push({ date: key, status: 'empty' });
        }
      }
    }
    return days;
  }, [state.history, state.today.date, state.today.completedDeltas]);

  return (
    <div className="space-y-5 animate-panel-in">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
            {user?.displayName || 'Your Profile'}
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5 flex items-center gap-1.5">
            {role === 'member' ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-[var(--sage)]" />
                {syncStatus === 'synced' ? 'Synced to cloud' : 'Cloud account active'}
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                Guest mode (saved on this device)
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleShareRank()}
            className="min-h-[36px] px-3 rounded-xl calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedRank ? (
              <>
                <Check className="w-3.5 h-3.5 text-[var(--sage)]" />
                Copied!
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                Share
              </>
            )}
          </button>

          {role !== 'member' && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[36px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </header>

      {/* Main 3-Card Score Overview (Elo lives here cleanly!) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="calm-card rounded-2xl p-4 space-y-1">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
            Elo Rating
          </p>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="num text-[28px] font-semibold text-[var(--ink)]">{roundedElo}</span>
            <span className="px-2 py-0.5 rounded-full bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[11px] font-semibold">
              {rankTitle}
            </span>
            {topCrest && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[10.5px] font-semibold inline-flex items-center gap-1">
                <Award className="w-3 h-3" aria-hidden="true" />
                {topCrest.name}
              </span>
            )}
          </div>
          <p className="text-[12px] text-[var(--ink-muted)]">
            Grows every day you stay consistent
          </p>
        </div>

        <div className="calm-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
              Streak
            </p>
            <p className="num text-[28px] font-semibold text-[var(--amber)]">
              {state.streak} <span className="text-[14px] font-medium">days</span>
            </p>
            <p className="text-[12px] text-[var(--ink-muted)]">
              Best: {state.longestStreak} days
            </p>
          </div>
          <img
            src="/icons/streak-flame.webp"
            alt="Streak flame"
            width={44}
            height={44}
            className="w-11 h-11 object-contain shrink-0 select-none"
          />
        </div>

        <button
          type="button"
          onClick={onOpenHonorPage}
          className="calm-card card-hover-lift rounded-2xl p-4 text-left space-y-1 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
              Consistency
            </p>
            <ChevronRight className="w-4 h-4 text-[var(--ink-muted)]" />
          </div>
          <p className="num text-[28px] font-semibold text-[var(--ink)]">
            {Math.round(displayedHonor)}%
          </p>
          <p className="text-[12px] text-[var(--ink-muted)]">
            Tap to view full ring
          </p>
        </button>
      </div>

      {/* Last 14 Days Visual Consistency Strip */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Last 14 days</h2>
          <span className="text-[12px] text-[var(--ink-muted)]">
            {last14Days.filter((d) => d.status === 'done').length} active days
          </span>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {last14Days.map((day) => {
            const dayNum = Number(day.date.slice(-2));
            return (
              <div
                key={day.date}
                title={day.date}
                className={`h-9 rounded-xl border flex items-center justify-center text-[11.5px] font-medium num transition-ui ${
                  day.status === 'done'
                    ? 'bg-[var(--sage)] border-[var(--sage-strong)] text-[var(--ink-on-accent)] font-semibold'
                    : day.status === 'missed'
                    ? 'bg-[var(--terracotta-soft)] border-[var(--terracotta-border)] text-[var(--terracotta)]'
                    : 'bg-[var(--inset-well)] border-[var(--border-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                {dayNum}
              </div>
            );
          })}
        </div>
      </section>

      {/* Current Focus & Manage Habits */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Target className="w-5 h-5 text-[var(--sage)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[var(--ink-muted)]">Your current goal</p>
            <p className="text-[14.5px] font-semibold text-[var(--ink)] mt-0.5">
              {state.primaryBottleneck || 'Build steady daily habits'}
            </p>
            <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5">
              {state.assignedHabitIds.length} active daily habits
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onEditPlan}
          className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Manage habits
        </button>
      </section>
    </div>
  );
});
