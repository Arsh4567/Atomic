import React, { useRef, useState } from 'react';
import { Download, FastForward, RotateCcw, Upload, X } from 'lucide-react';
import { DEFAULT_HABITS_CATALOG, validateHabitsCatalogJson } from '../data/habitsCatalog';
import { getKFactor, isProvisional, isTodayConsistent } from '../engine/eloEngine';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { Habit, UserState } from '../types';

interface SettingsViewProps {
  state: UserState;
  onRerunOnboarding: () => void;
  onReplaceCatalog: (habits: Habit[]) => void;
  onImportState: (nextState: UserState) => void;
  onSimulateRollover: (days?: number) => void;
  onToggleLateNightSignup: () => void;
  onResetAll: () => void;
}

export function SettingsView({
  state,
  onRerunOnboarding,
  onReplaceCatalog,
  onImportState,
  onSimulateRollover,
  onToggleLateNightSignup,
  onResetAll,
}: SettingsViewProps) {
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogJson, setCatalogJson] = useState('');
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [lastImportCount, setLastImportCount] = useState<number | null>(null);
  const [saveImportError, setSaveImportError] = useState<string | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function showNotice(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 4000);
  }

  function handleImportCatalogSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCatalogError(null);
    const res = validateHabitsCatalogJson(catalogJson);
    if (!res.valid || !res.habits) {
      setCatalogError(res.error || 'Invalid habit catalog JSON.');
      return;
    }
    onReplaceCatalog(res.habits);
    setLastImportCount(res.habits.length);
    setCatalogModalOpen(false);
    setCatalogJson('');
    showNotice(`Loaded ${res.habits.length} daily habits`);
  }

  function handleExportSave() {
    const json = exportUserStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elohabit-backup-${state.today.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Backup JSON downloaded.');
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    setSaveImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const res = importUserStateJson(content);
      if (!res.valid || !res.state) {
        setSaveImportError(res.error || 'Invalid save file.');
        return;
      }
      onImportState(res.state);
      showNotice('Save data restored.');
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  const kFactor = getKFactor(state.honor, state.daysElapsed);
  const provisional = isProvisional(state.daysElapsed);
  const consistent = isTodayConsistent(state);
  const lateNightActive = state.isWarmupDay && state.simulatedHour === 22;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight text-white">Settings</h1>
        {feedback && (
          <span role="status" className="text-xs font-medium text-[#22C55E]">
            {feedback}
          </span>
        )}
      </div>

      {/* Onboarding & Catalog */}
      <section className="border border-[#1E293B] rounded-xl bg-[#131A26] divide-y divide-[#1E293B]">
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">AI Calibration</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Re-run the 5-question onboarding to recalibrate starting Elo and priority habits.
            </p>
          </div>
          <button
            type="button"
            onClick={onRerunOnboarding}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-sm font-medium text-[#F1F5F9] flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4 text-[#3B82F6]" />
            Re-run Onboarding
          </button>
        </div>

        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">
              Habit catalog (<span className="num">{state.catalog.length}</span> habits)
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Paste your JSON catalog. Missing timeWindow fields safely default to anytime.
            </p>
            {lastImportCount !== null && (
              <p className="text-xs font-medium text-[#22C55E] mt-1">
                Loaded {lastImportCount} daily habits
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={() => {
                setCatalogError(null);
                setCatalogModalOpen(true);
              }}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Import Habit JSON
            </button>
            {state.catalog.length !== DEFAULT_HABITS_CATALOG.length && (
              <button
                type="button"
                onClick={() => {
                  onReplaceCatalog(DEFAULT_HABITS_CATALOG);
                  setLastImportCount(null);
                  showNotice(`Loaded ${DEFAULT_HABITS_CATALOG.length} daily habits`);
                }}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-xs font-medium text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap"
              >
                Restore {DEFAULT_HABITS_CATALOG.length}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Save Backup */}
      <section className="border border-[#1E293B] rounded-xl bg-[#131A26] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">Save data backup</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Stored locally in browser storage. Export or import full JSON backups anytime.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={handleExportSave}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-xs font-medium text-[#F1F5F9] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] hover:bg-[#182130] text-xs font-medium text-[#F1F5F9] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              aria-hidden="true"
              tabIndex={-1}
              className="hidden"
            />
          </div>
        </div>
        {saveImportError && (
          <p role="alert" className="text-xs text-[#EF4444]">
            {saveImportError}
          </p>
        )}
      </section>

      {/* Developer Test Controls */}
      <section className="border border-[#1E293B] rounded-xl bg-[#131A26] overflow-hidden">
        <div className="p-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F1F5F9]">Developer Test Controls</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Simulate Day 0 late-night warmup, midnight rollovers, Freezes, and Honor changes.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={devOpen}
            aria-label="Toggle developer test controls"
            onClick={() => setDevOpen((prev) => !prev)}
            className={`h-7 w-12 rounded-full border transition-colors cursor-pointer shrink-0 flex items-center px-1 ${
              devOpen
                ? 'bg-[#3B82F6] border-[#3B82F6] justify-end'
                : 'bg-[#0B0F17] border-[#334155] justify-start'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white block" />
          </button>
        </div>

        {devOpen && (
          <div className="p-4 pt-3 border-t border-[#1E293B] bg-[#0E141F] space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="border border-[#1E293B] rounded-lg bg-[#0B0F17] p-2.5">
                <div className="text-[#7C8EA6]">Active date</div>
                <div className="num text-[#F1F5F9] font-medium mt-0.5">{state.today.date}</div>
              </div>
              <div className="border border-[#1E293B] rounded-lg bg-[#0B0F17] p-2.5">
                <div className="text-[#7C8EA6]">Mode</div>
                <div className="num text-[#F1F5F9] font-medium mt-0.5">
                  {state.isWarmupDay ? 'Day 0 Warmup' : `${state.daysElapsed}d (${provisional ? 'Prov.' : 'Est.'})`}
                </div>
              </div>
              <div className="border border-[#1E293B] rounded-lg bg-[#0B0F17] p-2.5">
                <div className="text-[#7C8EA6]">Active K</div>
                <div className="num text-[#F1F5F9] font-medium mt-0.5">K={kFactor}</div>
              </div>
              <div className="border border-[#1E293B] rounded-lg bg-[#0B0F17] p-2.5">
                <div className="text-[#7C8EA6]">Today status</div>
                <div className={`font-medium mt-0.5 ${consistent ? 'text-[#22C55E]' : state.isWarmupDay ? 'text-[#60A5FA]' : 'text-[#F59E0B]'}`}>
                  {consistent ? 'Consistent' : state.isWarmupDay ? 'Zero penalty' : 'Missed if ended'}
                </div>
              </div>
            </div>

            {/* Simulate Late-Night Sign-Up Toggle */}
            <div className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-3.5 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#F1F5F9]">
                  Simulate Late-Night Sign-Up (10:00 PM)
                </p>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  Enables Day 0 Warmup at 22:00 so morning habits show Starts Tomorrow.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={lateNightActive}
                aria-label="Simulate Late-Night Sign-Up (10:00 PM)"
                onClick={() => {
                  onToggleLateNightSignup();
                  showNotice(
                    lateNightActive
                      ? 'Late-night simulation turned off.'
                      : 'Day 0 Warmup active at 10:00 PM. Morning habits locked.'
                  );
                }}
                className={`h-7 w-12 rounded-full border transition-colors cursor-pointer shrink-0 flex items-center px-1 ${
                  lateNightActive
                    ? 'bg-[#3B82F6] border-[#3B82F6] justify-end'
                    : 'bg-[#131A26] border-[#334155] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white block" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onSimulateRollover(1);
                  showNotice('Simulated midnight rollover (+1 day).');
                }}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0F17] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FastForward className="w-4 h-4" />
                Simulate End of Day (Midnight Rollover)
              </button>

              <button
                type="button"
                onClick={() => {
                  onSimulateRollover(3);
                  showNotice('Simulated 3 consecutive day rollovers.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#1E293B] bg-[#131A26] hover:bg-[#182130] text-[#CBD5E1] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Skip +3 Days
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  showNotice('Local state reset.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#EF4444]/40 bg-[#0B0F17] hover:bg-[#EF4444]/10 text-[#EF4444] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Wipe Save
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Catalog JSON Import Modal */}
      {catalogModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-catalog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-xl rounded-xl border border-[#1E293B] bg-[#131A26] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E293B] flex items-center justify-between gap-4">
              <h2 id="import-catalog-title" className="text-sm font-semibold text-white">
                Import Custom Habit JSON
              </h2>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                aria-label="Close modal"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImportCatalogSubmit} className="p-4 space-y-3">
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Paste a JSON array of habits (min 3). Required keys per item:{' '}
                <span className="num text-[#CBD5E1]">id, pillar, tier (1 to 4), name, actionSpec</span>.
                Optional: <span className="num text-[#CBD5E1]">timeNeeded, timeWindow (morning/evening/anytime), coreBenefit, fixesProblem, contextTag</span>.
                Omitted <span className="num text-[#CBD5E1]">timeWindow</span> defaults to <span className="num text-[#CBD5E1]">anytime</span>.
              </p>

              <textarea
                rows={10}
                value={catalogJson}
                onChange={(e) => setCatalogJson(e.target.value)}
                placeholder={`[\n  {\n    "id": "H001",\n    "pillar": "Body & Energy",\n    "tier": 1,\n    "name": "Drink Morning Water",\n    "actionSpec": "Drink one glass of water on wake.",\n    "timeNeeded": "1 min",\n    "timeWindow": "morning"\n  }\n]`}
                className="num w-full rounded-lg border border-[#1E293B] bg-[#0B0F17] p-3 text-xs text-[#F1F5F9] placeholder-[#7C8EA6] focus:outline-none focus:border-[#3B82F6] resize-none"
              />

              {catalogError && (
                <p role="alert" className="text-xs text-[#EF4444]">
                  {catalogError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCatalogModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-[#1E293B] bg-[#0B0F17] text-xs font-medium text-[#CBD5E1] hover:bg-[#182130] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#3B82F6] hover:bg-[#2563EB] text-xs font-semibold text-white cursor-pointer"
                >
                  Validate & Replace Catalog
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
