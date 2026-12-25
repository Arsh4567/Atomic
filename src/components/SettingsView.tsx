import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  EyeOff,
  FastForward,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SunMedium,
  Upload,
} from 'lucide-react';
import { DEFAULT_HABITS_CATALOG, validateHabitsCatalogJson } from '../data/habitsCatalog';
import { isProvisional, isTodayConsistent, MAX_FREEZES } from '../engine/eloEngine';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { canAccess, type AuthRole } from '../services/permissions';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { CircadianPreferences, Habit, SyncStatus, ThemePreference, UserState } from '../types';
import { GoogleDriveSync } from './GoogleDriveSync';
import { getHonorBand, MiniHonorRing } from './HonorWaterRing';
import { SaveShieldRow } from './SaveShieldRow';
import { FeatureGate, GoogleGlyph } from './ui/FeatureGate';
import { ActionCheckButton } from './ui/ActionCheckButton';
import { Modal } from './ui/Modal';
import { PageHeader } from './ui/PageHeader';
import {
  isHapticsEnabled,
  setHapticsEnabled,
  supportsHaptics,
  triggerHaptic,
} from '../utils/haptics';

interface SettingsViewProps {
  state: UserState;
  phaseInfo: CircadianPhaseInfo;
  previewHonor: number | null;
  user?: SupabaseUserSummary | null;
  role?: AuthRole;
  syncStatus?: SyncStatus;
  syncError?: string | null;
  onSyncNow?: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onChangePreviewHonor: (value: number | null) => void;
  onUpdateCircadian: (patch: Partial<CircadianPreferences>) => void;
  onToggleMonkMode: () => void;
  onRerunOnboarding: () => void;
  onOpenDeepCalibration?: () => void;
  onReplaceCatalog: (habits: Habit[]) => void;
  onImportState: (nextState: UserState) => void;
  onSimulateRollover: (days?: number) => void;
  onToggleLateNightSignup: () => void;
  onResetAll: () => void;
}

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'monk', label: 'Monk' },
];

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
          ? 'bg-[var(--sage)] border-[var(--sage)]'
          : 'bg-[var(--elevated)] border-[var(--border-strong)]'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full shadow-sm block transition-transform duration-150 ease-out ${
          checked
            ? 'translate-x-5 bg-[var(--ink-on-accent)]'
            : 'translate-x-0 bg-[var(--ink-secondary)]'
        }`}
      />
    </button>
  );
}

export function SettingsView({
  state,
  phaseInfo,
  previewHonor,
  user = null,
  role = 'guest',
  syncStatus = 'guest',
  syncError = null,
  onSyncNow = () => {},
  onSignIn = () => {},
  onSignOut = () => {},
  onChangePreviewHonor,
  onUpdateCircadian,
  onToggleMonkMode,
  onRerunOnboarding,
  onOpenDeepCalibration = () => {},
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
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewSaves, setPreviewSaves] = useState<number>(MAX_FREEZES);
  const [hapticsSupported] = useState<boolean>(() => supportsHaptics);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const canManageCatalog = canAccess(role, 'catalog_import_export');

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    reader.onerror = () => {
      setSaveImportError('Could not read the selected file.');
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
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        title="Settings"
        action={
          feedback ? (
            <span
              role="status"
              className="inline-flex items-center px-3 py-1 rounded-full border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[12px] font-medium text-[var(--sage)]"
            >
              {feedback}
            </span>
          ) : undefined
        }
      />

      {/* Account & Supabase Cloud Sync */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4" data-testid="settings-account-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                Account
              </h2>
              {role === 'member' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--sage-border)] bg-[var(--sage-soft)] text-[10.5px] font-medium text-[var(--sage)]">
                  {syncStatus === 'syncing' ? (
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  ) : syncStatus === 'error' || syncStatus === 'offline' ? (
                    <CloudOff className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Cloud className="w-3 h-3" aria-hidden="true" />
                  )}
                  {syncStatus === 'syncing'
                    ? 'Syncing'
                    : syncStatus === 'synced'
                    ? 'Synced'
                    : syncStatus === 'offline'
                    ? 'Offline'
                    : syncStatus === 'error'
                    ? 'Sync issue'
                    : 'Connected'}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[var(--border)] bg-[var(--elevated)] text-[10.5px] font-medium text-[var(--ink-secondary)]">
                  Guest
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[var(--ink-secondary)] truncate">
              {user
                ? `${user.displayName}${user.email ? ` · ${user.email}` : ''}`
                : 'Sign in to sync across devices.'}
            </p>
            {syncError && role === 'member' && (
              <p role="alert" className="text-[11.5px] text-[var(--terracotta)]">
                {syncError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {role === 'member' ? (
              <>
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncStatus === 'syncing'}
                  className="min-h-[40px] px-3.5 rounded-xl calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sync now
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[40px] px-3.5 rounded-xl calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[38px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <GoogleGlyph className="w-4 h-4" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Circadian & Theme System */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ink)] flex items-center gap-2">
              <SunMedium className="w-4 h-4 text-[var(--sage)]" strokeWidth={1.9} aria-hidden="true" />
              Circadian &amp; Theme
            </h2>
            <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
              {phaseInfo.label} · {phaseInfo.hoursSinceWake}h since wake
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleMonkMode}
            aria-pressed={state.circadian.monkModeActive}
            data-testid="settings-monk-toggle"
            className={`min-h-[36px] px-3 rounded-xl border text-[12px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer whitespace-nowrap ${
              state.circadian.monkModeActive
                ? 'segment-active'
                : 'calm-btn-secondary'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.9} />
            {state.circadian.monkModeActive ? 'Monk on' : 'Monk mode'}
          </button>
        </div>

        {/* Theme selector */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
          {THEME_OPTIONS.map((opt) => {
            const active =
              !state.circadian.monkModeActive && state.circadian.themePreference === opt.id
                ? true
                : state.circadian.monkModeActive && opt.id === 'monk';
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`theme-btn-${opt.id}`}
                onClick={() => {
                  if (opt.id === 'monk') {
                    onUpdateCircadian({ themePreference: 'monk', monkModeActive: true });
                  } else {
                    onUpdateCircadian({ themePreference: opt.id, monkModeActive: false });
                  }
                }}
                aria-pressed={active}
                className={`min-h-[34px] px-2 rounded-lg text-[12px] font-medium transition-ui cursor-pointer whitespace-nowrap border ${
                  active
                    ? 'segment-active'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Wake & Bed times */}
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Wake time</span>
            <input
              type="time"
              value={state.circadian.wakeTime}
              onChange={(e) => onUpdateCircadian({ wakeTime: e.target.value })}
              className="calm-input num w-full min-h-[42px] rounded-xl px-3 text-[13px]"
            />
          </label>
          <label className="space-y-1.5 block">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Bedtime</span>
            <input
              type="time"
              value={state.circadian.bedTime}
              onChange={(e) => onUpdateCircadian({ bedTime: e.target.value })}
              className="calm-input num w-full min-h-[42px] rounded-xl px-3 text-[13px]"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-[13px] font-medium text-[var(--ink)]">Auto-shift to Dusk</p>
            <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">
              Switches to Dusk 2h before bedtime.
            </p>
          </div>
          <SwitchControl
            checked={state.circadian.autoCircadian}
            label="Toggle automatic Dusk shift before bedtime"
            onToggle={() => onUpdateCircadian({ autoCircadian: !state.circadian.autoCircadian })}
          />
        </div>
      </section>

      {/* Onboarding & Catalog */}
      <section className="obsidian-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Plan setup</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Calibrate focus and priority habits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDeepCalibration}
              className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-[var(--sage)]" />
              Calibrate
            </button>
            <button
              type="button"
              onClick={onRerunOnboarding}
              className="min-h-[44px] px-4 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-[var(--ink-secondary)]" />
              Re-run
            </button>
            {!confirmResetOpen ? (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[13px] font-medium text-[var(--terracotta)] transition-ui cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    onResetAll();
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--terracotta)] text-[13px] font-semibold text-[var(--ink-on-accent)] transition-ui cursor-pointer whitespace-nowrap"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(false)}
                  className="min-h-[44px] px-3 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--ink)]">
                Catalog (<span className="num">{state.catalog.length}</span>)
              </h2>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                Import your System JSON file.
              </p>
              {lastImportCount !== null && (
                <p className="text-[12px] font-medium text-[var(--sage)] mt-1.5">
                  Loaded {lastImportCount} daily habits
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
              <button
                type="button"
                disabled={!canManageCatalog}
                onClick={() => {
                  setCatalogError(null);
                  setCatalogModalOpen(true);
                }}
                className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl calm-btn-primary disabled:opacity-45 disabled:cursor-not-allowed text-[13px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Import Habit JSON
              </button>
              {canManageCatalog && state.catalog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onReplaceCatalog(DEFAULT_HABITS_CATALOG);
                    setLastImportCount(null);
                    showNotice('Cleared System habits');
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-secondary text-[12px] font-medium cursor-pointer whitespace-nowrap"
                >
                  Clear System
                </button>
              )}
            </div>
          </div>
          {!canManageCatalog && (
            <FeatureGate permission="catalog_import_export" onSignIn={onSignIn} compact />
          )}
        </div>
      </section>

      {/* Google Drive Sync & Code Snapshot */}
      {canManageCatalog && (
        <GoogleDriveSync
          state={state}
          onImportState={onImportState}
          onReplaceCatalog={onReplaceCatalog}
          onNotice={showNotice}
        />
      )}

      {/* Save Backup */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Backup</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Export or restore your JSON data.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
            <ActionCheckButton
              label="Export JSON"
              successLabel="Exported"
              variant="secondary"
              icon={<Download className="w-4 h-4 text-[var(--ink-secondary)]" />}
              onClick={handleExportSave}
              resetMs={1600}
              className="min-h-[44px] px-3.5 py-2 text-[13px] font-medium"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[var(--ink-secondary)]" />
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
          <p role="alert" className="text-[12px] font-medium text-[var(--terracotta)]">
            {saveImportError}
          </p>
        )}
      </section>

      {/* Haptic Feedback Preference */}
      <section className="obsidian-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Haptics</h2>
          <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
            {hapticsSupported
              ? 'Subtle vibration on actions.'
              : 'Not supported on this device.'}
          </p>
        </div>
        {hapticsSupported ? (
          <SwitchControl
            checked={hapticsOn}
            label="Toggle haptic feedback"
            onToggle={() => {
              const next = !hapticsOn;
              setHapticsOn(next);
              setHapticsEnabled(next);
              if (next) triggerHaptic(10);
            }}
          />
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex items-center px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--elevated)] text-[11px] font-medium text-[var(--ink-muted)] whitespace-nowrap shrink-0"
          >
            Unavailable
          </span>
        )}
      </section>

      {/* Developer Test Controls */}
      <section className="obsidian-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Developer controls</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Test rollovers, Saves, and Honor levels.
            </p>
          </div>
          <SwitchControl
            checked={devOpen}
            label="Toggle developer test controls"
            onToggle={() => setDevOpen((prev) => !prev)}
          />
        </div>

        {devOpen && (
          <div className="p-4 sm:p-5 pt-4 border-t border-[var(--border-subtle)] bg-[var(--inset-well)] space-y-4 animate-panel-in">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[var(--ink-muted)]">Active date</div>
                <div className="num text-[var(--ink)] font-medium mt-0.5">{state.today.date}</div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[var(--ink-muted)]">Mode</div>
                <div className="num text-[var(--ink)] font-medium mt-0.5">
                  {state.isWarmupDay
                    ? 'First day'
                    : `${state.daysElapsed}d (${provisional ? 'Prov.' : 'Est.'})`}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[var(--ink-muted)]">Rating pace</div>
                <div className="text-[var(--ink)] font-medium mt-0.5 truncate">
                  {provisional ? 'Calibrating' : honorBand.label}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="text-[var(--ink-muted)]">Today status</div>
                <div
                  className={`font-medium mt-0.5 ${
                    consistent
                      ? 'text-[var(--sage)]'
                      : state.isWarmupDay
                      ? 'text-[var(--slate)]'
                      : 'text-[var(--amber)]'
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

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <MiniHonorRing score={displayedHonor} size={44} />
                  <div className="min-w-0">
                    <label
                      htmlFor="preview-honor-slider"
                      className="block text-[13px] font-semibold text-[var(--ink)] leading-snug"
                    >
                      Preview Honor Water Level
                    </label>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-medium leading-none ${honorBand.pillClasses}`}
                      >
                        {honorBand.label}
                      </span>
                      <span className="num text-[12px] font-semibold text-[var(--ink)]">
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
                className="w-full h-2 rounded-lg appearance-none bg-[var(--elevated)] accent-[var(--sage)] cursor-pointer"
              />

              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                  UI-only preview. Saved Honor stays {state.honor}.
                </p>
                {previewHonor !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangePreviewHonor(null);
                      showNotice('Honor preview reset to real score.');
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg calm-btn-secondary text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Reset to real score
                  </button>
                )}
              </div>
            </div>

            <div
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
              data-testid="save-shield-preview"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-[13px] font-semibold text-[var(--ink)]">
                    Save Shield Preview
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Test spend, earn, and wave animations. Saved count stays {state.freezes}.
                  </p>
                </div>
                <span
                  data-testid="save-shield-preview-count"
                  className="num text-[13px] font-semibold text-[var(--ink)]"
                >
                  {previewSaves} / {MAX_FREEZES}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-0.5">
                <SaveShieldRow saves={previewSaves} max={MAX_FREEZES} interactive />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={previewSaves <= 0}
                    onClick={() => setPreviewSaves((s) => Math.max(0, s - 1))}
                    data-testid="preview-save-spend"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg calm-btn-secondary disabled:opacity-40 disabled:cursor-not-allowed text-[12px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Spend 1
                  </button>
                  <button
                    type="button"
                    disabled={previewSaves >= MAX_FREEZES}
                    onClick={() => setPreviewSaves((s) => Math.min(MAX_FREEZES, s + 1))}
                    data-testid="preview-save-earn"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--slate-border)] bg-[var(--slate-soft)] disabled:opacity-40 disabled:cursor-not-allowed text-[12px] font-medium text-[var(--slate)] cursor-pointer whitespace-nowrap"
                  >
                    Earn 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSaves(MAX_FREEZES)}
                    data-testid="preview-save-reset"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg calm-btn-secondary text-[12px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--ink)]">
                  Simulate Late-Night Sign-Up (10:00 PM)
                </p>
                <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5">
                  Moves morning tasks to tomorrow and triggers Phase-3 Dusk.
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
                      : 'Moves morning tasks to tomorrow at 10:00 PM.'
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
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] active:scale-[0.97] text-[var(--amber)] text-[13px] font-semibold flex items-center justify-center gap-2 transition-ui cursor-pointer whitespace-nowrap"
              >
                <FastForward className="w-4 h-4" />
                Simulate End of Day
              </button>

              <button
                type="button"
                onClick={() => {
                  onSimulateRollover(3);
                  showNotice('Simulated 3 consecutive day rollovers.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer whitespace-nowrap"
              >
                Skip +3 Days
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirmResetOpen) {
                    setConfirmResetOpen(false);
                    onResetAll();
                  } else {
                    setConfirmResetOpen(true);
                    showNotice('Tap again to confirm wiping all local data.');
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] active:scale-[0.97] text-[var(--terracotta)] text-[13px] font-medium transition-ui cursor-pointer whitespace-nowrap"
              >
                {confirmResetOpen ? 'Confirm Wipe Save' : 'Wipe Save'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Catalog JSON Import Modal */}
      <Modal
        open={catalogModalOpen}
        onClose={() => setCatalogModalOpen(false)}
        titleId="import-catalog-title"
        title="Import Custom Habit JSON"
        maxWidthClass="sm:max-w-xl"
      >
        <form onSubmit={handleImportCatalogSubmit} className="space-y-3.5">
          <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
            Paste a JSON array of habits (min 3). Required keys per item:{' '}
            <span className="num text-[var(--ink)]">id, pillar, tier (1 to 4), name, actionSpec</span>.
            Optional: <span className="num text-[var(--ink)]">timeNeeded, timeWindow, coreBenefit, fixesProblem, contextTag</span>.
            Omitted <span className="num text-[var(--ink)]">timeWindow</span> defaults to <span className="num text-[var(--ink)]">anytime</span>.
          </p>

          <textarea
            rows={10}
            value={catalogJson}
            onChange={(e) => setCatalogJson(e.target.value)}
            aria-label="Habit catalog JSON array"
            placeholder={`[\n  {\n    "id": "H001",\n    "pillar": "Body & Energy",\n    "tier": 1,\n    "name": "Morning Water Glass",\n    "actionSpec": "Drink one glass of water on wake.",\n    "timeNeeded": "1 min",\n    "timeWindow": "morning"\n  }\n]`}
            className="calm-input num w-full rounded-xl p-3.5 text-[12px] resize-none"
          />

          {catalogError && (
            <p role="alert" className="text-[12px] font-medium text-[var(--terracotta)]">
              {catalogError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCatalogModalOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer"
            >
              Validate &amp; Replace Catalog
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
