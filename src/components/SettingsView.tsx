import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bell, CheckCircle2, Download, Loader2, Moon, SunMedium } from 'lucide-react';
import type { AlarmController } from '../hooks/useAlarms';
import type { CircadianPhaseInfo } from '../hooks/useCircadianTheme';
import { usePwaInstall } from '../hooks/usePwaInstall';
import type { AuthRole } from '../services/permissions';
import {
  getNotificationPermission,
  isIosDevice,
  isPeriodicSyncRegistered,
  loadReminderPrefs,
  requestReminderPermission,
  saveReminderPrefs,
  sendFocusCompleteNotification,
  sendHabitNotification,
  shareReminderStatus,
  supportsAppBadge,
  supportsNotifications,
  supportsPeriodicSync,
  updateAppIconBadge,
  type DailyReminderPrefs,
} from '../services/reminders';
import {
  fetchPushServerConfig,
  isWebPushSubscribed,
  sendTestWebPush,
  subscribeToWebPush,
  supportsWebPush,
  syncPushReminderPrefs,
  unsubscribeFromWebPush,
  type PushServerConfig,
} from '../services/pushService';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { SupabaseUserSummary } from '../services/supabaseSync';
import type { CircadianPreferences, SyncStatus, UserState } from '../types';
import { isHapticsEnabled, setHapticsEnabled, supportsHaptics, triggerHaptic } from '../utils/haptics';
import { AlarmsSection } from './settings/AlarmsSection';
import { InstallGuideModal } from './ui/InstallGuideModal';
import { Modal } from './ui/Modal';

