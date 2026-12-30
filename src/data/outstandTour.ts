import type { AppTab } from '../components/Navigation';

export type OutstandPose =
  | 'welcome'
  | 'three-quarter'
  | 'side'
  | 'back'
  | 'explaining'
  | 'thinking'
  | 'celebrating'
  | 'listening'
  | 'surprised'
  | 'grumpy'
  | 'sad';

export interface OutstandTourStep {
  id: string;
  title: string;
  pose: OutstandPose;
  text: string;
  hint: string;
  /** Tab this step teaches. When the user visits another page, Outstand points to the navbar/sidebar button. */
  targetTab: AppTab | null;
  /** Ordered CSS selectors — the first visible match in the DOM is highlighted. */
  targetSelectors: string[];
  /** Default half of the screen Outstand flies to for this step. */
  preferredSide: 'left' | 'right';
  /** If true, clicking the highlighted real button advances the tour smoothly. */
  advanceOnTargetClick?: boolean;
  /** Optional button label override on final step. */
  ctaLabel?: string;
}

export const OUTSTAND_TOUR_STEPS: OutstandTourStep[] = [
  {
    id: 'welcome',
    title: "Hey! I'm Outstand",
    pose: 'welcome',
    text: "Welcome to EloHabit! I'll show you around in 30 seconds — or tap anywhere to explore, I'll fly right along.",
    hint: 'Tap me anytime, or hit Next to start.',
    targetTab: null,
    targetSelectors: [],
    preferredSide: 'left',
    ctaLabel: "Let's go",
  },
  {
    id: 'today',
    title: 'Today — your daily home',
    pose: 'explaining',
    text: 'This is where your day begins. Pick your next small habit, run a guided timer, and check it off cleanly.',
    hint: 'Tap Today or press Next.',
    targetTab: 'today',
    targetSelectors: ['[data-tour="today"]'],
    preferredSide: 'left',
    advanceOnTargetClick: true,
  },
  {
    id: 'roadmap',
    title: 'Roadmap — 90 lamps',
    pose: 'three-quarter',
    text: 'Your 24-step quit road lights one lamp every clean day. A slip is only one day — it never resets your work.',
    hint: 'Tap Roadmap or press Next.',
    targetTab: 'roadmap',
    targetSelectors: ['[data-tour="roadmap"]'],
    preferredSide: 'right',
    advanceOnTargetClick: true,
  },
  {
    id: 'sos',
    title: 'Urge help — 3-min wave',
    pose: 'listening',
    text: 'Craving hit out of nowhere? Tap Urge help for a 3-minute breathing wave and quick resets right when it matters.',
    hint: 'Tap Urge help or press Next.',
    targetTab: 'sos',
    targetSelectors: ['[data-tour="sos"]'],
    preferredSide: 'left',
    advanceOnTargetClick: true,
  },
  {
    id: 'focus',
    title: 'Focus — study timer',
    pose: 'explaining',
    text: 'Deep-work timer with calm background sounds to help you lock in for study or focused sprints.',
    hint: 'Tap Focus or press Next.',
    targetTab: 'focus',
    targetSelectors: ['[data-tour="focus"]'],
    preferredSide: 'right',
    advanceOnTargetClick: true,
  },
  {
    id: 'menu',
    title: 'Menu — everything else',
    pose: 'thinking',
    text: 'Tap the menu button anytime for Habit systems, Rules & rest days, Journal, Missions, and Settings.',
    hint: 'Tap the Menu button or press Next.',
    targetTab: null,
    targetSelectors: ['[data-tour="menu"]'],
    preferredSide: 'left',
    advanceOnTargetClick: true,
  },
  {
    id: 'elo-coach',
    title: 'Elo, Streak & Coach',
    pose: 'celebrating',
    text: "Watch your Elo and streak climb up here! And when you're signed in, visit Coach for my glowing ember room.",
    hint: "You're all set — stay awesome!",
    targetTab: null,
    targetSelectors: ['[data-tour="coach"]', '[data-tour="elo"]'],
    preferredSide: 'right',
    ctaLabel: 'All set!',
  },
];

export const OUTSTAND_OFF_PAGE_LINES = [
  "Hey, don't ignore me! Complete the tour — tap the glowing button whenever you're ready.",
  "Ooh, exploring already? I'll keep pointing to your next step right over there!",
  'Nice detour! Come finish the tour with me — just tap Next or the glowing spot.',
];

export const OUTSTAND_IDLE_NUDGE_LINES = [
  "Psst… still there? Don't leave me hanging — tap Next when you're ready!",
  'Hey friend, I saved a few good shortcuts for you. Tap me or hit Next!',
];

export const OUTSTAND_IDLE_SAD_LINES = [
  "Aww… don't ignore me. Finish the tour, or tap the skip icon in my corner.",
  'Waiting right here with my wings crossed… ready to continue?',
];

export const OUTSTAND_POKE_LINES = [
  'Hey! That tickles my feathers!',
  'Boop! Ready for the next glowing button?',
  'Whoa — nice reflexes! Tap Next when you are set.',
];

export const OUTSTAND_GRUMPY_LINES = [
  'Hey! Easy on the headset — check out the glowing button!',
  'Stop poking me and finish the tour already!',
  'My feathers are ruffled! Okay okay, tap Next!',
];

export function pickLine(pool: string[], seed: number): string {
  return pool[Math.abs(seed) % pool.length] ?? pool[0] ?? '';
}
