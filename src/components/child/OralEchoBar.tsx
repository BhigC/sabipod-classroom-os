import { useEffect, useRef, useState } from 'react';
import { createRamOnlyChildRecorder, type RamOnlyChildRecorder } from '../../audio/audioEngine';

export interface OralEchoBarProps {
  itemKey: string;
  promptCue: string;
  oralAttemptRecorded: boolean;
  oralFallbackNoMic: boolean;
  onOralRecorded: (result: { oralAttemptRecorded: true; oralFallbackNoMic: boolean }) => void;
}

/**
 * Privacy-by-design oral practice bar: child microphone recordings stay strictly
 * in transient RAM (never saved to IndexedDB) and always expose a No-Mic fallback.
 */
export function OralEchoBar({
  itemKey,
  promptCue,
  oralAttemptRecorded,
  oralFallbackNoMic,
  onOralRecorded,
}: OralEchoBarProps) {
  const recorderRef = useRef<RamOnlyChildRecorder | null>(null);
  if (recorderRef.current === null) {
    recorderRef.current = createRamOnlyChildRecorder();
  }

  const [isRecording, setIsRecording] = useState(false);
  const [hasEcho, setHasEcho] = useState(false);
  const [lastActiveMs, setLastActiveMs] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isMicSupported = recorderRef.current.isSupported;

  // Dispose transient RAM audio whenever moving to a new item or unmounting.
  useEffect(() => {
    const recorder = recorderRef.current;
    setIsRecording(false);
    setHasEcho(false);
    setLastActiveMs(null);
    setStatusMessage(null);
    return () => {
      recorder?.dispose();
    };
  }, [itemKey]);

  const handleToggleRecord = async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;

    if (!isRecording) {
      setStatusMessage(null);
      try {
        await recorder.start();
        setIsRecording(true);
      } catch {
        setIsRecording(false);
        setStatusMessage('Microphone unavailable — use "I Said It Aloud" below.');
      }
      return;
    }

    try {
      const result = await recorder.stop();
      setIsRecording(false);
      setHasEcho(result.hasEcho);
      setLastActiveMs(result.activeMs);

      if (result.meetsThreshold) {
        setStatusMessage(`Great speaking! Heard ${Math.round(result.activeMs)}ms in RAM.`);
        onOralRecorded({ oralAttemptRecorded: true, oralFallbackNoMic: false });
      } else if (result.hasEcho) {
        setStatusMessage('Echo ready! Speak a little louder or use "I Said It Aloud".');
      } else {
        setStatusMessage('Try again louder, or tap "I Said It Aloud" below.');
      }
    } catch {
      setIsRecording(false);
      setStatusMessage('Could not finish recording — use "I Said It Aloud" below.');
    }
  };

  const handlePlayEcho = async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const played = await recorder.playLastEcho();
    if (!played) {
      setStatusMessage('Echo playback is unavailable on this device.');
    }
  };

  const handleFallback = () => {
    setStatusMessage('Oral practice marked aloud (No-Mic Mode).');
    onOralRecorded({ oralAttemptRecorded: true, oralFallbackNoMic: true });
  };

  return (
    <section className="oral-echo-bar" aria-label="Oral Echo Practice">
      <div className="oral-echo-bar__header">
        <div>
          <strong>🗣️ Say It Aloud:</strong> <span>{promptCue}</span>
        </div>
        <span className="status-pill status-pill--info">
          🔒 RAM-only (never saved to disk)
        </span>
      </div>

      <div className="oral-echo-bar__controls">
        <button
          type="button"
          data-testid="oral-record-btn"
          className={`btn-child touch-target-child ${isRecording ? 'btn-ochre' : 'btn-primary'}`}
          disabled={!isMicSupported}
          onClick={() => void handleToggleRecord()}
        >
          {isRecording ? '⏹ Stop Recording' : '🎙 Tap & Say Aloud'}
        </button>

        <button
          type="button"
          data-testid="oral-hear-myself-btn"
          className="btn-child touch-target-child"
          disabled={!hasEcho || isRecording}
          onClick={() => void handlePlayEcho()}
        >
          ▶ Hear Myself (RAM)
        </button>

        <button
          type="button"
          data-testid="oral-fallback-btn"
          className={`btn-child touch-target-child ${oralFallbackNoMic ? 'btn-success' : ''}`}
          onClick={handleFallback}
        >
          🙋 I Said It Aloud (No-Mic Mode)
        </button>
      </div>

      <div className="oral-echo-bar__status" role="status" aria-live="polite">
        {oralAttemptRecorded ? (
          <span className="status-pill status-pill--success">
            ✓ Oral check done{oralFallbackNoMic ? ' (No-Mic Mode)' : lastActiveMs !== null ? ` (${Math.round(lastActiveMs)}ms)` : ''}
          </span>
        ) : !isMicSupported ? (
          <span className="status-pill status-pill--warning">
            Mic unavailable — tap "I Said It Aloud (No-Mic Mode)" after speaking.
          </span>
        ) : null}
        {statusMessage && <span className="oral-status-note">{statusMessage}</span>}
      </div>
    </section>
  );
}
