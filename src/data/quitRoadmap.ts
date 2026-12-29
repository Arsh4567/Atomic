import type { QuitTarget } from './quitTargets';

export type QuitStageId = 'midnight' | 'dark' | 'firstlight' | 'dawn' | 'sunrise';

export interface QuitStage {
  id: QuitStageId;
  name: string;
  span: string;
  text: string;
  /** First clean day of this stage (0 = before the start) */
  from: number;
}

/** The walk goes from midnight to morning. The sky in the app follows the same five stages. */
export const QUIT_STAGES: QuitStage[] = [
  { id: 'midnight', name: 'Midnight', span: 'Before you start', text: 'Get ready. Four short steps that make day 1 easier.', from: 0 },
  { id: 'dark', name: 'The dark hours', span: 'Days 1 to 3', text: 'Usually the hardest stretch. Keep it small and get through today.', from: 1 },
  { id: 'firstlight', name: 'First light', span: 'Days 4 to 7', text: 'Change the places and moments where it used to happen.', from: 4 },
  { id: 'dawn', name: 'Dawn', span: 'Days 8 to 30', text: 'Fill the space it left with things you like.', from: 8 },
  { id: 'sunrise', name: 'Sunrise', span: 'Days 31 to 90', text: 'Make it last on bad days, at parties and in exam weeks.', from: 31 },
];

export const QUIT_LENGTH_DAYS = 90;

export type QuitStepKind = 'checklist' | 'write' | 'swap' | 'share' | 'wave' | 'focus';

export interface QuitStep {
  id: string;
  /** Opens on this clean day. 0 = open from the beginning */
  day: number;
  stage: QuitStageId;
  title: string;
  minutes: number;
  why: string;
  kind: QuitStepKind;
  actions: string[];
  /** Question for the text box, when the step has one */
  prompt?: string;
  placeholder?: string;
}

type StepTemplate = Omit<QuitStep, 'actions' | 'why'> & {
  why: string | ((t: QuitTarget) => string);
  actions: string[] | ((t: QuitTarget) => string[]);
};

const excuse = (t: QuitTarget, i: number): string => {
  const [thought, answer] = t.excuses[i % t.excuses.length];
  return `"${thought}" ${answer}`;
};

