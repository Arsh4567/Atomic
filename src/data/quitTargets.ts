import type { QuitTargetId } from '../types';

/**
 * Everything that differs from one addiction to the next. The shared 24 steps live in quitRoadmap.ts.
 * Health wording follows public advice from the NHS, Ireland's HSE, smokefree.gov, Cleveland Clinic and the FDA.
 * Keep it general, and never promise a result.
 */
export interface QuitTarget {
  id: QuitTargetId;
  /** Finishes the sentence "I want to quit ..." */
  name: string;
  /** Short label for chips and headings */
  short: string;
  rule: string;
  triggers: string[];
  clear: [string, string, string];
  swaps: string[];
  /** What it can feel like: first days, first month, after that */
  expect: [string, string, string];
  /** The thought that talks you back into it, and an answer to it */
  excuses: Array<[string, string]>;
  minutes: number;
  money: number;
  asksMoney: boolean;
  /** 'doctor' = stopping alone can be dangerous. 'note' = good to know before you start */
  care?: { level: 'note' | 'doctor'; title: string; text: string };
}

export const QUIT_TARGETS: QuitTarget[] = [
  {
    id: 'scrolling',
    name: 'reels and endless feeds',
    short: 'Reels and feeds',
    rule: 'No reels, shorts or endless feeds. Messages and videos I searched for are fine.',
    triggers: ['Waking up', 'In bed at night', 'Between study sessions', 'Bored', 'Waiting for something', 'Feeling low'],
    clear: [
      'Delete the feed apps, or log out and use them only in a browser.',
      'Turn off every notification that is not from a real person.',
      'Pick a parking spot for your phone outside your study area.',
    ],
    swaps: ['Walk for 5 minutes', 'Read 2 pages', 'Message a friend', 'Stretch', 'Write one line in the journal'],
    expect: [
      'Your thumb will open the app before you decide to. Boredom feels loud. Both are normal.',
      'The reach for your phone gets rarer. Long tasks and quiet moments start to feel easier.',
      'Feeds lose most of their pull. Exam weeks and lonely evenings are when to stay alert.',
    ],
    excuses: [
      ['Just one video.', 'The feed is built so that one never feels like enough. Search for one thing, or nothing.'],
      ['I need a break.', 'A break gives you energy back. Stand up, drink water, look outside for two minutes.'],
      ['I will miss something.', 'People who need you will message you.'],
    ],
    minutes: 150,
    money: 0,
    asksMoney: false,
  },
  {
    id: 'gaming',
    name: 'gaming all the time',
    short: 'Gaming',
    rule: 'No gaming at all today.',
    triggers: ['After class', 'Friends are online', 'Stress about work', 'Late at night', 'Daily login rewards', 'Bored'],
    clear: [
      'Uninstall the game that takes most of your time.',
      'Tell your squad you are taking a break, so invites stop.',
      'Put the controller, headset or launcher where it takes effort to reach.',
    ],
    swaps: ['Play a real sport', 'Meet a friend', 'Learn a chord or a trick', 'Cook something', 'Go outside for 10 minutes'],
    expect: [
      'Evenings feel empty and you may be irritable. Lost streaks and rewards will nag at you.',
      'You notice how much time a day has. Fill it on purpose, or it fills itself.',
      'You can decide calmly whether games fit back in, with a limit you set in advance.',
    ],
    excuses: [
      ['One quick match.', 'You know how long one quick match takes. Start something you can finish.'],
      ['My team needs me.', 'They will find a fourth player. You are the only one who can do your exam.'],
      ['I will lose my rank.', 'A rank resets every season. This year of your life does not.'],
    ],
    minutes: 180,
    money: 0,
    asksMoney: true,
  },
  {
    id: 'latenight',
    name: 'my phone at night',
    short: 'Phone at night',
    rule: 'Phone out of the bedroom at my set time. No screen in bed.',
    triggers: ['Cannot fall asleep', 'Finally alone', 'One last check', 'Replying to messages', 'Worrying about tomorrow'],
    clear: [
      'Choose the time your phone goes to bed, 30 minutes before you do.',
      'Charge it outside the room, or across the room if you cannot.',
      'Get a cheap alarm clock, so you do not need the phone to wake up.',
    ],
    swaps: ['Read a paper book', 'Write down tomorrow in 3 lines', 'Stretch in low light', 'Listen to rain on a speaker', 'Take a warm shower'],
    expect: [
      'The first nights can feel long, and falling asleep may take a while.',
      'Your body learns the new bedtime. Mornings start to feel different.',
      'Nights are for sleep again. Weekends and holidays are where the old habit returns.',
    ],
    excuses: [
      ['I cannot sleep anyway.', 'Light and new videos keep you awake longer. Lying in the dark is still rest.'],
      ['This is my only free time.', 'Then plan 30 free minutes tomorrow, awake enough to enjoy them.'],
      ['I only need the alarm.', 'That is how the phone gets into bed. Use a clock.'],
    ],
    minutes: 90,
    money: 0,
    asksMoney: false,
  },
  {
    id: 'adult',
    name: 'adult content',
    short: 'Adult content',
    rule: 'No adult content, and no searching for it.',
    triggers: ['Alone in my room', 'Late at night', 'Bored', 'Stressed', 'Lonely', 'On social media'],
    clear: [
      'Turn on the content filter on your phone, laptop and home network.',
      'Unfollow and mute accounts that lead you there.',
      'Keep screens out of the bedroom and bathroom.',
    ],
    swaps: ['Leave the room', 'Do 20 push-ups', 'Take a cold shower', 'Call someone', 'Step outside'],
    expect: [
      'Urges can come often and feel urgent. They still pass, usually within minutes.',
      'Mood can go up and down. Quiet and loneliness are harder than the urges for many people.',
      'Urges come less often. Tiredness and stress are the times to watch.',
    ],
    excuses: [
      ['Just this once.', 'You have told yourself that before. Leave the room first, then decide.'],
      ['I already slipped, so today is lost.', 'One slip is one slip. Stop now and it stays small.'],
      ['It helps me relax.', 'For a few minutes. Think about how you feel an hour later.'],
    ],
    minutes: 45,
    money: 0,
    asksMoney: false,
    care: {
      level: 'note',
      title: 'No shame here',
      text: 'Many people struggle with this. If it comes with strong guilt, sadness or trouble in a relationship, a counsellor can help, and what you say stays private.',
    },
  },
  {
    id: 'nicotine',
    name: 'smoking and vaping',
    short: 'Smoking and vaping',
    rule: 'No cigarettes, vapes or pouches. Patches or gum from a pharmacist are fine.',
    triggers: ['With tea or coffee', 'After eating', 'With friends who smoke', 'Between classes', 'Stressed', 'Drinking'],
    clear: [
      'Throw away cigarettes, vapes, pods, lighters and ashtrays. Do not keep a spare.',
      'Ask a pharmacist or doctor about patches, gum or other medicine.',
      'Wash the clothes and bag that smell of smoke.',
    ],
    swaps: ['Drink a glass of cold water', 'Chew gum', 'Walk around the building', 'Breathe slowly 10 times', 'Eat a carrot or some nuts'],
    expect: [
      'Usually the hardest part: cravings, bad temper, poor sleep, trouble focusing. Each craving tends to pass within a few minutes.',
      'Cravings get weaker and further apart. Most symptoms are gone after about a month.',
      'A smell or a party can still bring a craving back for a moment. That is normal and it fades.',
    ],
    excuses: [
      ['One will not hurt.', 'One is how most people start again. Wait 5 minutes and it passes.'],
      ['I am too stressed to quit now.', 'Part of that stress is the craving itself. It gets lighter once you are through.'],
      ['Vaping is not smoking.', 'It is still nicotine, and nicotine is what keeps the loop going.'],
    ],
    minutes: 40,
    money: 3,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'Patches, gum, and clinician support help',
      text: 'Nicotine replacement (patches, gum, or lozenges) can ease withdrawal and double your odds of staying quit. Ask a doctor, pharmacist, or free quitline what fits you, especially if you are under 18, pregnant, or take other medicine.',
    },
  },
  {
    id: 'junkfood',
    name: 'junk food and sugar',
    short: 'Junk food and sugar',
    rule: 'No packaged snacks, sweets or sugary drinks. Regular meals always.',
    triggers: ['Studying late', 'After dinner', 'Skipped a meal', 'With friends', 'Stressed', 'Passing the shop'],
    clear: [
      'Give away the snacks in your room, bag and desk.',
      'Delete the food delivery app or remove your saved card.',
      'Buy two easy things you like: fruit, nuts, yoghurt, roasted chickpeas.',
    ],
    swaps: ['Eat a piece of fruit', 'Drink water or plain tea', 'Have a handful of nuts', 'Brush your teeth', 'Walk for 5 minutes'],
    expect: [
      'Sweet cravings, low energy and a short temper are common for a few days.',
      'Food starts to taste sweeter. Regular meals make evenings much easier.',
      'You can enjoy a treat you planned, without it turning into a week.',
    ],
    excuses: [
      ['I earned it.', 'You did earn something. Pick a reward you will still like tomorrow.'],
      ['I am hungry.', 'Then eat a real meal. Hunger is not the enemy here.'],
      ['I already had one, so why stop.', 'Because one is better than ten. The next choice still counts.'],
    ],
    minutes: 20,
    money: 3,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'Focus on steady meals, never strict restriction',
      text: 'This plan is about swapping packaged snacks, not skipping meals or extreme fasting. If you have a history of eating disorders or feel strong distress around food or weight, skip this target and talk with a doctor or trusted person first.',
    },
  },
  {
    id: 'caffeine',
    name: 'energy drinks',
    short: 'Energy drinks',
    rule: 'No energy drinks. No caffeine after 2 pm.',
    triggers: ['Slept badly', 'Before an exam', 'Afternoon slump', 'Gaming or studying late', 'With friends'],
    clear: [
      'Do not restock. Finish or give away what you have.',
      'If you drink a lot, cut down over a week instead of stopping at once.',
      'Fill a big water bottle and keep it on your desk.',
    ],
    swaps: ['Drink cold water', 'Get 5 minutes of daylight', 'Take a 15-minute nap', 'Do 20 jumping jacks', 'Eat something with protein'],
    expect: [
      'Headache and tiredness are common in the first days. Water and sleep help.',
      'Sleep gets deeper, so you need less help to stay awake.',
      'Your energy is steadier. Exam weeks are when the old habit knocks.',
    ],
    excuses: [
      ['I cannot study without it.', 'Sleep is what your memory needs. Study 30 minutes, then stop for today.'],
      ['Just during exams.', 'Exams are when your sleep matters most.'],
      ['It is only a drink.', 'Then it is easy to swap for another one.'],
    ],
    minutes: 0,
    money: 3,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'Step down slowly over 10–14 days',
      text: 'If you drink heavy daily caffeine or energy drinks, cutting down gradually over 10–14 days helps avoid severe headaches, low mood, and heavy afternoon fatigue.',
    },
  },
  {
    id: 'gambling',
    name: 'betting and gambling',
    short: 'Betting',
    rule: 'No bets, no casino games, no paid loot boxes, no checking odds.',
    triggers: ['Watching a match', 'Got money', 'Lost money', 'Friends share tips', 'Bored', 'Bonus messages'],
    clear: [
      'Close your accounts and use the self-exclusion option. Do not just log out.',
      'Ask your bank to block gambling payments, and delete saved cards.',
      'Leave the tips groups and block the bonus messages.',
    ],
    swaps: ['Move the money to savings', 'Message someone you trust', 'Go for a run', 'Watch the match with friends, no phone', 'Do 10 minutes of a task you put off'],
    expect: [
      'The wish to win money back is strong. Chasing losses is part of the trap.',
      'Match days and paydays are the hardest. Plan something for them.',
      'You see your money clearly again. One "small" bet can restart it all, so keep the blocks on.',
    ],
    excuses: [
      ['I can win it back.', 'That thought is how losses grow. The money is gone. The next money is not.'],
      ['I have a sure tip.', 'If it were sure, nobody would sell it.'],
      ['Only a small amount.', 'It is never about the amount. Close the app.'],
    ],
    minutes: 45,
    money: 5,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'Free, confidential crisis & gambling support',
      text: 'Gambling stress and hidden losses carry a higher risk of crisis or suicidal thoughts. You do not have to carry this alone — call or text 988 (US/Canada), Tele MANAS 14416 (India), or visit findahelpline.com for free, private 24/7 help.',
    },
  },
  {
    id: 'shopping',
    name: 'impulse shopping',
    short: 'Shopping',
    rule: 'Nothing I did not plan. New wishes wait 7 days on a list.',
    triggers: ['Sale messages', 'Feeling low', 'Bored', 'Got money', 'Saw it on social media', 'Late at night'],
    clear: [
      'Delete shopping apps and saved cards.',
      'Unsubscribe from every sale email and message.',
      'Start a "wait 7 days" list on paper or in your notes.',
    ],
    swaps: ['Add it to the 7-day list', 'Tidy one shelf', 'Wear something you forgot you own', 'Call a friend', 'Go for a walk'],
    expect: [
      'Sales will feel like your last chance. They come back every month.',
      'Your list grows, and most of it stops mattering after a week.',
      'You buy less and like it more. Paydays need a plan.',
    ],
    excuses: [
      ['It is on sale.', 'It is 100% off if you do not buy it.'],
      ['I deserve it.', 'You do deserve good things. See if you still want it in 7 days.'],
      ['It is only small.', 'Small things are where the money goes.'],
    ],
    minutes: 45,
    money: 5,
    asksMoney: true,
  },
  {
    id: 'cannabis',
    name: 'weed',
    short: 'Weed',
    rule: 'No cannabis in any form.',
    triggers: ['With certain friends', 'Before sleep', 'Stressed', 'After class', 'Weekends', 'Bored'],
    clear: [
      'Get rid of all of it, and everything you use with it.',
      'Delete or block the contact you buy from.',
      'Plan the next two weekends with people who do not use it.',
    ],
    swaps: ['Take a hot shower', 'Go for a run', 'Cook a real meal', 'Call a friend who does not use it', 'Watch one film you have been saving'],
    expect: [
      'Bad temper, poor sleep, vivid dreams and low appetite often start within three days and are worst in the first week.',
      'For most people this settles within about two weeks. Sleep can take longer.',
      'Your head feels clearer. Old friends and old places are the main risk.',
    ],
    excuses: [
      ['I sleep better with it.', 'Sleep is rough at first, then comes back on its own.'],
      ['It is natural.', 'You are not quitting because of what it is. You are quitting because of what it costs you.'],
      ['Only at the weekend.', 'Maybe one day. Finish these 90 first.'],
    ],
    minutes: 120,
    money: 4,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'If you use it every day',
      text: 'Stopping can feel rough for a week or two. If you feel very low, very anxious, or see or hear things that are not there, get medical help straight away.',
    },
  },
  {
    id: 'alcohol',
    name: 'alcohol',
    short: 'Alcohol',
    rule: 'No alcohol.',
    triggers: ['Parties', 'With certain friends', 'Stressed', 'Weekends', 'Alone at night', 'After an argument'],
    clear: [
      'Ask a doctor whether it is safe for you to stop at once.',
      'Remove all alcohol from your room or home.',
      'Decide your drink for the next party now, and how you will get home.',
    ],
    swaps: ['Hold a soft drink with ice', 'Leave 30 minutes early', 'Text a friend who knows', 'Eat something first', 'Go for a walk'],
    expect: [
      'Poor sleep, sweating and restlessness can happen. Shaking, confusion, seizures or seeing things is an emergency: call an ambulance.',
      'Sleep and mood start to settle. Weekends need a plan.',
      'Going out sober gets normal. Big parties and bad news are the moments to prepare for.',
    ],
    excuses: [
      ['Everyone is drinking.', 'Fewer people care about your glass than you think.'],
      ['Just one.', 'If one were easy, you would not be here. Order something else.'],
      ['I need it to be fun.', 'Give yourself one sober evening to test that.'],
    ],
    minutes: 60,
    money: 5,
    asksMoney: true,
    care: {
      level: 'doctor',
      title: 'Medical safety warning: do not stop heavy drinking alone',
      text: 'Stopping heavy daily alcohol suddenly can trigger dangerous seizures or delirium tremens within 8 to 72 hours (ASAM clinical warning). If you drink heavily every day or get shakes, sweats, or nausea without a drink, talk to a doctor or medical detox service before stopping.',
    },
  },
  {
    id: 'drugs',
    name: 'pills or other drugs',
    short: 'Pills or other drugs',
    rule: 'I follow the plan I made with my doctor.',
    triggers: ['With certain people', 'Stressed', 'Cannot sleep', 'In pain', 'Weekends', 'Feeling low'],
    clear: [
      'See a doctor or drug service and agree on a safe plan.',
      'Take what you should not use back to a pharmacy.',
      'Delete the contacts you buy from.',
    ],
    swaps: ['Call the person who supports you', 'Leave the place', 'Go where other people are', 'Call a helpline', 'Take a long walk'],
    expect: [
      'This depends on the drug, which is why a doctor should plan it with you.',
      'Your body loses its tolerance. Going back to an old dose can cause an overdose.',
      'Support matters more than willpower. Keep your appointments, even on good days.',
    ],
    excuses: [
      ['I can do this alone.', 'Maybe. But it is safer and easier with a doctor.'],
      ['Just once for old times.', 'Your body is not used to it any more. Once can be deadly now.'],
      ['Nobody would understand.', 'People who work at helplines do. That is their job.'],
    ],
    minutes: 60,
    money: 5,
    asksMoney: true,
    care: {
      level: 'doctor',
      title: 'Please do this one with a doctor',
      text: 'Stopping some pills and drugs suddenly can be dangerous, above all sleeping or anxiety pills and opioids. Never change prescribed medicine by yourself. Use this roadmap next to medical help, not instead of it.',
    },
  },
  {
    id: 'custom',
    name: 'something else',
    short: 'Something else',
    rule: 'I did not do it today.',
    triggers: ['Bored', 'Stressed', 'Tired', 'Lonely', 'In bed at night', 'With certain people'],
    clear: [
      'Remove the thing itself from your room, bag and phone.',
      'Block the easiest way back to it.',
      'Change one thing about the place where it usually happens.',
    ],
    swaps: ['Walk for 5 minutes', 'Drink a glass of water', 'Call someone', 'Do 10 push-ups', 'Write one line in the journal'],
    expect: [
      'Old habits fire on their own. Expect urges in the usual places at the usual times.',
      'Urges come less often. Free time needs a new plan.',
      'Most days are easy. Stress and tiredness are when to be careful.',
    ],
    excuses: [
      ['Just this once.', 'Wait 10 minutes and ask again.'],
      ['I already failed.', 'A slip is one day. The next hour still counts.'],
      ['I will start on Monday.', 'You can start with the next hour.'],
    ],
    minutes: 60,
    money: 0,
    asksMoney: true,
    care: {
      level: 'note',
      title: 'Is it a medicine, a drug or alcohol?',
      text: 'Then talk to a doctor before you stop. Stopping some of them suddenly can be dangerous.',
    },
  },
];

