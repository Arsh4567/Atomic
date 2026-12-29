import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CountUp } from '../ui/CountUp';

const DAYS = 14;
const SLIP = 11;

/** Fourteen days with one slip in them, counted in two ways. */
export function SlipCompare() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`slip-compare ${on ? 'is-on' : ''}`}>
      <div className="slip-days" role="img" aria-label="Fourteen days: thirteen clean and one slip">
        {Array.from({ length: DAYS }, (_, i) => (
          <span key={i} className={i === SLIP ? 'is-slip' : ''} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-6 max-w-xl">
        <div className="flex flex-col-reverse justify-end">
          <dt className="text-[15px] text-white/85 mt-3">A streak counter says</dt>
          <dd className="sky-number text-[72px] sm:text-[104px] text-white/70">
            <CountUp value={on ? DAYS - SLIP - 1 : 0} durationMs={1400} />
          </dd>
        </div>
        <div className="flex flex-col-reverse justify-end">
          <dt className="text-[15px] text-white mt-3">Your road says</dt>
          <dd className="sky-number text-[72px] sm:text-[104px] text-[#ffd68a]">
            <CountUp value={on ? DAYS - 1 : 0} durationMs={1400} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
