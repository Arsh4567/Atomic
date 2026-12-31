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
  /** Shown when the user IS on targetTab (or step has no page requirement). */
  text: string;
  /** Shown when the user is currently on another page and needs to navigate to targetTab. */
  offPagePrompt?: string;
  /** Shown right after the user clicks the highlighted nav button to return to targetTab. */
  arrivalText?: string;
  /** Tab this step teaches. Clicking the nav button while off-page brings user here WITHOUT completing the step. */
  targetTab: AppTab | null;
  /** Nav/sidebar button selectors highlighted when the user is away from targetTab (or for nav-only steps). */
  targetSelectors: string[];
  /** Real in-page hero element selectors highlighted once the user IS on targetTab. */
  pageSelectors?: string[];
  /** Default half of the screen Outstand flies to for this step. */
  preferredSide: 'left' | 'right';
  /** Only true for pure in-place control steps (like Menu), NEVER for cross-page navigation! */
  advanceOnTargetClick?: boolean;
  /** Optional button label override. */
  ctaLabel?: string;
}

export const OUTSTAND_TOUR_STEPS: OutstandTourStep[] = [
  {
    id: 'reveal',
    title: "I'm Outstand",
    pose: 'welcome',
    text: 'Welcome to EloHabit. Every clean day lights a lamp along your 90-day comeback road, and one slip never erases your progress. Ready for a quick walk-through?',
    targetTab: null,
    targetSelectors: [],
    preferredSide: 'left',
    ctaLabel: 'Show me',
  },
  {
    id: 'roadmap-lamps',
    title: 'Your living night-lamp road',
    pose: 'three-quarter',
    text: 'Tap or hover any glowing lantern along the road to preview its chapter, or drag the timeline scrubber to watch the sky shift from midnight to sunrise.',
    offPagePrompt: 'Tap Roadmap right there to see your interactive 90-lamp path — I will meet you there.',
    arrivalText: 'Here is your living road! Every glowing lantern is a chapter step you can inspect right on the horizon.',
    targetTab: 'roadmap',
    targetSelectors: ['[data-tour="roadmap"]'],
    pageSelectors: ['[data-tour-page="roadmap-lamps"]', '[data-testid="lamp-road"]'],
    preferredSide: 'right',
  },
  {
    id: 'roadmap-mission',
    title: 'Light today’s lamp',
    pose: 'explaining',
    text: 'Check in with "Today was clean" to ignite your next lamp, and open your single Next Directive card whenever you are ready. Slips only skip that day, never reset you.',
    offPagePrompt: 'Head back to Roadmap right there — your daily check-in and next directive live at the bottom of the stage.',
    arrivalText: 'Right here! One clean check-in and one clear next directive — no cluttered daily checklists.',
    targetTab: 'roadmap',
    targetSelectors: ['[data-tour="roadmap"]'],
    pageSelectors: ['[data-tour-page="roadmap-clean"]', '[data-testid="mark-today"]', '[data-testid="next-step"]'],
    preferredSide: 'left',
  },
  {
    id: 'urge-shield',
    title: 'Ride the craving wave',
    pose: 'listening',
    text: 'When an urge hits out of nowhere, open Neuron and start the 3-minute wave. Cravings peak and fade faster than you think.',
    offPagePrompt: 'Tap Neuron — I want to show you the 3-minute wave button inside.',
    arrivalText: 'Good, you made it here! Save this 3-minute wave button and your Day 1 voice for the next time a craving spikes.',
    targetTab: 'sos',
    targetSelectors: ['[data-tour="sos"]'],
    pageSelectors: ['[data-tour-page="urge-wave"]', '[data-testid="start-wave"]'],
    preferredSide: 'right',
  },
  {
    id: 'focus-chamber',
    title: 'Lock in with focus',
    pose: 'explaining',
    text: 'Hit Start Focus for distraction-free study blocks paired with calm brown or pink soundscapes.',
    offPagePrompt: 'Head to Focus — let me point out the study timer chamber.',
    arrivalText: 'Right here! Pick a sprint length and hit Start Focus whenever you need quiet momentum.',
    targetTab: 'focus',
    targetSelectors: ['[data-tour="focus"]'],
    pageSelectors: ['[data-tour-page="focus-start"]'],
    preferredSide: 'left',
  },
  {
    id: 'command-menu',
    title: 'Your calm toolbox',
    pose: 'thinking',
    text: 'Open this menu anytime for Pause before an app, Profile & Friends, Settings, and Manifestation.',
    targetTab: null,
    targetSelectors: ['[data-tour="menu"]'],
    preferredSide: 'left',
    advanceOnTargetClick: true,
  },
  {
    id: 'coach-room',
    title: 'Elo, Streak & Comeback AI',
    pose: 'celebrating',
    text: 'Watch your Elo rise up top — and visit Outstand Coach anytime to talk with Flamingo or have Comeback build a custom 90-day roadmap!',
    targetTab: null,
    targetSelectors: ['[data-tour="coach"]', '[data-tour="elo"]'],
    preferredSide: 'right',
    ctaLabel: "Let's go",
  },
];

export const OUTSTAND_OFF_PAGE_LINES = [
  "Hey, don't ignore me! Tap the glowing button to finish this step — I won't rush you.",
  "Exploring already? I'll keep pointing to our next stop right over there.",
  'Ooh, shiny detour! Come back through the glowing button when you are ready.',
];

export const OUTSTAND_IDLE_NUDGE_LINES = [
  "Psst… still there? Don't leave me hanging in mid-air!",
  'Tap me if you are curious — or hit Next to keep moving.',
];

export const OUTSTAND_IDLE_SAD_LINES = [
  "Aww… don't ignore me. Finish the walk-through, or hit skip in my corner.",
  'Just waiting right here with my wings crossed… ready to continue?',
];

export const OUTSTAND_POKE_LINES = [
  'Hey! That tickles my feathers!',
  'Boop! Ready for our next stop?',
  'Careful — those sparkles are ticklish!',
];

export const OUTSTAND_GRUMPY_LINES = [
  'Easy on the headset! Check out the glowing button already.',
  'Hey! Stop poking me — my feathers are totally ruffled!',
  'Three pokes in a row?! Let us finish this tour!',
];

export function pickLine(pool: string[], seed: number): string {
  return pool[Math.abs(seed) % pool.length] ?? pool[0] ?? '';
}
