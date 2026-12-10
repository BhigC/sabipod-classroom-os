import { useEffect, useState } from 'react';
import { playPromptAudio } from '../../audio/audioEngine';
import type { NumeracyItem } from '../../data/languagePacks/schema';
import type { SomaLoopStore } from '../../storage/db';
import type { LanguageCode } from '../../types/domain';

export interface NumeracyActivityProps {
  item: NumeracyItem;
  languageCode: LanguageCode;
  store: SomaLoopStore;
  cooldownActive: boolean;
  itemSolved: boolean;
  feedbackMessage: string | null;
  onCorrectAttempt: () => void;
  onWrongAttempt: () => void;
}

/**
 * Constructive Concrete-Representational-Abstract (CRA) Grade 1 Math renderer
 * supporting subitize/count_basket, quantity_compare, ten_frame_bond, and visual_operation.
 */
export function NumeracyActivity({
  item,
  languageCode,
  store,
  cooldownActive,
  itemSolved,
  feedbackMessage,
  onCorrectAttempt,
  onWrongAttempt,
}: NumeracyActivityProps) {
  const [subitizeHidden, setSubitizeHidden] = useState(false);
  const [countedBeanIndices, setCountedBeanIndices] = useState<number[]>([]);
  const [filledBondCells, setFilledBondCells] = useState<number[]>([]);
  const [crossedOutIndices, setCrossedOutIndices] = useState<number[]>([]);

  const playMainPrompt = () => {
    void playPromptAudio({
      promptKey: item.audioPromptId,
      spokenText: item.spokenText,
      languageCode,
      store,
    });
  };

  useEffect(() => {
    setSubitizeHidden(false);
    setCountedBeanIndices([]);
    setFilledBondCells([]);
    setCrossedOutIndices([]);
    playMainPrompt();
  }, [item.audioPromptId, languageCode]);

  // Brief subitizing flash hides dots after 3 seconds; learner can reveal again anytime.
  useEffect(() => {
    if (item.kind !== 'subitize_or_count' || item.mode !== 'subitize') {
      return;
    }
    const timer = setTimeout(() => {
      setSubitizeHidden(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, [item.audioPromptId, item.kind]);

  const playSentence = (sentence: string, sentenceAudioId: string) => {
    void playPromptAudio({
      promptKey: sentenceAudioId,
      spokenText: sentence,
      languageCode,
      store,
    });
  };

  const renderNumberChoices = (choices: number[], expected: number) => (
    <div className="choice-grid" role="group" aria-label="Number Choices">
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          data-testid={choice === expected ? 'choice-correct' : 'choice-wrong'}
          className="btn-child touch-target-child choice-tile"
          disabled={cooldownActive || itemSolved}
          onClick={() => {
            if (choice === expected) {
              onCorrectAttempt();
            } else {
              onWrongAttempt();
            }
          }}
        >
          {choice}
        </button>
      ))}
    </div>
  );

  return (
    <div className="activity-panel">
      <div className="activity-prompt-card" data-testid="numeracy-prompt-card">
        <div className="activity-prompt-card__copy">
          <div className="activity-prompt-title">{item.visualPromptLabel}</div>
        </div>
        <button
          type="button"
          data-testid="play-prompt-btn"
          className="btn-child btn-primary touch-target-child"
          onClick={playMainPrompt}
        >
          🔊 Play Prompt
        </button>
      </div>

      {item.kind === 'subitize_or_count' && item.mode === 'subitize' && (
        <div className="constructive-stage">
          <div className="subitize-box" data-testid="subitize-dot-card">
            {subitizeHidden ? (
              <button
                type="button"
                className="btn-child touch-target-child"
                onClick={() => setSubitizeHidden(false)}
              >
                👀 Show Dots Again
              </button>
            ) : (
              <div className="subitize-dots" aria-label={`${item.targetCount} dots`}>
                {Array.from({ length: item.targetCount }, (_, idx) => (
                  <span key={idx} className="cra-dot" aria-hidden="true" />
                ))}
              </div>
            )}
          </div>
          {renderNumberChoices(item.choices, item.targetCount)}
        </div>
      )}

      {item.kind === 'subitize_or_count' && item.mode === 'count_basket' && (
        <div className="constructive-stage">
          <div className="basket-header">
            <span className="status-pill status-pill--info">
              🧺 In basket: {countedBeanIndices.length}
            </span>
            <button
              type="button"
              className="btn-child touch-target-child"
              onClick={() => setCountedBeanIndices([])}
            >
              ↺ Reset
            </button>
          </div>

          <div className="bean-tray" aria-label="Bean Counters">
            {Array.from({ length: item.targetCount }, (_, idx) => {
              const inBasket = countedBeanIndices.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid="bean-counter-item"
                  aria-pressed={inBasket}
                  className={`btn-child touch-target-child bean-btn ${
                    inBasket ? 'bean-btn--counted' : ''
                  }`}
                  onClick={() => {
                    if (!inBasket) {
                      setCountedBeanIndices((prev) => [...prev, idx]);
                    }
                  }}
                >
                  <span aria-hidden="true">🫘</span>
                  {inBasket && (
                    <span className="bean-count-num">
                      {countedBeanIndices.indexOf(idx) + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {renderNumberChoices(item.choices, item.targetCount)}
        </div>
      )}

      {item.kind === 'quantity_compare' && (
        <div className="constructive-stage">
          <div className="compare-bowls-row">
            <div className="bowl-card" data-testid="bowl-left">
              <div className="bowl-card__label">Left Bowl</div>
              <div className="bowl-beans" aria-label={`${item.leftCount} beans in left bowl`}>
                {Array.from({ length: item.leftCount }, (_, idx) => (
                  <span key={idx} className="cra-dot cra-dot--small" aria-hidden="true" />
                ))}
              </div>
              <button
                type="button"
                data-testid={item.targetSide === 'left' ? 'choice-correct' : 'choice-wrong'}
                className="btn-child btn-primary touch-target-child"
                disabled={cooldownActive || itemSolved}
                onClick={() =>
                  item.targetSide === 'left' ? onCorrectAttempt() : onWrongAttempt()
                }
              >
                👈 Left Has More
              </button>
            </div>

            <div className="compare-equal-col">
              <button
                type="button"
                data-testid={item.targetSide === 'equal' ? 'choice-correct' : 'choice-wrong'}
                className="btn-child touch-target-child"
                disabled={cooldownActive || itemSolved}
                onClick={() =>
                  item.targetSide === 'equal' ? onCorrectAttempt() : onWrongAttempt()
                }
              >
                ⚖️ Equal (=)
              </button>
            </div>

            <div className="bowl-card" data-testid="bowl-right">
              <div className="bowl-card__label">Right Bowl</div>
              <div className="bowl-beans" aria-label={`${item.rightCount} beans in right bowl`}>
                {Array.from({ length: item.rightCount }, (_, idx) => (
                  <span key={idx} className="cra-dot cra-dot--small" aria-hidden="true" />
                ))}
              </div>
              <button
                type="button"
                data-testid={item.targetSide === 'right' ? 'choice-correct' : 'choice-wrong'}
                className="btn-child btn-primary touch-target-child"
                disabled={cooldownActive || itemSolved}
                onClick={() =>
                  item.targetSide === 'right' ? onCorrectAttempt() : onWrongAttempt()
                }
              >
                Right Has More 👉
              </button>
            </div>
          </div>
        </div>
      )}

      {item.kind === 'ten_frame_bond' && (
        <div className="constructive-stage">
          <div className="ten-frame-equation">
            <strong>{item.givenCount}</strong> given +{' '}
            <strong>{filledBondCells.length}</strong> added → Goal:{' '}
            <strong>{item.targetSum}</strong>
          </div>

          <div
            className={`ten-frame-grid ${
              item.targetSum === 5 ? 'ten-frame-grid--five' : ''
            }`}
            aria-label={`${item.targetSum}-frame grid`}
          >
            {Array.from({ length: item.targetSum }, (_, idx) => {
              if (idx < item.givenCount) {
                return (
                  <div key={idx} className="ten-frame-cell ten-frame-cell--given" aria-label="Given counter">
                    <span className="cra-dot" aria-hidden="true" />
                  </div>
                );
              }
              const isAdded = filledBondCells.includes(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid="ten-frame-empty-cell"
                  aria-pressed={isAdded}
                  aria-label={isAdded ? `Remove counter from box ${idx + 1}` : `Add counter to box ${idx + 1}`}
                  className={`touch-target-child ten-frame-cell ten-frame-cell--interactive ${
                    isAdded ? 'ten-frame-cell--added' : ''
                  }`}
                  disabled={cooldownActive || itemSolved}
                  onClick={() => {
                    setFilledBondCells((prev) =>
                      prev.includes(idx) ? prev.filter((c) => c !== idx) : [...prev, idx],
                    );
                  }}
                >
                  {isAdded ? <span className="cra-dot cra-dot--added" aria-hidden="true" /> : '+'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid={
              filledBondCells.length === item.missingCount ? 'choice-correct' : 'choice-wrong'
            }
            className="btn-child btn-success touch-target-child"
            disabled={cooldownActive || itemSolved}
            onClick={() =>
              filledBondCells.length === item.missingCount
                ? onCorrectAttempt()
                : onWrongAttempt()
            }
          >
            ✓ Check Frame
          </button>
        </div>
      )}

      {item.kind === 'visual_operation' && (
        <div className="constructive-stage">
          <div className="story-sentences-list">
            {item.storySentences.map((sentence, idx) => (
              <div key={item.audioSentenceIds[idx]} className="story-sentence-row">
                <span className="story-sentence-num">{idx + 1}.</span>
                <span className="story-sentence-text">{sentence}</span>
                <button
                  type="button"
                  aria-label={`Play story line ${idx + 1}`}
                  className="btn-child touch-target-child story-play-btn"
                  onClick={() => playSentence(sentence, item.audioSentenceIds[idx])}
                >
                  🔊
                </button>
              </div>
            ))}
          </div>

          <div className="visual-op-manipulatives">
            <div className="visual-op-equation">
              {item.a} {item.operator} {item.b} = ?
            </div>
            {item.operator === '+' ? (
              <div className="visual-op-groups">
                <div className="visual-op-group" aria-label={`${item.a} counters`}>
                  {Array.from({ length: item.a }, (_, idx) => (
                    <span key={idx} className="cra-dot" aria-hidden="true" />
                  ))}
                </div>
                <span className="visual-op-symbol">+</span>
                <div className="visual-op-group" aria-label={`${item.b} more counters`}>
                  {Array.from({ length: item.b }, (_, idx) => (
                    <span key={idx} className="cra-dot cra-dot--added" aria-hidden="true" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="visual-op-subtract">
                <div className="visual-op-hint">
                  Tap {item.b} counters to take away ({crossedOutIndices.length}/{item.b} crossed):
                </div>
                <div className="visual-op-group">
                  {Array.from({ length: item.a }, (_, idx) => {
                    const crossed = crossedOutIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={crossed}
                        aria-label={`Counter ${idx + 1}`}
                        className={`touch-target-child subtract-counter-btn ${
                          crossed ? 'subtract-counter-btn--crossed' : ''
                        }`}
                        onClick={() =>
                          setCrossedOutIndices((prev) =>
                            prev.includes(idx) ? prev.filter((c) => c !== idx) : [...prev, idx],
                          )
                        }
                      >
                        {crossed ? '✕' : '●'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {renderNumberChoices(item.choices, item.answer)}
        </div>
      )}

      {feedbackMessage && (
        <div
          className={`activity-feedback ${
            itemSolved ? 'status-pill status-pill--success' : 'status-pill status-pill--warning'
          }`}
          role="status"
        >
          {feedbackMessage}
        </div>
      )}
    </div>
  );
}
