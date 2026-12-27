import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Bell,
  Smartphone,
  SunMedium,
  Upload,
} from 'lucide-react';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { usePwaInstall } from '../hooks/usePwaInstall';
import {
  getNotificationPermission,
  loadReminderPrefs,
  requestReminderPermission,
  saveReminderPrefs,
  sendHabitNotification,
  supportsAppBadge,
  supportsNotifications,
  updateAppIconBadge,
  type DailyReminderPrefs,
} from '../services/reminders';
import type { AuthRole } from '../services/permissions';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { CircadianPreferences, Habit, SyncStatus, UserState } from '../types';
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
  user = null,
  role = 'guest',
  syncStatus = 'guest',
  syncError = null,
  onSyncNow,
  onSignIn,
  onSignOut,
  onUpdateCircadian,
  onRerunOnboarding,
  onImportState,
  onResetAll,
}: SettingsViewProps) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const pwa = usePwaInstall();
  const [reminderPrefs, setReminderPrefs] = useState<DailyReminderPrefs>(() => loadReminderPrefs());
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const handleToggleReminder = async () => {
    setReminderMsg(null);
    if (!reminderPrefs.enabled) {
      const perm = await requestReminderPermission();
      if (perm !== 'granted') {
        setReminderMsg(
          perm === 'unsupported'
            ? 'This browser does not support notifications.'
            : 'Please allow notifications in your browser settings first.'
        );
        return;
      }
      const next: DailyReminderPrefs = { ...reminderPrefs, enabled: true };
      setReminderPrefs(next);
      saveReminderPrefs(next);
      setReminderMsg(`Daily reminder set for ${next.time}.`);
    } else {
      const next: DailyReminderPrefs = { ...reminderPrefs, enabled: false };
      setReminderPrefs(next);
      saveReminderPrefs(next);
      setReminderMsg('Daily reminders turned off.');
    }
  };

  const handleChangeReminderTime = (newTime: string) => {
    const next: DailyReminderPrefs = { ...reminderPrefs, time: newTime, lastSentDate: null };
    setReminderPrefs(next);
    saveReminderPrefs(next);
    setReminderMsg(`Reminder time updated to ${newTime}.`);
  };

  const handleTestReminder = async () => {
    setReminderMsg('Sending test notification...');
    const perm = await requestReminderPermission();
    if (perm !== 'granted') {
      setReminderMsg(
        perm === 'unsupported'
          ? 'This browser does not support notifications.'
          : 'Allow notifications in your browser to test reminders.'
      );
      return;
    }
    const res = await sendHabitNotification(
      'EloHabit Reminder Test',
      'Your daily habit reminders are working smoothly.'
    );
    setReminderMsg(
      res.ok
        ? 'Test notification sent!'
        : res.reason || 'Could not send notification on this browser.'
    );
  };
  const hapticsSupported = supportsHaptics;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const handleExportBackup = () => {
    const json = exportUserStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elohabit-backup-${state.today.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Backup downloaded');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = importUserStateJson(String(reader.result ?? ''));
      if (!parsed.valid || !parsed.state) {
        setImportError(parsed.error || 'Invalid backup file.');
        return;
      }
      onImportState(parsed.state);
      showNotice('Backup restored');
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <header className="pt-1 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[var(--ink)]">
            Settings
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
            Theme, account sync, and backups.
          </p>
        </div>

        {notice && (
          <span
            role="status"
            className="px-3 py-1 rounded-full bg-[var(--sage-soft)] border border-[var(--sage-border)] text-[var(--sage-strong)] text-[12px] font-medium"
          >
            {notice}
          </span>
        )}
      </header>

      {/* Appearance (Light / Dark Mode) */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-[14.5px] font-semibold text-[var(--ink)] flex items-center gap-2">
            {phaseInfo.resolvedTheme === 'dusk' ? (
              <Moon className="w-4 h-4 text-[var(--sage)]" strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <SunMedium className="w-4 h-4 text-[var(--sage)]" strokeWidth={1.9} aria-hidden="true" />
            )}
            Appearance
          </h2>
          <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
            Pick Light or Dark mode. Both stay smooth and clean on every screen.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
          <button
            type="button"
            data-testid="theme-btn-daylight"
            onClick={() =>
              onUpdateCircadian({
                themePreference: 'daylight',
                autoCircadian: false,
                monkModeActive: false,
                shutdownDuskDate: null,
              })
            }
            aria-pressed={phaseInfo.resolvedTheme === 'daylight'}
            className={`min-h-[40px] px-3 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-ui cursor-pointer border ${
              phaseInfo.resolvedTheme === 'daylight'
                ? 'segment-active'
                : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <SunMedium className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
            Light Mode
          </button>

          <button
            type="button"
            data-testid="theme-btn-dusk"
            onClick={() =>
              onUpdateCircadian({
                themePreference: 'dusk',
                autoCircadian: false,
                monkModeActive: false,
                shutdownDuskDate: null,
              })
            }
            aria-pressed={phaseInfo.resolvedTheme !== 'daylight'}
            className={`min-h-[40px] px-3 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-ui cursor-pointer border ${
              phaseInfo.resolvedTheme !== 'daylight'
                ? 'segment-active'
                : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Moon className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
            Dark Mode
          </button>
        </div>
      </section>

      {/* Phone App, Home Screen Shortcuts & Smart Alerts */}
      <section className="calm-card rounded-2xl p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold text-[var(--ink)] flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--sage-strong)]" aria-hidden="true" />
            Phone App, Shortcuts &amp; Smart Alerts
          </h2>
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            Install EloHabit on your phone for instant 1-tap Home Screen shortcuts, offline launch, and smart Morning + Streak-Saver alerts.
          </p>
        </div>

        {/* Install App Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/brand-logo.webp"
              alt=""
              aria-hidden="true"
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-[var(--ink)]">
                {pwa.isInstalled ? 'Installed on your device' : 'Install on Home Screen'}
              </p>
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                {pwa.isInstalled
                  ? 'Full-screen app mode active. Long-press the app icon for instant shortcuts.'
                  : pwa.canPromptInstall
                  ? 'Install with 1 tap for full-screen speed and Home Screen shortcuts.'
                  : 'Open your browser menu and tap "Install app" or "Add to Home screen".'}
              </p>
            </div>
          </div>
          {pwa.canPromptInstall && (
            <button
              type="button"
              onClick={() => void pwa.promptInstall()}
              className="min-h-[34px] px-3.5 rounded-xl calm-btn-primary text-[12px] font-semibold cursor-pointer shrink-0"
            >
              Install App
            </button>
          )}
        </div>

        {/* Android Home Screen Long-Press Shortcuts Preview */}
        <div className="p-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border)] space-y-2.5">
          <p className="text-[12px] font-semibold text-[var(--ink)]">
            1-Tap Home Screen Shortcuts (Long-Press App Icon)
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'Rewire', sub: 'Break habits', icon: '/icons/shortcuts/urge-sos.png' },
              { label: 'Focus Timer', sub: 'Deep sprint', icon: '/icons/shortcuts/focus.png' },
              { label: 'Today', sub: 'Habit list', icon: '/icons/shortcuts/today.png' },
              { label: 'Profile', sub: 'Friends & chat', icon: '/icons/shortcuts/profile.png' },
            ].map((sc) => (
              <div
                key={sc.label}
                className="flex items-center gap-2 p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
              >
                <img src={sc.icon} alt="" className="w-7 h-7 rounded-lg object-contain shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold text-[var(--ink)] truncate">{sc.label}</p>
                  <p className="text-[10px] text-[var(--ink-muted)] truncate">{sc.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Smart Alerts Controls */}
        {supportsNotifications() && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[13.5px] font-medium text-[var(--ink)] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[var(--amber)]" aria-hidden="true" />
                  Smart Habit Alerts
                </p>
                <p className="text-[11.5px] text-[var(--ink-muted)]">
                  Permission: {getNotificationPermission()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleReminder()}
                className={`min-h-[34px] px-3.5 rounded-xl text-[12px] font-semibold cursor-pointer transition-ui ${
                  reminderPrefs.enabled ? 'calm-btn-primary' : 'calm-btn-secondary'
                }`}
              >
                {reminderPrefs.enabled ? 'On' : 'Off'}
              </button>
            </div>

            {reminderPrefs.enabled && (
              <div className="space-y-2.5 p-3.5 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
                {/* Morning Kickoff */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[var(--ink)]">Morning Kickoff</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">Gentle push to win your first habit</p>
                  </div>
                  <input
                    type="time"
                    value={reminderPrefs.time}
                    onChange={(e) => handleChangeReminderTime(e.target.value)}
                    className="calm-input rounded-lg px-2.5 py-1 text-[12.5px] font-semibold"
                  />
                </div>

                {/* Evening Streak-Saver */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[var(--ink)]">Evening Streak-Saver</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">Only pings if habits are still left before midnight</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {reminderPrefs.eveningEnabled && (
                      <input
                        type="time"
                        value={reminderPrefs.eveningTime}
                        onChange={(e) => {
                          const next = { ...reminderPrefs, eveningTime: e.target.value };
                          setReminderPrefs(next);
                          saveReminderPrefs(next);
                        }}
                        className="calm-input rounded-lg px-2.5 py-1 text-[12.5px] font-semibold"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...reminderPrefs, eveningEnabled: !reminderPrefs.eveningEnabled };
                        setReminderPrefs(next);
                        saveReminderPrefs(next);
                      }}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                        reminderPrefs.eveningEnabled ? 'calm-btn-primary' : 'calm-btn-secondary'
                      }`}
                    >
                      {reminderPrefs.eveningEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>

                {/* Focus Complete & App Icon Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...reminderPrefs, focusAlertEnabled: !reminderPrefs.focusAlertEnabled };
                        setReminderPrefs(next);
                        saveReminderPrefs(next);
                      }}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${
                        reminderPrefs.focusAlertEnabled ? 'calm-btn-primary' : 'calm-btn-secondary'
                      }`}
                    >
                      Focus Done Alert: {reminderPrefs.focusAlertEnabled ? 'On' : 'Off'}
                    </button>
                    {supportsAppBadge() && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...reminderPrefs, appBadgeEnabled: !reminderPrefs.appBadgeEnabled };
                          setReminderPrefs(next);
                          saveReminderPrefs(next);
                          void updateAppIconBadge(next.appBadgeEnabled ? state.assignedHabitIds.length : 0);
                        }}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${
                          reminderPrefs.appBadgeEnabled ? 'calm-btn-primary' : 'calm-btn-secondary'
                        }`}
                      >
                        Icon Badge: {reminderPrefs.appBadgeEnabled ? 'On' : 'Off'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Instant Test Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => void handleTestReminder()}
                    className="min-h-[32px] px-3 rounded-lg calm-btn-secondary text-[12px] font-medium cursor-pointer"
                  >
                    Test Morning Alert
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await sendHabitNotification(
                        'Streak-Saver Warning',
                        '2 habits left before midnight. Tap to protect your streak!',
                        { url: '/today', tag: 'elohabit-test-evening', urgent: true }
                      );
                      setReminderMsg(res.ok ? 'Streak-Saver test sent!' : (res.reason ?? 'Could not send test.'));
                    }}
                    className="min-h-[32px] px-3 rounded-lg calm-btn-secondary text-[12px] font-medium cursor-pointer"
                  >
                    Test Streak-Saver
                  </button>
                </div>
              </div>
            )}

            {reminderMsg && (
              <p className="text-[12px] text-[var(--sage-strong)] font-medium">{reminderMsg}</p>
            )}
          </div>
        )}
      </section>

      {/* Account & Cloud Sync */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {role === 'member' ? (
              <Cloud className="w-4 h-4 text-[var(--sage)] mt-1 shrink-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-[var(--ink-muted)] mt-1 shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="text-[14.5px] font-semibold text-[var(--ink)]">
                {role === 'member' ? user?.displayName || 'Signed in' : 'Guest Mode'}
              </h2>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5 truncate">
                {role === 'member'
                  ? user?.email || 'Your progress syncs automatically.'
                  : 'Sign in to back up your streak and Elo across devices.'}
              </p>
              {syncError && (
                <p className="text-[12px] text-[var(--terracotta)] mt-1">{syncError}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {role === 'member' ? (
              <>
                {onSyncNow && (
                  <button
                    type="button"
                    onClick={onSyncNow}
                    disabled={syncStatus === 'syncing'}
                    className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {syncStatus === 'syncing' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync now
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                )}
              </>
            ) : (
              onSignIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[38px] px-4 rounded-xl calm-btn-primary text-[13px] font-semibold cursor-pointer"
                >
                  Sign in
                </button>
              )
            )}
          </div>
        </div>
      </section>

      {/* Vibration / Haptics */}
      {hapticsSupported && (
        <section className="calm-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[var(--ink)]">Touch Vibration</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Gentle vibration when you finish a habit.
            </p>
          </div>
          <SwitchControl
            checked={hapticsOn}
            label="Toggle vibration feedback"
            onToggle={() => {
              const next = !hapticsOn;
              setHapticsOn(next);
              setHapticsEnabled(next);
              if (next) triggerHaptic(10);
            }}
          />
        </section>
      )}

      {/* Setup & Backups */}
      <section className="calm-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[var(--ink)]">Re-run 3-step setup</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Change your main goal or daily habit pace anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onRerunOnboarding}
            className="min-h-[38px] px-4 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Re-run setup
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[14.5px] font-semibold text-[var(--ink)]">Backup data</h2>
              <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
                Download or restore a local copy of your progress.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Restore
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
                aria-hidden="true"
              />
            </div>
          </div>
          {importError && (
            <p className="text-[12px] text-[var(--terracotta)]">{importError}</p>
          )}
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[var(--terracotta)]">Reset everything</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              Clears all habits, streak, and Elo on this account.
            </p>
          </div>
          {!confirmResetOpen ? (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] text-[var(--terracotta)] text-[12.5px] font-semibold cursor-pointer shrink-0"
            >
              Reset data
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  onResetAll();
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[12.5px] font-semibold cursor-pointer"
              >
                Yes, reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[38px] px-3.5 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
