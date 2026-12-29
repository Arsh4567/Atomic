import { flushSync } from 'react-dom';

const supported = typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
if (supported) document.documentElement.dataset.vt = '';

/** A lazy screen shows this marker until its code is there. */
export const LOADING_MARK = 'data-screen-loading';

async function screenIsReady(): Promise<void> {
  const start = performance.now();
  while (document.querySelector(`[${LOADING_MARK}]`) && performance.now() - start < 260) {
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
}

/**
 * Changes the screen with a short slide where the browser can do it (View Transitions).
 * Everywhere else, and with reduced motion, the change is instant.
 */
export function changeScreen(update: () => void, direction: 1 | -1 = 1): void {
  const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!supported || still || document.hidden) {
    update();
    return;
  }
  document.documentElement.style.setProperty('--nav-dir', String(direction));
  const transition = document.startViewTransition(async () => {
    flushSync(update);
    await screenIsReady();
  });
  // A newer change skips this one. That is fine, and not an error to report
  transition.ready.catch(() => undefined);
  transition.finished.catch(() => undefined);
}
