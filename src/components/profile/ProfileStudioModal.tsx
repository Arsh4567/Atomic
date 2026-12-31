import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Coins,
  Image as ImageIcon,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react';
import {
  cosmeticUnlockKey,
  getProfileCustomization,
  isCosmeticUnlocked,
  PROFILE_BANNERS,
  PROFILE_EFFECTS,
  PROFILE_FRAMES,
  sanitizeUsername,
  validateUsername,
} from '../../data/profileCosmetics';
import { getProgression } from '../../engine/missionsEngine';
import { checkUsernameAvailability } from '../../services/socialService';
import { useDialog } from '../../hooks/useDialog';
import type { ProfileCustomization, ProfileEffectId, UserState } from '../../types';
import { FramedAvatar, ProfileBannerCard, ProfileEffectOverlay } from './ProfileBannerCard';

interface ProfileStudioModalProps {
  open: boolean;
  state: UserState;
  userId?: string | null;
  fallbackDisplayName?: string | null;
  fallbackAvatarUrl?: string | null;
  onClose: () => void;
  onSaveProfile: (next: ProfileCustomization) => Promise<{ ok: boolean; error?: string | null }>;
  onUnlockCosmetic: (
    unlockKey: string,
    itemName: string,
    cost: number
  ) => { ok: boolean; error?: string };
}

type StudioTab = 'identity' | 'banners' | 'frames' | 'effects';
type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

/** Compress an uploaded image file to a crisp 256x256 square WebP/JPEG data URL (< 35KB). */
async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas unavailable'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/webp', 0.8);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        }
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image file.'));
    };
    img.src = url;
  });
}

