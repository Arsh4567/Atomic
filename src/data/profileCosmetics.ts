import type { ProfileCustomization, ProfileEffectId, UserState } from '../types';
import { getProgression } from '../engine/missionsEngine';

export type CosmeticRarity = 'Starter' | 'Aesthetic' | 'Rare' | 'Mythic';

export interface ProfileBannerDef {
  id: string;
  name: string;
  subtitle: string;
  image: string;
  rarity: CosmeticRarity;
  cost: number; // 0 = free starter
  accent: string;
}

export interface ProfileFrameDef {
  id: string;
  name: string;
  subtitle: string;
  image: string | null; // null for 'none'
  rarity: CosmeticRarity;
  cost: number;
  ringGlow: string;
}

export interface ProfileEffectDef {
  id: ProfileEffectId;
  name: string;
  subtitle: string;
  rarity: CosmeticRarity;
  cost: number;
  previewGradient: string;
}

export const PROFILE_BANNERS: ProfileBannerDef[] = [
  {
    id: 'emerald-aurora',
    name: 'Emerald Aurora',
    subtitle: 'Northern lights over obsidian peaks',
    image: '/profile/banners/emerald-aurora.webp',
    rarity: 'Starter',
    cost: 0,
    accent: '#22c55e',
  },
  {
    id: 'sakura-moonlight',
    name: 'Sakura Moonlight',
    subtitle: 'Pink blossoms over a calm moonlit lake',
    image: '/profile/banners/sakura-moonlight.webp',
    rarity: 'Aesthetic',
    cost: 0,
    accent: '#f472b6',
  },
  {
    id: 'golden-dunes',
    name: 'Golden Horizon',
    subtitle: 'Minimalist sunset dunes and crescent moon',
    image: '/profile/banners/golden-dunes.webp',
    rarity: 'Aesthetic',
    cost: 0,
    accent: '#f59e0b',
  },
  {
    id: 'kyoto-lanterns',
    name: 'Kyoto Twilight',
    subtitle: 'Warm glowing lanterns at evening peace',
    image: '/profile/banners/kyoto-lanterns.webp',
    rarity: 'Aesthetic',
    cost: 60,
    accent: '#fb923c',
  },
  {
    id: 'cyber-tokyo',
    name: 'Cyber Tokyo Rain',
    subtitle: 'Electric cyan and neon reflections',
    image: '/profile/banners/cyber-tokyo.webp',
    rarity: 'Rare',
    cost: 90,
    accent: '#06b6d4',
  },
  {
    id: 'frost-palace',
    name: 'Frostbound Glacier',
    subtitle: 'Crystalline peaks under icy northern skies',
    image: '/profile/banners/frost-palace.webp',
    rarity: 'Rare',
    cost: 110,
    accent: '#38bdf8',
  },
  {
    id: 'obsidian-eclipse',
    name: 'Solar Eclipse',
    subtitle: 'Golden corona around an obsidian sphere',
    image: '/profile/banners/obsidian-eclipse.webp',
    rarity: 'Mythic',
    cost: 140,
    accent: '#eab308',
  },
  {
    id: 'celestial-nebula',
    name: 'Celestial Nebula',
    subtitle: 'Luminous amethyst and sapphire stardust',
    image: '/profile/banners/celestial-nebula.webp',
    rarity: 'Mythic',
    cost: 160,
    accent: '#a855f7',
  },
];

export const PROFILE_FRAMES: ProfileFrameDef[] = [
  {
    id: 'none',
    name: 'Clean Minimal',
    subtitle: 'Pure circular border without ring',
    image: null,
    rarity: 'Starter',
    cost: 0,
    ringGlow: 'transparent',
  },
  {
    id: 'emerald-halo',
    name: 'Emerald Halo',
    subtitle: 'Polished jade with emerald light filaments',
    image: '/profile/frames/emerald-halo.webp',
    rarity: 'Starter',
    cost: 0,
    ringGlow: 'rgba(34, 197, 94, 0.35)',
  },
  {
    id: 'sakura-blossom',
    name: 'Sakura Blossom',
    subtitle: 'Rose gold ring wrapped in cherry blossoms',
    image: '/profile/frames/sakura-blossom.webp',
    rarity: 'Aesthetic',
    cost: 0,
    ringGlow: 'rgba(244, 114, 182, 0.35)',
  },
  {
    id: 'celestial-moon',
    name: 'Celestial Moon',
    subtitle: 'Brushed silver crescent and floating stars',
    image: '/profile/frames/celestial-moon.webp',
    rarity: 'Aesthetic',
    cost: 0,
    ringGlow: 'rgba(250, 204, 21, 0.32)',
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Neon',
    subtitle: 'Dark titanium with cyan and magenta arcs',
    image: '/profile/frames/cyber-neon.webp',
    rarity: 'Rare',
    cost: 75,
    ringGlow: 'rgba(6, 182, 212, 0.4)',
  },
  {
    id: 'frost-crystal',
    name: 'Frost Crystal',
    subtitle: 'Icy quartz prisms and silver frost filigree',
    image: '/profile/frames/frost-crystal.webp',
    rarity: 'Rare',
    cost: 95,
    ringGlow: 'rgba(56, 189, 248, 0.4)',
  },
  {
    id: 'blazing-crown',
    name: 'Blazing Streak',
    subtitle: 'Dark bronze forged with sculpted golden flames',
    image: '/profile/frames/blazing-crown.webp',
    rarity: 'Mythic',
    cost: 120,
    ringGlow: 'rgba(249, 115, 22, 0.42)',
  },
  {
    id: 'diamond-prism',
    name: 'Diamond Prism',
    subtitle: 'Iridescent faceted crystal refracting light',
    image: '/profile/frames/diamond-prism.webp',
    rarity: 'Mythic',
    cost: 150,
    ringGlow: 'rgba(192, 132, 252, 0.4)',
  },
  {
    id: 'obsidian-royal',
    name: 'Obsidian Royal',
    subtitle: 'Matte black armor inlaid with 24k gold crown',
    image: '/profile/frames/obsidian-royal.webp',
    rarity: 'Mythic',
    cost: 180,
    ringGlow: 'rgba(234, 179, 8, 0.42)',
  },
];

