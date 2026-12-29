import { memo } from 'react';
import type { RuleStatus } from '../engine/akrasiaEngine';
import type { SlipEventType, UrgeEventRecord, UrgeLogEntry } from '../types';
import { UrgeInterceptorView } from './urge/UrgeInterceptorView';

export interface InterceptViewProps {
  ruleStatuses: RuleStatus[];
  onUrgeSurfed: (event: UrgeEventRecord, legacyEntry: UrgeLogEntry, eloCredited: boolean) => void;
  onRecordSlip: (
    event: UrgeEventRecord,
    legacyEntry: UrgeLogEntry,
    slipType: SlipEventType,
    positiveCargo?: string,
    trigger?: string
  ) => void;
  onLogBypass: (event: UrgeEventRecord, legacyEntry: UrgeLogEntry) => void;
  onAddFailureResume?: (entry: { trigger: string; loophole: string; ruleUpgrade: string }) => void;
  onOpenVoice: () => void;
  onOpenFocus: () => void;
  onReturnToday: () => void;
}

export const InterceptView = memo(function InterceptView(props: InterceptViewProps) {
  return <UrgeInterceptorView {...props} />;
});
