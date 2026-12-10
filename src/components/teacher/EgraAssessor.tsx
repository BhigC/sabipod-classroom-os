import { useEffect, useMemo, useState } from 'react';
import { getLanguagePack } from '../../data/languagePacks';
import {
  EGMA_NUMBER_ID_MAX,
  EGMA_OPERATIONS_MAX,
  EGMA_QUANTITY_MAX,
  EGRA_LETTER_MAX,
  EGRA_MAX_SEC,
  EGRA_MIN_SEC,
  EGRA_WORD_MAX,
  computeCohortMasteryGain,
  exportAssessmentsCsv,
  scoreEgraLiteracy,
  scoreEgmaNumeracy,
  shouldTriggerEarlyStop,
} from '../../engines/egraEngine';
import type {
  AssessmentRecord,
  ChildProfile,
  LanguageCode,
} from '../../types/domain';
import { downloadTextFile } from '../../utils/browserFile';

export interface EgraAssessorProps {
  childrenList: ChildProfile[];
  assessments: AssessmentRecord[];
  activeLanguage: LanguageCode;
  onSaveAssessment: (record: AssessmentRecord) => void;
}

type SnapshotKind = AssessmentRecord['snapshot'];

interface SubtaskTimerState {
  running: boolean;
  remainingSec: number;
  elapsedSec: number;
}

const INITIAL_TIMER_STATE: SubtaskTimerState = {
  running: false,
  remainingSec: EGRA_MAX_SEC,
  elapsedSec: EGRA_MAX_SEC,
};

function createTrueMask(length: number): boolean[] {
  return Array.from({ length }, () => true);
}

function createFalseMask(length: number): boolean[] {
  return Array.from({ length }, () => false);
}

function formatSignedPp(pp: number): string {
  return `${pp >= 0 ? '+' : ''}${pp} pp`;
}

function clampSeconds(raw: number): number {
  if (!Number.isFinite(raw)) return EGRA_MAX_SEC;
  return Math.min(EGRA_MAX_SEC, Math.max(EGRA_MIN_SEC, Math.round(raw)));
}

function resolveClampedInputSeconds(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return EGRA_MIN_SEC;
  return clampSeconds(Number(trimmed));
}

/**
 * 1-Minute Oral EGRA & EGMA Classroom Assessor:
 * - Top Cohort Progress Card comparing Baseline -> Latest vs +50 pp Moonshot Target + CSV export
 * - 60s countdown timers for Letter-Sounds (20) and Familiar Words (10)
 * - Tap-to-mark-missed grids with automatic 5-consecutive-miss Early-Stop Rule banner
 * - Tablet-sharing "Child Stimulus View" flip mode + 3 comprehension checks + EGMA numeracy
 */
