export type LanguageCode = 'en-NG' | 'yo-NG' | 'ha-NG' | 'rw-RW' | 'sw-KE';
export type LanguageScope = LanguageCode | 'universal'; // 'universal' for numeracy
export type Domain = 'literacy' | 'numeracy';
export type MasteryStatus = 'unseen' | 'practicing' | 'needs_oral_check' | 'mastered';
export type TarlGroup = 'level_0_foundations' | 'level_1_builders' | 'level_2_readers_solvers';

export interface BadgeAnimal {
  id: string;
  label: string;
  emoji: string;
}

export interface BadgeColor {
  id: string;
  label: string;
  hex: string;
  pattern: string;
}

export interface ChildProfile {
  id: string; // Pseudonymous ID, e.g. "CL1-04" (no surnames stored)
  displayName: string; // First name / classroom nickname only
  podId: string; // Assigned tablet pod "POD-1".."POD-8" (supports 80 kids: 10/pod)
  badgeAnimal: string; // 16 distinct animal icons
  badgeColor: string; // 5 high-contrast colorblind-safe hues (16 x 5 = 80 unique badges)
  preferredLanguage: LanguageCode;
  dailyTechSeconds: Record<string, number>; // "YYYY-MM-DD" -> seconds used
  createdAt: string;
}

export interface SkillProgress {
  key: string; // Composite PK: `${childId}::${languageScope}::${skillId}`
  childId: string;
  languageScope: LanguageScope; // LanguageCode for literacy; 'universal' for numeracy
  skillId: string; // e.g. "lit.L0.01" or "num.L2.03"
  domain: Domain;
  tier: 0 | 1 | 2 | 3;
  status: MasteryStatus;
  attempts: number;
  correctAttempts: number;
  distinctPracticeDays: string[]; // Unique ISO dates "YYYY-MM-DD" with >=80% constructive accuracy
  lastDemoSessionAt?: string; // Used only when Teacher enables "Demo Spaced Mode" (1-min spacing)
  oralAttemptRecorded: boolean; // Set true after RAM-only VAD >=350ms or explicit no-mic self-check
  oralFallbackNoMic?: boolean; // True when completed without mic hardware/permission
  teacherDecision?: 'mastered' | 'retry';
  teacherVerifiedAt?: string; // ISO timestamp from live Spot-Check or EGRA/EGMA pass
  updatedAt: string;
}

export interface AssessmentRecord {
  id: string;
  childId: string;
  languageCode: LanguageCode;
  snapshot: 'baseline' | 'midline' | 'endline';
  recordedAt: string;
  literacy: {
    letterCorrect: number; // out of 20
    letterElapsedSec: number; // 1..60
    clpm: number; // round(letterCorrect * 60 / max(letterElapsedSec, 1))
    wordCorrect: number; // out of 10 familiar decodable words
    wordElapsedSec: number; // 1..60
    cwpm: number; // round(wordCorrect * 60 / max(wordElapsedSec, 1))
    comprehensionCorrect: number; // 0..3
    mastered: boolean; // letterCorrect>=16 (80%) && cwpm>=20 && comprehensionCorrect>=2
  };
  numeracy: {
    numberIdCorrect: number; // out of 15
    quantityCorrect: number; // out of 6
    operationsCorrect: number; // out of 10 (add/sub within 20)
    mastered: boolean; // numberIdCorrect>=12 (80%) && quantityCorrect>=5 && operationsCorrect>=7
  };
}

export interface AppSettings {
  teacherPin: string;
  pinCustomized: boolean;
  demoSpacedMode: boolean;
  activeLanguage: LanguageCode;
  activePodId: string;
}

export interface TeacherVoiceClip {
  promptKey: string;
  languageCode: LanguageCode;
  kind: 'single' | 'sentence';
  durationMs: number;
  blob: Blob;
  updatedAt: string;
}

/** 16 distinct animals for non-literate 3-second child badge login (16 x 5 = 80 badges). */
export const BADGE_ANIMALS: BadgeAnimal[] = [
  { id: 'lion', label: 'Lion', emoji: '🦁' },
  { id: 'turtle', label: 'Turtle', emoji: '🐢' },
  { id: 'elephant', label: 'Elephant', emoji: '🐘' },
  { id: 'sunbird', label: 'Sunbird', emoji: '🐦' },
  { id: 'goat', label: 'Goat', emoji: '🐐' },
  { id: 'fish', label: 'Fish', emoji: '🐟' },
  { id: 'bee', label: 'Bee', emoji: '🐝' },
  { id: 'butterfly', label: 'Butterfly', emoji: '🦋' },
  { id: 'giraffe', label: 'Giraffe', emoji: '🦒' },
  { id: 'zebra', label: 'Zebra', emoji: '🦓' },
  { id: 'monkey', label: 'Monkey', emoji: '🐒' },
  { id: 'hippo', label: 'Hippo', emoji: '🦛' },
  { id: 'antelope', label: 'Antelope', emoji: '🦌' },
  { id: 'frog', label: 'Frog', emoji: '🐸' },
  { id: 'owl', label: 'Owl', emoji: '🦉' },
  { id: 'rabbit', label: 'Rabbit', emoji: '🐇' },
];

/** 5 colorblind-safe high-contrast daylight hues, each paired with a distinct pattern name. */
export const BADGE_COLORS: BadgeColor[] = [
  { id: 'crimson', label: 'Crimson Red', hex: '#B91C1C', pattern: 'stripes' },
  { id: 'cobalt', label: 'Cobalt Blue', hex: '#1D4ED8', pattern: 'dots' },
  { id: 'ochre', label: 'Ochre Gold', hex: '#B45309', pattern: 'solid' },
  { id: 'emerald', label: 'Emerald Green', hex: '#047857', pattern: 'checks' },
  { id: 'plum', label: 'Plum Purple', hex: '#6D28D9', pattern: 'waves' },
];

export const POD_IDS = [
  'POD-1',
  'POD-2',
  'POD-3',
  'POD-4',
  'POD-5',
  'POD-6',
  'POD-7',
  'POD-8',
] as const;

export const EPOCH_DATE_ISO = '2026-12-01';
export const DEFAULT_TEACHER_PIN = '1234';

/** Builds the deterministic primary key for a child's skill progress record. */
export function makeSkillProgressKey(
  childId: string,
  languageScope: LanguageScope,
  skillId: string,
): string {
  return `${childId}::${languageScope}::${skillId}`;
}

/** Numeracy skills transfer universally across languages; literacy skills stay scoped to a language. */
export function resolveLanguageScope(
  domain: Domain,
  languageCode: LanguageCode,
): LanguageScope {
  return domain === 'numeracy' ? 'universal' : languageCode;
}

/** Returns all 80 unique (animal, color) badge combinations for up to 80 learners. */
export function getAllBadgeCombinations(): Array<{ animal: BadgeAnimal; color: BadgeColor }> {
  const combinations: Array<{ animal: BadgeAnimal; color: BadgeColor }> = [];
  for (const animal of BADGE_ANIMALS) {
    for (const color of BADGE_COLORS) {
      combinations.push({ animal, color });
    }
  }
  return combinations;
}

/** Validates that a pod identifier is strictly one of POD-1 through POD-8. */
export function isValidPodId(podId: string): boolean {
  return (POD_IDS as readonly string[]).includes(podId);
}