const TEMPLATES: StepTemplate[] = [
  {
    id: 'loop', day: 0, stage: 'midnight', title: 'Find your loop', minutes: 3, kind: 'write',
    why: 'Every habit has a cue, an action and a payoff. You cannot change a loop you have not seen.',
    actions: ['Think of the last three times it happened.', 'Look for what was the same: the place, the hour, the feeling.'],
    prompt: 'It usually starts when...',
    placeholder: 'I am in bed, tired, and my phone is next to me.',
  },
  {
    id: 'clear', day: 0, stage: 'midnight', title: 'Clear the path', minutes: 10, kind: 'checklist',
    why: 'Willpower is weak at 11 pm. Distance works at any hour. Make it hard to reach.',
    actions: (t) => t.clear,
  },
  {
    id: 'swap', day: 0, stage: 'midnight', title: 'Choose your swap', minutes: 2, kind: 'swap',
    why: 'An urge needs somewhere to go. Decide now what you will do instead, so you do not have to think later.',
    actions: [],
  },
  {
    id: 'tell', day: 0, stage: 'midnight', title: 'Tell one person', minutes: 3, kind: 'share',
    why: 'It is easier to keep a promise that someone else has heard. You do not have to give details.',
    actions: ['Pick someone kind.', 'Send the message below, or say it in your own words.'],
  },
  {
    id: 'day1', day: 1, stage: 'dark', title: 'Only today', minutes: 5, kind: 'checklist',
    why: (t) => `You do not have to quit forever today. You have to get to bedtime. ${t.expect[0]}`,
    actions: ['Drink water and eat real meals today.', 'Plan your evening hour by hour. Empty evenings are risky.', 'Go to bed 30 minutes earlier than usual.'],
  },
  {
    id: 'wave', day: 2, stage: 'dark', title: 'Ride one urge', minutes: 3, kind: 'wave',
    why: 'An urge is like a wave: it rises, peaks and falls, even if you do nothing. Practise once now, so you know it when it comes.',
    actions: ['Start the 3-minute wave below.', 'Watch the feeling instead of fighting it.'],
  },
  {
    id: 'worsthour', day: 3, stage: 'dark', title: 'Plan your worst hour', minutes: 4, kind: 'write',
    why: 'Most slips happen at the same time of day. A plan for one hour protects the whole day.',
    actions: ['Which hour was hardest on days 1 and 2?', 'Decide where you will be and what you will do in that hour tomorrow.'],
    prompt: 'At my worst hour, I will...',
    placeholder: 'At 10 pm I will charge my phone in the kitchen and read in bed.',
  },
  {
    id: 'room', day: 4, stage: 'firstlight', title: 'Change the room', minutes: 10, kind: 'checklist',
    why: 'Your brain ties habits to places. Change the place, and the habit loses its cue.',
    actions: ['Move your desk, chair or bed, even a little.', 'Put something you want to do in plain sight: a book, shoes, a guitar.', 'Give the old spot a new job.'],
  },
  {
    id: 'sleep', day: 5, stage: 'firstlight', title: 'Protect your sleep', minutes: 5, kind: 'checklist',
    why: 'Urges are harder to handle when you are tired. Sleep does half of the work for you.',
    actions: ['Set one bedtime for the next 7 nights.', 'No screens for the last 30 minutes.', 'Same wake-up time, also at the weekend.'],
  },
  {
    id: 'no', day: 6, stage: 'firstlight', title: 'Your line for saying no', minutes: 3, kind: 'write',
    why: 'Someone will offer. A short line you have practised beats a long excuse.',
    actions: ['Keep it under ten words.', 'Say it out loud twice.'],
    prompt: 'When someone offers, I say...',
    placeholder: 'No thanks, I am taking a break from it.',
  },
  {
    id: 'week1', day: 7, stage: 'firstlight', title: 'Look back at week one', minutes: 5, kind: 'write',
    why: 'You have seven clean days behind you. Find out what carried you, so you can use it again.',
    actions: ['What helped the most?', 'What nearly pulled you back?'],
    prompt: 'What worked for me',
    placeholder: 'Leaving my phone outside the room. Telling my sister.',
  },
  {
    id: 'fill', day: 9, stage: 'dawn', title: 'Fill the empty time', minutes: 5, kind: 'write',
    why: 'Quitting leaves a hole in your day. If you do not choose what goes in, the old habit will.',
    actions: ['Write three things you liked before this took over, or always wanted to try.', 'Put one of them in this week, with a day and an hour.'],
    prompt: 'Three things I want to do',
    placeholder: 'Football on Saturday. Cook with my brother. Finish that book.',
  },
  {
    id: 'move', day: 12, stage: 'dawn', title: 'Move your body', minutes: 20, kind: 'checklist',
    why: 'Moving lifts your mood, and it is a quick way through a craving.',
    actions: ['Move for 20 minutes today. A brisk walk is enough.', 'Pick two fixed days a week.', 'Ask someone to join you once.'],
  },
  {
    id: 'bored', day: 15, stage: 'dawn', title: 'Practise being bored', minutes: 10, kind: 'checklist',
    why: 'Many slips start with boredom, not with desire. If you can sit with nothing, less can pull you.',
    actions: ['Sit somewhere for 10 minutes with no phone, music or book.', 'When you want to get up, notice it and stay.', 'Try it again in a queue or on the bus.'],
  },
  {
    id: 'study', day: 18, stage: 'dawn', title: 'One deep study block', minutes: 25, kind: 'focus',
    why: 'You have attention to spend again. Use it on something that matters to you.',
    actions: ['Pick one task that you have been putting off.', 'Do one 25-minute focus session on it.'],
  },
  {
    id: 'week3', day: 21, stage: 'dawn', title: 'Three weeks in', minutes: 4, kind: 'write',
    why: (t) => t.expect[1],
    actions: ['Read your first note again.', 'Write down what is different now, even if it is small.'],
    prompt: 'What has changed',
    placeholder: 'I fall asleep faster. I finished two assignments early.',
  },
  {
    id: 'once', day: 25, stage: 'dawn', title: 'Answer "just this once"', minutes: 4, kind: 'write',
    why: 'Around now you feel strong, and that is when this thought shows up. Have your answer ready.',
    actions: (t) => [excuse(t, 0), excuse(t, 1), excuse(t, 2)],
    prompt: 'My own answer to "just this once"',
    placeholder: 'I know where that ends. I would rather feel the way I feel now.',
  },
  {
    id: 'month1', day: 30, stage: 'dawn', title: 'One month: reward yourself', minutes: 5, kind: 'write',
    why: 'Thirty clean days deserve to be marked. Use some of the time or money you got back.',
    actions: ['Choose something you will remember.', 'Do it within the next seven days.'],
    prompt: 'My reward',
    placeholder: 'A day trip with friends.',
  },
  {
    id: 'people', day: 38, stage: 'sunrise', title: 'Reach out to someone', minutes: 10, kind: 'checklist',
    why: 'Loneliness is a strong trigger. One good conversation can change a week.',
    actions: ['Message someone you have not talked to for a while.', 'Plan to meet or call this week.', 'Thank the person you told on day 0.'],
  },
  {
    id: 'halfway', day: 45, stage: 'sunrise', title: 'Halfway', minutes: 5, kind: 'write',
    why: 'Reasons change. Make sure yours still belongs to you.',
    actions: ['Read why you started.', 'Keep it, or write a better one.'],
    prompt: 'Why I keep going',
    placeholder: 'I like who I am at breakfast now.',
  },
  {
    id: 'badday', day: 55, stage: 'sunrise', title: 'A plan for bad days', minutes: 5, kind: 'write',
    why: 'Exams, fights and bad news will come. Decide now what you do on the worst day, while you are calm.',
    actions: ['Name one person you will call.', 'Name one place you will go.', 'Name one thing you will not do.'],
    prompt: 'On a bad day, I will...',
    placeholder: 'Call Sam, go to the library, stay off my phone until evening.',
  },
  {
    id: 'help', day: 65, stage: 'sunrise', title: 'Help someone behind you', minutes: 10, kind: 'checklist',
    why: 'You know things now that someone on day 2 needs to hear. Saying them out loud makes them stick for you too.',
    actions: ['Think of one person who struggles with something.', 'Tell them what helped you. No lecture.', 'Offer to be the person they tell.'],
  },
  {
    id: 'rules', day: 75, stage: 'sunrise', title: 'Your rules for later', minutes: 6, kind: 'write',
    why: (t) => `After day 90 nobody checks on you. Write rules you can live with for years. ${t.expect[2]}`,
    actions: ['Write two or three clear rules.', 'Add what you will do if you break one.'],
    prompt: 'My rules',
    placeholder: 'Never alone in my room at night. If I slip, I tell Sam the same day.',
  },
  {
    id: 'morning', day: 90, stage: 'sunrise', title: 'Write to the you of day 1', minutes: 8, kind: 'write',
    why: 'It is morning. Ninety clean days. Leave a note for the person who started this in the dark.',
    actions: ['What would have helped you to hear?', 'Read it again whenever you need it.'],
    prompt: 'Dear me on day 1',
    placeholder: 'It gets lighter. Keep walking.',
  },
];

