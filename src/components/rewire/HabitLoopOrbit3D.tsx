import { memo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { HABIT_LOOP_NODES, type HabitLoopNode } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

interface HabitLoopOrbit3DProps {
  reducedMotion: boolean;
}

const NODE_POSITIONS: Record<HabitLoopNode['id'], { style: React.CSSProperties; tilt: string }> = {
  cue: {
    style: { top: '-6px', left: '50%', transform: 'translate(-50%, 0) translateZ(26px)' },
    tilt: 'rotateX(16deg) rotateY(0deg)',
  },
  craving: {
    style: { top: '50%', right: '-14px', transform: 'translate(0, -50%) translateZ(26px)' },
    tilt: 'rotateX(4deg) rotateY(-16deg)',
  },
  response: {
    style: { bottom: '-6px', left: '50%', transform: 'translate(-50%, 0) translateZ(26px)' },
    tilt: 'rotateX(-14deg) rotateY(0deg)',
  },
  reward: {
    style: { top: '50%', left: '-14px', transform: 'translate(0, -50%) translateZ(26px)' },
    tilt: 'rotateX(4deg) rotateY(16deg)',
  },
};

export const HabitLoopOrbit3D = memo(function HabitLoopOrbit3D({
  reducedMotion,
}: HabitLoopOrbit3DProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = HABIT_LOOP_NODES[activeIdx];
  const posMeta = NODE_POSITIONS[current.id];

  const handleSelect = (idx: number) => {
    setActiveIdx(idx);
    rewireAudio.play('synapse');
  };

  return (
    <div className="space-y-4">
      {/* 3D Orbital Visualizer */}
      <div className="rewire-glass-strong rounded-2xl py-7 px-4 flex flex-col items-center">
        <div className="rewire-orbit-perspective">
          <div
            className="rewire-orbit-plane"
            style={{
              transform: reducedMotion ? undefined : posMeta.tilt,
            }}
          >
            {/* Spinning dashed energy ring with glowing spark */}
            <div className="rewire-orbit-track" aria-hidden="true">
              <span className="rewire-orbit-spark" />
            </div>

            {/* Inner glowing habit core */}
            <div
              className="absolute inset-[74px] rounded-full flex flex-col items-center justify-center text-center border border-white/15"
              style={{
                background: `radial-gradient(circle, ${current.color}33 0%, rgba(15,23,42,0.92) 72%)`,
                boxShadow: `0 0 36px ${current.color}44`,
                transform: 'translateZ(14px)',
              }}
            >
              <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-slate-300">
                STEP {current.step}
              </span>
              <span
                className="text-[15px] font-bold tracking-tight mt-0.5"
                style={{ color: current.color }}
              >
                {current.title}
              </span>
            </div>

            {/* 4 Interactive 3D Orbital Nodes */}
            {HABIT_LOOP_NODES.map((node, idx) => {
              const isSelected = idx === activeIdx;
              const { style } = NODE_POSITIONS[node.id];
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => handleSelect(idx)}
                  style={{
                    ...style,
                    borderColor: isSelected ? node.color : 'rgba(255,255,255,0.18)',
                    boxShadow: isSelected
                      ? `0 0 24px ${node.color}70, inset 0 0 12px ${node.color}35`
                      : '0 8px 20px rgba(0,0,0,0.45)',
                  }}
                  className={`absolute px-3.5 py-2 rounded-xl border text-[12px] font-bold tracking-tight transition-all duration-300 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900/95 text-white scale-110 z-20'
                      : 'bg-slate-900/75 text-slate-300 hover:text-white z-10'
                  }`}
                >
                  <span className="text-[10px] opacity-70 mr-1">{node.step}</span>
                  {node.title}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11.5px] text-slate-400 mt-5">
          Tap any node in the 3D loop to inspect how autopilot runs
        </p>
      </div>

      {/* Active Node Deep Breakdown */}
      <div
        key={current.id}
        className="rewire-glass rounded-2xl p-4 sm:p-5 space-y-3 rewire-stage-enter"
        style={{ borderColor: `${current.color}45` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p
              className="text-[11px] font-bold tracking-[0.16em] uppercase"
              style={{ color: current.color }}
            >
              Phase {current.step} of 4
            </p>
            <h3 className="text-[17px] font-bold text-white leading-tight mt-0.5">
              {current.title}: {current.subtitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => handleSelect((activeIdx + 1) % HABIT_LOOP_NODES.length)}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11.5px] font-semibold text-white shrink-0 cursor-pointer"
          >
            Next Node
          </button>
        </div>

        <p className="text-[13.5px] text-slate-200 leading-relaxed">{current.brainFact}</p>

        <div className="rounded-xl bg-slate-950/65 border border-white/10 p-3 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Real Life Example
          </p>
          <p className="text-[13px] text-slate-200">{current.example}</p>
        </div>

        <div
          className="rounded-xl p-3 flex items-start gap-2.5 border"
          style={{
            backgroundColor: `${current.color}14`,
            borderColor: `${current.color}40`,
          }}
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" style={{ color: current.color }} />
          <p className="text-[13px] font-medium text-white leading-snug">{current.breakMove}</p>
        </div>
      </div>
    </div>
  );
});
