import { useEffect, useMemo, useState } from 'react';
import { playPromptAudio } from '../../audio/audioEngine';
import { listLanguagePacks } from '../../data/languagePacks';
import { getDailyTechState } from '../../engines/masteryEngine';
import type { SomaLoopStore } from '../../storage/db';
import {
  BADGE_ANIMALS,
  BADGE_COLORS,
  POD_IDS,
  type BadgeAnimal,
  type BadgeColor,
  type ChildProfile,
  type LanguageCode,
} from '../../types/domain';
import { TeacherPinUnlockBox } from './TeacherPinUnlockBox';

export interface ChildPodLoginProps {
  childrenList: ChildProfile[];
  activePodId: string;
  activeLanguage: LanguageCode;
  todayIso: string;
  teacherPin?: string;
  onSelectChild: (child: ChildProfile) => void;
  onChangePod: (podId: string) => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onRequestTeacherMode: () => void;
  onTeacherUnlockChild?: (childId: string) => void;
  store?: SomaLoopStore;
}

const WELCOME_PROMPTS: Record<LanguageCode, string> = {
  'en-NG': 'Choose your picture badge to start learning!',
  'yo-NG': 'Tẹ àwòrán ẹranko àti àwọ̀ rẹ láti bẹ̀rẹ̀!',
  'ha-NG': 'Danna hoton dabba da launin ka don farawa!',
  'rw-RW': 'Kanda ku nyamaswa yawe n ibara utangire kwiga!',
  'sw-KE': 'Gusa mnyama na rangi yako kuanza kujifunza!',
};

const FALLBACK_AUDIO_STORE = {
  getTeacherVoiceBlob: async () => undefined,
} as unknown as SomaLoopStore;

/** Resolves a learner's animal and colorblind-safe color metadata with safe defaults. */
export function resolveChildBadge(
  badgeAnimal: string,
  badgeColor: string,
): { animal: BadgeAnimal; color: BadgeColor } {
  const animal = BADGE_ANIMALS.find((a) => a.id === badgeAnimal) ?? BADGE_ANIMALS[0];
  const color = BADGE_COLORS.find((c) => c.id === badgeColor) ?? BADGE_COLORS[0];
  return { animal, color };
}

/**
 * 3-second zero-reading child pod login:
 * - Filters by activePodId ('ALL' shows entire roster)
 * - Uses 1-tap badge grid when <=12 children are visible
 * - Uses 2-step Color -> Animal picker when >12 children are visible
 * - Blocks children who reached the 60-minute daily cap (3,600s)
 */
