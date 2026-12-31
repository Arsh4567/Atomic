import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useBarColor } from '../../hooks/useBarColor';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { QUIT_STAGES, QUIT_STEP_COUNT } from '../../data/quitRoadmap';
import { getQuitTarget, QUIT_REASONS, QUIT_TARGETS } from '../../data/quitTargets';
import { addDays } from '../../engine/eloEngine';
import { createQuitPlan, formatMoneyBack, formatTimeBack } from '../../engine/quitEngine';
import { useDialog } from '../../hooks/useDialog';
import type { QuitPlan, QuitTargetId } from '../../types';
import { hapticHabitToggle } from '../../utils/haptics';
import { LampRoad } from '../sky/LampRoad';
import { SkyScene } from '../sky/SkyScene';
import { CountUp } from '../ui/CountUp';
import { CURRENCIES, guessCurrency } from './currency';
import { QUIT_ICONS } from './quitIcons';

interface QuitSetupProps {
  today: string;
  initialTarget?: QuitTargetId | null;
  /** First run: introduces the 90-day night-lamp roadmap, Urge Wave, Focus Chamber, and Comeback Coach */
  firstRun?: boolean;
  onDone: (plan: QuitPlan) => void;
  onSkip?: () => void;
  /** Given when the setup opens on top of the app. It then behaves like a dialog */
  onClose?: () => void;
}

type Page = 'what' | 'when' | 'why' | 'ready';
const PAGES: Page[] = ['what', 'when', 'why', 'ready'];

const chip = (active: boolean) => `sky-chip ${active ? 'is-on' : ''}`;

/** Four short pages that turn "I want to quit" into a dated road. */
/** The moon sinks from page to page, always beside the text and never behind it */
const MOON_PATH = [
  [0.86, 0.94],
  [0.86, 0.872],
  [0.86, 0.39],
  [0.86, 0.52],
] as const;

