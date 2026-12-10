import type { LanguagePack } from '../data/languagePacks/schema';
import {
  type Domain,
  type LanguageCode,
  type MasteryStatus,
  type SkillProgress,
  type ChildProfile,
  makeSkillProgressKey,
  resolveLanguageScope,
} from '../types/domain';

export const ROTATION_PROMPT_SEC = 1200;
export const SOFT_WARNING_SEC = 2700;
export const HARD_LOCK_SEC = 3600;
export const MASTERY_ACCURACY_MIN = 0.8;
export const MIN_CONSTRUCTIVE_ITEMS = 4;
export const TIER_UNLOCK_RATIO = 0.7;
export const RAPID_TAP_WINDOW_MS = 600;
export const SEL_MISS_THRESHOLD = 2;

const DEMO_SPACED_INTERVAL_MS = 60_000;

export interface DailyTechState {
  secondsUsed: number;
  status: 'ok' | 'rotation_prompt' | 'soft_warning' | 'hard_locked';
  remainingSeconds: number;
}

export interface RecordSkillSessionInput {
  childId: string;
  domain: Domain;
  languageCode: LanguageCode;
  skillId: string;
  tier: 0 | 1 | 2 | 3;
  correctCount: number;
  totalCount: number;
  oralAttemptRecorded: boolean;
  oralFallbackNoMic?: boolean;
  nowIso: string;
  demoSpacedMode: boolean;
}

/** Computes a learner's daily tablet usage status and remaining time for a calendar date. */
export function getDailyTechState(child: ChildProfile, isoDate: string): DailyTechState {
  const secondsUsed = Math.max(0, child.dailyTechSeconds[isoDate] ?? 0);
  const remainingSeconds = Math.max(0, HARD_LOCK_SEC - secondsUsed);

  let status: DailyTechState['status'] = 'ok';
  if (secondsUsed >= HARD_LOCK_SEC) {
    status = 'hard_locked';
  } else if (secondsUsed >= SOFT_WARNING_SEC) {
    status = 'soft_warning';
  } else if (secondsUsed >= ROTATION_PROMPT_SEC) {
    status = 'rotation_prompt';
  }

  return { secondsUsed, status, remainingSeconds };
}

/** Updates skill progress with anti-guessing accuracy, oral check, and spacing gates. */
export function recordSkillSession(
  existing: SkillProgress | undefined,
  input: RecordSkillSessionInput,
): SkillProgress {
  const languageScope = resolveLanguageScope(input.domain, input.languageCode);
  const key = existing?.key ?? makeSkillProgressKey(input.childId, languageScope, input.skillId);

  const sessionPassed =
    input.totalCount >= MIN_CONSTRUCTIVE_ITEMS &&
    input.correctCount / input.totalCount >= MASTERY_ACCURACY_MIN;

  const daySet = new Set(existing?.distinctPracticeDays ?? []);
  if (sessionPassed) {
    daySet.add(input.nowIso.slice(0, 10));
  }
  const distinctPracticeDays = Array.from(daySet).sort();

  const lastDemoSessionAt = sessionPassed ? input.nowIso : existing?.lastDemoSessionAt;
  const oralAttemptRecorded = Boolean(existing?.oralAttemptRecorded || input.oralAttemptRecorded);
  const oralFallbackNoMic =
    input.oralFallbackNoMic !== undefined ? input.oralFallbackNoMic : existing?.oralFallbackNoMic;

  const prevDemoMs = existing?.lastDemoSessionAt ? Date.parse(existing.lastDemoSessionAt) : NaN;
  const nowMs = Date.parse(input.nowIso);
  const demoSpacingMet =
    input.demoSpacedMode &&
    Number.isFinite(prevDemoMs) &&
    Number.isFinite(nowMs) &&
    nowMs - prevDemoMs >= DEMO_SPACED_INTERVAL_MS &&
    sessionPassed;
  const spacingMet = distinctPracticeDays.length >= 2 || demoSpacingMet;

  let status: MasteryStatus;
  if (existing?.status === 'mastered') {
    status = 'mastered';
  } else if (existing?.status === 'needs_oral_check') {
    status = 'needs_oral_check';
  } else if (sessionPassed && oralAttemptRecorded && spacingMet) {
    status = 'needs_oral_check';
  } else {
    status = 'practicing';
  }

  const next: SkillProgress = {
    key,
    childId: input.childId,
    languageScope,
    skillId: input.skillId,
    domain: input.domain,
    tier: input.tier,
    status,
    attempts: (existing?.attempts ?? 0) + input.totalCount,
    correctAttempts: (existing?.correctAttempts ?? 0) + input.correctCount,
    distinctPracticeDays,
    oralAttemptRecorded,
    updatedAt: input.nowIso,
  };

  if (lastDemoSessionAt !== undefined) next.lastDemoSessionAt = lastDemoSessionAt;
  if (oralFallbackNoMic !== undefined) next.oralFallbackNoMic = oralFallbackNoMic;
  if (existing?.teacherDecision !== undefined) next.teacherDecision = existing.teacherDecision;
  if (existing?.teacherVerifiedAt !== undefined) next.teacherVerifiedAt = existing.teacherVerifiedAt;

  return next;
}