interface SettingsViewProps {
  state: UserState;
  phaseInfo: CircadianPhaseInfo;
  user: SupabaseUserSummary | null;
  role: AuthRole;
  syncStatus: SyncStatus;
  syncError: string | null;
  roadOpen?: boolean;
  hasActivePlan?: boolean;
  alarms?: AlarmController;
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
  roadOpen = false,
  hasActivePlan = false,
  alarms,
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
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);
  const [pushConfig, setPushConfig] = useState<PushServerConfig | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const isMember = role === 'member';
  const isLight = phaseInfo.resolvedTheme === 'daylight';

  useEffect(() => {
    const syncPermission = () => setPermState(getNotificationPermission());
    syncPermission();
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      document.removeEventListener('visibilitychange', syncPermission);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!supportsWebPush()) return;
    let active = true;
    void fetchPushServerConfig().then((cfg) => {
      if (active) setPushConfig(cfg);
    });
    void isWebPushSubscribed().then((subscribed) => {
      if (active) setPushSubscribed(subscribed);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2800);
  };

  const updatePrefs = (patch: Partial<DailyReminderPrefs>) => {
    // Re-read first: the reminder check may have stored "sent today" since this screen opened
    const next = { ...loadReminderPrefs(), ...patch };
    setPrefs(next);
    saveReminderPrefs(next);
    void shareReminderStatus(roadOpen, state.today.date, hasActivePlan);
    if (isMember && user?.id && pushSubscribed) {
      void syncPushReminderPrefs(user.id, next);
    }
    if ('appBadgeEnabled' in patch) {
      void updateAppIconBadge(roadOpen ? 1 : 0);
    }
  };

  const toggleBackgroundPush = async () => {
    if (pushBusy) return;
    setReminderMsg(null);
    if (!isMember || !user?.id) {
      setReminderMsg('Sign in to enable background push notifications.');
      return;
    }
    setPushBusy(true);
    if (pushSubscribed) {
      const res = await unsubscribeFromWebPush();
      setPushBusy(false);
      if (!res.ok) {
        setReminderMsg(res.error ?? 'Could not turn off background push.');
        return;
      }
      setPushSubscribed(false);
      setReminderMsg('Background push turned off.');
      return;
    }
    const res = await subscribeToWebPush(user.id, loadReminderPrefs());
    setPushBusy(false);
    setPermState(getNotificationPermission());
    if (!res.ok) {
      setReminderMsg(res.error ?? 'Could not enable background push.');
      return;
    }
    setPushSubscribed(true);
    setReminderMsg('Background push enabled for this device.');
  };

  const testBackgroundPush = async () => {
    setReminderMsg(null);
    setPushBusy(true);
    const res = await sendTestWebPush();
    setPushBusy(false);
    setReminderMsg(res.ok ? 'Background push sent.' : res.error ?? 'Could not send test push.');
  };

  const toggleReminders = async () => {
    setReminderMsg(null);
    if (!prefs.enabled) {
      const perm = await requestReminderPermission();
      setPermState(perm);
      if (perm !== 'granted') {
        setReminderMsg(
          perm === 'denied'
            ? 'Notifications are blocked. Open your browser site settings for EloHabit and set Notifications to Allow.'
            : 'Please allow notifications when your browser asks so reminders can work.'
        );
        return;
      }
      setReminderMsg('Reminders enabled.');
    }
    updatePrefs({ enabled: !prefs.enabled });
  };

  const toggleFocusAlert = async () => {
    setReminderMsg(null);
    if (!prefs.focusAlertEnabled) {
      const perm = await requestReminderPermission();
      setPermState(perm);
      if (perm !== 'granted') {
        setReminderMsg(
          perm === 'denied'
            ? 'Focus alerts need notification permission. Allow EloHabit in your browser site settings.'
            : 'Allow notifications to get alerted when a focus session finishes.'
        );
        return;
      }
      setReminderMsg('Focus timer alerts enabled.');
    }
    updatePrefs({ focusAlertEnabled: !prefs.focusAlertEnabled });
  };

  const testReminder = async () => {
    setReminderMsg(null);
    if (permState !== 'granted') {
      const perm = await requestReminderPermission();
      setPermState(perm);
      if (perm !== 'granted') {
        setReminderMsg('Allow notifications first, then tap Send a test.');
        return;
      }
    }
    const res = await sendHabitNotification('EloHabit', 'Reminders work on this device.', {
      url: '/settings',
      tag: 'elohabit-test',
      renotify: true,
    });
    setReminderMsg(res.ok ? 'Test notification sent.' : res.reason ?? 'Could not send a notification.');
  };

  const testFocusAlert = async () => {
    const res = await sendFocusCompleteNotification(25, { force: true });
    setReminderMsg(res.ok ? 'Test focus alert sent.' : res.reason ?? 'Could not send a focus alert.');
  };

  const exportBackup = () => {
    const url = URL.createObjectURL(new Blob([exportUserStateJson(state)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `elohabit-backup-${state.today.date}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
            <Row title="Sign out" text="Keeps account data.">
              <button type="button" onClick={onSignOut} className={`${BUTTON} calm-btn-secondary`}>
                Sign out
              </button>
            </Row>
          </>
        ) : (
          <Row title="Guest mode">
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
        <Row title="Sleep times" stack>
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
          <Row title="Vibration">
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
          <Row title="Tutorial">
            <button
              type="button"
              data-testid="preview-outstand-btn"
              onClick={onPreviewOutstandTour}
              className={`${BUTTON} calm-btn-secondary`}
            >
              Replay
            </button>
          </Row>
        )}
      </Section>

      {alarms && <AlarmsSection alarms={alarms} />}

      <Section title="Reminders">
        {supportsNotifications() ? (
          <>
            <Row
              title="Notification permission"
              text={
                permState === 'granted'
                  ? isPeriodicSyncRegistered()
                    ? 'Allowed · Background checks active when installed.'
                    : supportsPeriodicSync()
                      ? 'Allowed · Fires while open; install app for background checks.'
                      : 'Allowed · Reminders fire while EloHabit is open.'
                  : permState === 'denied'
                    ? 'Blocked in browser settings. Tap the lock/settings icon in your address bar to allow.'
                    : 'Not turned on yet. Turn on a reminder below to allow alerts.'
              }
            >
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${
                  permState === 'granted'
                    ? 'bg-[var(--sage-soft)] text-[var(--sage-strong)] border border-[var(--sage-border)]'
                    : permState === 'denied'
                      ? 'bg-[var(--terracotta-soft)] text-[var(--terracotta-strong)] border border-[var(--terracotta-border)]'
                      : 'bg-[var(--inset-well)] text-[var(--ink-secondary)] border border-[var(--border)]'
                }`}
              >
                {permState === 'granted' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Allowed
                  </>
                ) : permState === 'denied' ? (
                  'Blocked'
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    Off
                  </>
                )}
              </span>
            </Row>
            <Row title="Roadmap reminders">
              <Switch checked={prefs.enabled} label="Roadmap reminders" onToggle={() => void toggleReminders()} />
            </Row>
            {prefs.enabled && (
              <>
                <Row title="Morning">
                  <input
                    type="time"
                    aria-label="Morning reminder time"
                    value={prefs.time}
                    onChange={(e) => e.target.value && updatePrefs({ time: e.target.value, lastSentDate: null })}
                    className="calm-input num rounded-xl px-3 min-h-[44px] text-[14px]"
                  />
                </Row>
                <Row title="Evening">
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
              </>
            )}
            <Row title="Focus timer finished">
              <Switch
                checked={prefs.focusAlertEnabled && permState !== 'denied'}
                label="Focus timer finished"
                onToggle={() => void toggleFocusAlert()}
              />
            </Row>
            {supportsWebPush() && (
              <Row
                title="Background push"
                text={
                  !isMember
                    ? 'Sign in for closed-app alerts'
                    : pushConfig && !pushConfig.configured
                      ? 'Needs VAPID keys on server'
                      : pushSubscribed
                        ? 'Active · Friends, duels & reminders'
                        : 'Get alerts when EloHabit is closed'
                }
              >
                {!isMember ? (
                  <button type="button" onClick={onSignIn} className={`${BUTTON} calm-btn-secondary`}>
                    Sign in
                  </button>
                ) : (
                  <Switch
                    checked={pushSubscribed}
                    label="Background push"
                    onToggle={() => void toggleBackgroundPush()}
                  />
                )}
              </Row>
            )}
            {(permState === 'granted' || prefs.enabled || prefs.focusAlertEnabled || pushSubscribed) && (
              <Row title="Test alerts" stack>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" onClick={() => void testReminder()} className={`${BUTTON} calm-btn-secondary`}>
                    Send test
                  </button>
                  {permState === 'granted' && prefs.focusAlertEnabled && (
                    <button type="button" onClick={() => void testFocusAlert()} className={`${BUTTON} calm-btn-secondary`}>
                      Test focus
                    </button>
                  )}
                  {pushSubscribed && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void testBackgroundPush()}
                      className={`${BUTTON} calm-btn-secondary`}
                    >
                      Test push
                    </button>
                  )}
                </div>
              </Row>
            )}
          </>
        ) : (
          <Row
            title="Not available here"
            text={
              isIosDevice()
                ? 'On iPhone/iPad, tap Share → “Add to Home Screen” to unlock notifications.'
                : 'This browser does not support notifications.'
            }
          >
            {isIosDevice() && !pwa.isInstalled && (
              <button
                type="button"
                onClick={() => setInstallGuideOpen(true)}
                className={`${BUTTON} calm-btn-secondary`}
              >
                How to install
              </button>
            )}
          </Row>
        )}
        {supportsAppBadge() && (
          <Row title="App icon badge">
            <Switch
              checked={prefs.appBadgeEnabled}
              label="App icon badge"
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
        {pwa.isInstalled ? (
          <Row title="EloHabit is installed">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold bg-[var(--sage-soft)] text-[var(--sage-strong)] border border-[var(--sage-border)] shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Installed
            </span>
          </Row>
        ) : (
          <Row title="Install EloHabit">
            {pwa.canPromptInstall ? (
              <button
                type="button"
                onClick={() => {
                  void pwa.promptInstall().then((outcome) => {
                    if (outcome === 'accepted') {
                      showNotice('EloHabit installed');
                    } else if (outcome === 'dismissed') {
                      showNotice('Install cancelled');
                    } else {
                      setInstallGuideOpen(true);
                    }
                  });
                }}
                className={`${BUTTON} calm-btn-primary inline-flex items-center gap-1.5`}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Install
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setInstallGuideOpen(true)}
                className={`${BUTTON} calm-btn-secondary`}
              >
                How to install
              </button>
            )}
          </Row>
        )}
        <Row title={pwa.updateAvailable ? 'Update ready' : 'Refresh app & icons'}>
          <button
            type="button"
            onClick={() => {
              if (!navigator.onLine) {
                showNotice('Connect to the internet first to refresh the app');
                return;
              }
              if (pwa.updateAvailable) {
                pwa.applyUpdate();
                return;
              }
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
                    for (const r of regs) {
                      await r.update().catch(() => undefined);
                      r.waiting?.postMessage({ type: 'skip-waiting' });
                    }
                  }
                } catch {
                  // Ignore cache/SW cleanup errors and reload anyway
                }
                window.location.reload();
              })();
            }}
            className={`${BUTTON} ${pwa.updateAvailable ? 'calm-btn-primary' : 'calm-btn-secondary'}`}
          >
            {pwa.updateAvailable ? 'Update now' : 'Refresh'}
          </button>
        </Row>
        <Row title="New quit road">
          <button type="button" onClick={onRerunOnboarding} className={`${BUTTON} calm-btn-secondary`}>
            Start
          </button>
        </Row>
        <Row title="Backup file" stack>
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

      <Section title="About">
        <Row title="EloHabit" text="Version 2.0.0 · Quit habits, beat urges, protect focus" />
        <Row title="Privacy" text="Your quit roads, slips, and voice notes stay off AI prompts" />
        <Row title="Crisis support" text="Free, confidential local helplines worldwide">
          <a
            href="https://findahelpline.com"
            target="_blank"
            rel="noreferrer"
            className={`${BUTTON} calm-btn-secondary inline-flex items-center justify-center`}
          >
            Find help
          </a>
        </Row>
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

      <InstallGuideModal
        open={installGuideOpen}
        platform={pwa.platform}
        canPromptInstall={pwa.canPromptInstall}
        onClose={() => setInstallGuideOpen(false)}
        onPromptInstall={() => {
          void pwa.promptInstall().then((outcome) => {
            if (outcome === 'accepted') showNotice('EloHabit installed');
          });
        }}
      />
    </div>
  );
}
