import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { playPromptAudio } from '../../audio/audioEngine';
import { getLanguagePack, type LanguagePack } from '../../data/languagePacks';
import {
  TEACHER_VOICE_LIMITS,
  type SomaLoopStore,
} from '../../storage/db';
import type { LanguageCode } from '../../types/domain';
import { downloadTextFile, readFileText } from '../../utils/browserFile';

export interface VoicePackStudioProps {
  activeLanguage: LanguageCode;
  store: SomaLoopStore;
}

interface VoicePromptSlot {
  promptKey: string;
  kind: 'single' | 'sentence';
  category: 'Welcome' | 'Literacy' | 'Numeracy';
  title: string;
  spokenText: string;
}

type PromptFilter = 'all' | 'unrecorded' | 'recorded' | 'literacy' | 'numeracy';

const WELCOME_PROMPTS: Record<LanguageCode, string> = {
  'en-NG': 'Choose your picture badge to start learning!',
  'yo-NG': 'Tẹ àwòrán ẹranko àti àwọ̀ rẹ láti bẹ̀rẹ̀!',
  'ha-NG': 'Danna hoton dabba da launin ka don farawa!',
  'rw-RW': 'Kanda ku nyamaswa yawe n ibara utangire kwiga!',
  'sw-KE': 'Gusa mnyama na rangi yako kuanza kujifunza!',
};

function extractVoicePromptSlots(pack: LanguagePack): VoicePromptSlot[] {
  const slots: VoicePromptSlot[] = [
    {
      promptKey: `${pack.code}::pod-welcome`,
      kind: 'single',
      category: 'Welcome',
      title: 'Child Pod Login Welcome',
      spokenText: WELCOME_PROMPTS[pack.code] ?? WELCOME_PROMPTS['en-NG'],
    },
  ];

  for (const skill of pack.literacySkills) {
    for (const item of skill.items) {
      slots.push({
        promptKey: item.audioPromptId,
        kind: 'single',
        category: 'Literacy',
        title: `${skill.title} (${item.id})`,
        spokenText: item.spokenText,
      });
      if (item.kind === 'micro_story') {
        item.sentences.forEach((sentence, idx) => {
          slots.push({
            promptKey: item.audioSentenceIds[idx],
            kind: 'sentence',
            category: 'Literacy',
            title: `${skill.title} (${item.id} · Sentence ${idx + 1})`,
            spokenText: sentence,
          });
        });
      }
    }
  }

  for (const skill of pack.numeracySkills) {
    for (const item of skill.items) {
      slots.push({
        promptKey: item.audioPromptId,
        kind: 'single',
        category: 'Numeracy',
        title: `${skill.title} (${item.id})`,
        spokenText: item.spokenText,
      });
      if (item.kind === 'visual_operation') {
        item.storySentences.forEach((sentence, idx) => {
          slots.push({
            promptKey: item.audioSentenceIds[idx],
            kind: 'sentence',
            category: 'Numeracy',
            title: `${skill.title} (${item.id} · Story Line ${idx + 1})`,
            spokenText: sentence,
          });
        });
      }
    }
  }

  return slots;
}

/**
 * Offline Teacher Voice Pack Studio:
 * - Lists every recordable phoneme/word ('single' <= 4s / 120 KB) and 3-sentence story slot ('sentence' <= 5s / 150 KB)
 * - Displays "🎙 Record Teacher Voice" on unrecorded prompts and "✓ Recorded" on saved clips
 * - Supports live recording with strict duration/byte caps, replay via playPromptAudio, and JSON export/import
 */
