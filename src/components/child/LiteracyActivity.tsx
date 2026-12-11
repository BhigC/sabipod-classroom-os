import { useEffect, useMemo, useState } from 'react';
import { playPromptAudio } from '../../audio/audioEngine';
import type {
  LiteracyItem,
  SyllableBuildItem,
  WordBuildItem,
} from '../../data/languagePacks/schema';
import type { SabiPodStore } from '../../storage/db';
import type { LanguageCode } from '../../types/domain';

export interface LiteracyActivityProps {
  item: LiteracyItem;
  languageCode: LanguageCode;
  store: SabiPodStore;
  cooldownActive: boolean;
  itemSolved: boolean;
  feedbackMessage: string | null;
  onCorrectAttempt: () => void;
  onWrongAttempt: () => void;
}

/**
 * Deterministically shuffles sound/letter tiles per prompt so the target word
 * is never handed to the learner in left-to-right order (e.g. "p i n s t" -> "p n s i t").
 */
export function shuffleSoundTiles(
  tiles: readonly string[],
  targetTiles: readonly string[],
  seed: string,
): string[] {
  const result = [...tiles];
  if (result.length <= 1) return result;

  // Deterministic FNV-1a seed from audioPromptId
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }

  // Fisher-Yates shuffle with xorshift32
  let state = (h >>> 0) || 1;
  for (let i = result.length - 1; i > 0; i -= 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = (state >>> 0) % (i + 1);
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }

  // Guarantee the shuffled tiles do not start with targetTiles in exact order
  const startsWithTarget =
    targetTiles.length > 0 &&
    targetTiles.length <= result.length &&
    targetTiles.every((expected, pos) => result[pos] === expected);

  if (startsWithTarget) {
    // Find a tile that differs from result[0] (preferring a distractor past targetTiles)
    let swapIdx = -1;
    for (let i = result.length - 1; i >= 1; i -= 1) {
      if (result[i] !== result[0]) {
        swapIdx = i;
        break;
      }
    }
    if (swapIdx > 0) {
      const tmp = result[0];
      result[0] = result[swapIdx];
      result[swapIdx] = tmp;
    }
  }

  return result;
}

