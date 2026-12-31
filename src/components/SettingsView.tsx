import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, Moon, SunMedium } from 'lucide-react';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { usePwaInstall } from '../hooks/usePwaInstall';
import type { AuthRole } from '../services/permissions';
import {
  loadReminderPrefs,
  requestReminderPermission,
  saveReminderPrefs,
  sendHabitNotification,
  supportsAppBadge,
  supportsNotifications,
  type DailyReminderPrefs,
} from '../services/reminders';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { CircadianPreferences, SyncStatus, UserState } from '../types';
import { isHapticsEnabled, setHapticsEnabled, supportsHaptics, triggerHaptic } from '../utils/haptics';
import { Modal } from './ui/Modal';

interface SettingsViewProps {
  state: UserState;
  phaseInfo: CircadianPhaseInfo;
  user: SupabaseUserSummary | null;
  role: AuthRole;
  syncStatus: SyncStatus;
  syncError: string | null;
  onSyncNow: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateCircadian: (patch: Partial<CircadianPreferences>) => void;
  onRerunOnboarding: () => void;
  onPreviewOutstandTour?: () => void;
  onImportState: (nextState: UserState) => void;
  onResetAll: () => void;
  onDeleteAccount: () => Promise<{ ok: boolean; error: string | null }>;
}

const BUTTON = 'min-h-[44px] px-4 rounded-xl text-[14px] font-medium cursor-pointer shrink-0 disabled:opacity-50';

const SYNC_TEXT: Record<SyncStatus, string> = {
  guest: 'Not signed in',
  idle: 'Waiting to sync',
  syncing: 'Saving…',
  synced: 'Everything is backed up',
  offline: 'Offline. Changes will sync later',
  error: 'Not synced yet',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="text-[14px] font-semibold text-[var(--ink-secondary)] px-1">{title}</h2>
      <div className="calm-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">{children}</div>
    </section>
  );
}

