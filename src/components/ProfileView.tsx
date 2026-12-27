import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  MessageCircle,
  Palette,
  Share2,
  SlidersHorizontal,
  Target,
  UserPlus,
  Users,
} from 'lucide-react';
import { getProfileCustomization } from '../data/profileCosmetics';
import { COIN_SHOP_ITEMS, getProgression } from '../engine/missionsEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import type { AuthRole } from '../services/permissions';
import { fetchFriendBundle, type FriendBundle } from '../services/socialService';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { ProfileCustomization, SyncStatus, UserState } from '../types';
import { FriendsHubModal } from './profile/FriendsHubModal';
import { FramedAvatar, ProfileBannerCard } from './profile/ProfileBannerCard';
import { ProfileStudioModal } from './profile/ProfileStudioModal';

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
  onSaveProfile: (next: ProfileCustomization) => Promise<{ ok: boolean; error?: string | null }>;
  onUnlockCosmetic: (
    unlockKey: string,
    itemName: string,
    cost: number
  ) => { ok: boolean; error?: string };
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
  onSaveProfile,
  onUnlockCosmetic,
}: ProfileViewProps) {
  const roundedElo = Math.round(state.elo);
  const rankTitle = getRankTitle(roundedElo);
  const prog = getProgression(state);
  const custom = useMemo(
    () => getProfileCustomization(state, user?.displayName, user?.avatarUrl),
    [state, user?.displayName, user?.avatarUrl]
  );

  const [copiedRank, setCopiedRank] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendsInitialTab, setFriendsInitialTab] = useState<'friends' | 'add' | 'requests'>('friends');
  const [friendBundle, setFriendBundle] = useState<FriendBundle>({
    friends: [],
    incoming: [],
    outgoing: [],
    unreadByFriend: {},
  });
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Quietly load friend counts & unread badges when signed in
  useEffect(() => {
    if (role !== 'member' || !user?.id) return;
    let active = true;
    void fetchFriendBundle(user.id).then((res) => {
      if (active && !res.error) {
        setFriendBundle(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, [role, user?.id]);

  const topCrest = useMemo(() => {
    const unlocked = new Set(getProgression(state).unlockedItems);
    const crests = COIN_SHOP_ITEMS.filter((i) => i.category === 'crest' && unlocked.has(i.id));
    return crests.length > 0 ? crests[crests.length - 1] : null;
  }, [state.progression]);

  const totalUnread = useMemo(
    () => Object.values(friendBundle.unreadByFriend).reduce((sum, n) => sum + n, 0),
    [friendBundle.unreadByFriend]
  );

  const handleShareRank = async () => {
    const handlePart = custom.username ? ` (@${custom.username})` : '';
    const crestLine = topCrest ? ` | Crest: ${topCrest.name}` : '';
    const text = `EloHabit${handlePart}: ${roundedElo} Elo (${rankTitle}${crestLine}) | ${state.streak}-day streak | ${Math.round(displayedHonor)}% consistency`;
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

  const openFriends = useCallback((initial: 'friends' | 'add' | 'requests') => {
    setFriendsInitialTab(initial);
    setFriendsOpen(true);
  }, []);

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
      {/* Upgraded Aesthetic Hero Profile Card (Banner + Live Effect + 3D Frame + Identity) */}
      <ProfileBannerCard
        displayName={custom.displayName}
        username={custom.username}
        bio={custom.bio}
        avatarUrl={custom.avatarDataUrl}
        bannerId={custom.bannerId}
        frameId={custom.frameId}
        effectId={custom.effectId}
        elo={state.elo}
        streak={state.streak}
        level={prog.level}
        topCrest={topCrest?.name ?? null}
        statusLine={
          role === 'member' ? (
            <>
              <Cloud className="w-3.5 h-3.5 text-[var(--sage)]" />
              <span>{syncStatus === 'synced' ? 'Synced to cloud' : 'Cloud account'}</span>
            </>
          ) : (
            <>
              <CloudOff className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              <span>Guest mode</span>
            </>
          )
        }
        headerActions={
          <>
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="min-h-[34px] px-3 rounded-xl bg-black/55 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Palette className="w-3.5 h-3.5" />
              Customize
            </button>
            <button
              type="button"
              onClick={() => void handleShareRank()}
              className="min-h-[34px] px-2.5 rounded-xl bg-black/55 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
              aria-label="Share rank"
            >
              {copiedRank ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied</span>
                </>
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
            </button>
          </>
        }
      />

      {/* Friends & Direct Messages Hub Card */}
      <section className="calm-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--sage-soft)] text-[var(--sage-strong)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-[14px] font-semibold text-[var(--ink)]">
                Friends & Messages
              </p>
              {friendBundle.incoming.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] text-[10.5px] font-bold">
                  {friendBundle.incoming.length} new request
                </span>
              )}
              {totalUnread > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[10.5px] font-bold inline-flex items-center gap-1">
                  <MessageCircle className="w-3 h-3" />
                  {totalUnread} unread
                </span>
              )}
            </div>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              {role === 'member'
                ? friendBundle.friends.length > 0
                  ? `${friendBundle.friends.length} friends connected. View profiles or chat.`
                  : 'Add friends by @username to view profiles and chat.'
                : 'Sign in to add friends, view their profiles, and message.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {friendBundle.friends.length > 0 && (
            <div className="hidden sm:flex items-center -space-x-2 mr-1">
              {friendBundle.friends.slice(0, 3).map((f) => (
                <FramedAvatar
                  key={f.id}
                  avatarUrl={f.profile.avatarUrl}
                  displayName={f.profile.displayName}
                  frameId={f.profile.frameId}
                  size="sm"
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => openFriends('friends')}
            className="min-h-[38px] px-3.5 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            Friends
          </button>
          <button
            type="button"
            onClick={() => openFriends('add')}
            className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add
          </button>
          {role !== 'member' && onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-semibold cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </section>

      {/* Main 3-Card Score Overview */}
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

      {/* Profile Studio Modal */}
      {studioOpen && (
        <ProfileStudioModal
          open={studioOpen}
          state={state}
          userId={role === 'member' ? user?.id : null}
          fallbackDisplayName={user?.displayName}
          fallbackAvatarUrl={user?.avatarUrl}
          onClose={() => setStudioOpen(false)}
          onSaveProfile={onSaveProfile}
          onUnlockCosmetic={onUnlockCosmetic}
        />
      )}

      {/* Friends & Direct Messaging Hub Modal */}
      {friendsOpen && (
        <FriendsHubModal
          open={friendsOpen}
          currentUserId={role === 'member' ? user?.id : null}
          currentUsername={custom.username}
          initialTab={friendsInitialTab}
          onClose={() => setFriendsOpen(false)}
          onSignIn={onSignIn}
          onOpenStudio={() => setStudioOpen(true)}
          onBundleChange={setFriendBundle}
        />
      )}
    </div>
  );
});
