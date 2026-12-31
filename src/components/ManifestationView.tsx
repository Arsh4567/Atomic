import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Cloud, Mail, Mic, Play, Square, Trash2 } from 'lucide-react';
import {
  classifyManifestationNote,
  createManifestationId,
  formatVoiceDuration,
  pickDayOneVoice,
  pickLetterFromPast,
  type ManifestationKind,
} from '../services/manifestation';
import { canAccess, GUEST_MAX_WRITTEN_NOTES, type AuthRole } from '../services/permissions';
import {
  downloadVoiceAudioFromSupabase,
  uploadVoiceAudioToSupabase,
} from '../services/supabaseSync';
import { deleteVoiceBlob, getVoiceBlob, saveVoiceBlob } from '../services/voiceDb';
import type { VoiceNoteMeta } from '../types';
import { FeatureGate } from './ui/FeatureGate';
import { PageHeader } from './ui/PageHeader';

interface ManifestationViewProps {
  notes: VoiceNoteMeta[];
  roadmapDay?: number | null;
  roadmapStage?: string | null;
  userId?: string | null;
  role?: AuthRole;
  onSignIn?: () => void;
  onAddNote: (note: VoiceNoteMeta) => void;
  onDeleteNote: (id: string) => void;
  onOpenNeuron?: () => void;
}

const MODE_OPTIONS: Array<{
  id: ManifestationKind;
  label: string;
  titlePlaceholder: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  saveLabel: string;
  helper: string;
}> = [
  {
    id: 'day1_voice',
    label: 'Me on day one',
    titlePlaceholder: 'e.g. Why I am done starting over',
    bodyLabel: 'Transcript or pledge (optional)',
    bodyPlaceholder: 'Write a few words to show alongside your voice inside /neuron...',
    saveLabel: 'Save note',
    helper: 'Record your Day 1 voice message. It connects straight to /neuron as "Me on day one".',
  },
  {
    id: 'letter',
    label: 'Letter from past',
    titlePlaceholder: 'e.g. Read this when an urge hits',
    bodyLabel: 'Your letter to future you',
    bodyPlaceholder: 'Write honestly to the version of you standing at the edge of a slip...',
    saveLabel: 'Save letter',
    helper: 'Appears on /neuron whenever an urge hits so your past self speaks first.',
  },
  {
    id: 'entry',
    label: 'Daily journal',
    titlePlaceholder: 'e.g. Night reflection',
    bodyLabel: 'Journal entry',
    bodyPlaceholder: 'How did today feel? What shifted?',
    saveLabel: 'Save entry',
    helper: 'Record your voice or write a reflection on Day 1 or any day of your comeback.',
  },
];

function kindBadgeLabel(kind: ManifestationKind): string {
  if (kind === 'day1_voice') return 'Me on day one';
  if (kind === 'letter') return 'Letter from past';
  return 'Journal';
}

