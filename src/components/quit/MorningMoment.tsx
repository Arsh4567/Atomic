import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share2 } from 'lucide-react';
import { useBarColor } from '../../hooks/useBarColor';
import { QUIT_MILESTONES } from '../../data/quitRoadmap';
import { lightForCleanDays } from '../../engine/quitEngine';
import { useDialog } from '../../hooks/useDialog';
import { triggerHaptic } from '../../utils/haptics';
import { LampRoad } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { DARK_TEXT_FROM } from '../sky/skyPalette';
import { CountUp } from '../ui/CountUp';
import { shareProgress } from './shareCard';

interface MorningMomentProps {
  day: number;
  onClose: () => void;
}

/** Full-screen moment at a milestone: the sky moves from the last milestone to this one. */
export function MorningMoment({ day, onClose }: MorningMomentProps) {
  useBarColor('#0a1030');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const index = QUIT_MILESTONES.findIndex((m) => m.day === day);
  const milestone = QUIT_MILESTONES[index] ?? QUIT_MILESTONES[0];
  const previous = index > 0 ? QUIT_MILESTONES[index - 1].day : 0;
  const [arrived, setArrived] = useState(false);
  const [note, setNote] = useState('');
  useDialog(true, panelRef, onClose);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setArrived(true);
      triggerHaptic([20, 80, 20, 80, 40]);
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  const light = lightForCleanDays(arrived ? day : previous);
  const bright = lightForCleanDays(day) >= DARK_TEXT_FROM;

  return createPortal(
    <div
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="moment-title"
      data-testid="morning-moment"
      className={`moment-overlay ${bright ? 'is-bright' : ''}`}
    >
      <SkyScene light={light} horizon={0.4} />
      <LampRoad lit={arrived ? day : previous} horizon={0.4} staged={false} />
      <div className="relative z-10 flex-1 px-6 pt-[calc(env(safe-area-inset-top)+9dvh)] text-center">
        <p className="sky-number text-[clamp(120px,38vw,220px)] rise-in">
          <CountUp value={day} durationMs={1600} />
        </p>
        <h2 id="moment-title" className="sky-title text-[32px] sm:text-[44px] mt-1 rise-in" style={{ animationDelay: '500ms' }}>
          {milestone.title}
        </h2>
        <p className="text-[17px] leading-relaxed mt-3 max-w-xs sm:max-w-sm mx-auto rise-in" style={{ animationDelay: '680ms' }}>
          {milestone.text}
        </p>
      </div>
      <div className="relative z-10 px-5 pb-[calc(env(safe-area-inset-bottom)+22px)] mx-auto w-full max-w-md grid gap-2.5 rise-in" style={{ animationDelay: '1000ms' }}>
        <button type="button" onClick={onClose} className="sky-btn w-full">
          Keep walking
        </button>
        <button
          type="button"
          onClick={() => {
            void shareProgress(day).then((r) => setNote(r === 'saved' ? 'Picture saved' : r === 'failed' ? 'Could not make the picture' : ''));
          }}
          className="sky-btn-ghost w-full"
        >
          <Share2 className="w-4 h-4" aria-hidden="true" />
          <span aria-live="polite">{note || 'Share a picture'}</span>
        </button>
      </div>
    </div>,
    document.body
  );
}
