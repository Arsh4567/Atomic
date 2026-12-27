/**
 * Structured neuroscience & Atomic Habits content for the Rewire 3D world.
 */

export interface RewireChapterMeta {
  id: number;
  code: string;
  shortLabel: string;
  title: string;
  accent: string;
  rgbPrimary: [number, number, number];
  rgbSecondary: [number, number, number];
}

export const REWIRE_CHAPTERS: readonly RewireChapterMeta[] = [
  {
    id: 0,
    code: '00',
    shortLabel: 'Portal',
    title: 'Enter Rewire',
    accent: '#38bdf8',
    rgbPrimary: [56, 189, 248],
    rgbSecondary: [129, 140, 248],
  },
  {
    id: 1,
    code: '01',
    shortLabel: 'Dopamine',
    title: 'The Dopamine Lie',
    accent: '#fb7185',
    rgbPrimary: [251, 113, 133],
    rgbSecondary: [245, 158, 11],
  },
  {
    id: 2,
    code: '02',
    shortLabel: 'The Loop',
    title: 'The 4-Step Trap',
    accent: '#c084fc',
    rgbPrimary: [192, 132, 252],
    rgbSecondary: [56, 189, 248],
  },
  {
    id: 3,
    code: '03',
    shortLabel: '4 Laws',
    title: 'Break Any Habit',
    accent: '#34d399',
    rgbPrimary: [52, 211, 153],
    rgbSecondary: [251, 191, 36],
  },
  {
    id: 4,
    code: '04',
    shortLabel: 'Rewire',
    title: 'Wire Your New Brain',
    accent: '#fbbf24',
    rgbPrimary: [251, 191, 36],
    rgbSecondary: [34, 211, 238],
  },
] as const;

export interface HabitLoopNode {
  id: 'cue' | 'craving' | 'response' | 'reward';
  step: string;
  title: string;
  subtitle: string;
  brainFact: string;
  example: string;
  breakMove: string;
  color: string;
}

export const HABIT_LOOP_NODES: readonly HabitLoopNode[] = [
  {
    id: 'cue',
    step: '01',
    title: 'Cue',
    subtitle: 'The spark that wakes autopilot',
    brainFact:
      'Your brain scans for tiny signals (a phone buzz, boredom, sitting on your bed) and fires a prediction in under 200 milliseconds.',
    example: 'You feel 3 seconds of boredom while studying and spot your phone on the desk.',
    breakMove: 'Kill the cue first. Move the trigger out of sight before willpower is even tested.',
    color: '#38bdf8',
  },
  {
    id: 'craving',
    step: '02',
    title: 'Craving',
    subtitle: 'The dopamine spike of wanting',
    brainFact:
      'Dopamine surges BEFORE you act, not after. You do not crave the habit itself, you crave the change in state (escaping stress or boredom).',
    example: 'Your chest tightens with a pull: "Just one 30-second reel to relax."',
    breakMove: 'Name the craving out loud. The moment you label it as a chemical signal, its spell weakens.',
    color: '#fb7185',
  },
  {
    id: 'response',
    step: '03',
    title: 'Response',
    subtitle: 'The path of least resistance',
    brainFact:
      'Your basal ganglia runs the stored movement automatically so your brain can save energy. Friction is its biggest enemy.',
    example: 'Your thumb unlocks the phone and taps the app before you even decide to.',
    breakMove: 'Add 20 seconds of friction. Log out, hide the app, or leave the phone in another room.',
    color: '#c084fc',
  },
  {
    id: 'reward',
    step: '04',
    title: 'Reward',
    subtitle: 'The chemical stamp that locks the wire',
    brainFact:
      'A tiny burst of novelty teaches your brain: "Remember this loop for next time." Even if you feel guilty 10 minutes later, the brain only remembers the instant relief.',
    example: '20 minutes vanish. You feel drained, yet the loop just grew stronger for tomorrow.',
    breakMove: 'Make the cost immediate and visible. Track your streak and protect your identity.',
    color: '#fbbf24',
  },
] as const;

export interface InvertedLawCard {
  id: string;
  lawNumber: string;
  stage: string;
  rule: string;
  tagline: string;
  science: string;
  studentPlay: string;
  accent: string;
  glow: string;
}

export const ATOMIC_INVERTED_LAWS: readonly InvertedLawCard[] = [
  {
    id: 'invisible',
    lawNumber: 'LAW 1',
    stage: 'Break the Cue',
    rule: 'Make It Invisible',
    tagline: 'Out of sight truly means out of mind.',
    science:
      'People with "high self-control" do not fight more urges. They spend less time in tempting environments so the cue never fires.',
    studentPlay:
      'Put your phone in another room while studying. Turn off all non-essential banners and switch your screen to grayscale at night.',
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.28)',
  },
  {
    id: 'unattractive',
    lawNumber: 'LAW 2',
    stage: 'Break the Craving',
    rule: 'Make It Unattractive',
    tagline: 'Expose the hidden cost behind the illusion.',
    science:
      'Your brain chases habits it believes bring relief. Reprogramming how you view the habit destroys the craving at its root.',
    studentPlay:
      'Stop saying "I am missing out." Say the truth: "This algorithm is designed to steal my focus and leave me tired."',
    accent: '#fb7185',
    glow: 'rgba(251, 113, 133, 0.28)',
  },
  {
    id: 'difficult',
    lawNumber: 'LAW 3',
    stage: 'Break the Response',
    rule: 'Make It Difficult',
    tagline: 'Add 20 seconds of friction to the bad path.',
    science:
      'Human behavior follows the Law of Least Effort. Even a 20-second delay forces your logical prefrontal cortex to wake up and override autopilot.',
    studentPlay:
      'Log out after every session, remove tempting apps from your home screen, and keep your charger away from your bed.',
    accent: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.28)',
  },
  {
    id: 'unsatisfying',
    lawNumber: 'LAW 4',
    stage: 'Break the Reward',
    rule: 'Make It Unsatisfying',
    tagline: 'Make the consequence instant, not delayed.',
    science:
      'We repeat what feels immediately rewarding and avoid what feels immediately painful. Accountability adds an instant cost to autopilot.',
    studentPlay:
      'Make a clear pact with a friend on EloHabit and log every loop honestly so your future self is visible right now.',
    accent: '#34d399',
    glow: 'rgba(52, 211, 153, 0.28)',
  },
] as const;

export const REWIRE_TARGET_LOOPS = [
  'Endless Reels / Shorts',
  'Phone in Bed',
  'Procrastinating Study',
  'Stress Snapping / Scrolling',
  'Gaming Autopilot',
  'Boredom Distraction',
] as const;

export const REWIRE_FRICTION_MOVES = [
  'Put phone in another room for my next focus block',
  'Remove the trigger app from my home screen right now',
  'Charge my phone outside arms reach tonight',
  'Replace the trigger with 2 minutes of my real habit',
] as const;
