import { useMemo, useState } from 'react';
import { getLanguagePack } from '../../data/languagePacks';
import { buildClassroomTarlGroups } from '../../engines/tarlEngine';
import type {
  AssessmentRecord,
  ChildProfile,
  Domain,
  LanguageCode,
  TarlGroup,
  SkillProgress,
} from '../../types/domain';
import { resolveChildBadge } from '../child/ChildPodLogin';

export interface TarlDashboardProps {
  childrenList: ChildProfile[];
  progress: SkillProgress[];
  assessments: AssessmentRecord[];
  activeLanguage: LanguageCode;
}

const GROUP_LABELS: Record<TarlGroup, { title: string; subtitle: string; badgeClass: string }> = {
  level_0_foundations: {
    title: 'Level 0 — Foundations',
    subtitle: 'Building Tier 0 letter sounds & 1–10 counting',
    badgeClass: 'status-pill--danger',
  },
  level_1_builders: {
    title: 'Level 1 — Builders',
    subtitle: 'Blending syllables & comparing / making 10',
    badgeClass: 'status-pill--warning',
  },
  level_2_readers_solvers: {
    title: 'Level 2 — Readers & Solvers',
    subtitle: 'Fluency, comprehension & add/sub within 20',
    badgeClass: 'status-pill--success',
  },
};

/**
 * Automatic 3-group Teaching at the Right Level (TaRL) classroom dashboard:
 * - Switches between Literacy (language-scoped) and Numeracy (universal)
 * - Displays student badges + Pod vs EGRA placement tags
 * - Provides expandable 5-minute daily scripted mini-lessons in the active language
 */
export function TarlDashboard({
  childrenList,
  progress,
  assessments,
  activeLanguage,
}: TarlDashboardProps) {
  const [domain, setDomain] = useState<Domain>('literacy');
  const [expandedLessons, setExpandedLessons] = useState<Record<TarlGroup, boolean>>({
    level_0_foundations: false,
    level_1_builders: false,
    level_2_readers_solvers: false,
  });

  const pack = useMemo(() => getLanguagePack(activeLanguage), [activeLanguage]);

  const buckets = useMemo(
    () =>
      buildClassroomTarlGroups({
        children: childrenList,
        domain,
        languageCode: activeLanguage,
        progress,
        assessments,
        pack,
      }),
    [childrenList, domain, activeLanguage, progress, assessments, pack],
  );

  const toggleLesson = (group: TarlGroup) => {
    setExpandedLessons((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  return (
    <section className="teacher-section" aria-label="TaRL Classroom Groups">
      <div className="card teacher-section-header">
        <div>
          <h2 className="teacher-section-title">
            {domain === 'literacy' ? 'Literacy TaRL Circles' : 'Numeracy TaRL Circles'} (
            {childrenList.length} Learners)
          </h2>
          <p className="teacher-section-subtitle">
            {pack.name} · Automatic grouping from synced Pod mastery and latest EGRA/EGMA checks.
          </p>
        </div>

        <div className="teacher-domain-toggle" role="group" aria-label="TaRL Domain">
          <button
            type="button"
            aria-pressed={domain === 'literacy'}
            className={domain === 'literacy' ? 'btn-primary' : ''}
            onClick={() => setDomain('literacy')}
          >
            📖 Literacy
          </button>
          <button
            type="button"
            aria-pressed={domain === 'numeracy'}
            className={domain === 'numeracy' ? 'btn-primary' : ''}
            onClick={() => setDomain('numeracy')}
          >
            🔢 Numeracy
          </button>
        </div>
      </div>

      <div className="tarl-circles-grid">
        {buckets.map((bucket) => {
          const meta = GROUP_LABELS[bucket.group];
          const isExpanded = expandedLessons[bucket.group];
          const warmupStep = bucket.lesson.scriptSteps[0] ?? '';
          const practiceSteps = bucket.lesson.scriptSteps.slice(1);

          return (
            <article key={bucket.group} className="card tarl-circle-card">
              <header className="tarl-circle-card__header">
                <div>
                  <h3 className="tarl-circle-card__title">{meta.title}</h3>
                  <p className="tarl-circle-card__subtitle">{meta.subtitle}</p>
                </div>
                <span className={`status-pill ${meta.badgeClass}`}>
                  {bucket.children.length} {bucket.children.length === 1 ? 'child' : 'children'}
                </span>
              </header>

              {bucket.children.length === 0 ? (
                <p className="teacher-empty-note">No learners currently in this circle.</p>
              ) : (
                <ul className="tarl-student-list" aria-label={`${meta.title} learners`}>
                  {bucket.children.map(({ child, source }) => {
                    const { animal, color } = resolveChildBadge(
                      child.badgeAnimal,
                      child.badgeColor,
                    );
                    const isEgra = source === 'egra_override';
                    return (
                      <li key={child.id} className="tarl-student-chip">
                        <span
                          className={`child-mini-badge teacher-mini-badge badge-pattern-${color.pattern}`}
                          style={{ backgroundColor: color.hex }}
                          aria-hidden="true"
                        >
                          {animal.emoji}
                        </span>
                        <span className="tarl-student-chip__name">{child.displayName}</span>
                        <span className="tarl-student-chip__pod">{child.podId}</span>
                        <span
                          className={`status-pill tarl-source-pill ${
                            isEgra ? 'status-pill--warning' : 'status-pill--info'
                          }`}
                          title={isEgra ? 'Placed by newer EGRA/EGMA assessment' : 'Placed by Pod mastery'}
                        >
                          {isEgra ? 'EGRA' : 'Pod'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="tarl-lesson-box">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  className="tarl-lesson-toggle"
                  onClick={() => toggleLesson(bucket.group)}
                >
                  <span>
                    📋 {bucket.lesson.durationMinutes}-Min Script: {bucket.lesson.title}
                  </span>
                  <span aria-hidden="true">{isExpanded ? '▲' : '▼'}</span>
                </button>

                {isExpanded && (
                  <div className="tarl-lesson-details">
                    <div className="tarl-lesson-field">
                      <strong>Objective:</strong> {bucket.lesson.objective}
                    </div>
                    {warmupStep && (
                      <div className="tarl-lesson-field">
                        <strong>2-min Warmup:</strong> {warmupStep}
                      </div>
                    )}
                    {practiceSteps.length > 0 && (
                      <div className="tarl-lesson-field">
                        <strong>2-min Group Practice:</strong>
                        <ul className="tarl-lesson-steps">
                          {practiceSteps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="tarl-lesson-field">
                      <strong>1-min Quick Check:</strong> {bucket.lesson.checkQuestion}
                    </div>
                    <div className="tarl-lesson-field">
                      <strong>Physical Card Ref:</strong> {bucket.lesson.materials.join(' · ')}
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
