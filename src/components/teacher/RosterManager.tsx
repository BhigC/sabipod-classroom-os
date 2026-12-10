import { useMemo, useState, type FormEvent } from 'react';
import { listLanguagePacks } from '../../data/languagePacks';
import { HARD_LOCK_SEC } from '../../engines/masteryEngine';
import type { SomaLoopStore } from '../../storage/db';
import {
  POD_IDS,
  getAllBadgeCombinations,
  isValidPodId,
  type AppSettings,
  type ChildProfile,
  type LanguageCode,
  type SkillProgress,
} from '../../types/domain';
import { resolveChildBadge } from '../child/ChildPodLogin';

export interface RosterManagerProps {
  childrenList: ChildProfile[];
  progress?: SkillProgress[];
  settings: AppSettings;
  store: SomaLoopStore;
  todayIso?: string;
  onChildrenChange: (children: ChildProfile[]) => void;
  onProgressChange?: (progress: SkillProgress[]) => void;
  onSettingsChange: (settings: AppSettings) => void;
  onLoadSeedClassroom: () => void;
  onClearClassroom: () => void;
}

function generateNextChildId(childrenList: ChildProfile[]): string {
  let maxNum = 0;
  for (const child of childrenList) {
    const match = /^CL1-(\d+)$/.exec(child.id);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  const nextNum = Math.max(maxNum + 1, childrenList.length + 1);
  return `CL1-${String(nextNum).padStart(2, '0')}`;
}

/**
 * Classroom Roster & Teacher Settings Manager:
 * - Add child (first name / nickname only — zero surnames), auto-assigning first unused badge
 * - Reassign pods and delete learners with inline confirmation
 * - Customize 4–8 digit Teacher PIN, toggle Demo Spaced Mode, and load/clear classroom presets
 */
export function RosterManager({
  childrenList,
  progress,
  settings,
  store,
  todayIso = new Date().toISOString().slice(0, 10),
  onChildrenChange,
  onProgressChange,
  onSettingsChange,
  onLoadSeedClassroom,
  onClearClassroom,
}: RosterManagerProps) {
  const packs = useMemo(() => listLanguagePacks(), []);
  const [displayName, setDisplayName] = useState('');
  const [newPodId, setNewPodId] = useState<string>(() =>
    isValidPodId(settings.activePodId) ? settings.activePodId : 'POD-1',
  );
  const [newLanguage, setNewLanguage] = useState<LanguageCode>(settings.activeLanguage);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [rosterNotice, setRosterNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const [pinDraft, setPinDraft] = useState('');
  const [pinNotice, setPinNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const nextAvailableBadge = useMemo(() => {
    const used = new Set(childrenList.map((c) => `${c.badgeAnimal}::${c.badgeColor}`));
    return getAllBadgeCombinations().find(
      ({ animal, color }) => !used.has(`${animal.id}::${color.id}`),
    );
  }, [childrenList]);

  const handleAddChild = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setRosterNotice({
        kind: 'error',
        text: 'Please enter a first name or classroom nickname.',
      });
      return;
    }
    if (!nextAvailableBadge) {
      setRosterNotice({
        kind: 'error',
        text: 'Maximum 80 unique badges reached. Delete an inactive learner first.',
      });
      return;
    }

    const newChild: ChildProfile = {
      id: generateNextChildId(childrenList),
      displayName: trimmed,
      podId: newPodId,
      badgeAnimal: nextAvailableBadge.animal.id,
      badgeColor: nextAvailableBadge.color.id,
      preferredLanguage: newLanguage,
      dailyTechSeconds: {},
      createdAt: new Date().toISOString(),
    };

    const nextChildren = [...childrenList, newChild];
    onChildrenChange(nextChildren);
    setDisplayName('');
    setRosterNotice({
      kind: 'success',
      text: `Added ${newChild.displayName} (${nextAvailableBadge.animal.label} · ${nextAvailableBadge.color.label}) to ${newPodId}.`,
    });

    void store.saveChild(newChild).catch(() => {
      setRosterNotice({
        kind: 'error',
        text: 'Could not persist new learner to offline IndexedDB store.',
      });
    });
  };

  const handlePodReassign = (child: ChildProfile, targetPodId: string) => {
    const updated: ChildProfile = { ...child, podId: targetPodId };
    const nextChildren = childrenList.map((c) => (c.id === child.id ? updated : c));
    onChildrenChange(nextChildren);
    setRosterNotice({
      kind: 'success',
      text: `Moved ${child.displayName} to ${targetPodId}.`,
    });

    void store.saveChild(updated).catch(() => {
      setRosterNotice({
        kind: 'error',
        text: 'Could not save pod reassignment to offline store.',
      });
    });
  };

  const handleConfirmDelete = (child: ChildProfile) => {
    const nextChildren = childrenList.filter((c) => c.id !== child.id);
    setPendingDeleteId(null);
    onChildrenChange(nextChildren);
    if (progress && onProgressChange) {
      onProgressChange(progress.filter((p) => p.childId !== child.id));
    }
    setRosterNotice({
      kind: 'success',
      text: `Removed ${child.displayName} (${child.id}) from roster.`,
    });

    void store.deleteChild(child.id).catch(() => {
      setRosterNotice({
        kind: 'error',
        text: 'Could not remove learner from offline store.',
      });
    });
  };

  const handleResetDailyTimer = (child: ChildProfile) => {
    const updated: ChildProfile = {
      ...child,
      dailyTechSeconds: {
        ...child.dailyTechSeconds,
        [todayIso]: 0,
      },
    };
    const nextChildren = childrenList.map((c) => (c.id === child.id ? updated : c));
    onChildrenChange(nextChildren);
    setRosterNotice({
      kind: 'success',
      text: `Reset today's tablet timer for ${child.displayName}.`,
    });

    void store.saveChild(updated).catch(() => {
      setRosterNotice({
        kind: 'error',
        text: 'Could not save timer reset to offline store.',
      });
    });
  };

  const handleSavePin = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = pinDraft.trim();
    if (!/^\d{4,8}$/.test(cleaned)) {
      setPinNotice({
        kind: 'error',
        text: 'Teacher PIN must be 4 to 8 digits.',
      });
      return;
    }

    const nextSettings: AppSettings = {
      ...settings,
      teacherPin: cleaned,
      pinCustomized: true,
    };
    onSettingsChange(nextSettings);
    setPinDraft('');
    setPinNotice({
      kind: 'success',
      text: '✓ Custom Teacher PIN saved.',
    });

    void store.saveSettings(nextSettings).catch(() => {
      setPinNotice({
        kind: 'error',
        text: 'Could not save Teacher PIN to offline store.',
      });
    });
  };

  const handleToggleDemoSpaced = (checked: boolean) => {
    const nextSettings: AppSettings = {
      ...settings,
      demoSpacedMode: checked,
    };
    onSettingsChange(nextSettings);

    void store.saveSettings(nextSettings).catch(() => {
      setPinNotice({
        kind: 'error',
        text: 'Could not save Demo Spaced Mode setting.',
      });
    });
  };

  return (
    <section className="teacher-section" aria-label="Roster and Settings">
      <div className="roster-layout-grid">
        <article className="card">
          <h2 className="teacher-section-title">Add Learner</h2>
          <p className="teacher-privacy-note">
            Privacy rule: First name or classroom nickname only — never enter surnames or family
            details.
          </p>

          <form className="roster-add-form" onSubmit={handleAddChild}>
            <label className="teacher-field" htmlFor="new-child-name">
              <span className="teacher-field__label">First Name / Nickname</span>
              <input
                id="new-child-name"
                type="text"
                className="teacher-input"
                placeholder="e.g. Amina"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>

            <div className="roster-add-row">
              <label className="teacher-field" htmlFor="new-child-pod">
                <span className="teacher-field__label">Assign Pod</span>
                <select
                  id="new-child-pod"
                  className="child-select"
                  value={newPodId}
                  onChange={(e) => setNewPodId(e.target.value)}
                >
                  {POD_IDS.map((pod) => (
                    <option key={pod} value={pod}>
                      {pod}
                    </option>
                  ))}
                </select>
              </label>

              <label className="teacher-field" htmlFor="new-child-lang">
                <span className="teacher-field__label">Preferred Language</span>
                <select
                  id="new-child-lang"
                  className="child-select"
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value as LanguageCode)}
                >
                  {packs.map((pack) => (
                    <option key={pack.code} value={pack.code}>
                      {pack.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {nextAvailableBadge && (
              <div className="roster-badge-preview">
                <span>Next auto-assigned badge:</span>
                <span
                  className={`child-mini-badge teacher-mini-badge badge-pattern-${nextAvailableBadge.color.pattern}`}
                  style={{ backgroundColor: nextAvailableBadge.color.hex }}
                  aria-hidden="true"
                >
                  {nextAvailableBadge.animal.emoji}
                </span>
                <strong>
                  {nextAvailableBadge.animal.label} · {nextAvailableBadge.color.label}
                </strong>
              </div>
            )}

            <button type="submit" className="btn-primary">
              + Add Child
            </button>
          </form>

          {rosterNotice && (
            <div
              role={rosterNotice.kind === 'error' ? 'alert' : 'status'}
              className={`status-pill roster-notice ${
                rosterNotice.kind === 'error' ? 'status-pill--danger' : 'status-pill--success'
              }`}
            >
              {rosterNotice.text}
            </div>
          )}
        </article>

        <article className="card">
          <h2 className="teacher-section-title">Teacher &amp; Demo Settings</h2>

          <form className="roster-pin-form" onSubmit={handleSavePin}>
            <label className="teacher-field" htmlFor="new-teacher-pin">
              <span className="teacher-field__label">New Teacher PIN (4–8 digits)</span>
              <input
                id="new-teacher-pin"
                type="password"
                inputMode="numeric"
                className="teacher-input"
                placeholder="Enter 4–8 digit PIN"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
              />
            </label>
            <button type="submit" className="btn-primary">
              Save PIN
            </button>
          </form>

          {pinNotice && (
            <div
              role={pinNotice.kind === 'error' ? 'alert' : 'status'}
              className={`status-pill roster-notice ${
                pinNotice.kind === 'error' ? 'status-pill--danger' : 'status-pill--success'
              }`}
            >
              {pinNotice.text}
            </div>
          )}

          <label className="roster-checkbox-row">
            <input
              type="checkbox"
              checked={settings.demoSpacedMode}
              onChange={(e) => handleToggleDemoSpaced(e.target.checked)}
            />
            <span>Demo Spaced Mode (1-min spacing for same-day demos)</span>
          </label>

          <div className="roster-classroom-actions">
            <button type="button" className="btn-ochre" onClick={onLoadSeedClassroom}>
              Load Sample 12-Child Nigerian Classroom
            </button>
            <button type="button" onClick={onClearClassroom}>
              Start Empty Class
            </button>
          </div>
        </article>
      </div>

      <article className="card">
        <h3 className="teacher-section-title">
          Classroom Roster ({childrenList.length} / 80 unique badges)
        </h3>

        {childrenList.length === 0 ? (
          <p className="teacher-empty-note">
            No learners in this classroom yet. Add a child above or load the 12-child sample
            classroom.
          </p>
        ) : (
          <div className="roster-list">
            {childrenList.map((child) => {
              const { animal, color } = resolveChildBadge(child.badgeAnimal, child.badgeColor);
              const confirmingDelete = pendingDeleteId === child.id;
              const usedTodaySec = child.dailyTechSeconds[todayIso] ?? 0;
              return (
                <div
                  key={child.id}
                  className="roster-row"
                  data-testid={`roster-row-${child.id}`}
                >
                  <div className="roster-row__identity">
                    <span
                      className={`child-mini-badge badge-pattern-${color.pattern}`}
                      style={{ backgroundColor: color.hex }}
                      aria-hidden="true"
                    >
                      {animal.emoji}
                    </span>
                    <div>
                      <div className="roster-row__name">{child.displayName}</div>
                      <div className="roster-row__meta">
                        {child.id} · {animal.label} · {color.label}
                        {usedTodaySec > 0 && (
                          <>
                            {' · '}
                            {usedTodaySec >= HARD_LOCK_SEC
                              ? `🔒 ${Math.floor(usedTodaySec / 60)}m (Locked)`
                              : `${Math.floor(usedTodaySec / 60)}m today`}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="roster-row__controls">
                    <select
                      aria-label={`Pod for ${child.displayName}`}
                      className="child-select"
                      value={child.podId}
                      onChange={(e) => handlePodReassign(child, e.target.value)}
                    >
                      {POD_IDS.map((pod) => (
                        <option key={pod} value={pod}>
                          {pod}
                        </option>
                      ))}
                    </select>

                    {usedTodaySec > 0 && (
                      <button
                        type="button"
                        onClick={() => handleResetDailyTimer(child)}
                      >
                        Reset Today&apos;s Timer
                      </button>
                    )}

                    {confirmingDelete ? (
                      <div className="roster-delete-confirm">
                        <button
                          type="button"
                          className="btn-ochre"
                          onClick={() => handleConfirmDelete(child)}
                        >
                          Confirm Delete
                        </button>
                        <button type="button" onClick={() => setPendingDeleteId(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setPendingDeleteId(child.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </article>
    </section>
  );
}