export function EgraAssessor({
  childrenList,
  assessments,
  activeLanguage,
  onSaveAssessment,
}: EgraAssessorProps) {
  const pack = useMemo(() => getLanguagePack(activeLanguage), [activeLanguage]);

  const [selectedChildId, setSelectedChildId] = useState<string>(
    () => childrenList[0]?.id ?? '',
  );
  const [snapshot, setSnapshot] = useState<SnapshotKind>('endline');
  const [stimulusView, setStimulusView] = useState(false);

  const [letterMarks, setLetterMarks] = useState<boolean[]>(() =>
    createTrueMask(EGRA_LETTER_MAX),
  );
  const [wordMarks, setWordMarks] = useState<boolean[]>(() =>
    createTrueMask(EGRA_WORD_MAX),
  );
  const [compMarks, setCompMarks] = useState<boolean[]>(() => createFalseMask(3));
  const [numberMarks, setNumberMarks] = useState<boolean[]>(() =>
    createTrueMask(EGMA_NUMBER_ID_MAX),
  );
  const [quantityMarks, setQuantityMarks] = useState<boolean[]>(() =>
    createTrueMask(EGMA_QUANTITY_MAX),
  );
  const [operationMarks, setOperationMarks] = useState<boolean[]>(() =>
    createTrueMask(EGMA_OPERATIONS_MAX),
  );

  const [letterTimer, setLetterTimer] = useState<SubtaskTimerState>(INITIAL_TIMER_STATE);
  const [wordTimer, setWordTimer] = useState<SubtaskTimerState>(INITIAL_TIMER_STATE);
  const [letterElapsedInput, setLetterElapsedInput] = useState<string>(
    String(EGRA_MAX_SEC),
  );
  const [wordElapsedInput, setWordElapsedInput] = useState<string>(
    String(EGRA_MAX_SEC),
  );

  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (childrenList.length === 0) {
      setSelectedChildId('');
      return;
    }
    if (!childrenList.some((c) => c.id === selectedChildId)) {
      setSelectedChildId(childrenList[0].id);
    }
  }, [childrenList, selectedChildId]);

  const resetAllMarksAndTimers = () => {
    setLetterMarks(createTrueMask(pack.egraGrid.letterSounds.length));
    setWordMarks(createTrueMask(pack.egraGrid.familiarWords.length));
    setCompMarks(createFalseMask(pack.egraGrid.comprehensionQuestions.length));
    setNumberMarks(createTrueMask(pack.egmaGrid.numbers.length));
    setQuantityMarks(createTrueMask(pack.egmaGrid.quantityPairs.length));
    setOperationMarks(createTrueMask(pack.egmaGrid.operations.length));
    setLetterTimer(INITIAL_TIMER_STATE);
    setWordTimer(INITIAL_TIMER_STATE);
    setLetterElapsedInput(String(EGRA_MAX_SEC));
    setWordElapsedInput(String(EGRA_MAX_SEC));
  };

  useEffect(() => {
    resetAllMarksAndTimers();
    setSaveNotice(null);
  }, [activeLanguage, selectedChildId]);

  useEffect(() => {
    setSaveNotice(null);
  }, [snapshot]);

  useEffect(() => {
    setLetterElapsedInput(String(letterTimer.elapsedSec));
  }, [letterTimer.elapsedSec]);

  useEffect(() => {
    setWordElapsedInput(String(wordTimer.elapsedSec));
  }, [wordTimer.elapsedSec]);

  useEffect(() => {
    if (!letterTimer.running) return;
    const id = setInterval(() => {
      setLetterTimer((prev) => {
        if (!prev.running) return prev;
        const nextRemaining = Math.max(0, prev.remainingSec - 1);
        return {
          running: nextRemaining > 0,
          remainingSec: nextRemaining,
          elapsedSec: Math.max(EGRA_MIN_SEC, EGRA_MAX_SEC - nextRemaining),
        };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [letterTimer.running]);

  useEffect(() => {
    if (!wordTimer.running) return;
    const id = setInterval(() => {
      setWordTimer((prev) => {
        if (!prev.running) return prev;
        const nextRemaining = Math.max(0, prev.remainingSec - 1);
        return {
          running: nextRemaining > 0,
          remainingSec: nextRemaining,
          elapsedSec: Math.max(EGRA_MIN_SEC, EGRA_MAX_SEC - nextRemaining),
        };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [wordTimer.running]);

  const cohort = useMemo(
    () => computeCohortMasteryGain(assessments),
    [assessments],
  );

  const letterCorrect = letterMarks.filter(Boolean).length;
  const wordCorrect = wordMarks.filter(Boolean).length;
  const comprehensionCorrect = compMarks.filter(Boolean).length;
  const numberIdCorrect = numberMarks.filter(Boolean).length;
  const quantityCorrect = quantityMarks.filter(Boolean).length;
  const operationsCorrect = operationMarks.filter(Boolean).length;

  const effectiveLetterElapsedSec = resolveClampedInputSeconds(letterElapsedInput);
  const effectiveWordElapsedSec = resolveClampedInputSeconds(wordElapsedInput);

  const literacyPreview = useMemo(
    () =>
      scoreEgraLiteracy({
        letterCorrect,
        letterElapsedSec: effectiveLetterElapsedSec,
        wordCorrect,
        wordElapsedSec: effectiveWordElapsedSec,
        comprehensionCorrect,
      }),
    [
      letterCorrect,
      effectiveLetterElapsedSec,
      wordCorrect,
      effectiveWordElapsedSec,
      comprehensionCorrect,
    ],
  );

  const numeracyPreview = useMemo(
    () =>
      scoreEgmaNumeracy({
        numberIdCorrect,
        quantityCorrect,
        operationsCorrect,
      }),
    [numberIdCorrect, quantityCorrect, operationsCorrect],
  );

  const letterEarlyStop = shouldTriggerEarlyStop(letterMarks);
  const wordEarlyStop = shouldTriggerEarlyStop(wordMarks);

  const toggleMaskIndex = (
    setter: React.Dispatch<React.SetStateAction<boolean[]>>,
    index: number,
  ) => {
    setter((prev) => prev.map((val, idx) => (idx === index ? !val : val)));
  };

  const handleExportCsv = () => {
    const csv = exportAssessmentsCsv(assessments);
    downloadTextFile(
      csv,
      'somaloop-assessments-anonymized.csv',
      'text/csv;charset=utf-8',
    );
  };

  const handleSave = () => {
    if (!selectedChildId) return;
    setLetterElapsedInput(String(literacyPreview.letterElapsedSec));
    setWordElapsedInput(String(literacyPreview.wordElapsedSec));
    setLetterTimer((prev) => ({
      ...prev,
      elapsedSec: literacyPreview.letterElapsedSec,
    }));
    setWordTimer((prev) => ({
      ...prev,
      elapsedSec: literacyPreview.wordElapsedSec,
    }));
    const nowIso = new Date().toISOString();
    const record: AssessmentRecord = {
      id: `${selectedChildId}::${activeLanguage}::${snapshot}::${Date.now()}`,
      childId: selectedChildId,
      languageCode: activeLanguage,
      snapshot,
      recordedAt: nowIso,
      literacy: literacyPreview,
      numeracy: numeracyPreview,
    };

    onSaveAssessment(record);
    const childName =
      childrenList.find((c) => c.id === selectedChildId)?.displayName ??
      selectedChildId;
    setSaveNotice(
      `✓ Saved ${snapshot} EGRA/EGMA for ${childName} (${record.literacy.clpm} CLPM, ${record.literacy.cwpm} CWPM, Num ${numeracyPreview.operationsCorrect}/10).`,
    );
  };

  if (stimulusView) {
    return (
      <section className="teacher-section" aria-label="Child Stimulus View">
        <div className="card teacher-section-header">
          <div>
            <h2 className="teacher-section-title">
              👁️ Child Stimulus View — {pack.name}
            </h2>
            <p className="teacher-section-subtitle">
              Hold tablet facing the learner. Tap Back to Assessor when finished to record scores.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setStimulusView(false)}
          >
            ← Back to Assessor
          </button>
        </div>

        <article
          className="card egra-stimulus-sheet"
          data-testid="child-stimulus-sheet"
        >
          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">1. Letter Sounds</h3>
            <div className="egra-stimulus-grid egra-stimulus-grid--letters">
              {pack.egraGrid.letterSounds.map((letter, idx) => (
                <div key={`${letter}-${idx}`} className="egra-stimulus-cell">
                  {letter}
                </div>
              ))}
            </div>
          </div>

          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">2. Familiar Words</h3>
            <div className="egra-stimulus-grid egra-stimulus-grid--words">
              {pack.egraGrid.familiarWords.map((word, idx) => (
                <div key={`${word}-${idx}`} className="egra-stimulus-cell">
                  {word}
                </div>
              ))}
            </div>
          </div>

          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">3. Short Story</h3>
            <ol className="egra-stimulus-story">
              {pack.egraGrid.storySentences.map((sentence, idx) => (
                <li key={idx}>{sentence}</li>
              ))}
            </ol>
          </div>

          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">4. Numbers</h3>
            <div className="egra-stimulus-grid egra-stimulus-grid--numbers">
              {pack.egmaGrid.numbers.map((num, idx) => (
                <div key={`${num}-${idx}`} className="egra-stimulus-cell">
                  {num}
                </div>
              ))}
            </div>
          </div>

          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">5. Which Side Has More?</h3>
            <div className="egra-stimulus-pairs">
              {pack.egmaGrid.quantityPairs.map((pair, idx) => (
                <div key={idx} className="egra-stimulus-pair-card">
                  <span>{pair.left}</span>
                  <span aria-hidden="true">vs</span>
                  <span>{pair.right}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="egra-stimulus-block">
            <h3 className="egra-stimulus-heading">6. Solve</h3>
            <div className="egra-stimulus-grid egra-stimulus-grid--words">
              {pack.egmaGrid.operations.map((op, idx) => (
                <div key={idx} className="egra-stimulus-cell">
                  {op.a} {op.operator} {op.b} = ___
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>
    );
  }

  return (
    <section className="teacher-section" aria-label="1-Minute EGRA and EGMA Assessor">
      <article className="card egra-cohort-card">
        <div className="teacher-section-header">
          <div>
            <h2 className="teacher-section-title">
              Cohort Mastery Gain vs. +50 pp Moonshot Target
            </h2>
            <p className="teacher-section-subtitle">
              {cohort.sampleSize} paired learners ({assessments.length} total records) ·
              Anonymized IDs only
            </p>
          </div>
          <button type="button" onClick={handleExportCsv}>
            ⬇ Export Anonymized CSV
          </button>
        </div>

        <div className="egra-cohort-stats">
          <div className="egra-stat-tile">
            <span className="egra-stat-tile__label">Literacy Mastery</span>
            <strong className="egra-stat-tile__value">
              {formatSignedPp(cohort.litGainPp)}
            </strong>
            <span className="egra-stat-tile__meta">
              Baseline {cohort.baselineLitPct}% → Latest {cohort.latestLitPct}%
            </span>
          </div>

          <div className="egra-stat-tile">
            <span className="egra-stat-tile__label">Numeracy Mastery</span>
            <strong className="egra-stat-tile__value">
              {formatSignedPp(cohort.numGainPp)}
            </strong>
            <span className="egra-stat-tile__meta">
              Baseline {cohort.baselineNumPct}% → Latest {cohort.latestNumPct}%
            </span>
          </div>

          <div className="egra-stat-tile">
            <span className="egra-stat-tile__label">Combined Mastery Gain</span>
            <strong className="egra-stat-tile__value">
              {formatSignedPp(cohort.bothGainPp)}
            </strong>
            <span className="egra-stat-tile__meta">
              {cohort.bothGainPp >= 50
                ? '✓ Meets +50 pp target'
                : `+50 pp goal (${Math.max(0, 50 - cohort.bothGainPp)} pp remaining)`}
            </span>
          </div>
        </div>
      </article>

      <article className="card egra-controls-card">
        <div className="egra-form-bar">
          <label className="teacher-field" htmlFor="egra-learner-select">
            <span className="teacher-field__label">Select Learner</span>
            <select
              id="egra-learner-select"
              className="child-select"
              value={selectedChildId}
              onChange={(e) => setSelectedChildId(e.target.value)}
            >
              {childrenList.length === 0 ? (
                <option value="">No learners in roster</option>
              ) : (
                childrenList.map((child) => (
                  <option key={child.id} value={child.id}>
                    {child.displayName} ({child.id} · {child.podId})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="teacher-field" htmlFor="egra-snapshot-select">
            <span className="teacher-field__label">Snapshot</span>
            <select
              id="egra-snapshot-select"
              className="child-select"
              value={snapshot}
              onChange={(e) => setSnapshot(e.target.value as SnapshotKind)}
            >
              <option value="baseline">Baseline</option>
              <option value="midline">Midline</option>
              <option value="endline">Endline</option>
            </select>
          </label>

          <div className="egra-toolbar-actions">
            <button
              type="button"
              className="btn-ochre"
              onClick={() => setStimulusView(true)}
            >
              👁️ Child Stimulus View
            </button>
            <button type="button" onClick={resetAllMarksAndTimers}>
              ↺ Reset Marks
            </button>
          </div>
        </div>

        <p className="teacher-inline-note">
          Tap any item the learner misses or skips to mark it missed. First 5 items missed triggers
          gentle Early-Stop guidance.
        </p>
      </article>

      {/* EGRA 1: Letter Sounds (20 items, 60s timer) */}
      <article className="card egra-subtask-card">
        <div className="teacher-section-header">
          <div>
            <h3 className="qrsync-card__title">
              1. Letter Sounds ({letterCorrect}/{pack.egraGrid.letterSounds.length} ·{' '}
              {literacyPreview.clpm} CLPM)
            </h3>
            <p className="teacher-inline-note">
              Target mastery: ≥16/20 letters read fluently.
            </p>
          </div>

          <div className="egra-timer-controls">
            <span className="status-pill status-pill--info" data-testid="letter-timer-pill">
              ⏱ {letterTimer.remainingSec}s left
            </span>
            <button
              type="button"
              className={letterTimer.running ? 'btn-ochre' : 'btn-primary'}
              onClick={() =>
                setLetterTimer((prev) =>
                  prev.running
                    ? { ...prev, running: false }
                    : {
                        running: true,
                        remainingSec: prev.remainingSec === 0 ? EGRA_MAX_SEC : prev.remainingSec,
                        elapsedSec: prev.remainingSec === 0 ? EGRA_MIN_SEC : prev.elapsedSec,
                      },
                )
              }
            >
              {letterTimer.running ? 'Pause Timer' : 'Start 60s Timer'}
            </button>
            <button
              type="button"
              onClick={() => {
                setLetterTimer(INITIAL_TIMER_STATE);
                setLetterElapsedInput(String(EGRA_MAX_SEC));
              }}
            >
              Reset
            </button>
            <label className="egra-sec-input-label">
              <span>Elapsed (s)</span>
              <input
                type="number"
                min={1}
                max={60}
                aria-label="Letter sounds elapsed seconds"
                className="egra-sec-input"
                value={letterElapsedInput}
                onChange={(e) => setLetterElapsedInput(e.target.value)}
                onBlur={() => {
                  const clamped = resolveClampedInputSeconds(letterElapsedInput);
                  setLetterElapsedInput(String(clamped));
                  setLetterTimer((prev) => ({ ...prev, elapsedSec: clamped }));
                }}
              />
            </label>
          </div>
        </div>

        {letterEarlyStop && (
          <div className="teacher-reminder-banner" role="status">
            <span>
              <strong>Early-Stop Rule:</strong> First 5 letter sounds were missed — gently praise
              the learner and advance without frustration.
            </span>
          </div>
        )}

        <div className="egra-tap-grid" role="group" aria-label="Letter sounds grid">
          {pack.egraGrid.letterSounds.map((letter, idx) => {
            const correct = letterMarks[idx];
            return (
              <button
                key={`${letter}-${idx}`}
                type="button"
                data-testid={`egra-letter-${idx}`}
                aria-pressed={!correct}
                className={`egra-item-btn ${!correct ? 'egra-item-btn--missed' : ''}`}
                onClick={() => toggleMaskIndex(setLetterMarks, idx)}
              >
                <span className="egra-item-btn__main">{letter}</span>
                <span className="egra-item-btn__tag">{correct ? 'OK' : 'Missed'}</span>
              </button>
            );
          })}
        </div>
      </article>

      {/* EGRA 2: Familiar Words (10 items, 60s timer) */}
      <article className="card egra-subtask-card">
        <div className="teacher-section-header">
          <div>
            <h3 className="qrsync-card__title">
              2. Familiar Words ({wordCorrect}/{pack.egraGrid.familiarWords.length} ·{' '}
              {literacyPreview.cwpm} CWPM)
            </h3>
            <p className="teacher-inline-note">
              Target mastery: ≥20 CWPM decodable fluency.
            </p>
          </div>

          <div className="egra-timer-controls">
            <span className="status-pill status-pill--info" data-testid="word-timer-pill">
              ⏱ {wordTimer.remainingSec}s left
            </span>
            <button
              type="button"
              className={wordTimer.running ? 'btn-ochre' : 'btn-primary'}
              onClick={() =>
                setWordTimer((prev) =>
                  prev.running
                    ? { ...prev, running: false }
                    : {
                        running: true,
                        remainingSec: prev.remainingSec === 0 ? EGRA_MAX_SEC : prev.remainingSec,
                        elapsedSec: prev.remainingSec === 0 ? EGRA_MIN_SEC : prev.elapsedSec,
                      },
                )
              }
            >
              {wordTimer.running ? 'Pause Timer' : 'Start 60s Timer'}
            </button>
            <button
              type="button"
              onClick={() => {
                setWordTimer(INITIAL_TIMER_STATE);
                setWordElapsedInput(String(EGRA_MAX_SEC));
              }}
            >
              Reset
            </button>
            <label className="egra-sec-input-label">
              <span>Elapsed (s)</span>
              <input
                type="number"
                min={1}
                max={60}
                aria-label="Familiar words elapsed seconds"
                className="egra-sec-input"
                value={wordElapsedInput}
                onChange={(e) => setWordElapsedInput(e.target.value)}
                onBlur={() => {
                  const clamped = resolveClampedInputSeconds(wordElapsedInput);
                  setWordElapsedInput(String(clamped));
                  setWordTimer((prev) => ({ ...prev, elapsedSec: clamped }));
                }}
              />
            </label>
          </div>
        </div>

        {wordEarlyStop && (
          <div className="teacher-reminder-banner" role="status">
            <span>
              <strong>Early-Stop Rule:</strong> First 5 familiar words were missed — gently praise
              the learner and advance without frustration.
            </span>
          </div>
        )}

        <div className="egra-tap-grid egra-tap-grid--words" role="group" aria-label="Familiar words grid">
          {pack.egraGrid.familiarWords.map((word, idx) => {
            const correct = wordMarks[idx];
            return (
              <button
                key={`${word}-${idx}`}
                type="button"
                data-testid={`egra-word-${idx}`}
                aria-pressed={!correct}
                className={`egra-item-btn ${!correct ? 'egra-item-btn--missed' : ''}`}
                onClick={() => toggleMaskIndex(setWordMarks, idx)}
              >
                <span className="egra-item-btn__main">{word}</span>
                <span className="egra-item-btn__tag">{correct ? 'OK' : 'Missed'}</span>
              </button>
            );
          })}
        </div>
      </article>

      {/* EGRA 3: 3-Sentence Micro-Story & 3 Comprehension Checkboxes */}
      <article className="card egra-subtask-card">
        <h3 className="qrsync-card__title">
          3. Micro-Story &amp; Oral Comprehension ({comprehensionCorrect}/3)
        </h3>
        <ol className="egra-story-preview">
          {pack.egraGrid.storySentences.map((sentence, idx) => (
            <li key={idx}>{sentence}</li>
          ))}
        </ol>

        <div className="egra-comp-list">
          {pack.egraGrid.comprehensionQuestions.map((item, idx) => (
            <label key={idx} className="roster-checkbox-row">
              <input
                type="checkbox"
                data-testid={`egra-comp-${idx}`}
                checked={compMarks[idx] ?? false}
                onChange={() => toggleMaskIndex(setCompMarks, idx)}
              />
              <span>
                <strong>Q{idx + 1}:</strong> {item.question}{' '}
                <em className="teacher-inline-note">(Expected: {item.expectedAnswer})</em>
              </span>
            </label>
          ))}
        </div>
      </article>

      {/* EGMA Numeracy Sub-Tasks */}
      <article className="card egra-subtask-card">
        <h3 className="qrsync-card__title">
          4. EGMA Numeracy — Number ID ({numberIdCorrect}/15), Quantity ({quantityCorrect}/6),
          Operations ({operationsCorrect}/10)
        </h3>

        <div className="egra-num-section">
          <div className="teacher-field__label">Number Identification (15 items — tap if missed)</div>
          <div className="egra-tap-grid">
            {pack.egmaGrid.numbers.map((num, idx) => {
              const correct = numberMarks[idx];
              return (
                <button
                  key={`${num}-${idx}`}
                  type="button"
                  data-testid={`egma-number-${idx}`}
                  aria-pressed={!correct}
                  className={`egra-item-btn ${!correct ? 'egra-item-btn--missed' : ''}`}
                  onClick={() => toggleMaskIndex(setNumberMarks, idx)}
                >
                  <span className="egra-item-btn__main">{num}</span>
                  <span className="egra-item-btn__tag">{correct ? 'OK' : 'Missed'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="egra-num-section">
          <div className="teacher-field__label">Quantity Discrimination (6 pairs — tap if missed)</div>
          <div className="egra-tap-grid egra-tap-grid--words">
            {pack.egmaGrid.quantityPairs.map((pair, idx) => {
              const correct = quantityMarks[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid={`egma-quantity-${idx}`}
                  aria-pressed={!correct}
                  className={`egra-item-btn ${!correct ? 'egra-item-btn--missed' : ''}`}
                  onClick={() => toggleMaskIndex(setQuantityMarks, idx)}
                >
                  <span className="egra-item-btn__main">
                    {pair.left} vs {pair.right}
                  </span>
                  <span className="egra-item-btn__tag">
                    {correct ? `OK (${pair.answer})` : 'Missed'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="egra-num-section">
          <div className="teacher-field__label">
            Addition &amp; Subtraction Within 20 (10 items — tap if missed)
          </div>
          <div className="egra-tap-grid egra-tap-grid--words">
            {pack.egmaGrid.operations.map((op, idx) => {
              const correct = operationMarks[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid={`egma-operation-${idx}`}
                  aria-pressed={!correct}
                  className={`egra-item-btn ${!correct ? 'egra-item-btn--missed' : ''}`}
                  onClick={() => toggleMaskIndex(setOperationMarks, idx)}
                >
                  <span className="egra-item-btn__main">
                    {op.a} {op.operator} {op.b} = {op.answer}
                  </span>
                  <span className="egra-item-btn__tag">{correct ? 'OK' : 'Missed'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </article>

      {/* Summary & Save Bar */}
      <article className="card egra-save-bar">
        <div className="egra-summary-pills">
          <span
            className={`status-pill ${
              literacyPreview.mastered ? 'status-pill--success' : 'status-pill--warning'
            }`}
          >
            Literacy: {literacyPreview.mastered ? 'Mastered ✓' : 'Developing'} (
            {literacyPreview.letterCorrect}/20 · {literacyPreview.cwpm} CWPM ·{' '}
            {literacyPreview.comprehensionCorrect}/3)
          </span>
          <span
            className={`status-pill ${
              numeracyPreview.mastered ? 'status-pill--success' : 'status-pill--warning'
            }`}
          >
            Numeracy: {numeracyPreview.mastered ? 'Mastered ✓' : 'Developing'} (
            {numeracyPreview.numberIdCorrect}/15 · {numeracyPreview.quantityCorrect}/6 ·{' '}
            {numeracyPreview.operationsCorrect}/10)
          </span>
        </div>

        <button
          type="button"
          className="btn-success"
          disabled={!selectedChildId}
          onClick={handleSave}
        >
          ✓ Save Assessment
        </button>
      </article>

      {saveNotice && (
        <div className="status-pill status-pill--success" role="status">
          {saveNotice}
        </div>
      )}
    </section>
  );
}
