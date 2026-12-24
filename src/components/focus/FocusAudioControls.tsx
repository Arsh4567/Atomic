import { memo } from 'react';
import { Headphones } from 'lucide-react';
import { getBetaIntensityMeta } from '../../services/focusAudio';
import type { FocusAudioIntensity, FocusSoundPreset } from '../../types';

interface FocusAudioControlsProps {
  preset: FocusSoundPreset;
  volume: number;
  intensity: FocusAudioIntensity;
  onChangePreset: (preset: FocusSoundPreset) => void;
  onChangeVolume: (vol: number) => void;
  onChangeIntensity: (intensity: FocusAudioIntensity) => void;
  compact?: boolean;
}

const SOUND_OPTIONS: readonly { id: FocusSoundPreset; label: string }[] = [
  { id: 'none', label: 'Off' },
  { id: 'brown', label: 'Brown' },
  { id: 'pink', label: 'Pink' },
  { id: 'beta_pulse', label: 'Beta AM' },
  { id: 'gamma_40hz', label: '40 Hz' },
] as const;

export const FocusAudioControls = memo(function FocusAudioControls({
  preset,
  volume,
  intensity,
  onChangePreset,
  onChangeVolume,
  onChangeIntensity,
  compact = false,
}: FocusAudioControlsProps) {
  return (
    <div className="space-y-2.5 w-full" data-testid="focus-audio-controls">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-[var(--ink-secondary)]">Focus audio (offline synth)</span>
        {preset !== 'none' && (
          <span className="num text-[var(--ink-muted)]">{Math.round(volume * 100)}%</span>
        )}
      </div>

      <div
        className="grid grid-cols-5 gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--inset-well)]"
        role="radiogroup"
        aria-label="Focus soundscape"
      >
        {SOUND_OPTIONS.map((opt) => {
          const active = preset === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChangePreset(opt.id)}
              data-testid={`sound-preset-${opt.id}`}
              className={`min-h-[38px] px-1 rounded-lg text-[11px] sm:text-[12px] font-medium cursor-pointer transition-colors truncate ${
                active
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {preset !== 'none' && (
        <div className="flex items-center gap-3 px-0.5">
          <label htmlFor="focus-audio-vol" className="text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
            Level
          </label>
          <input
            id="focus-audio-vol"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="flex-1 accent-[var(--sage)]"
          />
        </div>
      )}

      {preset === 'beta_pulse' && !compact && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(['low', 'medium', 'adhd_boost'] as const).map((level) => {
              const active = intensity === level;
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeIntensity(level)}
                  className={`min-h-[36px] px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--sage-border)] bg-[var(--sage-soft)] text-[var(--sage)]'
                      : 'border-[var(--border)] bg-[var(--inset-well)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {level === 'adhd_boost' ? 'ADHD Boost' : level === 'medium' ? 'Medium' : 'Low'}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
            {getBetaIntensityMeta(intensity).label} amplitude-modulated pad · Focus audio aid, not medical treatment.
          </p>
        </div>
      )}

      {preset === 'gamma_40hz' && (
        <p className="text-[11px] text-[var(--ink-secondary)] flex items-center gap-1.5">
          <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Use stereo headphones for the 40 Hz binaural beat effect. Focus aid only.</span>
        </p>
      )}
    </div>
  );
});
