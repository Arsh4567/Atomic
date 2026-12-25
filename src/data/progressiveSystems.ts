import type {
  BiologicalPhase,
  Habit,
  HabitPillar,
  HabitSystemStep,
  HabitTier,
  HabitTimeWindow,
  SystemMeta,
} from '../types';
import { TIER_TO_ELO, TIER_TO_LABEL } from './habitsCatalog';

export interface SystemChainBlock {
  id: 'morning' | 'deep' | 'midday' | 'evening';
  label: string;
  /** Offset from wake time in minutes (T+0:00 = 0). */
  offsetStartMin: number;
  offsetEndMin: number;
  pillar: HabitPillar;
  timeWindow: HabitTimeWindow;
  circadianPhase: BiologicalPhase;
  tier: HabitTier;
  summary: string;
  steps: HabitSystemStep[];
}

export interface ProgressiveSystem {
  tier: number; // 1–10
  slug: string;
  name: string;
  archetype: string;
  targetUser: string;
  identityVote: string;
  earnedUnlockOnly: boolean;
  unlockRequirement?: string;
  wakeDriftMin: number;
  sleepFloorHours: number;
  deepWorkMinutes: number;
  deepWorkSplit: string;
  trainingMinutesPerWeek: number;
  trainingDaysPerWeek: number;
  coldExposureMinPerWeek: number;
  screenFreeAmMin: number;
  screenFreePmMin: number;
  plannedRestDaysPerWeek: number;
  discomfortRepsPerWeek: number;
  trainJumpRatio: number | null;
  restNote: string;
  blocks: [SystemChainBlock, SystemChainBlock, SystemChainBlock, SystemChainBlock];
}

export interface CapacityQuestionOption {
  label: string;
  score: number; // 0–20
}

export interface CapacityQuestion {
  id: 'sleep' | 'focus' | 'training' | 'digital' | 'schedule';
  dimension: string;
  whyItMatters: string;
  options: [CapacityQuestionOption, CapacityQuestionOption, CapacityQuestionOption];
}

export interface CruciblePhase {
  name: string;
  window: string;
  objective: string;
  standards: string;
  escalations: string;
}

export interface CruciblePlan {
  id: 'protocol-zero' | 'iron-monk-21' | 'apex-comeback-90';
  code: 'Plan A' | 'Plan B' | 'Plan C';
  days: 10 | 21 | 90;
  name: string;
  subtitle: string;
  purpose: string;
  entryGate: string;
  deepWorkMandate: string;
  physicalMandate: string;
  digitalRule: string;
  coldStillnessRule: string;
  failureRule: string;
  postPlanTransition: string;
  rules: string[];
  phases: CruciblePhase[];
}

export interface SafetyScreeningItem {
  id: string;
  title: string;
  summary: string;
  swap: string;
}

