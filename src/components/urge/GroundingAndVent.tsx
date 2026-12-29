import { memo, useEffect, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';

interface GroundingAndVentProps {
  totalSeconds: number;
  onComplete: () => void;
}

const GROUNDING_333_ITEMS = [
  { key: 'see', title: '3 things you see', detail: 'Spot three calm objects or textures in the room.' },
  { key: 'hear', title: '3 sounds you hear', detail: 'Listen for distant hums, birds, or your own breath.' },
  { key: 'move', title: '3 body parts you move', detail: 'Unclench jaw, drop shoulders, wiggle your toes.' },
] as const;

export const GroundingAndVent = memo(function GroundingAndVent({
  totalSeconds,
  onComplete,
}: GroundingAndVentProps) {
  const [tab, setTab] = useState<'ground' | 'vent'>('ground');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [ventText, setVentText] = useState('');
  const [clearedNotice, setClearedNotice] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.max(15, totalSeconds));
  const completedRef = useRef(false);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setSecondsLeft(Math.max(15, totalSeconds));
    completedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [totalSeconds]);

  useEffect(() => {
    if (secondsLeft === 0 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [onComplete, secondsLeft]);

  const checkedCount = GROUNDING_333_ITEMS.filter((i) => checked[i.key]).length;
  useEffect(() => {
    if (checkedCount === 3 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [checkedCount, onComplete]);

  const handleReleaseVent = () => {
    setVentText('');
    setClearedNotice(true);
    if (!completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
    if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    clearTimerRef.current = window.setTimeout(() => {
      setClearedNotice(false);
      clearTimerRef.current = null;
    }, 3000);
  };

  return (
    <div className="space-y-4" data-testid="grounding-333">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--inset-well)] p-1">
          <button
            type="button"
            aria-pressed={tab === 'ground'}
            onClick={() => setTab('ground')}
            className={`min-h-[38px] px-3 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
              tab === 'ground'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            3-3-3 Grounding
          </button>
          <button
            type="button"
            aria-pressed={tab === 'vent'}
            onClick={() => setTab('vent')}
            className={`min-h-[38px] px-3 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
              tab === 'vent'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Quick Vent Pad
          </button>
        </div>
        <span className="num text-[12px] text-[var(--ink-secondary)]">{secondsLeft}s</span>
      </div>

      {tab === 'ground' ? (
        <ul className="space-y-2">
          {GROUNDING_333_ITEMS.map((item) => {
            const done = Boolean(checked[item.key]);
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={() => setChecked((cur) => ({ ...cur, [item.key]: !cur[item.key] }))}
                  className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                    done
                      ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      done
                        ? 'bg-[var(--sage-strong)] border-[var(--sage)] text-[var(--ink-on-accent)]'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" strokeWidth={2.6} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[var(--ink)]">
                      {item.title}
                    </span>
                    <span className="block text-[12px] text-[var(--ink-secondary)] leading-snug">
                      {item.detail}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-3">
          <textarea
            value={ventText}
            onChange={(e) => setVentText(e.target.value)}
            rows={4}
            aria-label="Private vent pad"
            placeholder="Unload whatever feels heavy right now. This stays only in memory and wipes clean when you release it."
            className="calm-input w-full p-3.5 rounded-xl text-[14px] resize-none"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-[var(--ink-muted)]">
              {clearedNotice ? 'Wiped cleanly — nothing saved.' : 'Never stored or sent anywhere.'}
            </span>
            <button
              type="button"
              onClick={handleReleaseVent}
              className="calm-btn-secondary min-h-[42px] px-3.5 rounded-xl text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Release &amp; wipe
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
