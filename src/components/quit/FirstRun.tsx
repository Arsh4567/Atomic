import { fillPlan, runLocalFallbackOnboarding } from '../../services/aiOnboarding';
import type { Habit, OnboardingAnswers, OnboardingResult, QuitPlan, QuitTargetId } from '../../types';
import { QuitSetup } from './QuitSetup';

interface FirstRunProps {
  catalog: Habit[];
  today: string;
  initialTarget: QuitTargetId | null;
  onComplete: (plan: QuitPlan, result: OnboardingResult, answers: OnboardingAnswers) => void;
  onSkip: () => void;
}

const FIRST_HABITS = 3;

/** First visit: the roadmap setup, plus three small habits chosen from the answers. */
export function FirstRun({ catalog, today, initialTarget, onComplete, onSkip }: FirstRunProps) {
  return (
    <QuitSetup
      today={today}
      initialTarget={initialTarget}
      firstRun
      onSkip={onSkip}
      onDone={(plan) => {
        // The answers reach the AI coach later, so they stay general and never name the addiction
        const answers: OnboardingAnswers = {
          selfDescription: 'Quit a bad habit',
          maxPushups: 5,
          hobbiesOrSkills: 'Focus & deep work, Daily routine',
          strengths: 'Ready to improve',
          weaknesses: 'Distraction',
        };
        const base = runLocalFallbackOnboarding(answers, catalog);
        onComplete(
          plan,
          {
            ...base,
            selectedHabitIds: fillPlan(base.selectedHabitIds, catalog, FIRST_HABITS),
            primaryBottleneck: 'Quit a bad habit and fill the time with better ones.',
            culprits: [],
          },
          answers
        );
      }}
    />
  );
}
