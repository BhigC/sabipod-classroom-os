import 'fake-indexeddb/auto';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChildPodLogin } from '../src/components/child/ChildPodLogin';
import { ChildSessionView } from '../src/components/child/ChildSessionView';
import { shuffleSoundTiles } from '../src/components/child/LiteracyActivity';
import { OralEchoBar } from '../src/components/child/OralEchoBar';
import { getLanguagePack } from '../src/data/languagePacks';
import { createSabiPodStore } from '../src/storage/db';
import type { ChildProfile, SkillProgress } from '../src/types/domain';

const makeKid = (i: number, seconds = 0, podId = 'POD-1'): ChildProfile => ({
  id: `CL1-${i}`,
  displayName: `Kid${i}`,
  podId,
  badgeAnimal: ['lion', 'turtle', 'elephant', 'sunbird', 'goat'][i % 5],
  badgeColor: ['crimson', 'cobalt', 'ochre', 'emerald', 'plum'][Math.floor(i / 5) % 5],
  preferredLanguage: 'en-NG',
  dailyTechSeconds: { '2026-12-10': seconds },
  createdAt: '2026-12-01T00:00:00Z',
});

const makeMasteredProgress = (
  childId: string,
  domain: 'literacy' | 'numeracy',
  tier: 0 | 1 | 2,
): SkillProgress[] => {
  const pack = getLanguagePack('en-NG');
  const skills = (domain === 'literacy' ? pack.literacySkills : pack.numeracySkills).filter(
    (s) => s.tier === tier,
  );
  const scope = domain === 'numeracy' ? 'universal' : 'en-NG';
  return skills.map((skill) => ({
    key: `${childId}::${scope}::${skill.id}`,
    childId,
    languageScope: scope,
    skillId: skill.id,
    domain,
    tier,
    status: 'mastered',
    attempts: 4,
    correctAttempts: 4,
    distinctPracticeDays: ['2026-12-08', '2026-12-09'],
    oralAttemptRecorded: true,
    teacherDecision: 'mastered',
    teacherVerifiedAt: '2026-12-09T12:00:00Z',
    updatedAt: '2026-12-09T12:00:00Z',
  }));
};

