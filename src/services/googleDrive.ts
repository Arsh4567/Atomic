import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}

// Keep access token strictly in memory (never localStorage or sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInToGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Drive access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedDriveToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleDrive(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(token: string, url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError();
  }
  return res;
}

export async function findOrCreateDriveFolder(
  token: string,
  folderName: string,
  parentId?: string
): Promise<DriveFileItem> {
  const safeName = folderName.trim() || 'EloHabit';
  const queryParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${escapeDriveQueryValue(safeName)}'`,
    'trashed = false',
  ];
  if (parentId) {
    queryParts.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }
  const searchUrl =
    `https://www.googleapis.com/drive/v3/files?` +
    `q=${encodeURIComponent(queryParts.join(' and '))}` +
    `&fields=${encodeURIComponent('files(id,name,mimeType,modifiedTime,webViewLink)')}` +
    `&pageSize=1`;

  const searchRes = await driveFetch(token, searchUrl);
  if (!searchRes.ok) {
    throw new Error(`Failed to search Google Drive folders (${searchRes.status}).`);
  }
  const searchData = (await searchRes.json()) as { files?: DriveFileItem[] };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0];
  }

  const metadata: Record<string, unknown> = {
    name: safeName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?fields=${encodeURIComponent('id,name,mimeType,modifiedTime,webViewLink')}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Failed to create folder "${safeName}" (${createRes.status}).`);
  }
  return (await createRes.json()) as DriveFileItem;
}

export async function listDriveFolderFiles(
  token: string,
  folderId: string
): Promise<DriveFileItem[]> {
  const query = `'${escapeDriveQueryValue(folderId)}' in parents and trashed = false`;
  const files: DriveFileItem[] = [];
  let pageToken = '';
  for (let page = 0; page < 10; page++) {
    const tokenPart = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const res = await driveFetch(
      token,
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&orderBy=${encodeURIComponent('folder,modifiedTime desc')}&fields=${encodeURIComponent('nextPageToken,files(id,name,mimeType,modifiedTime,size,webViewLink)')}&pageSize=100${tokenPart}`
    );
    if (!res.ok) {
      throw new Error(`Failed to list files in folder (${res.status}).`);
    }
    const data = (await res.json()) as { files?: DriveFileItem[]; nextPageToken?: string };
    if (Array.isArray(data.files)) files.push(...data.files);
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return files;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  mimeType: string,
  boundary: string
): string {
  const safeMime = mimeType.replace(/[\r\n]+/g, '').trim() || 'text/plain';
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${safeMime}; charset=UTF-8`,
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');
}

export async function uploadDriveFile(
  token: string,
  folderId: string,
  fileName: string,
  content: string,
  mimeType: string,
  existingFileId?: string
): Promise<DriveFileItem> {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const boundary = `elohabit_${uuid}`;
  const metadata: Record<string, unknown> = existingFileId
    ? { name: fileName }
    : { name: fileName, parents: [folderId] };
  const body = buildMultipartBody(metadata, content, mimeType, boundary);

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=${encodeURIComponent('id,name,mimeType,modifiedTime,size,webViewLink')}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${encodeURIComponent('id,name,mimeType,modifiedTime,size,webViewLink')}`;

  const res = await driveFetch(token, url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });

  if (!res.ok) {
    throw new Error(`Failed to upload "${fileName}" (${res.status}).`);
  }
  return (await res.json()) as DriveFileItem;
}

export async function downloadDriveFileText(token: string, fileId: string): Promise<string> {
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!res.ok) {
    throw new Error(`Failed to download file (${res.status}).`);
  }
  return await res.text();
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 204) {
    throw new Error(`Failed to delete file (${res.status}).`);
  }
}

export async function exportSourceCodeToDrive(
  token: string,
  parentFolderId: string,
  codeFolderName: string,
  onProgress?: (done: number, total: number, currentPath: string) => void
): Promise<{ folder: DriveFileItem; count: number }> {
  const sourceRes = await fetch('/api/export-source', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (sourceRes.status === 401) {
    cachedAccessToken = null;
    throw new DriveAuthError();
  }
  if (!sourceRes.ok) {
    throw new Error(`Could not collect app source files (${sourceRes.status}).`);
  }
  const { files } = (await sourceRes.json()) as {
    files: { path: string; content: string; mimeType: string }[];
  };

  const rootCodeFolder = await findOrCreateDriveFolder(token, codeFolderName, parentFolderId);
  const folderIdCache = new Map<string, string>();
  const folderFilesCache = new Map<string, Map<string, string>>();
  folderIdCache.set('', rootCodeFolder.id);

  async function ensureSubfolder(relDir: string): Promise<string> {
    if (!relDir) return rootCodeFolder.id;
    const cached = folderIdCache.get(relDir);
    if (cached) return cached;
    const parts = relDir.split('/');
    let currentPath = '';
    let parent = rootCodeFolder.id;
    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const existing = folderIdCache.get(currentPath);
      if (existing) {
        parent = existing;
      } else {
        const created = await findOrCreateDriveFolder(token, part, parent);
        folderIdCache.set(currentPath, created.id);
        parent = created.id;
      }
    }
    return parent;
  }

  // Resolve all distinct subfolders and prefetch their existing file maps once (no N+1 per-file queries)
  const uniqueDirs = Array.from(
    new Set(files.map((f) => (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '')))
  );
  for (const dir of uniqueDirs) {
    const folderId = await ensureSubfolder(dir);
    const items = await listDriveFolderFiles(token, folderId);
    const map = new Map<string, string>();
    for (const item of items) {
      if (item.mimeType !== 'application/vnd.google-apps.folder') {
        map.set(item.name, item.id);
      }
    }
    folderFilesCache.set(folderId, map);
  }

  // Upload files with bounded concurrency (4 in flight)
  const CONCURRENCY = 4;
  let completed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      const idx = cursor++;
      const file = files[idx];
      const slashIdx = file.path.lastIndexOf('/');
      const dirPath = slashIdx >= 0 ? file.path.slice(0, slashIdx) : '';
      const fileName = slashIdx >= 0 ? file.path.slice(slashIdx + 1) : file.path;
      const targetFolderId = folderIdCache.get(dirPath) ?? rootCodeFolder.id;
      const existingId = folderFilesCache.get(targetFolderId)?.get(fileName);
      await uploadDriveFile(token, targetFolderId, fileName, file.content, file.mimeType, existingId);
      completed += 1;
      onProgress?.(completed, files.length, file.path);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, () => worker()));
  return { folder: rootCodeFolder, count: files.length };
}
