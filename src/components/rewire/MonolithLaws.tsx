import { memo, useRef, useState } from 'react';
import { MONOLITH_LAWS } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

export const MonolithLaws = memo(function MonolithLaws() {
  const [index, setIndex] = useState(0);
  const swipeStartX = useRef<number | null>(null);
  const law = MONOLITH_LAWS[index];

  const goTo = (next: number) => {
    const wrapped = (next + MONOLITH_LAWS.length) % MONOLITH_LAWS.length;
    setIndex(wrapped);
    rewireAudio.play('synapse');
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (swipeStartX.current === null) return;
    const dx = e.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(dx) > 42) {
      goTo(dx < 0 ? index + 1 : index - 1);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="w-full max-w-lg mx-auto flex flex-col items-center text-center gap-8 py-2"
    >
      {/* Roman Numeral Selector Strip */}
      <div className="flex items-center gap-4">
        {MONOLITH_LAWS.map((item, i) => {
          const active = i === index;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(i)}
              className={`min-w-[36px] py-1.5 rewire-mono text-[11px] border-b transition-all duration-300 cursor-pointer ${
                active
                  ? 'border-[#e6c28b] text-[#f5f3ee]'
                  : 'border-transparent text-[#f5f3ee]/35 hover:text-[#f5f3ee]/70'
              }`}
            >
              {item.roman}
            </button>
          );
        })}
      </div>

      {/* Monumental Masked Editorial Law */}
      <div key={law.id} className="space-y-4 min-h-[175px] flex flex-col justify-center">
        <span className="rewire-mask">
          <span className="rewire-rise rewire-mono text-[10.5px] text-[#e6c28b]">
            LAW {law.roman} · {law.target}
          </span>
        </span>

        <h2 className="rewire-mask">
          <span className="rewire-rise rewire-rise-d1 rewire-serif italic text-[42px] sm:text-[56px] text-[#f5f3ee] leading-[1.02]">
            {law.title}
          </span>
        </h2>

        <p className="rewire-fade text-[15px] sm:text-[16.5px] text-[#f5f3ee]/75 leading-relaxed max-w-md mx-auto">
          {law.action}
        </p>
      </div>

      {/* Subtle Tap / Swipe Next */}
      <button
        type="button"
        onClick={() => goTo(index + 1)}
        className="rewire-mono text-[10px] text-[#f5f3ee]/50 hover:text-[#f5f3ee] transition-colors cursor-pointer px-4 py-2"
      >
        TAP OR SWIPE FOR NEXT LAW ({index + 1} / 4)
      </button>
    </div>
  );
});
