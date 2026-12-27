import { memo, useMemo, useState } from 'react';
import { Award, Check, Copy, Flame, Sparkles, Trophy } from 'lucide-react';
import { getBannerById, getEffectById, getFrameById } from '../../data/profileCosmetics';
import type { ProfileEffectId } from '../../types';

export interface FramedAvatarProps {
  avatarUrl?: string | null;
  displayName: string;
  frameId?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const AVATAR_SIZE_MAP = {
  sm: { box: 'w-10 h-10', text: 'text-[14px]' },
  md: { box: 'w-12 h-12', text: 'text-[16px]' },
  lg: { box: 'w-20 h-20', text: 'text-[24px]' },
  xl: { box: 'w-24 h-24', text: 'text-[28px]' },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'E';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const FramedAvatar = memo(function FramedAvatar({
  avatarUrl,
  displayName,
  frameId,
  size = 'lg',
  className = '',
}: FramedAvatarProps) {
  const frame = getFrameById(frameId);
  const dims = AVATAR_SIZE_MAP[size];
  const initials = getInitials(displayName);

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dims.box} ${className}`}
      style={
        frame.image
          ? { filter: `drop-shadow(0 4px 12px ${frame.ringGlow})` }
          : undefined
      }
    >
      {/* Inner Circular Photo or Initials */}
      <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-emerald-500/90 via-teal-600/90 to-slate-900 border-2 border-[var(--bg-elevated)] shadow-md flex items-center justify-center">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <span className={`font-bold tracking-tight text-white ${dims.text}`}>
            {initials}
          </span>
        )}
      </div>

      {/* Transparent 3D Avatar Frame Overlay */}
      {frame.image && (
        <img
          src={frame.image}
          alt={`${frame.name} frame`}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[134%] h-[134%] max-w-none object-contain"
          loading="lazy"
        />
      )}
    </div>
  );
});

interface ParticleSpec {
  left: string;
  top?: string;
  size: number;
  delay: string;
  duration: string;
}

const EMBER_PARTICLES: ParticleSpec[] = [
  { left: '10%', size: 5, delay: '0s', duration: '3.6s' },
  { left: '22%', size: 4, delay: '1.2s', duration: '4.2s' },
  { left: '36%', size: 6, delay: '0.5s', duration: '3.4s' },
  { left: '51%', size: 4, delay: '2.0s', duration: '4.5s' },
  { left: '64%', size: 5, delay: '0.9s', duration: '3.8s' },
  { left: '78%', size: 6, delay: '1.7s', duration: '3.5s' },
  { left: '89%', size: 4, delay: '0.3s', duration: '4.1s' },
];

const SAKURA_PARTICLES: ParticleSpec[] = [
  { left: '8%', size: 9, delay: '0s', duration: '5.5s' },
  { left: '24%', size: 7, delay: '1.4s', duration: '6.2s' },
  { left: '41%', size: 10, delay: '0.7s', duration: '5.8s' },
  { left: '58%', size: 8, delay: '2.3s', duration: '6.4s' },
  { left: '73%', size: 9, delay: '1.1s', duration: '5.2s' },
  { left: '86%', size: 7, delay: '2.8s', duration: '6.0s' },
];

const FROST_PARTICLES: ParticleSpec[] = [
  { left: '14%', size: 5, delay: '0s', duration: '4.8s' },
  { left: '30%', size: 4, delay: '1.5s', duration: '5.4s' },
  { left: '48%', size: 6, delay: '0.8s', duration: '4.6s' },
  { left: '67%', size: 5, delay: '2.1s', duration: '5.2s' },
  { left: '82%', size: 4, delay: '0.4s', duration: '4.9s' },
];

const STAR_PARTICLES: ParticleSpec[] = [
  { left: '12%', top: '22%', size: 4, delay: '0s', duration: '2.6s' },
  { left: '28%', top: '55%', size: 3, delay: '0.9s', duration: '3.2s' },
  { left: '46%', top: '18%', size: 5, delay: '1.5s', duration: '2.9s' },
  { left: '62%', top: '42%', size: 3, delay: '0.4s', duration: '3.4s' },
  { left: '78%', top: '24%', size: 4, delay: '1.8s', duration: '2.7s' },
  { left: '88%', top: '58%', size: 4, delay: '1.1s', duration: '3.1s' },
];

const PRISM_PARTICLES: ParticleSpec[] = [
  { left: '16%', top: '30%', size: 12, delay: '0s', duration: '2.8s' },
  { left: '38%', top: '18%', size: 10, delay: '1.1s', duration: '3.3s' },
  { left: '57%', top: '48%', size: 13, delay: '0.6s', duration: '2.6s' },
  { left: '75%', top: '22%', size: 11, delay: '1.6s', duration: '3.1s' },
  { left: '88%', top: '44%', size: 9, delay: '0.9s', duration: '2.9s' },
];

export const ProfileEffectOverlay = memo(function ProfileEffectOverlay({
  effectId,
}: {
  effectId?: ProfileEffectId | string | null;
}) {
  const effect = getEffectById(effectId);
  if (effect.id === 'none') return null;

  if (effect.id === 'aurora_shimmer') {
    return <div className="profile-fx-layer profile-fx-aurora" aria-hidden="true" />;
  }
  if (effect.id === 'holo_sheen') {
    return <div className="profile-fx-layer profile-fx-holo" aria-hidden="true" />;
  }
  if (effect.id === 'neon_pulse') {
    return <div className="profile-fx-layer profile-fx-neon" aria-hidden="true" />;
  }
  if (effect.id === 'rising_embers') {
    return (
      <div className="profile-fx-layer" aria-hidden="true">
        {EMBER_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="profile-fx-particle profile-fx-ember"
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }
  if (effect.id === 'sakura_drift') {
    return (
      <div className="profile-fx-layer" aria-hidden="true">
        {SAKURA_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="profile-fx-particle profile-fx-petal"
            style={{
              left: p.left,
              width: p.size,
              height: p.size * 0.72,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }
  if (effect.id === 'frost_shimmer') {
    return (
      <div className="profile-fx-layer" aria-hidden="true">
        {FROST_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="profile-fx-particle profile-fx-frost"
            style={{
              left: p.left,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }
  if (effect.id === 'starlight_drift') {
    return (
      <div className="profile-fx-layer" aria-hidden="true">
        {STAR_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="profile-fx-particle profile-fx-star"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }
  if (effect.id === 'prism_sparkle') {
    return (
      <div className="profile-fx-layer" aria-hidden="true">
        {PRISM_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="profile-fx-particle profile-fx-prism"
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>
    );
  }
  return null;
});

function getRankTitle(elo: number): string {
  if (elo >= 1600) return 'Master';
  if (elo >= 1300) return 'Sharp';
  if (elo >= 1050) return 'Steady';
  return 'Rising';
}

export interface ProfileBannerCardProps {
  displayName: string;
  username?: string | null;
  bio?: string;
  avatarUrl?: string | null;
  bannerId?: string | null;
  frameId?: string | null;
  effectId?: ProfileEffectId | string | null;
  elo: number;
  streak: number;
  level: number;
  topCrest?: string | null;
  statusLine?: React.ReactNode;
  headerActions?: React.ReactNode;
  compact?: boolean;
}

export const ProfileBannerCard = memo(function ProfileBannerCard({
  displayName,
  username,
  bio,
  avatarUrl,
  bannerId,
  frameId,
  effectId,
  elo,
  streak,
  level,
  topCrest,
  statusLine,
  headerActions,
  compact = false,
}: ProfileBannerCardProps) {
  const banner = useMemo(() => getBannerById(bannerId), [bannerId]);
  const [copiedUser, setCopiedUser] = useState(false);
  const roundedElo = Math.round(elo);
  const rankTitle = getRankTitle(roundedElo);

  const handleCopyUsername = async () => {
    if (!username) return;
    try {
      await navigator.clipboard.writeText(`@${username}`);
      setCopiedUser(true);
      window.setTimeout(() => setCopiedUser(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="calm-card rounded-3xl overflow-hidden border border-[var(--border-subtle)] shadow-sm">
      {/* 16:9 Banner Header + Live Effect */}
      <div
        className={`relative w-full overflow-hidden bg-slate-900 ${
          compact ? 'h-32 sm:h-36' : 'h-40 sm:h-48'
        }`}
      >
        <img
          src={banner.image}
          alt={banner.name}
          className="w-full h-full object-cover object-center select-none"
        />
        <ProfileEffectOverlay effectId={effectId} />

        {/* Subtle bottom scrim for clean contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Top-right floating actions */}
        {headerActions && (
          <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
            {headerActions}
          </div>
        )}

        {/* Top-left Level Pill */}
        <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white">
          <Sparkles className="w-3 h-3 text-emerald-300" />
          Lv. {level}
        </div>
      </div>

      {/* Overlapping Avatar + Identity Section */}
      <div className="px-4 sm:px-5 pb-4 sm:pb-5 relative">
        <div className="flex items-end justify-between gap-3 -mt-11 sm:-mt-12 mb-3">
          <FramedAvatar
            avatarUrl={avatarUrl}
            displayName={displayName}
            frameId={frameId}
            size={compact ? 'lg' : 'xl'}
          />

          {/* Compact Elo + Streak Badges on the right */}
          <div className="flex items-center gap-1.5 flex-wrap justify-end pt-12">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[11.5px] font-semibold num">
              <Trophy className="w-3.5 h-3.5" />
              {roundedElo} {rankTitle}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[11.5px] font-semibold num">
              <Flame className="w-3.5 h-3.5" />
              {streak}d
            </span>
          </div>
        </div>

        {/* Name + @username + Crest */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[21px] sm:text-[23px] font-semibold tracking-[-0.025em] text-[var(--ink)] leading-tight">
              {displayName}
            </h2>
            {topCrest && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] text-[10.5px] font-semibold inline-flex items-center gap-1">
                <Award className="w-3 h-3" />
                {topCrest}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {username ? (
              <button
                type="button"
                onClick={() => void handleCopyUsername()}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                title="Copy username"
              >
                <span>@{username}</span>
                {copiedUser ? (
                  <Check className="w-3 h-3 text-[var(--sage)]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-60" />
                )}
              </button>
            ) : (
              <span className="text-[12px] text-[var(--ink-muted)]">
                No @username set yet
              </span>
            )}
            {statusLine && (
              <>
                <span className="text-[var(--ink-muted)] opacity-50">·</span>
                <span className="text-[12px] text-[var(--ink-secondary)] flex items-center gap-1">
                  {statusLine}
                </span>
              </>
            )}
          </div>

          {bio && (
            <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed pt-1">
              {bio}
            </p>
          )}
        </div>
      </div>
    </div>
  );
});
