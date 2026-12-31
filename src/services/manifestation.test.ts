import test from 'node:test';
import assert from 'node:assert/strict';
import type { VoiceNoteMeta } from '../types';
import {
  classifyManifestationNote,
  createManifestationId,
  formatVoiceDuration,
  pickDayOneVoice,
  pickLetterFromPast,
} from './manifestation';

function makeNote(overrides: Partial<VoiceNoteMeta>): VoiceNoteMeta {
  return {
    id: 'note-1',
    createdAt: '2026-12-31T05:00:00.000Z',
    title: 'Note',
    transcript: '',
    durationSeconds: 0,
    hasAudio: false,
    mimeType: 'text/plain',
    ...overrides,
  };
}

test('createManifestationId encodes kind prefixes that persist across sync', () => {
  assert.equal(createManifestationId('day1_voice', 123), 'day1-voice-123');
  assert.equal(createManifestationId('letter', 456), 'letter-past-456');
  assert.equal(createManifestationId('entry', 789), 'manifest-789');
});

test('classifyManifestationNote detects Day-1 voices and letters from id or title', () => {
  assert.equal(
    classifyManifestationNote(makeNote({ id: 'day1-voice-1', hasAudio: true, title: 'My pledge' })),
    'day1_voice'
  );
  assert.equal(
    classifyManifestationNote(makeNote({ id: 'voice-2', hasAudio: true, title: 'Me on day one' })),
    'day1_voice'
  );
  assert.equal(
    classifyManifestationNote(makeNote({ id: 'letter-past-1', hasAudio: false, title: 'Read this when weak' })),
    'letter'
  );
  assert.equal(
    classifyManifestationNote(makeNote({ id: 'note-3', hasAudio: false, title: 'Letter to future me' })),
    'letter'
  );
  assert.equal(
    classifyManifestationNote(makeNote({ id: 'manifest-4', hasAudio: false, title: 'Evening reflection' })),
    'entry'
  );
});

test('pickDayOneVoice prefers explicit Day-1 recording, otherwise earliest audio', () => {
  const earlierGeneric = makeNote({
    id: 'voice-old',
    createdAt: '2026-12-20T00:00:00.000Z',
    hasAudio: true,
    title: 'Random memo',
  });
  const dayOne = makeNote({
    id: 'day1-voice-2',
    createdAt: '2026-12-30T00:00:00.000Z',
    hasAudio: true,
    title: 'Day 1 · Me on day one',
  });
  const laterGeneric = makeNote({
    id: 'voice-new',
    createdAt: '2026-12-31T00:00:00.000Z',
    hasAudio: true,
    title: 'Day 2 check-in',
  });
  const textOnly = makeNote({ id: 'text-1', hasAudio: false, title: 'Day 1 text' });

  assert.equal(pickDayOneVoice([textOnly]), null);
  assert.equal(pickDayOneVoice([laterGeneric, earlierGeneric])?.id, 'voice-old');
  assert.equal(pickDayOneVoice([laterGeneric, dayOne, earlierGeneric])?.id, 'day1-voice-2');
});

test('pickLetterFromPast returns the latest non-empty written letter', () => {
  const emptyLetter = makeNote({ id: 'letter-past-9', createdAt: '2027-01-05T00:00:00.000Z', transcript: '   ' });
  const olderLetter = makeNote({
    id: 'letter-past-1',
    createdAt: '2027-01-01T00:00:00.000Z',
    title: 'Letter from the past',
    transcript: 'Remember why you stopped.',
  });
  const newerLetter = makeNote({
    id: 'letter-past-2',
    createdAt: '2027-01-03T00:00:00.000Z',
    title: 'Letter from day 3',
    transcript: 'Do not trade 90 days for 5 minutes.',
  });
  const entry = makeNote({
    id: 'manifest-1',
    createdAt: '2027-01-04T00:00:00.000Z',
    title: 'Normal journal',
    transcript: 'Good day.',
  });

  assert.equal(pickLetterFromPast([emptyLetter, olderLetter, entry, newerLetter])?.id, 'letter-past-2');
  assert.equal(pickLetterFromPast([emptyLetter, entry]), null);
});

test('formatVoiceDuration formats seconds safely', () => {
  assert.equal(formatVoiceDuration(-2), '0:00');
  assert.equal(formatVoiceDuration(65), '1:05');
});
