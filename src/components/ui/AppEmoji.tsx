import { memo } from 'react';
import outstandWelcome from '../../assets/mascot/outstand-welcome.webp';
import coinTokenIcon from '../../assets/icons/coin_token.webp';
import focusOrbIcon from '../../assets/icons/focus_orb.webp';
import missionsTrophyIcon from '../../assets/icons/missions_trophy.webp';
import monkEclipseIcon from '../../assets/icons/monk_eclipse.webp';
import streakFlameIcon from '../../assets/icons/streak_flame.webp';
import systemCoreIcon from '../../assets/icons/system_core.webp';
import urgeSosIcon from '../../assets/icons/urge_sos.webp';
import voiceMicIcon from '../../assets/icons/voice_mic.webp';
import xpGemIcon from '../../assets/icons/xp_gem.webp';

export type AppEmojiName =
  | 'system'
  | 'streak'
  | 'focus'
  | 'sos'
  | 'voice'
  | 'missions'
  | 'ai'
  | 'monk'
  | 'coin'
  | 'xp';

const EMOJI_SRC: Record<AppEmojiName, string> = {
  system: systemCoreIcon,
  streak: streakFlameIcon,
  focus: focusOrbIcon,
  sos: urgeSosIcon,
  voice: voiceMicIcon,
  missions: missionsTrophyIcon,
  ai: outstandWelcome,
  monk: monkEclipseIcon,
  coin: coinTokenIcon,
  xp: xpGemIcon,
};

interface AppEmojiProps {
  name: AppEmojiName;
  size?: number;
  active?: boolean;
  /** Disable idle animation inside dense rows/tables */
  staticIcon?: boolean;
  className?: string;
}

export const AppEmoji = memo(function AppEmoji({
  name,
  size = 24,
  active = false,
  staticIcon = false,
  className = '',
}: AppEmojiProps) {
  return (
    <img
      src={EMOJI_SRC[name]}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      loading="eager"
      decoding="async"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`app-emoji emoji-anim-${name} ${active ? 'is-active' : ''} ${
        size <= 22 ? 'emoji-compact' : ''
      } ${staticIcon ? 'emoji-static' : ''} shrink-0 ${className}`}
    />
  );
});
