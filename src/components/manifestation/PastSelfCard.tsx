import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Mail, Mic, Play, Square } from 'lucide-react';
import { formatVoiceDuration } from '../../services/manifestation';
import { downloadVoiceAudioFromSupabase } from '../../services/supabaseSync';
import { getVoiceBlob, saveVoiceBlob } from '../../services/voiceDb';
import type { VoiceNoteMeta } from '../../types';

interface PastSelfCardProps {
  dayOneVoice: VoiceNoteMeta | null;
  letter: VoiceNoteMeta | null;
  userId?: string | null;
  compact?: boolean;
  onOpenManifestation?: () => void;
}

/**
 * Surfaces "Me on day one" voice playback and the user's "Letter from the past"
 * from `/manifestation` inside `/neuron` and the full-screen UrgeWave.
 */
export function PastSelfCard({
  dayOneVoice,
  letter,
  userId = null,
  compact = false,
  onOpenManifestation,
}: PastSelfCardProps) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const reqIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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

  const stopPlayback = () => {
    reqIdRef.current += 1;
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
    if (mountedRef.current) {
      setPlaying(false);
      setLoading(false);
    }
  };

  const toggleVoice = async () => {
    if (!dayOneVoice) return;
    setError(null);
    if (playing || loading) {
      stopPlayback();
      return;
    }
    const reqId = ++reqIdRef.current;
    setLoading(true);
    try {
      let blob = await getVoiceBlob(dayOneVoice.id);
      if (!blob && dayOneVoice.storagePath && userId) {
        blob = await downloadVoiceAudioFromSupabase(dayOneVoice.storagePath);
        if (blob) {
          await saveVoiceBlob(dayOneVoice.id, blob).catch(() => undefined);
        }
      }
      if (!mountedRef.current || reqId !== reqIdRef.current) return;
      if (!blob) {
        setLoading(false);
        setError('Audio not found on this device. Open Manifestation to check your backup.');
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
        if (mountedRef.current) {
          setPlaying(false);
          setLoading(false);
        }
      };
      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        if (mountedRef.current) setError('Could not play this recording.');
      };
      await audio.play();
      if (!mountedRef.current || reqId !== reqIdRef.current) {
        cleanup();
        return;
      }
      setLoading(false);
      setPlaying(true);
    } catch {
      if (mountedRef.current && reqId === reqIdRef.current) {
        stopPlayback();
        setError('Could not play this recording.');
      }
    }
  };

  if (!dayOneVoice && !letter) {
    if (compact || !onOpenManifestation) return null;
    return (
      <section
        data-testid="set-day-one-voice-card"
        className="calm-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)] flex items-center justify-center shrink-0">
            <Mic className="w-5 h-5" aria-hidden="true" />
          </span>
          <p className="text-[15px] font-semibold text-[var(--ink)] min-w-0">
            Set your day one voice
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenManifestation}
          className="calm-btn-primary min-h-[44px] px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          Record voice
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>
    );
  }

  if (compact) {
    return (
      <div className="rounded-2xl border border-white/15 bg-white/8 backdrop-blur-md p-3.5 space-y-2.5 text-left">
        {dayOneVoice && (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-200">
                Me on day one
              </p>
              <p className="text-[13px] text-white/85 truncate num">
                {dayOneVoice.title} · {formatVoiceDuration(dayOneVoice.durationSeconds)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void toggleVoice()}
              aria-label={playing ? 'Stop Me on day one' : 'Play Me on day one'}
              className="min-h-[42px] px-3.5 rounded-full bg-amber-200 hover:bg-amber-100 text-[#141126] text-[12.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {playing ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  Stop
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  {loading ? 'Loading…' : 'Play'}
                </>
              )}
            </button>
          </div>
        )}
        {letter && (
          <p className={`text-[13px] text-white/90 leading-relaxed ${dayOneVoice ? 'pt-2 border-t border-white/12' : ''} whitespace-pre-wrap line-clamp-3`}>
            <span className="font-semibold text-amber-200 mr-1.5">Letter from past:</span>
            {letter.transcript}
          </p>
        )}
        {error && (
          <p role="alert" className="text-[12px] text-amber-200">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <section aria-label="Me on day one and letter from past" className="space-y-3">
      {dayOneVoice ? (
        <div
          data-testid="me-on-day-one-card"
          className="relative overflow-hidden rounded-2xl bg-[#0d1024] text-white p-5 border border-amber-200/25 shadow-lg"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 88% 18%, rgba(251, 191, 36, 0.24), transparent 55%), radial-gradient(circle at 12% 90%, rgba(129, 140, 248, 0.16), transparent 52%)',
            }}
          />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-200">
                <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                Me on day one
              </p>
              <h2 className="text-[18px] font-semibold leading-snug truncate">
                {dayOneVoice.title}
              </h2>
              <p className="text-[12.5px] text-white/75 num">
                {new Date(dayOneVoice.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                {' · '}
                {formatVoiceDuration(dayOneVoice.durationSeconds)}
              </p>
              {dayOneVoice.transcript && (
                <p className="text-[13px] text-white/85 leading-relaxed pt-1 whitespace-pre-wrap line-clamp-3">
                  &ldquo;{dayOneVoice.transcript}&rdquo;
                </p>
              )}
              {error && (
                <p role="alert" className="text-[12px] text-amber-200 pt-1">
                  {error}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void toggleVoice()}
              aria-label={playing ? 'Stop Me on day one' : 'Play Me on day one'}
              className="min-h-[46px] px-5 rounded-full bg-amber-200 hover:bg-amber-100 text-[#141126] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-transform active:scale-95"
            >
              {playing ? (
                <>
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                  Stop voice
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  {loading ? 'Loading…' : 'Play my voice'}
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        onOpenManifestation && (
          <div
            data-testid="set-day-one-voice-card"
            className="calm-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)] flex items-center justify-center shrink-0">
                <Mic className="w-5 h-5" aria-hidden="true" />
              </span>
              <p className="text-[15px] font-semibold text-[var(--ink)] min-w-0">
                Set your day one voice
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenManifestation}
              className="calm-btn-primary min-h-[44px] px-4 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              Record voice
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )
      )}

      {letter && (
        <article
          data-testid="letter-from-past-card"
          className="calm-card rounded-2xl p-5 space-y-2.5 border-[var(--amber-border)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--amber)]">
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                Letter from the past
              </p>
              <h2 className="text-[16px] font-semibold text-[var(--ink)] mt-0.5 leading-snug">
                {letter.title}
              </h2>
            </div>
            <span className="num text-[11.5px] text-[var(--ink-muted)] shrink-0">
              {new Date(letter.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
            </span>
          </div>
          <p
            className={`text-[14px] text-[var(--ink-secondary)] leading-relaxed whitespace-pre-wrap ${
              expanded ? '' : 'line-clamp-5'
            }`}
          >
            {letter.transcript}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            {letter.transcript.length > 220 ? (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-[12.5px] font-semibold text-[var(--amber)] hover:underline cursor-pointer"
              >
                {expanded ? 'Show less' : 'Read full letter'}
              </button>
            ) : (
              <span />
            )}
            {onOpenManifestation && (
              <button
                type="button"
                onClick={onOpenManifestation}
                className="text-[12.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                Edit in Manifestation
              </button>
            )}
          </div>
        </article>
      )}
    </section>
  );
}
