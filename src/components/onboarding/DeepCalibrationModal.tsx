import { memo, useState } from 'react';
import {
  buildBlueprint6Pack,
  buildIdentityReframe,
  LIMITING_BELIEF_PRESETS,
} from '../../services/aiOnboarding';
import type { ChronotypeProfile, Habit, OnboardingMeta } from '../../types';
import { Modal } from '../ui/Modal';
import { Step1_RealityMirror } from './Step1_RealityMirror';
import { Step2_ChronotypeAndClock } from './Step2_ChronotypeAndClock';
import { Step3_IdentityReframe } from './Step3_IdentityReframe';

interface DeepCalibrationModalProps {
  open: boolean;
  catalog: Habit[];
  initialWakeTime: string;
  initialBedTime: string;
  initialMeta?: OnboardingMeta;
  onApply: (payload: {
    wakeTime: string;
    bedTime: string;
    meta: OnboardingMeta;
    recommendedHabitIds: string[];
  }) => void;
  onClose: () => void;
}

export const DeepCalibrationModal = memo(function DeepCalibrationModal({
  open,
  catalog,
  initialWakeTime,
  initialBedTime,
  initialMeta,
  onApply,
  onClose,
}: DeepCalibrationModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [culprits, setCulprits] = useState<string[]>(initialMeta?.culprits ?? ['Instagram Reels']);
  const [dailyScrollHours, setDailyScrollHours] = useState<number>(initialMeta?.dailyScrollHours ?? 3);
  const [dailyHoursCut, setDailyHoursCut] = useState<number>(initialMeta?.dailyHoursCut ?? 1.5);
  const [chronoAnswers, setChronoAnswers] = useState<number[]>([0, 0, 0]);
  const [wakeTime, setWakeTime] = useState<string>(initialWakeTime);
  const [bedTime, setBedTime] = useState<string>(initialBedTime);
  const [chronotypeProfile, setChronotypeProfile] = useState<ChronotypeProfile | null>(null);
  const [limitingBelief, setLimitingBelief] = useState<string>(LIMITING_BELIEF_PRESETS[0]?.belief ?? '');
  const [identityHypothesis, setIdentityHypothesis] = useState<string>(
    initialMeta?.identityHypothesis ?? buildIdentityReframe(LIMITING_BELIEF_PRESETS[0]?.belief ?? '')
  );

  const handleToggleCulprit = (item: string) => {
    setCulprits((cur) =>
      cur.includes(item) ? cur.filter((c) => c !== item) : cur.length < 4 ? [...cur, item] : cur
    );
  };

  const handleFinish = () => {
    const bp = buildBlueprint6Pack(catalog, {
      culprits,
      identityHypothesis,
    });
    onApply({
      wakeTime,
      bedTime,
      meta: {
        chronotypeId: chronotypeProfile?.id ?? initialMeta?.chronotypeId ?? 'biphasic',
        identityHypothesis: identityHypothesis.trim(),
        culprits,
        dailyScrollHours,
        dailyHoursCut,
      },
      recommendedHabitIds: bp,
    });
    setStep(1);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleId="deep-calibration-title"
      eyebrow={`Deep calibration · Step ${step} of 3`}
      title="Calibrate clock & identity"
      maxWidthClass="sm:max-w-2xl"
      testId="deep-calibration-modal"
    >
      {step === 1 && (
        <Step1_RealityMirror
          culprits={culprits}
          dailyScrollHours={dailyScrollHours}
          dailyHoursCut={dailyHoursCut}
          onToggleCulprit={handleToggleCulprit}
          onChangeScrollHours={(hrs) => {
            setDailyScrollHours(hrs);
            if (dailyHoursCut > hrs) setDailyHoursCut(hrs);
          }}
          onChangeCutHours={setDailyHoursCut}
          onNext={() => setStep(2)}
        />
      )}

      {step === 2 && (
        <Step2_ChronotypeAndClock
          answers={chronoAnswers}
          wakeTime={wakeTime}
          bedTime={bedTime}
          onSelectAnswer={(idx, score) =>
            setChronoAnswers((cur) => cur.map((v, i) => (i === idx ? score : v)))
          }
          onChangeWakeTime={setWakeTime}
          onChangeBedTime={setBedTime}
          onBack={() => setStep(1)}
          onNext={(profile) => {
            setChronotypeProfile(profile);
            setStep(3);
          }}
        />
      )}

      {step === 3 && (
        <Step3_IdentityReframe
          limitingBelief={limitingBelief}
          identityHypothesis={identityHypothesis}
          onChangeBelief={(belief, autoHyp) => {
            setLimitingBelief(belief);
            setIdentityHypothesis(autoHyp);
          }}
          onChangeHypothesis={setIdentityHypothesis}
          onBack={() => setStep(2)}
          onNext={handleFinish}
        />
      )}
    </Modal>
  );
});