const BY_ID = new Map(QUIT_TARGETS.map((t) => [t.id, t]));

export function isQuitTargetId(value: unknown): value is QuitTargetId {
  return typeof value === 'string' && BY_ID.has(value as QuitTargetId);
}

export function getQuitTarget(id: QuitTargetId): QuitTarget {
  return BY_ID.get(id) ?? QUIT_TARGETS[QUIT_TARGETS.length - 1];
}

/** Reasons people can tap instead of typing. */
export const QUIT_REASONS = [
  'I want my time back',
  'Better marks',
  'Sleep better',
  'Save money',
  'My health',
  'Be present with people',
  'Feel in control',
] as const;

export interface HelpLine {
  place: string;
  name: string;
  detail: string;
  href: string;
}

/** Checked in December 2026. findahelpline.com covers most other countries. */
export const HELP_LINES: HelpLine[] = [
  { place: 'Any country', name: 'findahelpline.com', detail: 'Free helplines by country and topic', href: 'https://findahelpline.com' },
  { place: 'India', name: 'Tele MANAS: 14416', detail: 'Free, day and night, 20 languages', href: 'tel:14416' },
  { place: 'USA', name: 'Call or text 988', detail: 'Free, day and night', href: 'tel:988' },
  { place: 'UK and Ireland', name: 'Samaritans: 116 123', detail: 'Free, day and night', href: 'tel:116123' },
];

