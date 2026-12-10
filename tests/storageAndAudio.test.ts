import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSomaLoopStore } from '../src/storage/db';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import {
  analyzeVoiceActivityMs,
  createRamOnlyChildRecorder,
  meetsOralVadThreshold,
  playPromptAudio,
} from '../src/audio/audioEngine';
import { DEFAULT_TEACHER_PIN } from '../src/types/domain';

describe('offline IndexedDB store and RAM-only audio engine', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalMediaDevices) {
      Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    } else {
      delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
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

  it('persists children, skillProgress, assessments, and enforces teacher voice size caps', async () => {
    const store = await createSomaLoopStore(`test-db-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    expect(seed.children).toHaveLength(12);
    for (const c of seed.children) await store.saveChild(c);
    await store.bulkPutSkillProgress(seed.progress);
    for (const a of seed.assessments) await store.saveAssessment(a);

    expect(await store.listChildren()).toHaveLength(12);
    expect((await store.listSkillProgress()).length).toBeGreaterThan(0);

    const oversized = new Blob([new Uint8Array(121 * 1024)], { type: 'audio/webm' });
    await expect(
      store.saveTeacherVoiceBlob({
        promptKey: 'en-NG::lit.L0.01',
        languageCode: 'en-NG',
        kind: 'single',
        durationMs: 2000,
        blob: oversized,
        updatedAt: '2026-12-10T10:00:00Z',
      }),
    ).rejects.toThrow(/120 KB/i);

    const validClip = new Blob([new Uint8Array(2048)], { type: 'audio/webm' });
    await store.saveTeacherVoiceBlob({
      promptKey: 'en-NG::lit.L0.01',
      languageCode: 'en-NG',
      kind: 'single',
      durationMs: 1800,
      blob: validClip,
      updatedAt: '2026-12-10T10:00:00Z',
    });
    const exported = await store.exportTeacherVoicePack('en-NG');
    expect(exported).toContain('en-NG::lit.L0.01');
  });

  it('detects spoken voice activity >=350ms and rejects silence without crashing when TTS/mic unavailable', async () => {
    const sampleRate = 8000;
    const silence = new Float32Array(sampleRate); // 1s silence
    expect(meetsOralVadThreshold(analyzeVoiceActivityMs(silence, sampleRate))).toBe(false);

    const speech = new Float32Array(sampleRate);
    for (let i = 0; i < 4000; i++) speech[i] = Math.sin(i * 0.2) * 0.25; // 500ms active speech
    expect(meetsOralVadThreshold(analyzeVoiceActivityMs(speech, sampleRate))).toBe(true);

    const store = await createSomaLoopStore(`test-audio-${Date.now()}`);
    const source = await playPromptAudio({
      promptKey: 'sw-KE::missing',
      spokenText: 'ba',
      languageCode: 'sw-KE',
      store,
    });
    expect(['speech_synthesis', 'chime_fallback']).toContain(source);
  });

  it('enforces sentence size cap (150 KB), duration caps, and supports voice pack import round-trip', async () => {
    const store = await createSomaLoopStore(`test-voicepack-${Date.now()}`);

    const oversizedSentence = new Blob([new Uint8Array(151 * 1024)], { type: 'audio/webm' });
    await expect(
      store.saveTeacherVoiceBlob({
        promptKey: 'en-NG::lit.L3.01::s1',
        languageCode: 'en-NG',
        kind: 'sentence',
        durationMs: 3000,
        blob: oversizedSentence,
        updatedAt: '2026-12-10T10:00:00Z',
      }),
    ).rejects.toThrow(/150 KB/i);

    const smallBlob = new Blob([new Uint8Array(512)], { type: 'audio/webm' });
    await expect(
      store.saveTeacherVoiceBlob({
        promptKey: 'en-NG::lit.L0.02::i1',
        languageCode: 'en-NG',
        kind: 'single',
        durationMs: 4200,
        blob: smallBlob,
        updatedAt: '2026-12-10T10:00:00Z',
      }),
    ).rejects.toThrow(/4000/i);

    await expect(
      store.saveTeacherVoiceBlob({
        promptKey: 'en-NG::lit.L3.01::s2',
        languageCode: 'en-NG',
        kind: 'sentence',
        durationMs: 5200,
        blob: smallBlob,
        updatedAt: '2026-12-10T10:00:00Z',
      }),
    ).rejects.toThrow(/5000/i);

    const payloadBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    await store.saveTeacherVoiceBlob({
      promptKey: 'yo-NG::lit.L0.01::i1',
      languageCode: 'yo-NG',
      kind: 'single',
      durationMs: 1200,
      blob: new Blob([payloadBytes], { type: 'audio/webm' }),
      updatedAt: '2026-12-10T10:00:00Z',
    });

    expect(await store.listTeacherVoiceKeys('yo-NG')).toEqual(['yo-NG::lit.L0.01::i1']);
    const exportedJson = await store.exportTeacherVoicePack('yo-NG');

    const targetStore = await createSomaLoopStore(`test-voicepack-import-${Date.now()}`);
    const importResult = await targetStore.importTeacherVoicePack(exportedJson);
    expect(importResult).toEqual({ importedCount: 1 });

    const importedClip = await targetStore.getTeacherVoiceBlob('yo-NG::lit.L0.01::i1');
    expect(importedClip).toBeDefined();
    expect(importedClip?.languageCode).toBe('yo-NG');
    expect(importedClip?.blob.size).toBe(payloadBytes.length);

    await expect(
      targetStore.importTeacherVoicePack(JSON.stringify({ format: 'wrong:v0', clips: [] })),
    ).rejects.toThrow();
  });

  it('provides default settings, single-item CRUD, and clearAllData without creating a child audio store', async () => {
    const dbName = `test-settings-${Date.now()}`;
    const store = await createSomaLoopStore(dbName);

    const defaults = await store.getSettings();
    expect(defaults).toEqual({
      teacherPin: DEFAULT_TEACHER_PIN,
      pinCustomized: false,
      demoSpacedMode: false,
      activeLanguage: 'en-NG',
      activePodId: 'POD-1',
    });

    await store.saveSettings({
      ...defaults,
      teacherPin: '4821',
      pinCustomized: true,
      demoSpacedMode: true,
    });
    expect((await store.getSettings()).teacherPin).toBe('4821');

    const seed = buildSampleNigerianClassroom('2026-12-10');
    await store.saveChild(seed.children[0]);
    await store.putSkillProgress(seed.progress[0]);
    await store.saveAssessment(seed.assessments[0]);

    expect(await store.getSkillProgress(seed.progress[0].key)).toEqual(seed.progress[0]);
    expect(await store.listAssessments()).toHaveLength(1);

    await store.deleteChild(seed.children[0].id);
    expect(await store.listChildren()).toHaveLength(0);
    expect(await store.listSkillProgress()).toHaveLength(0);
    expect(await store.listAssessments()).toHaveLength(0);

    await store.saveChild(seed.children[1]);
    await store.clearAllData();
    expect(await store.listChildren()).toHaveLength(0);
    expect(await store.listSkillProgress()).toHaveLength(0);
    expect(await store.listAssessments()).toHaveLength(0);
    expect((await store.getSettings()).teacherPin).toBe(DEFAULT_TEACHER_PIN);
  });

  it('builds a realistic 12-child Nigerian sample classroom across POD-1 and POD-2 with gains and spot-checks', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');

    expect(seed.children.map((c) => c.id)).toEqual([
      'CL1-01', 'CL1-02', 'CL1-03', 'CL1-04', 'CL1-05', 'CL1-06',
      'CL1-07', 'CL1-08', 'CL1-09', 'CL1-10', 'CL1-11', 'CL1-12',
    ]);
    expect(seed.children.filter((c) => c.podId === 'POD-1')).toHaveLength(6);
    expect(seed.children.filter((c) => c.podId === 'POD-2')).toHaveLength(6);

    const distinctBadges = new Set(seed.children.map((c) => `${c.badgeAnimal}:${c.badgeColor}`));
    expect(distinctBadges.size).toBe(12);

    const needsOralCheck = seed.progress.filter((p) => p.status === 'needs_oral_check');
    expect(needsOralCheck.length).toBeGreaterThanOrEqual(3);

    const baselines = seed.assessments.filter((a) => a.snapshot === 'baseline');
    const midlines = seed.assessments.filter((a) => a.snapshot === 'midline');
    expect(baselines).toHaveLength(12);
    expect(midlines).toHaveLength(12);

    for (const baseline of baselines) {
      const midline = midlines.find((m) => m.childId === baseline.childId);
      expect(midline).toBeDefined();
      expect(midline!.literacy.clpm).toBeGreaterThan(baseline.literacy.clpm);
      expect(midline!.numeracy.operationsCorrect).toBeGreaterThanOrEqual(
        baseline.numeracy.operationsCorrect,
      );
    }
  });

  it('keeps child audio strictly in RAM and handles missing mediaDevices safely', async () => {
    const recorderNoMic = createRamOnlyChildRecorder();
    expect(recorderNoMic.isSupported).toBe(false);
    await expect(recorderNoMic.start()).rejects.toThrow();
    expect(await recorderNoMic.playLastEcho()).toBe(false);
    recorderNoMic.dispose();

    const revokeSpy = vi.fn();
    let urlSeq = 0;
    const createSpy = vi.fn(() => `blob:ram-${++urlSeq}`);
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeSpy });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createSpy });

    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    class MockMediaRecorder {
      static isTypeSupported = () => true;
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      state: 'inactive' | 'recording' = 'inactive';
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(64)], { type: 'audio/webm' }),
        });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);

    const recorder = createRamOnlyChildRecorder();
    expect(recorder.isSupported).toBe(true);

    await recorder.start();
    const firstStop = await recorder.stop();
    expect(firstStop.hasEcho).toBe(true);

    // Starting a new recording revokes the prior transient ObjectURL
    await recorder.start();
    expect(revokeSpy).toHaveBeenCalledWith('blob:ram-1');

    await recorder.stop();
    recorder.dispose();
    expect(revokeSpy).toHaveBeenCalledWith('blob:ram-2');
    expect(trackStop).toHaveBeenCalledTimes(2);
  });

  it('routes playPromptAudio through teacher_blob and speech_synthesis cascades and enforces privacy-by-design stores', async () => {
    const dbName = `test-cascade-${Date.now()}`;
    const store = await createSomaLoopStore(dbName);

    // Verify exact 5 IndexedDB object stores (no child audio store)
    const rawDb = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const storeNames = Array.from(rawDb.objectStoreNames).sort();
    rawDb.close();
    expect(storeNames).toEqual([
      'assessments',
      'children',
      'settings',
      'skillProgress',
      'teacherVoiceBlobs',
    ]);

    // Tier 1: teacher_blob
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:teacher-1'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeSpy,
    });

    const listeners: Record<string, () => void> = {};
    vi.stubGlobal(
      'Audio',
      class {
        addEventListener(event: string, cb: () => void) {
          listeners[event] = cb;
        }
        play() {
          return Promise.resolve();
        }
      },
    );

    await store.saveTeacherVoiceBlob({
      promptKey: 'en-NG::lit.L0.01::i1',
      languageCode: 'en-NG',
      kind: 'single',
      durationMs: 900,
      blob: new Blob([new Uint8Array(128)], { type: 'audio/webm' }),
      updatedAt: '2026-12-10T10:00:00Z',
    });

    const tier1 = await playPromptAudio({
      promptKey: 'en-NG::lit.L0.01::i1',
      spokenText: 'ssss',
      languageCode: 'en-NG',
      store,
    });
    expect(tier1).toBe('teacher_blob');
    listeners.ended?.();
    expect(revokeSpy).toHaveBeenCalledWith('blob:teacher-1');

    // Tier 2: speech_synthesis
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = '';
        rate = 1;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: speakMock, cancel: cancelMock },
    });

    const tier2 = await playPromptAudio({
      promptKey: 'en-NG::missing-clip',
      spokenText: 'ah',
      languageCode: 'en-NG',
      store,
    });
    expect(tier2).toBe('speech_synthesis');
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(speakMock).toHaveBeenCalledTimes(1);

    delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
  });

  it('cleans up mic tracks when MediaRecorder.start() fails and when stop() stalls or throws', async () => {
    const trackStopA = vi.fn();
    const trackStopB = vi.fn();
    const trackStopC = vi.fn();
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce({ getTracks: () => [{ stop: trackStopA }] })
      .mockResolvedValueOnce({ getTracks: () => [{ stop: trackStopB }] })
      .mockResolvedValueOnce({ getTracks: () => [{ stop: trackStopC }] });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    // Case (a): MediaRecorder.start() throws -> acquired track is stopped immediately
    class ThrowingStartRecorder {
      static isTypeSupported = () => true;
      state: 'inactive' | 'recording' = 'inactive';
      start() {
        throw new Error('Hardware start failure');
      }
      stop() {}
    }
    vi.stubGlobal('MediaRecorder', ThrowingStartRecorder);

    const recorderA = createRamOnlyChildRecorder();
    await expect(recorderA.start()).rejects.toThrow('Hardware start failure');
    expect(trackStopA).toHaveBeenCalledTimes(1);

    // Case (b1): recorder.stop() throws -> stop() still resolves and cleans up track
    class ThrowingStopRecorder {
      static isTypeSupported = () => true;
      state: 'inactive' | 'recording' = 'inactive';
      start() {
        this.state = 'recording';
      }
      stop() {
        throw new Error('InvalidStateError');
      }
    }
    vi.stubGlobal('MediaRecorder', ThrowingStopRecorder);

    const recorderB = createRamOnlyChildRecorder();
    await recorderB.start();
    const resB = await recorderB.stop();
    expect(resB.activeMs).toBe(0);
    expect(trackStopB).toHaveBeenCalledTimes(1);

    // Case (b2): onstop never fires -> fallback timer resolves stop() and cleans up track
    vi.useFakeTimers();
    try {
      class StallingStopRecorder {
        static isTypeSupported = () => true;
        state: 'inactive' | 'recording' = 'inactive';
        onstop: (() => void) | null = null;
        start() {
          this.state = 'recording';
        }
        stop() {
          // Intentionally never invokes onstop
        }
      }
      vi.stubGlobal('MediaRecorder', StallingStopRecorder);

      const recorderC = createRamOnlyChildRecorder();
      await recorderC.start();
      const stopPromise = recorderC.stop();
      await vi.advanceTimersByTimeAsync(800);
      const resC = await stopPromise;
      expect(resC.activeMs).toBe(0);
      expect(trackStopC).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('resumes suspended AudioContext, falls back to chime on zero speech voices, and stops superseded getUserMedia tracks', async () => {
    const store = await createSomaLoopStore(`test-audio-guards-${Date.now()}`);

    // Zero-voice Web Speech synthesis falls back to chime_fallback without calling speak()
    const speakMock = vi.fn();
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = '';
        rate = 1;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: speakMock, cancel: vi.fn(), getVoices: () => [] },
    });

    const fallbackSource = await playPromptAudio({
      promptKey: 'en-NG::missing',
      spokenText: 'ba',
      languageCode: 'en-NG',
      store,
    });
    expect(fallbackSource).toBe('chime_fallback');
    expect(speakMock).not.toHaveBeenCalled();
    delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;

    // Suspended AudioContext is resumed during start()
    const resumeMock = vi.fn().mockResolvedValue(undefined);
    const closeMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'suspended';
        sampleRate = 16000;
        destination = {};
        resume = resumeMock;
        close = closeMock;
        createMediaStreamSource() {
          return { connect: vi.fn(), disconnect: vi.fn() };
        }
        createScriptProcessor() {
          return { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
        }
      },
    );

    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state: 'inactive' | 'recording' = 'inactive';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);

    let resolveFirst!: (s: MediaStream) => void;
    let resolveSecond!: (s: MediaStream) => void;
    let resolveThird!: (s: MediaStream) => void;
    const stopFirst = vi.fn();
    const stopSecond = vi.fn();
    const stopThird = vi.fn();

    const getUserMedia = vi
      .fn()
      .mockImplementationOnce(() => new Promise<MediaStream>((r) => { resolveFirst = r; }))
      .mockImplementationOnce(() => new Promise<MediaStream>((r) => { resolveSecond = r; }))
      .mockImplementationOnce(() => new Promise<MediaStream>((r) => { resolveThird = r; }));

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const recorder = createRamOnlyChildRecorder();
    const p1 = recorder.start();
    const p2 = recorder.start();

    resolveFirst({ getTracks: () => [{ stop: stopFirst }] } as unknown as MediaStream);
    await p1;
    expect(stopFirst).toHaveBeenCalledTimes(1);
    expect(resumeMock).not.toHaveBeenCalled();

    resolveSecond({ getTracks: () => [{ stop: stopSecond }] } as unknown as MediaStream);
    await p2;
    expect(resumeMock).toHaveBeenCalledTimes(1);
    await recorder.stop();
    expect(stopSecond).toHaveBeenCalledTimes(1);

    // Pending start() superseded by dispose() stops late stream cleanly
    const p3 = recorder.start();
    recorder.dispose();
    resolveThird({ getTracks: () => [{ stop: stopThird }] } as unknown as MediaStream);
    await p3;
    expect(stopThird).toHaveBeenCalledTimes(1);
  });
});
