import { memo } from 'react';
import type { FocusSessionRecord } from '../types';
import { FocusChamberView } from './focus/FocusChamberView';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  onCompleteSession: (record: FocusSessionRecord) => void;
  onUpdateResumeNote?: (sessionId: string, note: string) => void;
}

export const FocusView = memo(function FocusView({
  sessions,
  onCompleteSession,
  onUpdateResumeNote = () => {},
}: FocusViewProps) {
  return (
    <FocusChamberView
      sessions={sessions}
      onCompleteSession={onCompleteSession}
      onUpdateResumeNote={onUpdateResumeNote}
    />
  );
});
