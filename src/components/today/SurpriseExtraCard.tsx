import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Dices, Sparkles } from 'lucide-react';
import { RANDOM_CHALLENGE_BONUS_ELO } from '../../engine/eloEngine';
import { useTiltPress } from '../../hooks/useTiltPress';
import type { Habit } from '../../types';
import { formatCompactTime, formatDifficultyLabel, PillarBadge, WindowBadge } from '../habitVisuals';
import { PointRevealPill } from '../PointRevealPill';

interface SurpriseExtraCardProps {
  catalog: Habit[];
  assignedHabitIds: string[];
  challengeHabit: Habit | null;
  challengeCompleted: boolean;
  bonusDelta: number | null;
  dateKey: string;
  challengeTapSeq: number;
  onRollChallenge: () => void;
  onToggleChallenge: () => void;
}

export const SurpriseExtraCard = memo(function SurpriseExtraCard({
  catalog,
  assignedHabitIds,
  challengeHabit,
  challengeCompleted,
  bonusDelta,
  dateKey,
  challengeTapSeq,
  onRollChallenge,
  onToggleChallenge,
}: SurpriseExtraCardProps) {
  const tilt = useTiltPress<HTMLElement>(3, 3.5);
  const [dealPhase, setDealPhase] = useState<'idle' | 'out' | 'in-prep' | 'land'>('idle');
  const [isSpinning, setIsSpinning] = useState(false);
  const [previewHabit, setPreviewHabit] = useState<Habit | null>(null);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const handleSpin = useCallback(() => {
    if (isSpinning || challengeCompleted) return;
    const assignedSet = new Set(assignedHabitIds);
    const eligible = catalog.filter((h) => !assignedSet.has(h.id) && h.id !== challengeHabit?.id);
    if (eligible.length === 0) {
      onRollChallenge();
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      onRollChallenge();
      return;
    }

    setIsSpinning(true);
    const runFinalFlip = () => {
      setDealPhase('out');
      schedule(() => {
        setPreviewHabit(null);
        onRollChallenge();
        setDealPhase('in-prep');
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = window.requestAnimationFrame(() => {
            if (!mountedRef.current) return;
            setDealPhase('land');
            schedule(() => {
              setDealPhase('idle');
              setIsSpinning(false);
            }, 150);
          });
        });
      }, 170);
    };

    if (eligible.length >= 2) {
      const tease = eligible[Math.floor(Math.random() * eligible.length)];
      setDealPhase('out');
      schedule(() => {
        setPreviewHabit(tease);
        setDealPhase('in-prep');
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = window.requestAnimationFrame(() => {
            if (!mountedRef.current) return;
            setDealPhase('idle');
            schedule(runFinalFlip, 110);
          });
        });
      }, 145);
    } else {
      runFinalFlip();
    }
  }, [isSpinning, challengeCompleted, assignedHabitIds, catalog, challengeHabit?.id, onRollChallenge, schedule]);

  const displayedHabit = previewHabit ?? challengeHabit;

  return (
    <section
      {...tilt.tiltProps}
      data-testid="surprise-extra-card"
      className="obsidian-card tilt-card rounded-[20px] p-4 sm:p-5"
    >
      <div className="tilt-glint" aria-hidden="true" />
      <div className="relative z-[1] rounded-2xl border border-dashed border-[var(--border-strong)] p-3.5 sm:p-4 space-y-3.5">
        <div className="space-y-0.5">
          <h2 className="text-[14px] font-semibold text-[var(--ink)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--sage)]" strokeWidth={2} aria-hidden="true" />
            Surprise extra
          </h2>
          <p className="text-[12px] text-[var(--ink-muted)] leading-snug">
            1 optional bonus task daily.
          </p>
        </div>

        {displayedHabit ? (
          <div className="rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] p-3.5 space-y-3">
            <div className="surprise-deal-slot" data-phase={dealPhase} data-testid="surprise-deal-slot">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <PillarBadge pillar={displayedHabit.pillar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                      {displayedHabit.name}
                    </p>
                    <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                      {displayedHabit.actionSpec}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {formatDifficultyLabel(displayedHabit.tier)} ·{' '}
                        <span className="num">{formatCompactTime(displayedHabit.timeNeeded)}</span>
                      </span>
                      <WindowBadge window={displayedHabit.timeWindow} />
                    </div>
                  </div>
                </div>
                <div className="shrink-0 self-start">
                  <PointRevealPill
                    key={`${displayedHabit.id}-${dateKey}`}
                    completed={previewHabit === null && challengeCompleted}
                    earnedDelta={
                      previewHabit === null && challengeCompleted
                        ? bonusDelta ?? RANDOM_CHALLENGE_BONUS_ELO
                        : null
                    }
                    tapSeq={previewHabit === null ? challengeTapSeq : 0}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSpinning}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onToggleChallenge}
                aria-pressed={challengeCompleted}
                data-testid="surprise-complete-btn"
                className={`flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap ${
                  challengeCompleted
                    ? 'bg-[var(--sage)] text-[var(--ink-on-accent)] hover:bg-[var(--sage-strong)]'
                    : 'calm-btn-primary'
                }`}
              >
                {challengeCompleted ? 'Done' : 'Mark done'}
              </button>
              {!challengeCompleted && (
                <button
                  type="button"
                  disabled={isSpinning}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleSpin}
                  data-testid="surprise-spin-btn"
                  aria-label="Spin a different surprise extra"
                  className="min-h-[42px] px-3.5 py-2 rounded-xl calm-btn-secondary disabled:opacity-50 text-[13px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Spin one
                </button>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isSpinning}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleSpin}
            data-testid="surprise-spin-btn"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl calm-btn-secondary disabled:opacity-50 text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Dices className="w-4 h-4 text-[var(--ink-secondary)]" />
            Spin one
          </button>
        )}
      </div>
    </section>
  );
});
