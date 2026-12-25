import { memo, useEffect, useRef, useState } from 'react';
import { Cloud, Mic, Play, Square, Trash2 } from 'lucide-react';
import { canAccess, GUEST_MAX_WRITTEN_NOTES, type AuthRole } from '../services/permissions';
import {
  downloadVoiceAudioFromSupabase,
  uploadVoiceAudioToSupabase,
} from '../services/supabaseSync';
import { deleteVoiceBlob, getVoiceBlob, saveVoiceBlob } from '../services/voiceDb';
import type { VoiceNoteMeta } from '../types';
import { FeatureGate } from './ui/FeatureGate';
import { PageHeader } from './ui/PageHeader';

interface VoiceJournalViewProps {
  notes: VoiceNoteMeta[];
  userId?: string | null;
  role?: AuthRole;
  onSignIn?: () => void;
  onAddNote: (note: VoiceNoteMeta) => void;
  onDeleteNote: (id: string) => void;
}

function formatDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const VoiceJournalView = memo(function VoiceJournalView({
  notes,
  userId = null,
  role = 'guest',
  onSignIn = () => {},
  onAddNote,
  onDeleteNote,
}: VoiceJournalViewProps) {
  const canRecordCloud = canAccess(role, 'voice_recording');
  const guestLimitReached = !canRecordCloud && notes.length >= GUEST_MAX_WRITTEN_NOTES;

  const [title, setTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const startTimeRef = useRef<number>(0);
  const titleRef = useRef<string>(title);
  const transcriptRef = useRef<string>(transcript);
  const mountedRef = useRef<boolean>(true);
  const playReqIdRef = useRef<number>(0);

  titleRef.current = title;
  transcriptRef.current = transcript;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onerror = null;
        if (recorderRef.current.state !== 'inactive') {
          try {
            recorderRef.current.stop();
          } catch {
            // Ignore stop error on unmount
          }
        }
        recorderRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.pause();
        audioElRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  const canRecord =
    canRecordCloud &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  async function handleStartRecording() {
    setError(null);
    if (!canRecordCloud) {
      setError('Sign in with Google to record private voice memos stored in Supabase.');
      return;
    }
    if (!canRecord) {
      setError('Audio recording is not supported in this browser. You can write a text note below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onerror = () => {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (mountedRef.current) {
          setRecording(false);
          setError('Recording failed unexpectedly. You can save a written note below.');
        }
      };

      recorder.onstop = async () => {
        const finalDuration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const id = `voice-${Date.now()}`;
        const capturedTitle = titleRef.current.trim();
        const capturedTranscript = transcriptRef.current.trim();
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        if (!mountedRef.current) return;

        try {
          await saveVoiceBlob(id, blob);
          let storagePath: string | undefined;
          if (userId) {
            const uploaded = await uploadVoiceAudioToSupabase(userId, id, blob, finalMime);
            if (uploaded.storagePath) {
              storagePath = uploaded.storagePath;
            } else if (mountedRef.current && uploaded.error) {
              setError('Saved locally — cloud upload will retry after signing in again.');
            }
          }
          if (!mountedRef.current) return;
          onAddNote({
            id,
            createdAt: new Date().toISOString(),
            title:
              capturedTitle ||
              `Voice reflection ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            transcript: capturedTranscript,
            durationSeconds: finalDuration,
            hasAudio: true,
            mimeType: finalMime,
            storagePath,
          });
          setTitle('');
          setTranscript('');
        } catch {
          if (mountedRef.current) {
            setError('Could not save recording locally in IndexedDB.');
          }
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - startTimeRef.current) / 1000));
      }, 500);
    } catch (err) {
      if (!mountedRef.current) return;
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setError(
        isDenied
          ? 'Microphone permission was denied. You can still log a written note below.'
          : 'Could not start microphone recording. You can still log a written note below.'
      );
    }
  }

  function handleStopRecording() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  function handleSaveTextNote(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (guestLimitReached) {
      setError(`Guest mode allows up to ${GUEST_MAX_WRITTEN_NOTES} written notes. Sign in with Google for unlimited notes and voice memos.`);
      return;
    }
    if (!title.trim() && !transcript.trim()) {
      setError('Write a brief thought before saving.');
      return;
    }
    onAddNote({
      id: `note-${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: title.trim() || 'Written reflection',
      transcript: transcript.trim(),
      durationSeconds: 0,
      hasAudio: false,
      mimeType: 'text/plain',
    });
    setTitle('');
    setTranscript('');
  }

  async function handlePlay(note: VoiceNoteMeta) {
    setError(null);
    if (playingId === note.id && audioElRef.current) {
      audioElRef.current.pause();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      setPlayingId(null);
      return;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    const reqId = ++playReqIdRef.current;
    try {
      let blob = await getVoiceBlob(note.id);
      if (!blob && note.storagePath && userId) {
        blob = await downloadVoiceAudioFromSupabase(note.storagePath);
        if (blob) {
          await saveVoiceBlob(note.id, blob).catch(() => {
            // Best-effort local cache hydration
          });
        }
      }
      if (!mountedRef.current || reqId !== playReqIdRef.current) return;
      if (!blob) {
        setError('Audio recording was not found locally or in cloud storage.');
        return;
      }
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioElRef.current = audio;
      const cleanup = () => {
        if (audioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioUrlRef.current = null;
        }
        if (mountedRef.current) setPlayingId(null);
      };
      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        if (mountedRef.current) setError('Could not play this recording.');
      };
      setPlayingId(note.id);
      await audio.play();
    } catch {
      if (mountedRef.current && reqId === playReqIdRef.current) {
        setPlayingId(null);
        setError('Could not play this recording.');
      }
    }
  }

  async function handleDelete(note: VoiceNoteMeta) {
    if (playingId === note.id && audioElRef.current) {
      audioElRef.current.pause();
      setPlayingId(null);
    }
    if (note.hasAudio) {
      try {
        await deleteVoiceBlob(note.id);
      } catch {
        // Ignore missing blob
      }
    }
    onDeleteNote(note.id);
  }

  return (
    <div className="space-y-5 animate-panel-in">
      <PageHeader
        emoji="voice"
        title="Voice"
        active={recording}
        action={
          <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11.5px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
            {canRecordCloud
              ? `${notes.length} saved`
              : `${notes.length}/${GUEST_MAX_WRITTEN_NOTES} notes`}
          </span>
        }
      />

      {!canRecordCloud && (
        <FeatureGate permission="voice_recording" onSignIn={onSignIn} compact />
      )}

      <section className="calm-card rounded-2xl p-5 space-y-4">
        <form onSubmit={handleSaveTextNote} className="space-y-3">
          <div>
            <label htmlFor="voice-title" className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
              Title (optional)
            </label>
            <input
              id="voice-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Evening check-in"
              className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="voice-note" className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
              Note
            </label>
            <textarea
              id="voice-note"
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="What felt easy or hard today?"
              className="calm-input w-full rounded-xl p-3.5 text-[14px] resize-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-[12px] font-medium text-[var(--terracotta)]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {recording ? (
              <button
                type="button"
                onClick={handleStopRecording}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                Stop &amp; save · <span className="num">{formatDuration(recordSeconds)}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canRecordCloud}
                onClick={() => void handleStartRecording()}
                className="calm-btn-primary disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                {canRecordCloud ? 'Record voice memo' : 'Voice memo (Sign in)'}
              </button>
            )}

            <button
              type="submit"
              disabled={guestLimitReached}
              className="calm-btn-secondary disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px] px-4 rounded-xl text-[13px] font-medium cursor-pointer whitespace-nowrap"
            >
              {guestLimitReached ? `Guest limit (${GUEST_MAX_WRITTEN_NOTES})` : 'Save written note'}
            </button>
          </div>
        </form>
      </section>

      <section className="calm-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-baseline justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Saved reflections</h2>
          <span className="text-[12px] text-[var(--ink-secondary)]">
            {canRecordCloud ? 'Private · IndexedDB + Supabase Storage' : 'Private · Local only'}
          </span>
        </div>

        {notes.length === 0 ? (
          <p className="p-8 text-center text-[13px] text-[var(--ink-secondary)]">
            No reflections saved yet. Record a short voice check-in or write a few lines above.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {notes.map((note) => (
              <li key={note.id} className="px-5 py-4 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug truncate">
                      {note.title}
                    </p>
                    {note.storagePath && (
                      <span
                        title="Backed up in private Supabase Storage"
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--sage-soft)] text-[var(--sage)] text-[10px] font-medium shrink-0"
                      >
                        <Cloud className="w-3 h-3" aria-hidden="true" />
                        Cloud
                      </span>
                    )}
                  </div>
                  {note.transcript && (
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed whitespace-pre-wrap">
                      {note.transcript}
                    </p>
                  )}
                  <p className="num text-[11px] text-[var(--ink-muted)]">
                    {new Date(note.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    {' · '}
                    {new Date(note.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {note.hasAudio ? ` · ${formatDuration(note.durationSeconds)}` : ' · Text'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {note.hasAudio && (
                    <button
                      type="button"
                      onClick={() => void handlePlay(note)}
                      aria-label={playingId === note.id ? `Stop ${note.title}` : `Play ${note.title}`}
                      className="calm-btn-secondary min-h-[38px] min-w-[38px] rounded-lg inline-flex items-center justify-center cursor-pointer"
                    >
                      {playingId === note.id ? (
                        <Square className="w-3.5 h-3.5 text-[var(--sage)]" />
                      ) : (
                        <Play className="w-3.5 h-3.5 text-[var(--sage)]" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(note)}
                    aria-label={`Delete ${note.title}`}
                    className="calm-btn-secondary min-h-[38px] min-w-[38px] rounded-lg inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--terracotta)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
});
