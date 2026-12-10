import type { AssessmentRecord, LanguageCode } from '../types/domain';
import { formatCsvRow } from './csv';

export const EGRA_LETTER_MAX = 20;
export const EGRA_WORD_MAX = 10;
export const EGRA_COMPREHENSION_MAX = 3;
export const EGRA_MIN_SEC = 1;
export const EGRA_MAX_SEC = 60;
export const EGMA_NUMBER_ID_MAX = 15;
export const EGMA_QUANTITY_MAX = 6;
export const EGMA_OPERATIONS_MAX = 10;
export const EGRA_EARLY_STOP_MISSES = 5;

export const ASSESSMENT_CSV_HEADER =
  'child_id,language,snapshot,recorded_at,letter_correct,clpm,word_correct,cwpm,comprehension_correct,literacy_mastered,number_id_correct,quantity_correct,operations_correct,numeracy_mastered,both_mastered';

export interface ScoreEgraLiteracyInput {
  letterCorrect: number;
  letterElapsedSec: number;
  wordCorrect: number;
  wordElapsedSec: number;
  comprehensionCorrect: number;
}

export interface ScoreEgmaNumeracyInput {
  numberIdCorrect: number;
  quantityCorrect: number;
  operationsCorrect: number;
}

export interface CohortMasteryGain {
  baselineLitPct: number;
  latestLitPct: number;
  litGainPp: number;
  baselineNumPct: number;
  latestNumPct: number;
  numGainPp: number;
  bothGainPp: number;
  sampleSize: number;
}

function clampInt(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? Math.round(value) : min;
  return Math.min(max, Math.max(min, finite));
}

function clampElapsedSec(value: number): number {
  const finite = Number.isFinite(value) ? value : EGRA_MIN_SEC;
  return Math.min(EGRA_MAX_SEC, Math.max(EGRA_MIN_SEC, finite));
}

function pickByTimestamp(
  records: AssessmentRecord[],
  mode: 'earliest' | 'latest',
): AssessmentRecord | undefined {
  let chosen: AssessmentRecord | undefined;
  let chosenMs = NaN;

  for (const record of records) {
    const ms = Date.parse(record.recordedAt);
    if (!chosen) {
      chosen = record;
      chosenMs = ms;
      continue;
    }
    const candidateValid = Number.isFinite(ms);
    const chosenValid = Number.isFinite(chosenMs);
    if (!candidateValid) {
      continue;
    }
    if (
      !chosenValid ||
      (mode === 'earliest' ? ms < chosenMs : ms >= chosenMs)
    ) {
      chosen = record;
      chosenMs = ms;
    }
  }

  return chosen;
}

/** Scores a 1-minute oral EGRA literacy assessment with safe elapsed-time clamping. */
export function scoreEgraLiteracy(
  input: ScoreEgraLiteracyInput,
): AssessmentRecord['literacy'] {
  const letterCorrect = clampInt(input.letterCorrect, 0, EGRA_LETTER_MAX);
  const letterElapsedSec = clampElapsedSec(input.letterElapsedSec);
  const wordCorrect = clampInt(input.wordCorrect, 0, EGRA_WORD_MAX);
  const wordElapsedSec = clampElapsedSec(input.wordElapsedSec);
  const comprehensionCorrect = clampInt(
    input.comprehensionCorrect,
    0,
    EGRA_COMPREHENSION_MAX,
  );

  const clpm = Math.round((letterCorrect * 60) / letterElapsedSec);
  const cwpm = Math.round((wordCorrect * 60) / wordElapsedSec);
  const mastered =
    letterCorrect >= 16 && cwpm >= 20 && comprehensionCorrect >= 2;

  return {
    letterCorrect,
    letterElapsedSec,
    clpm,
    wordCorrect,
    wordElapsedSec,
    cwpm,
    comprehensionCorrect,
    mastered,
  };
}

/** Scores an EGMA numeracy assessment and evaluates mastery thresholds. */
export function scoreEgmaNumeracy(
  input: ScoreEgmaNumeracyInput,
): AssessmentRecord['numeracy'] {
  const numberIdCorrect = clampInt(
    input.numberIdCorrect,
    0,
    EGMA_NUMBER_ID_MAX,
  );
  const quantityCorrect = clampInt(input.quantityCorrect, 0, EGMA_QUANTITY_MAX);
  const operationsCorrect = clampInt(
    input.operationsCorrect,
    0,
    EGMA_OPERATIONS_MAX,
  );

  const mastered =
    numberIdCorrect >= 12 && quantityCorrect >= 5 && operationsCorrect >= 7;

  return {
    numberIdCorrect,
    quantityCorrect,
    operationsCorrect,
    mastered,
  };
}

