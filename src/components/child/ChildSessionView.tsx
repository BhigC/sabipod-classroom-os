import { useEffect, useMemo, useRef, useState } from 'react';
import { getLanguagePack, type LiteracyItem, type NumeracyItem, type SkillDefinition } from '../../data/languagePacks';
import {
  HARD_LOCK_SEC,
  ROTATION_PROMPT_SEC,
  SOFT_WARNING_SEC,
  evaluateTapBehavior,
  getDailyTechState,
  getUnlockedMaxTier,
  recordSkillSession,
} from '../../engines/masteryEngine';
import type { SomaLoopStore } from '../../storage/db';
import {
  resolveLanguageScope,
  type ChildProfile,
  type Domain,
  type LanguageCode,
  type SkillProgress,
} from '../../types/domain';
import { resolveChildBadge } from './ChildPodLogin';
import { LiteracyActivity } from './LiteracyActivity';
import { NumeracyActivity } from './NumeracyActivity';
import { OralEchoBar } from './OralEchoBar';
import { RotationCelebrationBanner, SelBreathOverlay } from './SelBreathOverlay';
import { TeacherPinUnlockBox } from './TeacherPinUnlockBox';

export interface ChildSessionViewProps {
  child: ChildProfile;
  languageCode: LanguageCode;
  progress: SkillProgress[];
  demoSpacedMode: boolean;
  store: SomaLoopStore;
  todayIso: string;
  teacherPin?: string;
  onProgressUpdated: (updated: SkillProgress) => void;
  onSecondsTick: (childId: string, addSeconds: number) => void;
  onExitChild: () => void;
  onTeacherUnlockChild?: (childId: string) => void;
}

