import type { Domain, LanguageCode, TarlGroup } from '../../types/domain';

export const SUPPORTED_LANGUAGE_CODES: readonly LanguageCode[] = [
  'en-NG',
  'yo-NG',
  'ha-NG',
  'rw-RW',
  'sw-KE',
];

export const TARL_GROUPS: readonly TarlGroup[] = [
  'level_0_foundations',
  'level_1_builders',
  'level_2_readers_solvers',
];

export const EXPECTED_LITERACY_SKILL_IDS = [
  'lit.L0.01', 'lit.L0.02', 'lit.L0.03', 'lit.L0.04',
  'lit.L1.01', 'lit.L1.02', 'lit.L1.03', 'lit.L1.04',
  'lit.L2.01', 'lit.L2.02', 'lit.L2.03', 'lit.L2.04',
  'lit.L3.01', 'lit.L3.02', 'lit.L3.03', 'lit.L3.04',
] as const;

export const EXPECTED_NUMERACY_SKILL_IDS = [
  'num.L0.01', 'num.L0.02', 'num.L0.03', 'num.L0.04',
  'num.L1.01', 'num.L1.02', 'num.L1.03', 'num.L1.04',
  'num.L2.01', 'num.L2.02', 'num.L2.03', 'num.L2.04',
  'num.L3.01', 'num.L3.02', 'num.L3.03', 'num.L3.04',
] as const;

export type ReviewStatus = 'pilot_primary' | 'starter_community_review';

export interface AudioToGraphemeItem {
  id: string;
  kind: 'audio_to_grapheme';
  target: string;
  choices: string[];
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
  phonemeCue: string;
}

