import type { UserState } from '../types';

export const OUTSTAND_TOUR_STORAGE_KEY = 'elohabit_outstand_tour_v1_done';

export function hasCompletedOutstandTourLocal(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(OUTSTAND_TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOutstandTourDoneLocal(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OUTSTAND_TOUR_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export interface OutstandTourEligibility {
  skippedSetup: boolean;
  isRecalibrating: boolean;
  isAutostart: boolean;
  localDone?: boolean;
}

/**
 * Outstand runs strictly once per person:
 * - Shows right after a guest or new account enters the main app.
 * - Never repeats after a guest later signs in because the device flag stays set
 *   and merges into UserState.outstandTourDone.
 */
export function shouldAutoShowOutstandTour(
  state: Pick<UserState, 'onboarded' | 'outstandTourDone'>,
  options: OutstandTourEligibility
): boolean {
  const localDone = options.localDone ?? hasCompletedOutstandTourLocal();
  if (localDone || state.outstandTourDone) return false;
  if (options.isAutostart || options.isRecalibrating) return false;
  return state.onboarded || options.skippedSetup;
}

export function markOutstandTourDoneOnState(state: UserState): UserState {
  if (state.outstandTourDone) return state;
  return { ...state, outstandTourDone: true };
}
