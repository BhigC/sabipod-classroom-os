import { useMemo, useState } from 'react';
import {
  CORE_LCOP_THRESHOLD,
  MOONSHOT_LCOP_THRESHOLD,
  TEA_PRESETS,
  calculateTeaLcop,
  exportTeaCsv,
  type TeaInputs,
  type TeaPresetId,
} from '../../engines/teaEngine';
import { downloadTextFile } from '../../utils/browserFile';

export interface TeaSimulatorProps {
  initialPreset?: TeaPresetId;
}

interface TeaParamField {
  key: keyof TeaInputs;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

const TEA_PARAM_FIELDS: readonly TeaParamField[] = [
  { key: 'studentsPerClass', label: 'Students per Class', unit: 'kids', min: 1, max: 120, step: 1 },
  { key: 'sharedTablets', label: 'Shared Learner Tablets', unit: 'units', min: 0, max: 30, step: 1 },
  { key: 'tabletUnitCost', label: 'Tablet Unit Cost', unit: 'USD', min: 0, max: 300, step: 5 },
  { key: 'teacherDeviceCost', label: 'Teacher Smartphone Cost', unit: 'USD', min: 0, max: 300, step: 5 },
  { key: 'solarLockboxCost', label: 'Solar Charging & Lockbox', unit: 'USD', min: 0, max: 500, step: 5 },
  { key: 'headsetsCount', label: 'Oral Headsets Count', unit: 'units', min: 0, max: 30, step: 1 },
  { key: 'headsetUnitCost', label: 'Headset Unit Cost', unit: 'USD', min: 0, max: 50, step: 1 },
  { key: 'printedKitCost', label: 'Laminated Print Kit Cost', unit: 'USD', min: 0, max: 300, step: 5 },
  { key: 'amortizationYears', label: 'Amortization Horizon', unit: 'yrs', min: 1, max: 10, step: 1 },
  { key: 'breakageRatePct', label: 'Annual Breakage Reserve', unit: '%/yr', min: 0, max: 50, step: 1 },
  { key: 'teacherSupportClassYear', label: 'Teacher Support & Coaching', unit: '$/yr', min: 0, max: 2000, step: 10 },
  { key: 'fieldOpsClassYear', label: 'Field Ops & Logistics', unit: '$/yr', min: 0, max: 2000, step: 10 },
];

const PRESET_BUTTONS: ReadonlyArray<{ id: TeaPresetId; buttonLabel: string }> = [
  { id: 'moonshot_60', buttonLabel: 'Moonshot Default (60 Kids)' },
  { id: 'small_rural_35', buttonLabel: 'Small Rural (35 Kids)' },
  { id: 'core_hardware_light', buttonLabel: 'Core Hardware-Light' },
];

/**
 * Interactive XPRIZE Appendix C Total Economic Assessment (TEA) & LCOP Simulator:
 * - Defaults to Moonshot 60-child baseline ($18.43 / child / yr, $21.57 buffer)
 * - 3 one-click deployment presets + interactive sliders/numeric controls for all 12 parameters
 * - Itemized CapEx & Fixed-vs-Variable OpEx table + Appendix C CSV export
 */
export function TeaSimulator({ initialPreset = 'moonshot_60' }: TeaSimulatorProps) {
  const [activePreset, setActivePreset] = useState<TeaPresetId | 'custom'>(initialPreset);
  const [inputs, setInputs] = useState<TeaInputs>(() => ({
    ...TEA_PRESETS[initialPreset].inputs,
  }));

  const breakdown = useMemo(() => calculateTeaLcop(inputs), [inputs]);

  const handlePresetSelect = (presetId: TeaPresetId) => {
    setActivePreset(presetId);
    setInputs({ ...TEA_PRESETS[presetId].inputs });
  };

  const handleFieldChange = (key: keyof TeaInputs, rawValue: string) => {
    const parsed = Number(rawValue);
    setActivePreset('custom');
    setInputs((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
    }));
  };

  const handleExportCsv = () => {
    const csv = exportTeaCsv(inputs, breakdown);
    downloadTextFile(
      csv,
      'somaloop-tea-appendix-c.csv',
      'text/csv;charset=utf-8',
    );
  };

  const tabletsCapEx = inputs.sharedTablets * inputs.tabletUnitCost;
  const headsetsCapEx = inputs.headsetsCount * inputs.headsetUnitCost;

