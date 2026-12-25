import { memo } from 'react';
import type { AuthRole } from '../services/permissions';
import type { FocusSessionRecord } from '../types';
import { FocusChamberView } from './focus/FocusChamberView';

interface FocusViewProps {
  sessions: FocusSessionRecord[];
  role?: AuthRole;
  onSignIn?: () => void;
  onCompleteSession: (record: FocusSessionRecord) => void;
  onUpdateResumeNote?: (sessionId: string, note: string) => void;
}

export const FocusView = memo(function FocusView({
  sessions,
  role = 'member',
  onSignIn = () => {},
  onCompleteSession,
  onUpdateResumeNote = () => {},
}: FocusViewProps) {
  return (
    <FocusChamberView
      sessions={sessions}
      role={role}
      onSignIn={onSignIn}
      onCompleteSession={onCompleteSession}
      onUpdateResumeNote={onUpdateResumeNote}
    />
  );
});