export function VoicePackStudio({ activeLanguage, store }: VoicePackStudioProps) {
  const pack = useMemo(() => getLanguagePack(activeLanguage), [activeLanguage]);
  const promptSlots = useMemo(() => extractVoicePromptSlots(pack), [pack]);

  const [recordedKeys, setRecordedKeys] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState<PromptFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [pasteJson, setPasteJson] = useState('');
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalizeRef = useRef<(() => Promise<void>) | null>(null);
  const startingRef = useRef(false);
  const unmountedRef = useRef(false);
  const recordingSessionIdRef = useRef(0);
  const activeLanguageRef = useRef<LanguageCode>(activeLanguage);
  activeLanguageRef.current = activeLanguage;

  const refreshRecordedKeys = useCallback(async () => {
    const targetLanguage = activeLanguage;
    try {
      const keys = await store.listTeacherVoiceKeys(targetLanguage);
      if (!unmountedRef.current && activeLanguageRef.current === targetLanguage) {
        setRecordedKeys(new Set(keys));
      }
    } catch {
      // Preserve current state if storage query fails
    }
  }, [store, activeLanguage]);

  const cleanupMediaResources = useCallback((expectedSessionId?: number) => {
    if (
      expectedSessionId !== undefined &&
      expectedSessionId !== recordingSessionIdRef.current
    ) {
      return;
    }
    if (autoStopTimerRef.current !== null) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (fallbackStopTimerRef.current !== null) {
      clearTimeout(fallbackStopTimerRef.current);
      fallbackStopTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    finalizeRef.current = null;
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      recordingSessionIdRef.current += 1;
      startingRef.current = false;
      const activeRecorder = mediaRecorderRef.current;
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        try {
          activeRecorder.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      cleanupMediaResources();
    };
  }, [cleanupMediaResources]);

  useEffect(() => {
    recordingSessionIdRef.current += 1;
    startingRef.current = false;
    const activeRecorder = mediaRecorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch {
        // Ignore stop errors on language change
      }
    }
    cleanupMediaResources();
    setRecordingKey(null);
    setRecordedKeys(new Set());
    setNotice(null);
    void refreshRecordedKeys();
  }, [activeLanguage, refreshRecordedKeys, cleanupMediaResources]);

  const stopActiveRecording = useCallback(() => {
    const sessionId = recordingSessionIdRef.current;
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupMediaResources(sessionId);
      if (!unmountedRef.current) {
        setRecordingKey(null);
      }
      return;
    }
    try {
      recorder.stop();
      if (finalizeRef.current && fallbackStopTimerRef.current === null) {
        const finalize = finalizeRef.current;
        fallbackStopTimerRef.current = setTimeout(() => {
          void finalize();
        }, 750);
      }
    } catch {
      if (finalizeRef.current) {
        void finalizeRef.current();
      } else {
        cleanupMediaResources(sessionId);
        if (!unmountedRef.current) {
          setRecordingKey(null);
          setNotice({
            kind: 'error',
            text: 'Could not stop microphone recording cleanly.',
          });
        }
      }
    }
  }, [cleanupMediaResources]);

  const startRecording = async (slot: VoicePromptSlot) => {
    if (startingRef.current || recordingKey !== null) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setNotice({
        kind: 'error',
        text: 'Microphone recording is unavailable on this device. Import a Voice Pack JSON or use built-in offline speech.',
      });
      return;
    }

    const sessionId = ++recordingSessionIdRef.current;
    const sessionLanguage = activeLanguage;
    startingRef.current = true;
    setNotice(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (
        unmountedRef.current ||
        sessionId !== recordingSessionIdRef.current ||
        activeLanguageRef.current !== sessionLanguage
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const limits = TEACHER_VOICE_LIMITS[slot.kind];
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
          : undefined;

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      const chunks: Blob[] = [];
      const startedAtMs = Date.now();
      let settled = false;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      const finalizeRecording = async () => {
        if (settled) return;
        settled = true;

        if (
          unmountedRef.current ||
          sessionId !== recordingSessionIdRef.current ||
          activeLanguageRef.current !== sessionLanguage
        ) {
          // Ensure this aborted session's own stream tracks are stopped without touching shared refs.
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        cleanupMediaResources(sessionId);
        setRecordingKey(null);

        const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        // Cap elapsed within limit by stopping slightly ahead of maxDurationMs so JS timer jitter never falsely rejects an auto-stopped clip.
        const durationMs = Math.min(
          limits.maxDurationMs,
          Math.max(1, Date.now() - startedAtMs),
        );

        if (blob.size === 0) {
          setNotice({
            kind: 'error',
            text: 'No audio captured. Hold closer to the microphone and try again.',
          });
          return;
        }
        if (blob.size > limits.maxBytes) {
          setNotice({
            kind: 'error',
            text: `Clip exceeded ${limits.maxBytesLabel} (${Math.ceil(blob.size / 1024)} KB). Please record a shorter clip.`,
          });
          return;
        }

        try {
          await store.saveTeacherVoiceBlob({
            promptKey: slot.promptKey,
            languageCode: sessionLanguage,
            kind: slot.kind,
            durationMs,
            blob,
            updatedAt: new Date().toISOString(),
          });
          await refreshRecordedKeys();
          if (
            !unmountedRef.current &&
            activeLanguageRef.current === sessionLanguage
          ) {
            setNotice({
              kind: 'success',
              text: `✓ Saved teacher voice for "${slot.spokenText}".`,
            });
          }
        } catch (err) {
          if (
            !unmountedRef.current &&
            activeLanguageRef.current === sessionLanguage
          ) {
            setNotice({
              kind: 'error',
              text: err instanceof Error ? err.message : 'Failed saving voice clip.',
            });
          }
        }
      };

      recorder.onstop = () => {
        void finalizeRecording();
      };

      finalizeRef.current = finalizeRecording;
      mediaRecorderRef.current = recorder;
      setRecordingKey(slot.promptKey);
      recorder.start();

      autoStopTimerRef.current = setTimeout(() => {
        if (recordingSessionIdRef.current === sessionId) {
          stopActiveRecording();
        }
      }, limits.maxDurationMs - 100);
    } catch {
      if (recordingSessionIdRef.current === sessionId) {
        cleanupMediaResources(sessionId);
        if (!unmountedRef.current) {
          setRecordingKey(null);
          setNotice({
            kind: 'error',
            text: 'Microphone access denied or unavailable. Check browser permissions or import a Voice Pack JSON.',
          });
        }
      }
    } finally {
      if (recordingSessionIdRef.current === sessionId) {
        startingRef.current = false;
      }
    }
  };

  const handlePlay = async (slot: VoicePromptSlot) => {
    await playPromptAudio({
      promptKey: slot.promptKey,
      spokenText: slot.spokenText,
      languageCode: activeLanguage,
      store,
    });
  };

  const handleExportPack = async () => {
    try {
      const json = await store.exportTeacherVoicePack(activeLanguage);
      downloadTextFile(
        json,
        `somaloop-voicepack-${activeLanguage}.json`,
        'application/json',
      );
      setNotice({
        kind: 'success',
        text: `✓ Exported ${recordedCount} teacher voice clip(s) for ${pack.name}.`,
      });
    } catch {
      setNotice({
        kind: 'error',
        text: 'Could not export teacher voice pack.',
      });
    }
  };

  const handleImportJson = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setNotice({
        kind: 'error',
        text: 'Paste or select a Voice Pack JSON file before importing.',
      });
      return;
    }
    try {
      const { importedCount } = await store.importTeacherVoicePack(trimmed);
      await refreshRecordedKeys();
      if (!unmountedRef.current) {
        setPasteJson('');
        setNotice({
          kind: 'success',
          text: `✓ Imported ${importedCount} teacher voice clip(s).`,
        });
      }
    } catch (err) {
      if (!unmountedRef.current) {
        setNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Invalid teacher voice pack JSON.',
        });
      }
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await readFileText(file);
      await handleImportJson(text);
    } catch {
      setNotice({
        kind: 'error',
        text: 'Could not read selected Voice Pack JSON file.',
      });
    }
  };

  const recordedCount = promptSlots.filter((s) => recordedKeys.has(s.promptKey)).length;
  const unrecordedCount = promptSlots.length - recordedCount;

  const filteredSlots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promptSlots.filter((slot) => {
      const isRecorded = recordedKeys.has(slot.promptKey);
      if (filter === 'unrecorded' && isRecorded) return false;
      if (filter === 'recorded' && !isRecorded) return false;
      if (filter === 'literacy' && slot.category !== 'Literacy') return false;
      if (filter === 'numeracy' && slot.category !== 'Numeracy') return false;
      if (!q) return true;
      return (
        slot.spokenText.toLowerCase().includes(q) ||
        slot.title.toLowerCase().includes(q) ||
        slot.promptKey.toLowerCase().includes(q)
      );
    });
  }, [promptSlots, recordedKeys, filter, searchQuery]);

  return (
    <section className="teacher-section" aria-label="Teacher Voice Pack Studio">
      <div className="card teacher-section-header">
        <div>
          <h2 className="teacher-section-title">
            🎙️ Voice Studio — {pack.name}
          </h2>
          <p className="teacher-section-subtitle">
            Record warm local teacher audio offline ({recordedCount}/{promptSlots.length} recorded).
            Single prompts cap at 4s / 120 KB; story sentences cap at 5s / 150 KB.
          </p>
        </div>

        <button type="button" className="btn-primary" onClick={() => void handleExportPack()}>
          ⬇ Export Voice Pack (.json)
        </button>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`status-pill ${
            notice.kind === 'error' ? 'status-pill--danger' : 'status-pill--success'
          }`}
        >
          {notice.text}
        </div>
      )}

      <article className="card voice-bundle-card">
        <h3 className="qrsync-card__title">Offline Voice Pack Import / Share</h3>
        <div className="voice-import-grid">
          <div className="qrsync-file-box">
            <label htmlFor="voice-pack-file" className="teacher-field__label">
              Import Voice Pack JSON File
            </label>
            <input
              id="voice-pack-file"
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
            />
          </div>

          <label className="teacher-field" htmlFor="voice-pack-paste">
            <span className="teacher-field__label">Paste Voice Pack JSON</span>
            <textarea
              id="voice-pack-paste"
              rows={2}
              className="teacher-textarea"
              placeholder='{"format":"somaloop-voicepack:v1",...}'
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
            />
          </label>
        </div>

        <div className="teacher-reminder-actions">
          <button type="button" onClick={() => void handleImportJson(pasteJson)}>
            Import Voice Pack
          </button>
        </div>
      </article>

      <article className="card voice-list-card">
        <div className="voice-filter-bar">
          <div className="teacher-domain-toggle" role="group" aria-label="Prompt Filter">
            {(
              [
                { id: 'all', label: `All (${promptSlots.length})` },
                { id: 'unrecorded', label: `Needs Voice (${unrecordedCount})` },
                { id: 'recorded', label: `Saved (${recordedCount})` },
                { id: 'literacy', label: 'Literacy' },
                { id: 'numeracy', label: 'Numeracy' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                className={filter === opt.id ? 'btn-primary' : ''}
                onClick={() => setFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="voice-search-label">
            <span className="sr-only">Filter prompts</span>
            <input
              type="search"
              className="teacher-input"
              placeholder="Search prompts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="voice-prompt-list">
          {filteredSlots.map((slot) => {
            const isRecorded = recordedKeys.has(slot.promptKey);
            const isRecordingThis = recordingKey === slot.promptKey;
            const limits = TEACHER_VOICE_LIMITS[slot.kind];
            return (
              <div key={slot.promptKey} className="voice-prompt-row">
                <div className="voice-prompt-row__info">
                  <div className="voice-prompt-row__badges">
                    {isRecorded ? (
                      <span className="status-pill status-pill--success">✓ Recorded</span>
                    ) : (
                      <span className="status-pill status-pill--warning">
                        🎙 Record Teacher Voice
                      </span>
                    )}
                    <span className="voice-prompt-meta">
                      {slot.kind === 'single' ? 'Single' : 'Sentence'} · max{' '}
                      {limits.maxDurationMs / 1000}s / {limits.maxBytesLabel}
                    </span>
                  </div>
                  <div className="voice-prompt-row__spoken">{slot.spokenText}</div>
                  <div className="voice-prompt-meta">
                    {slot.title} · <code>{slot.promptKey}</code>
                  </div>
                </div>

                <div className="voice-prompt-row__actions">
                  {isRecordingThis ? (
                    <button
                      type="button"
                      className="btn-ochre"
                      onClick={stopActiveRecording}
                    >
                      ⏹ Stop Recording
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={recordingKey !== null}
                      onClick={() => void startRecording(slot)}
                    >
                      🎙 Record
                    </button>
                  )}
                  <button type="button" onClick={() => void handlePlay(slot)}>
                    🔊 Play
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </article>
    </section>
  );
}
