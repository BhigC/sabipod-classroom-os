import { useMemo, useState } from 'react';
import { getLanguagePack } from '../../data/languagePacks';
import { applyTeacherSpotCheck } from '../../engines/masteryEngine';
import type { SomaLoopStore } from '../../storage/db';
import type { ChildProfile, LanguageCode, SkillProgress } from '../../types/domain';
import { resolveChildBadge } from '../child/ChildPodLogin';

export interface SpotCheckQueueProps {
  childrenList: ChildProfile[];
  progress: SkillProgress[];
  activeLanguage: LanguageCode;
  activePodId?: string;
  store: SomaLoopStore;
  todayIso?: string;
  onProgressChange: (nextProgress: SkillProgress[]) => void;
}

/**
 * Filters classroom progress for skills awaiting live 15-second oral verification.
 */
export function filterPendingSpotChecks(
  progress: SkillProgress[],
  activeLanguage: LanguageCode,
): SkillProgress[] {
  return progress
    .filter(
      (record) =>
        record.status === 'needs_oral_check' &&
        (record.languageScope === activeLanguage || record.languageScope === 'universal'),
    )
    .slice()
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}

function buildNowIso(todayIso?: string): string {
  const nowIso = new Date().toISOString();
  if (todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    return `${todayIso}T${nowIso.slice(11)}`;
  }
  return nowIso;
}

/**
 * Live 15-Second Oral Spot-Check Queue:
 * - Lists every skill in `needs_oral_check` matching activeLanguage or universal numeracy
 * - Displays child picture badge, skill title, and exact spoken prompt to ask live aloud
 * - 1-tap `✓ Mastered` or `↺ Practice More` persists to IndexedDB and updates state
 */
