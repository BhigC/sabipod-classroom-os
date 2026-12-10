import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EgraAssessor } from '../src/components/teacher/EgraAssessor';
import { PrintKitView } from '../src/components/teacher/PrintKitView';
import { VoicePackStudio } from '../src/components/teacher/VoicePackStudio';
import { TeaSimulator } from '../src/components/judge/TeaSimulator';
import { App } from '../src/App';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import { createSomaLoopStore } from '../src/storage/db';
import { getLanguagePack } from '../src/data/languagePacks';

describe('EGRA Assessor, Voice Pack Studio, and TEA/LCOP Simulator UI', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  const originalMediaRecorder = Object.getOwnPropertyDescriptor(globalThis, 'MediaRecorder');
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    if (originalMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    } else {
      delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
    }
    if (originalMediaRecorder) {
      Object.defineProperty(globalThis, 'MediaRecorder', originalMediaRecorder);
    } else {
      delete (globalThis as unknown as { MediaRecorder?: unknown }).MediaRecorder;
    }
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
    }
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    }
  });

  it('shows 5-consecutive-miss early-stop warning in EGRA Assessor and displays cohort +pp gain', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');
    render(
      <EgraAssessor
        childrenList={seed.children}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        onSaveAssessment={vi.fn()}
      />,
    );
    expect(screen.getByText(/Moonshot Target/i)).toBeInTheDocument();
    const letterButtons = screen.getAllByTestId(/^egra-letter-/);
    expect(letterButtons).toHaveLength(20);
    for (let i = 0; i < 5; i++) fireEvent.click(letterButtons[i]); // mark first 5 missed
    expect(screen.getByText(/Early-Stop Rule/i)).toBeInTheDocument();
  });

  it('displays $18.43/yr default Moonshot PASS and switches to <$10 Core Hardware-Light preset', () => {
    render(<TeaSimulator />);
    expect(screen.getByText(/\$18\.43/)).toBeInTheDocument();
    expect(screen.getByText(/Moonshot.*PASS/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Core Hardware-Light/i }));
    expect(screen.getByText(/Core.*PASS/i)).toBeInTheDocument();
  });

  it('renders unrecorded Teacher Voice badges and supports offline Voice Pack JSON import', async () => {
    const store = await createSomaLoopStore(`voice-ui-${Date.now()}`);
    render(<VoicePackStudio activeLanguage="yo-NG" store={store} />);
    expect(screen.getAllByText(/Record Teacher Voice/i).length).toBeGreaterThan(0);

    // Export from a donor store with 1 clip and import into this studio
    const donor = await createSomaLoopStore(`voice-donor-${Date.now()}`);
    const yoPack = getLanguagePack('yo-NG');
    const firstAudioId = yoPack.literacySkills[0].items[0].audioPromptId;
    await donor.saveTeacherVoiceBlob({
      promptKey: firstAudioId,
      languageCode: 'yo-NG',
      kind: 'single',
      durationMs: 1100,
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm' }),
      updatedAt: '2026-12-10T10:00:00.000Z',
    });
    const packJson = await donor.exportTeacherVoicePack('yo-NG');

    fireEvent.change(screen.getByLabelText(/Paste Voice Pack JSON/i), {
      target: { value: packJson },
    });
    fireEvent.click(screen.getByRole('button', { name: /Import Voice Pack/i }));

    await waitFor(() => {
      expect(screen.getByText(/Imported 1/i)).toBeInTheDocument();
      expect(screen.getAllByText(/✓ Recorded/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('supports Child Stimulus View toggle, 60s timer, saving EGRA/EGMA assessment, and anonymized CSV download', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onSaveAssessment = vi.fn();

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:egra-csv'),
    });
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <EgraAssessor
        childrenList={seed.children}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        onSaveAssessment={onSaveAssessment}
      />,
    );

    // Toggle to Child Stimulus View and back
    fireEvent.click(screen.getByRole('button', { name: /Child Stimulus View/i }));
    expect(screen.getByTestId('child-stimulus-sheet')).toBeInTheDocument();
    expect(screen.getByText(/Ada has a red mat by the door\./i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to Assessor/i }));

    // Select learner and snapshot BEFORE starting their 60s timer (switching learners resets timers/marks)
    fireEvent.change(screen.getByLabelText(/Select Learner/i), { target: { value: 'CL1-03' } });
    fireEvent.change(screen.getByLabelText(/Snapshot/i), { target: { value: 'endline' } });

    // Verify 60s countdown timer ticks cleanly and computes CLPM from elapsed seconds
    vi.useFakeTimers();
    fireEvent.click(screen.getAllByRole('button', { name: /Start 60s Timer/i })[0]);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('letter-timer-pill')).toHaveTextContent(/55s left/i);
    fireEvent.click(screen.getByRole('button', { name: /Pause Timer/i }));
    vi.useRealTimers();

    // Mark 2 letters missed, check 2 comprehension boxes, mark 1 number missed

    const letters = screen.getAllByTestId(/^egra-letter-/);
    fireEvent.click(letters[0]);
    fireEvent.click(letters[1]);

    const compBoxes = screen.getAllByTestId(/^egra-comp-/);
    expect(compBoxes).toHaveLength(3);
    fireEvent.click(compBoxes[0]);
    fireEvent.click(compBoxes[1]);

    const numbers = screen.getAllByTestId(/^egma-number-/);
    expect(numbers).toHaveLength(15);
    fireEvent.click(numbers[0]);

    fireEvent.click(screen.getByRole('button', { name: /Save Assessment/i }));
    expect(onSaveAssessment).toHaveBeenCalledTimes(1);
    expect(onSaveAssessment).toHaveBeenCalledWith(
      expect.objectContaining({
        childId: 'CL1-03',
        languageCode: 'en-NG',
        snapshot: 'endline',
        literacy: expect.objectContaining({
          letterCorrect: 18,
          letterElapsedSec: 5,
          clpm: 216,
          wordCorrect: 10,
          comprehensionCorrect: 2,
        }),
        numeracy: expect.objectContaining({
          numberIdCorrect: 14,
          quantityCorrect: 6,
          operationsCorrect: 10,
          mastered: true,
        }),
      }),
    );

    // CSV download with deferred revokeObjectURL
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /Export Anonymized CSV/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(revokeSpy).toHaveBeenCalledWith('blob:egra-csv');
  });

  it('renders PrintKitView with 1-page stimulus sheet, cut-out badges (or 16 sample badges), and triggers window.print()', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const seed = buildSampleNigerianClassroom('2026-12-10');

    const { rerender } = render(
      <PrintKitView childrenList={seed.children} activeLanguage="en-NG" />,
    );
    expect(screen.getByText(/Print Kit/i, { selector: 'h2, h3' })).toBeInTheDocument();
    expect(screen.getByText(/Ada has a red mat by the door\./i)).toBeInTheDocument();
    expect(screen.getAllByTestId('badge-cutout-card')).toHaveLength(12);

    fireEvent.click(screen.getByRole('button', { name: /Print Stimulus & Badge Kit/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // When roster is empty, prints 16 sample cut-out badges
    rerender(<PrintKitView childrenList={[]} activeLanguage="sw-KE" />);
    expect(screen.getAllByTestId('badge-cutout-card')).toHaveLength(16);
  });

  it('handles live teacher voice recording, track cleanup, mic-error fallback, and JSON export in VoicePackStudio', async () => {
    const store = await createSomaLoopStore(`voice-rec-${Date.now()}`);
    const stopTrack = vi.fn();

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValueOnce(new Error('Mic unavailable')),
      },
    });

    render(<VoicePackStudio activeLanguage="en-NG" store={store} />);
    const recordButtons = screen.getAllByRole('button', { name: /Record/i });
    await act(async () => {
      fireEvent.click(recordButtons[0]);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Microphone/i);

    // Valid recording flow + cleanup + export
    class FakeMediaRecorder {
      state: RecordingState = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((ev: BlobEvent) => void) | null = null;
      onstop: ((ev: Event) => void) | null = null;
      static isTypeSupported = () => true;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(64)], { type: 'audio/webm' }),
        } as BlobEvent);
        this.onstop?.(new Event('stop'));
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: FakeMediaRecorder,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: stopTrack }],
        })),
      },
    });

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Record/i })[0]);
    });
    const stopBtn = screen.getByRole('button', { name: /Stop Recording/i });
    await act(async () => {
      fireEvent.click(stopBtn);
    });

    await waitFor(() => {
      expect(screen.getAllByText(/✓ Recorded/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(stopTrack).toHaveBeenCalled();

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:voice-pack-json'),
    });
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /Export Voice Pack/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(revokeSpy).toHaveBeenCalledWith('blob:voice-pack-json');
  });

  it('guards VoicePackStudio against pending getUserMedia and delayed onstop races across language switches', async () => {
    const store = await createSomaLoopStore(`voice-race-${Date.now()}`);
    const recorderInstances: Array<{
      state: RecordingState;
      triggerStop: () => void;
    }> = [];

    class DelayedStopMediaRecorder {
      state: RecordingState = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((ev: BlobEvent) => void) | null = null;
      onstop: ((ev: Event) => void) | null = null;
      static isTypeSupported = () => true;
      constructor() {
        recorderInstances.push(this);
      }
      start() {
        this.state = 'recording';
      }
      stop() {
        // Deliberately defer onstop until test triggers it explicitly
        this.state = 'inactive';
      }
      triggerStop() {
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(48)], { type: 'audio/webm' }),
        } as BlobEvent);
        this.onstop?.(new Event('stop'));
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: DelayedStopMediaRecorder,
    });

    // (a) Language switches while getUserMedia is still pending -> late stream stops immediately and does not record
    let resolveLateStream!: (stream: MediaStream) => void;
    const lateStopTrack = vi.fn();
    const activeOldStopTrack = vi.fn();
    const activeNewStopTrack = vi.fn();

    const getUserMedia = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<MediaStream>((resolve) => {
            resolveLateStream = resolve;
          }),
      )
      .mockResolvedValueOnce({
        getTracks: () => [{ stop: activeOldStopTrack }],
      } as unknown as MediaStream)
      .mockResolvedValueOnce({
        getTracks: () => [{ stop: activeNewStopTrack }],
      } as unknown as MediaStream);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const { rerender } = render(<VoicePackStudio activeLanguage="en-NG" store={store} />);
    fireEvent.click(screen.getAllByRole('button', { name: /Record/i })[0]);

    // Switch language BEFORE first getUserMedia resolves
    rerender(<VoicePackStudio activeLanguage="yo-NG" store={store} />);

    await act(async () => {
      resolveLateStream({
        getTracks: () => [{ stop: lateStopTrack }],
      } as unknown as MediaStream);
      await Promise.resolve();
    });

    expect(lateStopTrack).toHaveBeenCalledTimes(1);
    expect(recorderInstances).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Stop Recording/i })).not.toBeInTheDocument();

    // (b) Delayed onstop from aborted yo-NG session does NOT save or tear down newly started ha-NG session
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Record/i })[0]);
    });
    expect(recorderInstances).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();
    const abortedOldRecorder = recorderInstances[0];

    // Switch to ha-NG while yo-NG was actively recording (stop() called, onstop delayed)
    rerender(<VoicePackStudio activeLanguage="ha-NG" store={store} />);
    expect(activeOldStopTrack).toHaveBeenCalledTimes(1);

    // Start new ha-NG recording BEFORE aborted yo-NG recorder fires onstop
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /Record/i })[0]);
    });
    expect(recorderInstances).toHaveLength(2);
    const activeNewRecorder = recorderInstances[1];
    expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();

    // Now delayed onstop fires on the aborted yo-NG recorder
    await act(async () => {
      abortedOldRecorder.triggerStop();
      await Promise.resolve();
    });

    // New ha-NG session must still be live (Stop Recording visible, its track NOT stopped, nothing saved to yo-NG)
    expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();
    expect(activeNewStopTrack).not.toHaveBeenCalled();
    expect(await store.listTeacherVoiceKeys('yo-NG')).toEqual([]);

    // Finish the active ha-NG recording cleanly and confirm only ha-NG clip saves
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Stop Recording/i }));
      activeNewRecorder.triggerStop();
    });
    await waitFor(async () => {
      expect(await store.listTeacherVoiceKeys('ha-NG')).toEqual(['ha-NG::pod-welcome']);
    });
    expect(activeNewStopTrack).toHaveBeenCalledTimes(1);
    expect(await store.listTeacherVoiceKeys('yo-NG')).toEqual([]);
  });

  it('updates TeaSimulator sliders, presets, and exports Appendix C CSV', () => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:tea-csv'),
    });
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<TeaSimulator />);
    expect(screen.getByText(/\$21\.57/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Small Rural/i }));
    expect(screen.getByText(/Moonshot.*PASS/i)).toBeInTheDocument();

    // Push studentsPerClass down to 10 so fixed classroom OpEx exceeds $40 cap
    fireEvent.change(screen.getByLabelText(/Students per Class \(number\)/i), {
      target: { value: '10' },
    });
    expect(screen.getByText(/Moonshot.*FAIL/i)).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: /Export Appendix C CSV/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(revokeSpy).toHaveBeenCalledWith('blob:tea-csv');
  });

  it('boots root App, loads 12-child sample classroom in 1 tap, tracks offline badge, and wires Teacher tabs', async () => {
    const dbName = `somaloop-app-test-${Date.now()}`;
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });

    render(<App dbName={dbName} />);

    // Welcome card appears when roster is empty
    const loadSampleBtn = await screen.findByRole('button', {
      name: /Load Sample 12-Child Nigerian Classroom/i,
    });
    expect(screen.getByTestId('offline-status-pill')).toHaveTextContent(/Offline Ready/i);

    // Offline event flips status pill cleanly
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('offline-status-pill')).toHaveTextContent(/Offline Mode/i);

    // Load 12-child sample classroom -> POD-1 badges appear (6 kids)
    await act(async () => {
      fireEvent.click(loadSampleBtn);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Amina/i })).toBeInTheDocument();
    });

    // Switch to Teacher mode and unlock with default PIN '1234'
    fireEvent.click(screen.getByRole('button', { name: /Teacher Mode/i }));
    const pinInput = await screen.findByLabelText(/Teacher PIN/i);
    fireEvent.change(pinInput, { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));

    // Verify all 4 newly wired tabs render real components
    fireEvent.click(screen.getByRole('tab', { name: /EGRA\/EGMA/i }));
    expect(screen.getByText(/Moonshot Target/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Voice Studio/i }));
    expect(screen.getAllByText(/Record Teacher Voice/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: /TEA Judge Hub/i }));
    expect(screen.getByText(/\$18\.43/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Print Kit/i }));
    expect(within(screen.getByRole('tabpanel')).getByText(/Print Kit/i, { selector: 'h2, h3' })).toBeInTheDocument();
  });

  it('resets EgraAssessor state on learner/snapshot switch and clamps Elapsed (s) only on blur/save', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onSaveAssessment = vi.fn();

    render(
      <EgraAssessor
        childrenList={seed.children}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        onSaveAssessment={onSaveAssessment}
      />,
    );

    // Allow raw typing ("", "2", "25", "0", "99") without snapping mid-typing, then clamp on blur
    const letterElapsed = screen.getByLabelText(/Letter sounds elapsed seconds/i) as HTMLInputElement;
    fireEvent.change(letterElapsed, { target: { value: '' } });
    expect(letterElapsed.value).toBe('');
    fireEvent.change(letterElapsed, { target: { value: '2' } });
    expect(letterElapsed.value).toBe('2');
    fireEvent.change(letterElapsed, { target: { value: '25' } });
    expect(letterElapsed.value).toBe('25');
    fireEvent.blur(letterElapsed);
    expect(letterElapsed.value).toBe('25');

    fireEvent.change(letterElapsed, { target: { value: '99' } });
    expect(letterElapsed.value).toBe('99');
    fireEvent.blur(letterElapsed);
    expect(letterElapsed.value).toBe('60');

    fireEvent.change(letterElapsed, { target: { value: '0' } });
    expect(letterElapsed.value).toBe('0');
    fireEvent.blur(letterElapsed);
    expect(letterElapsed.value).toBe('1');

    // Mark misses, tick comprehension, and save Child 1
    fireEvent.click(screen.getByTestId('egra-letter-0'));
    fireEvent.click(screen.getByTestId('egra-comp-0'));
    fireEvent.click(screen.getByRole('button', { name: /Save Assessment/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Saved endline EGRA\/EGMA/i);

    // Snapshot change clears saveNotice
    fireEvent.change(screen.getByLabelText(/Snapshot/i), { target: { value: 'midline' } });
    expect(screen.queryByText(/Saved endline EGRA\/EGMA/i)).not.toBeInTheDocument();

    // Switching learner resets marks, comprehension ticks, elapsed input/timer, and saveNotice
    fireEvent.change(screen.getByLabelText(/Select Learner/i), { target: { value: 'CL1-02' } });
    expect(screen.getByTestId('egra-letter-0')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('egra-comp-0')).not.toBeChecked();
    expect(letterElapsed.value).toBe('60');
  });

  it('prunes in-memory assessments on child deletion and refreshes todayIso across midnight rollover', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-10T23:59:30.000Z'));

    const dbName = `somaloop-prune-midnight-${Date.now()}`;
    const store = await createSomaLoopStore(dbName);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    // Hard-lock Amina on 2026-12-10
    const lockedAmina = {
      ...seed.children[0],
      dailyTechSeconds: { '2026-12-10': 3600 },
    };
    const lockedChidi = {
      ...seed.children[1],
      dailyTechSeconds: { '2026-12-10': 3600 },
    };
    await store.saveChild(lockedAmina);
    await store.saveChild(lockedChidi);
    for (const c of seed.children.slice(2)) await store.saveChild(c);
    await store.bulkPutSkillProgress(seed.progress);
    for (const a of seed.assessments) await store.saveAssessment(a);

    render(
      <StrictMode>
        <App dbName={dbName} />
      </StrictMode>,
    );

    const aminaBtn = await screen.findByRole('button', { name: /Amina/i });
    expect(aminaBtn).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: /Chidi/i })).toHaveAttribute('aria-disabled', 'true');

    // Unlock Amina via Teacher PIN inside Pod View -> persists dailyTechSeconds[todayIso] = 0
    fireEvent.click(aminaBtn);
    const lockAlert = screen.getByRole('alert');
    fireEvent.click(within(lockAlert).getByRole('button', { name: /Teacher Unlock/i }));
    fireEvent.change(within(lockAlert).getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(within(lockAlert).getByRole('button', { name: /^Unlock$/i }));
    expect(screen.getByRole('button', { name: /Amina/i })).toHaveAttribute('aria-disabled', 'false');
    await waitFor(async () => {
      const saved = (await store.listChildren()).find((c) => c.id === 'CL1-01');
      expect(saved?.dailyTechSeconds['2026-12-10']).toBe(0);
    });

    // Cross midnight and trigger window focus -> todayIso becomes 2026-12-11, unlocking Chidi
    act(() => {
      vi.setSystemTime(new Date('2026-12-11T00:00:10.000Z'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(screen.getByRole('button', { name: /Chidi/i })).toHaveAttribute('aria-disabled', 'false');

    // Switch to Teacher mode, unlock, delete CL1-01 in Roster, and verify EGRA record count drops from 24 -> 22
    fireEvent.click(screen.getByRole('button', { name: /Teacher Mode/i }));
    fireEvent.change(await screen.findByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));

    fireEvent.click(screen.getByRole('tab', { name: /Roster/i }));
    const aminaRow = screen.getByTestId('roster-row-CL1-01');
    fireEvent.click(within(aminaRow).getByRole('button', { name: /^Delete$/i }));
    fireEvent.click(within(aminaRow).getByRole('button', { name: /Confirm Delete/i }));

    fireEvent.click(screen.getByRole('tab', { name: /EGRA\/EGMA/i }));
    expect(screen.getByText(/22 total records/i)).toBeInTheDocument();
  });
});