export interface SyllableBuildItem {
  id: string;
  kind: 'syllable_build';
  target: string;
  tiles: string[];
  targetTiles: string[];
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export interface WordBuildItem {
  id: string;
  kind: 'word_build';
  target: string;
  tiles: string[];
  targetTiles: string[];
  pictureEmoji: string;
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export interface MicroStoryChoice {
  label: string;
  emoji: string;
}

export interface MicroStoryItem {
  id: string;
  kind: 'micro_story';
  sentences: [string, string, string];
  audioSentenceIds: [string, string, string];
  question: string;
  choices: MicroStoryChoice[];
  targetIndex: number;
  spokenText: string;
  audioPromptId: string;
}

export type LiteracyItem =
  | AudioToGraphemeItem
  | SyllableBuildItem
  | WordBuildItem
  | MicroStoryItem;

export interface SubitizeOrCountItem {
  id: string;
  kind: 'subitize_or_count';
  mode: 'subitize' | 'count_basket';
  targetCount: number;
  choices: number[];
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export interface QuantityCompareItem {
  id: string;
  kind: 'quantity_compare';
  leftCount: number;
  rightCount: number;
  targetSide: 'left' | 'right' | 'equal';
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export interface TenFrameBondItem {
  id: string;
  kind: 'ten_frame_bond';
  targetSum: 5 | 10;
  givenCount: number;
  missingCount: number;
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export interface VisualOperationItem {
  id: string;
  kind: 'visual_operation';
  operator: '+' | '-';
  a: number;
  b: number;
  answer: number;
  choices: number[];
  storySentences: [string, string, string];
  audioSentenceIds: [string, string, string];
  visualPromptLabel: string;
  spokenText: string;
  audioPromptId: string;
}

export type NumeracyItem =
  | SubitizeOrCountItem
  | QuantityCompareItem
  | TenFrameBondItem
  | VisualOperationItem;

export interface SkillDefinition<TItem> {
  id: string;
  domain: Domain;
  tier: 0 | 1 | 2 | 3;
  title: string;
  spotCheckPrompt: string;
  items: TItem[];
}

export interface TarlMiniLesson {
  id: string;
  domain: Domain;
  group: TarlGroup;
  title: string;
  durationMinutes: number;
  objective: string;
  materials: string[];
  scriptSteps: string[];
  checkQuestion: string;
}

export interface EgraComprehensionQuestion {
  question: string;
  expectedAnswer: string;
}

export interface EgraStimulusGrid {
  letterSounds: string[];
  familiarWords: string[];
  storySentences: [string, string, string];
  comprehensionQuestions: [
    EgraComprehensionQuestion,
    EgraComprehensionQuestion,
    EgraComprehensionQuestion,
  ];
}

export interface EgmaQuantityPair {
  left: number;
  right: number;
  answer: 'left' | 'right' | 'equal';
}

export interface EgmaOperationItem {
  a: number;
  operator: '+' | '-';
  b: number;
  answer: number;
  prompt: string;
}

export interface EgmaStimulusGrid {
  numbers: number[];
  quantityPairs: EgmaQuantityPair[];
  operations: EgmaOperationItem[];
}

export interface LanguagePack {
  code: LanguageCode;
  name: string;
  regionLabel: string;
  reviewStatus: ReviewStatus;
  literacySkills: SkillDefinition<LiteracyItem>[];
  numeracySkills: SkillDefinition<NumeracyItem>[];
  tarlLessons: TarlMiniLesson[];
  egraGrid: EgraStimulusGrid;
  egmaGrid: EgmaStimulusGrid;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function leaksTargetText(text: string, target: string): boolean {
  const normalizedText = text.toLowerCase();
  const normalizedTarget = target.trim().toLowerCase();
  if (!normalizedTarget) return false;
  if (
    normalizedText.includes(`"${normalizedTarget}"`) ||
    normalizedText.includes(`'${normalizedTarget}'`)
  ) {
    return true;
  }
  const tokenPattern = new RegExp(
    `(^|[^\\p{L}\\p{N}])${escapeRegExp(normalizedTarget)}($|[^\\p{L}\\p{N}])`,
    'u',
  );
  return tokenPattern.test(normalizedText);
}

function isMultisetSuperset(superset: string[], subset: string[]): boolean {
  const counts = new Map<string, number>();
  for (const item of superset) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  for (const item of subset) {
    const remaining = counts.get(item) ?? 0;
    if (remaining <= 0) return false;
    counts.set(item, remaining - 1);
  }
  return true;
}

function registerAudioId(
  audioId: unknown,
  path: string,
  seenAudioIds: Set<string>,
  errors: string[],
): void {
  if (!isNonEmptyString(audioId)) {
    errors.push(`${path}: audio id must be a non-empty string`);
    return;
  }
  if (seenAudioIds.has(audioId)) {
    errors.push(`${path}: duplicate audio id "${audioId}"`);
    return;
  }
  seenAudioIds.add(audioId);
}

function expectedCompareSide(left: number, right: number): 'left' | 'right' | 'equal' {
  if (left > right) return 'left';
  if (right > left) return 'right';
  return 'equal';
}

function validateUniqueNumberChoices(
  choices: unknown,
  expectedValue: number,
  minLength: number,
  path: string,
  errors: string[],
): void {
  if (!Array.isArray(choices) || choices.length < minLength) {
    errors.push(`${path}.choices: must have at least ${minLength} numbers`);
    return;
  }
  const seen = new Set<number>();
  for (const entry of choices) {
    if (typeof entry !== 'number' || !Number.isInteger(entry) || entry < 0) {
      errors.push(`${path}.choices: all options must be non-negative integers`);
      return;
    }
    if (seen.has(entry)) {
      errors.push(`${path}.choices: duplicate option ${entry}`);
      return;
    }
    seen.add(entry);
  }
  if (!seen.has(expectedValue)) {
    errors.push(`${path}.choices: must include target answer ${expectedValue}`);
  }
}

function validateTileAssemblyItem(
  item: Record<string, unknown>,
  minTiles: number,
  checkVisualLeak: boolean,
  path: string,
  errors: string[],
): void {
  const target = item.target;
  if (!isNonEmptyString(target)) {
    errors.push(`${path}.target: must be a non-empty string`);
    return;
  }
  if (checkVisualLeak && isNonEmptyString(item.visualPromptLabel) && leaksTargetText(item.visualPromptLabel, target)) {
    errors.push(`${path}.visualPromptLabel: must not leak target "${target}"`);
  }
  if (!Array.isArray(item.targetTiles) || item.targetTiles.length < 2 || !item.targetTiles.every(isNonEmptyString)) {
    errors.push(`${path}.targetTiles: must have at least 2 non-empty tile strings`);
    return;
  }
  if (item.targetTiles.join('') !== target) {
    errors.push(`${path}.targetTiles: concatenated tiles "${item.targetTiles.join('')}" must equal "${target}"`);
  }
  if (!Array.isArray(item.tiles) || item.tiles.length < minTiles || !item.tiles.every(isNonEmptyString)) {
    errors.push(`${path}.tiles: must have at least ${minTiles} non-empty tiles`);
    return;
  }
  if (!isMultisetSuperset(item.tiles, item.targetTiles)) {
    errors.push(`${path}.tiles: must contain all required targetTiles`);
  }
  if (item.tiles.length <= item.targetTiles.length) {
    errors.push(`${path}.tiles: must include at least 1 distractor tile`);
  }
}

function validateSentenceTriple(
  sentences: unknown,
  audioIds: unknown,
  path: string,
  seenAudioIds: Set<string>,
  errors: string[],
): void {
  if (!Array.isArray(sentences) || sentences.length !== 3 || !sentences.every(isNonEmptyString)) {
    errors.push(`${path}: must provide exactly 3 non-empty sentences`);
  }
  if (!Array.isArray(audioIds) || audioIds.length !== 3) {
    errors.push(`${path}: must provide exactly 3 audioSentenceIds`);
    return;
  }
  audioIds.forEach((sid, idx) => {
    registerAudioId(sid, `${path}.audioSentenceIds[${idx}]`, seenAudioIds, errors);
  });
}

function validateLiteracyItem(
  item: unknown,
  tier: number,
  path: string,
  seenAudioIds: Set<string>,
  errors: string[],
): void {
  if (!isRecord(item)) {
    errors.push(`${path}: item must be an object`);
    return;
  }
  if (!isNonEmptyString(item.id)) errors.push(`${path}.id: must be non-empty string`);
  if (!isNonEmptyString(item.spokenText)) errors.push(`${path}.spokenText: must be non-empty string`);
  registerAudioId(item.audioPromptId, `${path}.audioPromptId`, seenAudioIds, errors);

  const expectedKinds = ['audio_to_grapheme', 'syllable_build', 'word_build', 'micro_story'] as const;
  const expectedKind = expectedKinds[tier];
  if (item.kind !== expectedKind) {
    errors.push(`${path}.kind: expected "${expectedKind}" for tier ${tier}, got "${String(item.kind)}"`);
    return;
  }

  switch (item.kind) {
    case 'audio_to_grapheme': {
      if (!isNonEmptyString(item.visualPromptLabel)) {
        errors.push(`${path}.visualPromptLabel: must be non-empty string`);
      }
      if (!isNonEmptyString(item.target)) {
        errors.push(`${path}.target: must be non-empty string`);
        break;
      }
      if (isNonEmptyString(item.visualPromptLabel) && leaksTargetText(item.visualPromptLabel, item.target)) {
        errors.push(`${path}.visualPromptLabel: must not leak target "${item.target}"`);
      }
      if (!isNonEmptyString(item.phonemeCue)) {
        errors.push(`${path}.phonemeCue: must be non-empty string`);
      } else if (leaksTargetText(item.phonemeCue, item.target)) {
        errors.push(`${path}.phonemeCue: must not leak target "${item.target}"`);
      }
      if (!Array.isArray(item.choices) || item.choices.length < 4 || !item.choices.every(isNonEmptyString)) {
        errors.push(`${path}.choices: must have at least 4 non-empty options`);
      } else {
        const uniqueChoices = new Set(item.choices);
        if (uniqueChoices.size !== item.choices.length) {
          errors.push(`${path}.choices: options must be distinct`);
        }
        if (!uniqueChoices.has(item.target)) {
          errors.push(`${path}.choices: must include target "${item.target}"`);
        }
      }
      break;
    }
    case 'syllable_build': {
      if (!isNonEmptyString(item.visualPromptLabel)) {
        errors.push(`${path}.visualPromptLabel: must be non-empty string`);
      }
      validateTileAssemblyItem(item, 5, true, path, errors);
      break;
    }
    case 'word_build': {
      if (!isNonEmptyString(item.visualPromptLabel)) {
        errors.push(`${path}.visualPromptLabel: must be non-empty string`);
      }
      if (!isNonEmptyString(item.pictureEmoji)) {
        errors.push(`${path}.pictureEmoji: must be non-empty string`);
      }
      validateTileAssemblyItem(item, 4, true, path, errors);
      break;
    }
    case 'micro_story': {
      validateSentenceTriple(item.sentences, item.audioSentenceIds, path, seenAudioIds, errors);
      if (!isNonEmptyString(item.question)) {
        errors.push(`${path}.question: must be non-empty string`);
      }
      if (!Array.isArray(item.choices) || item.choices.length < 3) {
        errors.push(`${path}.choices: must have at least 3 choices`);
      } else {
        item.choices.forEach((choice, idx) => {
          if (!isRecord(choice) || !isNonEmptyString(choice.label) || !isNonEmptyString(choice.emoji)) {
            errors.push(`${path}.choices[${idx}]: must have non-empty label and emoji`);
          }
        });
        if (!isIntInRange(item.targetIndex, 0, item.choices.length - 1)) {
          errors.push(`${path}.targetIndex: must be a valid index into choices`);
        }
      }
      break;
    }
  }
}

function validateNumeracyItem(
  item: unknown,
  tier: number,
  path: string,
  seenAudioIds: Set<string>,
  errors: string[],
): void {
  if (!isRecord(item)) {
    errors.push(`${path}: item must be an object`);
    return;
  }
  if (!isNonEmptyString(item.id)) errors.push(`${path}.id: must be non-empty string`);
  if (!isNonEmptyString(item.visualPromptLabel)) errors.push(`${path}.visualPromptLabel: must be non-empty string`);
  if (!isNonEmptyString(item.spokenText)) errors.push(`${path}.spokenText: must be non-empty string`);
  registerAudioId(item.audioPromptId, `${path}.audioPromptId`, seenAudioIds, errors);

  const expectedKinds = ['subitize_or_count', 'quantity_compare', 'ten_frame_bond', 'visual_operation'] as const;
  const expectedKind = expectedKinds[tier];
  if (item.kind !== expectedKind) {
    errors.push(`${path}.kind: expected "${expectedKind}" for tier ${tier}, got "${String(item.kind)}"`);
    return;
  }

  switch (item.kind) {
    case 'subitize_or_count': {
      if (item.mode !== 'subitize' && item.mode !== 'count_basket') {
        errors.push(`${path}.mode: must be "subitize" or "count_basket"`);
      }
      if (!isIntInRange(item.targetCount, 1, 10)) {
        errors.push(`${path}.targetCount: must be integer in 1..10`);
      } else {
        validateUniqueNumberChoices(item.choices, item.targetCount, 4, path, errors);
      }
      break;
    }
    case 'quantity_compare': {
      if (!isIntInRange(item.leftCount, 1, 20) || !isIntInRange(item.rightCount, 1, 20)) {
        errors.push(`${path}: leftCount and rightCount must be integers in 1..20`);
      } else {
        const expected = expectedCompareSide(item.leftCount, item.rightCount);
        if (item.targetSide !== expected) {
          errors.push(`${path}.targetSide: expected "${expected}" for (${item.leftCount}, ${item.rightCount})`);
        }
      }
      break;
    }
    case 'ten_frame_bond': {
      if (item.targetSum !== 5 && item.targetSum !== 10) {
        errors.push(`${path}.targetSum: must be 5 or 10`);
      } else if (
        !isIntInRange(item.givenCount, 0, item.targetSum) ||
        !isIntInRange(item.missingCount, 0, item.targetSum) ||
        item.givenCount + item.missingCount !== item.targetSum
      ) {
        errors.push(`${path}: givenCount + missingCount must equal targetSum (${item.targetSum})`);
      }
      break;
    }
    case 'visual_operation': {
      if (item.operator !== '+' && item.operator !== '-') {
        errors.push(`${path}.operator: must be "+" or "-"`);
        break;
      }
      if (!isIntInRange(item.a, 0, 20) || !isIntInRange(item.b, 0, 20) || !isIntInRange(item.answer, 0, 20)) {
        errors.push(`${path}: a, b, and answer must be integers in 0..20`);
      } else {
        const expectedAnswer = item.operator === '+' ? item.a + item.b : item.a - item.b;
        if (item.answer !== expectedAnswer) {
          errors.push(`${path}.answer: expected ${expectedAnswer}, got ${item.answer}`);
        }
        validateUniqueNumberChoices(item.choices, item.answer, 4, path, errors);
      }
      validateSentenceTriple(item.storySentences, item.audioSentenceIds, path, seenAudioIds, errors);
      break;
    }
  }
}

function validateSkillList(
  skills: unknown,
  domain: Domain,
  expectedIds: readonly string[],
  seenAudioIds: Set<string>,
  errors: string[],
): void {
  const label = domain === 'literacy' ? 'literacySkills' : 'numeracySkills';
  if (!Array.isArray(skills) || skills.length !== expectedIds.length) {
    errors.push(`${label}: must contain exactly ${expectedIds.length} skills`);
    return;
  }

  const seenSkillIds = new Set<string>();
  const tierCounts = [0, 0, 0, 0];

  skills.forEach((skill, idx) => {
    const path = `${label}[${idx}]`;
    if (!isRecord(skill)) {
      errors.push(`${path}: skill must be an object`);
      return;
    }
    if (!isNonEmptyString(skill.id)) {
      errors.push(`${path}.id: must be non-empty string`);
    } else {
      if (seenSkillIds.has(skill.id)) {
        errors.push(`${path}.id: duplicate skill id "${skill.id}"`);
      }
      seenSkillIds.add(skill.id);
    }
    if (skill.domain !== domain) {
      errors.push(`${path}.domain: expected "${domain}"`);
    }
    if (!isIntInRange(skill.tier, 0, 3)) {
      errors.push(`${path}.tier: must be 0, 1, 2, or 3`);
    } else {
      tierCounts[skill.tier] += 1;
      const expectedPrefix = `${domain === 'literacy' ? 'lit' : 'num'}.L${skill.tier}.`;
      if (isNonEmptyString(skill.id) && !skill.id.startsWith(expectedPrefix)) {
        errors.push(`${path}.id: "${skill.id}" does not match tier ${skill.tier}`);
      }
    }
    if (!isNonEmptyString(skill.title)) errors.push(`${path}.title: must be non-empty string`);
    if (!isNonEmptyString(skill.spotCheckPrompt)) errors.push(`${path}.spotCheckPrompt: must be non-empty string`);

    if (!Array.isArray(skill.items) || skill.items.length < 4) {
      errors.push(`${path}.items: must have at least 4 constructive items`);
      return;
    }
    const seenItemIds = new Set<string>();
    const tier = isIntInRange(skill.tier, 0, 3) ? skill.tier : -1;
    skill.items.forEach((item, itemIdx) => {
      if (isRecord(item) && isNonEmptyString(item.id)) {
        if (seenItemIds.has(item.id)) {
          errors.push(`${path}.items[${itemIdx}].id: duplicate item id "${item.id}"`);
        }
        seenItemIds.add(item.id);
      }
      if (tier >= 0) {
        if (domain === 'literacy') {
          validateLiteracyItem(item, tier, `${path}.items[${itemIdx}]`, seenAudioIds, errors);
        } else {
          validateNumeracyItem(item, tier, `${path}.items[${itemIdx}]`, seenAudioIds, errors);
        }
      }
    });
  });

  for (const expectedId of expectedIds) {
    if (!seenSkillIds.has(expectedId)) {
      errors.push(`${label}: missing required skill id "${expectedId}"`);
    }
  }
  tierCounts.forEach((count, tier) => {
    if (count !== 4) {
      errors.push(`${label}: tier ${tier} must have 4 skills (got ${count})`);
    }
  });
}

function validateTarlLessons(lessons: unknown, errors: string[]): void {
  if (!Array.isArray(lessons) || lessons.length !== 6) {
    errors.push('tarlLessons: must contain exactly 6 lessons (3 literacy + 3 numeracy)');
    return;
  }
  const seenPairs = new Set<string>();
  lessons.forEach((lesson, idx) => {
    const path = `tarlLessons[${idx}]`;
    if (!isRecord(lesson)) {
      errors.push(`${path}: must be an object`);
      return;
    }
    if (!isNonEmptyString(lesson.id)) errors.push(`${path}.id: must be non-empty string`);
    if (lesson.domain !== 'literacy' && lesson.domain !== 'numeracy') {
      errors.push(`${path}.domain: must be "literacy" or "numeracy"`);
    }
    if (!TARL_GROUPS.includes(lesson.group as TarlGroup)) {
      errors.push(`${path}.group: invalid TaRL group "${String(lesson.group)}"`);
    }
    if (
      (lesson.domain === 'literacy' || lesson.domain === 'numeracy') &&
      TARL_GROUPS.includes(lesson.group as TarlGroup)
    ) {
      const pairKey = `${lesson.domain}:${lesson.group}`;
      if (seenPairs.has(pairKey)) {
        errors.push(`${path}: duplicate lesson for ${pairKey}`);
      }
      seenPairs.add(pairKey);
    }
    if (!isNonEmptyString(lesson.title)) errors.push(`${path}.title: must be non-empty string`);
    if (typeof lesson.durationMinutes !== 'number' || !Number.isFinite(lesson.durationMinutes) || lesson.durationMinutes <= 0) {
      errors.push(`${path}.durationMinutes: must be positive number`);
    }
    if (!isNonEmptyString(lesson.objective)) errors.push(`${path}.objective: must be non-empty string`);
    if (!Array.isArray(lesson.materials) || lesson.materials.length < 1 || !lesson.materials.every(isNonEmptyString)) {
      errors.push(`${path}.materials: must have at least 1 material`);
    }
    if (!Array.isArray(lesson.scriptSteps) || lesson.scriptSteps.length < 3 || !lesson.scriptSteps.every(isNonEmptyString)) {
      errors.push(`${path}.scriptSteps: must have at least 3 scripted steps`);
    }
    if (!isNonEmptyString(lesson.checkQuestion)) errors.push(`${path}.checkQuestion: must be non-empty string`);
  });
}

function validateEgraGrid(grid: unknown, errors: string[]): void {
  if (!isRecord(grid)) {
    errors.push('egraGrid: must be an object');
    return;
  }
  if (!Array.isArray(grid.letterSounds) || grid.letterSounds.length !== 20 || !grid.letterSounds.every(isNonEmptyString)) {
    errors.push('egraGrid.letterSounds: must contain exactly 20 non-empty strings');
  }
  if (!Array.isArray(grid.familiarWords) || grid.familiarWords.length !== 10 || !grid.familiarWords.every(isNonEmptyString)) {
    errors.push('egraGrid.familiarWords: must contain exactly 10 non-empty strings');
  }
  if (!Array.isArray(grid.storySentences) || grid.storySentences.length !== 3 || !grid.storySentences.every(isNonEmptyString)) {
    errors.push('egraGrid.storySentences: must contain exactly 3 non-empty sentences');
  }
  if (!Array.isArray(grid.comprehensionQuestions) || grid.comprehensionQuestions.length !== 3) {
    errors.push('egraGrid.comprehensionQuestions: must contain exactly 3 questions');
  } else {
    grid.comprehensionQuestions.forEach((q, idx) => {
      if (!isRecord(q) || !isNonEmptyString(q.question) || !isNonEmptyString(q.expectedAnswer)) {
        errors.push(`egraGrid.comprehensionQuestions[${idx}]: must have non-empty question and expectedAnswer`);
      }
    });
  }
}

function validateEgmaGrid(grid: unknown, errors: string[]): void {
  if (!isRecord(grid)) {
    errors.push('egmaGrid: must be an object');
    return;
  }
  if (
    !Array.isArray(grid.numbers) ||
    grid.numbers.length !== 15 ||
    !grid.numbers.every((n) => isIntInRange(n, 0, 99))
  ) {
    errors.push('egmaGrid.numbers: must contain exactly 15 integers');
  }
  if (!Array.isArray(grid.quantityPairs) || grid.quantityPairs.length !== 6) {
    errors.push('egmaGrid.quantityPairs: must contain exactly 6 pairs');
  } else {
    grid.quantityPairs.forEach((pair, idx) => {
      if (
        !isRecord(pair) ||
        !isIntInRange(pair.left, 1, 20) ||
        !isIntInRange(pair.right, 1, 20) ||
        pair.answer !== expectedCompareSide(pair.left, pair.right)
      ) {
        errors.push(`egmaGrid.quantityPairs[${idx}]: invalid quantity pair or answer`);
      }
    });
  }
  if (!Array.isArray(grid.operations) || grid.operations.length !== 10) {
    errors.push('egmaGrid.operations: must contain exactly 10 operations');
  } else {
    grid.operations.forEach((op, idx) => {
      if (
        !isRecord(op) ||
        (op.operator !== '+' && op.operator !== '-') ||
        !isIntInRange(op.a, 0, 20) ||
        !isIntInRange(op.b, 0, 20) ||
        !isIntInRange(op.answer, 0, 20) ||
        op.answer !== (op.operator === '+' ? op.a + op.b : op.a - op.b) ||
        !isNonEmptyString(op.prompt)
      ) {
        errors.push(`egmaGrid.operations[${idx}]: invalid operation`);
      }
    });
  }
}

/** Validates an unknown payload against the full Grade 1 LanguagePack schema and anti-guessing rules. */
export function validateLanguagePack(pack: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(pack)) {
    return { valid: false, errors: ['pack must be a non-null object'] };
  }

  if (!SUPPORTED_LANGUAGE_CODES.includes(pack.code as LanguageCode)) {
    errors.push(`code: unsupported language code "${String(pack.code)}"`);
  }
  if (!isNonEmptyString(pack.name)) errors.push('name: must be non-empty string');
  if (!isNonEmptyString(pack.regionLabel)) errors.push('regionLabel: must be non-empty string');
  if (pack.reviewStatus !== 'pilot_primary' && pack.reviewStatus !== 'starter_community_review') {
    errors.push(`reviewStatus: invalid status "${String(pack.reviewStatus)}"`);
  }

  const seenAudioIds = new Set<string>();
  validateSkillList(pack.literacySkills, 'literacy', EXPECTED_LITERACY_SKILL_IDS, seenAudioIds, errors);
  validateSkillList(pack.numeracySkills, 'numeracy', EXPECTED_NUMERACY_SKILL_IDS, seenAudioIds, errors);
  validateTarlLessons(pack.tarlLessons, errors);
  validateEgraGrid(pack.egraGrid, errors);
  validateEgmaGrid(pack.egmaGrid, errors);

  return { valid: errors.length === 0, errors };
}
