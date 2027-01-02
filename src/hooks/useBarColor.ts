import { useEffect } from 'react';

let baseColor = '#FBF8F3';
const overrides: Array<{ id: symbol; color: string }> = [];

function applyBarColor(): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const top = overrides[overrides.length - 1];
  meta.setAttribute('content', top ? top.color : baseColor);
}

/** Updates the active theme's underlying status-bar color without clobbering open overlays. */
export function setBaseBarColor(color: string): void {
  baseColor = color;
  applyBarColor();
}

/** Gives the phone's status bar the colour of a dark full-screen overlay, restoring the live base colour after. */
export function useBarColor(color: string): void {
  useEffect(() => {
    const id = Symbol('bar-color');
    overrides.push({ id, color });
    applyBarColor();
    return () => {
      const idx = overrides.findIndex((item) => item.id === id);
      if (idx !== -1) overrides.splice(idx, 1);
      applyBarColor();
    };
  }, [color]);
}
