import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { listLanguagePacks } from '../../data/languagePacks';
import type { SomaLoopStore } from '../../storage/db';
import {
  POD_IDS,
  type AppSettings,
  type AssessmentRecord,
  type ChildProfile,
  type LanguageCode,
  type SkillProgress,
} from '../../types/domain';
import { EgraAssessor } from './EgraAssessor';
import { PrintKitView } from './PrintKitView';
import { QrSyncPanel } from './QrSyncPanel';
import { RosterManager } from './RosterManager';
import { SpotCheckQueue, filterPendingSpotChecks } from './SpotCheckQueue';
import { TarlDashboard } from './TarlDashboard';
import { VoicePackStudio } from './VoicePackStudio';
import { TeaSimulator } from '../judge/TeaSimulator';

export type TeacherTabId =
  | 'tarl'
  | 'spot_check'
  | 'qr_sync'
  | 'egra'
  | 'voice'
  | 'roster'
  | 'tea'
  | 'print';

export interface TeacherShellProps {
  childrenList: ChildProfile[];
  progress: SkillProgress[];
  assessments: AssessmentRecord[];
  activeLanguage: LanguageCode;
  activePodId: string;
  settings: AppSettings;
  store: SomaLoopStore;
  todayIso?: string;
  onLanguageChange: (language: LanguageCode) => void;
  onPodChange: (podId: string) => void;
  onSettingsChange: (settings: AppSettings) => void;
  onChildrenChange: (children: ChildProfile[]) => void;
  onProgressChange: (progress: SkillProgress[]) => void;
  onSyncMerged: (merged: {
    children: ChildProfile[];
    progress: SkillProgress[];
    mergedCount: number;
  }) => void;
  onLoadSeedClassroom: () => void;
  onClearClassroom: () => void;
  onSwitchToChildPod: () => void;
  onSaveAssessment?: (record: AssessmentRecord) => void;
  renderEgraTab?: () => React.ReactNode;
  renderVoiceTab?: () => React.ReactNode;
  renderTeaTab?: () => React.ReactNode;
  renderPrintTab?: () => React.ReactNode;
}

const TEACHER_TABS: ReadonlyArray<{ id: TeacherTabId; label: string }> = [
  { id: 'tarl', label: 'TaRL' },
  { id: 'spot_check', label: 'Spot-Check' },
  { id: 'qr_sync', label: 'QR Sync' },
  { id: 'egra', label: 'EGRA/EGMA' },
  { id: 'voice', label: 'Voice Studio' },
  { id: 'roster', label: 'Roster' },
  { id: 'tea', label: 'TEA Judge Hub' },
  { id: 'print', label: 'Print Kit' },
];

/**
 * PIN-gated Teacher Command Center Shell:
 * - Protects classroom controls behind `settings.teacherPin`
 * - Shows a non-blocking dismissible banner when still using default PIN `'1234'`
 * - Hosts TaRL Copilot, 15s Spot-Check Queue, Bidirectional QR Sync, Roster Manager,
 *   EGRA/EGMA Assessor, Teacher Voice Studio, Appendix C TEA Judge Hub, and Print Kit.
 */
