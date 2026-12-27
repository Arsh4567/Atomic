import { memo, useState } from 'react';
import { CheckCircle2, RotateCw } from 'lucide-react';
import { ATOMIC_INVERTED_LAWS } from '../../data/rewireContent';
import { rewireAudio } from '../../services/rewireAudio';

export const AtomicLawsDeck3D = memo(function AtomicLawsDeck3D() {
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [everOpened, setEverOpened] = useState<Record<string, boolean>>({});

  const masteredCount = Object.keys(everOpened).length;
  const allMastered = masteredCount === ATOMIC_INVERTED_LAWS.length;

  const handleToggleFlip = (id: string) => {
    const wasOpened = Boolean(everOpened[id]);
    const nextOpenedCount = wasOpened ? masteredCount : masteredCount + 1;

    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    if (!wasOpened) {
      setEverOpened((prev) => ({ ...prev, [id]: true }));
    }

    if (!wasOpened && nextOpenedCount === ATOMIC_INVERTED_LAWS.length) {
      rewireAudio.play('lock');
    } else {
      rewireAudio.play('flip');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-[12.5px] text-slate-300">
          Tap each 3D card to flip it and reveal the exact Atomic Habits counter-move.
        </p>
        <span
          className={`px-3 py-1 rounded-full text-[11.5px] font-bold border inline-flex items-center gap-1.5 transition-all ${
            allMastered
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-white/5 border-white/15 text-slate-300'
          }`}
        >
          {allMastered && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
          {masteredCount}/4 Laws Unlocked
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {ATOMIC_INVERTED_LAWS.map((law) => {
          const isFlipped = Boolean(flippedIds[law.id]);
          const seen = Boolean(everOpened[law.id]);

          return (
            <button
              key={law.id}
              type="button"
              onClick={() => handleToggleFlip(law.id)}
              aria-pressed={isFlipped}
              className="rewire-flip-perspective text-left w-full focus:outline-none cursor-pointer group"
            >
              <div className={`rewire-flip-inner ${isFlipped ? 'is-flipped' : ''}`}>
                {/* FRONT FACE */}
                <div
                  className="rewire-flip-face rewire-glass-strong rewire-sheen p-5 flex flex-col justify-between"
                  style={{
                    borderColor: seen ? `${law.accent}66` : 'rgba(255,255,255,0.14)',
                    boxShadow: `0 18px 40px -18px ${law.glow}`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold tracking-[0.14em] uppercase border"
                      style={{
                        color: law.accent,
                        borderColor: `${law.accent}55`,
                        backgroundColor: `${law.accent}18`,
                      }}
                    >
                      {law.lawNumber} · {law.stage}
                    </span>
                    <RotateCw className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" />
                  </div>

                  <div className="my-3">
                    <h3 className="text-[20px] font-bold tracking-tight text-white leading-tight">
                      {law.rule}
                    </h3>
                    <p className="text-[13px] text-slate-300 mt-1.5 leading-snug">{law.tagline}</p>
                  </div>

                  <div className="flex items-center justify-between text-[11.5px] font-semibold">
                    <span style={{ color: law.accent }}>Tap to flip in 3D</span>
                    {seen && <span className="text-emerald-300">Revealed</span>}
                  </div>
                </div>

                {/* BACK FACE */}
                <div
                  className="rewire-flip-face rewire-flip-back p-4 sm:p-5 flex flex-col justify-between"
                  style={{
                    background: `linear-gradient(150deg, rgba(15,23,42,0.96) 0%, rgba(7,11,24,0.98) 100%)`,
                    border: `1px solid ${law.accent}75`,
                    boxShadow: `0 18px 42px -16px ${law.glow}`,
                  }}
                >
                  <div className="space-y-2">
                    <p
                      className="text-[10.5px] font-bold uppercase tracking-[0.16em]"
                      style={{ color: law.accent }}
                    >
                      Why It Works
                    </p>
                    <p className="text-[12.5px] text-slate-200 leading-relaxed">{law.science}</p>
                  </div>

                  <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 mt-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Do This Today
                    </p>
                    <p className="text-[12px] text-white mt-0.5 leading-snug">{law.studentPlay}</p>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});
