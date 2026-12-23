import { memo, useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2 } from 'lucide-react';
import { deleteVoiceBlob, getVoiceBlob, saveVoiceBlob } from '../services/voiceDb';
import type { VoiceNoteMeta } from '../types';

interface VoiceJournalViewProps {
  notes: VoiceNoteMeta[];
  onAddNote: (note: VoiceNoteMeta) => void;
  onDeleteNote: (id: string) => void;
}

function formatDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const VoiceJournalView = memo(function VoiceJournalView({
  notes,
  onAddNote,
  onDeleteNote,
}: VoiceJournalViewProps) {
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

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
    };
  }, []);

  const canRecord =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  async function handleStartRecording() {
    setError(null);
    if (!canRecord) {
      setError('Audio recording is not supported in this browser. You can write a text note below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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

      recorder.onstop = async () => {
        const finalDuration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const finalMime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const id = `voice-${Date.now()}`;
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        try {
          await saveVoiceBlob(id, blob);
          onAddNote({
            id,
            createdAt: new Date().toISOString(),
            title: title.trim() || `Voice reflection ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            transcript: transcript.trim(),
            durationSeconds: finalDuration,
            hasAudio: true,
            mimeType: finalMime,
          });
          setTitle('');
          setTranscript('');
        } catch {
          setError('Could not save recording locally in IndexedDB.');
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.round((Date.now() - startTimeRef.current) / 1000));
      }, 500);
    } catch {
      setError('Microphone permission was denied. You can still log a written note below.');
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
      setPlayingId(null);
      return;
    }
    try {
      const blob = await getVoiceBlob(note.id);
      if (!blob) {
        setError('Audio recording was not found in local storage.');
        return;
      }
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioElRef.current = audio;
      audio.onended = () => setPlayingId(null);
      setPlayingId(note.id);
      await audio.play();
    } catch {
      setPlayingId(null);
      setError('Could not play this local recording.');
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
    <div className="space-y-6 max-w-3xl mx-auto animate-panel-in">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <div>
          <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            Voice journal
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] mt-0.5">
            Record or write honest check-ins. Everything stays on this device.
          </p>
        </div>
        <span className="num text-[12px] text-[var(--ink-secondary)] whitespace-nowrap">
          {notes.length} saved locally
        </span>
      </div>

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
                Stop & save · <span className="num">{formatDuration(recordSeconds)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartRecording()}
                className="calm-btn-primary min-h-[44px] px-4 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
                Record voice memo
              </button>
            )}

            <button
              type="submit"
              className="calm-btn-secondary min-h-[44px] px-4 rounded-xl text-[13px] font-medium cursor-pointer whitespace-nowrap"
            >
              Save written note
            </button>
          </div>
        </form>
      </section>

      <section className="calm-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-baseline justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">Saved reflections</h2>
          <span className="text-[12px] text-[var(--ink-secondary)]">Private · IndexedDB</span>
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
                  <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
                    {note.title}
                  </p>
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
                      aria-label={playingId === note.id ? `Pause ${note.title}` : `Play ${note.title}`}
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