/** Applies a teacher's live spot-check verdict to either certify mastery or request a fresh retry. */
export function applyTeacherSpotCheck(
  existing: SkillProgress,
  decision: 'mastered' | 'retry',
  nowIso: string,
): SkillProgress {
  if (decision === 'mastered') {
    return {
      ...existing,
      status: 'mastered',
      teacherDecision: 'mastered',
      teacherVerifiedAt: nowIso,
      updatedAt: nowIso,
    };
  }

  return {
    ...existing,
    status: 'practicing',
    teacherDecision: 'retry',
    teacherVerifiedAt: nowIso,
    oralAttemptRecorded: false,
    updatedAt: nowIso,
  };
}

/** Counts how many sequential tiers (0..3) have reached the mastery unlock ratio. */
export function countMasteredTiers(
  childProgress: SkillProgress[],
  domain: Domain,
  languageCode: LanguageCode,
  pack: LanguagePack,
): number {
  const targetScope = resolveLanguageScope(domain, languageCode);
  const packSkills = domain === 'literacy' ? pack.literacySkills : pack.numeracySkills;

  const masteredSkillIds = new Set(
    childProgress
      .filter((p) => p.domain === domain && p.languageScope === targetScope && p.status === 'mastered')
      .map((p) => p.skillId),
  );

  let masteredTiers = 0;
  for (const tier of [0, 1, 2, 3] as const) {
    const skillsInTier = packSkills.filter((s) => s.tier === tier);
    if (skillsInTier.length === 0) break;
    const masteredCount = skillsInTier.filter((s) => masteredSkillIds.has(s.id)).length;
    if (masteredCount / skillsInTier.length >= TIER_UNLOCK_RATIO) {
      masteredTiers += 1;
    } else {
      break;
    }
  }
  return masteredTiers;
}

/** Returns the highest unlocked tier (0..3) based on sequential 70% mastery per tier. */
export function getUnlockedMaxTier(
  childProgress: SkillProgress[],
  domain: Domain,
  languageCode: LanguageCode,
  pack: LanguagePack,
): 0 | 1 | 2 | 3 {
  return Math.min(3, countMasteredTiers(childProgress, domain, languageCode, pack)) as 0 | 1 | 2 | 3;
}

/** Detects rapid-tap spam (3 wrong taps inside 600ms) and SEL breath-reset triggers (2+ misses). */
export function evaluateTapBehavior(
  wrongTimestampsMs: number[],
  consecutiveMisses: number,
): { triggerCooldown: boolean; triggerSelReset: boolean } {
  const len = wrongTimestampsMs.length;
  const triggerCooldown =
    len >= 3 && wrongTimestampsMs[len - 1] - wrongTimestampsMs[len - 3] < RAPID_TAP_WINDOW_MS;
  const triggerSelReset = consecutiveMisses >= SEL_MISS_THRESHOLD;
  return { triggerCooldown, triggerSelReset };
}
