import { memo, useState } from 'react';
import { LOOP_STAGES } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

export const MercuryLoopDial = memo(function MercuryLoopDial() {
  const [index, setIndex] = useState(0);
  const active = LOOP_STAGES[index];

  const select = (next: number) => {
    setIndex(next);
    rewireAudio.play('tick');
  };

  const rotation = index * 90;

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center gap-7">
      {/* Sculptural Hairline Mercury Dial */}
      <div className="relative w-56 h-56 flex items-center justify-center">
        {/* Outer static hairline */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full border border-[#f5f3ee]/14"
        />

        {/* Rotating luminous mercury arc */}
        <div
          aria-hidden="true"
          className="absolute inset-3 rounded-full transition-transform duration-700"
          style={{
            transform: `rotate(${rotation}deg)`,
            transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
            border: '1px solid rgba(245, 243, 238, 0.08)',
            borderTopColor: 'rgba(245, 243, 238, 0.85)',
            boxShadow: '0 -6px 24px -8px rgba(199, 210, 224, 0.45)',
          }}
        />

        {/* Center Monolith Readout */}
        <button
          type="button"
          onClick={() => select((index + 1) % LOOP_STAGES.length)}
          className="relative z-10 w-28 h-28 rounded-full flex flex-col items-center justify-center text-center cursor-pointer transition-transform active:scale-95"
        >
          <span className="rewire-mono text-[10px] text-[#f5f3ee]/45">{active.index} / 04</span>
          <span
            key={active.id}
            className="rewire-serif italic text-[30px] text-[#f5f3ee] leading-none mt-1 rewire-fade"
          >
            {active.word}
          </span>
        </button>

        {/* 4 Cardinal Precision Nodes */}
        {LOOP_STAGES.map((stage, i) => {
          const isCurrent = i === index;
          const coords = [
            'top-0 left-1/2 -translate-x-1/2 -translate-y-1/2',
            'right-0 top-1/2 translate-x-1/2 -translate-y-1/2',
            'bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2',
            'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2',
          ][i];

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => select(i)}
              className={`absolute ${coords} px-2.5 py-1 rounded-full rewire-mono text-[9.5px] transition-all duration-300 cursor-pointer ${
                isCurrent
                  ? 'bg-[#f5f3ee] text-[#050507] font-bold scale-105'
                  : 'bg-[#050507]/85 text-[#f5f3ee]/55 border border-[#f5f3ee]/16 hover:text-[#f5f3ee]'
              }`}
            >
              {stage.index}
            </button>
          );
        })}
      </div>

      {/* Ultra-Minimal 2-Line Editorial Insight */}
      <div key={active.id} className="text-center space-y-2.5 max-w-sm rewire-fade">
        <p className="text-[16px] sm:text-[18px] text-[#f5f3ee] font-normal tracking-tight">
          {active.truth}
        </p>
        <div className="rewire-hairline w-20 mx-auto" />
        <p className="text-[13.5px] text-[#e6c28b] tracking-wide">{active.counter}</p>
      </div>
    </div>
  );
});