export function ChildPodLogin({
  childrenList,
  activePodId,
  activeLanguage,
  todayIso,
  teacherPin,
  onSelectChild,
  onChangePod,
  onChangeLanguage,
  onRequestTeacherMode,
  onTeacherUnlockChild,
  store,
}: ChildPodLoginProps) {
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [lockedChildId, setLockedChildId] = useState<string | null>(null);

  const packs = useMemo(() => listLanguagePacks(), []);

  const filteredChildren = useMemo(
    () =>
      activePodId === 'ALL'
        ? childrenList
        : childrenList.filter((child) => child.podId === activePodId),
    [childrenList, activePodId],
  );

  const lockedChild = useMemo(() => {
    if (!lockedChildId) return null;
    const match = childrenList.find((c) => c.id === lockedChildId);
    if (!match) return null;
    return getDailyTechState(match, todayIso).status === 'hard_locked' ? match : null;
  }, [childrenList, lockedChildId, todayIso]);

  const useTwoStepPicker = filteredChildren.length > 12;

  useEffect(() => {
    setSelectedColorId(null);
    setLockedChildId(null);
  }, [activePodId, useTwoStepPicker]);

  const handlePlayWelcome = () => {
    void playPromptAudio({
      promptKey: `${activeLanguage}::pod-welcome`,
      spokenText: WELCOME_PROMPTS[activeLanguage] ?? WELCOME_PROMPTS['en-NG'],
      languageCode: activeLanguage,
      store: store ?? FALLBACK_AUDIO_STORE,
    });
  };

  useEffect(() => {
    handlePlayWelcome();
  }, [activeLanguage]);

  const handleBadgeTap = (child: ChildProfile) => {
    const tech = getDailyTechState(child, todayIso);
    if (tech.status === 'hard_locked') {
      setLockedChildId(child.id);
      return;
    }
    setLockedChildId(null);
    onSelectChild(child);
  };

  const renderBadgeButton = (child: ChildProfile) => {
    const { animal, color } = resolveChildBadge(child.badgeAnimal, child.badgeColor);
    const tech = getDailyTechState(child, todayIso);
    const isLocked = tech.status === 'hard_locked';

    return (
      <button
        key={child.id}
        type="button"
        aria-disabled={isLocked}
        className={`btn-child touch-target-child child-badge-card badge-pattern-${color.pattern} ${
          isLocked ? 'child-badge-card--locked' : ''
        }`}
        style={{ backgroundColor: color.hex, borderColor: '#141B24' }}
        onClick={() => handleBadgeTap(child)}
      >
        <span className="child-badge-card__emoji" aria-hidden="true">
          {animal.emoji}
        </span>
        <span className="child-badge-card__name">{child.displayName}</span>
        <span className="child-badge-card__meta">
          {animal.label} · {color.label}
        </span>
        {isLocked ? (
          <span className="child-badge-card__lock">🔒 60m Done Today — Ask Teacher</span>
        ) : tech.status === 'soft_warning' ? (
          <span className="child-badge-card__tag">⏱ {Math.floor(tech.secondsUsed / 60)}m</span>
        ) : null}
      </button>
    );
  };

  const selectedColorMeta = BADGE_COLORS.find((c) => c.id === selectedColorId);
  const colorFilteredChildren = selectedColorId
    ? filteredChildren.filter(
        (c) => resolveChildBadge(c.badgeAnimal, c.badgeColor).color.id === selectedColorId,
      )
    : [];

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="child-topbar__brand">
          <span className="child-brand-title">☀️ SOMALOOP</span>
          <span className="status-pill status-pill--info">Pod Mode</span>
        </div>

        <div className="child-topbar__controls">
          <label className="child-select-label">
            <span className="sr-only">Select Pod</span>
            <select
              aria-label="Select Pod"
              className="child-select"
              value={activePodId}
              onChange={(e) => onChangePod(e.target.value)}
            >
              <option value="ALL">All Class ({childrenList.length})</option>
              {POD_IDS.map((pod) => (
                <option key={pod} value={pod}>
                  {pod}
                </option>
              ))}
            </select>
          </label>

          <label className="child-select-label">
            <span className="sr-only">Select Language</span>
            <select
              aria-label="Select Language"
              className="child-select"
              value={activeLanguage}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            >
              {packs.map((pack) => (
                <option key={pack.code} value={pack.code}>
                  {pack.name}
                  {pack.reviewStatus === 'starter_community_review' ? ' (Starter)' : ''}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="btn-ochre touch-target-child"
            onClick={onRequestTeacherMode}
          >
            🔒 Teacher Mode
          </button>
        </div>
      </header>

      <main className="app-main">
        <div className="child-login-banner card">
          <div>
            {!useTwoStepPicker ? (
              <h1 className="child-login-title">Tap your badge to start!</h1>
            ) : selectedColorId === null ? (
              <h1 className="child-login-title">Tap your color</h1>
            ) : (
              <h1 className="child-login-title">
                Tap your animal ({selectedColorMeta?.label})
              </h1>
            )}
            <p className="child-login-subtitle">
              {WELCOME_PROMPTS[activeLanguage] ?? WELCOME_PROMPTS['en-NG']}
            </p>
          </div>

          <button
            type="button"
            className="btn-child btn-primary touch-target-child"
            onClick={handlePlayWelcome}
          >
            🔊 Listen
          </button>
        </div>

        {lockedChild && (
          <div className="child-locked-banner" role="alert">
            <div className="status-pill status-pill--danger child-locked-alert">
              🔒 {lockedChild.displayName}: 60m Done Today — Ask Teacher
            </div>
            <TeacherPinUnlockBox
              inputId="pod-unlock-pin"
              teacherPin={teacherPin}
              resetKey={lockedChild.id}
              errorRole="status"
              onUnlock={() => {
                const unlockedId = lockedChild.id;
                setLockedChildId(null);
                onTeacherUnlockChild?.(unlockedId);
              }}
            />
          </div>
        )}

        {filteredChildren.length === 0 ? (
          <div className="card child-empty-state">
            <p>
              No learners found in <strong>{activePodId}</strong>. Select{' '}
              <strong>All Class</strong> or open <strong>Teacher Mode</strong> to add learners.
            </p>
          </div>
        ) : !useTwoStepPicker ? (
          <div className="badge-grid" aria-label="Child Picture Badges">
            {filteredChildren.map(renderBadgeButton)}
          </div>
        ) : selectedColorId === null ? (
          <div className="color-picker-grid" aria-label="Color Picker">
            {BADGE_COLORS.map((color) => {
              const count = filteredChildren.filter(
                (c) => resolveChildBadge(c.badgeAnimal, c.badgeColor).color.id === color.id,
              ).length;
              return (
                <button
                  key={color.id}
                  type="button"
                  disabled={count === 0}
                  className={`btn-child touch-target-child child-color-card badge-pattern-${color.pattern}`}
                  style={{ backgroundColor: color.hex, borderColor: '#141B24' }}
                  onClick={() => setSelectedColorId(color.id)}
                >
                  <span className="child-color-card__label">{color.label}</span>
                  <span className="child-color-card__count">
                    {color.pattern} · {count} learners
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div>
            <div className="child-step-actions">
              <button
                type="button"
                className="btn-child touch-target-child"
                onClick={() => setSelectedColorId(null)}
              >
                ← Back to colors
              </button>
            </div>
            <div className="badge-grid" aria-label="Animal Picker">
              {colorFilteredChildren.map(renderBadgeButton)}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
