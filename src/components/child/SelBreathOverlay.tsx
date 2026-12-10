import { useEffect, useState } from 'react';

export interface SelBreathOverlayProps {
  open: boolean;
  hintText: string;
  onDismiss: () => void;
}

export interface RotationCelebrationBannerProps {
  secondsUsed: number;
  onSwitchChild: () => void;
  onDismiss?: () => void;
}

const BREATH_CYCLE_TOTAL_SEC = 15;

/**
 * Calm 15-second pulsing-sun breathing reset and scaffolded hint shown after
 * two consecutive errors so learners never face punitive failure loops.
 */
export function SelBreathOverlay({ open, hintText, onDismiss }: SelBreathOverlayProps) {
  const [secondsLeft, setSecondsLeft] = useState(BREATH_CYCLE_TOTAL_SEC);

  useEffect(() => {
    if (!open) {
      setSecondsLeft(BREATH_CYCLE_TOTAL_SEC);
      return;
    }
    setSecondsLeft(BREATH_CYCLE_TOTAL_SEC);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [open]);

  if (!open) return null;

  const elapsed = BREATH_CYCLE_TOTAL_SEC - secondsLeft;
  const isInhale = elapsed % 6 < 3;

  return (
    <div
      className="child-overlay-backdrop"
      data-testid="sel-breath-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sel-breath-heading"
    >
      <div className="card child-overlay-card sel-calm-card">
        <h2 id="sel-breath-heading" className="sel-heading">
          ☀️ Calm Sun Breath
        </h2>
        <p className="sel-subtitle">
          {secondsLeft > 0
            ? isInhale
              ? `Breathe in slowly... (${secondsLeft}s)`
              : `Breathe out softly... (${secondsLeft}s)`
            : 'Nice calm breath! You are ready.'}
        </p>

        <div className="sel-breath-sun" aria-hidden="true" />

        <div className="sel-hint-box">
          <strong>💡 Helpful Hint:</strong> <span>{hintText}</span>
        </div>

        <button
          type="button"
          className="btn-child btn-primary touch-target-child"
          onClick={onDismiss}
        >
          Ready to try again
        </button>
      </div>
    </div>
  );
}

/**
 * Non-punitive 20-minute pod rotation celebration banner reminding children
 * to share the tablet with a classmate.
 */
export function RotationCelebrationBanner({
  secondsUsed,
  onSwitchChild,
  onDismiss,
}: RotationCelebrationBannerProps) {
  const minutesDone = Math.floor(secondsUsed / 60);

  return (
    <div className="rotation-banner" data-testid="rotation-banner" role="status">
      <div className="rotation-banner__text">
        <span aria-hidden="true">🌟</span>{' '}
        <strong>Great work! Pass tablet to your friend</strong>{' '}
        <span className="rotation-banner__mins">({minutesDone} min today)</span>
      </div>
      <div className="rotation-banner__actions">
        <button
          type="button"
          className="btn-child btn-success touch-target-child"
          onClick={onSwitchChild}
        >
          Switch Child
        </button>
        {onDismiss && (
          <button
            type="button"
            className="btn-child touch-target-child"
            onClick={onDismiss}
          >
            Keep Practicing
          </button>
        )}
      </div>
    </div>
  );
}