/** Returns true iff the first 5 assessment items were all missed (EGRA early-stop rule). */
export function shouldTriggerEarlyStop(
  itemResults: Array<boolean | null>,
): boolean {
  return (
    itemResults.length >= EGRA_EARLY_STOP_MISSES &&
    itemResults.slice(0, EGRA_EARLY_STOP_MISSES).every((v) => v === false)
  );
}

/** Pairs each child's earliest baseline with their latest endline/midline to compute cohort +pp mastery gains. */
export function computeCohortMasteryGain(
  assessments: AssessmentRecord[],
  languageFilter?: LanguageCode,
): CohortMasteryGain {
  const filtered = languageFilter
    ? assessments.filter((record) => record.languageCode === languageFilter)
    : assessments;

  const byChild = new Map<string, AssessmentRecord[]>();
  for (const record of filtered) {
    const group = byChild.get(record.childId);
    if (group) {
      group.push(record);
    } else {
      byChild.set(record.childId, [record]);
    }
  }

  let sampleSize = 0;
  let baselineLitCount = 0;
  let latestLitCount = 0;
  let baselineNumCount = 0;
  let latestNumCount = 0;
  let baselineBothCount = 0;
  let latestBothCount = 0;

  for (const childRecords of byChild.values()) {
    const baselines = childRecords.filter((r) => r.snapshot === 'baseline');
    const baseline = pickByTimestamp(baselines, 'earliest');
    if (!baseline) {
      continue;
    }

    const endlines = childRecords.filter((r) => r.snapshot === 'endline');
    const midlines = childRecords.filter((r) => r.snapshot === 'midline');
    const nonBaselines = childRecords.filter((r) => r.snapshot !== 'baseline');

    const latest =
      pickByTimestamp(endlines, 'latest') ??
      pickByTimestamp(midlines, 'latest') ??
      pickByTimestamp(nonBaselines, 'latest');

    if (!latest) {
      continue;
    }

    sampleSize += 1;
    if (baseline.literacy.mastered) baselineLitCount += 1;
    if (latest.literacy.mastered) latestLitCount += 1;
    if (baseline.numeracy.mastered) baselineNumCount += 1;
    if (latest.numeracy.mastered) latestNumCount += 1;
    if (baseline.literacy.mastered && baseline.numeracy.mastered) {
      baselineBothCount += 1;
    }
    if (latest.literacy.mastered && latest.numeracy.mastered) {
      latestBothCount += 1;
    }
  }

  if (sampleSize === 0) {
    return {
      baselineLitPct: 0,
      latestLitPct: 0,
      litGainPp: 0,
      baselineNumPct: 0,
      latestNumPct: 0,
      numGainPp: 0,
      bothGainPp: 0,
      sampleSize: 0,
    };
  }

  const baselineLitPct = Math.round((baselineLitCount / sampleSize) * 100);
  const latestLitPct = Math.round((latestLitCount / sampleSize) * 100);
  const baselineNumPct = Math.round((baselineNumCount / sampleSize) * 100);
  const latestNumPct = Math.round((latestNumCount / sampleSize) * 100);
  const baselineBothPct = Math.round((baselineBothCount / sampleSize) * 100);
  const latestBothPct = Math.round((latestBothCount / sampleSize) * 100);

  return {
    baselineLitPct,
    latestLitPct,
    litGainPp: latestLitPct - baselineLitPct,
    baselineNumPct,
    latestNumPct,
    numGainPp: latestNumPct - baselineNumPct,
    bothGainPp: latestBothPct - baselineBothPct,
    sampleSize,
  };
}

/** Exports anonymized assessment records as an RFC-4180 CSV with pseudonymous child IDs only. */
export function exportAssessmentsCsv(assessments: AssessmentRecord[]): string {
  const rows = assessments.map((record) => {
    const bothMastered = record.literacy.mastered && record.numeracy.mastered;
    const cells: Array<string | number | boolean> = [
      record.childId,
      record.languageCode,
      record.snapshot,
      record.recordedAt,
      record.literacy.letterCorrect,
      record.literacy.clpm,
      record.literacy.wordCorrect,
      record.literacy.cwpm,
      record.literacy.comprehensionCorrect,
      record.literacy.mastered,
      record.numeracy.numberIdCorrect,
      record.numeracy.quantityCorrect,
      record.numeracy.operationsCorrect,
      record.numeracy.mastered,
      bothMastered,
    ];
    return formatCsvRow(cells);
  });

  return [ASSESSMENT_CSV_HEADER, ...rows].join('\r\n');
}
