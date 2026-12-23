import { useCallback, useEffect, useRef } from 'react';
import type React from 'react';

const SAFETY_RESET_MS = 450;

function resetTiltElement(el: HTMLElement | null) {
  if (!el) return;
  el.removeAttribute('data-tilting');
  el.style.setProperty('--tilt-rx', '0deg');
  el.style.setProperty('--tilt-ry', '0deg');
}

/**
 * Zero-re-render tactile 3D tilt-press hook using CSS custom properties.
 * Uses only pointerdown/up/leave/cancel (NO pointermove) for smooth Android scrolling.
 */
export function useTiltPress<T extends HTMLElement = HTMLElement>(
  maxX: number = 3,
  maxY: number = 3.5
) {
  const elRef = useRef<T | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearSafetyTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const release = useCallback(() => {
    clearSafetyTimer();
    resetTiltElement(elRef.current);
  }, [clearSafetyTimer]);

  useEffect(() => {
    const onBlur = () => release();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      release();
    };
  }, [release]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<T>) => {
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }

      const el = e.currentTarget;
      elRef.current = el;

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const halfW = rect.width / 2;
      const halfH = rect.height / 2;
      const centerX = rect.left + halfW;
      const centerY = rect.top + halfH;
      const nx = Math.max(-1, Math.min(1, (e.clientX - centerX) / halfW));
      const ny = Math.max(-1, Math.min(1, (centerY - e.clientY) / halfH));

      const glintX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const glintY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

      el.style.setProperty('--tilt-rx', `${(ny * maxX).toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${(nx * maxY).toFixed(2)}deg`);
      el.style.setProperty('--glint-x', `${glintX.toFixed(1)}%`);
      el.style.setProperty('--glint-y', `${glintY.toFixed(1)}%`);
      el.setAttribute('data-tilting', 'true');

      clearSafetyTimer();
      timerRef.current = window.setTimeout(() => {
        resetTiltElement(el);
        timerRef.current = null;
      }, SAFETY_RESET_MS);
    },
    [clearSafetyTimer, maxX, maxY]
  );

  const onPointerUp = useCallback(() => {
    release();
  }, [release]);

  const onPointerLeave = useCallback(() => {
    release();
  }, [release]);

  const onPointerCancel = useCallback(() => {
    release();
  }, [release]);

  return {
    ref: elRef,
    tiltProps: {
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
    },
  };
}
