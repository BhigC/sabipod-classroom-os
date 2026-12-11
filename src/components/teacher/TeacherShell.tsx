import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { listLanguagePacks } from '../../data/languagePacks';
import type { SabiPodStore } from '../../storage/db';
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
  store: SabiPodStore;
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
  const [gateMode, setGateMode] = useState<'unlock' | 'create' | 'recover'>('unlock');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [recoveryChallenge, setRecoveryChallenge] = useState<{ a: number; b: number }>({
    a: 7,
    b: 8,
  });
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

  const openRecoveryMode = () => {
    const a = 6 + Math.floor(Math.random() * 4); // 6..9
    const b = 6 + Math.floor(Math.random() * 4); // 6..9
    setRecoveryChallenge({ a, b });
    setRecoveryAnswer('');
    setNewPinInput('');
    setConfirmPinInput('');
    setPinError(null);
    setGateMode('recover');
  };

  const openCreatePinMode = () => {
    setNewPinInput('');
    setConfirmPinInput('');
    setPinError(null);
    setGateMode('create');
  };

  const saveNewPinAndUnlock = async (cleanedPin: string) => {
    const nextSettings: AppSettings = {
      ...localSettings,
      teacherPin: cleanedPin,
      pinCustomized: true,
    };
    try {
      await store.saveSettings(nextSettings);
      handleSettingsChange(nextSettings);
      setUnlocked(true);
      setPinError(null);
      setPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
      setRecoveryAnswer('');
      setGateMode('unlock');
    } catch {
      setPinError('Could not save your new Teacher PIN offline. Please try again.');
    }
  };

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

  const handleCreatePinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = newPinInput.trim();
    if (!/^\d{4,8}$/.test(cleaned)) {
      setPinError('Teacher PIN must be 4 to 8 digits.');
      return;
    }
    if (cleaned !== confirmPinInput.trim()) {
      setPinError('PINs do not match. Please enter the same PIN twice.');
      return;
    }
    void saveNewPinAndUnlock(cleaned);
  };

  const handleRecoverPinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const expected = recoveryChallenge.a * recoveryChallenge.b;
    if (Number.parseInt(recoveryAnswer.trim(), 10) !== expected) {
      setPinError('Adult math check is incorrect. Please check your answer and try again.');
      return;
    }
    const cleaned = newPinInput.trim();
    if (!/^\d{4,8}$/.test(cleaned)) {
      setPinError('New Teacher PIN must be 4 to 8 digits.');
      return;
    }
    if (cleaned !== confirmPinInput.trim()) {
      setPinError('PINs do not match. Please enter the same PIN twice.');
      return;
    }
    void saveNewPinAndUnlock(cleaned);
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
            <span className="child-brand-title">☀️ SABIPOD</span>
            <span className="status-pill status-pill--warning">Teacher Gate</span>
          </div>
          <button type="button" className="btn-ochre" onClick={onSwitchToChildPod}>
            🧒 Child Pod
          </button>
        </header>

        <main className="app-main">
          <div className="card teacher-pin-card">
            {gateMode === 'unlock' && (
              <>
                <h1 className="teacher-pin-title">🔒 Teacher Copilot</h1>
                <p className="teacher-section-subtitle">
                  Enter your Teacher PIN to open TaRL groups, Spot-Checks, QR Sync, and Roster
                  Settings.
                </p>

                {!localSettings.pinCustomized && (
                  <p className="teacher-pin-hint" role="note">
                    First time? Default PIN is <strong>1234</strong> — or tap{' '}
                    <strong>Create My PIN</strong> below.
                  </p>
                )}

                <form className="teacher-pin-form" onSubmit={handleUnlockSubmit}>
                  <label className="teacher-field" htmlFor="teacher-pin-input">
                    <span className="teacher-field__label">Teacher PIN</span>
                    <input
                      id="teacher-pin-input"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder={
                        localSettings.pinCustomized ? 'Enter your Teacher PIN' : 'Default PIN: 1234'
                      }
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
                    {!localSettings.pinCustomized && (
                      <button type="button" className="btn-ochre" onClick={openCreatePinMode}>
                        Create My PIN
                      </button>
                    )}
                    <button type="button" onClick={openRecoveryMode}>
                      Forgot PIN?
                    </button>
                    <button type="button" onClick={onSwitchToChildPod}>
                      ← Back to Child Pod
                    </button>
                  </div>
                </form>
              </>
            )}

            {gateMode === 'create' && (
              <>
                <h1 className="teacher-pin-title">🔑 Create Your Teacher PIN</h1>
                <p className="teacher-section-subtitle">
                  Choose a 4–8 digit PIN to protect your Teacher Copilot from 6-year-old pupils.
                  Saved offline on this device.
                </p>

                <form className="teacher-pin-form" onSubmit={handleCreatePinSubmit}>
                  <label className="teacher-field" htmlFor="create-teacher-pin">
                    <span className="teacher-field__label">New Teacher PIN (4–8 digits)</span>
                    <input
                      id="create-teacher-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder="Enter 4–8 digit PIN"
                      value={newPinInput}
                      onChange={(e) => setNewPinInput(e.target.value)}
                    />
                  </label>

                  <label className="teacher-field" htmlFor="confirm-teacher-pin">
                    <span className="teacher-field__label">Confirm Teacher PIN</span>
                    <input
                      id="confirm-teacher-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder="Re-enter your PIN"
                      value={confirmPinInput}
                      onChange={(e) => setConfirmPinInput(e.target.value)}
                    />
                  </label>

                  {pinError && (
                    <div className="status-pill status-pill--danger" role="alert">
                      {pinError}
                    </div>
                  )}

                  <div className="teacher-pin-actions">
                    <button type="submit" className="btn-primary">
                      Save PIN &amp; Unlock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPinError(null);
                        setGateMode('unlock');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </>
            )}

            {gateMode === 'recover' && (
              <>
                <h1 className="teacher-pin-title">🛟 Offline PIN Recovery</h1>
                <p className="teacher-section-subtitle">
                  No internet needed and all pupil records stay safe. Solve the adult math check
                  below to set a new Teacher PIN.
                </p>

                <form className="teacher-pin-form" onSubmit={handleRecoverPinSubmit}>
                  <label className="teacher-field" htmlFor="recovery-math-answer">
                    <span className="teacher-field__label">
                      Adult Check: What is {recoveryChallenge.a} × {recoveryChallenge.b}?
                    </span>
                    <input
                      id="recovery-math-answer"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder="Enter the answer"
                      value={recoveryAnswer}
                      onChange={(e) => setRecoveryAnswer(e.target.value)}
                    />
                  </label>

                  <label className="teacher-field" htmlFor="recover-new-pin">
                    <span className="teacher-field__label">New Teacher PIN (4–8 digits)</span>
                    <input
                      id="recover-new-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder="Enter new 4–8 digit PIN"
                      value={newPinInput}
                      onChange={(e) => setNewPinInput(e.target.value)}
                    />
                  </label>

                  <label className="teacher-field" htmlFor="recover-confirm-pin">
                    <span className="teacher-field__label">Confirm New PIN</span>
                    <input
                      id="recover-confirm-pin"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      className="teacher-input"
                      placeholder="Re-enter new PIN"
                      value={confirmPinInput}
                      onChange={(e) => setConfirmPinInput(e.target.value)}
                    />
                  </label>

                  {pinError && (
                    <div className="status-pill status-pill--danger" role="alert">
                      {pinError}
                    </div>
                  )}

                  <div className="teacher-pin-actions">
                    <button type="submit" className="btn-primary">
                      Reset PIN &amp; Unlock
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPinError(null);
                        setGateMode('unlock');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="app-topbar teacher-topbar">
        <div className="child-topbar__brand">
          <span className="child-brand-title">☀️ SABIPOD</span>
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