export const ManifestationView = memo(function ManifestationView({
  notes,
  roadmapDay = null,
  roadmapStage = null,
  userId = null,
  role = 'guest',
  onSignIn = () => {},
  onAddNote,
  onDeleteNote,
  onOpenNeuron,
}: ManifestationViewProps) {
  const canRecordCloud = canAccess(role, 'voice_recording');
  const guestLimitReached = !canRecordCloud && notes.length >= GUEST_MAX_WRITTEN_NOTES;

  const [mode, setMode] = useState<ManifestationKind>(() =>
    pickDayOneVoice(notes) ? (pickLetterFromPast(notes) ? 'entry' : 'letter') : 'day1_voice'
  );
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
  const titleRef = useRef(title);
  const transcriptRef = useRef(transcript);
  const modeRef = useRef(mode);
  const dayRef = useRef(roadmapDay);
  const mountedRef = useRef(true);
  const playReqIdRef = useRef(0);

  titleRef.current = title;
  transcriptRef.current = transcript;
  modeRef.current = mode;
  dayRef.current = roadmapDay;

  const activeDayOneVoice = useMemo(() => pickDayOneVoice(notes), [notes]);
  const activeLetter = useMemo(() => pickLetterFromPast(notes), [notes]);
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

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

  async function handleStartRecording(targetKind: ManifestationKind) {
    setError(null);
    if (!canRecordCloud) {
      setError('Sign in to record private voice memos synced to your account.');
      return;
    }
    if (!canRecord) {
      setError('Audio recording is not supported in this browser. You can write a letter or entry below.');
      return;
    }
    modeRef.current = targetKind;
    setMode(targetKind);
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
          setError('Recording failed unexpectedly. You can save a written entry below.');
        }
      };

      recorder.onstop = async () => {
        const finalDuration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const kind: ManifestationKind = modeRef.current === 'letter' ? 'entry' : modeRef.current;
        const id = createManifestationId(kind);
        const capturedTitle = titleRef.current.trim();
        const capturedTranscript = transcriptRef.current.trim();
        const day = dayRef.current;
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const savedHere = await saveVoiceBlob(id, blob).then(
          () => true,
          () => false
        );
        let storagePath: string | undefined;
        if (userId) {
          const uploaded = await uploadVoiceAudioToSupabase(userId, id, blob, finalMime);
          storagePath = uploaded.storagePath || undefined;
        }
        if (!savedHere && !storagePath) {
          if (mountedRef.current) {
            setError('Could not save the recording. This device may be out of storage.');
          }
          return;
        }
        const dayLabel = day !== null ? `Day ${day}` : null;
        const defaultTitle =
          kind === 'day1_voice'
            ? 'Me on day one'
            : dayLabel
              ? `${dayLabel} · Voice check-in`
              : `Voice entry ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        onAddNote({
          id,
          createdAt: new Date().toISOString(),
          title: capturedTitle || defaultTitle,
          transcript: capturedTranscript,
          durationSeconds: finalDuration,
          hasAudio: true,
          mimeType: finalMime,
          storagePath,
        });
        if (!mountedRef.current) return;
        if (userId && !storagePath) {
          setError('Saved on this device. The cloud copy uploads when you are back online.');
        }
        setTitle('');
        setTranscript('');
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
          ? 'Microphone permission was denied. You can still write a letter or journal below.'
          : 'Could not start microphone recording. You can still write a letter or journal below.'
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
      setError(`Guest mode allows up to ${GUEST_MAX_WRITTEN_NOTES} written notes. Sign in for unlimited letters, journals, and voice recordings.`);
      return;
    }
    if (!title.trim() && !transcript.trim()) {
      setError('Write a few words before saving.');
      return;
    }
    const saveKind: ManifestationKind = mode === 'letter' ? 'letter' : 'entry';
    const dayPrefix = roadmapDay !== null && mode !== 'letter' ? `Day ${roadmapDay} · ` : '';
    const defaultTitle =
      saveKind === 'letter'
        ? roadmapDay !== null
          ? `Letter from Day ${roadmapDay}`
          : 'Letter from the past'
        : `${dayPrefix}Journal entry`;

    onAddNote({
      id: createManifestationId(saveKind),
      createdAt: new Date().toISOString(),
      title: title.trim() || defaultTitle,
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
          await saveVoiceBlob(note.id, blob).catch(() => undefined);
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
        title="Manifestation"
        active={recording}
        action={
          <span className="num px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[11.5px] font-medium text-[var(--ink-secondary)] whitespace-nowrap">
            {roadmapDay !== null ? `Day ${roadmapDay}${roadmapStage ? ` · ${roadmapStage}` : ''}` : `${notes.length} saved`}
          </span>
        }
      />

      {/* Live link status showing what plays on /neuron */}
      <section className="calm-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[13px] font-semibold text-[var(--ink)]">Connected to /neuron</p>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              Your Day 1 voice and letter from the past appear automatically whenever an urge hits.
            </p>
          </div>
          {onOpenNeuron && (
            <button
              type="button"
              onClick={onOpenNeuron}
              className="calm-btn-secondary min-h-[40px] px-3.5 rounded-xl text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Preview on /neuron
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
                Me on day one
              </p>
              <p className="text-[13px] font-medium text-[var(--ink)] truncate">
                {activeDayOneVoice ? activeDayOneVoice.title : 'Not recorded yet'}
              </p>
            </div>
            {activeDayOneVoice && (
              <button
                type="button"
                onClick={() => void handlePlay(activeDayOneVoice)}
                aria-label={playingId === activeDayOneVoice.id ? 'Stop Me on day one' : 'Play Me on day one'}
                className="w-11 h-11 rounded-full bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)] hover:brightness-110 flex items-center justify-center shrink-0 cursor-pointer transition-ui"
              >
                {playingId === activeDayOneVoice.id ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[var(--inset-well)] border border-[var(--border-subtle)] px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--amber)]">
              Letter from past
            </p>
            <p className="text-[13px] font-medium text-[var(--ink)] truncate">
              {activeLetter ? activeLetter.title : 'Not written yet'}
            </p>
          </div>
        </div>
      </section>

      {!canRecordCloud && (
        <FeatureGate permission="voice_recording" onSignIn={onSignIn} compact />
      )}

      {/* Composer */}
      <section className="calm-card rounded-2xl p-5 space-y-4">
        <div
          role="tablist"
          aria-label="Manifestation entry type"
          className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--inset-well)] border border-[var(--border)]"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.id;
            const Icon = opt.id === 'day1_voice' ? Mic : opt.id === 'letter' ? Mail : BookOpen;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(opt.id);
                  setError(null);
                }}
                className={`min-h-[42px] px-2.5 rounded-xl text-[12px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                  active
                    ? 'bg-[var(--segment-active-bg)] text-[var(--segment-active-fg)] border border-[var(--segment-active-border)] shadow-sm'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[13px] text-[var(--ink-secondary)]">{activeModeMeta.helper}</p>

        <form onSubmit={handleSaveTextNote} className="space-y-3">
          <div>
            <label htmlFor="manifest-title" className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
              Title (optional)
            </label>
            <input
              id="manifest-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={activeModeMeta.titlePlaceholder}
              className="calm-input w-full min-h-[44px] rounded-xl px-3.5 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="manifest-body" className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
              {activeModeMeta.bodyLabel}
            </label>
            <textarea
              id="manifest-body"
              rows={mode === 'letter' ? 5 : 3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={activeModeMeta.bodyPlaceholder}
              className="calm-input w-full rounded-xl p-3.5 text-[14px] resize-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-[12px] font-medium text-[var(--terracotta)]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {mode !== 'letter' && (
              recording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--terracotta)] text-[var(--ink-on-accent)] text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-4 h-4" strokeWidth={2.2} aria-hidden="true" />
                  Stop &amp; save · <span className="num">{formatVoiceDuration(recordSeconds)}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canRecordCloud}
                  onClick={() => void handleStartRecording(mode)}
                  className={`${
                    mode === 'day1_voice' ? 'calm-btn-primary' : 'calm-btn-secondary'
                  } disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px] px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap`}
                >
                  <Mic className="w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                  {canRecordCloud
                    ? mode === 'day1_voice'
                      ? 'Record "Me on day one"'
                      : 'Record voice'
                    : 'Record (sign in first)'}
                </button>
              )
            )}

            {mode !== 'day1_voice' && (
              <button
                type="submit"
                disabled={guestLimitReached}
                className="calm-btn-primary disabled:opacity-45 disabled:cursor-not-allowed min-h-[44px] px-4 rounded-xl text-[13.5px] font-semibold cursor-pointer whitespace-nowrap"
              >
                {guestLimitReached ? `Guest limit (${GUEST_MAX_WRITTEN_NOTES})` : activeModeMeta.saveLabel}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Saved Timeline */}
      <section className="calm-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-baseline justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Your manifestation timeline</h2>
          <span className="text-[12px] text-[var(--ink-secondary)]">
            {canRecordCloud ? 'Private to you' : 'Only on this device'}
          </span>
        </div>

        {notes.length === 0 ? (
          <p className="p-8 text-center text-[13px] text-[var(--ink-secondary)]">
            Nothing saved yet. Record &ldquo;Me on day one&rdquo; or write your first letter from the past.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {notes.map((note) => {
              const kind = classifyManifestationNote(note);
              return (
                <li key={note.id} className="px-5 py-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug truncate">
                        {note.title}
                      </p>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          kind === 'entry'
                            ? 'bg-[var(--inset-well)] text-[var(--ink-secondary)] border border-[var(--border)]'
                            : 'bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber-border)]'
                        }`}
                      >
                        {kindBadgeLabel(kind)}
                      </span>
                      {note.storagePath && (
                        <span
                          title="Backed up to your private storage"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--sage-soft)] text-[var(--sage-strong)] text-[11px] font-medium shrink-0"
                        >
                          <Cloud className="w-3 h-3" aria-hidden="true" />
                          Backed up
                        </span>
                      )}
                    </div>
                    {note.transcript && (
                      <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed whitespace-pre-wrap">
                        {note.transcript}
                      </p>
                    )}
                    <p className="num text-[11px] text-[var(--ink-muted)]">
                      {new Date(note.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                      {' · '}
                      {new Date(note.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {note.hasAudio ? ` · ${formatVoiceDuration(note.durationSeconds)}` : ' · Written'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {note.hasAudio && (
                      <button
                        type="button"
                        onClick={() => void handlePlay(note)}
                        aria-label={playingId === note.id ? `Stop ${note.title}` : `Play ${note.title}`}
                        className="calm-btn-secondary min-h-[44px] min-w-[44px] rounded-lg inline-flex items-center justify-center cursor-pointer"
                      >
                        {playingId === note.id ? (
                          <Square className="w-3.5 h-3.5 text-[var(--amber)] fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 text-[var(--amber)] fill-current" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(note)}
                      aria-label={`Delete ${note.title}`}
                      className="calm-btn-secondary min-h-[44px] min-w-[44px] rounded-lg inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--terracotta)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
});
