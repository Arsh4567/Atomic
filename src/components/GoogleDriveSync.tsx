import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CloudUpload,
  ExternalLink,
  FileJson,
  Folder,
  FolderCode,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { validateHabitsCatalogJson } from '../data/habitsCatalog';
import {
  clearCachedDriveToken,
  deleteDriveFile,
  downloadDriveFileText,
  DriveAuthError,
  exportSourceCodeToDrive,
  findOrCreateDriveFolder,
  initDriveAuth,
  listDriveFolderFiles,
  signInToGoogleDrive,
  signOutGoogleDrive,
  uploadDriveFile,
  type DriveFileItem,
} from '../services/googleDrive';
import { exportUserStateJson, importUserStateJson } from '../services/storage';
import type { Habit, UserState } from '../types';
import { Modal } from './ui/Modal';

interface GoogleDriveSyncProps {
  state: UserState;
  onImportState: (nextState: UserState) => void;
  onReplaceCatalog: (habits: Habit[]) => void;
  onNotice: (msg: string) => void;
}

type ConfirmAction =
  | {
      kind: 'overwrite-backup';
      file: DriveFileItem;
    }
  | {
      kind: 'overwrite-catalog';
      file: DriveFileItem;
    }
  | {
      kind: 'delete-file';
      file: DriveFileItem;
    }
  | {
      kind: 'restore-file';
      file: DriveFileItem;
    };

function formatFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatModified(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function GoogleSignInButton({
  onClick,
  disabled,
  loading,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="gsi-material-button inline-flex items-center justify-center gap-3 min-h-[44px] px-4 py-2 rounded-full bg-white hover:bg-[#F4F4F5] active:scale-[0.98] disabled:opacity-60 text-[#1F1F1F] text-[14px] font-medium border border-[#DADCE0] shadow-sm transition-ui cursor-pointer whitespace-nowrap"
    >
      {loading ? (
        <Loader2 className="w-[18px] h-[18px] animate-spin text-[#4285F4]" />
      ) : (
        <span className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
          <svg
            version="1.1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 48 48"
            className="block w-full h-full"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
        </span>
      )}
      <span className="gsi-material-button-contents">Sign in with Google</span>
    </button>
  );
}

export function GoogleDriveSync({
  state,
  onImportState,
  onReplaceCatalog,
  onNotice,
}: GoogleDriveSyncProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [folderNameInput, setFolderNameInput] = useState('EloHabit');
  const [activeFolder, setActiveFolder] = useState<DriveFileItem | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [codeProgress, setCodeProgress] = useState<{ done: number; total: number; file: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const mountedRef = useRef(true);
  const autoLoadedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    const unsub = initDriveAuth(
      (signedInUser, accessToken) => {
        if (!mountedRef.current) return;
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        if (!mountedRef.current) return;
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      mountedRef.current = false;
      unsub();
    };
  }, []);

  function handleAuthExpiry(err: unknown) {
    if (err instanceof DriveAuthError) {
      clearCachedDriveToken();
      if (!mountedRef.current) return true;
      setToken(null);
      setNeedsAuth(true);
      setActiveFolder(null);
      setFiles([]);
      setError(err.message);
      return true;
    }
    return false;
  }

  async function refreshFolder(accessToken: string, targetName: string) {
    if (!mountedRef.current) return;
    setIsLoadingFiles(true);
    setError(null);
    try {
      const folder = await findOrCreateDriveFolder(accessToken, targetName);
      if (!mountedRef.current) return;
      setActiveFolder(folder);
      const list = await listDriveFolderFiles(accessToken, folder.id);
      if (!mountedRef.current) return;
      setFiles(list);
    } catch (err) {
      if (!handleAuthExpiry(err) && mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to load Google Drive folder.');
      }
    } finally {
      if (mountedRef.current) setIsLoadingFiles(false);
    }
  }

  useEffect(() => {
    if (token && !needsAuth && autoLoadedTokenRef.current !== token) {
      autoLoadedTokenRef.current = token;
      void refreshFolder(token, folderNameInput);
    }
  }, [token, needsAuth, folderNameInput]);

  async function handleSignIn() {
    setIsSigningIn(true);
    setError(null);
    try {
      const res = await signInToGoogleDrive();
      if (!mountedRef.current) return;
      setUser(res.user);
      setToken(res.accessToken);
      setNeedsAuth(false);
      autoLoadedTokenRef.current = res.accessToken;
      await refreshFolder(res.accessToken, folderNameInput);
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Sign-in was cancelled or blocked. Allow pop-ups and try again.'
        );
      }
    } finally {
      if (mountedRef.current) setIsSigningIn(false);
    }
  }

  async function handleSignOut() {
    setError(null);
    try {
      await signOutGoogleDrive();
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Could not sign out of Google Drive.');
      }
      return;
    }
    autoLoadedTokenRef.current = null;
    if (!mountedRef.current) return;
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setActiveFolder(null);
    setFiles([]);
  }

  async function performSaveBackup(existingFileId?: string) {
    if (!token || !activeFolder) return;
    setBusyAction('backup');
    setError(null);
    try {
      const fileName = 'elohabit-backup.json';
      await uploadDriveFile(
        token,
        activeFolder.id,
        fileName,
        exportUserStateJson(state),
        'application/json',
        existingFileId
      );
      const list = await listDriveFolderFiles(token, activeFolder.id);
      setFiles(list);
      onNotice(existingFileId ? 'Updated backup in Drive.' : 'Saved backup to Drive.');
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setError(err instanceof Error ? err.message : 'Failed to save backup.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function performSaveCatalog(existingFileId?: string) {
    if (!token || !activeFolder) return;
    setBusyAction('catalog');
    setError(null);
    try {
      const fileName = 'dailyHabits.json';
      await uploadDriveFile(
        token,
        activeFolder.id,
        fileName,
        JSON.stringify(state.catalog, null, 2),
        'application/json',
        existingFileId
      );
      const list = await listDriveFolderFiles(token, activeFolder.id);
      setFiles(list);
      onNotice(existingFileId ? 'Updated catalog in Drive.' : 'Uploaded catalog to Drive.');
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setError(err instanceof Error ? err.message : 'Failed to upload habit catalog.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExportCodeFolder() {
    if (!token || !activeFolder) return;
    setBusyAction('code');
    setCodeProgress(null);
    setError(null);
    try {
      const { folder, count } = await exportSourceCodeToDrive(
        token,
        activeFolder.id,
        'EloHabit-Code',
        (done, total, file) => setCodeProgress({ done, total, file })
      );
      const list = await listDriveFolderFiles(token, activeFolder.id);
      setFiles(list);
      onNotice(`Saved ${count} code files to "${folder.name}".`);
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setError(err instanceof Error ? err.message : 'Failed to export code folder.');
      }
    } finally {
      setBusyAction(null);
      setCodeProgress(null);
    }
  }

  async function performDelete(file: DriveFileItem) {
    if (!token || !activeFolder) return;
    setBusyAction(file.id);
    setError(null);
    try {
      await deleteDriveFile(token, file.id);
      const list = await listDriveFolderFiles(token, activeFolder.id);
      setFiles(list);
      onNotice(`Deleted "${file.name}".`);
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setError(err instanceof Error ? err.message : 'Failed to delete file.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function performRestore(file: DriveFileItem) {
    if (!token) return;
    setBusyAction(file.id);
    setError(null);
    try {
      const content = await downloadDriveFileText(token, file.id);
      const saveCheck = importUserStateJson(content);
      if (saveCheck.valid && saveCheck.state) {
        onImportState(saveCheck.state);
        onNotice(`Restored backup from "${file.name}".`);
        return;
      }
      const catalogCheck = validateHabitsCatalogJson(content);
      if (catalogCheck.valid && catalogCheck.habits) {
        onReplaceCatalog(catalogCheck.habits);
        onNotice(`Loaded ${catalogCheck.habits.length} habits from "${file.name}".`);
        return;
      }
      setError(`"${file.name}" is not a valid EloHabit backup or habit catalog JSON.`);
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        setError(err instanceof Error ? err.message : 'Failed to restore file from Drive.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  function handleSaveBackupClick() {
    const existing = files.find((f) => f.name === 'elohabit-backup.json');
    if (existing) {
      setConfirmAction({ kind: 'overwrite-backup', file: existing });
    } else {
      void performSaveBackup();
    }
  }

  function handleSaveCatalogClick() {
    const existing = files.find((f) => f.name === 'dailyHabits.json');
    if (existing) {
      setConfirmAction({ kind: 'overwrite-catalog', file: existing });
    } else {
      void performSaveCatalog();
    }
  }

  async function handleConfirmAction() {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    if (action.kind === 'overwrite-backup') {
      await performSaveBackup(action.file.id);
    } else if (action.kind === 'overwrite-catalog') {
      await performSaveCatalog(action.file.id);
    } else if (action.kind === 'delete-file') {
      await performDelete(action.file);
    } else if (action.kind === 'restore-file') {
      await performRestore(action.file);
    }
  }

  return (
    <section className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Google Drive</h2>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
            Create a Drive folder for EloHabit backups, habit catalogs, or an app code snapshot.
          </p>
        </div>

        {!isCheckingAuth && !needsAuth && user && (
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="self-start min-h-[36px] px-3 py-1.5 rounded-xl calm-btn-secondary text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--terracotta-border)] bg-[var(--terracotta-soft)] px-3.5 py-2.5 text-[12px] text-[var(--terracotta)]"
        >
          {error}
        </div>
      )}

      {isCheckingAuth ? (
        <div className="flex items-center gap-2 text-[13px] text-[var(--ink-muted)] py-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Checking Google connection...
        </div>
      ) : needsAuth ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--elevated)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
            Connect Google Drive to create folders, save and restore backups, or save a snapshot of the app source files. Access happens only with your permission and resets when you sign out.
          </p>
          <div className="shrink-0">
            <GoogleSignInButton
              onClick={() => void handleSignIn()}
              disabled={isSigningIn}
              loading={isSigningIn}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-secondary)]">
            <span>
              Signed in as <span className="text-[var(--ink)] font-medium">{user?.email || user?.displayName}</span>
            </span>
            {activeFolder?.webViewLink && /^https:\/\//i.test(activeFolder.webViewLink) && (
              <a
                href={activeFolder.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[var(--slate)] hover:underline font-medium"
              >
                Open folder in Drive
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (token) void refreshFolder(token, folderNameInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={folderNameInput}
              onChange={(e) => setFolderNameInput(e.target.value)}
              placeholder="Folder name (e.g. EloHabit)"
              aria-label="Google Drive folder name"
              className="calm-input flex-1 min-h-[42px] rounded-xl px-3.5 text-[13px]"
            />
            <button
              type="submit"
              disabled={isLoadingFiles || !token}
              className="min-h-[42px] px-4 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isLoadingFiles ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
              )}
              {activeFolder ? 'Open / Refresh' : 'Create / Open Folder'}
            </button>
          </form>

          {activeFolder && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSaveBackupClick}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-primary disabled:opacity-60 text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {busyAction === 'backup' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  Save Backup
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSaveCatalogClick}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-secondary disabled:opacity-60 text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {busyAction === 'catalog' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileJson className="w-4 h-4 text-[var(--ink-secondary)]" />
                  )}
                  Upload Catalog
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleExportCodeFolder()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl calm-btn-secondary disabled:opacity-60 text-[13px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {busyAction === 'code' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FolderCode className="w-4 h-4 text-[var(--slate)]" />
                  )}
                  Save Code Folder
                </button>
              </div>

              {codeProgress && (
                <div className="rounded-xl border border-[var(--slate-border)] bg-[var(--slate-soft)] px-3.5 py-2 text-[12px] text-[var(--slate)] flex items-center justify-between gap-2">
                  <span className="truncate">Uploading {codeProgress.file}...</span>
                  <span className="num font-semibold shrink-0">
                    {codeProgress.done}/{codeProgress.total}
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[var(--border)] bg-[var(--inset-well)] overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[var(--ink)] flex items-center gap-1.5 truncate">
                    <Folder className="w-3.5 h-3.5 text-[var(--amber)] shrink-0" />
                    {activeFolder.name}
                  </span>
                  <span className="num text-[var(--ink-muted)] shrink-0">{files.length} items</span>
                </div>

                {isLoadingFiles ? (
                  <div className="p-4 space-y-2.5">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-10 rounded-lg bg-[var(--elevated)] animate-pulse" />
                    ))}
                  </div>
                ) : files.length === 0 ? (
                  <p className="p-6 text-center text-[12px] text-[var(--ink-muted)]">
                    This folder is empty. Save a backup, upload your catalog, or create a code snapshot folder above.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {files.map((file) => {
                      const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                      const isJson =
                        file.name.toLowerCase().endsWith('.json') ||
                        file.mimeType === 'application/json';
                      const meta = [formatFileSize(file.size), formatModified(file.modifiedTime)]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <li
                          key={file.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {isFolder ? (
                              <Folder className="w-4 h-4 text-[var(--slate)] shrink-0" />
                            ) : (
                              <FileJson className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--ink)] truncate">{file.name}</p>
                              {meta && <p className="num text-[11px] text-[var(--ink-muted)]">{meta}</p>}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {file.webViewLink && /^https:\/\//i.test(file.webViewLink) && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${file.name} in Google Drive`}
                                className="min-h-[34px] min-w-[34px] rounded-lg calm-btn-secondary flex items-center justify-center"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {isJson && !isFolder && (
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => setConfirmAction({ kind: 'restore-file', file })}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg calm-btn-secondary text-[11px] font-medium cursor-pointer whitespace-nowrap disabled:opacity-50"
                              >
                                Restore
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => setConfirmAction({ kind: 'delete-file', file })}
                              aria-label={`Delete ${file.name}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg calm-btn-secondary hover:border-[var(--terracotta-border)] text-[var(--ink-muted)] hover:text-[var(--terracotta)] flex items-center justify-center cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        titleId="drive-confirm-title"
        title={
          confirmAction?.kind === 'delete-file'
            ? 'Delete file from Google Drive?'
            : confirmAction?.kind === 'restore-file'
            ? 'Restore from Google Drive?'
            : 'Overwrite existing Drive file?'
        }
        maxWidthClass="sm:max-w-md"
      >
        {confirmAction && (
          <div className="space-y-4">
            <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
              {confirmAction.kind === 'delete-file'
                ? `This will permanently delete "${confirmAction.file.name}" from your Google Drive folder.`
                : confirmAction.kind === 'restore-file'
                ? `This will replace your current local ${
                    confirmAction.file.name.toLowerCase().includes('habit') &&
                    !confirmAction.file.name.toLowerCase().includes('backup')
                      ? 'habit catalog'
                      : 'save data'
                  } with "${confirmAction.file.name}".`
                : `This will overwrite "${confirmAction.file.name}" in your Google Drive folder with your current data.`}
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl calm-btn-secondary text-[13px] font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmAction()}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-[13px] font-semibold cursor-pointer ${
                  confirmAction.kind === 'delete-file'
                    ? 'bg-[var(--terracotta)] text-[var(--ink-on-accent)]'
                    : 'calm-btn-primary'
                }`}
              >
                {confirmAction.kind === 'delete-file'
                  ? 'Delete'
                  : confirmAction.kind === 'restore-file'
                  ? 'Restore'
                  : 'Overwrite'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
