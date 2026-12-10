import { getLanguagePack } from '../data/languagePacks/index';
import {
  BADGE_ANIMALS,
  BADGE_COLORS,
  makeSkillProgressKey,
  resolveLanguageScope,
  type AssessmentRecord,
  type ChildProfile,
  type Domain,
  type MasteryStatus,
  type SkillProgress,
} from '../types/domain';

interface SeedLearnerSpec {
  id: string;
  displayName: string;
  podId: 'POD-1' | 'POD-2';
  animalIndex: number;
  colorIndex: number;
  tarlLevel: 0 | 1 | 2;
  dailyTechSeconds: number;
  oralCheckSkill?: { domain: Domain; skillId: string };
  baseline: {
    letterCorrect: number;
    letterElapsedSec: number;
    wordCorrect: number;
    wordElapsedSec: number;
    comprehensionCorrect: number;
    numberIdCorrect: number;
    quantityCorrect: number;
    operationsCorrect: number;
  };
  midline: {
    letterCorrect: number;
    letterElapsedSec: number;
    wordCorrect: number;
    wordElapsedSec: number;
    comprehensionCorrect: number;
    numberIdCorrect: number;
    quantityCorrect: number;
    operationsCorrect: number;
  };
}

const SAMPLE_LEARNERS: readonly SeedLearnerSpec[] = [
  // POD-1 (6 learners)
  {
    id: 'CL1-01',
    displayName: 'Amina',
    podId: 'POD-1',
    animalIndex: 0,
    colorIndex: 0,
    tarlLevel: 0,
    dailyTechSeconds: 240,
    baseline: { letterCorrect: 3, letterElapsedSec: 60, wordCorrect: 0, wordElapsedSec: 60, comprehensionCorrect: 0, numberIdCorrect: 4, quantityCorrect: 2, operationsCorrect: 1 },
    midline: { letterCorrect: 9, letterElapsedSec: 60, wordCorrect: 2, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 8, quantityCorrect: 4, operationsCorrect: 3 },
  },
  {
    id: 'CL1-02',
    displayName: 'Chidi',
    podId: 'POD-1',
    animalIndex: 1,
    colorIndex: 1,
    tarlLevel: 0,
    dailyTechSeconds: 310,
    oralCheckSkill: { domain: 'literacy', skillId: 'lit.L0.02' },
    baseline: { letterCorrect: 4, letterElapsedSec: 60, wordCorrect: 1, wordElapsedSec: 60, comprehensionCorrect: 0, numberIdCorrect: 5, quantityCorrect: 2, operationsCorrect: 2 },
    midline: { letterCorrect: 11, letterElapsedSec: 55, wordCorrect: 4, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 9, quantityCorrect: 4, operationsCorrect: 4 },
  },
  {
    id: 'CL1-03',
    displayName: 'Tunde',
    podId: 'POD-1',
    animalIndex: 2,
    colorIndex: 2,
    tarlLevel: 1,
    dailyTechSeconds: 360,
    baseline: { letterCorrect: 8, letterElapsedSec: 60, wordCorrect: 3, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 7, quantityCorrect: 3, operationsCorrect: 3 },
    midline: { letterCorrect: 15, letterElapsedSec: 50, wordCorrect: 7, wordElapsedSec: 45, comprehensionCorrect: 2, numberIdCorrect: 11, quantityCorrect: 5, operationsCorrect: 6 },
  },
  {
    id: 'CL1-04',
    displayName: 'Zainab',
    podId: 'POD-1',
    animalIndex: 3,
    colorIndex: 3,
    tarlLevel: 1,
    dailyTechSeconds: 420,
    oralCheckSkill: { domain: 'literacy', skillId: 'lit.L1.02' },
    baseline: { letterCorrect: 9, letterElapsedSec: 55, wordCorrect: 3, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 8, quantityCorrect: 4, operationsCorrect: 4 },
    midline: { letterCorrect: 16, letterElapsedSec: 48, wordCorrect: 8, wordElapsedSec: 40, comprehensionCorrect: 2, numberIdCorrect: 12, quantityCorrect: 5, operationsCorrect: 6 },
  },
  {
    id: 'CL1-05',
    displayName: 'Emeka',
    podId: 'POD-1',
    animalIndex: 4,
    colorIndex: 4,
    tarlLevel: 1,
    dailyTechSeconds: 290,
    baseline: { letterCorrect: 7, letterElapsedSec: 60, wordCorrect: 2, wordElapsedSec: 60, comprehensionCorrect: 0, numberIdCorrect: 7, quantityCorrect: 3, operationsCorrect: 3 },
    midline: { letterCorrect: 14, letterElapsedSec: 52, wordCorrect: 6, wordElapsedSec: 42, comprehensionCorrect: 1, numberIdCorrect: 11, quantityCorrect: 5, operationsCorrect: 5 },
  },
  {
    id: 'CL1-06',
    displayName: 'Kemi',
    podId: 'POD-1',
    animalIndex: 5,
    colorIndex: 0,
    tarlLevel: 2,
    dailyTechSeconds: 450,
    oralCheckSkill: { domain: 'literacy', skillId: 'lit.L2.01' },
    baseline: { letterCorrect: 12, letterElapsedSec: 50, wordCorrect: 5, wordElapsedSec: 45, comprehensionCorrect: 1, numberIdCorrect: 10, quantityCorrect: 4, operationsCorrect: 5 },
    midline: { letterCorrect: 18, letterElapsedSec: 40, wordCorrect: 9, wordElapsedSec: 25, comprehensionCorrect: 3, numberIdCorrect: 14, quantityCorrect: 6, operationsCorrect: 9 },
  },

  // POD-2 (6 learners)
  {
    id: 'CL1-07',
    displayName: 'Sadiq',
    podId: 'POD-2',
    animalIndex: 6,
    colorIndex: 1,
    tarlLevel: 0,
    dailyTechSeconds: 210,
    oralCheckSkill: { domain: 'numeracy', skillId: 'num.L0.02' },
    baseline: { letterCorrect: 4, letterElapsedSec: 60, wordCorrect: 1, wordElapsedSec: 60, comprehensionCorrect: 0, numberIdCorrect: 5, quantityCorrect: 2, operationsCorrect: 1 },
    midline: { letterCorrect: 10, letterElapsedSec: 58, wordCorrect: 3, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 9, quantityCorrect: 4, operationsCorrect: 4 },
  },
  {
    id: 'CL1-08',
    displayName: 'Ngozi',
    podId: 'POD-2',
    animalIndex: 7,
    colorIndex: 2,
    tarlLevel: 0,
    dailyTechSeconds: 270,
    baseline: { letterCorrect: 2, letterElapsedSec: 60, wordCorrect: 0, wordElapsedSec: 60, comprehensionCorrect: 0, numberIdCorrect: 4, quantityCorrect: 1, operationsCorrect: 1 },
    midline: { letterCorrect: 8, letterElapsedSec: 60, wordCorrect: 2, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 7, quantityCorrect: 3, operationsCorrect: 3 },
  },
  {
    id: 'CL1-09',
    displayName: 'Bola',
    podId: 'POD-2',
    animalIndex: 8,
    colorIndex: 3,
    tarlLevel: 1,
    dailyTechSeconds: 380,
    oralCheckSkill: { domain: 'numeracy', skillId: 'num.L1.02' },
    baseline: { letterCorrect: 8, letterElapsedSec: 58, wordCorrect: 3, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 8, quantityCorrect: 3, operationsCorrect: 4 },
    midline: { letterCorrect: 15, letterElapsedSec: 46, wordCorrect: 7, wordElapsedSec: 36, comprehensionCorrect: 2, numberIdCorrect: 13, quantityCorrect: 5, operationsCorrect: 7 },
  },
  {
    id: 'CL1-10',
    displayName: 'Yusuf',
    podId: 'POD-2',
    animalIndex: 9,
    colorIndex: 4,
    tarlLevel: 1,
    dailyTechSeconds: 330,
    baseline: { letterCorrect: 7, letterElapsedSec: 60, wordCorrect: 2, wordElapsedSec: 60, comprehensionCorrect: 1, numberIdCorrect: 7, quantityCorrect: 3, operationsCorrect: 3 },
    midline: { letterCorrect: 14, letterElapsedSec: 48, wordCorrect: 6, wordElapsedSec: 38, comprehensionCorrect: 2, numberIdCorrect: 12, quantityCorrect: 5, operationsCorrect: 6 },
  },
  {
    id: 'CL1-11',
    displayName: 'Ada',
    podId: 'POD-2',
    animalIndex: 10,
    colorIndex: 0,
    tarlLevel: 2,
    dailyTechSeconds: 460,
    baseline: { letterCorrect: 13, letterElapsedSec: 48, wordCorrect: 6, wordElapsedSec: 40, comprehensionCorrect: 1, numberIdCorrect: 11, quantityCorrect: 4, operationsCorrect: 6 },
    midline: { letterCorrect: 19, letterElapsedSec: 36, wordCorrect: 10, wordElapsedSec: 24, comprehensionCorrect: 3, numberIdCorrect: 15, quantityCorrect: 6, operationsCorrect: 9 },
  },
  {
    id: 'CL1-12',
    displayName: 'Dapo',
    podId: 'POD-2',
    animalIndex: 11,
    colorIndex: 1,
    tarlLevel: 2,
    dailyTechSeconds: 410,
    oralCheckSkill: { domain: 'numeracy', skillId: 'num.L2.02' },
    baseline: { letterCorrect: 11, letterElapsedSec: 52, wordCorrect: 5, wordElapsedSec: 44, comprehensionCorrect: 1, numberIdCorrect: 10, quantityCorrect: 4, operationsCorrect: 5 },
    midline: { letterCorrect: 17, letterElapsedSec: 42, wordCorrect: 9, wordElapsedSec: 26, comprehensionCorrect: 2, numberIdCorrect: 14, quantityCorrect: 6, operationsCorrect: 8 },
  },
];

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  if (!match) {
    throw new Error(`Invalid ISO date "${baseIso}" (expected YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const ms = Date.UTC(year, month, day + deltaDays);
  return new Date(ms).toISOString().slice(0, 10);
}

function buildAssessmentRecord(
  childId: string,
  snapshot: 'baseline' | 'midline',
  recordedAt: string,
  scores: SeedLearnerSpec['baseline'],
): AssessmentRecord {
  const clpm = Math.round((scores.letterCorrect * 60) / Math.max(scores.letterElapsedSec, 1));
  const cwpm = Math.round((scores.wordCorrect * 60) / Math.max(scores.wordElapsedSec, 1));
  return {
    id: `${childId}::en-NG::${snapshot}`,
    childId,
    languageCode: 'en-NG',
    snapshot,
    recordedAt,
    literacy: {
      letterCorrect: scores.letterCorrect,
      letterElapsedSec: scores.letterElapsedSec,
      clpm,
      wordCorrect: scores.wordCorrect,
      wordElapsedSec: scores.wordElapsedSec,
      cwpm,
      comprehensionCorrect: scores.comprehensionCorrect,
      mastered: scores.letterCorrect >= 16 && cwpm >= 20 && scores.comprehensionCorrect >= 2,
    },
    numeracy: {
      numberIdCorrect: scores.numberIdCorrect,
      quantityCorrect: scores.quantityCorrect,
      operationsCorrect: scores.operationsCorrect,
      mastered:
        scores.numberIdCorrect >= 12 &&
        scores.quantityCorrect >= 5 &&
        scores.operationsCorrect >= 7,
    },
  };
}

function makeProgressRecord(params: {
  childId: string;
  domain: Domain;
  skillId: string;
  tier: 0 | 1 | 2 | 3;
  status: MasteryStatus;
  practiceDays: string[];
  updatedIso: string;
  verifiedIso?: string;
}): SkillProgress {
  const languageScope = resolveLanguageScope(params.domain, 'en-NG');
  const isMastered = params.status === 'mastered';
  const isOralPending = params.status === 'needs_oral_check';
  return {
    key: makeSkillProgressKey(params.childId, languageScope, params.skillId),
    childId: params.childId,
    languageScope,
    skillId: params.skillId,
    domain: params.domain,
    tier: params.tier,
    status: params.status,
    attempts: isMastered ? 8 : isOralPending ? 5 : 4,
    correctAttempts: isMastered ? 7 : isOralPending ? 4 : 3,
    distinctPracticeDays: params.practiceDays,
    oralAttemptRecorded: isMastered || isOralPending,
    teacherDecision: isMastered ? 'mastered' : undefined,
    teacherVerifiedAt: isMastered ? params.verifiedIso : undefined,
    updatedAt: params.updatedIso,
  };
}

/**
 * Generates an authentic 12-learner Nigerian Grade 1 sample classroom (`CL1-01`..`CL1-12`)
 * across `POD-1` and `POD-2` with TaRL Level 0/1/2 progression, pending oral spot-checks,
 * and baseline + midline EGRA/EGMA assessment records.
 */
export function buildSampleNigerianClassroom(
  todayIso: string = new Date().toISOString().slice(0, 10),
): {
  children: ChildProfile[];
  progress: SkillProgress[];
  assessments: AssessmentRecord[];
} {
  const pack = getLanguagePack('en-NG');
  const createdDate = shiftIsoDate(todayIso, -21);
  const midlineDate = shiftIsoDate(todayIso, -2);
  const dayA = shiftIsoDate(todayIso, -10);
  const dayB = shiftIsoDate(todayIso, -6);
  const dayC = shiftIsoDate(todayIso, -3);
  const dayD = shiftIsoDate(todayIso, -1);

  const children: ChildProfile[] = [];
  const progress: SkillProgress[] = [];
  const assessments: AssessmentRecord[] = [];

  for (const spec of SAMPLE_LEARNERS) {
    const animal = BADGE_ANIMALS[spec.animalIndex];
    const color = BADGE_COLORS[spec.colorIndex];

    children.push({
      id: spec.id,
      displayName: spec.displayName,
      podId: spec.podId,
      badgeAnimal: animal.id,
      badgeColor: color.id,
      preferredLanguage: 'en-NG',
      dailyTechSeconds: {
        [todayIso]: spec.dailyTechSeconds,
      },
      createdAt: `${createdDate}T08:00:00.000Z`,
    });

    const allSkills = [...pack.literacySkills, ...pack.numeracySkills];
    for (const skill of allSkills) {
      const isOralTarget =
        spec.oralCheckSkill?.domain === skill.domain &&
        spec.oralCheckSkill?.skillId === skill.id;

      if (skill.tier < spec.tarlLevel) {
        progress.push(
          makeProgressRecord({
            childId: spec.id,
            domain: skill.domain,
            skillId: skill.id,
            tier: skill.tier,
            status: 'mastered',
            practiceDays: [dayA, dayB],
            updatedIso: `${dayB}T10:30:00.000Z`,
            verifiedIso: `${dayB}T11:00:00.000Z`,
          }),
        );
      } else if (skill.tier === spec.tarlLevel) {
        const indexInTier = Number(skill.id.split('.')[2]) - 1;
        if (isOralTarget) {
          progress.push(
            makeProgressRecord({
              childId: spec.id,
              domain: skill.domain,
              skillId: skill.id,
              tier: skill.tier,
              status: 'needs_oral_check',
              practiceDays: [dayC, dayD],
              updatedIso: `${dayD}T10:15:00.000Z`,
            }),
          );
        } else if (indexInTier === 0) {
          progress.push(
            makeProgressRecord({
              childId: spec.id,
              domain: skill.domain,
              skillId: skill.id,
              tier: skill.tier,
              status: 'mastered',
              practiceDays: [dayB, dayC],
              updatedIso: `${dayC}T09:45:00.000Z`,
              verifiedIso: `${dayC}T10:00:00.000Z`,
            }),
          );
        } else if (indexInTier === 1 || indexInTier === 2) {
          progress.push(
            makeProgressRecord({
              childId: spec.id,
              domain: skill.domain,
              skillId: skill.id,
              tier: skill.tier,
              status: 'practicing',
              practiceDays: [dayD],
              updatedIso: `${dayD}T09:30:00.000Z`,
            }),
          );
        }
      }
    }

    assessments.push(
      buildAssessmentRecord(spec.id, 'baseline', `${createdDate}T09:00:00.000Z`, spec.baseline),
      buildAssessmentRecord(spec.id, 'midline', `${midlineDate}T09:00:00.000Z`, spec.midline),
    );
  }

  return { children, progress, assessments };
}