export function buildRoadmap(target: QuitTarget): QuitStep[] {
  return TEMPLATES.map((t) => ({
    ...t,
    why: typeof t.why === 'function' ? t.why(target) : t.why,
    actions: typeof t.actions === 'function' ? t.actions(target) : t.actions,
  }));
}

export const QUIT_STEP_COUNT = TEMPLATES.length;
export const QUIT_STEP_IDS: ReadonlySet<string> = new Set(TEMPLATES.map((t) => t.id));

export const QUIT_MILESTONES: Array<{ day: number; title: string; text: string }> = [
  { day: 1, title: 'The first one', text: 'Day one is the day most people never start. You finished it.' },
  { day: 3, title: 'Out of the dark hours', text: 'The hardest stretch for most people is behind you.' },
  { day: 7, title: 'One week', text: 'Look at the horizon. It is not black any more.' },
  { day: 14, title: 'Two weeks', text: 'You have lived every day of the week without it, twice.' },
  { day: 21, title: 'Three weeks', text: 'It is getting quieter in there.' },
  { day: 30, title: 'One month', text: 'Thirty clean days. The sky is turning.' },
  { day: 45, title: 'Halfway to morning', text: 'As much road behind you as ahead of you.' },
  { day: 60, title: 'Sixty days', text: 'The sun is up. You did that.' },
  { day: 75, title: 'Almost morning', text: 'Fifteen to go. Walk, do not run.' },
  { day: 90, title: 'Good morning', text: 'Ninety clean days, one at a time. This is your life now.' },
];
