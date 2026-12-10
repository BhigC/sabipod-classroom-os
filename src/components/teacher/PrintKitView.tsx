import { useMemo } from 'react';
import { getLanguagePack } from '../../data/languagePacks';
import {
  BADGE_ANIMALS,
  BADGE_COLORS,
  type ChildProfile,
  type LanguageCode,
} from '../../types/domain';
import { resolveChildBadge } from '../child/ChildPodLogin';

export interface PrintKitViewProps {
  childrenList: ChildProfile[];
  activeLanguage: LanguageCode;
}

/**
 * Clean offline `@media print` kit:
 * - 1-Page Child Stimulus Sheet for the active language pack (20 letters, 10 words,
 *   3-sentence micro-story, 15 numbers, 6 quantity pairs, 10 operations)
 * - Printable cut-out Picture-Badge sheet for the active classroom roster (or 16 sample badges)
 */
export function PrintKitView({ childrenList, activeLanguage }: PrintKitViewProps) {
  const pack = useMemo(() => getLanguagePack(activeLanguage), [activeLanguage]);

  const badgeCards = useMemo(() => {
    if (childrenList.length > 0) {
      return childrenList.map((child) => {
        const { animal, color } = resolveChildBadge(child.badgeAnimal, child.badgeColor);
        return {
          key: child.id,
          id: child.id,
          displayName: child.displayName,
          podId: child.podId,
          animal,
          color,
        };
      });
    }
    return BADGE_ANIMALS.slice(0, 16).map((animal, idx) => {
      const color = BADGE_COLORS[idx % BADGE_COLORS.length];
      return {
        key: `sample-${animal.id}`,
        id: `SAMPLE-${String(idx + 1).padStart(2, '0')}`,
        displayName: animal.label,
        podId: `POD-${(idx % 2) + 1}`,
        animal,
        color,
      };
    });
  }, [childrenList]);

  return (
    <section className="teacher-section" aria-label="Print Stimulus and Badge Kit">
      <div className="card teacher-section-header no-print">
        <div>
          <h2 className="teacher-section-title">
            🖨️ Print Kit — 1-Page Stimulus &amp; Picture Badges
          </h2>
          <p className="teacher-section-subtitle">
            Prints a 1-page offline EGRA/EGMA Child Stimulus Sheet for {pack.name} plus cut-out
            learner badges ({childrenList.length > 0 ? `${childrenList.length} learners` : '16 sample badges'}).
          </p>
        </div>

        <button
          type="button"
          className="btn-primary no-print"
          onClick={() => window.print()}
        >
          🖨️ Print Stimulus &amp; Badge Kit
        </button>
      </div>

      {/* Printable Page 1: Child Stimulus Sheet */}
      <article className="card print-sheet" data-testid="print-stimulus-sheet">
        <header className="print-sheet__header">
          <div className="print-sheet__title">
            ☀️ SOMALOOP Grade 1 Child Stimulus Sheet — {pack.name} ({pack.code})
          </div>
          <div className="print-sheet__meta">{pack.regionLabel}</div>
        </header>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">1. Letter Sounds (20)</div>
          <div className="print-grid print-grid--letters">
            {pack.egraGrid.letterSounds.map((letter, idx) => (
              <div key={`${letter}-${idx}`} className="print-cell print-cell--large">
                {letter}
              </div>
            ))}
          </div>
        </div>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">2. Familiar Words (10)</div>
          <div className="print-grid print-grid--words">
            {pack.egraGrid.familiarWords.map((word, idx) => (
              <div key={`${word}-${idx}`} className="print-cell">
                {word}
              </div>
            ))}
          </div>
        </div>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">3. Short Story (3 Sentences)</div>
          <ol className="print-story-list">
            {pack.egraGrid.storySentences.map((sentence, idx) => (
              <li key={idx}>{sentence}</li>
            ))}
          </ol>
        </div>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">4. Number Identification (15)</div>
          <div className="print-grid print-grid--words">
            {pack.egmaGrid.numbers.map((num, idx) => (
              <div key={`${num}-${idx}`} className="print-cell">
                {num}
              </div>
            ))}
          </div>
        </div>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">5. Which Side Has More? (6 Pairs)</div>
          <div className="print-grid print-grid--pairs">
            {pack.egmaGrid.quantityPairs.map((pair, idx) => (
              <div key={idx} className="print-pair-box">
                <div className="print-pair-dots" aria-label={`${pair.left} dots`}>
                  {Array.from({ length: pair.left }, (_, d) => (
                    <span key={d} className="print-dot" aria-hidden="true" />
                  ))}
                </div>
                <span className="print-pair-num">{pair.left}</span>
                <span className="print-pair-sep">|</span>
                <span className="print-pair-num">{pair.right}</span>
                <div className="print-pair-dots" aria-label={`${pair.right} dots`}>
                  {Array.from({ length: pair.right }, (_, d) => (
                    <span key={d} className="print-dot" aria-hidden="true" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="print-stimulus-section">
          <div className="print-stimulus-label">6. Operations (10)</div>
          <div className="print-grid print-grid--words">
            {pack.egmaGrid.operations.map((op, idx) => (
              <div key={idx} className="print-cell">
                {op.a} {op.operator} {op.b} = ___
              </div>
            ))}
          </div>
        </div>
      </article>

      {/* Printable Page 2: Cut-Out Picture-Badge Sheet */}
      <article
        className="card print-sheet print-badge-sheet print-page-break"
        data-testid="print-badge-sheet"
      >
        <header className="print-sheet__header">
          <div className="print-sheet__title">
            ☀️ SOMALOOP Cut-Out Picture Badges (
            {childrenList.length > 0 ? 'Active Roster' : 'Sample 16 Badges'})
          </div>
          <div className="print-sheet__meta">Cut along dashed lines</div>
        </header>

        <div className="print-badge-grid">
          {badgeCards.map((card) => (
            <div
              key={card.key}
              data-testid="badge-cutout-card"
              className={`badge-cutout badge-pattern-${card.color.pattern}`}
              style={{ borderColor: card.color.hex }}
            >
              <div
                className="badge-cutout__swatch"
                style={{ backgroundColor: card.color.hex }}
                aria-hidden="true"
              >
                <span>{card.animal.emoji}</span>
              </div>
              <div className="badge-cutout__name">{card.displayName}</div>
              <div className="badge-cutout__meta">
                {card.id} · {card.podId}
              </div>
              <div className="badge-cutout__pattern">
                {card.animal.label} · {card.color.label} ({card.color.pattern})
              </div>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}
