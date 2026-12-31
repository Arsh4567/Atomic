import type { VoiceNoteMeta } from '../types';

export type ManifestationKind = 'day1_voice' | 'letter' | 'entry';

const DAY1_VOICE_PREFIX = 'day1-voice-';
const LETTER_PREFIX = 'letter-past-';
const ENTRY_PREFIX = 'manifest-';

/** Build a stable note id whose prefix persists through Supabase `voice_notes` with zero schema changes. */
export function createManifestationId(kind: ManifestationKind, now = Date.now()): string {
  if (kind === 'day1_voice') return `${DAY1_VOICE_PREFIX}${now}`;
  if (kind === 'letter') return `${LETTER_PREFIX}${now}`;
  return `${ENTRY_PREFIX}${now}`;
}

/** Identify whether a saved voice/journal entry is a Day-1 voice capsule, Letter from the past, or regular entry. */
export function classifyManifestationNote(note: VoiceNoteMeta): ManifestationKind {
  const id = note.id.toLowerCase();
  const title = note.title.toLowerCase();
  if (note.hasAudio && (id.startsWith(DAY1_VOICE_PREFIX) || /\b(day\s*1|day\s*one|me on day one)\b/.test(title))) {
    return 'day1_voice';
  }
  if (!note.hasAudio && (id.startsWith(LETTER_PREFIX) || /\bletter\b/.test(title))) {
    return 'letter';
  }
  return 'entry';
}

/** Pick the voice note surfaced as "Me on day one" on /neuron (explicit Day-1 voice first, else earliest audio). */
export function pickDayOneVoice(notes: VoiceNoteMeta[]): VoiceNoteMeta | null {
  const audioNotes = notes.filter((n) => n.hasAudio);
  if (audioNotes.length === 0) return null;

  const explicit = audioNotes.filter((n) => classifyManifestationNote(n) === 'day1_voice');
  const pool = explicit.length > 0 ? explicit : audioNotes;

  return [...pool].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0] ?? null;
}

/** Pick the latest written "Letter from the past" surfaced on /neuron. */
export function pickLetterFromPast(notes: VoiceNoteMeta[]): VoiceNoteMeta | null {
  const letters = notes
    .filter((n) => !n.hasAudio && n.transcript.trim().length > 0 && classifyManifestationNote(n) === 'letter')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return letters[0] ?? null;
}

/** Format a note duration in `m:ss` format. */
export function formatVoiceDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
