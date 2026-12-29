/**
 * Remembers whose data is on this device and what the cloud last agreed on (`base`).
 * Comparing `base` with the current state tells us, even after a restart, exactly what still has
 * to be uploaded.
 */
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import { fingerprintState } from './stateMerge';
import { mergeBuiltInCatalog, saveUserState } from './storage';
import { getCustomOnlyCatalog } from './supabaseSync';
import type { Habit, UserState } from '../types';

const META_KEY = 'elohabit.sync.v1';
const STAMP_KEY = 'elohabit.sync.stamp';
const PENDING_PREFIX = 'elohabit.pending.';

export interface SyncMeta {
  /** Account id, or 'guest' */
  owner: string;
  /** Cloud revision that `base` matches */
  rev: number;
  base: UserState | null;
  /** The user reset or replaced everything: overwrite the cloud instead of merging */
  replaceCloud?: boolean;
}

type StoredState = Omit<UserState, 'catalog'> & { customCatalog: Habit[] };

function pack(state: UserState): StoredState {
  const { catalog, ...rest } = state;
  return { ...rest, customCatalog: getCustomOnlyCatalog(catalog) };
}

function unpack(stored: StoredState): UserState {
  const { customCatalog, ...rest } = stored;
  return {
    ...rest,
    catalog: customCatalog.length > 0 ? mergeBuiltInCatalog(customCatalog) : DEFAULT_HABITS_CATALOG,
  };
}

function read(key: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function loadSyncMeta(): SyncMeta | null {
  const raw = read(META_KEY);
  if (!raw || typeof raw.owner !== 'string') return null;
  return {
    owner: raw.owner,
    rev: Number(raw.rev ?? 0),
    base: raw.base ? unpack(raw.base as StoredState) : null,
    ...(raw.replaceCloud ? { replaceCloud: true } : {}),
  };
}

// Two open tabs share localStorage but each has its own state and base. A state must never be
// stored next to the other tab's base, so whichever tab saves writes both.
const tabId = Math.random().toString(36).slice(2);
let writeCount = 0;
let lastMeta: SyncMeta | null = null;
let lastStamp = '';

export function saveLocal(state: UserState, meta: SyncMeta): void {
  saveUserState(state);
  try {
    if (meta === lastMeta && window.localStorage.getItem(STAMP_KEY) === lastStamp) return;
    const stamp = `${tabId}.${++writeCount}`;
    window.localStorage.setItem(
      META_KEY,
      JSON.stringify({ ...meta, base: meta.base ? pack(meta.base) : null })
    );
    window.localStorage.setItem(STAMP_KEY, stamp);
    lastMeta = meta;
    lastStamp = stamp;
  } catch {
    // Storage full or blocked: the next save tries again
  }
}

export function hasUnsyncedChanges(state: UserState, meta: SyncMeta): boolean {
  if (meta.replaceCloud) return true;
  return !meta.base || fingerprintState(state) !== fingerprintState(meta.base);
}

/** The session ended without signing out (expired, revoked) and someone else is using the device. */
export function stashUnsynced(state: UserState, meta: SyncMeta): void {
  if (meta.owner === 'guest' || !hasUnsyncedChanges(state, meta)) return;
  try {
    window.localStorage.setItem(
      PENDING_PREFIX + meta.owner,
      JSON.stringify({ rev: meta.rev, base: meta.base ? pack(meta.base) : null, state: pack(state) })
    );
  } catch {
    // Nothing more we can do locally
  }
}

/** Unsynced work kept from an earlier session of this account, if any. */
export function takeStash(userId: string): { state: UserState; meta: SyncMeta } | null {
  const raw = read(PENDING_PREFIX + userId);
  if (!raw?.state) return null;
  clearStash(userId);
  return {
    state: unpack(raw.state as StoredState),
    meta: {
      owner: userId,
      rev: Number(raw.rev ?? 0),
      base: raw.base ? unpack(raw.base as StoredState) : null,
    },
  };
}

export function clearStash(userId: string): void {
  try {
    window.localStorage.removeItem(PENDING_PREFIX + userId);
  } catch {
    // Ignore
  }
}

export function clearSyncMeta(): void {
  lastMeta = null;
  lastStamp = '';
  try {
    window.localStorage.removeItem(META_KEY);
    window.localStorage.removeItem(STAMP_KEY);
  } catch {
    // Ignore
  }
}
