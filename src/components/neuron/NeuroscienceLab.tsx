import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Brain,
  Check,
  Eye,
  Hand,
  Scale,
  ShieldCheck,
  Sparkles,
  Wind,
} from 'lucide-react';
import { REWIRE_LOOPS } from '../../data/rewireContent';
import type { QuitControls } from '../../hooks/useQuitPlan';
import { computeSensitizationGap } from '../../engine/slipAutopsyEngine';
import type { SlipAutopsyPatch, UrgeLogEntry } from '../../types';
import { isHapticsEnabled, setHapticsEnabled } from '../../utils/haptics';
import { GroundingAndVent } from '../urge/GroundingAndVent';
import { PanoramicVisionReset } from '../urge/PanoramicVisionReset';
import { PhysiologicalSighPacer } from '../urge/PhysiologicalSighPacer';

type ProtocolId = 'sigh' | 'vision' | 'ground' | 'if_then' | 'tape';

interface NeuroscienceLabProps {
  quit: QuitControls;
  initialTrigger?: string;
  slipAutopsyPatches?: SlipAutopsyPatch[];
  onLogUrge: (entry: UrgeLogEntry) => void;
  onGoToFocus: () => void;
}

const PROTOCOLS: Array<{
  id: ProtocolId;
  label: string;
  duration: string;
  icon: typeof Wind;
}> = [
  { id: 'sigh', label: 'Double breath', duration: '30–60s', icon: Wind },
  { id: 'vision', label: 'Wide view', duration: '30s', icon: Eye },
  { id: 'ground', label: '3-3-3 Grounding', duration: '45s', icon: Hand },
  { id: 'if_then', label: 'Backup plan', duration: '1 min', icon: Brain },
  { id: 'tape', label: 'Play the tape', duration: '30s', icon: Scale },
];

const ROOM_AUDIT_KEY = 'elohabit.roomAudit.v1';

