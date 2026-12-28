import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Flame,
  MessageCircle,
  Search,
  Send,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  acceptFriendRequest,
  fetchConversationMessages,
  fetchFriendBundle,
  markMessagesRead,
  removeFriendship,
  searchUsersByQuery,
  sendDirectMessage,
  sendFriendRequest,
  subscribeToDirectMessages,
  subscribeToFriendships,
  type FriendBundle,
} from '../../services/socialService';
import type { DirectMessage, FriendshipRecord, PublicProfile } from '../../types';
import { FramedAvatar, ProfileBannerCard } from './ProfileBannerCard';

interface FriendsHubModalProps {
  open: boolean;
  currentUserId?: string | null;
  currentUsername?: string;
  initialTab?: 'friends' | 'add' | 'requests';
  onClose: () => void;
  onSignIn?: () => void;
  onOpenStudio?: () => void;
  onBundleChange?: (bundle: FriendBundle) => void;
}

type HubTab = 'friends' | 'add' | 'requests';

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const FriendsHubModal = memo(function FriendsHubModal({
  open,
  currentUserId,
  currentUsername,
  initialTab = 'friends',
  onClose,
  onSignIn,
  onOpenStudio,
  onBundleChange,
}: FriendsHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [bundle, setBundle] = useState<FriendBundle>({
    friends: [],
    incoming: [],
    outgoing: [],
    unreadByFriend: {},
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsSql, setNeedsSql] = useState(false);

  // Friends list filter + Add Friend search
  const [friendFilter, setFriendFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedOwnHandle, setCopiedOwnHandle] = useState(false);

  // Sub-views: View Friend Profile OR Direct Message Chat
  const [viewingFriend, setViewingFriend] = useState<FriendshipRecord | null>(null);
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);
  const [chatFriend, setChatFriend] = useState<FriendshipRecord | null>(null);
  const chatFriendRef = useRef<FriendshipRecord | null>(null);
  chatFriendRef.current = chatFriend;

  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [draftMessage, setDraftMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const loadBundle = useCallback(async () => {
    if (!currentUserId) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchFriendBundle(currentUserId);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
      setNeedsSql(Boolean(res.needsSchemaSetup));
      return;
    }
    setNeedsSql(false);
    setBundle(res.data);
    onBundleChange?.(res.data);
  }, [currentUserId, onBundleChange]);

  // Escape key close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (chatFriendRef.current || viewingFriend) {
          setChatFriend(null);
          setViewingFriend(null);
          setConfirmUnfriendId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, viewingFriend]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setViewingFriend(null);
    setChatFriend(null);
    setConfirmUnfriendId(null);
    setFriendFilter('');
    if (currentUserId) {
      void loadBundle();
    }
  }, [open, initialTab, currentUserId, loadBundle]);

  // Stable Realtime subscriptions for both Direct Messages & Friendships (no reconnect churn!)
  useEffect(() => {
    if (!open || !currentUserId) return;
    const unsubDm = subscribeToDirectMessages(currentUserId, (incomingMsg) => {
      const activeChat = chatFriendRef.current;
      if (activeChat && incomingMsg.senderId === activeChat.profile.userId) {
        setMessages((prev) =>
          prev.some((m) => m.id === incomingMsg.id) ? prev : [...prev, incomingMsg]
        );
        void markMessagesRead(currentUserId, activeChat.profile.userId);
      } else {
        setBundle((prev) => ({
          ...prev,
          unreadByFriend: {
            ...prev.unreadByFriend,
            [incomingMsg.senderId]: (prev.unreadByFriend[incomingMsg.senderId] ?? 0) + 1,
          },
        }));
      }
    });
    const unsubFs = subscribeToFriendships(currentUserId, () => {
      void loadBundle();
    });
    return () => {
      unsubDm();
      unsubFs();
    };
  }, [open, currentUserId, loadBundle]);

  // Load chat history & focus input when opening a conversation
  useEffect(() => {
    if (!chatFriend || !currentUserId) return;
    let active = true;
    setChatLoading(true);
    window.setTimeout(() => chatInputRef.current?.focus(), 120);
    void fetchConversationMessages(currentUserId, chatFriend.profile.userId).then((res) => {
      if (!active) return;
      setChatLoading(false);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setMessages(res.data);
      void markMessagesRead(currentUserId, chatFriend.profile.userId);
      setBundle((prev) => {
        const nextUnread = { ...prev.unreadByFriend };
        delete nextUnread[chatFriend.profile.userId];
        const next = { ...prev, unreadByFriend: nextUnread };
        onBundleChange?.(next);
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [chatFriend, currentUserId, onBundleChange]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const filteredFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase();
    if (!q) return bundle.friends;
    return bundle.friends.filter(
      (f) =>
        f.profile.displayName.toLowerCase().includes(q) ||
        (f.profile.username ?? '').toLowerCase().includes(q)
    );
  }, [bundle.friends, friendFilter]);

  if (!open) return null;

  const handleCopyOwnHandle = async () => {
    if (!currentUsername) return;
    try {
      await navigator.clipboard.writeText(`@${currentUsername}`);
      setCopiedOwnHandle(true);
      window.setTimeout(() => setCopiedOwnHandle(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentUserId || searchQuery.trim().length < 2) return;
    setSearching(true);
    setErrorMsg(null);
    const res = await searchUsersByQuery(searchQuery, currentUserId);
    setSearching(false);
    if (res.error) {
      setErrorMsg(res.error);
      setNeedsSql(Boolean(res.needsSchemaSetup));
      return;
    }
    setSearchResults(res.data);
  };

  const handleAddFriend = async (targetUserId: string) => {
    if (!currentUserId) return;
    setBusyId(targetUserId);
    const res = await sendFriendRequest(currentUserId, targetUserId);
    setBusyId(null);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
      return;
    }
    await loadBundle();
  };

  const handleAccept = async (friendshipId: string) => {
    setBusyId(friendshipId);
    const res = await acceptFriendRequest(friendshipId);
    setBusyId(null);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
      return;
    }
    await loadBundle();
  };

  const handleRemove = async (friendshipId: string) => {
    setBusyId(friendshipId);
    const res = await removeFriendship(friendshipId);
    setBusyId(null);
    setConfirmUnfriendId(null);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (viewingFriend?.id === friendshipId) setViewingFriend(null);
    if (chatFriend?.id === friendshipId) setChatFriend(null);
    await loadBundle();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !chatFriend || !draftMessage.trim() || sendingMsg) return;
    const text = draftMessage.trim();
    setDraftMessage('');
    setSendingMsg(true);
    const res = await sendDirectMessage(currentUserId, chatFriend.profile.userId, text);
    setSendingMsg(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Could not send message.');
      setDraftMessage(text);
      return;
    }
    setMessages((prev) => (prev.some((m) => m.id === res.data!.id) ? prev : [...prev, res.data!]));
  };

  const getRelationState = (targetId: string): 'friend' | 'incoming' | 'outgoing' | 'none' => {
    if (bundle.friends.some((f) => f.profile.userId === targetId)) return 'friend';
    if (bundle.incoming.some((f) => f.profile.userId === targetId)) return 'incoming';
    if (bundle.outgoing.some((f) => f.profile.userId === targetId)) return 'outgoing';
    return 'none';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Friends & Messages"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-in w-full sm:max-w-lg h-[88dvh] sm:h-[82dvh] bg-[var(--surface-solid)] border border-[var(--border-strong)] rounded-t-3xl sm:rounded-3xl shadow-[var(--shadow-modal)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {(viewingFriend || chatFriend) && (
              <button
                type="button"
                onClick={() => {
                  setViewingFriend(null);
                  setChatFriend(null);
                  setConfirmUnfriendId(null);
                }}
                className="w-8 h-8 rounded-full bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink)] cursor-pointer shrink-0"
                aria-label="Back to friends"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            {chatFriend ? (
              <button
                type="button"
                onClick={() => {
                  setViewingFriend(chatFriend);
                  setChatFriend(null);
                }}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                title="View profile"
              >
                <FramedAvatar
                  avatarUrl={chatFriend.profile.avatarUrl}
                  displayName={chatFriend.profile.displayName}
                  frameId={chatFriend.profile.frameId}
                  size="sm"
                />
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-semibold text-[var(--ink)] truncate group-hover:text-[var(--sage-strong)] transition-colors">
                    {chatFriend.profile.displayName}
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)] truncate">
                    {chatFriend.profile.username ? `@${chatFriend.profile.username}` : 'Tap to view profile'}
                  </p>
                </div>
              </button>
            ) : (
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold text-[var(--ink)] truncate">
                  {viewingFriend ? viewingFriend.profile.displayName : 'Friends & Messages'}
                </h2>
                <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                  {viewingFriend ? 'Friend profile' : `${bundle.friends.length} friends`}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            aria-label="Close friends hub"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* GUEST GATE */}
        {!currentUserId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-strong)] flex items-center justify-center">
              <Users className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h3 className="text-[16px] font-semibold text-[var(--ink)]">
                Sign in to unlock Friends & Chat
              </h3>
              <p className="text-[13px] text-[var(--ink-secondary)]">
                Add friends by @username, compare streaks, view their custom banners and 3D frames, and message each other.
              </p>
            </div>
            {onSignIn && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="min-h-[42px] px-6 rounded-xl calm-btn-primary text-[13.5px] font-semibold cursor-pointer"
              >
                Sign in now
              </button>
            )}
          </div>
        ) : chatFriend ? (
          /* DIRECT MESSAGE CHAT VIEW */
          <>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[var(--surface)]/40">
              {chatLoading ? (
                <p className="text-center text-[12.5px] text-[var(--ink-muted)] py-8">
                  Loading messages...
                </p>
              ) : messages.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <div className="flex justify-center">
                    <FramedAvatar
                      avatarUrl={chatFriend.profile.avatarUrl}
                      displayName={chatFriend.profile.displayName}
                      frameId={chatFriend.profile.frameId}
                      size="lg"
                    />
                  </div>
                  <p className="text-[14px] font-semibold text-[var(--ink)] pt-2">
                    Say hello to {chatFriend.profile.displayName}
                  </p>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    Keep each other accountable and protect your streaks.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-[13.5px] leading-relaxed break-words ${
                          mine
                            ? 'bg-[var(--sage)] text-[var(--ink-on-accent)] rounded-br-md'
                            : 'bg-[var(--elevated)] border border-[var(--border-subtle)] text-[var(--ink)] rounded-bl-md'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <span className="text-[10px] text-[var(--ink-muted)] mt-1 px-1">
                        {formatShortTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => void handleSendMessage(e)}
              className="p-3 border-t border-[var(--border-subtle)] bg-[var(--elevated)] flex items-center gap-2 shrink-0"
            >
              <input
                ref={chatInputRef}
                type="text"
                maxLength={1000}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                placeholder={`Message ${chatFriend.profile.displayName}...`}
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[13.5px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
              />
              <button
                type="submit"
                disabled={sendingMsg || !draftMessage.trim()}
                className="w-11 h-11 rounded-xl calm-btn-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : viewingFriend ? (
          /* VIEW FRIEND FULL PROFILE */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            <ProfileBannerCard
              displayName={viewingFriend.profile.displayName}
              username={viewingFriend.profile.username}
              bio={viewingFriend.profile.bio}
              avatarUrl={viewingFriend.profile.avatarUrl}
              bannerId={viewingFriend.profile.bannerId}
              frameId={viewingFriend.profile.frameId}
              effectId={viewingFriend.profile.effectId}
              elo={viewingFriend.profile.elo}
              streak={viewingFriend.profile.streak}
              level={viewingFriend.profile.level}
              topCrest={viewingFriend.profile.topCrest}
            />

            <div className="grid grid-cols-3 gap-2.5">
              <div className="calm-card rounded-2xl p-3 text-center">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Elo
                </p>
                <p className="num text-[20px] font-semibold text-[var(--ink)] mt-0.5">
                  {viewingFriend.profile.elo}
                </p>
              </div>
              <div className="calm-card rounded-2xl p-3 text-center">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Best Streak
                </p>
                <p className="num text-[20px] font-semibold text-[var(--amber)] mt-0.5">
                  {viewingFriend.profile.longestStreak}d
                </p>
              </div>
              <div className="calm-card rounded-2xl p-3 text-center">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  Consistency
                </p>
                <p className="num text-[20px] font-semibold text-[var(--sage-strong)] mt-0.5">
                  {viewingFriend.profile.honor}%
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setChatFriend(viewingFriend);
                  setViewingFriend(null);
                }}
                className="flex-1 min-h-[42px] rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                Send Message
              </button>

              {confirmUnfriendId === viewingFriend.id ? (
                <button
                  type="button"
                  disabled={busyId === viewingFriend.id}
                  onClick={() => void handleRemove(viewingFriend.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-red-600 text-white text-[12.5px] font-semibold cursor-pointer"
                >
                  Confirm Unfriend
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmUnfriendId(viewingFriend.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--terracotta-soft)] text-[var(--terracotta)] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserMinus className="w-4 h-4" />
                  Unfriend
                </button>
              )}
            </div>
          </div>
        ) : (
          /* MAIN TABS: FRIENDS | ADD FRIEND | REQUESTS */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {!currentUsername && onOpenStudio && (
              <div className="rounded-2xl p-3.5 bg-[var(--sage-soft)] border border-[var(--sage)]/25 flex items-center justify-between gap-3">
                <p className="text-[12px] text-[var(--sage-strong)] font-medium">
                  Set your unique <strong>@username</strong> so friends can search and add you.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStudio();
                  }}
                  className="px-3 py-1.5 rounded-xl calm-btn-primary text-[11.5px] font-semibold shrink-0 cursor-pointer"
                >
                  Set @name
                </button>
              </div>
            )}

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--inset-well)]">
              <button
                type="button"
                onClick={() => setTab('friends')}
                className={`min-h-[36px] rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'friends'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Friends ({bundle.friends.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('add')}
                className={`min-h-[36px] rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'add'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={`min-h-[36px] rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'requests'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Requests
                {bundle.incoming.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] text-[10px] font-bold">
                    {bundle.incoming.length}
                  </span>
                )}
              </button>
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--terracotta-soft)] text-[var(--terracotta)] text-[12.5px] font-medium">
                {errorMsg}
                {needsSql && (
                  <p className="text-[11.5px] mt-1 opacity-90">
                    Open your Supabase Dashboard, open SQL Editor, and run the file{' '}
                    <code>supabase/social_upgrade.sql</code> once.
                  </p>
                )}
              </div>
            )}

            {/* FRIENDS LIST */}
            {tab === 'friends' && (
              <div className="space-y-2.5">
                {bundle.friends.length >= 4 && (
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={friendFilter}
                      onChange={(e) => setFriendFilter(e.target.value)}
                      placeholder="Filter friends..."
                      className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
                    />
                  </div>
                )}

                {loading ? (
                  <p className="text-center text-[13px] text-[var(--ink-muted)] py-8">
                    Loading friends...
                  </p>
                ) : filteredFriends.length === 0 ? (
                  <div className="text-center py-10 space-y-2.5">
                    <p className="text-[14.5px] font-semibold text-[var(--ink)]">
                      {bundle.friends.length === 0 ? 'No friends yet' : 'No matching friends'}
                    </p>
                    {bundle.friends.length === 0 && (
                      <>
                        <p className="text-[12.5px] text-[var(--ink-muted)] max-w-xs mx-auto">
                          Search your friends by their @username to view their custom profile, compare Elo, and message each other.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('add')}
                          className="mt-1 min-h-[38px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-4 h-4" />
                          Find a Friend
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  filteredFriends.map((f) => {
                    const unread = bundle.unreadByFriend[f.profile.userId] ?? 0;
                    return (
                      <div
                        key={f.id}
                        className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setViewingFriend(f)}
                          className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <FramedAvatar
                            avatarUrl={f.profile.avatarUrl}
                            displayName={f.profile.displayName}
                            frameId={f.profile.frameId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                              {f.profile.displayName}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                              {f.profile.username && <span>@{f.profile.username}</span>}
                              <span className="inline-flex items-center gap-0.5 text-[var(--sage-strong)] font-semibold num">
                                <Trophy className="w-3 h-3" />
                                {f.profile.elo}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[var(--amber)] font-semibold num">
                                <Flame className="w-3 h-3" />
                                {f.profile.streak}d
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setChatFriend(f)}
                            className="min-h-[34px] px-3 rounded-xl calm-btn-primary text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Chat</span>
                            {unread > 0 && (
                              <span className="ml-0.5 px-1.5 rounded-full bg-white text-emerald-700 text-[10px] font-bold">
                                {unread}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingFriend(f)}
                            className="min-h-[34px] px-2.5 rounded-xl calm-btn-secondary text-[11.5px] font-medium cursor-pointer"
                          >
                            Profile
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* ADD FRIEND TAB */}
            {tab === 'add' && (
              <div className="space-y-3">
                {currentUsername && (
                  <div className="calm-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[var(--ink-muted)]">Your handle</p>
                      <p className="text-[13px] font-semibold text-[var(--ink)] truncate">
                        @{currentUsername}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyOwnHandle()}
                      className="min-h-[32px] px-3 rounded-xl calm-btn-secondary text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedOwnHandle ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--sage)]" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                )}

                <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search @username or name..."
                      className="w-full min-h-[42px] pl-9 pr-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[13.5px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching || searchQuery.trim().length < 2}
                    className="min-h-[42px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {searching ? '...' : 'Search'}
                  </button>
                </form>

                {searchResults.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--ink-muted)] text-center py-6">
                    Type at least 2 letters of a friend&apos;s @username or name to find them.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {searchResults.map((person) => {
                      const rel = getRelationState(person.userId);
                      const incomingRec = bundle.incoming.find(
                        (r) => r.profile.userId === person.userId
                      );
                      return (
                        <div
                          key={person.userId}
                          className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <FramedAvatar
                              avatarUrl={person.avatarUrl}
                              displayName={person.displayName}
                              frameId={person.frameId}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                                {person.displayName}
                              </p>
                              <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                                {person.username ? `@${person.username}` : 'Member'} · {person.elo} Elo
                              </p>
                            </div>
                          </div>

                          {rel === 'friend' ? (
                            <span className="px-2.5 py-1 rounded-xl bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[11.5px] font-semibold">
                              Friends
                            </span>
                          ) : rel === 'outgoing' ? (
                            <span className="px-2.5 py-1 rounded-xl bg-[var(--inset-well)] text-[var(--ink-muted)] text-[11.5px] font-semibold">
                              Pending
                            </span>
                          ) : rel === 'incoming' && incomingRec ? (
                            <button
                              type="button"
                              disabled={busyId === incomingRec.id}
                              onClick={() => void handleAccept(incomingRec.id)}
                              className="min-h-[34px] px-3 rounded-xl calm-btn-primary text-[11.5px] font-semibold cursor-pointer"
                            >
                              Accept
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === person.userId}
                              onClick={() => void handleAddFriend(person.userId)}
                              className="min-h-[34px] px-3 rounded-xl calm-btn-primary text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Add
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* REQUESTS TAB */}
            {tab === 'requests' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Incoming Requests ({bundle.incoming.length})
                  </p>
                  {bundle.incoming.length === 0 ? (
                    <p className="text-[12.5px] text-[var(--ink-muted)] py-2">
                      No incoming friend requests right now.
                    </p>
                  ) : (
                    bundle.incoming.map((req) => (
                      <div
                        key={req.id}
                        className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FramedAvatar
                            avatarUrl={req.profile.avatarUrl}
                            displayName={req.profile.displayName}
                            frameId={req.profile.frameId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                              {req.profile.displayName}
                            </p>
                            <p className="text-[11.5px] text-[var(--ink-muted)]">
                              {req.profile.username ? `@${req.profile.username}` : 'Member'} ·{' '}
                              {req.profile.elo} Elo
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleAccept(req.id)}
                            className="min-h-[34px] px-3 rounded-xl calm-btn-primary text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleRemove(req.id)}
                            className="min-h-[34px] px-2.5 rounded-xl calm-btn-secondary text-[11.5px] font-medium cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {bundle.outgoing.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                      Sent Requests ({bundle.outgoing.length})
                    </p>
                    {bundle.outgoing.map((req) => (
                      <div
                        key={req.id}
                        className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FramedAvatar
                            avatarUrl={req.profile.avatarUrl}
                            displayName={req.profile.displayName}
                            frameId={req.profile.frameId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
                              {req.profile.displayName}
                            </p>
                            <p className="text-[11.5px] text-[var(--ink-muted)]">
                              Waiting for response
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void handleRemove(req.id)}
                          className="min-h-[34px] px-3 rounded-xl calm-btn-secondary text-[11.5px] font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
