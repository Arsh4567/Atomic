import { memo, useCallback, useState } from 'react';
import {
  ArrowRight,
  Brain,
  Check,
  Eye,
  Hand,
  Scale,
  Sparkles,
  Wind,
} from 'lucide-react';
import { REWIRE_LOOPS } from '../../data/rewireContent';
import type { QuitControls } from '../../hooks/useQuitPlan';
import type { UrgeLogEntry } from '../../types';
import { isHapticsEnabled, setHapticsEnabled } from '../../utils/haptics';
import { GroundingAndVent } from '../urge/GroundingAndVent';
import { PanoramicVisionReset } from '../urge/PanoramicVisionReset';
import { PhysiologicalSighPacer } from '../urge/PhysiologicalSighPacer';

type ProtocolId = 'sigh' | 'vision' | 'ground' | 'if_then' | 'tape';

interface NeuroscienceLabProps {
  quit: QuitControls;
  initialTrigger?: string;
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
}

const PROTOCOLS: Array<{
  id: ProtocolId;
  label: string;
  duration: string;
  icon: typeof Wind;
  mechanism: string;
  source: string;
}> = [
  {
    id: 'sigh',
    label: 'Physiological sigh',
    duration: '30–60s',
    icon: Wind,
    mechanism:
      'Two nasal inhales reopen collapsed alveoli, then a long exhale offloads CO₂ and activates the vagus nerve to drop heart rate in real time.',
    source: 'Autonomic down-regulation',
  },
  {
    id: 'vision',
    label: 'Panoramic vision',
    duration: '30s',
    icon: Eye,
    mechanism:
      'Cravings trigger narrow foveal “tunnel vision.” Widening your gaze to the edges of the room shifts your nervous system out of threat/pursuit mode.',
    source: 'Visual-sympathetic brake',
  },
  {
    id: 'ground',
    label: '3-3-3 Grounding',
    duration: '45s',
    icon: Hand,
    mechanism:
      'Scanning concrete sights, sounds, and body tension pulls metabolic activity out of the limbic craving loop and back into prefrontal executive control.',
    source: 'Executive re-engagement',
  },
  {
    id: 'if_then',
    label: 'If–Then circuit',
    duration: '1 min',
    icon: Brain,
    mechanism:
      'Pre-committing a specific cue to a concrete action bypasses fatigued willpower when dopamine dips, turning self-control into an automatic reflex.',
    source: 'Implementation intention',
  },
  {
    id: 'tape',
    label: 'Play the tape',
    duration: '30s',
    icon: Scale,
    mechanism:
      'Addiction hides the crash behind the first spike. Comparing the 5-minute dopamine hit against the 2-hour cortisol regret recalibrates expected reward.',
    source: 'Temporal discounting reset',
  },
];

const THREE_RULES = [
  {
    num: '01',
    title: 'Remove the cue',
    desc: 'Leave your phone outside the room or log out. Out of sight shuts down anticipatory dopamine before the craving builds.',
  },
  {
    num: '02',
    title: 'Add 20 seconds of friction',
    desc: 'Extra steps break automatic basal-ganglia loops and give your prefrontal cortex time to come back online.',
  },
  {
    num: '03',
    title: 'Swap, do not leave a void',
    desc: 'Stand up, drink cold water, or drop into a 15m Focus block so the craving energy has an immediate exit.',
  },
] as const;