  return (
    <section className="teacher-section" aria-label="XPRIZE Appendix C TEA and LCOP Simulator">
      <article className="card tea-hero-card">
        <div className="teacher-section-header">
          <div>
            <h2 className="teacher-section-title">
              Appendix C TEA / LCOP Unit-Cost Simulator
            </h2>
            <p className="teacher-section-subtitle">
              Real-time Learning Cost Per Child per Year (LCOP) with explicit fixed classroom OpEx
              and hardware breakage reserves.
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={handleExportCsv}>
            ⬇ Export Appendix C CSV
          </button>
        </div>

        <div className="tea-preset-row" role="group" aria-label="Deployment Presets">
          {PRESET_BUTTONS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={activePreset === preset.id}
              className={activePreset === preset.id ? 'btn-ochre' : ''}
              onClick={() => handlePresetSelect(preset.id)}
            >
              {preset.buttonLabel}
            </button>
          ))}
        </div>

        <div className="tea-status-banner">
          <div className="tea-kpi-main">
            <span className="tea-kpi-label">Annualized LCOP</span>
            <strong className="tea-kpi-value" data-testid="tea-lcop-value">
              ${breakdown.totalLcopPerChildYear.toFixed(2)}
            </strong>
            <span className="tea-kpi-unit">per child / year</span>
          </div>

          <div className="tea-kpi-pills">
            <span
              className={`status-pill ${
                breakdown.passesMoonshot ? 'status-pill--success' : 'status-pill--danger'
              }`}
            >
              Moonshot (${MOONSHOT_LCOP_THRESHOLD}): {breakdown.passesMoonshot ? 'PASS' : 'FAIL'}
            </span>
            <span
              className={`status-pill ${
                breakdown.passesCore ? 'status-pill--success' : 'status-pill--warning'
              }`}
            >
              Core (${CORE_LCOP_THRESHOLD}): {breakdown.passesCore ? 'PASS' : 'FAIL'}
            </span>
            <span
              className={`status-pill ${
                breakdown.moonshotBuffer >= 0 ? 'status-pill--info' : 'status-pill--danger'
              }`}
            >
              {breakdown.moonshotBuffer >= 0
                ? `Safety Buffer: $${breakdown.moonshotBuffer.toFixed(2)}`
                : `Over Cap: $${Math.abs(breakdown.moonshotBuffer).toFixed(2)}`}
            </span>
          </div>
        </div>
      </article>

      <div className="qrsync-grid">
        <article className="card">
          <h3 className="qrsync-card__title">Classroom &amp; Cost Parameters</h3>
          <div className="tea-params-grid">
            {TEA_PARAM_FIELDS.map((field) => {
              const value = inputs[field.key];
              return (
                <div key={field.key} className="tea-param-row">
                  <div className="tea-param-row__head">
                    <span className="teacher-field__label">{field.label}</span>
                    <span className="tea-param-row__unit">
                      {value} {field.unit}
                    </span>
                  </div>
                  <div className="tea-param-row__inputs">
                    <input
                      type="range"
                      aria-label={`${field.label} (slider)`}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={Math.min(field.max, Math.max(field.min, value))}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    />
                    <input
                      type="number"
                      aria-label={`${field.label} (number)`}
                      min={field.min}
                      max={field.max * 5}
                      step={field.step}
                      className="tea-number-input"
                      value={value}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        <article className="card">
          <h3 className="qrsync-card__title">Itemized CapEx &amp; Annual OpEx Breakdown</h3>

          <table className="tea-table">
            <thead>
              <tr>
                <th>Cost Line Item</th>
                <th>Type</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  Shared Tablets ({inputs.sharedTablets} × ${inputs.tabletUnitCost})
                </td>
                <td>CapEx</td>
                <td>${tabletsCapEx.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Teacher Assessment Smartphone</td>
                <td>CapEx</td>
                <td>${inputs.teacherDeviceCost.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Solar Charging &amp; Lockbox</td>
                <td>CapEx</td>
                <td>${inputs.solarLockboxCost.toFixed(2)}</td>
              </tr>
              <tr>
                <td>
                  Oral Headsets ({inputs.headsetsCount} × ${inputs.headsetUnitCost})
                </td>
                <td>CapEx</td>
                <td>${headsetsCapEx.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Laminated Phonics/Math Print Kit</td>
                <td>CapEx</td>
                <td>${inputs.printedKitCost.toFixed(2)}</td>
              </tr>
              <tr className="tea-table__subtotal">
                <td>Total Classroom CapEx</td>
                <td>Upfront</td>
                <td>${breakdown.totalCapEx.toFixed(2)}</td>
              </tr>
              <tr>
                <td>
                  Amortized CapEx (÷ {breakdown.amortizationYears} yrs ÷ {breakdown.studentsPerClass}{' '}
                  kids)
                </td>
                <td>Amortized / child / yr</td>
                <td>${breakdown.capExPerChildYear.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Hardware Breakage Reserve ({inputs.breakageRatePct}%/yr)</td>
                <td>Variable OpEx / child / yr</td>
                <td>${breakdown.breakagePerChildYear.toFixed(2)}</td>
              </tr>
              <tr>
                <td>
                  Teacher Coaching &amp; Support (${inputs.teacherSupportClassYear}/class/yr)
                </td>
                <td>Fixed OpEx / child / yr</td>
                <td>${breakdown.teacherSupportPerChildYear.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Field Ops &amp; Logistics (${inputs.fieldOpsClassYear}/class/yr)</td>
                <td>Fixed OpEx / child / yr</td>
                <td>${breakdown.fieldOpsPerChildYear.toFixed(2)}</td>
              </tr>
              <tr className="tea-table__total">
                <td>Total LCOP</td>
                <td>Per Child / Year</td>
                <td>USD {breakdown.totalLcopPerChildYear.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>

          <p className="teacher-privacy-note">
            Fixed classroom OpEx (teacher coaching &amp; field logistics) is kept unhidden and scales
            per learner when class size shrinks (e.g., 35 kids vs 60 kids).
          </p>
        </article>
      </div>
    </section>
  );
}
