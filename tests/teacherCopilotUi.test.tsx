import 'fake-indexeddb/auto';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import jsQR from 'jsqr';
import { TeacherShell } from '../src/components/teacher/TeacherShell';
import { TarlDashboard } from '../src/components/teacher/TarlDashboard';
import { SpotCheckQueue } from '../src/components/teacher/SpotCheckQueue';
import { QrSyncPanel } from '../src/components/teacher/QrSyncPanel';
import { RosterManager } from '../src/components/teacher/RosterManager';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import { createSabiPodStore } from '../src/storage/db';
import { encodePodToTeacherChunks, encodeTeacherToPodChunks } from '../src/engines/qrSyncEngine';
import { getAllBadgeCombinations, type AppSettings, type AssessmentRecord, type SkillProgress } from '../src/types/domain';

vi.mock('jsqr', () => ({
  default: vi.fn(() => null),
}));

const DEFAULT_SETTINGS: AppSettings = {
  teacherPin: '1234',
  pinCustomized: false,
  demoSpacedMode: false,
  activeLanguage: 'en-NG',
  activePodId: 'POD-1',
};

describe('Teacher TaRL Copilot UI', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(jsQR).mockReset();
    vi.mocked(jsQR).mockReturnValue(null);
    if (originalMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    } else {
      delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
    }
  });

  it('enforces Teacher PIN, lets teacher verify a 15s Spot-Check, and merges pasted Pod QR sync tokens', async () => {
    const store = await createSabiPodStore(`teacher-ui-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onProgressChange = vi.fn();
    const onSyncMerged = vi.fn();

    render(
      <TeacherShell
        childrenList={seed.children}
        progress={seed.progress}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        activePodId="POD-1"
        settings={{
          teacherPin: '1234',
          pinCustomized: false,
          demoSpacedMode: false,
          activeLanguage: 'en-NG',
          activePodId: 'POD-1',
        }}
        store={store}
        onLanguageChange={vi.fn()}
        onPodChange={vi.fn()}
        onSettingsChange={vi.fn()}
        onChildrenChange={vi.fn()}
        onProgressChange={onProgressChange}
        onSyncMerged={onSyncMerged}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
        onSwitchToChildPod={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teacher PIN/i), { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));
    expect(screen.getByText(/Incorrect PIN/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));
    expect(screen.getByText(/Level 0/i)).toBeInTheDocument();

    // Spot-check verification
    fireEvent.click(screen.getByRole('tab', { name: /Spot-Check/i }));
    const approveBtn = screen.getAllByRole('button', { name: /Mastered/i })[0];
    fireEvent.click(approveBtn);
    expect(onProgressChange).toHaveBeenCalled();

    // Bidirectional QR paste fallback
    fireEvent.click(screen.getByRole('tab', { name: /QR Sync/i }));
    const chunks = encodePodToTeacherChunks({
      podId: 'POD-1',
      children: seed.children.slice(0, 2),
      progress: seed.progress.slice(0, 2),
    });
    fireEvent.change(screen.getByLabelText(/Paste Sync Token/i), {
      target: { value: chunks.join('\n') },
    });
    fireEvent.click(screen.getByRole('button', { name: /Import Sync Packet/i }));
    expect(onSyncMerged).toHaveBeenCalled();
  });

  it('displays default PIN banner, exposes top bar controls, and supports Task 9 render slots', async () => {
    const store = await createSabiPodStore(`teacher-shell-slots-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onLanguageChange = vi.fn();
    const onPodChange = vi.fn();
    const onSwitchToChildPod = vi.fn();

    render(
      <TeacherShell
        childrenList={seed.children}
        progress={seed.progress}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        activePodId="POD-1"
        settings={DEFAULT_SETTINGS}
        store={store}
        onLanguageChange={onLanguageChange}
        onPodChange={onPodChange}
        onSettingsChange={vi.fn()}
        onChildrenChange={vi.fn()}
        onProgressChange={vi.fn()}
        onSyncMerged={vi.fn()}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
        onSwitchToChildPod={onSwitchToChildPod}
        renderEgraTab={() => <div>Custom EGRA Panel</div>}
        renderTeaTab={() => <div>Custom TEA Hub</div>}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));

    expect(
      screen.getByText(/Using default PIN \(1234\)\. Customize your Teacher PIN in Roster & Settings\./i),
    ).toBeInTheDocument();

    // All 8 tabs present
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(8);
    expect(screen.getByRole('tab', { name: /Spot-Check.*6/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Select Language/i), { target: { value: 'yo-NG' } });
    expect(onLanguageChange).toHaveBeenCalledWith('yo-NG');

    fireEvent.change(screen.getByLabelText(/Select Pod/i), { target: { value: 'ALL' } });
    expect(onPodChange).toHaveBeenCalledWith('ALL');

    fireEvent.click(screen.getByRole('tab', { name: /EGRA\/EGMA/i }));
    expect(screen.getByText('Custom EGRA Panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /TEA Judge Hub/i }));
    expect(screen.getByText('Custom TEA Hub')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Voice Studio/i }));
    expect(screen.getByText(/Voice Studio/i, { selector: 'h2, h3' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Print Kit/i }));
    expect(screen.getByText(/Print Kit/i, { selector: 'h2, h3' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Child Pod/i }));
    expect(onSwitchToChildPod).toHaveBeenCalledTimes(1);
  });

  it('groups TaRL circles with Pod vs EGRA source pills, Literacy/Numeracy switch, and expandable 5-min mini-lesson', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');
    // Override CL1-01 with a newer EGRA assessment so EGRA source badge renders alongside Pod badges
    const fresherEgra: AssessmentRecord = {
      id: 'CL1-01::en-NG::endline',
      childId: 'CL1-01',
      languageCode: 'en-NG',
      snapshot: 'endline',
      recordedAt: '2026-12-12T10:00:00.000Z',
      literacy: {
        letterCorrect: 18,
        letterElapsedSec: 45,
        clpm: 24,
        wordCorrect: 8,
        wordElapsedSec: 20,
        cwpm: 24,
        comprehensionCorrect: 2,
        mastered: true,
      },
      numeracy: {
        numberIdCorrect: 12,
        quantityCorrect: 5,
        operationsCorrect: 5,
        mastered: false,
      },
    };

    render(
      <TarlDashboard
        childrenList={seed.children}
        progress={seed.progress}
        assessments={[...seed.assessments, fresherEgra]}
        activeLanguage="en-NG"
      />,
    );

    expect(screen.getByText(/Level 0 — Foundations/i)).toBeInTheDocument();
    expect(screen.getByText(/Level 1 — Builders/i)).toBeInTheDocument();
    expect(screen.getByText(/Level 2 — Readers & Solvers/i)).toBeInTheDocument();

    // Source pills present
    expect(screen.getAllByText('Pod').length).toBeGreaterThan(0);
    expect(screen.getAllByText('EGRA').length).toBeGreaterThan(0);

    // Expand 5-minute scripted mini-lesson for Level 0
    const expandBtns = screen.getAllByRole('button', { name: /5-Min Script/i });
    fireEvent.click(expandBtns[0]);
    expect(screen.getByText(/Objective/i)).toBeInTheDocument();
    expect(screen.getByText(/Warmup/i)).toBeInTheDocument();
    expect(screen.getByText(/Group Practice/i)).toBeInTheDocument();
    expect(screen.getByText(/Quick Check/i)).toBeInTheDocument();
    expect(screen.getByText(/Physical Card Ref/i)).toBeInTheDocument();

    // Toggle to Numeracy
    fireEvent.click(screen.getByRole('button', { name: /Numeracy/i }));
    expect(screen.getByText(/Flash-Count Fingers/i)).toBeInTheDocument();
  });

  it('supports SpotCheckQueue Practice More retry reset and language/universal filtering', async () => {
    const store = await createSabiPodStore(`spotcheck-ui-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onProgressChange = vi.fn();

    const { rerender } = render(
      <SpotCheckQueue
        childrenList={seed.children}
        progress={seed.progress}
        activeLanguage="en-NG"
        store={store}
        todayIso="2026-12-10"
        onProgressChange={onProgressChange}
      />,
    );

    // 3 literacy (en-NG) + 3 numeracy (universal) = 6 pending checks
    expect(screen.getAllByRole('button', { name: /Practice More/i })).toHaveLength(6);
    // Exact spotCheckPrompt from pack appears
    expect(
      screen.getByText(/Ask the child to read the sounds i, n, m, d aloud without guessing/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Practice More/i })[0]);
    expect(onProgressChange).toHaveBeenCalledTimes(1);
    const updatedList: SkillProgress[] = onProgressChange.mock.calls[0][0];
    const retried = updatedList.find((p) => p.teacherDecision === 'retry');
    expect(retried).toBeDefined();
    expect(retried?.status).toBe('practicing');
    expect(retried?.oralAttemptRecorded).toBe(false);

    await waitFor(async () => {
      const saved = await store.getSkillProgress(retried!.key);
      expect(saved?.teacherDecision).toBe('retry');
      expect(saved?.status).toBe('practicing');
    });

    // Switch to yo-NG: en-NG literacy items disappear, 3 universal numeracy checks remain
    rerender(
      <SpotCheckQueue
        childrenList={seed.children}
        progress={seed.progress}
        activeLanguage="yo-NG"
        store={store}
        todayIso="2026-12-10"
        onProgressChange={onProgressChange}
      />,
    );
    expect(screen.getAllByRole('button', { name: /Mastered/i })).toHaveLength(3);
  });

  it('handles bidirectional QR export, rejects corrupt tokens safely, imports JSON, and degrades camera gracefully', async () => {
    const store = await createSabiPodStore(`qrsync-ui-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onSyncMerged = vi.fn();

    render(
      <QrSyncPanel
        childrenList={seed.children}
        progress={seed.progress}
        activePodId="POD-1"
        store={store}
        onSyncMerged={onSyncMerged}
      />,
    );

    // Switch direction to Teacher -> Pod QR and verify multi-frame pagination + token direction
    fireEvent.click(screen.getByRole('button', { name: /Teacher -> Pod QR/i }));
    expect(screen.getByText(/t2p · POD-1/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next Frame/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next Frame/i }));
    expect(screen.getByText(/^2\//)).toBeInTheDocument();

    // Corrupt token should not call onSyncMerged or throw
    fireEvent.change(screen.getByLabelText(/Paste Sync Token/i), {
      target: { value: 'invalid-garbage-token' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Import Sync Packet/i }));
    expect(onSyncMerged).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid SabiPod QR chunk/i);

    // Valid Teacher -> Pod chunk for a new/updated child merges cleanly
    const updatedChild = {
      ...seed.children[0],
      dailyTechSeconds: { '2026-12-10': 1500 },
    };
    const t2pChunks = encodeTeacherToPodChunks({
      podId: 'POD-1',
      children: [updatedChild],
      teacherDecisions: [
        {
          ...seed.progress[0],
          status: 'mastered',
          teacherDecision: 'mastered',
          teacherVerifiedAt: '2026-12-10T15:00:00.000Z',
          updatedAt: '2026-12-10T15:00:00.000Z',
        },
      ],
    });
    fireEvent.change(screen.getByLabelText(/Paste Sync Token/i), {
      target: { value: t2pChunks.join('\n') },
    });
    fireEvent.click(screen.getByRole('button', { name: /Import Sync Packet/i }));
    expect(onSyncMerged).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Synced \d+ update/i)).toBeInTheDocument();

    // JSON file upload fallback
    const p2tChunks = encodePodToTeacherChunks({
      podId: 'POD-2',
      children: [
        {
          ...seed.children[6],
          dailyTechSeconds: { '2026-12-10': 2100 },
        },
      ],
      progress: [],
    });
    const file = new File([JSON.stringify({ chunks: p2tChunks })], 'pod2-sync.json', {
      type: 'application/json',
    });
    const fileInput = screen.getByLabelText(/Import Sync JSON/i) as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => {
      expect(onSyncMerged).toHaveBeenCalledTimes(2);
    });

    // Camera denied / unavailable fallback
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Scan QR with Camera/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Camera/i);
    });

    // Camera available: stops media tracks cleanly on unmount
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const stopTrack = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack }],
        }),
      },
    });
    const { unmount } = render(
      <QrSyncPanel
        childrenList={seed.children}
        progress={seed.progress}
        activePodId="POD-1"
        store={store}
        onSyncMerged={onSyncMerged}
      />,
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Scan QR with Camera/i })[1]);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Camera/i })).toBeInTheDocument();
    });
    unmount();
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('surfaces corrupt/conflicting camera QR frames as alerts without poisoning recovery, and guards double-tap getUserMedia', async () => {
    const store = await createSabiPodStore(`qrsync-cam-guard-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onSyncMerged = vi.fn();

    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({
        data: new Uint8ClampedArray(4),
        width: 100,
        height: 100,
        colorSpace: 'srgb',
      })),
    } as unknown as CanvasRenderingContext2D);

    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const updatedChild = {
      ...seed.children[0],
      dailyTechSeconds: { '2026-12-10': 1950 },
    };
    const p2tChunks = encodePodToTeacherChunks({
      podId: 'POD-1',
      children: [updatedChild, seed.children[1]],
      progress: [seed.progress[0], seed.progress[1]],
      maxChunkBytes: 120,
    });
    expect(p2tChunks.length).toBeGreaterThanOrEqual(2);

    const conflictingT2p = encodeTeacherToPodChunks({
      podId: 'POD-1',
      children: [updatedChild],
      teacherDecisions: [],
    })[0];

    const stopTrack = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: stopTrack }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const { container, unmount } = render(
      <QrSyncPanel
        childrenList={seed.children}
        progress={seed.progress}
        activePodId="POD-1"
        store={store}
        onSyncMerged={onSyncMerged}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Scan QR with Camera/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Camera/i })).toBeInTheDocument();
    });

    const videoEl = container.querySelector('video')!;
    Object.defineProperty(videoEl, 'readyState', { configurable: true, value: 4 });
    Object.defineProperty(videoEl, 'videoWidth', { configurable: true, value: 100 });
    Object.defineProperty(videoEl, 'videoHeight', { configurable: true, value: 100 });

    const runNextFrame = (qrData: string | null) => {
      vi.mocked(jsQR).mockReturnValueOnce(
        qrData ? ({ data: qrData } as ReturnType<typeof jsQR>) : null,
      );
      const cb = rafQueue.shift();
      expect(cb).toBeDefined();
      act(() => {
        cb!(performance.now());
      });
    };

    // Frame 1: Part 1 of multi-chunk packet
    runNextFrame(p2tChunks[0]);
    expect(screen.getByRole('status')).toHaveTextContent(/Captured 1 QR chunk/i);
    expect(onSyncMerged).not.toHaveBeenCalled();

    // Frame 2: Corrupt sabipod:v1 frame shows alert and does NOT poison collected
    runNextFrame('sabipod:v1:p2t:1/1:!!!invalid');
    expect(screen.getByRole('alert')).toHaveTextContent(/Invalid SabiPod QR chunk/i);
    expect(onSyncMerged).not.toHaveBeenCalled();

    // Frame 3: Conflicting direction frame shows alert and does NOT poison collected
    runNextFrame(conflictingT2p);
    expect(screen.getByRole('alert')).toHaveTextContent(/Mixed sync directions/i);
    expect(onSyncMerged).not.toHaveBeenCalled();

    // Frame 4..N: Remaining valid chunks recover and complete the sync cleanly
    for (let i = 1; i < p2tChunks.length; i += 1) {
      runNextFrame(p2tChunks[i]);
    }
    expect(onSyncMerged).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent(/Synced \d+ update/i);
    expect(stopTrack).toHaveBeenCalledTimes(1);
    unmount();

    // Double-tap guard while getUserMedia is still pending + unmount cleanup of late stream
    let resolvePendingStream!: (stream: MediaStream) => void;
    const pendingGetUserMedia = vi.fn(
      () =>
        new Promise<MediaStream>((resolve) => {
          resolvePendingStream = resolve;
        }),
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: pendingGetUserMedia },
    });

    const secondMount = render(
      <QrSyncPanel
        childrenList={seed.children}
        progress={seed.progress}
        activePodId="POD-1"
        store={store}
        onSyncMerged={onSyncMerged}
      />,
    );
    const scanBtn = screen.getByRole('button', { name: /Scan QR with Camera/i });
    fireEvent.click(scanBtn);
    fireEvent.click(scanBtn);
    expect(pendingGetUserMedia).toHaveBeenCalledTimes(1);

    const lateStopTrack = vi.fn();
    secondMount.unmount();
    await act(async () => {
      resolvePendingStream({
        getTracks: () => [{ stop: lateStopTrack }],
      } as unknown as MediaStream);
    });
    expect(lateStopTrack).toHaveBeenCalledTimes(1);
  });

  it('manages Roster CRUD with unused badge auto-assignment, inline delete confirmation, PIN update, and Demo Spaced Mode', async () => {
    const store = await createSabiPodStore(`roster-ui-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onChildrenChange = vi.fn();
    const onSettingsChange = vi.fn();
    const onLoadSeedClassroom = vi.fn();
    const onClearClassroom = vi.fn();

    render(
      <RosterManager
        childrenList={seed.children}
        progress={seed.progress}
        settings={DEFAULT_SETTINGS}
        store={store}
        todayIso="2026-12-10"
        onChildrenChange={onChildrenChange}
        onSettingsChange={onSettingsChange}
        onLoadSeedClassroom={onLoadSeedClassroom}
        onClearClassroom={onClearClassroom}
      />,
    );

    // Add child with first unused badge combination
    const usedKeys = new Set(seed.children.map((c) => `${c.badgeAnimal}::${c.badgeColor}`));
    const expectedFirstUnused = getAllBadgeCombinations().find(
      ({ animal, color }) => !usedKeys.has(`${animal.id}::${color.id}`),
    )!;

    fireEvent.change(screen.getByLabelText(/First Name/i), { target: { value: 'Nneka' } });
    fireEvent.change(screen.getByLabelText(/Assign Pod/i), { target: { value: 'POD-3' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Child/i }));

    expect(onChildrenChange).toHaveBeenCalledTimes(1);
    const afterAdd = onChildrenChange.mock.calls[0][0];
    const added = afterAdd.find((c: { displayName: string }) => c.displayName === 'Nneka');
    expect(added).toBeDefined();
    expect(added.podId).toBe('POD-3');
    expect(added.badgeAnimal).toBe(expectedFirstUnused.animal.id);
    expect(added.badgeColor).toBe(expectedFirstUnused.color.id);

    await waitFor(async () => {
      const saved = await store.listChildren();
      expect(saved.some((c) => c.displayName === 'Nneka')).toBe(true);
    });

    // Reassign pod for Amina
    fireEvent.change(screen.getByLabelText(/Pod for Amina/i), { target: { value: 'POD-4' } });
    expect(onChildrenChange).toHaveBeenCalledTimes(2);
    expect(onChildrenChange.mock.calls[1][0].find((c: { id: string }) => c.id === 'CL1-01').podId).toBe('POD-4');

    // Delete with inline confirmation
    const aminaRow = screen.getByTestId('roster-row-CL1-01');
    fireEvent.click(within(aminaRow).getByRole('button', { name: /^Delete$/i }));
    expect(within(aminaRow).getByRole('button', { name: /Confirm Delete/i })).toBeInTheDocument();
    fireEvent.click(within(aminaRow).getByRole('button', { name: /Confirm Delete/i }));
    expect(onChildrenChange).toHaveBeenCalledTimes(3);
    expect(
      onChildrenChange.mock.calls[2][0].some((c: { id: string }) => c.id === 'CL1-01'),
    ).toBe(false);

    // Rejects invalid PIN without calling onSettingsChange, then saves valid 4-8 digit PIN
    fireEvent.change(screen.getByLabelText(/New Teacher PIN/i), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Save PIN/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/4 to 8 digits/i);
    expect(onSettingsChange).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/New Teacher PIN/i), { target: { value: '4567' } });
    fireEvent.click(screen.getByRole('button', { name: /Save PIN/i }));
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ teacherPin: '4567', pinCustomized: true }),
    );

    fireEvent.click(
      screen.getByLabelText(/Demo Spaced Mode \(1-min spacing for same-day demos\)/i),
    );
    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({ demoSpacedMode: true }),
    );

    // Seed / Empty classroom callbacks
    fireEvent.click(
      screen.getByRole('button', { name: /Load Sample 12-Child Nigerian Classroom/i }),
    );
    expect(onLoadSeedClassroom).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Start Empty Class/i }));
    expect(onClearClassroom).toHaveBeenCalledTimes(1);
  });

  it('shows Reset Today Timer in RosterManager for active/locked learners and routes QrSyncPanel download through deferred revoke', async () => {
    const store = await createSabiPodStore(`roster-reset-qrsync-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const lockedChild = {
      ...seed.children[0],
      dailyTechSeconds: { '2026-12-10': 3600 },
    };
    const onChildrenChange = vi.fn();

    render(
      <RosterManager
        childrenList={[lockedChild, seed.children[1]]}
        progress={seed.progress}
        settings={DEFAULT_SETTINGS}
        store={store}
        todayIso="2026-12-10"
        onChildrenChange={onChildrenChange}
        onSettingsChange={vi.fn()}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
      />,
    );

    const lockedRow = screen.getByTestId(`roster-row-${lockedChild.id}`);
    fireEvent.click(within(lockedRow).getByRole('button', { name: /Reset Today's Timer/i }));
    expect(onChildrenChange).toHaveBeenCalledTimes(1);
    expect(onChildrenChange.mock.calls[0][0][0].dailyTechSeconds['2026-12-10']).toBe(0);
    await waitFor(async () => {
      const saved = await store.listChildren();
      expect(saved.find((c) => c.id === lockedChild.id)?.dailyTechSeconds['2026-12-10']).toBe(0);
    });

    // QrSyncPanel download defers URL.revokeObjectURL by 1000ms
    const origCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const origRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:qrsync-json'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      render(
        <QrSyncPanel
          childrenList={seed.children}
          progress={seed.progress}
          activePodId="POD-1"
          store={store}
          onSyncMerged={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /Download \.json/i }));
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeSpy).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(revokeSpy).toHaveBeenCalledWith('blob:qrsync-json');
    } finally {
      vi.useRealTimers();
      if (origCreate) Object.defineProperty(URL, 'createObjectURL', origCreate);
      else delete (URL as unknown as { createObjectURL?: unknown }).createObjectURL;
      if (origRevoke) Object.defineProperty(URL, 'revokeObjectURL', origRevoke);
      else delete (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL;
    }
  });

  it('shows default 1234 hint, lets a teacher create their own PIN on the gate, and recovers forgotten PIN offline', async () => {
    const store = await createSabiPodStore(`teacher-pin-recovery-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onSettingsChange = vi.fn();

    const { unmount } = render(
      <TeacherShell
        childrenList={seed.children}
        progress={seed.progress}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        activePodId="POD-1"
        settings={DEFAULT_SETTINGS}
        store={store}
        onLanguageChange={vi.fn()}
        onPodChange={vi.fn()}
        onSettingsChange={onSettingsChange}
        onChildrenChange={vi.fn()}
        onProgressChange={vi.fn()}
        onSyncMerged={vi.fn()}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
        onSwitchToChildPod={vi.fn()}
      />,
    );

    // 1. Default PIN hint is visible before customization
    expect(screen.getByText(/Default PIN is/i)).toBeInTheDocument();
    expect(screen.getByText('1234')).toBeInTheDocument();

    // 2. Teacher can create their own PIN directly from the gate
    fireEvent.click(screen.getByRole('button', { name: /Create My PIN/i }));
    fireEvent.change(screen.getByLabelText(/New Teacher PIN/i), { target: { value: '5678' } });
    fireEvent.change(screen.getByLabelText(/Confirm Teacher PIN/i), { target: { value: '5678' } });
    fireEvent.click(screen.getByRole('button', { name: /Save PIN & Unlock/i }));

    await waitFor(() => {
      expect(onSettingsChange).toHaveBeenCalledWith(
        expect.objectContaining({ teacherPin: '5678', pinCustomized: true }),
      );
      expect(screen.getByText(/Level 0/i)).toBeInTheDocument();
    });

    unmount();

    // 3. Re-mount locked with customized PIN: no default hint, and Forgot PIN adult recovery works offline
    const onRecoveredSettings = vi.fn();
    render(
      <TeacherShell
        childrenList={seed.children}
        progress={seed.progress}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        activePodId="POD-1"
        settings={{ ...DEFAULT_SETTINGS, teacherPin: '5678', pinCustomized: true }}
        store={store}
        onLanguageChange={vi.fn()}
        onPodChange={vi.fn()}
        onSettingsChange={onRecoveredSettings}
        onChildrenChange={vi.fn()}
        onProgressChange={vi.fn()}
        onSyncMerged={vi.fn()}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
        onSwitchToChildPod={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Default PIN is/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Forgot PIN\?/i }));

    const labelEl = screen.getByText(/Adult Check: What is (\d+) × (\d+)\?/i);
    const match = labelEl.textContent?.match(/What is (\d+) × (\d+)\?/);
    expect(match).not.toBeNull();
    const product = Number(match![1]) * Number(match![2]);

    // Wrong adult check answer is rejected
    fireEvent.change(screen.getByLabelText(/Adult Check/i), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/New Teacher PIN/i), { target: { value: '4321' } });
    fireEvent.change(screen.getByLabelText(/Confirm New PIN/i), { target: { value: '4321' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset PIN & Unlock/i }));
    expect(screen.getByText(/Adult math check is incorrect/i)).toBeInTheDocument();

    // Correct adult check resets PIN and unlocks
    fireEvent.change(screen.getByLabelText(/Adult Check/i), { target: { value: String(product) } });
    fireEvent.click(screen.getByRole('button', { name: /Reset PIN & Unlock/i }));

    await waitFor(() => {
      expect(onRecoveredSettings).toHaveBeenCalledWith(
        expect.objectContaining({ teacherPin: '4321', pinCustomized: true }),
      );
      expect(screen.getByText(/Level 0/i)).toBeInTheDocument();
    });
  });
});
