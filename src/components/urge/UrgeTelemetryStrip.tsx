import { memo } from 'react';
import type { DailyUrgeTelemetry } from '../../services/urgeService';

interface UrgeTelemetryStripProps {
  telemetry: DailyUrgeTelemetry;
  compact?: boolean;
}

export const UrgeTelemetryStrip = memo(function UrgeTelemetryStrip({
  telemetry,
  compact = false,
}: UrgeTelemetryStripProps) {
  const remaining = Math.max(0, telemetry.maxCreditedPerDay - telemetry.creditedSurfedCount);

  return (
    <div
      data-testid="urge-telemetry-strip"
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--inset-well)] px-4 py-3 ${
        compact ? 'text-[12px]' : 'text-[13px]'
      }`}
    >
      <p className="font-medium text-[var(--ink)] leading-snug num">
        {telemetry.summaryText}
      </p>
      <p className="text-[11px] sm:text-[12px] text-[var(--ink-secondary)] mt-1 leading-snug num">
        {telemetry.creditedSurfedCount}/{telemetry.maxCreditedPerDay} daily Elo credits used
        {remaining > 0 ? ` (${remaining} left)` : ' (cap reached)'}
        {telemetry.slipsWithCargo > 0
          ? ` · ${telemetry.slipsWithCargo} slip${telemetry.slipsWithCargo === 1 ? '' : 's'} with recovery action`
          : ''}
        {telemetry.slipsOnly > 0
          ? ` · ${telemetry.slipsOnly} honest slip${telemetry.slipsOnly === 1 ? '' : 's'}`
          : ''}
      </p>
    </div>
  );
});
