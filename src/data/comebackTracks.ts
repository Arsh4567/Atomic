import type { ComebackTrackId } from '../types';

export interface ComebackAnchorDef {
  id: 'morning_primer' | 'deep_output' | 'circadian_shutdown' | 'weekly_calibration';
  label: string;
  shortDesc: string;
  /** Week number when this anchor becomes visible (1 = Day 1, 4 = Week 4+) */
  unlockWeek: number;
}

export interface ComebackTrack {
  id: ComebackTrackId;
  name: string;
  tagline: string;
  accent: 'amber' | 'indigo' | 'sage';
  capstoneExample: string;
  defaultMilestones: string[];
  defaultAnchors: ComebackAnchorDef[];
}

export interface DeepBlockTier {
  tier: number;
  label: string;
  blocks: number[];
  totalMinutes: number;
  note: string;
}

export const DAILY_DEEP_CAP_MINUTES = 240;

/** 8-Tier Deep Focus Ladder (indices 0..7, hard-capped at 240 minutes/day). */
export const DEEP_BLOCK_LADDER: readonly DeepBlockTier[] = [
  { tier: 0, label: '1 × 25m', blocks: [25], totalMinutes: 25, note: 'Easy Restart Floor' },
  { tier: 1, label: '1 × 45m', blocks: [45], totalMinutes: 45, note: 'Steady Start' },
  { tier: 2, label: '1 × 60m', blocks: [60], totalMinutes: 60, note: 'Solid Hour' },
  { tier: 3, label: '2 × 45m', blocks: [45, 45], totalMinutes: 90, note: 'Double Sprint' },
  { tier: 4, label: '2 × 60m', blocks: [60, 60], totalMinutes: 120, note: 'Two Full Hours' },
  { tier: 5, label: '2 × 75m', blocks: [75, 75], totalMinutes: 150, note: 'Deep Builder' },
  { tier: 6, label: '2 × 90m', blocks: [90, 90], totalMinutes: 180, note: 'Pro Rhythm' },
  { tier: 7, label: '2 × 90m + 1 × 60m', blocks: [90, 90, 60], totalMinutes: 240, note: 'Daily 4h Ceiling' },
] as const;

export const DEFAULT_COMEBACK_ANCHORS: ComebackAnchorDef[] = [
  {
    id: 'morning_primer',
    label: 'Morning Reset',
    shortDesc: 'Daylight, 2 min movement, and pick your #1 task for today.',
    unlockWeek: 1,
  },
  {
    id: 'deep_output',
    label: 'Deep Focus Block',
    shortDesc: 'Finish your daily focus block with phone out of the room.',
    unlockWeek: 1,
  },
  {
    id: 'circadian_shutdown',
    label: 'Evening Wind-Down',
    shortDesc: 'Park your phone outside bed and jot tomorrow’s first 2-min step.',
    unlockWeek: 1,
  },
  {
    id: 'weekly_calibration',
    label: 'Sunday 10-Min Check-In',
    shortDesc: 'Review your week and adjust next week’s focus load.',
    unlockWeek: 4,
  },
];

export const COMEBACK_TRACKS: readonly ComebackTrack[] = [
  {
    id: 'exam_deep_study',
    name: 'Exam & Deep Study',
    tagline: 'Turn scattered cramming into calm, daily focused study blocks.',
    accent: 'amber',
    capstoneExample: 'Finish full syllabus + 6 timed mock exams before test day',
    defaultMilestones: [
      'Complete weakest subject core notes',
      'Finish 3 full timed practice papers',
      'Zero backlog going into final revision week',
    ],
    defaultAnchors: DEFAULT_COMEBACK_ANCHORS,
  },
  {
    id: 'builder_career_sprint',
    name: 'Builder & Career Sprint',
    tagline: 'Ship real projects, portfolio work, or skill proof every week.',
    accent: 'indigo',
    capstoneExample: 'Ship 1 public project and publish 12 weekly progress logs',
    defaultMilestones: [
      'Ship working v1 prototype',
      'Get real feedback from 5 users or mentors',
      'Launch polished final version',
    ],
    defaultAnchors: DEFAULT_COMEBACK_ANCHORS,
  },
  {
    id: 'fitness_energy_rebuild',
    name: 'Fitness & Energy Rebuild',
    tagline: 'Rebuild sleep, daily movement, and steady energy from the ground up.',
    accent: 'sage',
    capstoneExample: 'Hit 36 workouts and steady sleep schedule over 12 weeks',
    defaultMilestones: [
      '4 consistent weeks of morning light + movement',
      'Hit personal strength or stamina benchmark',
      'Maintain steady sleep cutoff 6 nights a week',
    ],
    defaultAnchors: DEFAULT_COMEBACK_ANCHORS,
  },
  {
    id: 'digital_monk',
    name: 'Digital Detox & Focus Reset',
    tagline: 'Cut endless feeds and reclaim quiet attention for real life.',
    accent: 'indigo',
    capstoneExample: 'Keep recreational screen time under 45m/day for 12 weeks',
    defaultMilestones: [
      'Phone stays outside the bedroom for 14 nights straight',
      'Finish 2 real books instead of late-night scrolling',
      'Hold steady focus blocks without checking feeds',
    ],
    defaultAnchors: DEFAULT_COMEBACK_ANCHORS,
  },
  {
    id: 'custom_2027',
    name: 'Custom 2027 Comeback',
    tagline: 'Design your own 12-week mission around one clear finish line.',
    accent: 'amber',
    capstoneExample: 'Reach my 90-day personal milestone with calm daily consistency',
    defaultMilestones: [
      'Week 3 checkpoint: daily anchors feel steady',
      'Week 6 checkpoint: halfway deliverable complete',
      'Week 12 checkpoint: main finish line shipped',
    ],
    defaultAnchors: DEFAULT_COMEBACK_ANCHORS,
  },
] as const;

export function getComebackTrack(id: ComebackTrackId): ComebackTrack {
  return COMEBACK_TRACKS.find((t) => t.id === id) ?? COMEBACK_TRACKS[0];
}
