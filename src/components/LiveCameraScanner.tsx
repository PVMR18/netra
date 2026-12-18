import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Upload,
  VideoOff,
  AlertTriangle,
} from 'lucide-react';
import type { LiveCapture } from '../types/verification';
import { extractBase64, prepareDocumentFile } from '../utils/imageUtils';

interface LiveCameraScannerProps {
  capture: LiveCapture | null;
  onCapture: (capture: LiveCapture) => void;
  onClear: () => void;
}

export function LiveCameraScanner({
  capture,
  onCapture,
  onClear,
}: LiveCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  const startCamera = useCallback(
    async (requestedFacing: 'user' | 'environment' = facingMode) => {
      setCameraError(null);
      stopStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Live camera is not supported in this browser. You can upload a camera photo below.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;
        setCameraActive(true);

        // Attach stream after render cycle ensures video element is mounted
        window.requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {
              // Autoplay handled by muted + playsInline
            });
          }
        });
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in your browser settings to run live scanning.'
            : err instanceof DOMException && err.name === 'NotFoundError'
              ? 'No camera device was detected on this terminal.'
              : 'Could not start the camera. Check that no other app is using it.';
        setCameraError(message);
        setCameraActive(false);
      }
    },
    [facingMode, stopStream]
  );

  const snapFrameFromVideo = (): string | null => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;

    const canvas = document.createElement('canvas');
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Mirror selfie camera so captured portrait matches preview naturally
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
  };

  const handleCaptureLive = async () => {
    if (!cameraActive || capturing) return;
    setCapturing(true);

    try {
      const frame1 = snapFrameFromVideo();
      if (!frame1) {
        setCameraError('Camera is still warming up. Please try capturing again.');
        setCapturing(false);
        return;
      }

      // Capture a second frame 450ms later for liveness verification
      await new Promise((resolve) => window.setTimeout(resolve, 450));
      const frame2 = snapFrameFromVideo();

      stopStream();
      onCapture({
        primaryDataUrl: frame1,
        primaryBase64: extractBase64(frame1),
        secondaryBase64: frame2 ? extractBase64(frame2) : undefined,
        capturedAt: Date.now(),
        source: 'live_camera',
      });
    } finally {
      setCapturing(false);
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const handleFallbackUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setCameraError(null);
      const prepared = await prepareDocumentFile(file);
      if (!prepared.previewUrl) {
        setCameraError('Please select a JPG, PNG, or WebP portrait image.');
        return;
      }
      stopStream();
      onCapture({
        primaryDataUrl: prepared.previewUrl,
        primaryBase64: prepared.base64Data,
        capturedAt: Date.now(),
        source: 'fallback_upload',
      });
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to load photo.');
    }
  };

  return (
    <div className="camera-panel">
      <div className="camera-stage">
        {capture ? (
          <div className="camera-preview-wrap">
            <img
              src={capture.primaryDataUrl}
              alt="Captured traveler portrait"
              className="camera-preview-img"
            />
            <span
              className={`status-pill ${
                capture.source === 'live_camera' ? 'status-pass' : 'status-warn'
              } camera-badge`}
            >
              {capture.source === 'live_camera' ? (
                <>
                  <CheckCircle2 size={14} /> Live Scan Captured
                </>
              ) : (
                <>
                  <AlertTriangle size={14} /> Uploaded Photo (Non-Live)
                </>
              )}
            </span>
          </div>
        ) : cameraActive ? (
          <div className="camera-live-wrap">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`camera-video ${facingMode === 'user' ? 'mirrored' : ''}`}
            />
            <div className="face-guide-overlay" aria-hidden="true">
              <div className={`face-oval ${capturing ? 'capturing' : ''}`} />
            </div>
            <span className="live-indicator">
              <span className="live-dot" />
              {capturing ? 'HOLD STEADY — CAPTURING...' : 'CAMERA LIVE'}
            </span>
          </div>
        ) : (
          <div className="camera-placeholder">
            <Camera size={36} strokeWidth={1.6} />
            <p className="camera-placeholder-title">Live Face Verification</p>
            <p className="camera-placeholder-sub">
              Position the traveler&apos;s face inside the oval guide with clear lighting and no
              sunglasses or mask.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="inline-alert alert-warn" role="alert">
          <VideoOff size={16} />
          <span>{cameraError}</span>
        </div>
      )}

      <div className="camera-actions">
        {!cameraActive && !capture && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void startCamera(facingMode)}
            >
              <Camera size={18} />
              Start Live Camera
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => fallbackInputRef.current?.click()}
            >
              <Upload size={16} />
              Upload Photo Instead
            </button>
          </>
        )}

        {cameraActive && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={capturing}
              onClick={() => void handleCaptureLive()}
            >
              <Camera size={18} />
              {capturing ? 'Scanning Liveness...' : 'Capture Live Scan'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={capturing}
              onClick={handleFlipCamera}
            >
              <RefreshCw size={16} />
              Switch Camera
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={capturing}
              onClick={stopStream}
            >
              Cancel
            </button>
          </>
        )}

        {capture && (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                onClear();
                void startCamera(facingMode);
              }}
            >
              <RotateCcw size={16} />
              Retake Live Scan
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClear}>
              Clear
            </button>
          </>
        )}
      </div>

      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleFallbackUpload(e)}
      />
    </div>
  );
}
