import { memo, useEffect, useState } from 'react';

interface IntentionTypingProps {
  totalSeconds: number;
  targetApp: string;
  onNoteChange: (note: string) => void;
  onComplete: () => void;
}

const GROUNDING_PHRASE = 'I choose my attention on purpose';

export const IntentionTyping = memo(function IntentionTyping({
  totalSeconds,
  targetApp,
  onNoteChange,
  onComplete,
}: IntentionTypingProps) {
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('5');
  const [typedPhrase, setTypedPhrase] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(Math.max(10, totalSeconds));
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    setSecondsLeft(Math.max(10, totalSeconds));
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [totalSeconds]);

  const phraseMatches =
    typedPhrase.trim().toLowerCase() === GROUNDING_PHRASE.toLowerCase();
  const hasIntention = reason.trim().length >= 8;

  useEffect(() => {
    const combined = reason.trim()
      ? `${reason.trim()} (${minutes} min)`
      : '';
    onNoteChange(combined);
  }, [minutes, onNoteChange, reason]);

  useEffect(() => {
    if (!unlocked && (secondsLeft === 0 || (phraseMatches && hasIntention))) {
      setUnlocked(true);
      onComplete();
    }
  }, [hasIntention, onComplete, phraseMatches, secondsLeft, unlocked]);

  return (
    <div className="space-y-4 text-left" data-testid="intention-typing">
      <div className="space-y-1.5">
        <label
          htmlFor="urge-reason-input"
          className="block text-[13px] font-medium text-[var(--ink)]"
        >
          Why are you opening {targetApp}, and for how many minutes?
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="urge-reason-input"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., reply to Sam's message"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--sage)]"
          />
          <select
            aria-label="Intended minutes"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] text-[14px] text-[var(--ink)] num focus:outline-none focus:border-[var(--sage)]"
          >
            <option value="2">2 min</option>
            <option value="5">5 min</option>
            <option value="10">10 min</option>
            <option value="15">15 min</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="urge-phrase-input"
          className="block text-[12px] text-[var(--ink-secondary)]"
        >
          To break thumb autopilot, type:{' '}
          <span className="font-semibold text-[var(--ink)] select-none">{GROUNDING_PHRASE}</span>
        </label>
        <input
          id="urge-phrase-input"
          type="text"
          value={typedPhrase}
          onChange={(e) => setTypedPhrase(e.target.value)}
          placeholder="Type the phrase above…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--inset-well)] text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--sage)]"
        />
      </div>

      <p className="text-[12px] text-[var(--ink-secondary)] num">
        {unlocked
          ? 'Pause complete — ready to choose consciously.'
          : `Pause timer: ${secondsLeft}s remaining · Or complete both fields above`}
      </p>
    </div>
  );
});