function Row({
  title,
  text,
  stack = false,
  children,
}: {
  title: string;
  text?: ReactNode;
  /** Put the controls below the text on phones */
  stack?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`px-4 sm:px-5 py-3.5 min-h-[64px] flex justify-between ${
        stack ? 'flex-col gap-3 sm:flex-row sm:items-center sm:gap-4' : 'items-center gap-4'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[15px] font-medium text-[var(--ink)]">{title}</p>
        {text && <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">{text}</p>}
      </div>
      {children}
    </div>
  );
}

function Switch({ checked, label, onToggle }: { checked: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="h-11 flex items-center shrink-0 cursor-pointer"
    >
      <span
        className={`h-7 w-12 rounded-full border p-0.5 flex items-center transition-colors duration-150 ${
          checked
            ? 'bg-[var(--amber)] border-[var(--amber)]'
            : 'bg-[var(--elevated)] border-[var(--ink-muted)]'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full block transition-transform duration-150 ease-out ${
            checked ? 'translate-x-5 bg-[var(--ink-on-accent)]' : 'bg-[var(--ink-muted)]'
          }`}
        />
      </span>
    </button>
  );
}

export function SettingsView({
  state,
  phaseInfo,
  user,
  role,
  syncStatus,
  syncError,
  onSyncNow,
  onSignIn,
  onSignOut,
  onUpdateCircadian,
  onRerunOnboarding,
  onPreviewOutstandTour,
  onImportState,
  onResetAll,
  onDeleteAccount,
}: SettingsViewProps) {
  const pwa = usePwaInstall();
  const [notice, setNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<UserState | null>(null);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const [prefs, setPrefs] = useState<DailyReminderPrefs>(() => loadReminderPrefs());
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const isMember = role === 'member';
  const isLight = phaseInfo.resolvedTheme === 'daylight';

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    },
    []
  );

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };

  const updatePrefs = (patch: Partial<DailyReminderPrefs>) => {
    // Re-read first: the reminder check may have stored "sent today" since this screen opened
    const next = { ...loadReminderPrefs(), ...patch };
    setPrefs(next);
    saveReminderPrefs(next);
  };

  const toggleReminders = async () => {
    setReminderMsg(null);
    if (!prefs.enabled) {
      const perm = await requestReminderPermission();
      if (perm !== 'granted') {
        setReminderMsg('Notifications are blocked. Allow them for this site in your browser settings.');
        return;
      }
    }
    updatePrefs({ enabled: !prefs.enabled });
  };

  const testReminder = async () => {
    const res = await sendHabitNotification('EloHabit', 'Reminders work on this device.');
    setReminderMsg(res.ok ? 'Test sent.' : res.reason ?? 'Could not send a notification.');
  };

  const exportBackup = () => {
    const url = URL.createObjectURL(new Blob([exportUserStateJson(state)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `elohabit-backup-${state.today.date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Backup downloaded');
  };

  const readBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onerror = () => setImportError('Could not read that file.');
    reader.onload = () => {
      const parsed = importUserStateJson(String(reader.result ?? ''));
      if (!parsed.valid || !parsed.state) {
        setImportError(parsed.error || 'This is not an EloHabit backup.');
        return;
      }
      setPendingImport(parsed.state);
    };
    reader.readAsText(file);
  };

  const closeConfirm = () => {
    if (deleting) return;
    setConfirm(null);
    setDeleteText('');
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    const res = await onDeleteAccount();
    setDeleting(false);
    if (!res.ok) setDeleteError(res.error ?? 'Could not delete the account. Try again.');
    else setConfirm(null);
  };

  const themeButton = (light: boolean) => (
    <button
      type="button"
      data-testid={light ? 'theme-btn-daylight' : 'theme-btn-dusk'}
      aria-pressed={isLight === light}
      onClick={() =>
        onUpdateCircadian({
          themePreference: light ? 'daylight' : 'dusk',
          autoCircadian: false,
          monkModeActive: false,
          shutdownDuskDate: null,
        })
      }
      className={`min-h-[40px] px-3.5 rounded-lg text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-ui cursor-pointer border ${
        isLight === light ? 'segment-active' : 'border-transparent text-[var(--ink-secondary)]'
      }`}
    >
      {light ? <SunMedium className={`w-4 h-4 ${isLight === light ? "text-[var(--amber)]" : ""}`} aria-hidden="true" /> : <Moon className={`w-4 h-4 ${isLight === light ? "text-[var(--amber)]" : ""}`} aria-hidden="true" />}
      {light ? 'Light' : 'Dark'}
    </button>
  );

  return (
    <div className="space-y-7 animate-panel-in">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-[26px] font-bold text-[var(--ink)]">Settings</h1>
        <span role="status" className="text-[13px] font-medium text-[var(--sage-strong)]">
          {notice}
        </span>
      </header>

      <Section title="Account">
        {isMember ? (
          <>
            <Row title={user?.displayName || 'Signed in'} text={user?.email} />
            <Row title="Cloud backup" text={syncStatus === 'error' && syncError ? syncError : SYNC_TEXT[syncStatus]}>
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing'}
                className={`${BUTTON} calm-btn-secondary inline-flex items-center gap-2`}
              >
                {syncStatus === 'syncing' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                Sync now
              </button>
            </Row>
            <Row title="Sign out" text="Removes your data from this device. It stays in your account.">
              <button type="button" onClick={onSignOut} className={`${BUTTON} calm-btn-secondary`}>
                Sign out
              </button>
            </Row>
          </>
        ) : (
          <Row title="You are using EloHabit as a guest" text="Sign in to back up your progress and use it on other devices.">
            <button type="button" onClick={onSignIn} className={`${BUTTON} calm-btn-primary`}>
              Sign in
            </button>
          </Row>
        )}
      </Section>

      <Section title="Look and feel">
        <Row title="Theme">
          <div className="flex p-1 rounded-xl bg-[var(--inset-well)] border border-[var(--border)]">
            {themeButton(true)}
            {themeButton(false)}
          </div>
        </Row>
        <Row title="Sleep times" text="When you usually wake up and go to bed" stack>
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <input
              type="time"
              aria-label="Wake-up time"
              value={state.circadian.wakeTime}
              onChange={(e) => e.target.value && onUpdateCircadian({ wakeTime: e.target.value })}
              className="calm-input num rounded-xl px-3 min-h-[44px] text-[14px]"
            />
            <input
              type="time"
              aria-label="Bedtime"
              value={state.circadian.bedTime}
              onChange={(e) => e.target.value && onUpdateCircadian({ bedTime: e.target.value })}
              className="calm-input num rounded-xl px-3 min-h-[44px] text-[14px]"
            />
          </div>
        </Row>
        {supportsHaptics && (
          <Row title="Vibration" text="A short buzz when you light a lamp or finish a focus block">
            <Switch
              checked={hapticsOn}
              label="Vibration"
              onToggle={() => {
                const next = !hapticsOn;
                setHapticsOn(next);
                setHapticsEnabled(next);
                if (next) triggerHaptic(10);
              }}
            />
          </Row>
        )}
        {onPreviewOutstandTour && (
          <Row
            title="Outstand tutorial"
            text="Replay the cloud reveal and guide animations anytime."
          >
            <button
              type="button"
              data-testid="preview-outstand-btn"
              onClick={onPreviewOutstandTour}
              className={`${BUTTON} calm-btn-secondary`}
            >
              Preview
            </button>
          </Row>
        )}
      </Section>

      <Section title="Reminders">
        {supportsNotifications() ? (
          <>
            <Row
              title="Roadmap reminders"
              text="They only work reliably while EloHabit is open. Installed on Android, it may also remind you in the background."
            >
              <Switch checked={prefs.enabled} label="Roadmap reminders" onToggle={() => void toggleReminders()} />
            </Row>
            {prefs.enabled && (
              <>
                <Row title="Morning" text="A calm nudge to start the day on your road">
                  <input
                    type="time"
                    aria-label="Morning reminder time"
                    value={prefs.time}
                    onChange={(e) => e.target.value && updatePrefs({ time: e.target.value, lastSentDate: null })}
                    className="calm-input num rounded-xl px-3 min-h-[44px] text-[14px]"
                  />
                </Row>
                <Row title="Evening" text="Only if today's check-in is still open">
                  <div className="flex items-center gap-3 shrink-0">
                    {prefs.eveningEnabled && (
                      <input
                        type="time"
                        aria-label="Evening reminder time"
                        value={prefs.eveningTime}
                        onChange={(e) =>
                          e.target.value && updatePrefs({ eveningTime: e.target.value, lastEveningSentDate: null })
                        }
                        className="calm-input num rounded-xl px-3 min-h-[44px] text-[14px]"
                      />
                    )}
                    <Switch
                      checked={prefs.eveningEnabled}
                      label="Evening reminder"
                      onToggle={() => updatePrefs({ eveningEnabled: !prefs.eveningEnabled })}
                    />
                  </div>
                </Row>
                <Row title="Check that it works">
                  <button type="button" onClick={() => void testReminder()} className={`${BUTTON} calm-btn-secondary`}>
                    Send a test
                  </button>
                </Row>
              </>
            )}
            <Row title="Focus timer finished" text="Tell me when a session ends">
              <Switch
                checked={prefs.focusAlertEnabled}
                label="Focus timer finished"
                onToggle={() => updatePrefs({ focusAlertEnabled: !prefs.focusAlertEnabled })}
              />
            </Row>
          </>
        ) : (
          <Row title="Not available here" text="This browser does not support notifications." />
        )}
        {supportsAppBadge() && (
          <Row title="Number on the app icon" text="Shows when today's roadmap check-in is still open">
            <Switch
              checked={prefs.appBadgeEnabled}
              label="Number on the app icon"
              onToggle={() => updatePrefs({ appBadgeEnabled: !prefs.appBadgeEnabled })}
            />
          </Row>
        )}
        {reminderMsg && (
          <p role="status" className="px-4 sm:px-5 py-3 text-[13px] text-[var(--ink-secondary)]">
            {reminderMsg}
          </p>
        )}
      </Section>

      <Section title="App and data">
        {!pwa.isInstalled && (
          <Row
            title="Install EloHabit"
            text={
              pwa.canPromptInstall
                ? 'Opens full screen, works offline, and uses the latest icon.'
                : pwa.iosGuideAvailable
                  ? 'Tap Share in Safari, then choose “Add to Home Screen”.'
                  : 'Tap your browser menu (⋮) and choose “Install app” or “Add to Home Screen”.'
            }
          >
            {pwa.canPromptInstall && (
              <button
                type="button"
                onClick={() => {
                  void pwa.promptInstall().then((outcome) => {
                    if (outcome === 'accepted') {
                      setNotice('EloHabit installed.');
                    } else if (outcome === 'dismissed') {
                      setNotice('Install cancelled. You can install anytime from here or your browser menu.');
                    } else {
                      setNotice('Use your browser menu → “Install app” or “Add to Home Screen”.');
                    }
                  });
                }}
                className={`${BUTTON} calm-btn-primary`}
              >
                Install
              </button>
            )}
          </Row>
        )}
        <Row
          title="Refresh app &amp; icons"
          text="Updates EloHabit and clears old cached icons without touching your saved data."
        >
          <button
            type="button"
            onClick={() => {
              void (async () => {
                setNotice('Refreshing app…');
                try {
                  if ('caches' in window) {
                    const keys = await caches.keys();
                    await Promise.all(
                      keys.filter((k) => k.startsWith('elohabit-shell')).map((k) => caches.delete(k))
                    );
                  }
                  if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
                  }
                } catch {
                  // Ignore cache/SW cleanup errors and reload anyway
                }
                window.location.reload();
              })();
            }}
            className={`${BUTTON} calm-btn-secondary`}
          >
            Refresh
          </button>
        </Row>
        <Row title="Start a new quit road" text="Pick a new quit target and build a fresh 90-day road in Neuron">
          <button type="button" onClick={onRerunOnboarding} className={`${BUTTON} calm-btn-secondary`}>
            Start
          </button>
        </Row>
        <Row title="Backup file" text="Voice recordings are not included" stack>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={exportBackup} className={`${BUTTON} calm-btn-secondary`}>
              Download
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`${BUTTON} calm-btn-secondary`}
            >
              Restore
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={readBackup}
              className="hidden"
              aria-label="Backup file"
            />
          </div>
        </Row>
        {importError && (
          <p role="alert" className="px-4 sm:px-5 py-3 text-[13px] text-[var(--terracotta)]">
            {importError}
          </p>
        )}
      </Section>

      <Section title="Delete">
        <Row title="Reset progress" text="Clears habits, history, streak and Elo">
          <button
            type="button"
            onClick={() => setConfirm('reset')}
            className={`${BUTTON} calm-btn-danger`}
          >
            Reset
          </button>
        </Row>
        {isMember && (
          <Row title="Delete account" text="Removes your account and everything in it">
            <button
              type="button"
              onClick={() => setConfirm('delete')}
              className={`${BUTTON} calm-btn-danger`}
            >
              Delete
            </button>
          </Row>
        )}
      </Section>

      <Modal
        open={pendingImport !== null}
        onClose={() => setPendingImport(null)}
        titleId="restore-title"
        title="Replace your current progress?"
      >
        <p className="text-[14px] text-[var(--ink-secondary)]">
          This backup is from {pendingImport?.today.date}, with {Math.round(pendingImport?.elo ?? 0)} Elo and a{' '}
          {pendingImport?.streak ?? 0}-day streak. It replaces what you have now
          {isMember ? ', on all your devices' : ''}.
        </p>
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={() => setPendingImport(null)} className={`${BUTTON} calm-btn-secondary`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (pendingImport) onImportState(pendingImport);
              setPendingImport(null);
              showNotice('Backup restored');
            }}
            className={`${BUTTON} calm-btn-primary`}
          >
            Restore backup
          </button>
        </div>
      </Modal>

      <Modal
        open={confirm === 'reset'}
        onClose={closeConfirm}
        titleId="reset-title"
        title="Reset all progress?"
      >
        <p className="text-[14px] text-[var(--ink-secondary)]">
          Your habits, history, streak, Elo and notes are deleted{isMember ? ' from all your devices' : ''}. Download a
          backup first if you may want them later.
        </p>
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={closeConfirm} className={`${BUTTON} calm-btn-secondary`}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirm(null);
              onResetAll();
            }}
            className={`${BUTTON} bg-[var(--terracotta)] text-[var(--ink-on-accent)] font-semibold`}
          >
            Reset progress
          </button>
        </div>
      </Modal>

      <Modal
        open={confirm === 'delete'}
        onClose={closeConfirm}
        titleId="delete-title"
        title="Delete your account?"
      >
        <p className="text-[14px] text-[var(--ink-secondary)]">
          Your account, progress, recordings, friends and messages are deleted for good. This cannot be undone.
        </p>
        <div>
          <label htmlFor="delete-confirm" className="block text-[13.5px] text-[var(--ink-secondary)] mb-1.5">
            Type DELETE to confirm
          </label>
          <input
            id="delete-confirm"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            value={deleteText}
            onChange={(e) => setDeleteText(e.target.value)}
            className="calm-input w-full min-h-[46px] rounded-xl px-3 text-[14px]"
          />
        </div>
        {deleteError && (
          <p role="alert" className="text-[13px] text-[var(--terracotta)]">
            {deleteError}
          </p>
        )}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={closeConfirm} disabled={deleting} className={`${BUTTON} calm-btn-secondary`}>
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting || deleteText.trim().toUpperCase() !== 'DELETE'}
            onClick={() => void confirmDelete()}
            className={`${BUTTON} bg-[var(--terracotta)] text-[var(--ink-on-accent)] font-semibold`}
          >
            {deleting ? 'Deleting…' : 'Delete account'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
