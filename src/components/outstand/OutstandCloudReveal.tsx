import { useEffect, useState } from 'react';
import { OUTSTAND_SPRITES } from '../../data/outstandSprites';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { outstandAudio } from '../../services/outstandAudio';

export type CloudPhase = 'cover' | 'reveal' | 'part' | 'done';

interface OutstandCloudRevealProps {
  onRevealed: () => void;
  onFinished: () => void;
  onBurst?: (x: number, y: number) => void;
}

/**
 * Clash-of-Clans inspired volumetric cloud curtain reveal.
 * Billowing cream-gold clouds sweep inward to fill the viewport, Outstand bursts
 * dramatically through glowing sunbeams, then clouds part outward revealing the live app.
 */
export function OutstandCloudReveal({ onRevealed, onFinished, onBurst }: OutstandCloudRevealProps) {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<CloudPhase>(reduced ? 'reveal' : 'cover');

  useEffect(() => {
    if (reduced) {
      const t1 = window.setTimeout(onRevealed, 450);
      const t2 = window.setTimeout(() => {
        setPhase('done');
        onFinished();
      }, 950);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    outstandAudio.playCloudWhoosh();

    const tReveal = window.setTimeout(() => {
      setPhase('reveal');
      outstandAudio.playRevealChime();
      onBurst?.(window.innerWidth / 2, window.innerHeight / 2 - 20);
      onRevealed();
    }, 620);

    const tPart = window.setTimeout(() => {
      setPhase('part');
      outstandAudio.playFlightSwoosh();
    }, 1720);

    const tDone = window.setTimeout(() => {
      setPhase('done');
      onFinished();
    }, 2480);

    return () => {
      window.clearTimeout(tReveal);
      window.clearTimeout(tPart);
      window.clearTimeout(tDone);
    };
  }, [onBurst, onFinished, onRevealed, reduced]);

  if (phase === 'done') return null;

  const handleTapSkip = () => {
    if (phase === 'cover' || phase === 'reveal') {
      setPhase('part');
      outstandAudio.playFlightSwoosh();
      onRevealed();
      window.setTimeout(() => {
        setPhase('done');
        onFinished();
      }, 520);
    }
  };

  return (
    <div
      className="outstand-cloud-stage"
      data-phase={phase}
      onClick={handleTapSkip}
      role="presentation"
      aria-label="Outstand arriving through the clouds"
    >
      {/* Warm golden sky wash behind clouds during cover/reveal */}
      <div className="outstand-cloud-sky" aria-hidden="true" />

      {/* Rotating golden god-rays emerging behind Outstand */}
      <div className="outstand-sunbeams" aria-hidden="true" />

      {/* Multi-layered volumetric cloud banks sweeping inward & parting outward */}
      <div className="outstand-cloud-bank outstand-cloud-tl" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-tr" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-bl" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-br" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-left" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-right" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-center-l" aria-hidden="true" />
      <div className="outstand-cloud-bank outstand-cloud-center-r" aria-hidden="true" />

      {/* Hero sculpted SVG billowing cloud puffs along inner parting seam */}
      <svg
        className="outstand-cloud-curtain-svg outstand-curtain-left"
        viewBox="0 0 600 800"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="oc-puff-l" cx="65%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="48%" stopColor="#fde6b8" />
            <stop offset="82%" stopColor="#f5b35d" />
            <stop offset="100%" stopColor="#c45c17" stopOpacity="0.92" />
          </radialGradient>
        </defs>
        <path
          d="M0,0 L420,0 C510,55 480,140 535,205 C595,280 515,355 560,425 C605,500 505,585 535,665 C555,725 495,775 445,800 L0,800 Z"
          fill="url(#oc-puff-l)"
        />
        <circle cx="430" cy="140" r="118" fill="#fff7e6" opacity="0.7" />
        <circle cx="470" cy="400" r="134" fill="#fff3d6" opacity="0.65" />
        <circle cx="420" cy="660" r="126" fill="#ffedd5" opacity="0.72" />
      </svg>

      <svg
        className="outstand-cloud-curtain-svg outstand-curtain-right"
        viewBox="0 0 600 800"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="oc-puff-r" cx="35%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="48%" stopColor="#fde6b8" />
            <stop offset="82%" stopColor="#f5b35d" />
            <stop offset="100%" stopColor="#c45c17" stopOpacity="0.92" />
          </radialGradient>
        </defs>
        <path
          d="M600,0 L180,0 C90,65 130,145 70,220 C5,300 95,380 45,455 C0,525 95,605 70,680 C50,735 115,780 165,800 L600,800 Z"
          fill="url(#oc-puff-r)"
        />
        <circle cx="170" cy="160" r="116" fill="#fff7e6" opacity="0.68" />
        <circle cx="135" cy="420" r="132" fill="#fff3d6" opacity="0.64" />
        <circle cx="180" cy="650" r="122" fill="#ffedd5" opacity="0.72" />
      </svg>

      {/* Center hero reveal of Outstand breaking through the golden storm */}
      <div className="outstand-cloud-hero">
        <div className="outstand-hero-ring" aria-hidden="true" />
        <img
          src={OUTSTAND_SPRITES.celebrating}
          alt="Outstand"
          draggable={false}
          className="outstand-hero-sprite"
        />
        <div className="outstand-hero-title">
          <p className="outstand-hero-kicker">EloHabit Guide</p>
          <h2 className="outstand-hero-name">Outstand</h2>
        </div>
      </div>
    </div>
  );
}