export function TeacherShell({
  childrenList,
  progress,
  assessments,
  activeLanguage,
  activePodId,
  settings,
  store,
  todayIso,
  onLanguageChange,
  onPodChange,
  onSettingsChange,
  onChildrenChange,
  onProgressChange,
  onSyncMerged,
  onLoadSeedClassroom,
  onClearClassroom,
  onSwitchToChildPod,
  onSaveAssessment,
  renderEgraTab,
  renderVoiceTab,
  renderTeaTab,
  renderPrintTab,
}: TeacherShellProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TeacherTabId>('tarl');
  const [pinBannerDismissed, setPinBannerDismissed] = useState(false);

  const [localChildren, setLocalChildren] = useState<ChildProfile[]>(childrenList);
  const [localProgress, setLocalProgress] = useState<SkillProgress[]>(progress);
  const [localAssessments, setLocalAssessments] = useState<AssessmentRecord[]>(assessments);
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);

  useEffect(() => {
    setLocalChildren(childrenList);
  }, [childrenList]);

  useEffect(() => {
    setLocalProgress(progress);
  }, [progress]);

  useEffect(() => {
    setLocalAssessments(assessments);
  }, [assessments]);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const packs = useMemo(() => listLanguagePacks(), []);

  const pendingSpotChecks = useMemo(
    () => filterPendingSpotChecks(localProgress, activeLanguage),
    [localProgress, activeLanguage],
  );

  const handleUnlockSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pinInput.trim() === localSettings.teacherPin) {
      setUnlocked(true);
      setPinError(null);
      setPinInput('');
      return;
    }
    setPinError('Incorrect PIN. Please try again.');
  };

  const handleProgressChange = (nextProgress: SkillProgress[]) => {
    setLocalProgress(nextProgress);
    onProgressChange(nextProgress);
  };

  const handleChildrenChange = (nextChildren: ChildProfile[]) => {
    const remainingIds = new Set(nextChildren.map((c) => c.id));
    setLocalChildren(nextChildren);
    setLocalProgress((prev) => prev.filter((p) => remainingIds.has(p.childId)));
    setLocalAssessments((prev) => prev.filter((a) => remainingIds.has(a.childId)));
    onChildrenChange(nextChildren);
  };

  const handleSettingsChange = (nextSettings: AppSettings) => {
    setLocalSettings(nextSettings);
    onSettingsChange(nextSettings);
  };

  const handleSyncMerged = (merged: {
    children: ChildProfile[];
    progress: SkillProgress[];
    mergedCount: number;
  }) => {
    setLocalChildren(merged.children);
    setLocalProgress(merged.progress);
    onSyncMerged(merged);
  };

  const handleSaveAssessment = (record: AssessmentRecord) => {
    setLocalAssessments((prev) => {
      const idx = prev.findIndex((item) => item.id === record.id);
      return idx >= 0
        ? prev.map((item) => (item.id === record.id ? record : item))
        : [...prev, record];
    });
    void store.saveAssessment(record).catch(() => {});
    onSaveAssessment?.(record);
  };

  if (!unlocked) {
    return (
      <div className="app-shell">
        <header className="app-topbar">
          <div className="child-topbar__brand">
            <span className="child-brand-title">☀️ SOMALOOP</span>
            <span className="status-pill status-pill--warning">Teacher Gate</span>
          </div>
          <button type="button" className="btn-ochre" onClick={onSwitchToChildPod}>
            🧒 Child Pod
          </button>
        </header>

        <main className="app-main">
          <div className="card teacher-pin-card">
            <h1 className="teacher-pin-title">🔒 Teacher Copilot</h1>
            <p className="teacher-section-subtitle">
              Enter your Teacher PIN to open TaRL groups, Spot-Checks, QR Sync, and Roster
              Settings.
            </p>

            <form className="teacher-pin-form" onSubmit={handleUnlockSubmit}>
              <label className="teacher-field" htmlFor="teacher-pin-input">
                <span className="teacher-field__label">Teacher PIN</span>
                <input
                  id="teacher-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className="teacher-input"
                  placeholder="Enter Teacher PIN"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                />
              </label>

              {pinError && (
                <div className="status-pill status-pill--danger" role="alert">
                  {pinError}
                </div>
              )}

              <div className="teacher-pin-actions">
                <button type="submit" className="btn-primary">
                  Unlock
                </button>
                <button type="button" onClick={onSwitchToChildPod}>
                  ← Back to Child Pod
                </button>
              </div>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-topbar teacher-topbar">
        <div className="child-topbar__brand">
          <span className="child-brand-title">☀️ SOMALOOP</span>
          <span className="status-pill status-pill--success">Teacher Copilot</span>
        </div>

        <div className="child-topbar__controls">
          <label className="child-select-label">
            <span className="sr-only">Select Language</span>
            <select
              aria-label="Select Language"
              className="child-select"
              value={activeLanguage}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
            >
              {packs.map((pack) => (
                <option key={pack.code} value={pack.code}>
                  {pack.name}
                  {pack.reviewStatus === 'starter_community_review' ? ' (Starter)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="child-select-label">
            <span className="sr-only">Select Pod</span>
            <select
              aria-label="Select Pod"
              className="child-select"
              value={activePodId}
              onChange={(e) => onPodChange(e.target.value)}
            >
              <option value="ALL">All Pods ({localChildren.length})</option>
              {POD_IDS.map((pod) => (
                <option key={pod} value={pod}>
                  {pod}
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="btn-ochre" onClick={onSwitchToChildPod}>
            🧒 Child Pod
          </button>
        </div>
      </header>

      <main className="app-main teacher-main">
        {!localSettings.pinCustomized && !pinBannerDismissed && (
          <div className="teacher-reminder-banner" role="status">
            <span>
              Using default PIN (1234). Customize your Teacher PIN in Roster &amp; Settings.
            </span>
            <div className="teacher-reminder-actions">
              <button type="button" onClick={() => setActiveTab('roster')}>
                Open Settings
              </button>
              <button type="button" onClick={() => setPinBannerDismissed(true)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="teacher-tabs" role="tablist" aria-label="Teacher Copilot Sections">
          {TEACHER_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            const isSpotCheck = tab.id === 'spot_check';
            return (
              <button
                key={tab.id}
                id={`teacher-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`teacher-tabpanel-${tab.id}`}
                className={`teacher-tab-btn ${isSelected ? 'btn-primary teacher-tab-btn--active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.label}</span>
                {isSpotCheck && (
                  <span className="teacher-tab-badge">{pendingSpotChecks.length}</span>
                )}
              </button>
            );
          })}
        </div>

        <div
          id={`teacher-tabpanel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`teacher-tab-${activeTab}`}
          className="teacher-tabpanel"
        >
          {activeTab === 'tarl' && (
            <TarlDashboard
              childrenList={localChildren}
              progress={localProgress}
              assessments={localAssessments}
              activeLanguage={activeLanguage}
            />
          )}

          {activeTab === 'spot_check' && (
            <SpotCheckQueue
              childrenList={localChildren}
              progress={localProgress}
              activeLanguage={activeLanguage}
              activePodId={activePodId}
              store={store}
              todayIso={todayIso}
              onProgressChange={handleProgressChange}
            />
          )}

          {activeTab === 'qr_sync' && (
            <QrSyncPanel
              childrenList={localChildren}
              progress={localProgress}
              activePodId={activePodId}
              store={store}
              onSyncMerged={handleSyncMerged}
            />
          )}

          {activeTab === 'egra' &&
            (renderEgraTab ? (
              renderEgraTab()
            ) : (
              <EgraAssessor
                childrenList={localChildren}
                assessments={localAssessments}
                activeLanguage={activeLanguage}
                onSaveAssessment={handleSaveAssessment}
              />
            ))}

          {activeTab === 'voice' &&
            (renderVoiceTab ? (
              renderVoiceTab()
            ) : (
              <VoicePackStudio activeLanguage={activeLanguage} store={store} />
            ))}

          {activeTab === 'roster' && (
            <RosterManager
              childrenList={localChildren}
              progress={localProgress}
              settings={localSettings}
              store={store}
              todayIso={todayIso}
              onChildrenChange={handleChildrenChange}
              onProgressChange={handleProgressChange}
              onSettingsChange={handleSettingsChange}
              onLoadSeedClassroom={onLoadSeedClassroom}
              onClearClassroom={onClearClassroom}
            />
          )}

          {activeTab === 'tea' &&
            (renderTeaTab ? renderTeaTab() : <TeaSimulator />)}

          {activeTab === 'print' &&
            (renderPrintTab ? (
              renderPrintTab()
            ) : (
              <PrintKitView
                childrenList={localChildren}
                activeLanguage={activeLanguage}
              />
            ))}
        </div>
      </main>
    </div>
  );
}
