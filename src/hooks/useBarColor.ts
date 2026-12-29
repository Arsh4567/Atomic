import { useEffect } from 'react';

/** Gives the phone's status bar the colour of a dark full-screen page, and puts the old one back after. */
export function useBarColor(color: string): void {
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const before = meta.getAttribute('content') ?? '';
    meta.setAttribute('content', color);
    return () => meta.setAttribute('content', before);
  }, [color]);
}