export const PROFILE_EFFECTS: ProfileEffectDef[] = [
  {
    id: 'none',
    name: 'Still Canvas',
    subtitle: 'Pure banner with zero motion',
    rarity: 'Starter',
    cost: 0,
    previewGradient: 'linear-gradient(135deg, #1e293b, #334155)',
  },
  {
    id: 'aurora_shimmer',
    name: 'Aurora Shimmer',
    subtitle: 'Soft emerald light wave drifting across',
    rarity: 'Starter',
    cost: 0,
    previewGradient: 'linear-gradient(135deg, #064e3b, #10b981, #0ea5e9)',
  },
  {
    id: 'sakura_drift',
    name: 'Sakura Petals',
    subtitle: 'Gentle cherry blossom petals floating down',
    rarity: 'Aesthetic',
    cost: 0,
    previewGradient: 'linear-gradient(135deg, #831843, #f472b6, #fbcfe8)',
  },
  {
    id: 'holo_sheen',
    name: 'Holo Sheen',
    subtitle: 'Luxury diagonal metallic shine sweep',
    rarity: 'Aesthetic',
    cost: 0,
    previewGradient: 'linear-gradient(135deg, #1f2937, #e2e8f0, #64748b)',
  },
  {
    id: 'rising_embers',
    name: 'Rising Embers',
    subtitle: 'Warm golden sparks rising from below',
    rarity: 'Rare',
    cost: 50,
    previewGradient: 'linear-gradient(135deg, #7c2d12, #f97316, #fde047)',
  },
  {
    id: 'frost_shimmer',
    name: 'Frost Glint',
    subtitle: 'Crisp crystalline ice sparkles drifting softly',
    rarity: 'Rare',
    cost: 65,
    previewGradient: 'linear-gradient(135deg, #0c4a6e, #38bdf8, #e0f2fe)',
  },
  {
    id: 'neon_pulse',
    name: 'Neon Pulse',
    subtitle: 'Sleek cyberpunk cyan and magenta aura glow',
    rarity: 'Rare',
    cost: 80,
    previewGradient: 'linear-gradient(135deg, #083344, #06b6d4, #d946ef)',
  },
  {
    id: 'starlight_drift',
    name: 'Starlight Drift',
    subtitle: 'Slow twilight stardust gliding across space',
    rarity: 'Mythic',
    cost: 95,
    previewGradient: 'linear-gradient(135deg, #1e1b4b, #6366f1, #e879f9)',
  },
  {
    id: 'prism_sparkle',
    name: 'Prism Sparkle',
    subtitle: 'Iridescent diamond glints twinkling cleanly',
    rarity: 'Mythic',
    cost: 110,
    previewGradient: 'linear-gradient(135deg, #3b0764, #c084fc, #67e8f9)',
  },
];

export const DEFAULT_PROFILE_CUSTOMIZATION: ProfileCustomization = {
  username: '',
  displayName: '',
  bio: '',
  avatarDataUrl: null,
  bannerId: 'emerald-aurora',
  frameId: 'emerald-halo',
  effectId: 'aurora_shimmer',
};

export function cosmeticUnlockKey(kind: 'banner' | 'frame' | 'effect', id: string): string {
  return `cosmetic:${kind}:${id}`;
}

export function getBannerById(id?: string | null): ProfileBannerDef {
  return PROFILE_BANNERS.find((b) => b.id === id) ?? PROFILE_BANNERS[0];
}

export function getFrameById(id?: string | null): ProfileFrameDef {
  return PROFILE_FRAMES.find((f) => f.id === id) ?? PROFILE_FRAMES[1];
}

export function getEffectById(id?: string | null): ProfileEffectDef {
  return PROFILE_EFFECTS.find((e) => e.id === id) ?? PROFILE_EFFECTS[1];
}

export function isCosmeticUnlocked(
  state: UserState,
  kind: 'banner' | 'frame' | 'effect',
  id: string,
  cost: number
): boolean {
  if (cost <= 0) return true;
  const unlocked = getProgression(state).unlockedItems;
  return unlocked.includes(cosmeticUnlockKey(kind, id));
}

export function getProfileCustomization(
  state: UserState,
  fallbackDisplayName?: string | null,
  fallbackAvatarUrl?: string | null
): ProfileCustomization {
  const saved = state.profileCustomization;
  return {
    username: saved?.username?.trim() || '',
    displayName: saved?.displayName?.trim() || fallbackDisplayName?.trim() || 'Your Profile',
    bio: saved?.bio?.trim() || '',
    avatarDataUrl: saved?.avatarDataUrl ?? fallbackAvatarUrl ?? null,
    bannerId: getBannerById(saved?.bannerId).id,
    frameId: getFrameById(saved?.frameId).id,
    effectId: getEffectById(saved?.effectId).id,
  };
}

export function sanitizeUsername(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
}

export function validateUsername(raw: string): { valid: boolean; clean: string; error?: string } {
  const clean = sanitizeUsername(raw);
  if (clean.length < 3) {
    return { valid: false, clean, error: 'Username must be at least 3 letters or numbers.' };
  }
  if (!/^[a-z0-9_]{3,20}$/.test(clean)) {
    return { valid: false, clean, error: 'Use only lowercase letters, numbers, and underscores.' };
  }
  return { valid: true, clean };
}
