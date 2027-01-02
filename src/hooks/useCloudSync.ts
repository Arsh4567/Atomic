import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { DEFAULT_HABITS_CATALOG } from '../data/habitsCatalog';
import { createFreshState, formatDateKey } from '../engine/eloEngine';
import { catchUpMissedDaysV3 } from '../engine/eloEngineV3';
import { getSupabaseClient } from '../lib/supabase';
import { mergeUserStates } from '../services/stateMerge';
import { clearUserState } from '../services/storage';
import {
  fetchCloudRev,
  loadStateFromSupabase,
  pushStateToSupabase,
  uploadVoiceAudioToSupabase,
  type SupabaseUserSummary,
} from '../services/supabaseSync';
import {
  clearStash,
  clearSyncMeta,
  hasUnsyncedChanges,
  loadSyncMeta,
  saveLocal,
  stashUnsynced,
  takeStash,
  type SyncMeta,
} from '../services/syncMeta';
import { clearAllVoiceBlobs, getVoiceBlob } from '../services/voiceDb';
import type { SyncStatus, UserState } from '../types';

const PUSH_DELAY_MS = 600;
const MAX_ROUNDS = 5;
const RETRY_STEPS_MS = [5_000, 15_000, 60_000];

export interface CloudSync {
  status: SyncStatus;
  error: string | null;
  /** False while a newly signed-in account's data is still loading: do not show the app yet. */
  ready: boolean;
  /** Progress made as a guest, when signing in to an account that already has its own. */
  guestConflict: UserState | null;
  resolveGuestConflict: (useGuestProgress: boolean) => void;
  syncNow: () => Promise<boolean>;
  hasUnsynced: () => boolean;
  /** Replace the cloud copy with the state now on this device (reset, import). */
  replaceCloudWith: (next: UserState) => void;
  /** Remove this person's data from the device. */
  forgetDevice: () => UserState;
  /** Someone continues as guest on a device that still holds an account's data. */
  startGuest: () => void;
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const freshState = () => createFreshState(DEFAULT_HABITS_CATALOG, formatDateKey());
const hasProgress = (s: UserState) =>
  s.onboarded &&
  (s.history.length > 0 ||
    s.voiceNotes.length > 0 ||
    s.focusSessions.length > 0 ||
    Object.keys(s.today.completedDeltas).length > 0);

export function useCloudSync(
  user: SupabaseUserSummary | null,
  state: UserState,
  stateRef: RefObject<UserState>,
  setState: (next: UserState) => void
): CloudSync {
  const metaRef = useRef<SyncMeta | null>(null);
  if (metaRef.current === null) {
    // No record: either a guest, or data from before this version. Both upload to a new account and
    // give way to an existing one.
    metaRef.current = loadSyncMeta() ?? { owner: 'guest', rev: 0, base: null };
  }
  const userId = user?.id ?? null;
  const userRef = useRef(user);
  userRef.current = user;

  const [status, setStatus] = useState<SyncStatus>('guest');
  const [error, setError] = useState<string | null>(null);
  const [readyFor, setReadyFor] = useState<string | null>(() => metaRef.current!.owner);
  const [guestConflict, setGuestConflict] = useState<UserState | null>(null);
  const timerRef = useRef<number | null>(null);
  const retryRef = useRef(0);
  const runningRef = useRef<Promise<boolean> | null>(null);
  const checkedRevRef = useRef(false);

  const replaceState = useCallback(
    (next: UserState) => {
      stateRef.current = next;
      setState(next);
    },
    [setState, stateRef]
  );

  const setMeta = useCallback(
    (meta: SyncMeta) => {
      metaRef.current = meta;
      saveLocal(stateRef.current, meta);
    },
    [stateRef]
  );

  /** Pull if the cloud moved, merge, push if this device has changes. Repeats until both agree. */
  const runSync = useCallback(
    async (forcePull: boolean): Promise<boolean> => {
      const u = userRef.current;
      if (!u) return false;
      const stillCurrent = () => userRef.current?.id === u.id;
      const stop = (message: string | null): false => {
        if (stillCurrent()) {
          setStatus(isOffline() ? 'offline' : 'error');
          setError(
            isOffline() ? 'Offline. Changes are saved on this device and sync when you reconnect.' : message
          );
        }
        return false;
      };
      if (isOffline()) return stop(null);
      setStatus('syncing');

      let pull = forcePull || !checkedRevRef.current || metaRef.current!.owner !== u.id;
      for (let round = 0; round < MAX_ROUNDS; round++) {
        if (pull) {
          const cloud = await fetchCloudRev(u.id);
          if (!stillCurrent()) return false;
          if (cloud.error) return stop(cloud.error);
          const meta = metaRef.current!;
          const mine = meta.owner === u.id;

          if (cloud.rev === null) {
            // Brand-new account. Guest progress moves in; another account's data never does.
            if (!mine && meta.owner !== 'guest') {
              stashUnsynced(stateRef.current, meta);
              replaceState(freshState());
            }
            setMeta({ owner: u.id, rev: 0, base: null });
          } else if (mine && meta.replaceCloud) {
            setMeta({ ...meta, rev: cloud.rev });
          } else if (!mine || !meta.base || meta.rev !== cloud.rev) {
            const loaded = await loadStateFromSupabase(u.id, formatDateKey());
            if (!stillCurrent()) return false;
            if (loaded.error || !loaded.state) return stop(loaded.error ?? 'Could not load your data.');
            const now = metaRef.current!; // may have changed while loading
            let local = now.owner === u.id ? { state: stateRef.current, base: now.base } : null;
            if (!local) {
              if (now.owner === 'guest') {
                if (hasProgress(stateRef.current)) setGuestConflict(stateRef.current);
              } else {
                stashUnsynced(stateRef.current, now);
              }
              const stash = takeStash(u.id);
              if (stash?.meta.base) local = { state: stash.state, base: stash.meta.base };
            }
            const merged = local?.base
              ? mergeUserStates(local.base, local.state, loaded.state)
              : loaded.state;
            replaceState(catchUpMissedDaysV3(merged, formatDateKey()));
            setMeta({ owner: u.id, rev: loaded.rev, base: loaded.state });
          }
          checkedRevRef.current = true;
          setReadyFor(u.id);
          pull = false;
        }

        const meta = metaRef.current!;
        const snapshot = stateRef.current;
        if (!hasUnsyncedChanges(snapshot, meta)) {
          setStatus('synced');
          setError(null);
          retryRef.current = 0;
          return true;
        }
        const res = await pushStateToSupabase(u, snapshot, meta.rev, meta.base, meta.replaceCloud);
        if (!stillCurrent()) return false;
        if (res.conflict) {
          pull = true;
          continue;
        }
        if (!res.ok) return stop(res.error);
        // A reset during the upload replaces `metaRef`: keep it so the next round sends it
        if (metaRef.current === meta) setMeta({ owner: u.id, rev: res.rev, base: snapshot });
        else setMeta({ ...metaRef.current!, rev: res.rev });
      }
      return stop('Could not finish syncing. It will try again shortly.');
    },
    [replaceState, setMeta, stateRef]
  );

  const sync = useCallback(
    async (forcePull = false): Promise<boolean> => {
      // One sync at a time: later callers wait, then check whether anything is left
      while (runningRef.current) await runningRef.current;
      const run = runSync(forcePull).catch((err: unknown) => {
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Sync failed.');
        return false;
      });
      runningRef.current = run;
      try {
        return await run;
      } finally {
        runningRef.current = null;
      }
    },
    [runSync]
  );

  const schedule = useCallback(
    (delay: number, forcePull = false) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void sync(forcePull).then((ok) => {
          if (ok || isOffline() || !userRef.current || timerRef.current !== null) return;
          const step = RETRY_STEPS_MS[Math.min(retryRef.current, RETRY_STEPS_MS.length - 1)];
          retryRef.current += 1;
          schedule(step);
        });
      }, delay);
    },
    [sync]
  );

  // Sign-in, sign-out, account switch
  useEffect(() => {
    checkedRevRef.current = false;
    retryRef.current = 0;
    if (!userId) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      setStatus('guest');
      setError(null);
      return;
    }
    schedule(0);
  }, [userId, schedule]);

  // Every change is stored on the device at once, then uploaded shortly after
  useEffect(() => {
    const meta = metaRef.current!;
    saveLocal(state, meta);
    if (userId && meta.owner === userId && hasUnsyncedChanges(state, meta)) schedule(PUSH_DELAY_MS);
  }, [state, userId, schedule]);

  useEffect(() => {
    if (!userId) return;
    const onOnline = () => schedule(0, true);
    const onOffline = () => setStatus('offline');
    const onVisibility = () => {
      if (document.visibilityState === 'visible') schedule(0, true);
      else if (metaRef.current?.owner === userId && hasUnsyncedChanges(stateRef.current, metaRef.current)) {
        schedule(0); // leaving: do not wait for the delay
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);

    // Live cross-device sync via Supabase Realtime on public.profiles.sync_rev
    const sb = getSupabaseClient();
    const channel = sb
      ? sb
          .channel(`sync-profile-${userId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'profiles',
              filter: `id=eq.${userId}`,
            },
            (payload) => {
              const row = payload.new as { sync_rev?: number | string } | undefined;
              const incomingRev = Number(row?.sync_rev);
              const meta = metaRef.current;
              if (
                !Number.isFinite(incomingRev) ||
                !meta ||
                meta.owner !== userId ||
                incomingRev > meta.rev
              ) {
                schedule(0, true);
              }
            }
          )
          .subscribe()
      : null;

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      if (sb && channel) void sb.removeChannel(channel);
    };
  }, [userId, schedule, stateRef]);

  // Finish uploading recordings that were made offline
  const pendingAudio = state.voiceNotes
    .filter((n) => n.hasAudio && !n.storagePath)
    .map((n) => n.id)
    .join(',');
  useEffect(() => {
    if (!userId || status !== 'synced' || !pendingAudio) return;
    let cancelled = false;
    void (async () => {
      for (const id of pendingAudio.split(',')) {
        const note = stateRef.current.voiceNotes.find((n) => n.id === id);
        const blob = await getVoiceBlob(id).catch(() => null);
        if (cancelled || !note || !blob) continue;
        const { storagePath } = await uploadVoiceAudioToSupabase(userId, id, blob, note.mimeType);
        if (cancelled || !storagePath) return;
        replaceState({
          ...stateRef.current,
          voiceNotes: stateRef.current.voiceNotes.map((n) => (n.id === id ? { ...n, storagePath } : n)),
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, status, pendingAudio, replaceState, stateRef]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  const replaceCloudWith = useCallback(
    (next: UserState) => {
      replaceState(next);
      const uid = userRef.current?.id;
      if (!uid) return;
      setMeta({ ...metaRef.current!, owner: uid, base: null, replaceCloud: true });
      schedule(0);
    },
    [replaceState, schedule, setMeta]
  );

  const forgetDevice = useCallback((): UserState => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (metaRef.current) clearStash(metaRef.current.owner);
    clearUserState();
    clearSyncMeta();
    void clearAllVoiceBlobs().catch(() => undefined);
    const fresh = freshState();
    metaRef.current = { owner: 'guest', rev: 0, base: null };
    setGuestConflict(null);
    replaceState(fresh);
    return fresh;
  }, [replaceState]);

  const startGuest = useCallback(() => {
    const meta = metaRef.current!;
    if (meta.owner === 'guest') return;
    stashUnsynced(stateRef.current, meta);
    clearUserState();
    metaRef.current = { owner: 'guest', rev: 0, base: null };
    replaceState(freshState());
  }, [replaceState, stateRef]);

  const resolveGuestConflict = useCallback(
    (useGuestProgress: boolean) => {
      if (useGuestProgress && guestConflict) replaceCloudWith(guestConflict);
      setGuestConflict(null);
    },
    [guestConflict, replaceCloudWith]
  );

  return {
    status,
    error,
    ready: userId === null || readyFor === userId,
    guestConflict,
    resolveGuestConflict,
    syncNow: useCallback(() => sync(true), [sync]),
    hasUnsynced: useCallback(
      () => Boolean(userRef.current) && hasUnsyncedChanges(stateRef.current, metaRef.current!),
      [stateRef]
    ),
    replaceCloudWith,
    forgetDevice,
    startGuest,
  };
}
