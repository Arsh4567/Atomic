import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open dialogs, newest last. Only the top one reacts to Escape and Tab. */
const openDialogs: symbol[] = [];
/** Active scroll-lock owners (dialogs + sidebar). Body unlocks once the last owner releases. */
const scrollLockOwners = new Set<symbol>();

/** Lock document body scrolling safely across overlapping dialogs and drawers. */
export function lockBodyScroll(): () => void {
  const token = Symbol('scroll-lock');
  scrollLockOwners.add(token);
  if (typeof document !== 'undefined') {
    document.body.style.overflow = 'hidden';
  }
  return () => {
    if (!scrollLockOwners.delete(token)) return;
    if (scrollLockOwners.size === 0 && typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  };
}

/**
 * Shared dialog behaviour: Escape to close, focus kept inside, page scroll locked,
 * and focus handed back to whatever opened it.
 */
export function useDialog(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void
): void {
  // Kept in a ref so a new onClose on each render does not move the user's focus
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = Symbol('dialog');
    openDialogs.push(id);
    const opener = document.activeElement as HTMLElement | null;
    const releaseScrollLock = lockBodyScroll();

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) panel.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !panel.contains(active) || active === panel;
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      const idx = openDialogs.indexOf(id);
      if (idx !== -1) openDialogs.splice(idx, 1);
      window.clearTimeout(focusTimer);
      releaseScrollLock();
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, [open, panelRef]);
}
