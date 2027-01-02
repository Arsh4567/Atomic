import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Flag,
  Flame,
  MessageCircle,
  Search,
  Send,
  Swords,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  acceptFriendRequest,
  blockUser,
  fetchBlockedUsers,
  fetchConversationMessages,
  fetchFriendBundle,
  markMessagesRead,
  removeFriendship,
  REPORT_REASONS,
  reportUser,
  searchUsersByQuery,
  sendDirectMessage,
  sendFriendRequest,
  subscribeToDirectMessages,
  subscribeToFriendships,
  unblockUser,
  type BlockedUser,
  type FriendBundle,
  type ReportReason,
} from '../../services/socialService';
import type { DirectMessage, FriendshipRecord, PublicProfile, UserState } from '../../types';
import { notifyFriendPush } from '../../services/pushService';
import { useDialog } from '../../hooks/useDialog';
import { FriendDuelsPanel } from './FriendDuelsPanel';
import { FramedAvatar, ProfileBannerCard } from './ProfileBannerCard';

interface FriendsHubModalProps {
  open: boolean;
  currentUserId?: string | null;
  currentUsername?: string;
  userState?: UserState;
  initialTab?: 'friends' | 'duels' | 'add' | 'requests';
  onClose: () => void;
  onSignIn?: () => void;
  onOpenStudio?: () => void;
  onBundleChange?: (bundle: FriendBundle) => void;
  onPendingDuelsChange?: (count: number) => void;
}