/** Shift a HH:MM wake time string by offset minutes into 24h HH:MM. */
export function formatOffsetClock(wakeTime: string, offsetMinutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(wakeTime || '06:30');
  const h = match ? Math.min(23, Math.max(0, Number(match[1]))) : 6;
  const m = match ? Math.min(59, Math.max(0, Number(match[2]))) : 30;
  const total = ((h * 60 + m + offsetMinutes) % 1440 + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatRelativeOffset(offsetMinutes: number): string {
  const h = Math.floor(offsetMinutes / 60);
  const m = offsetMinutes % 60;
  return `T+${h}:${String(m).padStart(2, '0')}`;
}

const mkStep = (
  prefix: string,
  idx: number,
  title: string,
  instruction: string,
  durationSeconds: number
): HabitSystemStep => ({
  id: `${prefix}_${idx}`,
  title,
  instruction,
  durationSeconds,
});

export const PROGRESSIVE_SYSTEMS: ProgressiveSystem[] = [
  {
    tier: 1,
    slug: 'ignition',
    name: 'Ignition',
    archetype: 'Zero-to-One Baseline',
    targetUser: 'Overwhelmed beginners, chronic snoozers, or rebuilding after burnout.',
    identityVote: 'I start my day on my terms and finish one concrete promise.',
    earnedUnlockOnly: false,
    wakeDriftMin: 30,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 45,
    deepWorkSplit: '1×45m',
    trainingMinutesPerWeek: 150,
    trainingDaysPerWeek: 5,
    coldExposureMinPerWeek: 3.5,
    screenFreeAmMin: 30,
    screenFreePmMin: 30,
    plannedRestDaysPerWeek: 2,
    discomfortRepsPerWeek: 2,
    trainJumpRatio: null,
    restNote: '2 full rest days/wk · 2 mild discomfort reps/wk (stairs, 1 screen-free meal).',
    blocks: [
      {
        id: 'morning',
        label: 'Morning Ignition',
        offsetStartMin: 0,
        offsetEndMin: 45,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 1,
        summary: 'Wake ±30m → Bed → 500 ml water → 30s cold finish → 10m sunlight walk → 30m phone-free.',
        steps: [
          mkStep('s1m', 1, 'Up & reset', 'Feet on floor within 60s (no snooze). Make bed tightly and drink 500 ml water.', 300),
          mkStep('s1m', 2, 'Wash & 30s cold', 'Brush teeth, wash face, finish shower with 30s cold water.', 600),
          mkStep('s1m', 3, 'Morning light walk', 'Step outdoors for 10m natural sunlight and brisk walk. Phone-free.', 600),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (45m)',
        offsetStartMin: 120,
        offsetEndMin: 180,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 1,
        summary: 'Phone out of room → Write #1 task → 1×45m focus → 10-word resume note → 15m offline break.',
        steps: [
          mkStep('s1d', 1, 'Stage workspace', 'Place phone in another room. Write your single most important task on paper.', 120),
          mkStep('s1d', 2, 'Focus block (45m)', 'Execute 45 minutes uninterrupted on that single task.', 2700),
          mkStep('s1d', 3, 'Resume note & break', 'Write a 10-word ready-to-resume note. Take a 15m screen-free break.', 900),
        ],
      },
      {
        id: 'midday',
        label: 'Midday & Movement',
        offsetStartMin: 390,
        offsetEndMin: 660,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 1,
        summary: 'Screen-free lunch → 10m post-lunch walk → 30m structured movement (5d/wk = 150m/wk).',
        steps: [
          mkStep('s1mid', 1, 'Post-lunch walk', 'Eat lunch away from screens, then take a 10m brisk walk.', 600),
          mkStep('s1mid', 2, 'Structured movement', '30m brisk walk, bodyweight circuit, or Zone 2 cycling.', 1800),
        ],
      },
      {
        id: 'evening',
        label: 'Evening Shutdown',
        offsetStartMin: 900,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 1,
        summary: 'Screens off 30m pre-bed → Charge phone outside → Stage tomorrow → 1-line log → 5 pages → ≥7.5h sleep.',
        steps: [
          mkStep('s1e', 1, 'Stage & log', 'Charge phone outside bedroom. Lay out clothes, fill water, log 1 kept promise.', 300),
          mkStep('s1e', 2, 'Read 5 pages', 'Read 5 physical pages under dim light, then lights out for ≥7.5h sleep.', 900),
        ],
      },
    ],
  },
  {
    tier: 2,
    slug: 'foundation',
    name: 'Foundation',
    archetype: 'Rhythm Lock',
    targetUser: 'Starters who nail mornings but lose discipline by afternoon.',
    identityVote: 'My schedule dictates my actions, not my mood.',
    earnedUnlockOnly: false,
    wakeDriftMin: 20,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 60,
    deepWorkSplit: '2×30m',
    trainingMinutesPerWeek: 180,
    trainingDaysPerWeek: 5,
    coldExposureMinPerWeek: 5,
    screenFreeAmMin: 45,
    screenFreePmMin: 45,
    plannedRestDaysPerWeek: 2,
    discomfortRepsPerWeek: 3,
    trainJumpRatio: 1.2,
    restNote: '2 planned rest days/wk · 3 discomfort reps/wk (45m screen blackout, far parking, hard chore first).',
    blocks: [
      {
        id: 'morning',
        label: 'Morning Ignition',
        offsetStartMin: 0,
        offsetEndMin: 50,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 1,
        summary: 'Wake ±20m → 500 ml water + salt → 60s cold finish → 15m sunlight walk → 5m cyclic sighing → 45m phone-free.',
        steps: [
          mkStep('s2m', 1, 'Hydrate & make bed', 'Make bed and drink 500 ml water with a pinch of sea salt (if appropriate).', 240),
          mkStep('s2m', 2, 'Cold finish (60s)', 'Oral hygiene, wash face, finish shower with 60s cold water.', 420),
          mkStep('s2m', 3, 'Sunlight walk (15m)', '15m outdoor light walk without sunglasses (if safe). Phone-free.', 900),
          mkStep('s2m', 4, 'Cyclic sighing (5m)', 'Double nasal inhale + long slow mouth exhale for 5 minutes.', 300),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (2×30m)',
        offsetStartMin: 120,
        offsetEndMin: 210,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 2,
        summary: '2×30m monotasking blocks with 10m offline break and 1-line resume notes. Messages only after Block 1.',
        steps: [
          mkStep('s2d', 1, 'Block 1 (30m)', 'Single task, zero tabs, phone away. Finish with 1-line resume note.', 1800),
          mkStep('s2d', 2, 'Offline break (10m)', 'Walk or look out a window. No scrolling.', 600),
          mkStep('s2d', 3, 'Block 2 (30m)', 'Continue priority work. Finish with 1-line resume note.', 1800),
        ],
      },
      {
        id: 'midday',
        label: 'NSDR & Training',
        offsetStartMin: 390,
        offsetEndMin: 660,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 2,
        summary: 'Protein lunch → 10m NSDR → 36m avg training (5d/wk = 180m/wk).',
        steps: [
          mkStep('s2mid', 1, 'Afternoon NSDR (10m)', 'Post-lunch non-sleep deep rest during the afternoon dip.', 600),
          mkStep('s2mid', 2, 'Training session', '3×40m resistance + 2×30m Zone 2 incline walk/jog (180m/wk).', 2160),
        ],
      },
      {
        id: 'evening',
        label: 'Evening Shutdown',
        offsetStartMin: 900,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 2,
        summary: 'Caffeine off ≥6h pre-bed → Dim lights 45m → Top 3 tomorrow → Rate 1–10 → 8 pages → ≥7.5h sleep.',
        steps: [
          mkStep('s2e', 1, 'Plan & rate', 'Dim overhead lights. Set Top 3 for tomorrow and rate discipline (1–10).', 300),
          mkStep('s2e', 2, 'Read 8 pages', 'Read 8 physical non-fiction pages. Lights out for ≥7.5h sleep.', 1200),
        ],
      },
    ],
  },
  {
    tier: 3,
    slug: 'momentum',
    name: 'Momentum',
    archetype: 'Friction Cutter',
    targetUser: 'Consistent starters ready for their first 90-minute focus block.',
    identityVote: 'I remove friction from hard work and add friction to distraction.',
    earnedUnlockOnly: false,
    wakeDriftMin: 15,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 90,
    deepWorkSplit: '1×90m',
    trainingMinutesPerWeek: 210,
    trainingDaysPerWeek: 5,
    coldExposureMinPerWeek: 7,
    screenFreeAmMin: 60,
    screenFreePmMin: 60,
    plannedRestDaysPerWeek: 2,
    discomfortRepsPerWeek: 4,
    trainJumpRatio: 1.17,
    restNote: '2 planned rest days/wk · 4 discomfort reps/wk (plain dinner, phone-free walk, 48h app delete).',
    blocks: [
      {
        id: 'morning',
        label: 'Morning Ignition',
        offsetStartMin: 0,
        offsetEndMin: 60,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 2,
        summary: 'Wake ±15m → 600 ml water + electrolytes → 60s cold daily → 15m sunlight walk → 5m breathwork → 60m phone-free.',
        steps: [
          mkStep('s3m', 1, 'Hydrate & cold (60s)', 'Make bed, 600 ml water + electrolytes, brush/wash, 60s cold shower.', 600),
          mkStep('s3m', 2, 'Sunlight walk (15m)', 'No phone, no podcasts — pure outdoor daylight.', 900),
          mkStep('s3m', 3, 'Silent breath (5m)', '5m silent breath awareness or cyclic sighing. Stay phone-free 60m.', 300),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (90m)',
        offsetStartMin: 120,
        offsetEndMin: 240,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 3,
        summary: 'Blocker on → 1×90m deep work on Priority #1 → Resume note → 20m offline break → 45m admin sprint.',
        steps: [
          mkStep('s3d', 1, 'Deep block (90m)', 'Activate site/app blocker. Monotask Priority #1. Save resume note.', 5400),
          mkStep('s3d', 2, 'Recovery break (20m)', 'Hydrate, stretch, daylight view. Zero screens.', 1200),
          mkStep('s3d', 3, 'Shallow sprint (45m)', 'Bounded email and admin batch.', 2700),
        ],
      },
      {
        id: 'midday',
        label: 'NSDR & Training',
        offsetStartMin: 390,
        offsetEndMin: 660,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 2,
        summary: '10–15m NSDR → 210m/wk training (5d/wk) → 7,000+ daily steps.',
        steps: [
          mkStep('s3mid', 1, 'NSDR (12m)', 'Post-lunch non-sleep deep rest.', 720),
          mkStep('s3mid', 2, 'Training session', '3×45m strength + 2×37–40m Zone 2 cardio. Hit 7,000+ steps.', 2520),
        ],
      },
      {
        id: 'evening',
        label: 'Evening Shutdown',
        offsetStartMin: 900,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 2,
        summary: 'Caffeine off 6–8h → Dinner 2.5–3h pre-bed → 60m amber wind-down → Stage gear + Top 3 → 10 pages.',
        steps: [
          mkStep('s3e', 1, 'Stage environment', 'Stage gym gear, desk, and tomorrow’s Top 3 Priorities under amber light.', 300),
          mkStep('s3e', 2, 'Read 10 pages', 'Read 10 physical non-fiction pages. Protect ≥7.5h sleep.', 1200),
        ],
      },
    ],
  },
  {
    tier: 4,
    slug: 'operator',
    name: 'Operator',
    archetype: 'Structured Output',
    targetUser: 'Builders and professionals shipping 2 protected hours before messages.',
    identityVote: 'I execute two protected hours of high-value creation before the world gets my attention.',
    earnedUnlockOnly: false,
    wakeDriftMin: 15,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 120,
    deepWorkSplit: '2×60m',
    trainingMinutesPerWeek: 240,
    trainingDaysPerWeek: 5,
    coldExposureMinPerWeek: 9,
    screenFreeAmMin: 60,
    screenFreePmMin: 60,
    plannedRestDaysPerWeek: 2,
    discomfortRepsPerWeek: 5,
    trainJumpRatio: 1.14,
    restNote: '2 rest days/wk · 5 discomfort reps/wk (include 1 uncomfortable career/skill rep).',
    blocks: [
      {
        id: 'morning',
        label: 'Morning Ignition',
        offsetStartMin: 0,
        offsetEndMin: 60,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 2,
        summary: 'Wake ±15m → 600–750 ml water + salt → 90s cold (6d/wk) → 15–20m sunlight walk → 10m silent meditation → 60m phone-free.',
        steps: [
          mkStep('s4m', 1, 'Hydrate & 90s cold', 'Make bed, hydrate, 90s cold shower with controlled nasal breathing.', 540),
          mkStep('s4m', 2, 'Sunlight walk (18m)', 'Outdoor daylight walk without phone.', 1080),
          mkStep('s4m', 3, 'Silent meditation (10m)', 'No guided audio. Observe breath and settle attention.', 600),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (2×60m)',
        offsetStartMin: 90,
        offsetEndMin: 300,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 3,
        summary: 'Block 1 (60m) → Resume note → 15m offline break → Block 2 (60m). Email only after T+5:00.',
        steps: [
          mkStep('s4d', 1, 'Deep Block 1 (60m)', 'Priority #1 creation. End with 10-word resume note.', 3600),
          mkStep('s4d', 2, 'Offline break (15m)', 'Screen-free reset: walk, stretch, hydrate.', 900),
          mkStep('s4d', 3, 'Deep Block 2 (60m)', 'Second protected hour. End with resume note before opening messages.', 3600),
        ],
      },
      {
        id: 'midday',
        label: 'NSDR & Training',
        offsetStartMin: 390,
        offsetEndMin: 660,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 3,
        summary: 'Protein lunch (~1.6 g/kg) → 15m NSDR → 240m/wk training (5d/wk). Separate cold ≥4h from lifting.',
        steps: [
          mkStep('s4mid', 1, 'NSDR (15m)', 'Midday non-sleep deep rest.', 900),
          mkStep('s4mid', 2, 'Training session', '3×50m progressive resistance + 2×45m Zone 2 cardio (240m/wk).', 2880),
        ],
      },
      {
        id: 'evening',
        label: 'Shutdown & Audit',
        offsetStartMin: 900,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 2,
        summary: 'Caffeine off ≥8h → Last meal ≥3h → 5m Work Shutdown → Reality Check → 60m dim-light + 10 pages.',
        steps: [
          mkStep('s4e', 1, 'Work Shutdown (5m)', 'Capture loose tasks, close laptop, verbalize shutdown.', 300),
          mkStep('s4e', 2, 'Reality Check & read', 'Audit Top 3 + expose 1 honest excuse. Read 10 physical pages.', 1200),
        ],
      },
    ],
  },
  {
    tier: 5,
    slug: 'vanguard',
    name: 'Vanguard',
    archetype: 'Dopamine Control',
    targetUser: 'Disciplined operators hitting the Søberg 11m/wk cold threshold and dropping numbing vices.',
    identityVote: 'I govern my impulses; cheap stimulation does not negotiate with me.',
    earnedUnlockOnly: false,
    wakeDriftMin: 10,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 150,
    deepWorkSplit: '90m+60m',
    trainingMinutesPerWeek: 270,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 11,
    screenFreeAmMin: 60,
    screenFreePmMin: 90,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 5,
    trainJumpRatio: 1.12,
    restNote: '1 active-recovery day/wk · 5 discomfort reps/wk (incl. 24h recreational screen fast).',
    blocks: [
      {
        id: 'morning',
        label: 'Morning Ignition',
        offsetStartMin: 0,
        offsetEndMin: 60,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 3,
        summary: 'Wake ±10m → 750 ml water → 2m cold (11m/wk) → 20m sunlight walk → 10m silent meditation → 60m phone-free.',
        steps: [
          mkStep('s5m', 1, 'Hydrate & 2m cold', 'Make bed, 750 ml water + electrolytes, 2m deliberate cold shower.', 600),
          mkStep('s5m', 2, 'Sunlight walk (20m)', 'Outdoor daylight walk without phone.', 1200),
          mkStep('s5m', 3, 'Silent meditation (10m)', 'Unassisted silent sit. Optional 90m caffeine delay.', 600),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (90+60m)',
        offsetStartMin: 90,
        offsetEndMin: 330,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 3,
        summary: 'Block 1 (90m) phone locked + internet blocked → 20m reset → Block 2 (60m) → 20m comms batch.',
        steps: [
          mkStep('s5d', 1, 'Deep Block 1 (90m)', 'Internet blocked, phone locked away. End with resume note.', 5400),
          mkStep('s5d', 2, 'Offline reset (20m)', 'Hydrate + 5m mobility. Zero screens.', 1200),
          mkStep('s5d', 3, 'Deep Block 2 (60m)', 'Second deep session, followed by one 20m comms batch.', 3600),
        ],
      },
      {
        id: 'midday',
        label: 'Clean Fuel & Training',
        offsetStartMin: 390,
        offsetEndMin: 660,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 3,
        summary: 'Whole-food lunch → 15m NSDR → 45m training (6d/wk = 270m/wk) → Zero alcohol/drugs.',
        steps: [
          mkStep('s5mid', 1, 'NSDR (15m)', 'Restore focus before afternoon block.', 900),
          mkStep('s5mid', 2, 'Training (45m)', '3d resistance + 3d Zone 2 cardio. Zero alcohol or recreational drugs.', 2700),
        ],
      },
      {
        id: 'evening',
        label: 'Impulse Ledger & Sleep',
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 3,
        summary: 'Zero short-form feeds → Sunset light → 90m wind-down → Impulse Ledger → 15 pages.',
        steps: [
          mkStep('s5e', 1, 'Impulse Ledger', 'Log 1 craving resisted today (point won). Social capped 20m desktop.', 300),
          mkStep('s5e', 2, 'Read 15 pages', 'Read 15 physical non-fiction pages under dim light. ≥7.5h sleep.', 1500),
        ],
      },
    ],
  },
  {
    tier: 6,
    slug: 'ironclad',
    name: 'Ironclad',
    archetype: 'Dual-Block Mastery',
    targetUser: 'High performers locking two 90-min deep blocks and Goggins’s Accountability Mirror.',
    identityVote: 'I do not hide from my weaknesses; I confront them every morning and outwork them.',
    earnedUnlockOnly: false,
    wakeDriftMin: 10,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 180,
    deepWorkSplit: '2×90m',
    trainingMinutesPerWeek: 300,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 14,
    screenFreeAmMin: 90,
    screenFreePmMin: 90,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 6,
    trainJumpRatio: 1.11,
    restNote: '1 active-recovery day/wk · 6 discomfort reps/wk (start avoided task first, bad-weather walk).',
    blocks: [
      {
        id: 'morning',
        label: 'Mirror & Ignition',
        offsetStartMin: 0,
        offsetEndMin: 90,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 3,
        summary: 'Wake ±10m → Accountability Mirror (2m) → 2m cold (14m/wk) → 20m sunlight walk → 10m meditation → 90m phone-free.',
        steps: [
          mkStep('s6m', 1, 'Accountability Mirror', 'Read 3 blunt gaps + today’s exact corrective action aloud.', 120),
          mkStep('s6m', 2, 'Hydrate & 2m cold', '750 ml water + electrolytes, then 2m deliberate cold shower.', 600),
          mkStep('s6m', 3, 'Sunlight walk (20m)', 'Outdoor daylight walk without phone.', 1200),
          mkStep('s6m', 4, 'Silent meditation (10m)', 'Silent sit before starting Deep Block 1.', 600),
        ],
      },
      {
        id: 'deep',
        label: 'Dual Deep (2×90m)',
        offsetStartMin: 120,
        offsetEndMin: 480,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 4,
        summary: 'Morning 90m → 30m break/admin → Midday reset → Afternoon 90m (= 180m/day).',
        steps: [
          mkStep('s6d', 1, 'Deep Block 1 (90m)', 'Hardest creative or analytical work. End with resume note.', 5400),
          mkStep('s6d', 2, 'Break / admin (30m)', 'Offline break and light batch.', 1800),
          mkStep('s6d', 3, 'Deep Block 2 (90m)', 'Phone off, internet blocked. Finish with shutdown ritual.', 5400),
        ],
      },
      {
        id: 'midday',
        label: 'NSDR & Training (50m)',
        offsetStartMin: 360,
        offsetEndMin: 600,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 3,
        summary: 'Whole-food lunch + 20m NSDR → 50m training (6d/wk = 300m/wk) → 8,500+ steps.',
        steps: [
          mkStep('s6mid', 1, 'NSDR (20m)', 'Full afternoon neural recovery.', 1200),
          mkStep('s6mid', 2, 'Training (50m)', '3d strength + 2d Zone 2 + 1d intervals. 8,500+ daily steps.', 3000),
        ],
      },
      {
        id: 'evening',
        label: 'Seneca Audit & Sleep',
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 3,
        summary: 'Caffeine off 8–10h → Dinner ≥3h → 90m wind-down → Seneca 3-question audit → 15 pages.',
        steps: [
          mkStep('s6e', 1, 'Seneca Audit', 'Answer: Fault resisted? Where improved? What to correct tomorrow?', 360),
          mkStep('s6e', 2, 'Read 15 pages', 'Read 15 physical non-fiction pages under dim light.', 1500),
        ],
      },
    ],
  },
  {
    tier: 7,
    slug: 'stoic-engine',
    name: 'Stoic Engine',
    archetype: 'Voluntary Adversity',
    targetUser: 'Self-starters ready for daily Stoic inoculation and Norwegian 4×4 VO2 max.',
    identityVote: 'Discomfort is my training ground; external provocations do not command my nervous system.',
    earnedUnlockOnly: false,
    wakeDriftMin: 10,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 210,
    deepWorkSplit: '2×90m+30m',
    trainingMinutesPerWeek: 330,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 17.5,
    screenFreeAmMin: 90,
    screenFreePmMin: 90,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 7,
    trainJumpRatio: 1.1,
    restNote: '1 active-recovery day/wk · 7 daily Stoic discomfort reps/wk (name aversion tested).',
    blocks: [
      {
        id: 'morning',
        label: 'Premeditatio & Ignition',
        offsetStartMin: 0,
        offsetEndMin: 90,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 3,
        summary: 'Wake ±10m → 1 L water → 2.5m cold (17.5m/wk) → 20m walk + 5m sighing → 15m meditation → Premeditatio Malorum.',
        steps: [
          mkStep('s7m', 1, 'Hydrate & 2.5m cold', '1 L water + electrolytes, 2.5m cold shower or 10–15°C plunge.', 450),
          mkStep('s7m', 2, 'Walk & sighing', '20m sunlight walk + 5m cyclic sighing.', 1500),
          mkStep('s7m', 3, 'Meditation & Premeditatio', '15m silent sit + 3m Premeditatio Malorum (pre-write calm response).', 1080),
        ],
      },
      {
        id: 'deep',
        label: 'Deep Work (210m)',
        offsetStartMin: 120,
        offsetEndMin: 510,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 4,
        summary: '2×90m + 30m review (= 210m/day). Two fixed 30m comms windows.',
        steps: [
          mkStep('s7d', 1, 'Deep Block 1 (90m)', 'Primary work. Resume note at boundary.', 5400),
          mkStep('s7d', 2, 'Offline break (20m)', 'Reset eyes and hydrate.', 1200),
          mkStep('s7d', 3, 'Deep Block 2 (90m)', 'Second deep sprint. Resume note.', 5400),
          mkStep('s7d', 4, 'Review block (30m)', 'Precision review and synthesis.', 1800),
        ],
      },
      {
        id: 'midday',
        label: 'VO2 & Training (55m)',
        offsetStartMin: 360,
        offsetEndMin: 600,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 4,
        summary: 'Zero added sugar → 20m NSDR → 55m avg training (incl. Norwegian 4×4 VO2 max) → 10,000 steps.',
        steps: [
          mkStep('s7mid', 1, 'NSDR (20m)', 'Restore prefrontal alertness.', 1200),
          mkStep('s7mid', 2, 'Training (55m)', '3×60m strength + 2×55m Zone 2 + 1× Norwegian 4×4 VO2 max.', 3300),
        ],
      },
      {
        id: 'evening',
        label: "Don't React Audit",
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 3,
        summary: "Don't React emotional audit → Dinner ≥3h → Sunset light → 90m analog → 20 dense pages.",
        steps: [
          mkStep('s7e', 1, "Don't React audit", 'Log any frustration: separate objective fact from value judgment.', 360),
          mkStep('s7e', 2, 'Read 20 pages', '20 physical pages non-fiction/philosophy. Phone locked.', 1800),
        ],
      },
    ],
  },
  {
    tier: 8,
    slug: 'monk-protocol',
    name: 'Monk Protocol',
    archetype: 'High-Isolation',
    targetUser: 'Proven Tier 7 completers entering high-isolation creation sprints.',
    identityVote: 'I trade shallow noise for monastic depth and verifiable output.',
    earnedUnlockOnly: true,
    unlockRequirement: '14 consecutive days at ≥85% adherence on Tier 7.',
    wakeDriftMin: 5,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 240,
    deepWorkSplit: '2×90m+60m',
    trainingMinutesPerWeek: 360,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 21,
    screenFreeAmMin: 120,
    screenFreePmMin: 90,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 7,
    trainJumpRatio: 1.09,
    restNote: '1 Sunday decompression day/wk · 7 daily discomfort reps/wk · Zero passive entertainment Mon–Sat.',
    blocks: [
      {
        id: 'morning',
        label: 'Monk Ignition',
        offsetStartMin: 0,
        offsetEndMin: 120,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 4,
        summary: 'Wake ±5m → 1 L water → 3.5m cold (21m/wk) → 25m walk (phone home) → 15m silent meditation → 120m phone-free.',
        steps: [
          mkStep('s8m', 1, 'Hydrate & 3.5m cold', '1 L water + electrolytes, 3.5m deliberate cold exposure (6d/wk).', 450),
          mkStep('s8m', 2, 'Phone-free walk (25m)', 'Leave phone at home for 25m outdoor daylight walk.', 1500),
          mkStep('s8m', 3, 'Silent meditation (15m)', 'Deep Block 1 starts before touching your phone.', 900),
        ],
      },
      {
        id: 'deep',
        label: 'Peak Deep (240m)',
        offsetStartMin: 60,
        offsetEndMin: 510,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 4,
        summary: '90m + 90m + 60m (= 240m ceiling). Mobile internet disabled. 1h shallow-work cap.',
        steps: [
          mkStep('s8d', 1, 'Deep Block 1 (90m)', 'Mobile internet disabled. Resume note.', 5400),
          mkStep('s8d', 2, 'Deep Block 2 (90m)', 'After 20m movement break. Resume note.', 5400),
          mkStep('s8d', 3, 'Deep Block 3 (60m)', 'Close at 240m ceiling. Cap shallow work at 1h.', 3600),
        ],
      },
      {
        id: 'midday',
        label: 'Fuel & Training (60m)',
        offsetStartMin: 360,
        offsetEndMin: 600,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 4,
        summary: 'Pre-prepped whole foods → 20m NSDR → 60m training (6d/wk = 360m/wk).',
        steps: [
          mkStep('s8mid', 1, 'NSDR (20m)', 'Deep afternoon neural reset.', 1200),
          mkStep('s8mid', 2, 'Training (60m)', '3×60m heavy compound + 2×65m Zone 2 + 1×50m 4×4 + carries.', 3600),
        ],
      },
      {
        id: 'evening',
        label: 'Power List & Audit',
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 4,
        summary: 'Zero passive media Mon–Sat → 3 Extra Power List tasks → Mirror + Comeback Rating → 20 dense pages.',
        steps: [
          mkStep('s8e', 1, 'Mirror & Power List', 'Verify 3 extra high-leverage tasks + Accountability Mirror rating.', 360),
          mkStep('s8e', 2, 'Read 20 pages', 'Dense non-fiction under dim light. ≥7.5h sleep.', 1800),
        ],
      },
    ],
  },
  {
    tier: 9,
    slug: 'apex-operator',
    name: 'Apex Operator',
    archetype: 'Hybrid Conditioning',
    targetUser: 'High-capacity builders pairing 4h peak output with hybrid athletics and social courage.',
    identityVote: 'When my brain hits 40%, I access the reserve tank calmly and intelligently.',
    earnedUnlockOnly: true,
    unlockRequirement: '14 consecutive days at ≥85% adherence on Tier 8.',
    wakeDriftMin: 5,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 240,
    deepWorkSplit: '3×80m',
    trainingMinutesPerWeek: 420,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 25,
    screenFreeAmMin: 120,
    screenFreePmMin: 120,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 7,
    trainJumpRatio: 1.17,
    restNote: '1 low-impact recovery day/wk · 7 discomfort reps/wk incl. 2 social-courage reps.',
    blocks: [
      {
        id: 'morning',
        label: 'Productive Walk & Ignition',
        offsetStartMin: 0,
        offsetEndMin: 120,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 4,
        summary: 'Wake ±5m → 1 L water → 25m/wk cold → 30m walk + Productive Meditation → 15m sit + 5m sighing → 120m phone-free.',
        steps: [
          mkStep('s9m', 1, 'Cold exposure (~4–5m)', '1 L water + electrolytes, deliberate cold targeting 25m/wk.', 420),
          mkStep('s9m', 2, 'Productive walk (30m)', 'Hold ONE hard problem in mind while walking outdoors.', 1800),
          mkStep('s9m', 3, 'Sit & sighing (20m)', '15m silent meditation + 5m cyclic sighing.', 1200),
        ],
      },
      {
        id: 'deep',
        label: 'Artifact Blocks (3×80m)',
        offsetStartMin: 120,
        offsetEndMin: 510,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 4,
        summary: '3×80m peak blocks separated by 20m offline transitions. Log 1 shipped artifact per block.',
        steps: [
          mkStep('s9d', 1, 'Block 1 (80m)', 'Peak complexity. Ship 1 concrete artifact.', 4800),
          mkStep('s9d', 2, 'Block 2 (80m)', 'After 20m offline horizon-gaze break. Ship artifact #2.', 4800),
          mkStep('s9d', 3, 'Block 3 (80m)', 'After 20m offline break. Ship artifact #3.', 4800),
        ],
      },
      {
        id: 'midday',
        label: 'Hybrid Training (70m)',
        offsetStartMin: 360,
        offsetEndMin: 600,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 4,
        summary: 'Whole foods (≥1.6 g/kg protein) → 20m NSDR → 70m avg training (420m/wk, splits ≥6h apart).',
        steps: [
          mkStep('s9mid', 1, 'NSDR (20m)', 'Restore nervous system between heavy blocks.', 1200),
          mkStep('s9mid', 2, 'Hybrid training (70m)', '3×60m strength + 2×60m Zone 2 + 2×35m 4×4 (≥48h apart) + 50m core.', 4200),
        ],
      },
      {
        id: 'evening',
        label: 'Cookie Jar & Blackout',
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 4,
        summary: 'Caffeine off 10–12h → 120m digital blackout → Cookie Jar + Seneca Audit → 25 pages.',
        steps: [
          mkStep('s9e', 1, 'Cookie Jar & Audit', 'Log 1 hard obstacle conquered + Seneca evening reflection.', 420),
          mkStep('s9e', 2, 'Read 25 pages', '25 physical non-fiction pages during 120m digital blackout.', 2100),
        ],
      },
    ],
  },
  {
    tier: 10,
    slug: 'mentally-dangerous',
    name: 'Mentally Dangerous',
    archetype: 'Full-Spectrum Mastery',
    targetUser: 'Top-tier finishers with sustained Tier 9 adherence.',
    identityVote: 'I am completely self-governed—calm in chaos, lethal in execution, unbribable by comfort.',
    earnedUnlockOnly: true,
    unlockRequirement: '14 consecutive days at ≥85% adherence on Tier 9.',
    wakeDriftMin: 0,
    sleepFloorHours: 7.5,
    deepWorkMinutes: 240,
    deepWorkSplit: '2×90m+60m',
    trainingMinutesPerWeek: 480,
    trainingDaysPerWeek: 6,
    coldExposureMinPerWeek: 30,
    screenFreeAmMin: 120,
    screenFreePmMin: 120,
    plannedRestDaysPerWeek: 1,
    discomfortRepsPerWeek: 7,
    trainJumpRatio: 1.14,
    restNote: 'Sunday deload · 1 daily social-courage rep · Monthly 72h Seneca Simplicity Block.',
    blocks: [
      {
        id: 'morning',
        label: 'Full-Spectrum Ignition',
        offsetStartMin: 0,
        offsetEndMin: 120,
        pillar: 'Body & Energy',
        timeWindow: 'morning',
        circadianPhase: 1,
        tier: 4,
        summary: 'Wake ±0m (7d/wk) → 1 L water → 5m cold (30m/wk) → 30m ruck + Productive Meditation → 20m stillness → Mirror + Premeditatio.',
        steps: [
          mkStep('s10m', 1, 'Cold exposure (5m)', '1 L water + electrolytes, 5m deliberate cold with slow nasal exhales.', 480),
          mkStep('s10m', 2, 'Sunrise ruck (30m)', 'Productive Meditation on 1 problem. Zero audio.', 1800),
          mkStep('s10m', 3, 'Stillness & Mirror (25m)', '20m silent stillness + 5m Accountability Mirror & Premeditatio.', 1500),
        ],
      },
      {
        id: 'deep',
        label: 'Peak Ceiling (240m)',
        offsetStartMin: 120,
        offsetEndMin: 540,
        pillar: 'Focus & Mind',
        timeWindow: 'anytime',
        circadianPhase: 1,
        tier: 4,
        summary: '90m + 90m + 60m (= 240m ceiling) + 20m offline breaks + 3 Extra Power List Critical Tasks.',
        steps: [
          mkStep('s10d', 1, 'Deep Block 1 (90m)', 'Mobile & desktop blockers locked. Resume note.', 5400),
          mkStep('s10d', 2, 'Deep Block 2 (90m)', 'After 20m offline break. Resume note.', 5400),
          mkStep('s10d', 3, 'Deep Block 3 (60m)', 'Close at 240m + execute 3 Extra Power List tasks.', 3600),
        ],
      },
      {
        id: 'midday',
        label: 'NSDR & Training (80m)',
        offsetStartMin: 360,
        offsetEndMin: 620,
        pillar: 'Body & Energy',
        timeWindow: 'anytime',
        circadianPhase: 2,
        tier: 4,
        summary: 'Single-ingredient fuel (≥1.6 g/kg protein) → 20m NSDR → 80m training (480m/wk). Auto-deload if HRV drops >1 SD.',
        steps: [
          mkStep('s10mid', 1, 'NSDR (20m)', 'Midday parasympathetic recovery.', 1200),
          mkStep('s10mid', 2, 'Training (80m)', '3×60m strength + 3×50m Zone 2 + 2×35m 4×4 + 80m mobility/wk.', 4800),
        ],
      },
      {
        id: 'evening',
        label: 'Full Stoic AAR & Sleep',
        offsetStartMin: 870,
        offsetEndMin: 990,
        pillar: 'Discipline & Order',
        timeWindow: 'evening',
        circadianPhase: 3,
        tier: 4,
        summary: '12h caffeine cutoff → Sunset light → 120m analog evening → Full Stoic AAR → 25–30 pages → 18–20°C dark room.',
        steps: [
          mkStep('s10e', 1, 'Stoic After-Action Review', 'Facts vs. judgments, impulse wins, stage tomorrow’s 3 critical missions.', 480),
          mkStep('s10e', 2, 'Read 25–30 pages', 'Dense non-fiction under warm low light. Protected ≥7.5h sleep.', 2100),
        ],
      },
    ],
  },
];

/** Converts any ProgressiveSystem into 4 ready-to-run Habit[] entries anchored to the user's wakeTime. */
export function buildSystemHabits(system: ProgressiveSystem, wakeTime = '06:30'): {
  habits: Habit[];
  meta: SystemMeta;
} {
  const habits: Habit[] = system.blocks.map((block) => {
    const startClock = formatOffsetClock(wakeTime, block.offsetStartMin);
    const endClock = formatOffsetClock(wakeTime, block.offsetEndMin);
    const relLabel = formatRelativeOffset(block.offsetStartMin);
    const totalSec = block.steps.reduce((acc, s) => acc + s.durationSeconds, 0);
    const totalMin = Math.max(1, Math.round(totalSec / 60));

    return {
      id: `sys_t${system.tier}_${block.id}`,
      pillar: block.pillar,
      tier: block.tier,
      tierLabel: TIER_TO_LABEL[block.tier],
      habitElo: TIER_TO_ELO[block.tier],
      name: `${block.label} · ${startClock}`,
      actionSpec: `[${relLabel} · ${startClock}–${endClock}] ${block.summary}`,
      timeNeeded: `${totalMin} min`,
      durationSeconds: totalSec,
      estimatedMinutes: totalMin,
      coreBenefit: system.identityVote,
      fixesProblem: system.targetUser,
      contextTag: 'Daily',
      timeWindow: block.timeWindow,
      circadianPhase: block.circadianPhase,
      systemTag: `Tier ${system.tier} · ${system.name}`,
      steps: block.steps,
    };
  });

  const meta: SystemMeta = {
    id: `sys_tier_${system.tier}_${system.slug}`,
    name: `Tier ${system.tier} · ${system.name}`,
    description: `${system.archetype} · ${system.deepWorkSplit} deep work · ${system.trainingMinutesPerWeek}m/wk training · ${system.plannedRestDaysPerWeek}d/wk rest`,
    source: 'custom',
    loadedAt: new Date().toISOString(),
    targetDailyCount: 4,
  };

  return { habits, meta };
}

/** 60-Second Onboarding Capacity Index (5 dimensions × 20 pts = 0–100). */
export const CAPACITY_QUESTIONS: CapacityQuestion[] = [
  {
    id: 'sleep',
    dimension: 'Sleep regularity & floor',
    whyItMatters: 'Under 7h degrades prefrontal vigilance and impulse control.',
    options: [
      { label: '<6.5h or wake swings >90m', score: 4 },
      { label: '6.5–7.5h · swings 30–60m', score: 12 },
      { label: '≥7.5h · wake within ±20m', score: 20 },
    ],
  },
  {
    id: 'focus',
    dimension: 'Uninterrupted focus stamina',
    whyItMatters: 'Prevents Day-1 burnout when scaling deep-work blocks.',
    options: [
      { label: '<20m before checking feeds', score: 4 },
      { label: '30–60m single-task focus', score: 12 },
      { label: '≥90m phone-off deep work', score: 20 },
    ],
  },
  {
    id: 'training',
    dimension: 'Weekly physical conditioning',
    whyItMatters: 'Keeps adjacent tier load jumps inside 1.09–1.20x.',
    options: [
      { label: '0–1 sessions/wk (<60m)', score: 4 },
      { label: '2–3 sessions/wk (90–180m)', score: 12 },
      { label: '4–6 sessions/wk (240m+)', score: 20 },
    ],
  },
  {
    id: 'digital',
    dimension: 'Digital & impulse friction',
    whyItMatters: 'High-stimulation feeds amplify cue reactivity.',
    options: [
      { label: 'Phone in bed · >3h/day feeds', score: 4 },
      { label: 'Checked <30m · 1–3h/day', score: 12 },
      { label: 'Screen-free 1h · <45m/day', score: 20 },
    ],
  },
  {
    id: 'schedule',
    dimension: 'Schedule control & life load',
    whyItMatters: 'Stable contexts accelerate habit automaticity.',
    options: [
      { label: 'Chaotic / shift / high crisis load', score: 4 },
      { label: 'Fixed 9–5 or classes', score: 12 },
      { label: 'High morning & evening control', score: 20 },
    ],
  },
];

/** Goldilocks Safety Cap: strictly caps initial placement at Tier 7 even for 100/100 scores. */
export function scoreCapacityIndex(answers: Partial<Record<CapacityQuestion['id'], number>>): {
  score: number;
  recommendedTier: number;
  system: ProgressiveSystem;
} {
  const raw =
    (answers.sleep ?? 0) +
    (answers.focus ?? 0) +
    (answers.training ?? 0) +
    (answers.digital ?? 0) +
    (answers.schedule ?? 0);
  const score = Math.max(0, Math.min(100, Math.round(raw)));

  let recommendedTier = 1;
  if (score >= 85) recommendedTier = 7;
  else if (score >= 71) recommendedTier = 6;
  else if (score >= 57) recommendedTier = 5;
  else if (score >= 43) recommendedTier = 4;
  else if (score >= 29) recommendedTier = 3;
  else if (score >= 15) recommendedTier = 2;

  return {
    score,
    recommendedTier,
    system: PROGRESSIVE_SYSTEMS[recommendedTier - 1],
  };
}

/** 3 Standalone Brutal Crucible Plans (Controlled Hormesis). */
export const CRUCIBLE_PLANS: CruciblePlan[] = [
  {
    id: 'protocol-zero',
    code: 'Plan A',
    days: 10,
    name: 'Protocol Zero',
    subtitle: 'The Dopamine & Friction Shock',
    purpose: 'Acute digital shock, craving extinction, and circadian reset.',
    entryGate: 'Tier 1+ with safety sign-off',
    deepWorkMandate: '180m/day (2×90m phone-off)',
    physicalMandate: '60m/day (30m walk/ruck + 30m strength/mobility; Days 5 & 10 recovery)',
    digitalRule: '100% mobile internet blocked (calls/SMS/maps/banking only)',
    coldStillnessRule: '3m cold shower + 10m silent stillness (zero audio)',
    failureRule: 'Strict Day-1 Reset (miss any rule → restart Day 1)',
    postPlanTransition: '2-day controlled re-entry → place on Tier 4–6',
    rules: [
      'Total mobile internet blackout (240h; work internet desktop-only)',
      'Wake ±5m after ≥7.5h sleep + 30m morning walk/ruck (zero audio)',
      '3-minute deliberate cold shower (≥4h away from heavy lifting)',
      '3h monotasked output (2×90m) with 10-word ready-to-resume notes',
      'Second 30m physical session (Days 5 & 10 = mobility + Zone 2)',
      'Whole single-ingredient food, last meal ≥3h pre-bed, zero vices',
      '10m silent stillness + Accountability Mirror line + 15 pages',
    ],
    phases: [
      {
        name: 'The Phantom Reach',
        window: 'Days 1–3',
        objective: 'Survive reflexive phone-checking and cue extinction.',
        standards: 'All 7 non-negotiable rules active.',
        escalations: 'Frame agitation as conditioned cue extinction.',
      },
      {
        name: 'The Boredom Wall',
        window: 'Days 4–6',
        objective: 'Build boredom tolerance as novelty cravings peak.',
        standards: 'Day 5 switches second session to mobility + Zone 2.',
        escalations: 'Deploy 5m cyclic sighing to down-regulate arousal.',
      },
      {
        name: 'The Clarity Surge',
        window: 'Days 7–10',
        objective: 'Stabilize circadian timing and attention span.',
        standards: 'Day 10 mobility + Post-Shock Re-Test.',
        escalations: 'Compare Day-0 vs. Day-10 focus, mood, and sleep.',
      },
    ],
  },
  {
    id: 'iron-monk-21',
    code: 'Plan B',
    days: 21,
    name: 'Iron Monk Crucible',
    subtitle: 'Identity Debt Liquidation',
    purpose: 'Clear the 86% Day-14 cliff and ship 1 concrete mission.',
    entryGate: 'Completed Protocol Zero OR ≥14d on Tier 4+',
    deepWorkMandate: '210m/day (2×90m + 30m) on 1 mission',
    physicalMandate: '60m/day (5d/wk training; Days 7 & 14 active recovery)',
    digitalRule: 'Zero algorithmic feeds, gaming, passive video, or compulsive media',
    coldStillnessRule: '3–5m cold + 15m silent meditation + 5m cyclic sighing',
    failureRule: 'One-Strike Weekly Reset (minor slip = 24h rep; core breach resets 7d block)',
    postPlanTransition: '3-day decompression → place on Tier 6–8',
    rules: [
      '±5m wake, ≥7.5h sleep, caffeine off ≥8h, dinner ≥3h pre-bed',
      'Declare 1 concrete, verifiable 21-day deliverable before Day 1',
      '210m/day deep work (2×90m + 30m) strictly on that mission',
      '60m/day conditioning (Days 7 & 14 = 45m ruck + 15m mobility)',
      '3–5m cold + 15m silent meditation + 5m cyclic sighing',
      'Zero vices, short-form feeds, gaming, passive video, or junk food',
      '1 named Stoic discomfort rep daily + 15 physical non-fiction pages',
      'Nightly Comeback audit (1–10 score, 1 Cookie Jar win, Top 3)',
    ],
    phases: [
      {
        name: 'Demolition',
        window: 'Days 1–7',
        objective: 'Strip noise and lock morning/evening chains.',
        standards: 'All 8 rules; Day 7 mandatory active recovery.',
        escalations: 'Zero entertainment baseline established.',
      },
      {
        name: 'The Cliff',
        window: 'Days 8–14',
        objective: 'Push past the Day-14 abandonment zone without motivation.',
        standards: 'Use Cookie Jar + 5-min start rule when urges spike.',
        escalations: 'One controlled “40% Rule” push per workout.',
      },
      {
        name: 'Peak Output & Ship',
        window: 'Days 15–21',
        objective: 'Execute external courage and ship the declared deliverable.',
        standards: 'Day 21 final deliverable verification.',
        escalations: '2 high-friction external reps (publish, hard talk, timed test).',
      },
    ],
  },
  {
    id: 'apex-comeback-90',
    code: 'Plan C',
    days: 90,
    name: 'Apex Comeback',
    subtitle: 'Total Structural Reconstruction',
    purpose: 'Cross the 59–66 day automaticity zone and harden identity permanently.',
    entryGate: 'Completed 21-Day Crucible OR ≥21d on Tier 6+',
    deepWorkMandate: '180m (P1) → 240m ceiling (P2 & P3)',
    physicalMandate: '6d/wk periodized + 1 recovery + 3-day deloads (Days 28–30, 58–60)',
    digitalRule: 'Zero feeds/substances; P2–3 adds 8:00 PM mobile internet curfew',
    coldStillnessRule: '2m cold/10m sit (P1) → 5m cold/15m sit/10m rehearsal (P2–3)',
    failureRule: 'Half-Phase Checkpoint Reset (resets current 15-day block)',
    postPlanTransition: '7-day mandatory decompression (Days 91–97) → Tier 8–10',
    rules: [
      '±10m wake (P1–2) tightening to ±5m (P3), ≥7.5h sleep, caffeine ≥8h pre-bed',
      'Deep work scales from 180m (P1) to 240m ceiling (P2 & P3)',
      '6d/wk training + 1 recovery + mandatory 40% deload Days 28–30 & 58–60',
      'Zero algorithmic feeds, alcohol, drugs, or fast food; ≥1.6 g/kg protein',
      'Phase 2 adds 8:00 PM mobile internet curfew, 15m NSDR & 3 Power List tasks',
      'Phase 3 adds daily social-courage rep + unannounced act of service',
      'Days 75–77: 72-hour Seneca Simplicity Block',
      'Day 90: ship flagship artifact → mandatory 7-day decompression',
    ],
    phases: [
      {
        name: 'Phase 1 · Demolition & Foundation',
        window: 'Days 1–30',
        objective: 'Kill chronic distractions and lock circadian baseline.',
        standards: '180m deep work, 45–50m training, 2m cold, 10m sit, 10 pages.',
        escalations: 'Days 28–30: 40% volume deload + fitness/focus re-test.',
      },
      {
        name: 'Phase 2 · Crucible Escalation',
        window: 'Days 31–60',
        objective: 'Conquer monotony and cross 59–66d automaticity.',
        standards: '240m deep work, 8 PM curfew, 60m training + 4×4, 5m cold, 15m sit.',
        escalations: '10m mental rehearsal + 3 Power List tasks; Days 58–60 deload.',
      },
      {
        name: 'Phase 3 · Sovereign Mastery',
        window: 'Days 61–90',
        objective: 'External sovereignty, courage, and unannounced service.',
        standards: '±5m wake 7d/wk, all P2 standards maintained.',
        escalations: 'Daily social-courage + service rep; Days 75–77 Seneca block.',
      },
    ],
  },
];

/** Mandatory 15-second Safety Screening & Contraindications Gate (Tiers 7–10 & Crucibles). */
export const SAFETY_SCREENING_ITEMS: SafetyScreeningItem[] = [
  {
    id: 'cardio_cold',
    title: 'Cold & HIIT safety',
    summary: 'Cold immersion and high-intensity intervals spike heart rate and blood pressure.',
    swap: 'With cardiovascular conditions, hypertension, or pregnancy: consult a doctor and use breathwork/cool-contrast swaps.',
  },
  {
    id: 'eating_body',
    title: 'Non-dietary option',
    summary: 'Strict diets and daily physique photos are never mandatory.',
    swap: 'History of disordered eating? Swap diet rules for meal-prep consistency or screen curfews.',
  },
  {
    id: 'hydration',
    title: 'Individualized hydration',
    summary: 'No blind 1-gallon water mandate applies across body sizes.',
    swap: 'Scale fluids to body size, climate, and thirst (respect medical fluid limits).',
  },
  {
    id: 'clinical_note',
    title: 'Mood & fatigue check',
    summary: 'Persistent anhedonia or severe fatigue can signal medical issues, not “too much dopamine.”',
    swap: 'Seek professional evaluation rather than harsher deprivation.',
  },
];

/** 4-item Morning Well-Being composite: Sleep - Fatigue - DOMS - Stress (each 1–7). */
export function computeWellBeingScore(input: {
  sleep: number;
  fatigue: number;
  soreness: number;
  stress: number;
}): {
  score: number;
  deloadRecommended: boolean;
} {
  const clamp = (v: number) => Math.min(7, Math.max(1, Math.round(v)));
  const score = clamp(input.sleep) - clamp(input.fatigue) - clamp(input.soreness) - clamp(input.stress);
  return {
    score,
    deloadRecommended: score <= -11,
  };
}
