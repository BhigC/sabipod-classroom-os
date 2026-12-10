import { TARL_GROUPS, type LanguagePack, type TarlMiniLesson } from '../data/languagePacks/schema';
import {
  type AssessmentRecord,
  type ChildProfile,
  type Domain,
  type LanguageCode,
  type SkillProgress,
  type TarlGroup,
  resolveLanguageScope,
} from '../types/domain';
import { countMasteredTiers } from './masteryEngine';

export interface TarlClassification {
  group: TarlGroup;
  source: 'pod_mastery' | 'egra_override';
  masteredTierCount: number;
}

export interface ClassroomTarlGroupBucket {
  group: TarlGroup;
  lesson: TarlMiniLesson;
  children: Array<{ child: ChildProfile; source: 'pod_mastery' | 'egra_override' }>;
}

function tierCountToTarlGroup(masteredTierCount: number): TarlGroup {
  if (masteredTierCount <= 0) return 'level_0_foundations';
  if (masteredTierCount === 1) return 'level_1_builders';
  return 'level_2_readers_solvers';
}

function countAssessmentTiers(record: AssessmentRecord, domain: Domain): number {
  if (domain === 'literacy') {
    const tier0Passed = record.literacy.letterCorrect >= 16;
    if (!tier0Passed) return 0;
    const tier1Passed = record.literacy.cwpm >= 20;
    if (!tier1Passed) return 1;
    const tier2And3Passed = record.literacy.comprehensionCorrect >= 2;
    return tier2And3Passed ? 3 : 2;
  }

  const tier0Passed = record.numeracy.numberIdCorrect >= 12;
  if (!tier0Passed) return 0;
  const tier1Passed = record.numeracy.quantityCorrect >= 5;
  if (!tier1Passed) return 1;
  const tier2And3Passed = record.numeracy.operationsCorrect >= 7;
  return tier2And3Passed ? 3 : 2;
}

function findLatestTimestampMs(timestamps: string[]): number {
  let maxMs = -Infinity;
  for (const ts of timestamps) {
    const parsed = Date.parse(ts);
    if (Number.isFinite(parsed) && parsed > maxMs) {
      maxMs = parsed;
    }
  }
  return maxMs;
}

/** Classifies a learner into one of 3 TaRL levels, honoring newer EGRA/EGMA assessments over pod progress. */
export function classifyChildTarlGroup(opts: {
  childId: string;
  domain: Domain;
  languageCode: LanguageCode;
  progress: SkillProgress[];
  assessments: AssessmentRecord[];
  pack: LanguagePack;
}): TarlClassification {
  const scope = resolveLanguageScope(opts.domain, opts.languageCode);
  const childProgress = opts.progress.filter(
    (p) => p.childId === opts.childId && p.domain === opts.domain && p.languageScope === scope,
  );

  const matchingAssessments = opts.assessments.filter(
    (a) => a.childId === opts.childId && (opts.domain === 'numeracy' || a.languageCode === opts.languageCode),
  );

  let latestAssessment: AssessmentRecord | undefined;
  let latestAssessmentMs = -Infinity;
  for (const record of matchingAssessments) {
    const ms = Date.parse(record.recordedAt);
    if (Number.isFinite(ms) && ms > latestAssessmentMs) {
      latestAssessmentMs = ms;
      latestAssessment = record;
    }
  }

  const latestProgressMs = findLatestTimestampMs(childProgress.map((p) => p.updatedAt));

  if (latestAssessment && (childProgress.length === 0 || latestAssessmentMs > latestProgressMs)) {
    const masteredTierCount = countAssessmentTiers(latestAssessment, opts.domain);
    return {
      group: tierCountToTarlGroup(masteredTierCount),
      source: 'egra_override',
      masteredTierCount,
    };
  }

  const masteredTierCount = countMasteredTiers(childProgress, opts.domain, opts.languageCode, opts.pack);
  return {
    group: tierCountToTarlGroup(masteredTierCount),
    source: 'pod_mastery',
    masteredTierCount,
  };
}

/** Groups a classroom roster into the 3 TaRL levels paired with the language pack's mini-lessons. */
export function buildClassroomTarlGroups(opts: {
  children: ChildProfile[];
  domain: Domain;
  languageCode: LanguageCode;
  progress: SkillProgress[];
  assessments: AssessmentRecord[];
  pack: LanguagePack;
}): ClassroomTarlGroupBucket[] {
  const buckets = new Map<TarlGroup, ClassroomTarlGroupBucket>();

  for (const group of TARL_GROUPS) {
    const lesson = opts.pack.tarlLessons.find((l) => l.domain === opts.domain && l.group === group);
    if (!lesson) {
      throw new Error(`Missing TaRL mini-lesson for ${opts.domain}:${group} in pack ${opts.pack.code}`);
    }
    buckets.set(group, { group, lesson, children: [] });
  }

  for (const child of opts.children) {
    const classification = classifyChildTarlGroup({
      childId: child.id,
      domain: opts.domain,
      languageCode: opts.languageCode,
      progress: opts.progress,
      assessments: opts.assessments,
      pack: opts.pack,
    });
    buckets.get(classification.group)!.children.push({
      child,
      source: classification.source,
    });
  }

  return TARL_GROUPS.map((group) => buckets.get(group)!);
}