type HubTab = 'friends' | 'duels' | 'add' | 'requests';

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const FriendsHubModal = memo(function FriendsHubModal({
  open,
  currentUserId,
  currentUsername,
  userState,
  initialTab = 'friends',
  onClose,
  onSignIn,
  onOpenStudio,
  onBundleChange,
  onPendingDuelsChange,
}: FriendsHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [bundle, setBundle] = useState<FriendBundle>({
    friends: [],
    incoming: [],
    outgoing: [],
    unreadByFriend: {},
  });
  const [pendingDuelsCount, setPendingDuelsCount] = useState(0);
  const [duelFriendId, setDuelFriendId] = useState<string | null>(null);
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
  const [safetyStep, setSafetyStep] = useState<'block' | 'report' | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const panelRef = useRef<HTMLDivElement | null>(null);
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

  const backToList = () => {
    setChatFriend(null);
    setViewingFriend(null);
    setConfirmUnfriendId(null);
    setSafetyStep(null);
  };
  useDialog(open, panelRef, () => {
    if (chatFriend || viewingFriend) backToList();
    else onClose();
  });

  // A message about one person should not follow the user to the next screen
  useEffect(() => {
    setSafetyStep(null);
    setReportDetails('');
    setErrorMsg(null);
  }, [viewingFriend?.profile.userId, chatFriend?.profile.userId, tab]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setViewingFriend(null);
    setChatFriend(null);
    setDuelFriendId(null);
    setConfirmUnfriendId(null);
    setFriendFilter('');
    setNotice(null);
    if (currentUserId) {
      void loadBundle();
      void fetchBlockedUsers(currentUserId).then(setBlocked);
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

  const handleBlock = async () => {
    if (!currentUserId || !viewingFriend) return;
    const { userId, displayName, username } = viewingFriend.profile;
    setBusyId(userId);
    const res = await blockUser(currentUserId, {
      userId,
      label: username ? `${displayName} (@${username})` : displayName,
    });
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not block this person.');
      return;
    }
    setSearchResults((prev) => prev.filter((p) => p.userId !== userId));
    backToList();
    setNotice(`${displayName} is blocked.`);
    await loadBundle();
    setBlocked(await fetchBlockedUsers(currentUserId));
  };

  const handleUnblock = async (userId: string) => {
    if (!currentUserId) return;
    setBusyId(userId);
    const res = await unblockUser(currentUserId, userId);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not unblock this person.');
      return;
    }
    setBlocked((prev) => prev.filter((b) => b.userId !== userId));
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !viewingFriend) return;
    const { userId } = viewingFriend.profile;
    setBusyId(userId);
    const res = await reportUser(currentUserId, userId, reportReason, reportDetails);
    setBusyId(null);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not send the report.');
      return;
    }
    setSafetyStep(null);
    setReportDetails('');
    setNotice('Thank you. Your report was sent.');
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
    void notifyFriendPush(chatFriend.profile.userId, 'dm');
  };

  const getRelationState = (targetId: string): 'friend' | 'incoming' | 'outgoing' | 'none' => {
    if (bundle.friends.some((f) => f.profile.userId === targetId)) return 'friend';
    if (bundle.incoming.some((f) => f.profile.userId === targetId)) return 'incoming';
    if (bundle.outgoing.some((f) => f.profile.userId === targetId)) return 'outgoing';
    return 'none';
  };

  // In <body>, so it covers the navigation bar
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Friends & Messages"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="outline-none animate-sheet-in w-full sm:max-w-lg h-[88dvh] sm:h-[82dvh] bg-[var(--surface-solid)] border border-[var(--border-strong)] rounded-t-3xl sm:rounded-3xl shadow-[var(--shadow-modal)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {(viewingFriend || chatFriend) && (
              <button
                type="button"
                onClick={backToList}
                className="w-11 h-11 rounded-full bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink)] cursor-pointer shrink-0"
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
                  <p className="text-[12px] text-[var(--ink-muted)] truncate">
                    {chatFriend.profile.username ? `@${chatFriend.profile.username}` : 'Tap to view profile'}
                  </p>
                </div>
              </button>
            ) : (
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold text-[var(--ink)] truncate">
                  {viewingFriend ? viewingFriend.profile.displayName : 'Friends & Messages'}
                </h2>
                <p className="text-[12px] text-[var(--ink-muted)] truncate">
                  {viewingFriend ? 'Profile' : `${bundle.friends.length} ${bundle.friends.length === 1 ? 'friend' : 'friends'}`}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-full bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            aria-label="Close friends hub"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(errorMsg || notice) && (
          <p
            role={errorMsg ? 'alert' : 'status'}
            className={`px-4 sm:px-5 py-2.5 text-[13px] font-medium shrink-0 ${
              errorMsg
                ? 'bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
                : 'bg-[var(--sage-soft)] text-[var(--sage-strong)]'
            }`}
          >
            {errorMsg ?? notice}
            {errorMsg && needsSql && ' Friends are temporarily unavailable. Please try again later.'}
          </p>
        )}

        {/* GUEST GATE */}
        {!currentUserId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[var(--sage-soft)] text-[var(--sage-strong)] flex items-center justify-center">
              <Users className="w-7 h-7" />
            </div>
            <h3 className="text-[16px] font-semibold text-[var(--ink)] max-w-xs">
              Sign in to add friends
            </h3>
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
                            ? 'bg-[var(--sage-strong)] text-[var(--ink-on-accent)] rounded-br-md'
                            : 'bg-[var(--elevated)] border border-[var(--border-subtle)] text-[var(--ink)] rounded-bl-md'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <span className="text-[12px] text-[var(--ink-muted)] mt-1 px-1">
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
                aria-label={`Message ${chatFriend.profile.displayName}`}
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
                <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                  Elo
                </p>
                <p className="num text-[20px] font-semibold text-[var(--ink)] mt-0.5">
                  {viewingFriend.profile.elo}
                </p>
              </div>
              <div className="calm-card rounded-2xl p-3 text-center">
                <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                  Best Streak
                </p>
                <p className="num text-[20px] font-semibold text-[var(--amber)] mt-0.5">
                  {viewingFriend.profile.longestStreak}d
                </p>
              </div>
              <div className="calm-card rounded-2xl p-3 text-center">
                <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
                  Consistency
                </p>
                <p className="num text-[20px] font-semibold text-[var(--sage-strong)] mt-0.5">
                  {viewingFriend.profile.honor}%
                </p>
              </div>
            </div>

            {getRelationState(viewingFriend.profile.userId) === 'friend' && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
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

              {userState && (
                <button
                  type="button"
                  onClick={() => {
                    setDuelFriendId(viewingFriend.profile.userId);
                    setViewingFriend(null);
                    setTab('duels');
                  }}
                  className="min-h-[42px] px-4 rounded-xl calm-btn-secondary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Swords className="w-4 h-4" aria-hidden="true" />
                  Duel
                </button>
              )}

              {confirmUnfriendId === viewingFriend.id ? (
                <button
                  type="button"
                  disabled={busyId === viewingFriend.id}
                  onClick={() => void handleRemove(viewingFriend.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[12.5px] font-semibold cursor-pointer"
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
            )}

            <div className="border-t border-[var(--border-subtle)] pt-3">
              {safetyStep === null && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSafetyStep('report')}
                    className="min-h-[44px] px-3 rounded-xl text-[13.5px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--elevated)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Flag className="w-4 h-4" aria-hidden="true" />
                    Report
                  </button>
                  <button
                    type="button"
                    onClick={() => setSafetyStep('block')}
                    className="min-h-[44px] px-3 rounded-xl text-[13.5px] font-medium text-[var(--terracotta)] hover:bg-[var(--elevated)] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Ban className="w-4 h-4" aria-hidden="true" />
                    Block
                  </button>
                </div>
              )}

              {safetyStep === 'block' && (
                <div className="space-y-3">
                  <p className="text-[14px] text-[var(--ink-secondary)]">
                    Block {viewingFriend.profile.displayName}? You will not see each other or be able to send
                    messages. They are not told.
                  </p>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleBlock()}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Block
                    </button>
                    <button
                      type="button"
                      onClick={() => setSafetyStep(null)}
                      className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {safetyStep === 'report' && (
                <form onSubmit={(e) => void handleReport(e)} className="space-y-3">
                  <div>
                    <label htmlFor="report-reason" className="block text-[13px] font-medium text-[var(--ink-secondary)] mb-1.5">
                      What is wrong?
                    </label>
                    <select
                      id="report-reason"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value as ReportReason)}
                      className="calm-input w-full min-h-[46px] rounded-xl px-3 text-[14px]"
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="report-details" className="block text-[13px] font-medium text-[var(--ink-secondary)] mb-1.5">
                      Details (optional)
                    </label>
                    <textarea
                      id="report-details"
                      rows={3}
                      maxLength={500}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      className="calm-input w-full rounded-xl px-3 py-2.5 text-[14px]"
                    />
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="submit"
                      disabled={busyId !== null}
                      className="min-h-[44px] px-4 rounded-xl calm-btn-primary text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Send report
                    </button>
                    <button
                      type="button"
                      onClick={() => setSafetyStep(null)}
                      className="min-h-[44px] px-4 rounded-xl calm-btn-secondary text-[13.5px] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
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
                  className="px-3 py-1.5 rounded-xl calm-btn-primary text-[12px] font-semibold shrink-0 cursor-pointer"
                >
                  Set @name
                </button>
              </div>
            )}

            {/* Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[var(--inset-well)]">
              <button
                type="button"
                onClick={() => setTab('friends')}
                className={`min-h-[42px] px-1.5 rounded-xl text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  tab === 'friends'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Users className="hidden sm:block w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Friends</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('duels')}
                className={`min-h-[42px] px-1.5 rounded-xl text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  tab === 'duels'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Swords className="hidden sm:block w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Duels</span>
                {pendingDuelsCount > 0 && (
                  <span className="px-1.5 rounded-full bg-[var(--amber)] text-[var(--ink-on-accent)] text-[10.5px] font-bold shrink-0">
                    {pendingDuelsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('add')}
                className={`min-h-[42px] px-1.5 rounded-xl text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  tab === 'add'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <UserPlus className="hidden sm:block w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Add</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={`min-h-[42px] px-1.5 rounded-xl text-[11.5px] sm:text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  tab === 'requests'
                    ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <UserCheck className="hidden sm:block w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Requests</span>
                {bundle.incoming.length > 0 && (
                  <span className="px-1.5 rounded-full bg-[var(--sage-strong)] text-[var(--ink-on-accent)] text-[10.5px] font-bold shrink-0">
                    {bundle.incoming.length}
                  </span>
                )}
              </button>
            </div>

            {/* DUELS TAB */}
            {tab === 'duels' && userState && (
              <FriendDuelsPanel
                currentUserId={currentUserId}
                userState={userState}
                friends={bundle.friends}
                preselectedFriendId={duelFriendId}
                onClearPreselected={() => setDuelFriendId(null)}
                onPendingCountChange={(count) => {
                  setPendingDuelsCount(count);
                  onPendingDuelsChange?.(count);
                }}
                onNeedFriends={() => setTab('add')}
              />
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
                      aria-label="Filter friends"
                      placeholder="Filter friends"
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
                      <button
                        type="button"
                        onClick={() => setTab('add')}
                        className="mt-1 min-h-[38px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        Find a Friend
                      </button>
                    )}
                  </div>
                ) : (
                  filteredFriends.map((f) => {
                    const unread = bundle.unreadByFriend[f.profile.userId] ?? 0;
                    return (
                      <div
                        key={f.id}
                        className="calm-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setViewingFriend(f)}
                          className="flex items-center gap-3 min-w-0 text-left flex-1 basis-[200px] cursor-pointer"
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
                            <div className="flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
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

                        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                          {userState && (
                            <button
                              type="button"
                              onClick={() => {
                                setDuelFriendId(f.profile.userId);
                                setTab('duels');
                              }}
                              aria-label={`Duel ${f.profile.displayName}`}
                              className="min-h-[40px] px-2.5 rounded-xl calm-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Duel</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setChatFriend(f)}
                            className="min-h-[40px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Chat</span>
                            {unread > 0 && (
                              <span className="ml-0.5 px-1.5 rounded-full bg-[var(--sage-strong)] text-[var(--ink-on-accent)] text-[12px] font-bold">
                                {unread}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingFriend(f)}
                            className="min-h-[40px] px-2.5 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer"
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
                      <p className="text-[12px] text-[var(--ink-muted)]">Your handle</p>
                      <p className="text-[13px] font-semibold text-[var(--ink)] truncate">
                        @{currentUsername}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyOwnHandle()}
                      className="min-h-[32px] px-3 rounded-xl calm-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedOwnHandle ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[var(--sage-strong)]" />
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
                      aria-label="Search people"
                      placeholder="Username or name"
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
                          <button
                            type="button"
                            onClick={() =>
                              setViewingFriend({
                                id: person.userId,
                                requesterId: person.userId,
                                addresseeId: currentUserId,
                                status: 'pending',
                                createdAt: '',
                                profile: person,
                              })
                            }
                            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                          >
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
                              <p className="text-[12px] text-[var(--ink-muted)] truncate">
                                {person.username ? `@${person.username}` : 'Member'} · {person.elo} Elo
                              </p>
                            </div>
                          </button>

                          {rel === 'friend' ? (
                            <span className="px-2.5 py-1 rounded-xl bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[12px] font-semibold">
                              Friends
                            </span>
                          ) : rel === 'outgoing' ? (
                            <span className="px-2.5 py-1 rounded-xl bg-[var(--inset-well)] text-[var(--ink-muted)] text-[12px] font-semibold">
                              Pending
                            </span>
                          ) : rel === 'incoming' && incomingRec ? (
                            <button
                              type="button"
                              disabled={busyId === incomingRec.id}
                              onClick={() => void handleAccept(incomingRec.id)}
                              className="min-h-[40px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer"
                            >
                              Accept
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === person.userId}
                              onClick={() => void handleAddFriend(person.userId)}
                              className="min-h-[40px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                  <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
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
                        <button
                          type="button"
                          onClick={() => setViewingFriend(req)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                        >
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
                            <p className="text-[12px] text-[var(--ink-muted)]">
                              {req.profile.username ? `@${req.profile.username}` : 'Member'} ·{' '}
                              {req.profile.elo} Elo
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleAccept(req.id)}
                            className="min-h-[40px] px-3 rounded-xl calm-btn-primary text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleRemove(req.id)}
                            className="min-h-[40px] px-2.5 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer"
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
                    <p className="text-[12px] font-semibold text-[var(--ink-muted)]">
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
                            <p className="text-[12px] text-[var(--ink-muted)]">
                              Waiting for response
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => void handleRemove(req.id)}
                          className="min-h-[40px] px-3 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {blocked.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[13px] font-semibold text-[var(--ink-secondary)]">Blocked</p>
                    {blocked.map((b) => (
                      <div key={b.userId} className="calm-card rounded-2xl p-3 flex items-center justify-between gap-3">
                        <span className="text-[14px] text-[var(--ink)] truncate">{b.label}</span>
                        <button
                          type="button"
                          disabled={busyId === b.userId}
                          onClick={() => void handleUnblock(b.userId)}
                          className="min-h-[40px] px-3 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer shrink-0"
                        >
                          Unblock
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
    </div>,
    document.body
  );
});