export const ProfileStudioModal = memo(function ProfileStudioModal({
  open,
  state,
  userId,
  fallbackDisplayName,
  fallbackAvatarUrl,
  onClose,
  onSaveProfile,
  onUnlockCosmetic,
}: ProfileStudioModalProps) {
  const initial = getProfileCustomization(state, fallbackDisplayName, fallbackAvatarUrl);
  const [tab, setTab] = useState<StudioTab>('banners');
  const [draft, setDraft] = useState<ProfileCustomization>(initial);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialog(open, panelRef, onClose);

  // Live debounced @username availability check
  useEffect(() => {
    if (!open) return;
    const raw = draft.username.trim();
    if (!raw) {
      setUsernameStatus('idle');
      return;
    }
    const check = validateUsername(raw);
    if (!check.valid) {
      setUsernameStatus('invalid');
      return;
    }
    if (!userId) {
      setUsernameStatus('available');
      return;
    }
    let active = true;
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(check.clean, userId).then((res) => {
        if (!active) return;
        setUsernameStatus(res.available ? 'available' : 'taken');
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, draft.username, userId]);

  if (!open) return null;

  const prog = getProgression(state);
  const selectedBanner = PROFILE_BANNERS.find((b) => b.id === draft.bannerId) ?? PROFILE_BANNERS[0];
  const selectedFrame = PROFILE_FRAMES.find((f) => f.id === draft.frameId) ?? PROFILE_FRAMES[1];
  const selectedEffect = PROFILE_EFFECTS.find((e) => e.id === draft.effectId) ?? PROFILE_EFFECTS[1];

  const bannerUnlocked = isCosmeticUnlocked(state, 'banner', selectedBanner.id, selectedBanner.cost);
  const frameUnlocked = isCosmeticUnlocked(state, 'frame', selectedFrame.id, selectedFrame.cost);
  const effectUnlocked = isCosmeticUnlocked(state, 'effect', selectedEffect.id, selectedEffect.cost);

  const ownedBannersCount = PROFILE_BANNERS.filter((b) =>
    isCosmeticUnlocked(state, 'banner', b.id, b.cost)
  ).length;
  const ownedFramesCount = PROFILE_FRAMES.filter((f) =>
    isCosmeticUnlocked(state, 'frame', f.id, f.cost)
  ).length;
  const ownedEffectsCount = PROFILE_EFFECTS.filter((e) =>
    isCosmeticUnlocked(state, 'effect', e.id, e.cost)
  ).length;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ kind: 'err', text: 'Please pick a photo file (JPG, PNG, or WebP).' });
      return;
    }
    try {
      const compressed = await compressAvatarFile(file);
      setDraft((prev) => ({ ...prev, avatarDataUrl: compressed }));
      setFeedback({ kind: 'ok', text: 'Photo ready! Tap Save Profile to keep it.' });
    } catch {
      setFeedback({ kind: 'err', text: 'Could not process that photo. Try another image.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUnlock = (
    kind: 'banner' | 'frame' | 'effect',
    id: string,
    name: string,
    cost: number
  ) => {
    const res = onUnlockCosmetic(cosmeticUnlockKey(kind, id), name, cost);
    if (res.ok) {
      setFeedback({ kind: 'ok', text: `Unlocked ${name}!` });
    } else {
      setFeedback({ kind: 'err', text: res.error ?? 'Not enough Coins yet.' });
    }
  };

  const handleSave = async () => {
    setFeedback(null);
    if (!bannerUnlocked) {
      setTab('banners');
      setFeedback({
        kind: 'err',
        text: `Unlock "${selectedBanner.name}" (${selectedBanner.cost} Coins) or pick an owned banner first.`,
      });
      return;
    }
    if (!frameUnlocked) {
      setTab('frames');
      setFeedback({
        kind: 'err',
        text: `Unlock "${selectedFrame.name}" (${selectedFrame.cost} Coins) or pick an owned frame first.`,
      });
      return;
    }
    if (!effectUnlocked) {
      setTab('effects');
      setFeedback({
        kind: 'err',
        text: `Unlock "${selectedEffect.name}" (${selectedEffect.cost} Coins) or pick an owned effect first.`,
      });
      return;
    }

    let cleanUsername = '';
    if (draft.username.trim().length > 0) {
      const check = validateUsername(draft.username);
      if (!check.valid) {
        setTab('identity');
        setFeedback({ kind: 'err', text: check.error ?? 'Invalid username.' });
        return;
      }
      cleanUsername = check.clean;
      if (userId) {
        setSaving(true);
        const avail = await checkUsernameAvailability(cleanUsername, userId);
        if (!avail.available) {
          setSaving(false);
          setTab('identity');
          setUsernameStatus('taken');
          setFeedback({ kind: 'err', text: avail.error ?? 'Username already taken.' });
          return;
        }
      }
    }

    setSaving(true);
    const nextProfile: ProfileCustomization = {
      ...draft,
      username: cleanUsername,
      displayName: draft.displayName.trim().slice(0, 36) || fallbackDisplayName || 'Your Profile',
      bio: draft.bio.trim().slice(0, 90),
    };
    const res = await onSaveProfile(nextProfile);
    setSaving(false);
    if (res.ok) {
      onClose();
    } else {
      setFeedback({ kind: 'err', text: res.error ?? 'Could not save profile.' });
    }
  };

  // In <body>, so it covers the navigation bar
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Profile Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} className="outline-none animate-sheet-in w-full sm:max-w-xl max-h-[92dvh] bg-[var(--surface-solid)] border border-[var(--border-strong)] rounded-t-3xl sm:rounded-3xl shadow-[var(--shadow-modal)] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--ink)]">Profile Studio</h2>
            <p className="text-[11.5px] text-[var(--ink-muted)]">
              Customize your banner, 3D frame, live effect, and identity
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[12px] font-semibold num">
              <Coins className="w-3.5 h-3.5" />
              {prog.coins}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[var(--inset-well)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              aria-label="Close studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Live Preview */}
          <ProfileBannerCard
            displayName={draft.displayName || fallbackDisplayName || 'Your Profile'}
            username={draft.username}
            bio={draft.bio}
            avatarUrl={draft.avatarDataUrl}
            bannerId={draft.bannerId}
            frameId={draft.frameId}
            effectId={draft.effectId}
            elo={state.elo}
            streak={state.streak}
            level={prog.level}
            compact
          />

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-[12.5px] font-medium ${
                feedback.kind === 'ok'
                  ? 'bg-[var(--sage-soft)] text-[var(--sage-strong)]'
                  : 'bg-[var(--terracotta-soft)] text-[var(--terracotta)]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Studio Category Tabs */}
          <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[var(--inset-well)]">
            {(
              [
                { id: 'banners', label: `Banners`, count: `${ownedBannersCount}/${PROFILE_BANNERS.length}`, Icon: ImageIcon },
                { id: 'frames', label: `Frames`, count: `${ownedFramesCount}/${PROFILE_FRAMES.length}`, Icon: Sparkles },
                { id: 'effects', label: `Effects`, count: `${ownedEffectsCount}/${PROFILE_EFFECTS.length}`, Icon: Wand2 },
                { id: 'identity', label: 'Identity', count: '', Icon: User },
              ] as const
            ).map(({ id, label, count, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`min-h-[38px] px-1 rounded-xl text-[11.5px] font-semibold inline-flex flex-col items-center justify-center leading-tight transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--elevated)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </span>
                  {count && (
                    <span className="text-[9.5px] opacity-65 font-normal num">{count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: BANNERS */}
          {tab === 'banners' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PROFILE_BANNERS.map((banner) => {
                const owned = isCosmeticUnlocked(state, 'banner', banner.id, banner.cost);
                const selected = draft.bannerId === banner.id;
                return (
                  <div
                    key={banner.id}
                    className={`rounded-2xl overflow-hidden border transition-all ${
                      selected
                        ? 'border-[var(--sage)] ring-2 ring-[var(--sage)]/30'
                        : 'border-[var(--border-subtle)]'
                    } bg-[var(--surface)]`}
                  >
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, bannerId: banner.id }))}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="relative h-24 w-full bg-slate-900 overflow-hidden">
                        <img
                          src={banner.image}
                          alt={banner.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/60 text-white backdrop-blur-sm">
                          {banner.rarity}
                        </span>
                        {selected && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center shadow">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="p-3 pb-2">
                        <p className="text-[13px] font-semibold text-[var(--ink)]">{banner.name}</p>
                        <p className="text-[11px] text-[var(--ink-muted)] line-clamp-1">
                          {banner.subtitle}
                        </p>
                      </div>
                    </button>
                    <div className="px-3 pb-3">
                      {owned ? (
                        <span className="text-[11px] font-semibold text-[var(--sage-strong)]">
                          {selected ? 'Equipped' : 'Owned'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUnlock('banner', banner.id, banner.name, banner.cost)}
                          className="w-full min-h-[32px] rounded-xl calm-btn-primary text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" />
                          Unlock for {banner.cost} Coins
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: 3D AVATAR FRAMES */}
          {tab === 'frames' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PROFILE_FRAMES.map((frame) => {
                const owned = isCosmeticUnlocked(state, 'frame', frame.id, frame.cost);
                const selected = draft.frameId === frame.id;
                return (
                  <div
                    key={frame.id}
                    className={`rounded-2xl p-3 border flex flex-col items-center text-center gap-2 transition-all ${
                      selected
                        ? 'border-[var(--sage)] ring-2 ring-[var(--sage)]/30 bg-[var(--sage-soft)]/30'
                        : 'border-[var(--border-subtle)] bg-[var(--surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, frameId: frame.id }))}
                      className="flex flex-col items-center gap-2 w-full cursor-pointer pt-1"
                    >
                      <FramedAvatar
                        avatarUrl={draft.avatarDataUrl}
                        displayName={draft.displayName || 'E'}
                        frameId={frame.id}
                        size="md"
                      />
                      <div className="pt-1">
                        <p className="text-[12.5px] font-semibold text-[var(--ink)]">{frame.name}</p>
                        <p className="text-[10.5px] text-[var(--ink-muted)]">{frame.rarity}</p>
                      </div>
                    </button>
                    {owned ? (
                      <span className="text-[11px] font-semibold text-[var(--sage-strong)]">
                        {selected ? 'Equipped' : 'Owned'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUnlock('frame', frame.id, frame.name, frame.cost)}
                        className="w-full min-h-[30px] rounded-xl calm-btn-primary text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        {frame.cost} Coins
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 3: LIVE EFFECTS */}
          {tab === 'effects' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PROFILE_EFFECTS.map((effect) => {
                const owned = isCosmeticUnlocked(state, 'effect', effect.id, effect.cost);
                const selected = draft.effectId === effect.id;
                return (
                  <div
                    key={effect.id}
                    className={`rounded-2xl overflow-hidden border transition-all ${
                      selected
                        ? 'border-[var(--sage)] ring-2 ring-[var(--sage)]/30'
                        : 'border-[var(--border-subtle)]'
                    } bg-[var(--surface)]`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, effectId: effect.id as ProfileEffectId }))
                      }
                      className="w-full text-left cursor-pointer"
                    >
                      <div
                        className="relative h-16 w-full overflow-hidden"
                        style={{ background: effect.previewGradient }}
                      >
                        <ProfileEffectOverlay effectId={effect.id} />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/55 text-white">
                          {effect.rarity}
                        </span>
                        {selected && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[var(--sage)] text-[var(--ink-on-accent)] flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="p-3 pb-2">
                        <p className="text-[13px] font-semibold text-[var(--ink)]">{effect.name}</p>
                        <p className="text-[11px] text-[var(--ink-muted)]">{effect.subtitle}</p>
                      </div>
                    </button>
                    <div className="px-3 pb-3">
                      {owned ? (
                        <span className="text-[11px] font-semibold text-[var(--sage-strong)]">
                          {selected ? 'Active' : 'Owned'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUnlock('effect', effect.id, effect.name, effect.cost)}
                          className="w-full min-h-[32px] rounded-xl calm-btn-primary text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" />
                          Unlock for {effect.cost} Coins
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 4: IDENTITY */}
          {tab === 'identity' && (
            <div className="space-y-4">
              <div className="calm-card rounded-2xl p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FramedAvatar
                    avatarUrl={draft.avatarDataUrl}
                    displayName={draft.displayName || 'E'}
                    frameId={draft.frameId}
                    size="md"
                  />
                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--ink)]">Profile Picture</p>
                    <p className="text-[11.5px] text-[var(--ink-muted)]">
                      Auto-cropped & compressed for fast loading
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl calm-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Upload
                  </button>
                  {draft.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, avatarDataUrl: null }))}
                      className="min-h-[36px] px-2.5 rounded-xl bg-[var(--terracotta-soft)] text-[var(--terracotta)] cursor-pointer"
                      aria-label="Remove photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  Display Name
                </span>
                <input
                  type="text"
                  maxLength={36}
                  value={draft.displayName}
                  onChange={(e) => setDraft((p) => ({ ...p, displayName: e.target.value }))}
                  placeholder="e.g. Arsh"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[14px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                    Unique @username
                  </span>
                  {usernameStatus === 'checking' && (
                    <span className="text-[11px] text-[var(--ink-muted)] inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Checking...
                    </span>
                  )}
                  {usernameStatus === 'available' && (
                    <span className="text-[11px] font-semibold text-[var(--sage-strong)] inline-flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Available
                    </span>
                  )}
                  {usernameStatus === 'taken' && (
                    <span className="text-[11px] font-semibold text-[var(--terracotta)]">
                      Already taken
                    </span>
                  )}
                  {usernameStatus === 'invalid' && (
                    <span className="text-[11px] text-[var(--terracotta)]">
                      Min 3 characters
                    </span>
                  )}
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-[14px] font-semibold text-[var(--ink-muted)]">
                    @
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    value={draft.username}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, username: sanitizeUsername(e.target.value) }))
                    }
                    placeholder="arsh_01"
                    className="w-full min-h-[42px] pl-8 pr-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[14px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
                  />
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  3 to 20 lowercase letters, numbers, or underscores. Friends use this to add you.
                </p>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-semibold text-[var(--ink-secondary)]">
                  Short Bio ({draft.bio.length}/90)
                </span>
                <input
                  type="text"
                  maxLength={90}
                  value={draft.bio}
                  onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
                  placeholder="Locked in every day. Chasing 1500 Elo."
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] text-[14px] text-[var(--ink)] focus:outline-none focus:border-[var(--sage)]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Bottom Sticky Save Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--elevated)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || usernameStatus === 'taken'}
            onClick={() => void handleSave()}
            className="min-h-[40px] px-5 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
});
