import { formatCsvRow } from './csv';

export const MOONSHOT_LCOP_THRESHOLD = 40;
export const CORE_LCOP_THRESHOLD = 10;

export interface TeaInputs {
  studentsPerClass: number;
  sharedTablets: number;
  tabletUnitCost: number;
  teacherDeviceCost: number;
  solarLockboxCost: number;
  headsetsCount: number;
  headsetUnitCost: number;
  printedKitCost: number;
  amortizationYears: number;
  breakageRatePct: number;
  teacherSupportClassYear: number;
  fieldOpsClassYear: number;
}

export interface TeaBreakdown {
  studentsPerClass: number;
  amortizationYears: number;
  totalCapEx: number;
  capExPerChildYear: number;
  breakagePerChildYear: number;
  teacherSupportPerChildYear: number;
  fieldOpsPerChildYear: number;
  totalLcopPerChildYear: number;
  passesMoonshot: boolean;
  passesCore: boolean;
  moonshotBuffer: number;
}

export type TeaPresetId =
  | 'moonshot_60'
  | 'small_rural_35'
  | 'core_hardware_light';

export interface TeaPreset {
  label: string;
  description: string;
  inputs: TeaInputs;
}

export const TEA_PRESETS: Record<TeaPresetId, TeaPreset> = {
  moonshot_60: {
    label: 'Moonshot Default (60 Kids / 8 Tablets)',
    description:
      '8 shared tablets + 1 teacher smartphone + solar lockbox + 8 headsets + printed phonics/math kit over 3-yr life ($18.43/child/yr).',
    inputs: {
      studentsPerClass: 60,
      sharedTablets: 8,
      tabletUnitCost: 65,
      teacherDeviceCost: 80,
      solarLockboxCost: 120,
      headsetsCount: 8,
      headsetUnitCost: 10,
      printedKitCost: 60,
      amortizationYears: 3,
      breakageRatePct: 15,
      teacherSupportClassYear: 360,
      fieldOpsClassYear: 330,
    },
  },
  small_rural_35: {
    label: 'Small Rural Class (35 Kids / 6 Tablets)',
    description:
      'Smaller 35-learner classroom keeping fixed annual teacher support ($360) and field ops ($330) unhidden while remaining under the $40 Moonshot cap.',
    inputs: {
      studentsPerClass: 35,
      sharedTablets: 6,
      tabletUnitCost: 65,
      teacherDeviceCost: 80,
      solarLockboxCost: 120,
      headsetsCount: 6,
      headsetUnitCost: 10,
      printedKitCost: 60,
      amortizationYears: 3,
      breakageRatePct: 15,
      teacherSupportClassYear: 360,
      fieldOpsClassYear: 330,
    },
  },
  core_hardware_light: {
    label: 'Core Hardware-Light (60 Kids / Teacher Phone + Cards)',
    description:
      'Zero shared learner tablets: 1 teacher assessment smartphone, solar powerbank, and laminated phonics/math cards (<$10/child/yr Core track).',
    inputs: {
      studentsPerClass: 60,
      sharedTablets: 0,
      tabletUnitCost: 65,
      teacherDeviceCost: 80,
      solarLockboxCost: 25,
      headsetsCount: 0,
      headsetUnitCost: 10,
      printedKitCost: 90,
      amortizationYears: 3,
      breakageRatePct: 10,
      teacherSupportClassYear: 180,
      fieldOpsClassYear: 150,
    },
  },
};

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function round2(value: number): number {
  const rounded =
    Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Computes Appendix C Total Economic Assessment (TEA) & annual Learning Cost Per Child (LCOP). */
export function calculateTeaLcop(inputs: TeaInputs): TeaBreakdown {
  const students = Math.max(
    1,
    Math.floor(
      Number.isFinite(inputs.studentsPerClass) && inputs.studentsPerClass > 0
        ? inputs.studentsPerClass
        : 1,
    ),
  );
  const amortYears = Math.max(
    1,
    Number.isFinite(inputs.amortizationYears) && inputs.amortizationYears > 0
      ? inputs.amortizationYears
      : 1,
  );

  const sharedTablets = nonNegative(inputs.sharedTablets);
  const tabletUnitCost = nonNegative(inputs.tabletUnitCost);
  const teacherDeviceCost = nonNegative(inputs.teacherDeviceCost);
  const solarLockboxCost = nonNegative(inputs.solarLockboxCost);
  const headsetsCount = nonNegative(inputs.headsetsCount);
  const headsetUnitCost = nonNegative(inputs.headsetUnitCost);
  const printedKitCost = nonNegative(inputs.printedKitCost);
  const breakageRatePct = nonNegative(inputs.breakageRatePct);
  const teacherSupportClassYear = nonNegative(inputs.teacherSupportClassYear);
  const fieldOpsClassYear = nonNegative(inputs.fieldOpsClassYear);

  const totalCapEx = round2(
    sharedTablets * tabletUnitCost +
      teacherDeviceCost +
      solarLockboxCost +
      headsetsCount * headsetUnitCost +
      printedKitCost,
  );

  // Round each displayed per-child line item first so visible lines always sum cleanly to totalLcopPerChildYear.
  const capExPerChildYear = round2(totalCapEx / amortYears / students);
  const breakagePerChildYear = round2(
    (totalCapEx * (breakageRatePct / 100)) / students,
  );
  const teacherSupportPerChildYear = round2(teacherSupportClassYear / students);
  const fieldOpsPerChildYear = round2(fieldOpsClassYear / students);
  const totalLcopPerChildYear = round2(
    capExPerChildYear +
      breakagePerChildYear +
      teacherSupportPerChildYear +
      fieldOpsPerChildYear,
  );

  const passesMoonshot = totalLcopPerChildYear < MOONSHOT_LCOP_THRESHOLD;
  const passesCore = totalLcopPerChildYear < CORE_LCOP_THRESHOLD;
  const moonshotBuffer = round2(
    MOONSHOT_LCOP_THRESHOLD - totalLcopPerChildYear,
  );

  return {
    studentsPerClass: students,
    amortizationYears: amortYears,
    totalCapEx,
    capExPerChildYear,
    breakagePerChildYear,
    teacherSupportPerChildYear,
    fieldOpsPerChildYear,
    totalLcopPerChildYear,
    passesMoonshot,
    passesCore,
    moonshotBuffer,
  };
}

/** Exports an RFC-4180 CSV summary of Appendix C parameters and annualized per-child LCOP line items. */
export function exportTeaCsv(
  inputs: TeaInputs,
  breakdown: TeaBreakdown,
): string {
  const header = ['section', 'item', 'value', 'unit', 'notes'];
  const rows: Array<Array<string | number | boolean>> = [
    ['input', 'students_per_class', breakdown.studentsPerClass, 'learners', 'Clamped >= 1'],
    ['input', 'shared_tablets', nonNegative(inputs.sharedTablets), 'tablets', 'Pod shared tablets'],
    ['input', 'tablet_unit_cost', nonNegative(inputs.tabletUnitCost).toFixed(2), 'USD', 'Per shared tablet'],
    ['input', 'teacher_device_cost', nonNegative(inputs.teacherDeviceCost).toFixed(2), 'USD', 'Teacher assessment device'],
    ['input', 'solar_lockbox_cost', nonNegative(inputs.solarLockboxCost).toFixed(2), 'USD', 'Solar charging & lockbox'],
    ['input', 'headsets_count', nonNegative(inputs.headsetsCount), 'headsets', 'Noise-reducing oral headsets'],
    ['input', 'headset_unit_cost', nonNegative(inputs.headsetUnitCost).toFixed(2), 'USD', 'Per headset'],
    ['input', 'printed_kit_cost', nonNegative(inputs.printedKitCost).toFixed(2), 'USD', 'Laminated phonics/math cards'],
    ['input', 'amortization_years', breakdown.amortizationYears, 'years', 'Clamped >= 1'],
    ['input', 'breakage_rate_pct', nonNegative(inputs.breakageRatePct), 'pct/yr', 'Annual hardware replacement reserve'],
    ['input', 'teacher_support_class_year', nonNegative(inputs.teacherSupportClassYear).toFixed(2), 'USD/class/yr', 'Coaching & teacher stipend'],
    ['input', 'field_ops_class_year', nonNegative(inputs.fieldOpsClassYear).toFixed(2), 'USD/class/yr', 'Field support & logistics'],
    ['breakdown', 'total_capex', breakdown.totalCapEx.toFixed(2), 'USD/class', 'Upfront hardware & print kit'],
    ['breakdown', 'capex_per_child_year', breakdown.capExPerChildYear.toFixed(2), 'USD/child/yr', 'Amortized CapEx'],
    ['breakdown', 'breakage_per_child_year', breakdown.breakagePerChildYear.toFixed(2), 'USD/child/yr', 'Annual breakage reserve'],
    ['breakdown', 'teacher_support_per_child_year', breakdown.teacherSupportPerChildYear.toFixed(2), 'USD/child/yr', 'Fixed classroom OpEx'],
    ['breakdown', 'field_ops_per_child_year', breakdown.fieldOpsPerChildYear.toFixed(2), 'USD/child/yr', 'Fixed classroom OpEx'],
    ['breakdown', 'total_lcop_per_child_year', breakdown.totalLcopPerChildYear.toFixed(2), 'USD/child/yr', 'Sum of annualized line items'],
    ['threshold', 'passes_moonshot_under_40', breakdown.passesMoonshot, 'boolean', 'XPRIZE Moonshot ceiling < $40/child/yr'],
    ['threshold', 'passes_core_under_10', breakdown.passesCore, 'boolean', 'XPRIZE Core ceiling < $10/child/yr'],
    ['threshold', 'moonshot_buffer', breakdown.moonshotBuffer.toFixed(2), 'USD/child/yr', 'Headroom below $40/child/yr'],
  ];

  return [header, ...rows]
    .map(formatCsvRow)
    .join('\r\n');
}
