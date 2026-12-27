import { memo, useState } from 'react';
import { ArrowRight, Check, Sparkles, Zap } from 'lucide-react';
import { REWIRE_FRICTION_MOVES, REWIRE_TARGET_LOOPS } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

interface NeuroplasticityBridge3DProps {
  totalRewired: number;
  initialLoop?: string;
  onCommitRewire: (loopName: string, frictionMove: string) => void;
  onGoToFocus: () => void;
}

export const NeuroplasticityBridge3D = memo(function NeuroplasticityBridge3D({
  totalRewired,
  initialLoop = '',
  onCommitRewire,
  onGoToFocus,
}: NeuroplasticityBridge3DProps) {
  const [synapseReps, setSynapseReps] = useState(Math.min(5, Math.max(1, totalRewired)));
  const [selectedLoop, setSelectedLoop] = useState<string>(initialLoop || REWIRE_TARGET_LOOPS[0]);
  const [selectedMove, setSelectedMove] = useState<string>(REWIRE_FRICTION_MOVES[0]);
  const [committed, setCommitted] = useState(false);
  const [shockwaveKey, setShockwaveKey] = useState(0);

  const progressRatio = Math.min(1, synapseReps / 5);
  const oldStroke = Math.max(1.5, 8 - progressRatio * 6);
  const oldOpacity = Math.max(0.18, 0.9 - progressRatio * 0.68);
  const newStroke = 2 + progressRatio * 6.5;

  const handleFireSynapse = () => {
    rewireAudio.play('synapse');
    setSynapseReps((prev) => Math.min(5, prev + 1));
    setShockwaveKey((k) => k + 1);
  };

  const handleLockBlueprint = () => {
    rewireAudio.play('lock');
    setShockwaveKey((k) => k + 1);
    setSynapseReps(5);
    setCommitted(true);
    onCommitRewire(selectedLoop, selectedMove);
  };

  return (
    <div className="space-y-4">
      {/* Dual Neural Highway 3D Visualization */}
      <div className="rewire-glass-strong rounded-2xl p-4 sm:p-5 space-y-4 relative overflow-hidden">
        {shockwaveKey > 0 && (
          <span
            key={shockwaveKey}
            aria-hidden="true"
            className="rewire-shockwave w-28 h-28 top-1/2 left-1/2 -ml-14 -mt-14"
          />
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-amber-300">
              Hebb&apos;s Law of Neuroplasticity
            </p>
            <h3 className="text-[16px] font-bold text-white mt-0.5">
              Neurons that fire together, wire together
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[11.5px] font-semibold">
            Strength {Math.round(progressRatio * 100)}%
          </span>
        </div>

        {/* SVG Dual Pathway Highway */}
        <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3">
          <svg viewBox="0 0 360 128" className="w-full h-[126px] block" aria-hidden="true">
            <defs>
              <linearGradient id="rewireOldRoad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#fb7185" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
              <linearGradient id="rewireNewRoad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="55%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#fbbf24" />
              </linearGradient>
            </defs>

            {/* Old Bad Habit Highway (fades and thins as you starve it) */}
            <path
              d="M 24 64 C 110 22, 230 22, 336 32"
              fill="none"
              stroke="url(#rewireOldRoad)"
              strokeWidth={oldStroke}
              strokeOpacity={oldOpacity}
              strokeLinecap="round"
              style={{ transition: 'all 500ms ease' }}
            />
            <text x="128" y="18" fill="#fda4af" fontSize="10" fontWeight="700" opacity={oldOpacity}>
              OLD LOOP (WEAKENING)
            </text>

            {/* New Identity Highway (thickens and sparks as you fire it) */}
            <path
              d="M 24 64 C 110 108, 230 108, 336 96"
              fill="none"
              stroke="url(#rewireNewRoad)"
              strokeWidth={newStroke}
              strokeLinecap="round"
              style={{ transition: 'all 500ms ease' }}
            />
            <path
              d="M 24 64 C 110 108, 230 108, 336 96"
              fill="none"
              stroke="#ffffff"
              strokeWidth={Math.max(1.5, newStroke * 0.35)}
              strokeLinecap="round"
              className="rewire-synapse-flow"
            />
            <text x="112" y="121" fill="#67e8f9" fontSize="10" fontWeight="700">
              NEW IDENTITY WIRE (GROWING)
            </text>

            {/* Origin Trigger Node */}
            <circle cx="24" cy="64" r="9" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
            <circle cx="24" cy="64" r="4" fill="#38bdf8" />

            {/* Old Destination */}
            <circle cx="336" cy="32" r="7" fill="#0f172a" stroke="#fb7185" strokeWidth="2" opacity={oldOpacity} />

            {/* New Destination */}
            <circle cx="336" cy="96" r="10" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
            <circle cx="336" cy="96" r="4.5" fill="#fbbf24" />
          </svg>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[12.5px] text-slate-300 leading-snug max-w-md">
            Every time you resist autopilot and take a better action, your brain physically trims the old road and coats the new wire in myelin.
          </p>
          <button
            type="button"
            onClick={handleFireSynapse}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-[12.5px] font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300 fill-current" />
            Fire New Synapse ({synapseReps}/5)
          </button>
        </div>
      </div>

      {/* Personal Rewire Blueprint Lock-In */}
      {committed ? (
        <div className="rewire-glass-strong rounded-2xl p-5 border-emerald-400/45 space-y-4 rewire-stage-enter">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="space-y-1">
              <p className="text-[16px] font-bold text-white">Rewire Blueprint Locked In</p>
              <p className="text-[13px] text-slate-300 leading-relaxed">
                Loop targeted: <strong className="text-white">{selectedLoop}</strong>. Next move:{' '}
                <strong className="text-emerald-300">{selectedMove}</strong>.
              </p>
              <p className="text-[12px] text-amber-300 font-medium">
                Logged to your EloHabit record with instant XP and Coins.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                rewireAudio.play('chapter');
                onGoToFocus();
              }}
              className="flex-1 min-h-[44px] px-4 rounded-xl rewire-cta-primary text-[13.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Channel Into Focus Mode
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                rewireAudio.play('tick');
                setCommitted(false);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-[13px] font-semibold cursor-pointer"
            >
              Rewire Another Loop
            </button>
          </div>
        </div>
      ) : (
        <div className="rewire-glass rounded-2xl p-4 sm:p-5 space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300">
              Lock In Your Rewire
            </p>
            <h3 className="text-[15.5px] font-bold text-white mt-0.5">
              1. Which bad habit loop are you breaking right now?
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {REWIRE_TARGET_LOOPS.map((loop) => {
              const active = selectedLoop === loop;
              return (
                <button
                  key={loop}
                  type="button"
                  onClick={() => {
                    rewireAudio.play('tick');
                    setSelectedLoop(loop);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-100 shadow-sm shadow-amber-500/20'
                      : 'bg-slate-950/60 border-white/12 text-slate-300 hover:text-white'
                  }`}
                >
                  {loop}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <p className="text-[13.5px] font-semibold text-white">
              2. Pick 1 Atomic Friction Move to execute right now:
            </p>
            <div className="space-y-2">
              {REWIRE_FRICTION_MOVES.map((move) => {
                const active = selectedMove === move;
                return (
                  <button
                    key={move}
                    type="button"
                    onClick={() => {
                      rewireAudio.play('tick');
                      setSelectedMove(move);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-[13px] font-medium flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/18 border-emerald-400/55 text-white'
                        : 'bg-slate-950/55 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <span>{move}</span>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                        active
                          ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                          : 'border-white/25'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLockBlueprint}
            className="w-full min-h-[48px] px-5 rounded-xl rewire-cta-primary text-[14.5px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Lock In My Rewire Blueprint
          </button>
        </div>
      )}
    </div>
  );
});
