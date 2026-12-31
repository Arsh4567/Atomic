import { memo, useMemo } from 'react';
import { formatDateKey } from '../engine/eloEngine';
import type { QuitControls } from '../hooks/useQuitPlan';
import { pickDayOneVoice, pickLetterFromPast } from '../services/manifestation';
import type { QuitTargetId, SlipAutopsyPatch, UrgeLogEntry, VoiceNoteMeta } from '../types';
import { PastSelfCard } from './manifestation/PastSelfCard';
import { NeuroscienceLab } from './neuron/NeuroscienceLab';
import { RoadmapView } from './quit/RoadmapView';

interface UrgeSosViewProps {
  quit: QuitControls;
  logs: UrgeLogEntry[];
  voiceNotes?: VoiceNoteMeta[];
  userId?: string | null;
  todayDate?: string;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onPractice: () => void;
  onNewPlan: (target: QuitTargetId | null) => void;
  onGoToFocus: () => void;
  onOpenAssistant: () => void;
  onOpenManifestation?: () => void;
  onExit?: () => void;
  onOpenInterceptor?: () => void;
  onStartWave: () => void;
  slipAutopsyPatches?: SlipAutopsyPatch[];
  onSaveAutopsy?: (patch: SlipAutopsyPatch) => void;
  onTogglePatchCheckpoint?: (patchId: string, dateKey: string, held: boolean) => void;
}

/**
 * `/neuron` — the complete quit-any-habit HQ.
 * Combines the interactive 90-day night-lamp quit road (shifted from /roadmap),
 * "Me on day one" voice & "Letter from the past" from /manifestation, and the
 * evidence-based NeuroscienceLab protocols.
 */
export const UrgeSosView = memo(function UrgeSosView({
  quit,
  logs,
  voiceNotes = [],
  userId = null,
  todayDate,
  initialTrigger = '',
  onLogUrge,
  onPractice,
  onNewPlan,
  onGoToFocus,
  onOpenAssistant,
  onOpenManifestation,
  onStartWave,
  slipAutopsyPatches = [],
  onSaveAutopsy,
  onTogglePatchCheckpoint,
}: UrgeSosViewProps) {
  const dayOneVoice = useMemo(() => pickDayOneVoice(voiceNotes), [voiceNotes]);
  const letterFromPast = useMemo(() => pickLetterFromPast(voiceNotes), [voiceNotes]);

  const activeDate = todayDate ?? formatDateKey();
  const wonToday = useMemo(() => {
    return logs.filter((l) => {
      const dt = new Date(l.timestamp);
      const localDay = Number.isNaN(dt.getTime()) ? l.timestamp.slice(0, 10) : formatDateKey(dt);
      return localDay === activeDate && (l.outcome === 'surfed' || l.outcome === 'redirected');
    }).length;
  }, [logs, activeDate]);

  return (
    <div className="space-y-8 animate-panel-in pb-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--amber)]">
            Quit any habit
          </p>
          <h1 className="text-[32px] sm:text-[38px] font-bold tracking-[-0.036em] leading-[1.05] text-[var(--ink)]">
            Neuron <span className="type-accent-amber">Rewire</span>
          </h1>
        </div>
        {wonToday > 0 && (
          <p className="num px-3 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[13px] font-semibold text-[var(--sage-strong)] shrink-0">
            {wonToday} {wonToday === 1 ? 'craving' : 'cravings'} beaten today
          </p>
        )}
      </header>

      {/* Shifted interactive 90-day night-lamp quit road */}
      <RoadmapView
        quit={quit}
        today={activeDate}
        onUrge={onStartWave}
        onPractice={onPractice}
        onNewPlan={onNewPlan}
        onGoToFocus={onGoToFocus}
        onOpenAssistant={onOpenAssistant}
        slipAutopsyPatches={slipAutopsyPatches}
        onSaveAutopsy={onSaveAutopsy}
        onTogglePatchCheckpoint={onTogglePatchCheckpoint}
      />

      {/* Connected Day-1 voice & Letter from the past */}
      <PastSelfCard
        dayOneVoice={dayOneVoice}
        letter={letterFromPast}
        userId={userId}
        onOpenManifestation={onOpenManifestation}
      />

      {/* Interactive neuroscience methods & techniques (replaces 26s video) */}
      <NeuroscienceLab
        quit={quit}
        initialTrigger={initialTrigger}
        slipAutopsyPatches={slipAutopsyPatches}
        onLogUrge={onLogUrge}
        onGoToFocus={onGoToFocus}
      />
    </div>
  );
});
