import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_TEACHER_PIN } from '../../types/domain';

export interface TeacherPinUnlockBoxProps {
  inputId: string;
  teacherPin?: string;
  resetKey?: string;
  errorRole?: 'alert' | 'status';
  onUnlock: () => void;
}

/**
 * Shared inline Teacher PIN verification box for unlocking 60-minute hard-locked
 * learners from either the Pod Login alert or the active Session Lock overlay.
 */
export function TeacherPinUnlockBox({
  inputId,
  teacherPin = DEFAULT_TEACHER_PIN,
  resetKey,
  errorRole = 'alert',
  onUnlock,
}: TeacherPinUnlockBoxProps) {
  const [open, setOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    setOpen(false);
    setPinInput('');
    setPinError(null);
  }, [resetKey]);

  if (!open) {
    return (
      <button
        type="button"
        className="btn-ochre touch-target-child"
        onClick={() => {
          setOpen(true);
          setPinInput('');
          setPinError(null);
        }}
      >
        🔓 Teacher Unlock
      </button>
    );
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pinInput.trim() === teacherPin) {
      setOpen(false);
      setPinInput('');
      setPinError(null);
      onUnlock();
      return;
    }
    setPinError('Incorrect PIN. Please try again.');
  };

  return (
    <form className="child-unlock-form" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor={inputId}>
        Teacher PIN
      </label>
      <input
        id={inputId}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        className="teacher-input child-unlock-input"
        placeholder="Teacher PIN"
        value={pinInput}
        onChange={(e) => setPinInput(e.target.value)}
      />
      <button type="submit" className="btn-primary">
        Unlock
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setPinInput('');
          setPinError(null);
        }}
      >
        Cancel
      </button>
      {pinError && (
        <span className="status-pill status-pill--danger" role={errorRole}>
          {pinError}
        </span>
      )}
    </form>
  );
}