/** 12 plain-English rebuttals for the most common thoughts that talk people back into a habit. */
export const SHARED_EXCUSE_BREAKERS: ReadonlyArray<[string, string]> = [
  ['Just this once.', '“Once” is almost never once — it wakes the whole loop back up. Wait 10 minutes first.'],
  ['I already slipped, so today is ruined.', 'One slip is one moment, not the whole day. Stopping now keeps it small.'],
  ['I had a rough day, I earned a break.', 'You earned real rest, not a habit that leaves you feeling worse an hour later.'],
  ['I will start fresh on Monday.', 'Monday feels easier only because it is far away. You can protect the next hour right now.'],
  ['It helps me calm down.', 'It numbs things for 5 minutes, then adds guilt and restlessness on top.'],
  ['Nobody will know.', 'You will know tomorrow morning when you wake up tired or annoyed with yourself.'],
  ['I am too stressed to quit right now.', 'Part of that tension is the craving itself. Ride 3 minutes before deciding.'],
  ['One quick peek will not hurt.', 'A quick peek is how the autopilot takes over. Close the tab and stand up.'],
  ['I can stop whenever I want.', 'Prove it right now by skipping this one.'],
  ['Everyone else does it.', 'They are not paying the price for your sleep, focus, or goals.'],
  ['I am bored and have nothing else to do.', 'Boredom fades in 5 minutes once you start anything real. Drink water or walk outside.'],
  ['It is too hard right now.', 'You do not have to beat it forever — just for the next 3 minutes.'],
];

/** 10 honest, high-conviction milestone lines celebrating steady progress. */
export const MILESTONE_COPY_LINES: readonly string[] = [
  'Day 1 lit. The hardest part is always choosing to start.',
  'Three days in. The loudest pull is already starting to lose its grip.',
  'One full week. You proved you can feel an urge and still steer.',
  'Two weeks strong. Quiet moments are starting to feel normal again.',
  'Thirty clean days. You are building a steadier version of yourself.',
  'Forty-five days. Old triggers still knock sometimes, and you keep walking past.',
  'Sixty days in. Your new routine is doing the heavy lifting now.',
  'Seventy-five days. Look how much time and calm you have taken back.',
  'Ninety clean days. Dawn is here — keep the simple rules that brought you home.',
  'Every clean day stays yours. Nothing can take back the work you already put in.',
];