interface CompletedRoundContext {
  skillId: string;
  preRoundProgress: SkillProgress | undefined;
  correctCount: number;
  totalCount: number;
  nowIso: string;
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildTodayNowIso(todayIso: string): string {
  const nowIso = new Date().toISOString();
  return `${todayIso}T${nowIso.slice(11)}`;
}

function pickDefaultSkillId(
  skills: ReadonlyArray<SkillDefinition<LiteracyItem> | SkillDefinition<NumeracyItem>>,
  unlockedMaxTier: number,
  progressBySkillId: Map<string, SkillProgress>,
): string {
  const unlocked = skills.filter((s) => s.tier <= unlockedMaxTier);
  const active = unlocked.find((s) => {
    const status = progressBySkillId.get(s.id)?.status;
    return status !== 'mastered' && status !== 'needs_oral_check';
  });
  if (active) return active.id;

  const nonMastered = unlocked.find((s) => progressBySkillId.get(s.id)?.status !== 'mastered');
  if (nonMastered) return nonMastered.id;

  return unlocked[0]?.id ?? skills[0]?.id ?? '';
}

function getScaffoldHint(
  domain: Domain,
  item: LiteracyItem | NumeracyItem,
): string {
  if (domain === 'literacy') {
    const lit = item as LiteracyItem;
    switch (lit.kind) {
      case 'audio_to_grapheme':
        return lit.phonemeCue;
      case 'syllable_build':
        return 'Tap Play Sound, then tap one sound card at a time in order.';
      case 'word_build':
        return `Look at the picture (${lit.pictureEmoji}), tap Play Sound, and build each letter sound.`;
      case 'micro_story':
        return 'Tap each sentence speaker button to listen again, then pick the matching picture.';
    }
  }
  const num = item as NumeracyItem;
  switch (num.kind) {
    case 'subitize_or_count':
      return 'Touch and count each dot or bean slowly one by one.';
    case 'quantity_compare':
      return 'Count the beans in the left bowl and the right bowl, then compare.';
    case 'ten_frame_bond':
      return `Count the empty boxes in the frame to reach ${num.targetSum}.`;
    case 'visual_operation':
      return 'Use the counters below the story and count carefully.';
  }
}

function getOralCue(domain: Domain, item: LiteracyItem | NumeracyItem): string {
  if (domain === 'literacy') {
    const lit = item as LiteracyItem;
    switch (lit.kind) {
      case 'audio_to_grapheme':
        return 'Say the sound you hear aloud!';
      case 'syllable_build':
      case 'word_build':
        return 'Blend and say the sounds aloud!';
      case 'micro_story':
        return 'Read one sentence from the story aloud!';
    }
  }
  return 'Say the number or answer aloud!';
}

/**
 * Learner session workspace for a single 6-to-7-year-old child:
 * - Enforces 20m rotation banner, 45m soft warning, and 60m hard lock
 * - Provides non-blocking Tier 0..3 skill picker and Literacy/Numeracy switching
 * - Coordinates anti-spam cooldown, 2-miss SEL Breath reset, and RAM-only Oral Echo
 */
export function ChildSessionView({
  child,
  languageCode,
  progress,
  demoSpacedMode,
  store,
  todayIso,
  teacherPin,
  onProgressUpdated,
  onSecondsTick,
  onExitChild,
  onTeacherUnlockChild,
}: ChildSessionViewProps) {
  const [domain, setDomain] = useState<Domain>('literacy');
  const [localProgressUpdates, setLocalProgressUpdates] = useState<Record<string, SkillProgress>>({});
  const [itemIndex, setItemIndex] = useState(0);
  const [itemSolved, setItemSolved] = useState(false);
  const [roundCompleted, setRoundCompleted] = useState(false);
  const [completedRoundContext, setCompletedRoundContext] =
    useState<CompletedRoundContext | null>(null);
  const [firstTryResults, setFirstTryResults] = useState<Array<boolean | undefined>>([]);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [sessionOralRecorded, setSessionOralRecorded] = useState(false);
  const [sessionOralFallbackNoMic, setSessionOralFallbackNoMic] = useState(false);

  const [wrongTimestampsMs, setWrongTimestampsMs] = useState<number[]>([]);
  const [consecutiveMisses, setConsecutiveMisses] = useState(0);
  const [cooldownActive, setCooldownActive] = useState(false);
  const [selOverlayOpen, setSelOverlayOpen] = useState(false);
  const [rotationDismissed, setRotationDismissed] = useState(false);

  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const propSecondsUsed = getDailyTechState(child, todayIso).secondsUsed;
  const [internalSecondsUsed, setInternalSecondsUsed] = useState(propSecondsUsed);

  useEffect(() => {
    setLocalProgressUpdates({});
    setRotationDismissed(false);
  }, [child.id]);

  useEffect(() => {
    setInternalSecondsUsed(propSecondsUsed);
  }, [child.id, todayIso, propSecondsUsed]);

  const effectiveSecondsUsed = Math.max(propSecondsUsed, internalSecondsUsed);
  const isHardLocked = effectiveSecondsUsed >= HARD_LOCK_SEC;
  const showSoftWarning =
    effectiveSecondsUsed >= SOFT_WARNING_SEC && effectiveSecondsUsed < HARD_LOCK_SEC;
  const showRotationBanner =
    effectiveSecondsUsed >= ROTATION_PROMPT_SEC && !isHardLocked && !rotationDismissed;

  useEffect(() => {
    if (isHardLocked) return;
    const interval = setInterval(() => {
      setInternalSecondsUsed((prev) => prev + 1);
      onSecondsTick(child.id, 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [child.id, isHardLocked, onSecondsTick]);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        clearTimeout(cooldownTimerRef.current);
      }
    };
  }, []);

  const pack = useMemo(() => getLanguagePack(languageCode), [languageCode]);
  const { animal, color } = resolveChildBadge(child.badgeAnimal, child.badgeColor);

  const childProgress = useMemo(() => {
    const merged = new Map<string, SkillProgress>();
    for (const record of progress) {
      if (record.childId === child.id) {
        merged.set(record.key, record);
      }
    }
    for (const record of Object.values(localProgressUpdates)) {
      if (record.childId === child.id) {
        merged.set(record.key, record);
      }
    }
    return Array.from(merged.values());
  }, [progress, localProgressUpdates, child.id]);

  const languageScope = resolveLanguageScope(domain, languageCode);
  const skills: ReadonlyArray<SkillDefinition<LiteracyItem> | SkillDefinition<NumeracyItem>> =
    domain === 'literacy' ? pack.literacySkills : pack.numeracySkills;
  const unlockedMaxTier = useMemo(
    () => getUnlockedMaxTier(childProgress, domain, languageCode, pack),
    [childProgress, domain, languageCode, pack],
  );

  const progressBySkillId = useMemo(() => {
    const map = new Map<string, SkillProgress>();
    for (const p of childProgress) {
      if (p.domain === domain && p.languageScope === languageScope) {
        map.set(p.skillId, p);
      }
    }
    return map;
  }, [childProgress, domain, languageScope]);

  const [selectedSkillId, setSelectedSkillId] = useState<string>(() =>
    pickDefaultSkillId(skills, unlockedMaxTier, progressBySkillId),
  );

  // Reset skill selection cleanly when child, domain, or language changes.
  useEffect(() => {
    const nextId = pickDefaultSkillId(skills, unlockedMaxTier, progressBySkillId);
    setSelectedSkillId(nextId);
    resetRoundState();
  }, [child.id, domain, languageCode]);

  const activeSkill =
    skills.find((s) => s.id === selectedSkillId) ??
    skills.find((s) => s.tier <= unlockedMaxTier) ??
    skills[0];

  const activeProgress = progressBySkillId.get(activeSkill.id);
  const safeItemIndex = Math.min(itemIndex, Math.max(0, activeSkill.items.length - 1));
  const activeItem = activeSkill.items[safeItemIndex];

  function resetRoundState() {
    setItemIndex(0);
    setItemSolved(false);
    setRoundCompleted(false);
    setCompletedRoundContext(null);
    setFirstTryResults([]);
    setFeedbackMessage(null);
    setWrongTimestampsMs([]);
    setConsecutiveMisses(0);
    setCooldownActive(false);
    setSelOverlayOpen(false);
    setSessionOralRecorded(false);
    setSessionOralFallbackNoMic(false);
    if (cooldownTimerRef.current) {
      clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }

  const handleSelectSkill = (skillId: string) => {
    const target = skills.find((s) => s.id === skillId);
    if (!target || target.tier > unlockedMaxTier) return;
    setSelectedSkillId(skillId);
    resetRoundState();
  };

  const commitSessionRound = (resultsSnapshot: Array<boolean | undefined>) => {
    const totalCount = activeSkill.items.length;
    const correctCount = resultsSnapshot.filter((v) => v === true).length;
    const oralRecorded = Boolean(sessionOralRecorded || activeProgress?.oralAttemptRecorded);
    const oralFallback =
      sessionOralRecorded ? sessionOralFallbackNoMic : activeProgress?.oralFallbackNoMic;
    const nowIso = buildTodayNowIso(todayIso);

    setCompletedRoundContext({
      skillId: activeSkill.id,
      preRoundProgress: activeProgress,
      correctCount,
      totalCount,
      nowIso,
    });

    const updated = recordSkillSession(activeProgress, {
      childId: child.id,
      domain,
      languageCode,
      skillId: activeSkill.id,
      tier: activeSkill.tier,
      correctCount,
      totalCount,
      oralAttemptRecorded: oralRecorded,
      oralFallbackNoMic: oralFallback,
      nowIso,
      demoSpacedMode,
    });

    setLocalProgressUpdates((prev) => ({ ...prev, [updated.key]: updated }));
    void store.putSkillProgress(updated).catch(() => {});
    onProgressUpdated(updated);
  };

  const handleCorrectAttempt = () => {
    if (isHardLocked || cooldownActive || itemSolved) return;

    const nextResults = [...firstTryResults];
    if (nextResults[safeItemIndex] === undefined) {
      nextResults[safeItemIndex] = true;
    }

    setFirstTryResults(nextResults);
    setConsecutiveMisses(0);
    setItemSolved(true);
    setFeedbackMessage('✓ Great job!');

    if (safeItemIndex >= activeSkill.items.length - 1) {
      setRoundCompleted(true);
      commitSessionRound(nextResults);
    }
  };

  const handleWrongAttempt = () => {
    if (isHardLocked || cooldownActive || itemSolved) return;

    const nextResults = [...firstTryResults];
    if (nextResults[safeItemIndex] === undefined) {
      nextResults[safeItemIndex] = false;
    }
    setFirstTryResults(nextResults);

    const nowMs = Date.now();
    const nextTimestamps = [...wrongTimestampsMs, nowMs].slice(-10);
    const nextMisses = consecutiveMisses + 1;
    setWrongTimestampsMs(nextTimestamps);
    setConsecutiveMisses(nextMisses);
    setFeedbackMessage('Listen again and try another choice.');

    const behavior = evaluateTapBehavior(nextTimestamps, nextMisses);
    if (behavior.triggerCooldown) {
      setCooldownActive(true);
      if (cooldownTimerRef.current) {
        clearTimeout(cooldownTimerRef.current);
      }
      cooldownTimerRef.current = setTimeout(() => {
        setCooldownActive(false);
        cooldownTimerRef.current = null;
      }, 1500);
    }
    if (behavior.triggerSelReset) {
      setSelOverlayOpen(true);
    }
  };

  const handleNextItem = () => {
    if (safeItemIndex < activeSkill.items.length - 1) {
      setItemIndex(safeItemIndex + 1);
      setItemSolved(false);
      setFeedbackMessage(null);
      setConsecutiveMisses(0);
    }
  };

  const handleNextSkill = () => {
    const unlocked = skills.filter((s) => s.tier <= unlockedMaxTier);
    const currentPos = unlocked.findIndex((s) => s.id === activeSkill.id);
    const next = unlocked[(currentPos + 1) % unlocked.length];
    if (next) {
      handleSelectSkill(next.id);
    }
  };

  const handleOralRecorded = (result: {
    oralAttemptRecorded: true;
    oralFallbackNoMic: boolean;
  }) => {
    setSessionOralRecorded(true);
    setSessionOralFallbackNoMic(result.oralFallbackNoMic);

    // If round already finished before oral check was tapped, re-evaluate mastery promotion
    // against the pre-round snapshot without double-counting attempts or losing spacing proof.
    if (roundCompleted && completedRoundContext?.skillId === activeSkill.id) {
      const evaluated = recordSkillSession(completedRoundContext.preRoundProgress, {
        childId: child.id,
        domain,
        languageCode,
        skillId: activeSkill.id,
        tier: activeSkill.tier,
        correctCount: completedRoundContext.correctCount,
        totalCount: completedRoundContext.totalCount,
        oralAttemptRecorded: true,
        oralFallbackNoMic: result.oralFallbackNoMic,
        nowIso: completedRoundContext.nowIso,
        demoSpacedMode,
      });
      const updated: SkillProgress = {
        ...evaluated,
        updatedAt: buildTodayNowIso(todayIso),
      };
      setLocalProgressUpdates((prev) => ({ ...prev, [updated.key]: updated }));
      void store.putSkillProgress(updated).catch(() => {});
      onProgressUpdated(updated);
    }
  };

  const oralRecordedEffective = Boolean(
    sessionOralRecorded || activeProgress?.oralAttemptRecorded,
  );
  const oralFallbackEffective = sessionOralRecorded
    ? sessionOralFallbackNoMic
    : Boolean(activeProgress?.oralFallbackNoMic);

  const skillStatusIcon = (skill: SkillDefinition<unknown>) => {
    if (skill.tier > unlockedMaxTier) return '🔒';
    const status = progressBySkillId.get(skill.id)?.status;
    if (status === 'mastered') return '✓';
    if (status === 'needs_oral_check') return '🎙';
    if (status === 'practicing') return '●';
    return '○';
  };

  const firstTryCount = firstTryResults.filter((v) => v === true).length;

  return (
    <div className="app-shell">
      <header className="app-topbar child-session-topbar">
        <div className="child-session-identity">
          <span
            className={`child-mini-badge badge-pattern-${color.pattern}`}
            style={{ backgroundColor: color.hex }}
            aria-hidden="true"
          >
            {animal.emoji}
          </span>
          <div>
            <div className="child-session-name">{child.displayName}</div>
            <div className="child-session-lang">{pack.name}</div>
          </div>
        </div>

        <div className="domain-switch-group" role="group" aria-label="Learning Domain">
          <button
            type="button"
            aria-pressed={domain === 'literacy'}
            className={`btn-child touch-target-child ${domain === 'literacy' ? 'btn-primary' : ''}`}
            onClick={() => setDomain('literacy')}
          >
            📖 Literacy
          </button>
          <button
            type="button"
            aria-pressed={domain === 'numeracy'}
            className={`btn-child touch-target-child ${domain === 'numeracy' ? 'btn-primary' : ''}`}
            onClick={() => setDomain('numeracy')}
          >
            🔢 Numeracy
          </button>
        </div>

        <div className="session-progress-dots" aria-label={`Item ${safeItemIndex + 1} of ${activeSkill.items.length}`}>
          {activeSkill.items.map((it, idx) => {
            const done = idx < safeItemIndex || (idx === safeItemIndex && itemSolved);
            const current = idx === safeItemIndex;
            return (
              <span
                key={it.id}
                className={`progress-dot ${done ? 'progress-dot--done' : ''} ${
                  current ? 'progress-dot--current' : ''
                }`}
                aria-hidden="true"
              />
            );
          })}
          <span className="progress-count-label">
            {safeItemIndex + 1}/{activeSkill.items.length}
          </span>
        </div>

        <div className="session-timer-group">
          <span className="status-pill status-pill--info" data-testid="session-timer-pill">
            ⏱ {formatMmSs(effectiveSecondsUsed)} / 20:00
          </span>
          {showSoftWarning && (
            <span className="status-pill status-pill--warning" data-testid="soft-warning-pill">
              45m+ Today
            </span>
          )}
          <button
            type="button"
            className="btn-child btn-ochre touch-target-child"
            onClick={onExitChild}
          >
            Switch Child
          </button>
        </div>
      </header>

      <main className="app-main child-session-main">
        {showRotationBanner && (
          <RotationCelebrationBanner
            secondsUsed={effectiveSecondsUsed}
            onSwitchChild={onExitChild}
            onDismiss={() => setRotationDismissed(true)}
          />
        )}

        <div className="child-workspace-grid">
          <aside className="card skill-picker-sidebar" aria-label="Skill Picker">
            <h2 className="skill-picker-heading">
              {domain === 'literacy' ? 'Literacy Skills' : 'Math Skills'}
            </h2>
            {([0, 1, 2, 3] as const).map((tier) => {
              const tierSkills = skills.filter((s) => s.tier === tier);
              const isTierLocked = tier > unlockedMaxTier;
              return (
                <div key={tier} className="skill-tier-group">
                  <div className="skill-tier-label">
                    Tier {tier} {isTierLocked ? '🔒 Locked' : '✓ Open'}
                  </div>
                  <div className="skill-tier-list">
                    {tierSkills.map((skill) => {
                      const isSelected = skill.id === activeSkill.id;
                      const isLocked = skill.tier > unlockedMaxTier;
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          disabled={isLocked}
                          aria-current={isSelected ? 'true' : undefined}
                          className={`skill-picker-btn ${isSelected ? 'skill-picker-btn--active' : ''}`}
                          onClick={() => handleSelectSkill(skill.id)}
                        >
                          <span aria-hidden="true">{skillStatusIcon(skill)}</span>
                          <span className="skill-picker-btn__title">{skill.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </aside>

          <section className="card activity-stage-card">
            <div className="activity-stage-header">
              <div>
                <span className="status-pill status-pill--info">Tier {activeSkill.tier}</span>{' '}
                <strong className="activity-skill-title">{activeSkill.title}</strong>
              </div>
              {activeProgress?.status === 'needs_oral_check' && (
                <span className="status-pill status-pill--warning">
                  🎙 Ready for Teacher Spot-Check
                </span>
              )}
              {activeProgress?.status === 'mastered' && (
                <span className="status-pill status-pill--success">✓ Mastered</span>
              )}
            </div>

            {cooldownActive && (
              <div
                className="status-pill status-pill--info cooldown-banner"
                data-testid="rapid-tap-cooldown"
                role="status"
              >
                🌿 Pause a moment — listen carefully before tapping.
              </div>
            )}

            {domain === 'literacy' ? (
              <LiteracyActivity
                item={activeItem as LiteracyItem}
                languageCode={languageCode}
                store={store}
                cooldownActive={cooldownActive || isHardLocked}
                itemSolved={itemSolved}
                feedbackMessage={feedbackMessage}
                onCorrectAttempt={handleCorrectAttempt}
                onWrongAttempt={handleWrongAttempt}
              />
            ) : (
              <NumeracyActivity
                item={activeItem as NumeracyItem}
                languageCode={languageCode}
                store={store}
                cooldownActive={cooldownActive || isHardLocked}
                itemSolved={itemSolved}
                feedbackMessage={feedbackMessage}
                onCorrectAttempt={handleCorrectAttempt}
                onWrongAttempt={handleWrongAttempt}
              />
            )}

            {itemSolved && !roundCompleted && (
              <div className="item-advance-row">
                <button
                  type="button"
                  className="btn-child btn-success touch-target-child"
                  onClick={handleNextItem}
                >
                  Next Item →
                </button>
              </div>
            )}

            {roundCompleted && (
              <div className="round-complete-card" data-testid="round-complete-card">
                <div>
                  <strong>🎉 Round Complete!</strong> First-try score: {firstTryCount}/
                  {activeSkill.items.length}
                  {!oralRecordedEffective && (
                    <div className="oral-status-note">
                      Tap Say It Aloud below to record your oral check.
                    </div>
                  )}
                </div>
                <div className="round-complete-actions">
                  <button
                    type="button"
                    className="btn-child touch-target-child"
                    onClick={resetRoundState}
                  >
                    ↺ Practice Again
                  </button>
                  <button
                    type="button"
                    className="btn-child btn-primary touch-target-child"
                    onClick={handleNextSkill}
                  >
                    Next Skill →
                  </button>
                </div>
              </div>
            )}

            <OralEchoBar
              itemKey={`${languageCode}::${activeSkill.id}::${activeItem.id}`}
              promptCue={getOralCue(domain, activeItem)}
              oralAttemptRecorded={oralRecordedEffective}
              oralFallbackNoMic={oralFallbackEffective}
              onOralRecorded={handleOralRecorded}
            />
          </section>
        </div>
      </main>

      <SelBreathOverlay
        open={selOverlayOpen}
        hintText={getScaffoldHint(domain, activeItem)}
        onDismiss={() => {
          setSelOverlayOpen(false);
          setConsecutiveMisses(0);
        }}
      />

      {isHardLocked && (
        <div
          className="child-overlay-backdrop"
          data-testid="hard-lock-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hard-lock-title"
        >
          <div className="card child-overlay-card">
            <h2 id="hard-lock-title">🔒 60 Minutes Done Today</h2>
            <p>
              Great learning today, {child.displayName}! Ask your teacher to unlock or switch
              to another classmate.
            </p>
            <div className="child-overlay-actions">
              <button
                type="button"
                className="btn-child btn-primary touch-target-child"
                onClick={onExitChild}
              >
                Switch Child
              </button>
              <TeacherPinUnlockBox
                inputId="session-unlock-pin"
                teacherPin={teacherPin}
                resetKey={`${child.id}::${isHardLocked}`}
                onUnlock={() => onTeacherUnlockChild?.(child.id)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