export function QuitSetup({ today, initialTarget = null, firstRun = false, onDone, onSkip, onClose }: QuitSetupProps) {
  useBarColor('#070b1c');
  const [page, setPage] = useState<Page>('what');
  const [targetId, setTargetId] = useState<QuitTargetId | null>(initialTarget);
  const [customName, setCustomName] = useState('');
  const [doctorOk, setDoctorOk] = useState(false);
  const [rule, setRule] = useState(initialTarget ? getQuitTarget(initialTarget).rule : '');
  const [triggers, setTriggers] = useState<string[]>([]);
  const [why, setWhy] = useState('');
  const [minutes, setMinutes] = useState(initialTarget ? getQuitTarget(initialTarget).minutes : 60);
  const [money, setMoney] = useState('');
  const [currency, setCurrency] = useState(() => guessCurrency());
  const [startIn, setStartIn] = useState(0);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const extraRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const overlay = Boolean(onClose);
  useDialog(overlay, rootRef, () => onClose?.());

  const target = targetId ? getQuitTarget(targetId) : null;
  const index = PAGES.indexOf(page);
  const name = targetId === 'custom' && customName.trim() ? customName.trim() : target?.name ?? '';

  useEffect(() => {
    boxRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [page]);

  // On a small phone the note or the name field opens below the fold, so bring it into view
  useEffect(() => {
    if (page !== 'what' || !targetId) return;
    extraRef.current?.scrollIntoView({ block: 'end', behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [page, reducedMotion, targetId]);

  const choose = (id: QuitTargetId) => {
    hapticHabitToggle();
    const t = getQuitTarget(id);
    setTargetId(id);
    setRule(t.rule);
    setMinutes(t.minutes);
    setTriggers([]);
    setDoctorOk(false);
  };
  const toggleTrigger = (t: string) =>
    setTriggers((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t].slice(0, 6)));

  const needsDoctor = page === 'what' && target?.care?.level === 'doctor' && !doctorOk;
  const canNext =
    page === 'what'
      ? Boolean(target) && (targetId !== 'custom' || customName.trim().length > 1) && !needsDoctor
      : true;

  const finish = () => {
    if (!targetId) return;
    onDone(
      createQuitPlan({
        targetId,
        customName,
        startDate: addDays(today, startIn),
        rule,
        why,
        triggers,
        minutesPerDay: minutes,
        moneyPerDay: Number(money) || 0,
        currency,
      })
    );
  };

  const go = (delta: number) => setPage(PAGES[Math.min(PAGES.length - 1, Math.max(0, index + delta))]);
  const roadMinutes = minutes * 90;

  const content = (
    <div
      ref={rootRef}
      tabIndex={-1}
      {...(overlay ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Build your road' } : {})}
      className={`setup always-dark ${overlay ? 'is-over' : ''}`}
      data-testid="quit-setup"
      data-page={page}
    >
      <SkyScene light={[0.02, 0.07, 0.13, 0.3][index]} horizon={page === 'ready' ? 0.42 : 0.16} moon={MOON_PATH[index]} />
      {page === 'ready' && <LampRoad lit={0} horizon={0.42} showNext />}

      <header className="relative z-10 px-4 sm:px-6 pt-[calc(env(safe-area-inset-top)+12px)] flex items-center gap-4 w-full max-w-2xl mx-auto">
        {index > 0 ? (
          <button type="button" onClick={() => go(-1)} aria-label="Back" className="sky-icon-btn shrink-0">
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : onClose ? (
          <button type="button" onClick={onClose} aria-label="Close" className="sky-icon-btn shrink-0">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : (
          <span className="w-11" />
        )}
        <div
          role="progressbar"
          aria-label="Setup"
          aria-valuemin={1}
          aria-valuemax={PAGES.length}
          aria-valuenow={index + 1}
          className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden"
        >
          <div className="setup-bar" style={{ transform: `scaleX(${(index + 1) / PAGES.length})` }} />
        </div>
        <span className="w-11" />
      </header>

      <div ref={boxRef} className="setup-scroll">
        <div key={page} className="relative w-full max-w-2xl mx-auto px-5 sm:px-6 py-7 setup-page">
          {page === 'what' && (
            <div className="space-y-6">
              <h1 ref={headingRef} tabIndex={-1} className="sky-title text-[34px] sm:text-[48px] outline-none">
                I want to quit
              </h1>
              <div className="flex flex-wrap gap-2.5" role="group" aria-label="What you want to quit">
                {QUIT_TARGETS.map((t, i) => {
                  const Icon = QUIT_ICONS[t.id];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={targetId === t.id}
                      data-testid={`target-${t.id}`}
                      onClick={() => choose(t.id)}
                      className={`${chip(targetId === t.id)} stagger-item`}
                      style={{ '--stagger-i': i } as CSSProperties}
                    >
                      <Icon className="w-[18px] h-[18px]" strokeWidth={1.9} aria-hidden="true" />
                      {t.short}
                    </button>
                  );
                })}
              </div>
              {(targetId === 'custom' || target?.care) && (
                <div ref={extraRef} className="scroll-mb-6">
                  {targetId === 'custom' && (
                    <label className="block space-y-2 rise-in">
                      <span className="block text-[15px] font-semibold text-white">Name it in a few words</span>
                      <input
                        autoFocus
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        maxLength={40}
                        placeholder="biting my nails"
                        className="sky-input"
                      />
                    </label>
                  )}
                  {target?.care && (
                    <div key={target.id} className="sky-note rise-in">
                      <p className="text-[16px] font-semibold">{target.care.title}</p>
                      <p className="text-[15px] leading-relaxed mt-1">{target.care.text}</p>
                      {target.care.level === 'doctor' && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={doctorOk}
                          onClick={() => setDoctorOk((v) => !v)}
                          className="mt-3 min-h-[48px] flex items-center gap-3 text-left text-[15px] font-medium cursor-pointer"
                        >
                          <span className={`w-6 h-6 rounded-lg border-2 border-current flex items-center justify-center shrink-0 ${doctorOk ? 'bg-[#ffe3a8] text-[#1b1436]' : ''}`}>
                            {doctorOk && <Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />}
                          </span>
                          I have talked to a doctor, or I will before I stop
                        </button>
                      )}
                  </div>
              )}
              </div>
              )}
            </div>
          )}

          {page === 'when' && target && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h1 ref={headingRef} tabIndex={-1} className="sky-title text-[34px] sm:text-[44px] outline-none">
                  When does it pull you in?
                </h1>
                <p className="text-[16px] text-white/90">Tap the moments you know.</p>
                <div className="flex flex-wrap gap-2.5">
                  {target.triggers.map((t, i) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={triggers.includes(t)}
                      onClick={() => toggleTrigger(t)}
                      className={`${chip(triggers.includes(t))} stagger-item`}
                      style={{ '--stagger-i': i } as CSSProperties}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block space-y-2.5">
                <span className="block text-[17px] font-semibold text-white">What is a clean day for you?</span>
                <textarea value={rule} onChange={(e) => setRule(e.target.value)} rows={3} maxLength={200} className="sky-input resize-none" />
                <span className="block text-[14px] text-white/85">Make it so clear that you can answer yes or no every evening.</span>
              </label>
            </div>
          )}

          {page === 'why' && target && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h1 ref={headingRef} tabIndex={-1} className="sky-title text-[34px] sm:text-[44px] outline-none">
                  Why do you want this?
                </h1>
                <input
                  value={why}
                  onChange={(e) => setWhy(e.target.value)}
                  maxLength={280}
                  aria-label="Your reason"
                  placeholder="In your own words"
                  className="sky-input"
                />
                <div className="flex flex-wrap gap-2.5">
                  {QUIT_REASONS.map((r) => (
                    <button key={r} type="button" aria-pressed={why === r} onClick={() => setWhy(r)} className={chip(why === r)}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <label htmlFor="setup-minutes" className="flex items-baseline justify-between gap-3 text-[17px] font-semibold text-white">
                  Time it takes on a normal day
                  <span className="tabular-nums">{minutes >= 60 ? `${Math.round((minutes / 60) * 10) / 10} h` : `${minutes} min`}</span>
                </label>
                <input
                  id="setup-minutes"
                  type="range"
                  min={0}
                  max={480}
                  step={15}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="sky-range"
                  style={{ '--fill': `${(minutes / 480) * 100}%` } as CSSProperties}
                />
                {roadMinutes > 0 && (
                  <p className="text-[15px] text-white/90">That is {formatTimeBack(roadMinutes)} back over 90 clean days.</p>
                )}
              </div>
              {target.asksMoney && (
                <div className="space-y-2.5">
                  <label htmlFor="setup-money" className="block text-[17px] font-semibold text-white">
                    Money it takes on a normal day <span className="font-normal text-white/80">(if any)</span>
                  </label>
                  <div className="flex gap-2.5">
                    <select value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency" className="sky-input !w-auto">
                      {Array.from(new Set([currency, ...CURRENCIES])).map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      id="setup-money"
                      value={money}
                      onChange={(e) => setMoney(e.target.value)}
                      type="number"
                      min={0}
                      inputMode="decimal"
                      placeholder="0"
                      className="sky-input"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {page === 'ready' && target && (
            <div className="space-y-6">
              <h1 ref={headingRef} tabIndex={-1} className="sky-title text-[38px] sm:text-[56px] outline-none">
                Your road out of {name}
              </h1>
              <p className="text-[17px] leading-relaxed text-white">
                {QUIT_STEP_COUNT} small steps, {QUIT_STAGES.length} stages, 90 clean days. Every clean day lights one lamp, and a slip never puts one out.
              </p>
              <dl className="flex flex-wrap gap-x-10 gap-y-4 text-white">
                {minutes > 0 && (
                  <div className="flex flex-col-reverse">
                    <dt className="text-[14px] text-white/85">of your time back</dt>
                    <dd className="sky-title text-[34px]">
                      <CountUp value={roadMinutes} format={formatTimeBack} durationMs={1500} />
                    </dd>
                  </div>
                )}
                {Number(money) > 0 && (
                  <div className="flex flex-col-reverse">
                    <dt className="text-[14px] text-white/85">of your money back</dt>
                    <dd className="sky-title text-[34px]">
                      <CountUp value={Number(money) * 90} format={(n) => formatMoneyBack(Math.round(n), currency)} durationMs={1500} />
                    </dd>
                  </div>
                )}
              </dl>
              <fieldset className="space-y-3">
                <legend className="text-[16px] font-semibold text-white">When is day 1?</legend>
                <div className="flex flex-wrap gap-2.5">
                  {[
                    [0, 'Today'],
                    [1, 'Tomorrow'],
                    [3, 'In 3 days'],
                    [7, 'In a week'],
                  ].map(([d, label]) => (
                    <button key={d} type="button" aria-pressed={startIn === d} onClick={() => setStartIn(d as number)} className={chip(startIn === d)}>
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
              {firstRun && (
                <p className="text-[14.5px] text-white/90">
                  Your 90-day night-lamp roadmap is ready, backed by the 3-minute Urge Wave, Focus Chamber, and Comeback Coach.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <footer className="relative z-10 w-full max-w-2xl mx-auto px-5 sm:px-6 pb-[calc(env(safe-area-inset-bottom)+18px)] pt-3 grid gap-1">
        <button
          type="button"
          data-testid="setup-next"
          disabled={!canNext}
          onClick={() => (page === 'ready' ? finish() : go(1))}
          className="sky-btn w-full"
        >
          {page === 'ready' ? 'Start walking' : page === 'why' ? 'Show me my road' : needsDoctor ? 'Tick the doctor box first' : 'Next'}
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
        {page === 'what' && onSkip && (
          <button type="button" onClick={onSkip} data-testid="setup-skip" className="min-h-[44px] text-[14.5px] text-white/90 hover:text-white cursor-pointer">
            Skip for now, explore the app
          </button>
        )}
      </footer>
    </div>
  );
  return overlay ? createPortal(content, document.body) : content;
}
