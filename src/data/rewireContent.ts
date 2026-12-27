/**
 * Minimal, razor-sharp editorial copy for Rewire (Atomic Habits + Neuroscience).
 * Zero bloat, maximum emotional weight.
 */

export interface RewireActMeta {
  id: number;
  numeral: string;
  label: string;
}

export const REWIRE_ACTS: readonly RewireActMeta[] = [
  { id: 0, numeral: '00', label: 'VOID' },
  { id: 1, numeral: '01', label: 'DOPAMINE' },
  { id: 2, numeral: '02', label: 'THE LOOP' },
  { id: 3, numeral: '03', label: '4 LAWS' },
  { id: 4, numeral: '04', label: 'FORGE' },
] as const;

export interface LoopStage {
  id: 'cue' | 'craving' | 'response' | 'reward';
  index: string;
  word: string;
  truth: string;
  counter: string;
}

export const LOOP_STAGES: readonly LoopStage[] = [
  {
    id: 'cue',
    index: '01',
    word: 'Cue',
    truth: 'One glance wakes autopilot.',
    counter: 'Remove the trigger from sight.',
  },
  {
    id: 'craving',
    index: '02',
    word: 'Craving',
    truth: 'You crave relief, not the app.',
    counter: 'Name the pull. Watch it lose power.',
  },
  {
    id: 'response',
    index: '03',
    word: 'Response',
    truth: 'Your brain picks the easiest path.',
    counter: 'Add 20 seconds of friction.',
  },
  {
    id: 'reward',
    index: '04',
    word: 'Reward',
    truth: 'Two seconds of novelty locks the wire.',
    counter: 'Make the real cost visible now.',
  },
] as const;

export interface MonolithLaw {
  id: string;
  roman: string;
  target: string;
  title: string;
  action: string;
}

export const MONOLITH_LAWS: readonly MonolithLaw[] = [
  {
    id: 'invisible',
    roman: 'I',
    target: 'Break the Cue',
    title: 'Make It Invisible.',
    action: 'Leave your phone in another room before willpower is ever tested.',
  },
  {
    id: 'unattractive',
    roman: 'II',
    target: 'Break the Craving',
    title: 'Make It Unattractive.',
    action: 'See the scroll for what it is: a trap built to drain your focus.',
  },
  {
    id: 'difficult',
    roman: 'III',
    target: 'Break the Response',
    title: 'Make It Difficult.',
    action: 'Log out, hide the icon, add 20 seconds. Autopilot dies in friction.',
  },
  {
    id: 'unsatisfying',
    roman: 'IV',
    target: 'Break the Reward',
    title: 'Make It Unsatisfying.',
    action: 'Track every loop honestly. Protect the identity you are building.',
  },
] as const;

export const REWIRE_LOOPS = [
  'Reels & Shorts',
  'Phone in Bed',
  'Procrastination',
  'Late Night Scroll',
  'Boredom',
] as const;
