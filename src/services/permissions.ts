export type AuthRole = 'guest' | 'member';

export type PermissionKey =
  | 'cloud_sync'
  | 'voice_recording'
  | 'akrasia_rules'
  | 'inn_mode'
  | 'full_plan_edit'
  | 'catalog_import_export'
  | 'ai_calibration'
  | 'focus_advanced'
  | 'proof_share';

export interface PermissionMeta {
  title: string;
  description: string;
  guestAllowance: string;
}

export const PERMISSION_CATALOG: Record<PermissionKey, PermissionMeta> = {
  cloud_sync: {
    title: 'Cloud sync',
    description: 'Sync habits, scores, and logs across devices.',
    guestAllowance: 'Local browser only.',
  },
  voice_recording: {
    title: 'Voice memos',
    description: 'Record and store private audio journals.',
    guestAllowance: 'Written notes only.',
  },
  akrasia_rules: {
    title: 'Locked rules',
    description: '7-day cooling queue for rule changes.',
    guestAllowance: 'Read-only preview.',
  },
  inn_mode: {
    title: 'Inn Mode',
    description: 'Pause rating and streak drain while resting.',
    guestAllowance: 'Sign in required.',
  },
  full_plan_edit: {
    title: 'Full plan',
    description: 'Manage up to 6 active daily habits.',
    guestAllowance: 'Starter preview only.',
  },
  catalog_import_export: {
    title: 'Drive backups',
    description: 'Back up and sync habit JSON to Drive.',
    guestAllowance: 'Import locally on System.',
  },
  ai_calibration: {
    title: 'AI calibration',
    description: 'Tune your plan with Gemini.',
    guestAllowance: 'Offline calibration active.',
  },
  focus_advanced: {
    title: 'Advanced focus',
    description: '50/10, 90/20, Strict mode, and NSDR.',
    guestAllowance: '15/5 and 25/5 unlocked.',
  },
  proof_share: {
    title: 'Share cards',
    description: 'Verified 7-day shipped streak cards.',
    guestAllowance: 'Sign in to unlock.',
  },
};

export const GUEST_MAX_ACTIVE_HABITS = 3;
export const GUEST_MAX_WRITTEN_NOTES = 3;

export function canAccess(role: AuthRole, permission: PermissionKey): boolean {
  if (role === 'member') return true;
  // Guests have read/trial access only; all account-level and cloud-backed mutations require sign-in.
  switch (permission) {
    case 'cloud_sync':
    case 'voice_recording':
    case 'akrasia_rules':
    case 'inn_mode':
    case 'full_plan_edit':
    case 'catalog_import_export':
    case 'ai_calibration':
    case 'focus_advanced':
    case 'proof_share':
      return false;
  }
}

export function getPermissionMeta(permission: PermissionKey): PermissionMeta {
  return PERMISSION_CATALOG[permission];
}
