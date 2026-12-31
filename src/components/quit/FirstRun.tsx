import type { OnboardingAnswers, OnboardingResult, QuitPlan, QuitTargetId } from '../../types';
import { QuitSetup } from './QuitSetup';

interface FirstRunProps {
  today: string;
  initialTarget: QuitTargetId | null;
  onComplete: (plan: QuitPlan, result: OnboardingResult, answers: OnboardingAnswers) => void;
  onSkip: () => void;
}

/** First visit: build your 90-day comeback roadmap and launch straight into it. */
export function FirstRun({ today, initialTarget, onComplete, onSkip }: FirstRunProps) {
  return (
    <QuitSetup
      today={today}
      initialTarget={initialTarget}
      firstRun
      onSkip={onSkip}
      onDone={(plan) => {
        // Answers stay general and never name the specific addiction
        const answers: OnboardingAnswers = {
          selfDescription: '2027 comeback roadmap',
          maxPushups: 5,
          hobbiesOrSkills: 'Focus & deep work',
          strengths: 'Ready to improve',
          weaknesses: 'Distraction',
        };
        onComplete(
          plan,
          {
            startingElo: 800,
            selectedHabitIds: [],
            primaryBottleneck: 'Follow the 90-day comeback roadmap one clean day at a time.',
            culprits: [],
            source: 'local-fallback',
          },
          answers
        );
      }}
    />
  );
}
