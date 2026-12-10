import { describe, expect, it } from 'vitest';
import {
  computeCohortMasteryGain,
  exportAssessmentsCsv,
  scoreEgraLiteracy,
  scoreEgmaNumeracy,
  shouldTriggerEarlyStop,
} from '../src/engines/egraEngine';
import { TEA_PRESETS, calculateTeaLcop, exportTeaCsv } from '../src/engines/teaEngine';
import type { AssessmentRecord } from '../src/types/domain';

describe('EGRA/EGMA scoring engine and TEA/LCOP unit-cost calculator', () => {
  it('computes CLPM/CWPM safely even at 0s elapsed, triggers 5-miss early stop, and computes cohort +pp gain', () => {
    const lit = scoreEgraLiteracy({
      letterCorrect: 16,
      letterElapsedSec: 0,
      wordCorrect: 10,
      wordElapsedSec: 25,
      comprehensionCorrect: 2,
    });
    expect(Number.isFinite(lit.clpm)).toBe(true);
    expect(lit.cwpm).toBe(24);
    expect(lit.mastered).toBe(true);
    expect(shouldTriggerEarlyStop([false, false, false, false, false])).toBe(true);
    expect(shouldTriggerEarlyStop([false, true, false, false, false])).toBe(false);

    const num = scoreEgmaNumeracy({
      numberIdCorrect: 12,
      quantityCorrect: 5,
      operationsCorrect: 7,
    });
    expect(num.mastered).toBe(true);

    const gain = computeCohortMasteryGain([
      {
        id: '1',
        childId: 'CL1-01',
        languageCode: 'en-NG',
        snapshot: 'baseline',
        recordedAt: '2026-12-10T08:00:00Z',
        literacy: { ...lit, mastered: false },
        numeracy: { ...num, mastered: false },
      },
      {
        id: '2',
        childId: 'CL1-01',
        languageCode: 'en-NG',
        snapshot: 'endline',
        recordedAt: '2027-01-15T08:00:00Z',
        literacy: lit,
        numeracy: num,
      },
    ]);
    expect(gain.litGainPp).toBe(100);
    expect(gain.bothGainPp).toBe(100);
    expect(exportAssessmentsCsv([]).startsWith('child_id,language,snapshot')).toBe(true);
  });

  it('produces exact $18.43/child/yr default Moonshot LCOP, scales fixed classroom OpEx honestly at 35 kids, guards 0 students, and passes Core preset <$10', () => {
    const def = calculateTeaLcop(TEA_PRESETS.moonshot_60.inputs);
    expect(def.totalCapEx).toBe(860);
    expect(def.capExPerChildYear).toBeCloseTo(4.78, 2);
    expect(def.breakagePerChildYear).toBeCloseTo(2.15, 2);
    expect(def.teacherSupportPerChildYear).toBeCloseTo(6.0, 2);
    expect(def.fieldOpsPerChildYear).toBeCloseTo(5.5, 2);
    expect(def.totalLcopPerChildYear).toBeCloseTo(18.43, 2);
    expect(def.passesMoonshot).toBe(true);
    expect(def.passesCore).toBe(false);

    const small = calculateTeaLcop(TEA_PRESETS.small_rural_35.inputs);
    expect(small.teacherSupportPerChildYear).toBeGreaterThan(def.teacherSupportPerChildYear);
    expect(small.passesMoonshot).toBe(true);

    const core = calculateTeaLcop(TEA_PRESETS.core_hardware_light.inputs);
    expect(core.totalLcopPerChildYear).toBeLessThan(10);
    expect(core.passesCore).toBe(true);

    const zeroGuard = calculateTeaLcop({
      ...TEA_PRESETS.moonshot_60.inputs,
      studentsPerClass: 0,
      amortizationYears: 0,
    });
    expect(Number.isFinite(zeroGuard.totalLcopPerChildYear)).toBe(true);
    expect(exportTeaCsv(TEA_PRESETS.moonshot_60.inputs, def)).toContain('18.43');
  });

  it('clamps EGRA/EGMA inputs and checks exact mastery thresholds', () => {
    const clampedLit = scoreEgraLiteracy({
      letterCorrect: 99,
      letterElapsedSec: 120,
      wordCorrect: -5,
      wordElapsedSec: -10,
      comprehensionCorrect: 10,
    });
    expect(clampedLit.letterCorrect).toBe(20);
    expect(clampedLit.letterElapsedSec).toBe(60);
    expect(clampedLit.clpm).toBe(20);
    expect(clampedLit.wordCorrect).toBe(0);
    expect(clampedLit.wordElapsedSec).toBe(1);
    expect(clampedLit.cwpm).toBe(0);
    expect(clampedLit.comprehensionCorrect).toBe(3);
    expect(clampedLit.mastered).toBe(false);

    expect(
      scoreEgraLiteracy({
        letterCorrect: 15,
        letterElapsedSec: 30,
        wordCorrect: 10,
        wordElapsedSec: 30,
        comprehensionCorrect: 3,
      }).mastered,
    ).toBe(false);

    expect(
      scoreEgraLiteracy({
        letterCorrect: 16,
        letterElapsedSec: 30,
        wordCorrect: 10,
        wordElapsedSec: 31, // cwpm = round(600/31) = 19 < 20
        comprehensionCorrect: 2,
      }).mastered,
    ).toBe(false);

    expect(
      scoreEgraLiteracy({
        letterCorrect: 16,
        letterElapsedSec: 30,
        wordCorrect: 10,
        wordElapsedSec: 30, // cwpm = 20
        comprehensionCorrect: 1,
      }).mastered,
    ).toBe(false);

    const clampedNum = scoreEgmaNumeracy({
      numberIdCorrect: 20,
      quantityCorrect: -1,
      operationsCorrect: 15,
    });
    expect(clampedNum.numberIdCorrect).toBe(15);
    expect(clampedNum.quantityCorrect).toBe(0);
    expect(clampedNum.operationsCorrect).toBe(10);
    expect(clampedNum.mastered).toBe(false);

    expect(
      scoreEgmaNumeracy({ numberIdCorrect: 11, quantityCorrect: 6, operationsCorrect: 10 }).mastered,
    ).toBe(false);
    expect(
      scoreEgmaNumeracy({ numberIdCorrect: 12, quantityCorrect: 4, operationsCorrect: 10 }).mastered,
    ).toBe(false);
    expect(
      scoreEgmaNumeracy({ numberIdCorrect: 12, quantityCorrect: 5, operationsCorrect: 6 }).mastered,
    ).toBe(false);
  });

  it('handles early-stop edge cases and cohort pairing with midline fallback and unpaired records', () => {
    expect(shouldTriggerEarlyStop([])).toBe(false);
    expect(shouldTriggerEarlyStop([false, false, false, false])).toBe(false);
    expect(shouldTriggerEarlyStop([false, false, null, false, false])).toBe(false);
    expect(shouldTriggerEarlyStop([false, false, false, false, false, true])).toBe(true);
    expect(shouldTriggerEarlyStop([true, false, false, false, false, false])).toBe(false);

    expect(computeCohortMasteryGain([])).toEqual({
      baselineLitPct: 0,
      latestLitPct: 0,
      litGainPp: 0,
      baselineNumPct: 0,
      latestNumPct: 0,
      numGainPp: 0,
      bothGainPp: 0,
      sampleSize: 0,
    });

    const litMastered = scoreEgraLiteracy({
      letterCorrect: 18,
      letterElapsedSec: 40,
      wordCorrect: 10,
      wordElapsedSec: 25,
      comprehensionCorrect: 3,
    });
    const litUnmastered = scoreEgraLiteracy({
      letterCorrect: 8,
      letterElapsedSec: 60,
      wordCorrect: 3,
      wordElapsedSec: 60,
      comprehensionCorrect: 1,
    });
    const numMastered = scoreEgmaNumeracy({
      numberIdCorrect: 14,
      quantityCorrect: 6,
      operationsCorrect: 9,
    });
    const numUnmastered = scoreEgmaNumeracy({
      numberIdCorrect: 5,
      quantityCorrect: 2,
      operationsCorrect: 3,
    });

    const records: AssessmentRecord[] = [
      // Child A: earliest baseline (unmastered) vs midline (lit mastered only; no endline)
      {
        id: 'a-base-late',
        childId: 'CL1-01',
        languageCode: 'yo-NG',
        snapshot: 'baseline',
        recordedAt: '2026-12-12T08:00:00Z',
        literacy: litMastered,
        numeracy: numUnmastered,
      },
      {
        id: 'a-base-early',
        childId: 'CL1-01',
        languageCode: 'yo-NG',
        snapshot: 'baseline',
        recordedAt: '2026-12-10T08:00:00Z',
        literacy: litUnmastered,
        numeracy: numUnmastered,
      },
      {
        id: 'a-mid',
        childId: 'CL1-01',
        languageCode: 'yo-NG',
        snapshot: 'midline',
        recordedAt: '2026-12-20T08:00:00Z',
        literacy: litMastered,
        numeracy: numUnmastered,
      },
      // Child B: baseline (num mastered only) vs latest endline (both mastered), ignoring older endline & midline
      {
        id: 'b-base',
        childId: 'CL1-02',
        languageCode: 'yo-NG',
        snapshot: 'baseline',
        recordedAt: '2026-12-10T08:00:00Z',
        literacy: litUnmastered,
        numeracy: numMastered,
      },
      {
        id: 'b-mid',
        childId: 'CL1-02',
        languageCode: 'yo-NG',
        snapshot: 'midline',
        recordedAt: '2026-12-20T08:00:00Z',
        literacy: litUnmastered,
        numeracy: numUnmastered,
      },
      {
        id: 'b-end-old',
        childId: 'CL1-02',
        languageCode: 'yo-NG',
        snapshot: 'endline',
        recordedAt: '2027-01-01T08:00:00Z',
        literacy: litUnmastered,
        numeracy: numMastered,
      },
      {
        id: 'b-end-new',
        childId: 'CL1-02',
        languageCode: 'yo-NG',
        snapshot: 'endline',
        recordedAt: '2027-01-10T08:00:00Z',
        literacy: litMastered,
        numeracy: numMastered,
      },
      // Child C: baseline only (unpaired, ignored in sampleSize)
      {
        id: 'c-base',
        childId: 'CL1-03',
        languageCode: 'yo-NG',
        snapshot: 'baseline',
        recordedAt: '2026-12-10T08:00:00Z',
        literacy: litUnmastered,
        numeracy: numUnmastered,
      },
    ];

    const cohort = computeCohortMasteryGain(records);
    expect(cohort).toEqual({
      baselineLitPct: 0,
      latestLitPct: 100,
      litGainPp: 100,
      baselineNumPct: 50,
      latestNumPct: 50,
      numGainPp: 0,
      bothGainPp: 50,
      sampleSize: 2,
    });
  });

  it('escapes RFC-4180 CSV cells and neutralizes formula-injection prefixes', () => {
    const lit = scoreEgraLiteracy({
      letterCorrect: 16,
      letterElapsedSec: 40,
      wordCorrect: 10,
      wordElapsedSec: 25,
      comprehensionCorrect: 2,
    });
    const num = scoreEgmaNumeracy({
      numberIdCorrect: 12,
      quantityCorrect: 5,
      operationsCorrect: 7,
    });

    const csv = exportAssessmentsCsv([
      {
        id: 'x1',
        childId: '=cmd|"A,B"\nC',
        languageCode: 'en-NG',
        snapshot: 'endline',
        recordedAt: '2027-01-15T08:00:00Z',
        literacy: lit,
        numeracy: num,
      },
    ]);

    const expectedHeader =
      'child_id,language,snapshot,recorded_at,letter_correct,clpm,word_correct,cwpm,comprehension_correct,literacy_mastered,number_id_correct,quantity_correct,operations_correct,numeracy_mastered,both_mastered';
    expect(csv.startsWith(expectedHeader)).toBe(true);
    // Formula prefix neutralized with leading apostrophe and RFC-4180 quoted/doubled
    expect(csv).toContain('"\'=cmd|""A,B""\nC"');
    expect(csv).toContain(',en-NG,endline,2027-01-15T08:00:00Z,16,24,10,24,2,true,12,5,7,true,true');
  });

  it('keeps TEA 2-decimal display line items consistent with totalLcopPerChildYear and computes moonshotBuffer', () => {
    const def = calculateTeaLcop(TEA_PRESETS.moonshot_60.inputs);
    expect(def.moonshotBuffer).toBeCloseTo(21.57, 2);

    const sum =
      def.capExPerChildYear +
      def.breakagePerChildYear +
      def.teacherSupportPerChildYear +
      def.fieldOpsPerChildYear;
    expect(Number(sum.toFixed(2))).toBe(def.totalLcopPerChildYear);

    const negGuard = calculateTeaLcop({
      studentsPerClass: -10,
      sharedTablets: -2,
      tabletUnitCost: -65,
      teacherDeviceCost: -80,
      solarLockboxCost: -120,
      headsetsCount: -5,
      headsetUnitCost: -10,
      printedKitCost: -60,
      amortizationYears: -3,
      breakageRatePct: -15,
      teacherSupportClassYear: -360,
      fieldOpsClassYear: -330,
    });
    expect(negGuard.totalCapEx).toBe(0);
    expect(negGuard.totalLcopPerChildYear).toBe(0);
    expect(negGuard.passesCore).toBe(true);
    expect(negGuard.passesMoonshot).toBe(true);
    expect(negGuard.moonshotBuffer).toBe(40);
  });
});