export const NeuroscienceLab = memo(function NeuroscienceLab({
  quit,
  initialTrigger = '',
  onLogUrge,
  onGoToFocus,
}: NeuroscienceLabProps) {
  const [active, setActive] = useState<ProtocolId>('sigh');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());
  const [completedId, setCompletedId] = useState<ProtocolId | null>(null);

  // Implementation Intention ("If–Then") state tied to active quit plan
  const [cueText, setCueText] = useState(() => quit.plan?.rule ?? 'I feel bored or restless late at night');
  const [swapText, setSwapText] = useState(() => quit.plan?.swap ?? 'Drink water and start a 15m Focus block');
  const [savedIfThen, setSavedIfThen] = useState(false);

  // Quick Loop Breaker log
  const [selectedLoop, setSelectedLoop] = useState<string>(initialTrigger || REWIRE_LOOPS[0]);
  const [loggedWin, setLoggedWin] = useState(false);

  const activeMeta = PROTOCOLS.find((p) => p.id === active) ?? PROTOCOLS[0];

  const handleToggleHaptics = useCallback(() => {
    setHapticsOn((prev) => {
      const next = !prev;
      setHapticsEnabled(next);
      return next;
    });
  }, []);

  const handleProtocolComplete = useCallback((id: ProtocolId) => {
    setCompletedId(id);
  }, []);

  const handleSaveIfThen = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCue = cueText.trim();
    const cleanSwap = swapText.trim();
    if (!cleanCue || !cleanSwap) return;
    if (quit.plan) {
      quit.actions.edit({ rule: cleanCue, swap: cleanSwap });
    }
    setSavedIfThen(true);
    setCompletedId('if_then');
    window.setTimeout(() => setSavedIfThen(false), 2600);
  };

  const handleLogWin = (protocolLabel?: string) => {
    const entry: UrgeLogEntry = {
      id: `neuron_${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      trigger: selectedLoop,
      outcome: 'surfed',
      durationSeconds: active === 'vision' ? 30 : active === 'ground' ? 45 : 60,
      targetApp: selectedLoop,
      eventOutcome: 'surfed',
      positiveCargoAction: protocolLabel
        ? `Used ${protocolLabel} in Neuron`
        : 'Rewired the loop in Neuron',
    };
    onLogUrge(entry);
    setLoggedWin(true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--urge)]">
            Neuroscience toolkit
          </p>
          <h2 className="text-[24px] sm:text-[30px] font-bold tracking-[-0.032em] text-[var(--ink)] leading-[1.1] mt-0.5">
            Break any <span className="type-accent-indigo">habit loop</span> in{' '}
            <span className="type-accent-amber">real time</span>
          </h2>
        </div>
        <span className="num px-3 py-1 rounded-full bg-[var(--urge-soft)] border border-[var(--urge-border)] text-[12px] font-semibold text-[var(--urge)]">
          5 protocols
        </span>
      </div>

      {/* Protocol Picker + Interactive Stage */}
      <section className="calm-card rounded-3xl p-4 sm:p-6 space-y-5">
        <div
          role="tablist"
          aria-label="Neuroscience protocols"
          className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {PROTOCOLS.map((proto) => {
            const Icon = proto.icon;
            const isSelected = active === proto.id;
            return (
              <button
                key={proto.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActive(proto.id);
                  if (completedId === proto.id) setCompletedId(null);
                }}
                className={`min-h-[44px] px-3.5 rounded-2xl border text-[13px] font-semibold inline-flex items-center gap-2 shrink-0 transition-ui cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] border-transparent shadow-sm'
                    : 'bg-[var(--inset-well)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{proto.label}</span>
                <span className={`num text-[11px] ${isSelected ? 'opacity-80' : 'text-[var(--ink-muted)]'}`}>
                  {proto.duration}
                </span>
              </button>
            );
          })}
        </div>

        {/* Science mechanism callout */}
        <div className="rounded-2xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-[13.5px] text-[var(--ink-secondary)] leading-relaxed">
            <span className="font-semibold text-[var(--ink)] mr-1.5">Why it works:</span>
            {activeMeta.mechanism}
          </p>
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)] shrink-0">
            {activeMeta.source}
          </span>
        </div>

        {/* Active interactive protocol */}
        <div className="pt-1">
          {active === 'sigh' && (
            <PhysiologicalSighPacer
              totalSeconds={30}
              soundEnabled={soundEnabled}
              hapticsEnabled={hapticsOn}
              onToggleSound={() => setSoundEnabled((v) => !v)}
              onToggleHaptics={handleToggleHaptics}
              onComplete={() => handleProtocolComplete('sigh')}
            />
          )}

          {active === 'vision' && (
            <PanoramicVisionReset
              totalSeconds={30}
              onComplete={() => handleProtocolComplete('vision')}
            />
          )}

          {active === 'ground' && (
            <GroundingAndVent
              totalSeconds={45}
              onComplete={() => handleProtocolComplete('ground')}
            />
          )}

          {active === 'if_then' && (
            <form onSubmit={handleSaveIfThen} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="neuron-if" className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    If this cue hits…
                  </label>
                  <input
                    id="neuron-if"
                    type="text"
                    value={cueText}
                    onChange={(e) => setCueText(e.target.value)}
                    placeholder="e.g. I am alone in bed after 11 pm"
                    className="calm-input w-full min-h-[46px] rounded-xl px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="neuron-then" className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    Then I immediately…
                  </label>
                  <input
                    id="neuron-then"
                    type="text"
                    value={swapText}
                    onChange={(e) => setSwapText(e.target.value)}
                    placeholder="e.g. Charge phone in the kitchen and stretch"
                    className="calm-input w-full min-h-[46px] rounded-xl px-3.5 text-[14px]"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--amber-border)] bg-[var(--amber-soft)] px-4 py-3 text-[14px] text-[var(--ink)] leading-relaxed">
                <span className="font-semibold text-[var(--amber)]">Prefrontal script: </span>
                &ldquo;If <span className="font-semibold">{cueText.trim() || 'the urge hits'}</span>, then I will{' '}
                <span className="font-semibold">{swapText.trim() || 'take one breath and step away'}</span>.&rdquo;
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  className="calm-btn-primary min-h-[44px] px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  {savedIfThen
                    ? quit.plan
                      ? 'Saved to your quit plan'
                      : 'Circuit rehearsed'
                    : quit.plan
                      ? 'Save to quit plan'
                      : 'Lock in script'}
                </button>
                {!quit.plan && (
                  <p className="text-[12.5px] text-[var(--ink-muted)]">
                    Start a quit plan above to sync this across devices.
                  </p>
                )}
              </div>
            </form>
          )}

          {active === 'tape' && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl p-4 bg-[var(--terracotta-soft)] border border-[var(--terracotta-border)] space-y-2">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--terracotta)]">
                    Giving in · 5 min vs 2 hours
                  </p>
                  <ul className="space-y-1.5 text-[13.5px] text-[var(--ink)]">
                    <li>• <strong>Minute 0–5:</strong> Fast dopamine spike, zero real satisfaction.</li>
                    <li>• <strong>Minute 10–30:</strong> Baseline drops lower than before you started.</li>
                    <li>• <strong>Next 2 hours:</strong> Brain fog, cortisol guilt, craving loops stronger next time.</li>
                  </ul>
                </div>
                <div className="rounded-2xl p-4 bg-[var(--sage-soft)] border border-[var(--sage-border)] space-y-2">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--sage-strong)]">
                    Riding it out · 3 min vs tomorrow
                  </p>
                  <ul className="space-y-1.5 text-[13.5px] text-[var(--ink)]">
                    <li>• <strong>Minute 0–3:</strong> Uncomfortable wave peaks, then loses chemical force.</li>
                    <li>• <strong>Minute 10:</strong> Prefrontal cortex takes back control; clarity returns.</li>
                    <li>• <strong>Tomorrow morning:</strong> Stronger baseline, real pride, weaker habit pathway.</li>
                  </ul>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCompletedId('tape');
                    handleLogWin('Play the tape forward');
                  }}
                  className="calm-btn-primary min-h-[44px] px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                  I chose tomorrow
                </button>
                <button
                  type="button"
                  onClick={onGoToFocus}
                  className="calm-btn-secondary min-h-[44px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Channel into Focus
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Completion action banner */}
        {completedId === active && active !== 'tape' && active !== 'if_then' && (
          <div className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13.5px] font-medium text-[var(--ink)] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--sage-strong)] shrink-0" aria-hidden="true" />
              Reset complete. Your nervous system is down-regulated.
            </p>
            <button
              type="button"
              onClick={() => handleLogWin(activeMeta.label)}
              className="calm-btn-primary min-h-[42px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              Log urge beaten
            </button>
          </div>
        )}
      </section>

      {/* Instant Loop Breaker Log */}
      {loggedWin ? (
        <section className="calm-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-[var(--sage-border)]">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-[var(--sage-strong)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-[14.5px] font-semibold text-[var(--ink)]">
                Neural loop weakened. Win recorded.
              </p>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                Every urge you surf without acting physically prunes the old craving pathway.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToFocus}
              className="min-h-[42px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              Start Focus
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLoggedWin(false)}
              className="min-h-[42px] px-3 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
            >
              Log another
            </button>
          </div>
        </section>
      ) : (
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-[var(--ink)]">
              Beat a craving just now? Log the loop
            </h3>
            <span className="text-[11.5px] text-[var(--ink-muted)]">Builds your baseline</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {REWIRE_LOOPS.map((loop) => {
              const isSelected = selectedLoop === loop;
              return (
                <button
                  key={loop}
                  type="button"
                  onClick={() => setSelectedLoop(loop)}
                  className={`min-h-[36px] px-3.5 rounded-full text-[12.5px] font-medium border transition-ui cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--urge-soft)] border-[var(--urge-border)] text-[var(--urge)] font-semibold'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {loop}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => handleLogWin()}
            className="w-full min-h-[46px] px-4 rounded-xl calm-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-ui cursor-pointer"
          >
            <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            I Rewired The Loop
          </button>
        </section>
      )}

      {/* 3 Evidence-Based Quit Rules */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-[14px] font-semibold text-[var(--ink)]">
          3 core neuroscience rules to quit any habit
        </h3>
        <div className="grid sm:grid-cols-3 gap-2.5">
          {THREE_RULES.map((rule) => (
            <div
              key={rule.num}
              className="p-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] space-y-1"
            >
              <span className="text-[11px] font-bold text-[var(--amber)] num">{rule.num}</span>
              <p className="text-[13.5px] font-semibold text-[var(--ink)] leading-snug">{rule.title}</p>
              <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">{rule.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
});