export function SpotCheckQueue({
  childrenList,
  progress,
  activeLanguage,
  activePodId,
  store,
  todayIso,
  onProgressChange,
}: SpotCheckQueueProps) {
  const [podFilterOnly, setPodFilterOnly] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const pack = useMemo(() => getLanguagePack(activeLanguage), [activeLanguage]);

  const childMap = useMemo(
    () => new Map(childrenList.map((child) => [child.id, child])),
    [childrenList],
  );

  const skillMap = useMemo(() => {
    const map = new Map<string, { title: string; spotCheckPrompt: string }>();
    for (const skill of [...pack.literacySkills, ...pack.numeracySkills]) {
      map.set(skill.id, {
        title: skill.title,
        spotCheckPrompt: skill.spotCheckPrompt,
      });
    }
    return map;
  }, [pack]);

  const allMatchingQueue = useMemo(
    () => filterPendingSpotChecks(progress, activeLanguage),
    [progress, activeLanguage],
  );

  const visibleQueue = useMemo(() => {
    if (!podFilterOnly || !activePodId || activePodId === 'ALL') {
      return allMatchingQueue;
    }
    return allMatchingQueue.filter((record) => childMap.get(record.childId)?.podId === activePodId);
  }, [allMatchingQueue, podFilterOnly, activePodId, childMap]);

  const handleDecision = (record: SkillProgress, decision: 'mastered' | 'retry') => {
    const updated = applyTeacherSpotCheck(record, decision, buildNowIso(todayIso));
    const exists = progress.some((p) => p.key === updated.key);
    const nextProgress = exists
      ? progress.map((p) => (p.key === updated.key ? updated : p))
      : [...progress, updated];

    const childName = childMap.get(record.childId)?.displayName ?? record.childId;
    const skillTitle = skillMap.get(record.skillId)?.title ?? record.skillId;

    onProgressChange(nextProgress);
    setNotice({
      kind: 'success',
      text:
        decision === 'mastered'
          ? `✓ Verified ${childName} — ${skillTitle} as Mastered.`
          : `↺ Returned ${childName} — ${skillTitle} for more practice.`,
    });

    void store.putSkillProgress(updated).catch(() => {
      setNotice({
        kind: 'error',
        text: 'Could not save spot-check update to offline storage.',
      });
    });
  };

  return (
    <section className="teacher-section" aria-label="15-Second Spot-Check Queue">
      <div className="card teacher-section-header">
        <div>
          <h2 className="teacher-section-title">
            15-Second Live Oral Spot-Check Queue ({visibleQueue.length})
          </h2>
          <p className="teacher-section-subtitle">
            Ask each child aloud from the prompt card below, then tap Mastered or Practice More.
          </p>
        </div>

        {activePodId && activePodId !== 'ALL' && (
          <div className="teacher-domain-toggle" role="group" aria-label="Pod Filter">
            <button
              type="button"
              aria-pressed={!podFilterOnly}
              className={!podFilterOnly ? 'btn-primary' : ''}
              onClick={() => setPodFilterOnly(false)}
            >
              All Pods ({allMatchingQueue.length})
            </button>
            <button
              type="button"
              aria-pressed={podFilterOnly}
              className={podFilterOnly ? 'btn-primary' : ''}
              onClick={() => setPodFilterOnly(true)}
            >
              {activePodId} only
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`status-pill ${
            notice.kind === 'error' ? 'status-pill--danger' : 'status-pill--success'
          }`}
        >
          {notice.text}
        </div>
      )}

      {visibleQueue.length === 0 ? (
        <div className="card teacher-empty-card">
          <strong>All caught up!</strong>
          <p className="teacher-section-subtitle">
            No pending 15-second oral spot-checks for {pack.name} and universal numeracy.
          </p>
        </div>
      ) : (
        <div className="spotcheck-list">
          {visibleQueue.map((record) => {
            const child = childMap.get(record.childId);
            const { animal, color } = resolveChildBadge(
              child?.badgeAnimal ?? 'lion',
              child?.badgeColor ?? 'crimson',
            );
            const skillMeta = skillMap.get(record.skillId);
            const skillTitle = skillMeta?.title ?? record.skillId;
            const promptText =
              skillMeta?.spotCheckPrompt ??
              'Ask the child to read or solve an example of this skill aloud.';

            return (
              <article key={record.key} className="card spotcheck-card">
                <div className="spotcheck-card__top">
                  <div className="spotcheck-child-meta">
                    <span
                      className={`child-mini-badge badge-pattern-${color.pattern}`}
                      style={{ backgroundColor: color.hex }}
                      aria-hidden="true"
                    >
                      {animal.emoji}
                    </span>
                    <div>
                      <div className="spotcheck-child-name">
                        {child?.displayName ?? record.childId}
                      </div>
                      <div className="spotcheck-child-sub">
                        {child?.podId ?? 'Synced'} ·{' '}
                        {record.domain === 'literacy' ? 'Literacy' : 'Numeracy'} · Tier {record.tier}
                      </div>
                    </div>
                  </div>

                  <div className="spotcheck-badges">
                    <span className="status-pill status-pill--info">
                      {record.distinctPracticeDays.length} spaced days
                    </span>
                    {record.oralFallbackNoMic && (
                      <span className="status-pill status-pill--warning">No-Mic Self-Check</span>
                    )}
                  </div>
                </div>

                <div className="spotcheck-skill-title">{skillTitle}</div>

                <div className="spotcheck-prompt-box">
                  <span className="spotcheck-prompt-label">Ask child aloud:</span>
                  <p className="spotcheck-prompt-text">{promptText}</p>
                </div>

                <div className="spotcheck-actions">
                  <button
                    type="button"
                    className="btn-success spotcheck-action-btn"
                    onClick={() => handleDecision(record, 'mastered')}
                  >
                    ✓ Mastered
                  </button>
                  <button
                    type="button"
                    className="btn-ochre spotcheck-action-btn"
                    onClick={() => handleDecision(record, 'retry')}
                  >
                    ↺ Practice More
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
