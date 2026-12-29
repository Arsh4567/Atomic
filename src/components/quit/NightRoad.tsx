import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Lock } from 'lucide-react';
import { QUIT_STAGES } from '../../data/quitRoadmap';
import type { QuitStepView } from '../../engine/quitEngine';
import { SKY_STOPS, toCss } from '../sky/skyPalette';

interface NightRoadProps {
  steps: QuitStepView[];
  /** The step to do now, if there is one */
  currentId: string | null;
  onOpen?: (step: QuitStepView) => void;
}

const STRIP = 84;
const nodeX = (i: number) => STRIP / 2 + Math.sin(i * 1.15 + 0.4) * 17;
const strip = `linear-gradient(to bottom, ${SKY_STOPS.map((s, i) => {
  const c = s.at < 0.5 ? s.mid : s.at < 0.8 ? s.horizon : s.mid;
  return `${toCss(c)} ${[0, 26, 52, 74, 100][i]}%`;
}).join(', ')})`;

/** All 24 steps on one winding road that runs through the night into the morning. */
export const NightRoad = memo(function NightRoad({ steps, currentId, onOpen }: NightRoadProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [points, setPoints] = useState<number[]>([]);

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const box = list.getBoundingClientRect();
    const next = Array.from(list.querySelectorAll<HTMLElement>('[data-node]')).map((n) => {
      const r = n.getBoundingClientRect();
      return Math.round(r.top - box.top + r.height / 2);
    });
    setPoints((prev) => (prev.length === next.length && prev.every((p, i) => p === next[i]) ? prev : next));
  }, []);

  useLayoutEffect(() => {
    measure();
    const list = listRef.current;
    if (!list) return;
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [measure]);

  const lastReached = steps.reduce((acc, s, i) => (s.status === 'done' ? i : acc), -1);
  const height = points.length > 0 ? points[points.length - 1] + 60 : 0;
  const segments = useMemo(
    () =>
      points.slice(1).map((y1, i) => {
        const y0 = points[i];
        const bend = (y1 - y0) * 0.45;
        return `M${nodeX(i)} ${y0}C${nodeX(i)} ${y0 + bend} ${nodeX(i + 1)} ${y1 - bend} ${nodeX(i + 1)} ${y1}`;
      }),
    [points]
  );

  const order = useMemo(() => new Map(steps.map((s, i) => [s.id, i])), [steps]);
  return (
    <div ref={listRef} className="relative">
      <div aria-hidden="true" className="night-strip" style={{ width: STRIP, background: strip }} />
      <svg aria-hidden="true" width={STRIP} height={height} className="absolute left-0 top-0 pointer-events-none">
        {segments.map((d, i) => (
          <path key={d} d={d} className="road-base" />
        ))}
        {segments.map((d, i) =>
          i < lastReached ? <path key={`lit-${d}`} d={d} pathLength={1} className="road-lit" style={{ '--i': i } as CSSProperties} /> : null
        )}
      </svg>

      {QUIT_STAGES.map((stage) => (
        <section key={stage.id} aria-labelledby={`stage-${stage.id}`} className="pt-7 first:pt-5 last:pb-6">
          <div className="pl-[104px] pr-1 pb-2">
            <h3 id={`stage-${stage.id}`} className="text-[21px] font-semibold text-[var(--ink)]">
              {stage.name}
            </h3>
            <p className="text-[13.5px] text-[var(--ink-secondary)]">
              <span className="font-semibold">{stage.span}.</span> {stage.text}
            </p>
          </div>
          <ol>
            {steps
              .filter((s) => s.stage === stage.id)
              .map((step) => {
                const index = order.get(step.id) ?? 0;
                const isCurrent = step.id === currentId;
                const Tag = onOpen ? 'button' : 'div';
                return (
                  <li key={step.id}>
                    <Tag
                      {...(onOpen ? { type: 'button' as const, onClick: () => onOpen(step), 'data-testid': `step-${step.id}` } : {})}
                      className={`road-row group ${onOpen ? 'cursor-pointer' : ''}`}
                    >
                      <span
                        data-node
                        className={`road-node is-${step.status} ${isCurrent ? 'is-current' : ''}`}
                        style={{ left: nodeX(index) }}
                      >
                        {step.status === 'done' ? (
                          <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />
                        ) : step.status === 'locked' ? (
                          <Lock className="w-3 h-3" aria-hidden="true" />
                        ) : null}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block text-[16px] leading-snug ${
                            step.status === 'locked' ? 'text-[var(--ink-secondary)]' : 'font-semibold text-[var(--ink)]'
                          }`}
                        >
                          {step.title}
                          {step.status === 'done' && <span className="sr-only"> (done)</span>}
                        </span>
                        <span className="block text-[13px] text-[var(--ink-muted)]">
                          {isCurrent
                            ? `Your next step · ${step.minutes} min`
                            : step.status === 'locked'
                              ? `Opens on clean day ${step.day}`
                              : step.status === 'done'
                                ? step.record?.note
                                  ? 'Done, with your note'
                                  : 'Done'
                                : `Open · ${step.minutes} min`}
                        </span>
                      </span>
                    </Tag>
                  </li>
                );
              })}
          </ol>
        </section>
      ))}
    </div>
  );
});