describe('Child Learning Pod UI', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  const originalMediaRecorder = Object.getOwnPropertyDescriptor(globalThis, 'MediaRecorder');
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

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
  });

  it('uses 1-tap grid for <=12 kids, 2-step Color->Animal picker for >12 kids, and blocks 60-min locked kids', () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <ChildPodLogin
        childrenList={[makeKid(0, 0), makeKid(1, 3600)]}
        activePodId="POD-1"
        activeLanguage="en-NG"
        todayIso="2026-12-10"
        onSelectChild={onSelect}
        onChangePod={vi.fn()}
        onChangeLanguage={vi.fn()}
        onRequestTeacherMode={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Kid1/i }));
    expect(onSelect).not.toHaveBeenCalled(); // 60-min locked!
    expect(screen.getByRole('alert')).toHaveTextContent(/60m Done Today/i);

    fireEvent.click(screen.getByRole('button', { name: /Kid0/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);

    const fifteenKids = Array.from({ length: 15 }, (_, i) => makeKid(i));
    rerender(
      <ChildPodLogin
        childrenList={fifteenKids}
        activePodId="ALL"
        activeLanguage="en-NG"
        todayIso="2026-12-10"
        onSelectChild={onSelect}
        onChangePod={vi.fn()}
        onChangeLanguage={vi.fn()}
        onRequestTeacherMode={vi.fn()}
      />,
    );
    expect(screen.getByText(/Tap your color/i)).toBeInTheDocument();

    // Complete 2-step Color -> Animal selection
    fireEvent.click(screen.getByRole('button', { name: /Cobalt Blue/i }));
    expect(screen.getByText(/Tap your animal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Kid6/i }));
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'CL1-6' }));
  });

  it('filters children by activePodId and triggers pod/language/teacher callbacks', () => {
    const onChangePod = vi.fn();
    const onChangeLanguage = vi.fn();
    const onRequestTeacherMode = vi.fn();
    render(
      <ChildPodLogin
        childrenList={[makeKid(0, 0, 'POD-1'), makeKid(1, 0, 'POD-2')]}
        activePodId="POD-1"
        activeLanguage="en-NG"
        todayIso="2026-12-10"
        onSelectChild={vi.fn()}
        onChangePod={onChangePod}
        onChangeLanguage={onChangeLanguage}
        onRequestTeacherMode={onRequestTeacherMode}
      />,
    );

    expect(screen.getByRole('button', { name: /Kid0/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kid1/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Select Pod/i), { target: { value: 'POD-2' } });
    expect(onChangePod).toHaveBeenCalledWith('POD-2');

    fireEvent.change(screen.getByLabelText(/Select Language/i), { target: { value: 'yo-NG' } });
    expect(onChangeLanguage).toHaveBeenCalledWith('yo-NG');

    fireEvent.click(screen.getByRole('button', { name: /Teacher/i }));
    expect(onRequestTeacherMode).toHaveBeenCalledTimes(1);
  });

  it('triggers 15s SEL Calm-Breath overlay after 2 consecutive wrong answers and supports no-mic oral fallback', async () => {
    const store = await createSabiPodStore(`child-ui-${Date.now()}`);
    render(
      <ChildSessionView
        child={makeKid(0)}
        languageCode="en-NG"
        progress={[]}
        demoSpacedMode={true}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={vi.fn()}
        onSecondsTick={vi.fn()}
        onExitChild={vi.fn()}
      />,
    );
    const wrongButtons = screen.getAllByTestId('choice-wrong');
    fireEvent.click(wrongButtons[0]);
    fireEvent.click(wrongButtons[0]);
    expect(screen.getByTestId('sel-breath-overlay')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ready to try again/i }));
    expect(screen.queryByTestId('sel-breath-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('oral-fallback-btn')).toBeInTheDocument();
  });

  it('does not leak audio_to_grapheme target text, supports non-blocking skill switching, and records spaced mastery', async () => {
    const store = await createSabiPodStore(`child-lit-${Date.now()}`);
    const onProgressUpdated = vi.fn();
    const kid = makeKid(0);

    // Seed lit.L0.01 as already in needs_oral_check so default skill lands on lit.L0.02
    const initialProgress: SkillProgress[] = [
      {
        key: `${kid.id}::en-NG::lit.L0.01`,
        childId: kid.id,
        languageScope: 'en-NG',
        skillId: 'lit.L0.01',
        domain: 'literacy',
        tier: 0,
        status: 'needs_oral_check',
        attempts: 4,
        correctAttempts: 4,
        distinctPracticeDays: ['2026-12-08', '2026-12-09'],
        oralAttemptRecorded: true,
        updatedAt: '2026-12-09T10:00:00Z',
      },
    ];

    render(
      <ChildSessionView
        child={kid}
        languageCode="en-NG"
        progress={initialProgress}
        demoSpacedMode={true}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={onProgressUpdated}
        onSecondsTick={vi.fn()}
        onExitChild={vi.fn()}
      />,
    );

    // Non-blocking: defaults to lit.L0.02 (first non-mastered, non-pending skill in Tier 0)
    expect(
      screen.getByRole('button', { name: /Letter Sounds: i, n, m, d/i }),
    ).toHaveAttribute('aria-current', 'true');

    // Prompt must NOT leak target "i" as giveaway text in visual prompt or cue
    const promptBox = screen.getByTestId('literacy-prompt-card');
    expect(promptBox.textContent).not.toMatch(/\b"i"\b|\bi\b(?=\s*$)/);

    // Oral fallback marks oral attempt
    fireEvent.click(screen.getByTestId('oral-fallback-btn'));

    // Complete all 4 constructive items correctly
    for (let step = 0; step < 4; step++) {
      fireEvent.click(screen.getByTestId('choice-correct'));
      if (step < 3) {
        fireEvent.click(screen.getByRole('button', { name: /Next/i }));
      }
    }

    await waitFor(() => {
      expect(onProgressUpdated).toHaveBeenCalledWith(
        expect.objectContaining({
          skillId: 'lit.L0.02',
          status: 'practicing',
          oralAttemptRecorded: true,
          oralFallbackNoMic: true,
          correctAttempts: 4,
          attempts: 4,
        }),
      );
    });
  });

  it('renders syllable_build, word_build, and micro_story when unlocked, and all 4 CRA Numeracy kinds', async () => {
    const store = await createSabiPodStore(`child-all-kinds-${Date.now()}`);
    const kid = makeKid(0);
    const unlockedAllProgress: SkillProgress[] = [
      ...makeMasteredProgress(kid.id, 'literacy', 0),
      ...makeMasteredProgress(kid.id, 'literacy', 1),
      ...makeMasteredProgress(kid.id, 'literacy', 2),
      ...makeMasteredProgress(kid.id, 'numeracy', 0),
      ...makeMasteredProgress(kid.id, 'numeracy', 1),
      ...makeMasteredProgress(kid.id, 'numeracy', 2),
    ];

    render(
      <ChildSessionView
        child={kid}
        languageCode="en-NG"
        progress={unlockedAllProgress}
        demoSpacedMode={true}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={vi.fn()}
        onSecondsTick={vi.fn()}
        onExitChild={vi.fn()}
      />,
    );

    // Tier 1 syllable_build ("at": tiles ["a", "t", "s", "p", "i"])
    fireEvent.click(screen.getByRole('button', { name: /VC Blends: at, an, in, it/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Tile a$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Tile t$/i }));
    expect(screen.getByTestId('choice-correct')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('choice-correct'));

    // Tier 2 word_build
    fireEvent.click(screen.getByRole('button', { name: /Short-a Words: sat, pat, mat, tap/i }));
    expect(screen.getByTestId('word-picture-emoji')).toBeInTheDocument();

    // Tier 3 micro_story
    fireEvent.click(screen.getByRole('button', { name: /Home & Morning Micro-Stories/i }));
    expect(screen.getByText(/Ada has a red mat\./i)).toBeInTheDocument();
    expect(screen.getByTestId('choice-correct')).toBeInTheDocument();

    // Switch to Numeracy domain
    fireEvent.click(screen.getByRole('button', { name: /Numeracy/i }));

    // Tier 0 subitize & count_basket
    fireEvent.click(screen.getByRole('button', { name: /Subitize Dots 1–4/i }));
    expect(screen.getByTestId('subitize-dot-card')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Count Market Beans 1–6/i }));
    const beans = screen.getAllByTestId('bean-counter-item');
    expect(beans.length).toBeGreaterThan(0);
    fireEvent.click(beans[0]);
    expect(screen.getByText(/In basket: 1/i)).toBeInTheDocument();

    // Tier 1 quantity_compare
    fireEvent.click(screen.getByRole('button', { name: /Compare Bowls 1–5/i }));
    expect(screen.getByTestId('bowl-left')).toBeInTheDocument();
    expect(screen.getByTestId('bowl-right')).toBeInTheDocument();

    // Tier 2 ten_frame_bond (givenCount=2, targetSum=5, missingCount=3)
    fireEvent.click(screen.getByRole('button', { name: /Five-Frame Bonds/i }));
    const emptyCells = screen.getAllByTestId('ten-frame-empty-cell');
    expect(emptyCells.length).toBe(3);
    fireEvent.click(emptyCells[0]);
    fireEvent.click(emptyCells[1]);
    fireEvent.click(emptyCells[2]);
    expect(screen.getByTestId('choice-correct')).toBeInTheDocument();

    // Tier 3 visual_operation
    fireEvent.click(screen.getByRole('button', { name: /Add Within 10/i }));
    expect(screen.getByText(/Ada bought 4 sweet mangoes\./i)).toBeInTheDocument();
    expect(screen.getByTestId('choice-correct')).toBeInTheDocument();
  });

  it('enforces 20m rotation banner, 45m soft warning, 60m hard lock, and rapid-tap cooldown', async () => {
    const store = await createSabiPodStore(`child-timers-${Date.now()}`);
    const onSecondsTick = vi.fn();

    const { rerender } = render(
      <ChildSessionView
        child={makeKid(0, 1200)}
        languageCode="en-NG"
        progress={[]}
        demoSpacedMode={false}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={vi.fn()}
        onSecondsTick={onSecondsTick}
        onExitChild={vi.fn()}
      />,
    );

    expect(screen.getByText(/Pass tablet to your friend/i)).toBeInTheDocument();

    // Rapid 3 wrong taps (<600ms) trigger calm cooldown
    const wrongBtn = screen.getAllByTestId('choice-wrong')[0];
    fireEvent.click(wrongBtn);
    fireEvent.click(wrongBtn);
    // Dismiss SEL after 2nd miss so 3rd rapid tap fires
    fireEvent.click(screen.getByRole('button', { name: /Ready to try again/i }));
    fireEvent.click(screen.getAllByTestId('choice-wrong')[0]);
    expect(screen.getByTestId('rapid-tap-cooldown')).toBeInTheDocument();

    // 45-min soft warning
    rerender(
      <ChildSessionView
        child={makeKid(0, 2700)}
        languageCode="en-NG"
        progress={[]}
        demoSpacedMode={false}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={vi.fn()}
        onSecondsTick={onSecondsTick}
        onExitChild={vi.fn()}
      />,
    );
    expect(screen.getByTestId('soft-warning-pill')).toBeInTheDocument();

    // 60-min hard lock blocks further practice and stops ticks
    onSecondsTick.mockClear();
    vi.useFakeTimers();
    rerender(
      <ChildSessionView
        child={makeKid(0, 3600)}
        languageCode="en-NG"
        progress={[]}
        demoSpacedMode={false}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={vi.fn()}
        onSecondsTick={onSecondsTick}
        onExitChild={vi.fn()}
      />,
    );
    expect(screen.getByTestId('hard-lock-overlay')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(onSecondsTick).not.toHaveBeenCalled();
  });

  it('uses RAM-only OralEchoBar, revokes ObjectURLs on dispose, and never writes child audio to IndexedDB', async () => {
    const store = await createSabiPodStore(`child-oral-ram-${Date.now()}`);
    const revokedUrls: string[] = [];

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:ram-child-echo'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn((url: string) => revokedUrls.push(url)),
    });

    const stopTrack = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: stopTrack }],
        })),
      },
    });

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
        this.ondataavailable?.({ data: new Blob(['echo'], { type: 'audio/webm' }) } as BlobEvent);
        this.onstop?.(new Event('stop'));
      }
    }
    Object.defineProperty(globalThis, 'MediaRecorder', {
      configurable: true,
      value: FakeMediaRecorder,
    });

    const onOralRecorded = vi.fn();
    const { unmount } = render(
      <OralEchoBar
        itemKey="en-NG::lit.L0.01::i1"
        promptCue="Say the letter sound aloud"
        oralAttemptRecorded={false}
        oralFallbackNoMic={false}
        onOralRecorded={onOralRecorded}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId('oral-record-btn'));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('oral-record-btn'));
    });

    expect(screen.getByTestId('oral-hear-myself-btn')).not.toBeDisabled();
    unmount();

    expect(revokedUrls).toContain('blob:ram-child-echo');
    expect(stopTrack).toHaveBeenCalled();
    expect(await store.listTeacherVoiceKeys('en-NG')).toEqual([]);
  });

  it('promotes qualifying spaced round to needs_oral_check when oral check is recorded post-round', async () => {
    const store = await createSabiPodStore(`child-post-oral-${Date.now()}`);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T10:05:00.000Z'));

    const kid = makeKid(0);
    const onProgressUpdated = vi.fn();
    const priorSpacedProgress: SkillProgress = {
      key: `${kid.id}::en-NG::lit.L0.01`,
      childId: kid.id,
      languageScope: 'en-NG',
      skillId: 'lit.L0.01',
      domain: 'literacy',
      tier: 0,
      status: 'practicing',
      attempts: 4,
      correctAttempts: 4,
      distinctPracticeDays: ['2026-12-10'],
      lastDemoSessionAt: '2026-12-10T10:00:00.000Z',
      oralAttemptRecorded: false,
      updatedAt: '2026-12-10T10:00:00.000Z',
    };

    render(
      <ChildSessionView
        child={kid}
        languageCode="en-NG"
        progress={[priorSpacedProgress]}
        demoSpacedMode={true}
        store={store}
        todayIso="2026-12-10"
        onProgressUpdated={onProgressUpdated}
        onSecondsTick={vi.fn()}
        onExitChild={vi.fn()}
      />,
    );

    // Complete all 4 constructive items BEFORE tapping OralEchoBar
    for (let step = 0; step < 4; step++) {
      fireEvent.click(screen.getByTestId('choice-correct'));
      if (step < 3) {
        fireEvent.click(screen.getByRole('button', { name: /Next/i }));
      }
    }

    expect(screen.getByTestId('round-complete-card')).toBeInTheDocument();
    expect(onProgressUpdated).toHaveBeenLastCalledWith(
      expect.objectContaining({
        skillId: 'lit.L0.01',
        status: 'practicing',
        oralAttemptRecorded: false,
        attempts: 8,
        correctAttempts: 8,
      }),
    );

    // Now follow the post-round instruction and complete oral check
    fireEvent.click(screen.getByTestId('oral-fallback-btn'));

    await waitFor(() => {
      expect(onProgressUpdated).toHaveBeenLastCalledWith(
        expect.objectContaining({
          skillId: 'lit.L0.01',
          status: 'needs_oral_check',
          oralAttemptRecorded: true,
          oralFallbackNoMic: true,
          attempts: 8,
          correctAttempts: 8,
        }),
      );
    });

    expect(screen.getByText(/Ready for Teacher Spot-Check/i)).toBeInTheDocument();
    const persisted = await store.getSkillProgress(`${kid.id}::en-NG::lit.L0.01`);
    expect(persisted?.status).toBe('needs_oral_check');
    expect(persisted?.oralAttemptRecorded).toBe(true);
    expect(persisted?.attempts).toBe(8);
  });

  it('supports Teacher PIN unlock on hard-locked ChildSessionView and ChildPodLogin lock alert', async () => {
    const store = await createSabiPodStore(`child-unlock-${Date.now()}`);
    const onSessionUnlock = vi.fn();

    render(
      <ChildSessionView
        child={makeKid(0, 3600)}
        languageCode="en-NG"
        progress={[]}
        demoSpacedMode={false}
        store={store}
        todayIso="2026-12-10"
        teacherPin="4821"
        onProgressUpdated={vi.fn()}
        onSecondsTick={vi.fn()}
        onExitChild={vi.fn()}
        onTeacherUnlockChild={onSessionUnlock}
      />,
    );

    const dialog = screen.getByTestId('hard-lock-overlay');
    fireEvent.click(within(dialog).getByRole('button', { name: /Teacher Unlock/i }));
    fireEvent.change(within(dialog).getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Unlock$/i }));
    expect(within(dialog).getByText(/Incorrect PIN/i)).toBeInTheDocument();
    expect(onSessionUnlock).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Teacher PIN/i), { target: { value: '4821' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Unlock$/i }));
    expect(onSessionUnlock).toHaveBeenCalledWith('CL1-0');

    // ChildPodLogin defaults teacherPin to '1234' when omitted
    const onPodUnlock = vi.fn();
    render(
      <ChildPodLogin
        childrenList={[makeKid(0, 0), makeKid(1, 3600)]}
        activePodId="POD-1"
        activeLanguage="en-NG"
        todayIso="2026-12-10"
        onSelectChild={vi.fn()}
        onChangePod={vi.fn()}
        onChangeLanguage={vi.fn()}
        onRequestTeacherMode={vi.fn()}
        onTeacherUnlockChild={onPodUnlock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Kid1/i }));
    const alert = screen.getByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: /Teacher Unlock/i }));
    fireEvent.change(within(alert).getByLabelText(/Teacher PIN/i), { target: { value: '9999' } });
    fireEvent.click(within(alert).getByRole('button', { name: /^Unlock$/i }));
    expect(within(alert).getByText(/Incorrect PIN/i)).toBeInTheDocument();
    expect(onPodUnlock).not.toHaveBeenCalled();

    fireEvent.change(within(alert).getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(within(alert).getByRole('button', { name: /^Unlock$/i }));
    expect(onPodUnlock).toHaveBeenCalledWith('CL1-1');
  });

  it('shuffles sound tiles so target words are never handed out in left-to-right order', () => {
    const tiles = ['p', 'i', 'n', 's', 't'];
    const target = ['p', 'i', 'n'];
    const shuffled = shuffleSoundTiles(tiles, target, 'en-NG::lit.L2.01::pin');

    expect(shuffled).toHaveLength(tiles.length);
    expect([...shuffled].sort()).toEqual([...tiles].sort());
    expect(shuffled.slice(0, target.length)).not.toEqual(target);
  });
});