export const NeuroscienceLab = memo(function NeuroscienceLab({
  quit,
  initialTrigger = '',
  slipAutopsyPatches = [],
  onLogUrge,
  onGoToFocus,
}: NeuroscienceLabProps) {
  const [active, setActive] = useState<ProtocolId>('sigh');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(() => isHapticsEnabled());
  const [completedId, setCompletedId] = useState<ProtocolId | null>(null);

  const [cueText, setCueText] = useState(() => quit.plan?.rule ?? 'I feel bored or restless late at night');
  const [swapText, setSwapText] = useState(() => quit.plan?.swap ?? 'Drink water and start a 15m Focus block');
  const [savedIfThen, setSavedIfThen] = useState(false);

  const [selectedLoop, setSelectedLoop] = useState<string>(initialTrigger || REWIRE_LOOPS[0]);
  const [loggedWin, setLoggedWin] = useState(false);

  const gapStats = useMemo(() => computeSensitizationGap(slipAutopsyPatches), [slipAutopsyPatches]);
  const [previewWanting, setPreviewWanting] = useState(8);
  const [previewLiking, setPreviewLiking] = useState(3);

  const roomAuditItems = useMemo(() => {
    const swapLabel = quit.plan?.swap
      ? `Backup ready: "${quit.plan.swap}"`
      : 'Backup ready (water, book, shoes)';
    return [
      { id: 'phone_out', label: 'Phone out of reach' },
      { id: 'apps_logged_out', label: 'Apps logged out or hidden' },
      { id: 'swap_visible', label: swapLabel },
      { id: 'water_shoes', label: 'Water or shoes ready' },
    ];
  }, [quit.plan?.swap]);

  const [roomChecks, setRoomChecks] = useState<Record<string, boolean>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(ROOM_AUDIT_KEY) : null;
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ROOM_AUDIT_KEY, JSON.stringify(roomChecks));
      }
    } catch {
      // ignore storage errors
    }
  }, [roomChecks]);

  const roomCheckedCount = roomAuditItems.filter((item) => roomChecks[item.id]).length;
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
        : 'Beat urge in Neuron',
    };
    onLogUrge(entry);
    setLoggedWin(true);
  };

  return (
    <div className="space-y-5">
      <h2 className="text-[22px] sm:text-[26px] font-bold tracking-[-0.03em] text-[var(--ink)] leading-tight">
        Calm tools
      </h2>

      {/* Protocol Picker + Interactive Stage */}
      <section className="calm-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div
          role="tablist"
          aria-label="Calm tools"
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
                    If
                  </label>
                  <input
                    id="neuron-if"
                    type="text"
                    value={cueText}
                    onChange={(e) => setCueText(e.target.value)}
                    placeholder="e.g. Alone in bed after 11 pm"
                    className="calm-input w-full min-h-[46px] rounded-xl px-3.5 text-[14px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="neuron-then" className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                    Then
                  </label>
                  <input
                    id="neuron-then"
                    type="text"
                    value={swapText}
                    onChange={(e) => setSwapText(e.target.value)}
                    placeholder="e.g. Charge phone in the kitchen"
                    className="calm-input w-full min-h-[46px] rounded-xl px-3.5 text-[14px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="calm-btn-primary min-h-[44px] px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                {savedIfThen
                  ? quit.plan
                    ? 'Saved'
                    : 'Practiced'
                  : quit.plan
                    ? 'Save plan'
                    : 'Lock in plan'}
              </button>
            </form>
          )}

          {active === 'tape' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setCompletedId('tape');
                  handleLogWin('Play the tape');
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
                Go to Focus
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Completion action banner */}
        {completedId === active && active !== 'tape' && active !== 'if_then' && (
          <div className="rounded-2xl border border-[var(--sage-border)] bg-[var(--sage-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[13.5px] font-medium text-[var(--ink)] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--sage-strong)] shrink-0" aria-hidden="true" />
              Done.
            </p>
            <button
              type="button"
              onClick={() => handleLogWin(activeMeta.label)}
              className="calm-btn-primary min-h-[42px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              Log win
            </button>
          </div>
        )}
      </section>

      {/* Instant Loop Breaker Log */}
      {loggedWin ? (
        <section className="calm-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-[var(--sage-border)]">
          <p className="text-[14.5px] font-semibold text-[var(--ink)] inline-flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--sage-strong)] shrink-0" aria-hidden="true" />
            Win logged.
          </p>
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
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Log an urge beaten</h3>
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
            Beat it
          </button>
        </section>
      )}

      {/* Craving vs. Reality Check + Room Check */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">Craving vs. after</h3>
            <span className="num text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)] shrink-0">
              {gapStats.count > 0 ? `${gapStats.count} logged` : 'Preview'}
            </span>
          </div>

          {gapStats.count > 0 ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] p-2.5">
                <p className="text-[11px] text-[var(--ink-muted)]">Before</p>
                <p className="num text-[20px] font-bold text-[var(--terracotta)]">{gapStats.avgWanting}/10</p>
              </div>
              <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] p-2.5">
                <p className="text-[11px] text-[var(--ink-muted)]">After</p>
                <p className="num text-[20px] font-bold text-[var(--ink)]">{gapStats.avgLiking}/10</p>
              </div>
              <div className="rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] p-2.5">
                <p className="text-[11px] text-[var(--ink-secondary)]">Gap</p>
                <p className="num text-[20px] font-bold text-[var(--amber)]">
                  {gapStats.gap >= 0 ? `+${gapStats.gap}` : gapStats.gap}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] p-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="preview-wanting" className="text-[var(--ink-secondary)]">Before</label>
                  <span className="num font-semibold text-[var(--terracotta)]">{previewWanting}/10</span>
                </div>
                <input
                  id="preview-wanting"
                  type="range"
                  min={1}
                  max={10}
                  value={previewWanting}
                  onChange={(e) => setPreviewWanting(Number(e.target.value))}
                  className="focus-range w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[12px]">
                  <label htmlFor="preview-liking" className="text-[var(--ink-secondary)]">After</label>
                  <span className="num font-semibold text-[var(--ink)]">{previewLiking}/10</span>
                </div>
                <input
                  id="preview-liking"
                  type="range"
                  min={1}
                  max={10}
                  value={previewLiking}
                  onChange={(e) => setPreviewLiking(Number(e.target.value))}
                  className="focus-range w-full"
                />
              </div>
              <p className="text-[12.5px] font-semibold text-[var(--amber)] pt-1 num">
                Gap: {previewWanting - previewLiking >= 0 ? `+${previewWanting - previewLiking}` : previewWanting - previewLiking}
              </p>
            </div>
          )}
        </section>

        <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[var(--sage-strong)]" aria-hidden="true" />
              Room check
            </h3>
            <span className="num text-[12px] font-semibold text-[var(--sage-strong)] shrink-0">
              {roomCheckedCount}/{roomAuditItems.length}
            </span>
          </div>
          <div className="space-y-2">
            {roomAuditItems.map((item) => {
              const checked = Boolean(roomChecks[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() =>
                    setRoomChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-ui cursor-pointer ${
                    checked
                      ? 'bg-[var(--sage-soft)] border-[var(--sage-border)] text-[var(--ink)]'
                      : 'bg-[var(--inset-well)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                      checked
                        ? 'bg-[var(--sage)] border-transparent text-[var(--ink-on-accent)]'
                        : 'border-[var(--border-strong)] bg-transparent'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />}
                  </span>
                  <span className={`text-[13px] leading-snug ${checked ? 'line-through opacity-80' : ''}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
});
