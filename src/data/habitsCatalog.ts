import type {
  BiologicalPhase,
  CreatorOrigin,
  Habit,
  HabitContextTag,
  HabitElo,
  HabitPackDefinition,
  HabitPillar,
  HabitSystemStep,
  HabitTier,
  HabitTierLabel,
  HabitTimeWindow,
  LimbicFriction,
  SystemMeta,
} from '../types';

export const HABIT_PILLARS: HabitPillar[] = [
  'Body & Energy',
  'Focus & Mind',
  'Discipline & Order',
  'Social & Voice',
  'Skill & Growth',
];

export const TIER_TO_ELO: Record<HabitTier, HabitElo> = {
  1: 600,
  2: 1000,
  3: 1400,
  4: 1800,
};

export const TIER_TO_LABEL: Record<HabitTier, HabitTierLabel> = {
  1: 'Tiny',
  2: 'Standard',
  3: 'Hard',
  4: 'Elite',
};

/**
 * Built-in library of 100 science-backed student & self-improvement habits,
 * each paired with its own photorealistic 3D WebP logo in /icons/habits/.
 */
export const DEFAULT_HABITS_CATALOG: Habit[] = [
  {"id": "morning-water", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Drink Water on Waking", "actionSpec": "Drink one full glass of water right after getting out of bed.", "timeNeeded": "1 min", "estimatedMinutes": 1, "durationSeconds": 60, "coreBenefit": "Wakes up your brain and body fast.", "fixesProblem": "Morning grogginess", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/morning-water.webp"},
  {"id": "morning-sunlight", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "10m Morning Sunlight", "actionSpec": "Step outside or by an open window for 10 minutes of natural daylight.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Sets your body clock for better focus and sleep.", "fixesProblem": "Low energy and late sleep", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/morning-sunlight.webp"},
  {"id": "daily-pushups", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Daily Pushups", "actionSpec": "Do one clean set of pushups (even 5 to 15 reps counts).", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Builds daily strength and morning momentum.", "fixesProblem": "Feeling weak or sluggish", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/daily-pushups.webp"},
  {"id": "morning-stretch", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5m Morning Stretch", "actionSpec": "Stretch your neck, shoulders, back, and legs for 5 minutes.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Removes stiffness from sleeping or sitting.", "fixesProblem": "Stiff back and low mobility", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/morning-stretch.webp"},
  {"id": "brisk-walk", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "15m Brisk Walk", "actionSpec": "Take a fast 15-minute walk outside without scrolling.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Clears brain fog and lifts mood naturally.", "fixesProblem": "Sitting too long all day", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/brisk-walk.webp"},
  {"id": "cold-face-splash", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Cold Water Splash", "actionSpec": "Splash cold water on your face for 30 seconds when feeling sleepy.", "timeNeeded": "1 min", "estimatedMinutes": 1, "durationSeconds": 60, "coreBenefit": "Triggers instant alertness without caffeine.", "fixesProblem": "Afternoon sleepiness", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/cold-face-splash.webp"},
  {"id": "fixed-bedtime", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Fixed Sleep Time", "actionSpec": "Be in bed with lights off at your target bedtime tonight.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Locks in memory consolidation and deep recovery.", "fixesProblem": "Late-night scrolling and fatigue", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/fixed-bedtime.webp"},
  {"id": "no-junk-snacks", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Fruit Instead of Junk", "actionSpec": "Swap one sugary or fried snack today for a fresh fruit or nuts.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Keeps your study energy steady without sugar crashes.", "fixesProblem": "Afternoon energy crash", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/no-junk-snacks.webp"},
  {"id": "posture-reset", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Posture Check", "actionSpec": "Sit tall, drop your shoulders, and align your screen at eye level.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Prevents neck pain during long study blocks.", "fixesProblem": "Slouching at the desk", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/posture-reset.webp"},
  {"id": "skip-rope", "pillar": "Body & Energy", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "5m Jump Rope Cardio", "actionSpec": "Jump rope or do jumping jacks for 5 active minutes.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Fast heart-rate boost and stamina builder.", "fixesProblem": "Zero daily cardio", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/skip-rope.webp"},
  {"id": "hydration-goal", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2L Water Goal", "actionSpec": "Keep a bottle on your desk and finish 2 liters of water today.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Prevents headaches and keeps focus sharp.", "fixesProblem": "Dehydration while studying", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/hydration-goal.webp"},
  {"id": "protein-breakfast", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Healthy Breakfast", "actionSpec": "Eat a real breakfast with protein or oats instead of skipping.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Fuels your morning classes and concentration.", "fixesProblem": "Mid-morning hunger and distraction", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/protein-breakfast.webp"},
  {"id": "eye-rest-20-20", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "20-20-20 Eye Rest", "actionSpec": "Look 20 feet away for 20 seconds to relax your eyes from screens.", "timeNeeded": "1 min", "estimatedMinutes": 1, "durationSeconds": 60, "coreBenefit": "Stops eye strain and screen headaches.", "fixesProblem": "Tired burning eyes", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/eye-rest-20-20.webp"},
  {"id": "no-caffeine-late", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "No Late Caffeine", "actionSpec": "Skip tea, coffee, or energy drinks after 4 PM today.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Protects deep restorative sleep tonight.", "fixesProblem": "Tossing and turning at night", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/no-caffeine-late.webp"},
  {"id": "evening-walk", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Evening Wind-Down Walk", "actionSpec": "Take a calm 10-minute walk after dinner to unwind.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Aids digestion and clears school stress.", "fixesProblem": "Restless evening mind", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/evening-walk.webp"},
  {"id": "deep-squats", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "20 Bodyweight Squats", "actionSpec": "Do 20 slow, controlled squats during a study break.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Pumps fresh blood back to your brain.", "fixesProblem": "Heavy legs from sitting", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/deep-squats.webp"},
  {"id": "plank-hold", "pillar": "Body & Energy", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "1-Minute Plank Hold", "actionSpec": "Hold a clean forearm plank for 60 seconds total.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Strengthens your core and posture.", "fixesProblem": "Weak core and slouching", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/plank-hold.webp"},
  {"id": "power-nap", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "20m Power Nap / Rest", "actionSpec": "Close your eyes for a strict 20-minute afternoon recharge.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Restores memory and willpower for evening study.", "fixesProblem": "Evening burnout", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/power-nap.webp"},
  {"id": "floss-brush", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Night Dental Care", "actionSpec": "Brush and floss properly before bed without skipping.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Simple daily self-respect and hygiene.", "fixesProblem": "Skipping night routine", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/floss-brush.webp"},
  {"id": "take-the-stairs", "pillar": "Body & Energy", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Take the Stairs", "actionSpec": "Choose stairs over elevators or stay active on short errands.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Adds effortless movement to busy days.", "fixesProblem": "Sedentary routine", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/take-the-stairs.webp"},
  {"id": "deep-study-25", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "25m Deep Study Block", "actionSpec": "Study one single topic for 25 straight minutes with zero tabs.", "timeNeeded": "25 min", "estimatedMinutes": 25, "durationSeconds": 1500, "coreBenefit": "Gets more real learning done in 25m than 2 distracted hours.", "fixesProblem": "Shallow distracted studying", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/deep-study-25.webp"},
  {"id": "phone-away-study", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Phone in Another Room", "actionSpec": "Put your phone in another room or drawer during your study block.", "timeNeeded": "25 min", "estimatedMinutes": 25, "durationSeconds": 1500, "coreBenefit": "Removes the urge to check notifications every 3 minutes.", "fixesProblem": "Constant phone checking", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/phone-away-study.webp"},
  {"id": "active-note-review", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "10m Note Review", "actionSpec": "Review today's class notes before bed and highlight 3 key ideas.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Locks today's lessons into long-term memory.", "fixesProblem": "Forgetting lessons before exams", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/active-note-review.webp"},
  {"id": "five-min-journal", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5-Minute Journal", "actionSpec": "Write down what is on your mind and your main win today.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Clears mental clutter and lowers stress.", "fixesProblem": "Overthinking at night", "contextTag": "Solo", "timeWindow": "evening", "icon": "/icons/habits/five-min-journal.webp"},
  {"id": "box-breathing", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2m Box Breathing", "actionSpec": "Breathe in 4s, hold 4s, out 4s, hold 4s for 2 calm minutes.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Instantly calms exam nerves and racing thoughts.", "fixesProblem": "Stress and restlessness", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/box-breathing.webp"},
  {"id": "brain-dump", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2m Brain Dump", "actionSpec": "Write every worrying task or thought onto paper so your head is clear.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Frees up mental space before studying.", "fixesProblem": "Feeling overwhelmed", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/brain-dump.webp"},
  {"id": "single-task-block", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Single-Task Mode", "actionSpec": "Pick one task and do not switch until the timer finishes.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Trains deep concentration like a muscle.", "fixesProblem": "Jumping between 5 unfinished tasks", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/single-task-block.webp"},
  {"id": "no-morning-scroll", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "No Phone First 30m", "actionSpec": "Stay off social media and Reels for the first 30 minutes after waking.", "timeNeeded": "30 min", "estimatedMinutes": 30, "durationSeconds": 1800, "coreBenefit": "Protects your morning focus and dopamine.", "fixesProblem": "Waking up tired and distracted", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/no-morning-scroll.webp"},
  {"id": "pomodoro-50", "pillar": "Focus & Mind", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "50m Deep Work Sprint", "actionSpec": "Run one full 50-minute focused study or project sprint.", "timeNeeded": "50 min", "estimatedMinutes": 50, "durationSeconds": 3000, "coreBenefit": "Builds exam-level endurance and deep flow.", "fixesProblem": "Short attention span", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/pomodoro-50.webp"},
  {"id": "flashcard-recall", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "10m Active Recall", "actionSpec": "Test yourself from memory using flashcards or closed-book questions.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Proven fastest way to remember facts for exams.", "fixesProblem": "Passive re-reading that does not stick", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/flashcard-recall.webp"},
  {"id": "silent-meditation", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "5m Quiet Meditation", "actionSpec": "Sit still for 5 minutes and gently bring attention back to your breath.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Sharpens self-control over sudden urges.", "fixesProblem": "Impulsive distraction", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/silent-meditation.webp"},
  {"id": "read-syllabus-ahead", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Preview Next Lesson", "actionSpec": "Skim tomorrow's chapter headings for 5 minutes before class.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Makes class lectures 2x easier to understand.", "fixesProblem": "Feeling lost during class", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/read-syllabus-ahead.webp"},
  {"id": "music-free-study", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Distraction-Free Audio", "actionSpec": "Study in silence or calm brown noise instead of songs with lyrics.", "timeNeeded": "25 min", "estimatedMinutes": 25, "durationSeconds": 1500, "coreBenefit": "Stops lyrics from competing with reading memory.", "fixesProblem": "Slow reading comprehension", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/music-free-study.webp"},
  {"id": "solve-hard-first", "pillar": "Focus & Mind", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Hardest Task First", "actionSpec": "Start your study session with the toughest subject for 20 minutes.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Beats procrastination while your willpower is highest.", "fixesProblem": "Saving hard subjects for last and skipping them", "contextTag": "Study", "timeWindow": "morning", "icon": "/icons/habits/solve-hard-first.webp"},
  {"id": "midday-reset", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2m Midday Mental Reset", "actionSpec": "Step away from screens for 2 minutes, breathe, and check your focus.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Stops afternoon drift before it eats your day.", "fixesProblem": "Losing track of the afternoon", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/midday-reset.webp"},
  {"id": "zero-tabs-cleanup", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Close Extra Tabs", "actionSpec": "Close every unused browser tab and app before starting work.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Removes visual clutter and speeds up your device.", "fixesProblem": "Digital overwhelm", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/zero-tabs-cleanup.webp"},
  {"id": "mind-map-notes", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "1-Page Mind Map", "actionSpec": "Draw a simple 1-page diagram connecting a chapter's main ideas.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Turns messy chapters into clear visual memory.", "fixesProblem": "Confusing textbook chapters", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/mind-map-notes.webp"},
  {"id": "evening-screen-off", "pillar": "Focus & Mind", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Screens Off 30m Before Bed", "actionSpec": "Put away phone and laptop 30 minutes before sleeping.", "timeNeeded": "30 min", "estimatedMinutes": 30, "durationSeconds": 1800, "coreBenefit": "Helps you fall asleep faster and wake sharper.", "fixesProblem": "Late-night doomscrolling", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/evening-screen-off.webp"},
  {"id": "gratitude-three", "pillar": "Focus & Mind", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Write 3 Good Things", "actionSpec": "Write down 3 small things that went well today.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Builds a calm, resilient mindset.", "fixesProblem": "Negative mood and self-criticism", "contextTag": "Solo", "timeWindow": "evening", "icon": "/icons/habits/gratitude-three.webp"},
  {"id": "weekly-mistake-log", "pillar": "Focus & Mind", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Review Study Mistakes", "actionSpec": "Look over 3 wrong answers from practice and write why they happened.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Turns exam mistakes into guaranteed future marks.", "fixesProblem": "Repeating the same exam errors", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/weekly-mistake-log.webp"},
  {"id": "no-snooze-alarm", "pillar": "Discipline & Order", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Wake on First Alarm", "actionSpec": "Get out of bed on the first alarm without hitting snooze.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Wins the very first discipline test of the day.", "fixesProblem": "Bed inertia and late mornings", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/no-snooze-alarm.webp"},
  {"id": "make-your-bed", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Make Your Bed", "actionSpec": "Straighten your blanket and pillows in 60 seconds after waking.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Gives you an instant tidy win to start momentum.", "fixesProblem": "Messy room and lazy start", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/make-your-bed.webp"},
  {"id": "pack-bag-night", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Pack Bag Night Before", "actionSpec": "Pack your books, pens, and charger before going to sleep.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Makes mornings calm and stress-free.", "fixesProblem": "Rushing and forgetting items", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/pack-bag-night.webp"},
  {"id": "clean-study-desk", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2m Clean Desk Reset", "actionSpec": "Clear everything off your desk except what you need next.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "A clear desk creates a clear mind.", "fixesProblem": "Cluttered study space", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/clean-study-desk.webp"},
  {"id": "no-reels-block", "pillar": "Discipline & Order", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "No Reels / Shorts Today", "actionSpec": "Stay completely off short-form video feeds for the whole day.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Reclaims hours of time and repairs your attention span.", "fixesProblem": "Mindless 2-hour scrolling traps", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/no-reels-block.webp"},
  {"id": "not-to-do-list", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "3 Distractions to Avoid", "actionSpec": "Write 3 time-wasters you will say no to today.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Removing bad habits is just as powerful as adding good ones.", "fixesProblem": "Drifting into wasted hours", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/not-to-do-list.webp"},
  {"id": "top-three-plan", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Pick Today's Top 3", "actionSpec": "Write the 3 most important things you must finish today.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Gives your whole day a straight, clear path.", "fixesProblem": "Being busy without finishing key work", "contextTag": "Daily", "timeWindow": "morning", "icon": "/icons/habits/top-three-plan.webp"},
  {"id": "clothes-ready", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Set Out Clothes at Night", "actionSpec": "Lay out your clothes for tomorrow before bed.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Saves morning willpower for real work.", "fixesProblem": "Morning decision fatigue", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/clothes-ready.webp"},
  {"id": "inbox-zero-5m", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5m Message & File Tidy", "actionSpec": "Reply to important messages and clear random downloads.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Keeps your digital life clean and organized.", "fixesProblem": "Unread clutter and lost notes", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/inbox-zero-5m.webp"},
  {"id": "weekly-sunday-plan", "pillar": "Discipline & Order", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "15m Weekly Plan", "actionSpec": "Plan your upcoming week's classes, study blocks, and goals.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Stops last-minute exam panic before it starts.", "fixesProblem": "Chaotic unplanned weeks", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/weekly-sunday-plan.webp"},
  {"id": "two-min-rule", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "2-Minute Start Rule", "actionSpec": "Start one task you are avoiding for just 2 tiny minutes.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Starting is the hardest part; momentum takes over.", "fixesProblem": "Procrastination paralysis", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/two-min-rule.webp"},
  {"id": "no-bed-phone", "pillar": "Discipline & Order", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Charge Phone Away from Bed", "actionSpec": "Plug your phone in across the room so you do not scroll in bed.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Stops late-night scrolling and forces you up in the morning.", "fixesProblem": "Scrolling in bed for an hour", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/no-bed-phone.webp"},
  {"id": "track-expenses", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Track Daily Spending", "actionSpec": "Log what you spent today in 60 seconds.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Builds smart money awareness early in life.", "fixesProblem": "Wondering where pocket money went", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/track-expenses.webp"},
  {"id": "tidy-room-5m", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5m Room Reset", "actionSpec": "Put away clothes, bottles, and clutter for 5 quick minutes.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Keeps your living space calm and energizing.", "fixesProblem": "Messy overwhelming room", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/tidy-room-5m.webp"},
  {"id": "zero-excuses-log", "pillar": "Discipline & Order", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Keep 1 Daily Promise", "actionSpec": "Pick one small promise to yourself today and finish it no matter what.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Builds real self-trust and confidence.", "fixesProblem": "Breaking promises to yourself", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/zero-excuses-log.webp"},
  {"id": "fixed-study-spot", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Same Study Spot Daily", "actionSpec": "Study at your dedicated desk instead of lying on the bed.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Trains your brain to enter focus mode automatically.", "fixesProblem": "Falling asleep while studying on bed", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/fixed-study-spot.webp"},
  {"id": "no-youtube-rabbit", "pillar": "Discipline & Order", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Lock Distracting Apps", "actionSpec": "Turn on app limits or Focus Mode before starting homework.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Makes bad habits harder to fall into by accident.", "fixesProblem": "Opening distraction apps on autopilot", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/no-youtube-rabbit.webp"},
  {"id": "finish-before-play", "pillar": "Discipline & Order", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Work Before Entertainment", "actionSpec": "Complete your main study block before gaming or watching videos.", "timeNeeded": "30 min", "estimatedMinutes": 30, "durationSeconds": 1800, "coreBenefit": "Makes free time feel guilt-free and earned.", "fixesProblem": "Guilty entertainment before homework", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/finish-before-play.webp"},
  {"id": "prep-water-bottle", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Fill Water Bottle at Night", "actionSpec": "Fill your bottle and place it on your desk before bed.", "timeNeeded": "1 min", "estimatedMinutes": 1, "durationSeconds": 60, "coreBenefit": "Makes tomorrow's hydration habit effortless.", "fixesProblem": "Forgetting to drink water", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/prep-water-bottle.webp"},
  {"id": "weekly-reset-bag", "pillar": "Discipline & Order", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Organize Notes & Folder", "actionSpec": "File loose papers and rename messy study notes neatly.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Saves hours of searching during exam week.", "fixesProblem": "Lost worksheets and messy folders", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/weekly-reset-bag.webp"},
  {"id": "screen-free-meal", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Screen-Free Meal", "actionSpec": "Eat one full meal today with zero phone or TV.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Improves digestion and keeps you present with people.", "fixesProblem": "Mindless eating while watching videos", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/screen-free-meal.webp"},
  {"id": "family-talk-10m", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "10m Real Family Time", "actionSpec": "Have a calm, phone-free chat with family today.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Strengthens home support and lowers stress.", "fixesProblem": "Feeling disconnected at home", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/family-talk-10m.webp"},
  {"id": "read-aloud-5m", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "5m Read Aloud for Voice", "actionSpec": "Read a page out loud clearly with strong breath and pacing.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Builds vocal clarity, confidence, and smoother speaking.", "fixesProblem": "Mumbling or speaking too fast", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/read-aloud-5m.webp"},
  {"id": "eye-contact-drill", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Confident Eye Contact", "actionSpec": "Hold calm, friendly eye contact during one real conversation today.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Signals confidence and respect naturally.", "fixesProblem": "Looking away nervously when talking", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/eye-contact-drill.webp"},
  {"id": "say-no-politely", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Protect Your Time", "actionSpec": "Politely say no to one distraction or plan that hurts your goals.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Builds healthy boundaries without being rude.", "fixesProblem": "People-pleasing at the cost of your goals", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/say-no-politely.webp"},
  {"id": "active-listening", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Listen Without Interrupting", "actionSpec": "Let someone finish their full thought before replying today.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Makes people trust and respect you immediately.", "fixesProblem": "Waiting to talk instead of listening", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/active-listening.webp"},
  {"id": "compliment-one", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "1 Genuine Compliment", "actionSpec": "Give one honest, specific compliment to someone today.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Lifts others up and builds social warmth.", "fixesProblem": "Shyness or social awkwardness", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/compliment-one.webp"},
  {"id": "voice-breathing", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Deep Belly Voice Warmup", "actionSpec": "Practice 10 slow belly breaths and speak from a relaxed chest.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Gives your voice calm authority and depth.", "fixesProblem": "Tight shaky voice under pressure", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/voice-breathing.webp"},
  {"id": "help-at-home", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "15m Help at Home", "actionSpec": "Do one helpful chore at home without being asked.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Builds responsibility and family harmony.", "fixesProblem": "Putting off home duties", "contextTag": "Daily", "timeWindow": "evening", "icon": "/icons/habits/help-at-home.webp"},
  {"id": "call-a-friend", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Call Instead of Texting", "actionSpec": "Make one short 5-minute voice call to a friend or relative.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Builds real friendship instead of endless shallow texts.", "fixesProblem": "Feeling isolated behind screens", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/call-a-friend.webp"},
  {"id": "no-gossip-day", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Zero Gossip or Drama", "actionSpec": "Stay out of negative gossip or complaining all day.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Protects your peace and earns quiet respect.", "fixesProblem": "Getting drained by petty drama", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/no-gossip-day.webp"},
  {"id": "slow-clear-speech", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Speak 20% Slower", "actionSpec": "Consciously slow down your words in one conversation today.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Makes you sound calm, thoughtful, and confident.", "fixesProblem": "Rushing words when nervous", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/slow-clear-speech.webp"},
  {"id": "ask-one-question", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Ask 1 Smart Question", "actionSpec": "Ask one genuine question in class or a group discussion.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Builds courage to speak up and deepens learning.", "fixesProblem": "Staying silent even when confused", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/ask-one-question.webp"},
  {"id": "thank-someone", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Send 1 Thank-You Note", "actionSpec": "Thank a teacher, friend, or parent for something specific.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Strengthens relationships and gratitude.", "fixesProblem": "Taking helpful people for granted", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/thank-someone.webp"},
  {"id": "stand-tall-walk", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Confident Posture Walk", "actionSpec": "Walk with shoulders back and head up when entering a room.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Changes how you feel and how others read your energy.", "fixesProblem": "Low-energy body language", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/stand-tall-walk.webp"},
  {"id": "mirror-speech-2m", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "2m Mirror Speaking Drill", "actionSpec": "Explain one topic for 2 minutes in front of a mirror cleanly.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Fixes filler words like 'um' and builds stage presence.", "fixesProblem": "Fear of speaking in front of others", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/mirror-speech-2m.webp"},
  {"id": "remember-names", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Use Someone's Name", "actionSpec": "Remember and warmly use a person's name when greeting them.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Simple social superpower that makes people feel valued.", "fixesProblem": "Forgetting names instantly", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/remember-names.webp"},
  {"id": "smile-greet", "pillar": "Social & Voice", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Greet Someone Warmly", "actionSpec": "Say a clear, friendly hello with a real smile to someone new.", "timeNeeded": "1 min", "estimatedMinutes": 1, "durationSeconds": 60, "coreBenefit": "Breaks social tension and builds approachability.", "fixesProblem": "Walking past people looking at the floor", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/smile-greet.webp"},
  {"id": "pause-before-reply", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "2-Second Calm Pause", "actionSpec": "Take a calm 2-second pause before replying to teasing or tough questions.", "timeNeeded": "2 min", "estimatedMinutes": 2, "durationSeconds": 120, "coreBenefit": "Keeps you in total emotional control.", "fixesProblem": "Reacting impulsively or getting flustered", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/pause-before-reply.webp"},
  {"id": "offline-hangout", "pillar": "Social & Voice", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Real-World Hangout", "actionSpec": "Spend 20 minutes talking, playing, or walking offline with a friend.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Real social energy beats social media every time.", "fixesProblem": "Replacing real friends with feeds", "contextTag": "Public", "timeWindow": "anytime", "icon": "/icons/habits/offline-hangout.webp"},
  {"id": "read-10-pages", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Read 10 Pages Daily", "actionSpec": "Read 10 pages of a non-fiction or great story book.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Equals 12+ books finished every single year.", "fixesProblem": "Never finishing books", "contextTag": "Study", "timeWindow": "evening", "icon": "/icons/habits/read-10-pages.webp"},
  {"id": "practice-coding-20m", "pillar": "Skill & Growth", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "20m Coding / Tech Practice", "actionSpec": "Build, debug, or practice a digital skill for 20 focused minutes.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Compounds into a real-world career superpower.", "fixesProblem": "Only watching tutorials without building", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/practice-coding-20m.webp"},
  {"id": "solve-10-math", "pillar": "Skill & Growth", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Solve 10 Practice Problems", "actionSpec": "Solve 10 math, science, or exam questions without peeking at answers.", "timeNeeded": "25 min", "estimatedMinutes": 25, "durationSeconds": 1500, "coreBenefit": "Active problem-solving is how top scorers are made.", "fixesProblem": "Feeling stuck during real exams", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/solve-10-math.webp"},
  {"id": "learn-new-word", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Learn 3 New Words", "actionSpec": "Learn 3 useful words and use each in your own sentence.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Sharpens your writing and speaking clarity.", "fixesProblem": "Repeating the same basic words", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/learn-new-word.webp"},
  {"id": "write-200-words", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Write 200 Words", "actionSpec": "Write 200 words on an idea, essay, or script without over-editing.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Clear writing builds clear thinking.", "fixesProblem": "Blank-page fear", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/write-200-words.webp"},
  {"id": "teach-one-concept", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Teach 1 Concept Out Loud", "actionSpec": "Explain one topic you studied today in simple words like to a 12-year-old.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "If you can teach it simply, you truly understand it.", "fixesProblem": "Memorizing without understanding", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/teach-one-concept.webp"},
  {"id": "weak-topic-drill", "pillar": "Skill & Growth", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Fix 1 Weak Exam Topic", "actionSpec": "Spend 20 minutes directly attacking your weakest chapter.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Turns your biggest score leak into a strength.", "fixesProblem": "Avoiding hard chapters until exam night", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/weak-topic-drill.webp"},
  {"id": "listen-podcast-15m", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "15m Educational Podcast", "actionSpec": "Listen to 15 minutes of a smart podcast while walking or doing chores.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Turns boring commute or chore time into learning.", "fixesProblem": "Wasting transit time on noise", "contextTag": "Daily", "timeWindow": "anytime", "icon": "/icons/habits/listen-podcast-15m.webp"},
  {"id": "sketch-or-create", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "15m Creative Practice", "actionSpec": "Spend 15 minutes drawing, editing, designing, or creating something.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Keeps your imagination sharp and reduces study burnout.", "fixesProblem": "Only consuming instead of creating", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/sketch-or-create.webp"},
  {"id": "typing-speed-5m", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5m Typing Speed Drill", "actionSpec": "Practice clean touch-typing for 5 minutes.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Saves hundreds of hours over your life on laptops.", "fixesProblem": "Slow hunt-and-peck typing", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/typing-speed-5m.webp"},
  {"id": "chess-tactics-10m", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "10m Strategy Puzzles", "actionSpec": "Solve 10 minutes of chess tactics or logic puzzles.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Trains deep calculation, patience, and pattern spotting.", "fixesProblem": "Impulsive decision making", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/chess-tactics-10m.webp"},
  {"id": "language-practice", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "10m Language Practice", "actionSpec": "Practice speaking, reading, or listening in a second language.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Opens global doors and boosts brain flexibility.", "fixesProblem": "Stalling on language goals", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/language-practice.webp"},
  {"id": "build-side-project", "pillar": "Skill & Growth", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "20m Build a Project", "actionSpec": "Make one real small upgrade on your personal project or website.", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Builds a real portfolio while others only talk.", "fixesProblem": "Having ideas but never shipping", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/build-side-project.webp"},
  {"id": "summary-one-page", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "1-Page Chapter Summary", "actionSpec": "Boil down a whole chapter onto one clean cheat-sheet page.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Makes final exam revision lightning fast.", "fixesProblem": "Re-reading 40 pages before a test", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/summary-one-page.webp"},
  {"id": "finance-lesson-5m", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "5m Money & Finance Learning", "actionSpec": "Read or watch one 5-minute lesson on saving, budgets, or business.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Builds real-world financial smarts school skips.", "fixesProblem": "Zero financial literacy", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/finance-lesson-5m.webp"},
  {"id": "watch-1-tutorial", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "Watch 1 Skill Tutorial", "actionSpec": "Watch one focused tutorial and immediately try 1 step yourself.", "timeNeeded": "15 min", "estimatedMinutes": 15, "durationSeconds": 900, "coreBenefit": "Replaces random YouTube with intentional growth.", "fixesProblem": "Mindless video bingeing", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/watch-1-tutorial.webp"},
  {"id": "memory-palace-5m", "pillar": "Skill & Growth", "tier": 2, "tierLabel": "Standard", "habitElo": 1000, "name": "5m Memory Recall Drill", "actionSpec": "Practice recalling a list of dates, formulas, or key points from memory.", "timeNeeded": "5 min", "estimatedMinutes": 5, "durationSeconds": 300, "coreBenefit": "Strengthens raw recall speed under exam pressure.", "fixesProblem": "Blanking out on formulas", "contextTag": "Study", "timeWindow": "anytime", "icon": "/icons/habits/memory-palace-5m.webp"},
  {"id": "curiosity-question", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Research 1 Curious Question", "actionSpec": "Look up how something fascinating works and take 3 bullet notes.", "timeNeeded": "10 min", "estimatedMinutes": 10, "durationSeconds": 600, "coreBenefit": "Keeps curiosity alive beyond school textbooks.", "fixesProblem": "Boredom and losing curiosity", "contextTag": "Solo", "timeWindow": "anytime", "icon": "/icons/habits/curiosity-question.webp"},
  {"id": "review-monthly-goals", "pillar": "Skill & Growth", "tier": 1, "tierLabel": "Tiny", "habitElo": 600, "name": "Check Your Big Goal", "actionSpec": "Read your main 60-day goal and check if today's actions match it.", "timeNeeded": "3 min", "estimatedMinutes": 3, "durationSeconds": 180, "coreBenefit": "Keeps your daily compass pointed in the right direction.", "fixesProblem": "Drifting off course for weeks", "contextTag": "Solo", "timeWindow": "morning", "icon": "/icons/habits/review-monthly-goals.webp"},
  {"id": "ship-something-small", "pillar": "Skill & Growth", "tier": 3, "tierLabel": "Hard", "habitElo": 1400, "name": "Finish & Share 1 Small Thing", "actionSpec": "Complete and share one small piece of work (a note, post, or code fix).", "timeNeeded": "20 min", "estimatedMinutes": 20, "durationSeconds": 1200, "coreBenefit": "Builds a bias for action over perfectionism.", "fixesProblem": "Endless overthinking without finishing", "contextTag": "Work", "timeWindow": "anytime", "icon": "/icons/habits/ship-something-small.webp"},
];

/**
 * Curated packs populate dynamically once a System file supplies packs or habits.
 */
export const CURATED_HABIT_PACKS: HabitPackDefinition[] = [
  {
    id: 'builder_proof_of_work',
    title: 'Board Exam Focus',
    subtitle: '25m deep study, phone away, note review, and 10 practice problems.',
    habitIds: ['deep-study-25', 'phone-away-study', 'active-note-review', 'solve-10-math'],
  },
  {
    id: 'digital_detox_bookends',
    title: 'Quit Reels & Shorts',
    subtitle: 'No morning scroll, no Reels block, phone away from bed, and 2m start rule.',
    habitIds: ['no-morning-scroll', 'no-reels-block', 'no-bed-phone', 'two-min-rule'],
  },
  {
    id: 'circadian_sleep',
    title: 'Morning Comeback',
    subtitle: 'Wake on first alarm, morning water, 10m sunlight, and make your bed.',
    habitIds: ['no-snooze-alarm', 'morning-water', 'morning-sunlight', 'make-your-bed'],
  },
  {
    id: 'amcc_micro_sucks',
    title: 'Fitness & Energy',
    subtitle: 'Daily pushups, 15m brisk walk, 2L water goal, and fruit instead of junk.',
    habitIds: ['daily-pushups', 'brisk-walk', 'hydration-goal', 'no-junk-snacks'],
  },
];

const VALID_PILLARS = new Set<string>(HABIT_PILLARS);
const VALID_TAGS = new Set<string>(['Solo', 'Daily', 'Study', 'Work', 'Public']);
const VALID_WINDOWS = new Set<string>(['morning', 'evening', 'anytime']);
const VALID_ORIGINS = new Set<string>(['huberman', 'shamani', 'giang', 'core']);
const FORBIDDEN_IDS = new Set<string>(['__proto__', 'constructor', 'prototype']);

export interface CatalogValidationResult {
  valid: boolean;
  habits?: Habit[];
  systemMeta?: SystemMeta;
  error?: string;
}

function parseMinutesFallback(timeNeeded: string): number {
  const m = timeNeeded.match(/(\d+)/);
  return m ? Math.max(1, Number(m[1])) : 10;
}

/** Resolve total guided session duration in seconds for any Habit. */
export function getHabitSessionSeconds(habit: Habit): number {
  if (
    Array.isArray(habit.steps) &&
    habit.steps.length > 0
  ) {
    const sum = habit.steps.reduce(
      (acc, s) => acc + (Number.isFinite(s.durationSeconds) && s.durationSeconds > 0 ? Math.round(s.durationSeconds) : 0),
      0
    );
    if (sum >= 15) return sum;
  }
  if (typeof habit.durationSeconds === 'number' && Number.isFinite(habit.durationSeconds) && habit.durationSeconds >= 15) {
    return Math.round(habit.durationSeconds);
  }
  if (typeof habit.estimatedMinutes === 'number' && Number.isFinite(habit.estimatedMinutes) && habit.estimatedMinutes > 0) {
    return Math.round(habit.estimatedMinutes * 60);
  }
  const parsedMin = parseMinutesFallback(habit.timeNeeded || '');
  return Math.max(60, Math.min(4 * 3600, parsedMin * 60));
}

function normalizeSteps(rawSteps: unknown, habitId: string): HabitSystemStep[] | undefined {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) return undefined;
  const steps: HabitSystemStep[] = [];
  for (let idx = 0; idx < Math.min(rawSteps.length, 30); idx++) {
    const entry = rawSteps[idx];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `${habitId}_s${idx + 1}`;
    if (FORBIDDEN_IDS.has(rawId)) continue;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 100) : `Step ${idx + 1}`;
    const instruction =
      typeof obj.instruction === 'string' && obj.instruction.trim()
        ? obj.instruction.trim().slice(0, 600)
        : title;
    const rawDur = Number(obj.durationSeconds ?? obj.seconds ?? (Number(obj.minutes) > 0 ? Number(obj.minutes) * 60 : 60));
    const durationSeconds = Number.isFinite(rawDur) ? Math.min(7200, Math.max(10, Math.round(rawDur))) : 60;
    steps.push({ id: rawId.slice(0, 60), title, instruction, durationSeconds });
  }
  return steps.length > 0 ? steps : undefined;
}

/**
 * Validates and normalizes an imported System / Habit JSON payload.
 * Accepts either a plain Habit[] array or `{ name/systemName, description, targetDailyCount, habits: Habit[] }`.
 * Strictly enforces numeric tier (1–4) -> habitElo (600/1000/1400/1800) and rejects prototype-pollution IDs.
 */
export function validateHabitsCatalogJson(rawJson: string): CatalogValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return { valid: false, error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse error'}` };
  }

  let items: unknown[];
  let wrapperName = '';
  let wrapperDesc = '';
  let wrapperTarget: number | undefined;

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).habits)) {
    const w = parsed as Record<string, unknown>;
    items = w.habits as unknown[];
    if (typeof w.systemName === 'string') wrapperName = w.systemName.trim().slice(0, 80);
    else if (typeof w.name === 'string') wrapperName = w.name.trim().slice(0, 80);
    if (typeof w.description === 'string') wrapperDesc = w.description.trim().slice(0, 240);
    const t = Number(w.targetDailyCount);
    if (Number.isFinite(t) && t >= 1 && t <= 20) wrapperTarget = Math.round(t);
  } else {
    return { valid: false, error: 'Root JSON must be an array of habit objects or a { name, habits } System object.' };
  }

  if (items.length < 1) {
    return { valid: false, error: 'System file must contain at least 1 habit.' };
  }
  if (items.length > 500) {
    return { valid: false, error: 'System file cannot exceed 500 habits.' };
  }

  const seenIds = new Set<string>();
  const habits: Habit[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, error: `Item at index ${i} must be an object.` };
    }
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id || FORBIDDEN_IDS.has(id)) {
      return { valid: false, error: `Item at index ${i} has an invalid or missing string "id".` };
    }
    if (seenIds.has(id)) {
      return { valid: false, error: `Duplicate habit id "${id}" at index ${i}.` };
    }
    seenIds.add(id);

    const pillar = typeof obj.pillar === 'string' ? obj.pillar.trim() : '';
    if (!VALID_PILLARS.has(pillar)) {
      return {
        valid: false,
        error: `Habit "${id}" has invalid pillar "${pillar}". Expected one of: ${HABIT_PILLARS.join(', ')}.`,
      };
    }

    if (
      typeof obj.tier !== 'number' ||
      (obj.tier !== 1 && obj.tier !== 2 && obj.tier !== 3 && obj.tier !== 4)
    ) {
      return { valid: false, error: `Habit "${id}" has invalid tier "${String(obj.tier)}". Expected numeric 1, 2, 3, or 4.` };
    }
    const tier = obj.tier as HabitTier;
    const expectedElo = TIER_TO_ELO[tier];
    const expectedLabel = TIER_TO_LABEL[tier];

    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!name) {
      return { valid: false, error: `Habit "${id}" is missing "name".` };
    }

    const actionSpec = typeof obj.actionSpec === 'string' ? obj.actionSpec.trim() : '';
    if (!actionSpec) {
      return { valid: false, error: `Habit "${id}" is missing "actionSpec".` };
    }

    const timeNeeded = typeof obj.timeNeeded === 'string' && obj.timeNeeded.trim() ? obj.timeNeeded.trim() : '10 min';
    const coreBenefit = typeof obj.coreBenefit === 'string' ? obj.coreBenefit.trim() : '';
    const fixesProblem = typeof obj.fixesProblem === 'string' ? obj.fixesProblem.trim() : '';
    const rawTag = typeof obj.contextTag === 'string' ? obj.contextTag.trim() : 'Solo';
    const contextTag: HabitContextTag = VALID_TAGS.has(rawTag) ? (rawTag as HabitContextTag) : 'Solo';

    const rawWindow = typeof obj.timeWindow === 'string' ? obj.timeWindow.trim().toLowerCase() : '';
    const timeWindow: HabitTimeWindow = VALID_WINDOWS.has(rawWindow)
      ? (rawWindow as HabitTimeWindow)
      : 'anytime';

    const habit: Habit = {
      id,
      pillar: pillar as HabitPillar,
      tier,
      tierLabel: expectedLabel,
      habitElo: expectedElo,
      name,
      actionSpec,
      timeNeeded,
      coreBenefit,
      fixesProblem,
      contextTag,
      timeWindow,
    };

    if (obj.circadianPhase === 1 || obj.circadianPhase === 2 || obj.circadianPhase === 3) {
      habit.circadianPhase = obj.circadianPhase as BiologicalPhase;
    }
    if (
      typeof obj.defaultLimbicFriction === 'number' &&
      obj.defaultLimbicFriction >= 1 &&
      obj.defaultLimbicFriction <= 5
    ) {
      habit.defaultLimbicFriction = Math.round(obj.defaultLimbicFriction) as LimbicFriction;
    }
    if (typeof obj.isMicroSuckCandidate === 'boolean') {
      habit.isMicroSuckCandidate = obj.isMicroSuckCandidate;
    }
    if (typeof obj.scrollReplacement === 'boolean') {
      habit.scrollReplacement = obj.scrollReplacement;
    }
    if (typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes) && obj.estimatedMinutes >= 0) {
      habit.estimatedMinutes = Math.round(obj.estimatedMinutes);
    } else if (typeof obj.circadianPhase === 'number') {
      habit.estimatedMinutes = parseMinutesFallback(timeNeeded);
    }
    if (typeof obj.creatorOrigin === 'string' && VALID_ORIGINS.has(obj.creatorOrigin)) {
      habit.creatorOrigin = obj.creatorOrigin as CreatorOrigin;
    }
    if (typeof obj.category === 'string' && obj.category.trim()) {
      habit.category = obj.category.trim();
    }
    if (typeof obj.systemTag === 'string' && obj.systemTag.trim()) {
      habit.systemTag = obj.systemTag.trim().slice(0, 60);
    }
    const rawDurationSeconds = Number(obj.durationSeconds);
    if (Number.isFinite(rawDurationSeconds) && rawDurationSeconds >= 15 && rawDurationSeconds <= 14400) {
      habit.durationSeconds = Math.round(rawDurationSeconds);
    }
    const steps = normalizeSteps(obj.steps, id);
    if (steps) {
      habit.steps = steps;
    }
    if (typeof obj.icon === 'string' && obj.icon.trim()) {
      habit.icon = obj.icon.trim();
    }
    if (obj.trackingMode === 'check' || obj.trackingMode === 'timer' || obj.trackingMode === 'counter') {
      habit.trackingMode = obj.trackingMode;
    } else if (obj.trackingMode === 'timed') {
      habit.trackingMode = 'timer';
    }
    const rawTargetCount = Number(obj.targetCount);
    if (Number.isFinite(rawTargetCount) && rawTargetCount >= 1 && rawTargetCount <= 999) {
      habit.targetCount = Math.round(rawTargetCount);
    }
    if (typeof obj.targetUnit === 'string' && obj.targetUnit.trim()) {
      habit.targetUnit = obj.targetUnit.trim().slice(0, 24);
    }
    if (Array.isArray(obj.scheduleDays)) {
      const validDays = Array.from(
        new Set(
          obj.scheduleDays
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b);
      if (validDays.length > 0 && validDays.length < 7) {
        habit.scheduleDays = validDays;
      }
    }

    habits.push(habit);
  }

  const systemMeta: SystemMeta = {
    id: `sys_${Date.now().toString(36)}`,
    name: wrapperName || 'Imported System',
    description: wrapperDesc || `${habits.length} high-productivity protocol${habits.length === 1 ? '' : 's'} loaded.`,
    source: 'imported',
    loadedAt: new Date().toISOString(),
    ...(wrapperTarget ? { targetDailyCount: wrapperTarget } : {}),
  };

  return { valid: true, habits, systemMeta };
}
