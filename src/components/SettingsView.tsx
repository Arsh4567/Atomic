import React, { useRef, useState } from 'react';
import { Download, FastForward, RotateCcw, Upload, X } from 'lucide-react';
import { DEFAULT_HABITS_CATALOG, validateHabitsCatalogJson } from '../data/habitsCatalog';
import { isProvisional, isTodayConsistent } from '../engine/eloEngine';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { Habit, UserState } from '../types';
import { GoogleDriveSync } from './GoogleDriveSync';
import { getHonorBand, MiniHonorRing } from './HonorWaterRing';

interface SettingsViewProps {
  state: UserState;
  previewHonor: number | null;
  onChangePreviewHonor: (value: number | null) => void;
  onRerunOnboarding: () => void;
  onReplaceCatalog: (habits: Habit[]) => void;
  onImportState: (nextState: UserState) => void;
  onSimulateRollover: (days?: number) => void;
  onToggleLateNightSignup: () => void;
  onResetAll: () => void;
}

function SwitchControl({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`h-7 w-12 rounded-full border p-0.5 transition-colors duration-150 cursor-pointer shrink-0 flex items-center active:scale-[0.96] ${
        checked
          ? 'bg-[#10B981] border-[#10B981]'
          : 'bg-[#17171C] border-white/[0.14]'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full bg-white shadow-sm block transition-transform duration-150 ease-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsView({
  state,
  previewHonor,
  onChangePreviewHonor,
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
  const feedbackTimerRef = useRef<number | null>(null);

  function showNotice(msg: string) {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    setFeedback(msg);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 3600);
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

  const displayedHonor = previewHonor ?? state.honor;
  const honorBand = getHonorBand(displayedHonor);
  const provisional = isProvisional(state.daysElapsed);
  const consistent = isTodayConsistent(state);
  const lateNightActive = state.isWarmupDay && state.simulatedHour === 22;

  return (
    <div className="space-y-5 max-w-3xl animate-panel-in">
      <div className="flex items-center justify-between gap-3 px-0.5">
        <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
          Settings
        </h1>
        {feedback && (
          <span
            role="status"
            className="inline-flex items-center px-3 py-1 rounded-full border border-[#10B981]/25 bg-[#10B981]/12 text-[12px] font-medium text-[#34D399]"
          >
            {feedback}
          </span>
        )}
      </div>

      {/* Onboarding & Catalog */}
      <section className="obsidian-card rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">Rating calibration</h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Re-run the 5-question onboarding to recalibrate starting rating and priority habits.
            </p>
          </div>
          <button
            type="button"
            onClick={onRerunOnboarding}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[13px] font-medium text-[#FAFAFA] flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4 text-[#A1A1AA]" />
            Re-run onboarding
          </button>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">
              Habit catalog (<span className="num">{state.catalog.length}</span> habits)
            </h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Paste your JSON catalog. Missing timeWindow fields safely default to anytime.
            </p>
            {lastImportCount !== null && (
              <p className="text-[12px] font-medium text-[#10B981] mt-1.5">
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
              className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] active:scale-[0.97] text-[13px] font-semibold text-[#09090B] transition-ui cursor-pointer whitespace-nowrap"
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
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[12px] font-medium text-[#FAFAFA] transition-ui cursor-pointer whitespace-nowrap"
              >
                Restore {DEFAULT_HABITS_CATALOG.length}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Google Drive Sync & Code Snapshot */}
      <GoogleDriveSync
        state={state}
        onImportState={onImportState}
        onReplaceCatalog={onReplaceCatalog}
        onNotice={showNotice}
      />

      {/* Save Backup */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">Save data backup</h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Catalog is stored separately so daily habit taps save instantly. Export full JSON backups anytime.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={handleExportSave}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[13px] font-medium text-[#FAFAFA] flex items-center justify-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#A1A1AA]" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[13px] font-medium text-[#FAFAFA] flex items-center justify-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#A1A1AA]" />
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
          <p role="alert" className="text-[12px] font-medium text-[#FB7185]">
            {saveImportError}
          </p>
        )}
      </section>

      {/* Developer Test Controls */}
      <section className="obsidian-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[#FAFAFA]">Developer Test Controls</h2>
            <p className="text-[13px] text-[#A1A1AA] mt-0.5">
              Simulate Day 0 late-night warmup, midnight rollovers, Saves, and Honor water levels.
            </p>
          </div>
          <SwitchControl
            checked={devOpen}
            label="Toggle developer test controls"
            onToggle={() => setDevOpen((prev) => !prev)}
          />
        </div>

        {devOpen && (
          <div className="p-4 sm:p-5 pt-4 border-t border-white/[0.06] bg-[#0D0D10] space-y-4 animate-panel-in">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-3">
                <div className="text-[#71717A]">Active date</div>
                <div className="num text-[#FAFAFA] font-medium mt-0.5">{state.today.date}</div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-3">
                <div className="text-[#71717A]">Mode</div>
                <div className="num text-[#FAFAFA] font-medium mt-0.5">
                  {state.isWarmupDay
                    ? 'Day 0 Warmup'
                    : `${state.daysElapsed}d (${provisional ? 'Prov.' : 'Est.'})`}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-3">
                <div className="text-[#71717A]">Rating pace</div>
                <div className="text-[#FAFAFA] font-medium mt-0.5 truncate">
                  {provisional ? 'Calibrating' : honorBand.label}
                </div>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-3">
                <div className="text-[#71717A]">Today status</div>
                <div
                  className={`font-medium mt-0.5 ${
                    consistent
                      ? 'text-[#10B981]'
                      : state.isWarmupDay
                      ? 'text-[#38BDF8]'
                      : 'text-[#F59E0B]'
                  }`}
                >
                  {consistent
                    ? 'Consistent'
                    : state.isWarmupDay
                    ? 'Zero penalty'
                    : 'Missed if ended'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#17171C] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <MiniHonorRing score={displayedHonor} size={44} />
                  <div className="min-w-0">
                    <label
                      htmlFor="preview-honor-slider"
                      className="block text-[13px] font-semibold text-[#FAFAFA] leading-snug"
                    >
                      Preview Honor Water Level
                    </label>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-medium leading-none ${honorBand.pillClasses}`}
                      >
                        {honorBand.label}
                      </span>
                      <span className="num text-[12px] font-semibold text-[#FAFAFA]">
                        {displayedHonor} / 100
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <input
                id="preview-honor-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={displayedHonor}
                onChange={(e) => onChangePreviewHonor(Number(e.target.value))}
                className="w-full h-2 rounded-lg appearance-none bg-white/[0.12] accent-[#FAFAFA] cursor-pointer"
              />

              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[#71717A] leading-snug">
                  UI-only preview. Saved Honor stays {state.honor}.
                </p>
                {previewHonor !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangePreviewHonor(null);
                      showNotice('Honor preview reset to real score.');
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg border border-white/[0.1] bg-[#111114] hover:bg-[#1C1C22] active:scale-[0.97] text-[11px] font-medium text-[#FAFAFA] transition-ui cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Reset to real score
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#17171C] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-[#FAFAFA]">
                  Simulate Late-Night Sign-Up (10:00 PM)
                </p>
                <p className="text-[12px] text-[#A1A1AA] mt-0.5">
                  Enables Day 0 Warmup at 22:00 so morning habits move to tomorrow.
                </p>
              </div>
              <SwitchControl
                checked={lateNightActive}
                label="Simulate Late-Night Sign-Up (10:00 PM)"
                onToggle={() => {
                  onToggleLateNightSignup();
                  showNotice(
                    lateNightActive
                      ? 'Late-night simulation turned off.'
                      : 'Day 0 Warmup active at 10:00 PM.'
                  );
                }}
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onSimulateRollover(1);
                  showNotice('Simulated midnight rollover (+1 day).');
                }}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] active:scale-[0.97] text-[#09090B] text-[13px] font-semibold flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap"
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
                className="min-h-[44px] px-4 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] hover:bg-[#1C1C22] active:scale-[0.97] text-[#FAFAFA] text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
              >
                Skip +3 Days
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  showNotice('Local state reset.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#F43F5E]/35 bg-[#F43F5E]/10 hover:bg-[#F43F5E]/18 active:scale-[0.97] text-[#FB7185] text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 md:backdrop-blur-md p-4 overscroll-contain-sheet"
        >
          <div className="w-full max-w-xl obsidian-card rounded-2xl overflow-hidden animate-panel-in max-h-[90dvh] flex flex-col">
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between gap-4 shrink-0">
              <h2 id="import-catalog-title" className="text-[15px] font-semibold text-[#FAFAFA]">
                Import Custom Habit JSON
              </h2>
              <button
                type="button"
                onClick={() => setCatalogModalOpen(false)}
                aria-label="Close modal"
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#17171C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleImportCatalogSubmit} className="p-5 space-y-3.5 overflow-y-auto overscroll-contain-sheet">
              <p className="text-[12px] text-[#A1A1AA] leading-relaxed">
                Paste a JSON array of habits (min 3). Required keys per item:{' '}
                <span className="num text-[#FAFAFA]">id, pillar, tier (1 to 4), name, actionSpec</span>.
                Optional: <span className="num text-[#FAFAFA]">timeNeeded, timeWindow, coreBenefit, fixesProblem, contextTag</span>.
                Omitted <span className="num text-[#FAFAFA]">timeWindow</span> defaults to <span className="num text-[#FAFAFA]">anytime</span>.
              </p>

              <textarea
                rows={10}
                value={catalogJson}
                onChange={(e) => setCatalogJson(e.target.value)}
                placeholder={`[\n  {\n    "id": "H001",\n    "pillar": "Body & Energy",\n    "tier": 1,\n    "name": "Morning Water Glass",\n    "actionSpec": "Drink one glass of water on wake.",\n    "timeNeeded": "1 min",\n    "timeWindow": "morning"\n  }\n]`}
                className="num w-full rounded-xl border border-white/[0.08] bg-[#17171C] p-3.5 text-[12px] text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.24] resize-none"
              />

              {catalogError && (
                <p role="alert" className="text-[12px] font-medium text-[#FB7185]">
                  {catalogError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCatalogModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/[0.1] bg-[#17171C] text-[13px] font-medium text-[#FAFAFA] hover:bg-[#1C1C22] active:scale-[0.97] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] active:scale-[0.97] text-[13px] font-semibold text-[#09090B] cursor-pointer"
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