function TileAssemblyView({
  item,
  pictureEmoji,
  cooldownActive,
  itemSolved,
  onCorrectAttempt,
  onWrongAttempt,
}: {
  item: SyllableBuildItem | WordBuildItem;
  pictureEmoji?: string;
  cooldownActive: boolean;
  itemSolved: boolean;
  onCorrectAttempt: () => void;
  onWrongAttempt: () => void;
}) {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const displayTiles = useMemo(
    () => shuffleSoundTiles(item.tiles, item.targetTiles, item.audioPromptId),
    [item.tiles, item.targetTiles, item.audioPromptId],
  );

  useEffect(() => {
    setSelectedIndices([]);
  }, [item.audioPromptId]);

  const allSlotsFilled = selectedIndices.length === item.targetTiles.length;
  const builtTiles = selectedIndices.map((idx) => displayTiles[idx]);
  const isBuiltCorrectly =
    allSlotsFilled &&
    item.targetTiles.every((expected, pos) => builtTiles[pos] === expected);

  const handleTilePick = (idx: number) => {
    if (cooldownActive || itemSolved) return;
    if (selectedIndices.includes(idx) || allSlotsFilled) return;
    setSelectedIndices((prev) => [...prev, idx]);
  };

  const handleUndo = () => {
    if (cooldownActive || itemSolved) return;
    setSelectedIndices((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (cooldownActive || itemSolved) return;
    setSelectedIndices([]);
  };

  const handleCheck = () => {
    if (cooldownActive || itemSolved || !allSlotsFilled) return;
    if (isBuiltCorrectly) {
      onCorrectAttempt();
    } else {
      onWrongAttempt();
    }
  };

  return (
    <div className="constructive-stage">
      {pictureEmoji && (
        <div className="word-picture-card" data-testid="word-picture-emoji" aria-hidden="true">
          {pictureEmoji}
        </div>
      )}

      <div className="tile-slots-row" aria-label="Sound Card Slots">
        {item.targetTiles.map((_, slotIdx) => {
          const pickedIdx = selectedIndices[slotIdx];
          const tileText = pickedIdx !== undefined ? displayTiles[pickedIdx] : '';
          return (
            <div
              key={slotIdx}
              className={`tile-slot ${tileText ? 'tile-slot--filled' : ''}`}
            >
              {tileText || '_'}
            </div>
          );
        })}
      </div>

      <div className="tile-pool-row" aria-label="Available Sound Cards">
        {displayTiles.map((tile, idx) => {
          const used = selectedIndices.includes(idx);
          return (
            <button
              key={`${tile}-${idx}`}
              type="button"
              aria-label={`Tile ${tile}`}
              className={`btn-child touch-target-child tile-btn ${used ? 'tile-btn--used' : ''}`}
              disabled={used || cooldownActive || itemSolved}
              onClick={() => handleTilePick(idx)}
            >
              {tile}
            </button>
          );
        })}
      </div>

      <div className="tile-actions-row">
        <button
          type="button"
          className="btn-child touch-target-child"
          disabled={selectedIndices.length === 0 || cooldownActive || itemSolved}
          onClick={handleUndo}
        >
          ⌫ Undo
        </button>
        <button
          type="button"
          className="btn-child touch-target-child"
          disabled={selectedIndices.length === 0 || cooldownActive || itemSolved}
          onClick={handleClear}
        >
          🗑 Clear
        </button>
        <button
          type="button"
          data-testid={
            allSlotsFilled ? (isBuiltCorrectly ? 'choice-correct' : 'choice-wrong') : 'check-incomplete-btn'
          }
          className="btn-child btn-success touch-target-child"
          disabled={!allSlotsFilled || cooldownActive || itemSolved}
          onClick={handleCheck}
        >
          ✓ Check
        </button>
      </div>
    </div>
  );
}

/**
 * Constructive Grade 1 Literacy renderer supporting all 4 tiers:
 * audio_to_grapheme (zero target giveaway), syllable_build, word_build, and micro_story.
 */
export function LiteracyActivity({
  item,
  languageCode,
  store,
  cooldownActive,
  itemSolved,
  feedbackMessage,
  onCorrectAttempt,
  onWrongAttempt,
}: LiteracyActivityProps) {
  const playMainPrompt = () => {
    void playPromptAudio({
      promptKey: item.audioPromptId,
      spokenText: item.spokenText,
      languageCode,
      store,
    });
  };

  useEffect(() => {
    playMainPrompt();
  }, [item.audioPromptId, languageCode]);

  const playSentence = (sentence: string, sentenceAudioId: string) => {
    void playPromptAudio({
      promptKey: sentenceAudioId,
      spokenText: sentence,
      languageCode,
      store,
    });
  };

  return (
    <div className="activity-panel">
      <div className="activity-prompt-card" data-testid="literacy-prompt-card">
        <div className="activity-prompt-card__copy">
          {item.kind === 'micro_story' ? (
            <>
              <div className="activity-prompt-title">{item.question}</div>
              <div className="activity-prompt-cue">
                Tap each sentence to hear it, then tap the matching picture.
              </div>
            </>
          ) : (
            <>
              <div className="activity-prompt-title">{item.visualPromptLabel}</div>
              {item.kind === 'audio_to_grapheme' && (
                <div className="activity-prompt-cue">
                  👄 Sound cue: {item.phonemeCue}
                </div>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          data-testid="play-prompt-btn"
          className="btn-child btn-primary touch-target-child"
          onClick={playMainPrompt}
        >
          🔊 Play Sound
        </button>
      </div>

      {item.kind === 'audio_to_grapheme' && (
        <div className="choice-grid" role="group" aria-label="Letter Sound Choices">
          {item.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              data-testid={choice === item.target ? 'choice-correct' : 'choice-wrong'}
              className="btn-child touch-target-child choice-tile"
              disabled={cooldownActive || itemSolved}
              onClick={() => {
                if (choice === item.target) {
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
      )}

      {item.kind === 'syllable_build' && (
        <TileAssemblyView
          item={item}
          cooldownActive={cooldownActive}
          itemSolved={itemSolved}
          onCorrectAttempt={onCorrectAttempt}
          onWrongAttempt={onWrongAttempt}
        />
      )}

      {item.kind === 'word_build' && (
        <TileAssemblyView
          item={item}
          pictureEmoji={item.pictureEmoji}
          cooldownActive={cooldownActive}
          itemSolved={itemSolved}
          onCorrectAttempt={onCorrectAttempt}
          onWrongAttempt={onWrongAttempt}
        />
      )}

      {item.kind === 'micro_story' && (
        <div className="micro-story-stage">
          <div className="story-sentences-list">
            {item.sentences.map((sentence, idx) => (
              <div key={item.audioSentenceIds[idx]} className="story-sentence-row">
                <span className="story-sentence-num">{idx + 1}.</span>
                <span className="story-sentence-text">{sentence}</span>
                <button
                  type="button"
                  aria-label={`Play sentence ${idx + 1}`}
                  className="btn-child touch-target-child story-play-btn"
                  onClick={() => playSentence(sentence, item.audioSentenceIds[idx])}
                >
                  🔊
                </button>
              </div>
            ))}
          </div>

          <div className="choice-grid choice-grid--story" role="group" aria-label="Story Question Choices">
            {item.choices.map((choice, idx) => (
              <button
                key={`${choice.label}-${idx}`}
                type="button"
                data-testid={idx === item.targetIndex ? 'choice-correct' : 'choice-wrong'}
                className="btn-child touch-target-child choice-story-btn"
                disabled={cooldownActive || itemSolved}
                onClick={() => {
                  if (idx === item.targetIndex) {
                    onCorrectAttempt();
                  } else {
                    onWrongAttempt();
                  }
                }}
              >
                <span className="choice-story-btn__emoji" aria-hidden="true">
                  {choice.emoji}
                </span>
                <span>{choice.label}</span>
              </button>
            ))}
          </div>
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
