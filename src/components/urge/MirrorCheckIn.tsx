import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';

interface MirrorCheckInProps {
  totalSeconds: number;
  targetApp: string;
  onComplete: () => void;
}

type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unavailable';

export const MirrorCheckIn = memo(function MirrorCheckIn({
  totalSeconds,
  targetApp,
  onComplete,
}: MirrorCheckInProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [secondsLeft, setSecondsLeft] = useState(Math.max(10, totalSeconds));

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const requestCamera = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('unavailable');
      return;
    }
    setCameraStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {
          // Ignore autoplay edge case
        });
      }
      if (mountedRef.current) {
        setCameraStatus('active');
      }
    } catch {
      if (mountedRef.current) {
        setCameraStatus('denied');
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setSecondsLeft(Math.max(10, totalSeconds));
    completedRef.current = false;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(id);
      stopCamera();
    };
  }, [stopCamera, totalSeconds]);

  useEffect(() => {
    if (secondsLeft === 0 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }, [onComplete, secondsLeft]);

  return (
    <div className="space-y-4 text-center" data-testid="mirror-checkin">
      <div className="relative mx-auto w-full max-w-xs aspect-[4/3] rounded-2xl border border-[var(--border)] bg-[var(--inset-well)] overflow-hidden flex items-center justify-center">
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Private local-only front camera preview"
          className={`w-full h-full object-cover scale-x-[-1] ${
            cameraStatus === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
          }`}
        />

        {cameraStatus !== 'active' && (
          <div className="px-5 py-4 space-y-3" data-testid="mirror-fallback">
            <div className="mx-auto w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
              {cameraStatus === 'denied' || cameraStatus === 'unavailable' ? (
                <CameraOff className="w-5 h-5 text-[var(--ink-secondary)]" aria-hidden="true" />
              ) : (
                <Camera className="w-5 h-5 text-[var(--ink-secondary)]" aria-hidden="true" />
              )}
            </div>

            {cameraStatus === 'idle' && (
              <div className="space-y-2.5">
                <p className="text-[13px] text-[var(--ink-secondary)] leading-snug">
                  Preview stays strictly on your screen — never recorded or uploaded.
                </p>
                <button
                  type="button"
                  onClick={() => void requestCamera()}
                  data-testid="mirror-enable-btn"
                  className="calm-btn-secondary min-h-[44px] px-4 rounded-xl text-[13px] font-medium cursor-pointer transition-colors"
                >
                  Open local mirror
                </button>
              </div>
            )}

            {cameraStatus === 'requesting' && (
              <p className="text-[13px] text-[var(--ink-secondary)]">Waiting for camera permission…</p>
            )}

            {(cameraStatus === 'denied' || cameraStatus === 'unavailable') && (
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-[var(--ink)]">
                  Camera off — quiet reflection works just as well.
                </p>
                <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
                  {cameraStatus === 'denied'
                    ? 'Permission was declined. Picture yourself reaching for the screen right now.'
                    : 'No front camera detected on this device. Pause and picture your posture right now.'}
                </p>
                {cameraStatus === 'denied' && (
                  <button
                    type="button"
                    onClick={() => void requestCamera()}
                    className="min-h-[40px] px-3 rounded-lg text-[12px] font-medium text-[var(--slate)] underline cursor-pointer"
                  >
                    Try again
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-[15px] font-semibold text-[var(--ink)] [text-wrap:balance]">
          Is this how you want to spend the next 20 minutes?
        </p>
        <p className="text-[12px] text-[var(--ink-secondary)] num">
          Opening {targetApp} · {secondsLeft}s remaining · Local preview only
        </p>
      </div>
    </div>
  );
});
