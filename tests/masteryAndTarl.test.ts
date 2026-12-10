import { describe, expect, it } from 'vitest';
import {
  HARD_LOCK_SEC,
  MASTERY_ACCURACY_MIN,
  MIN_CONSTRUCTIVE_ITEMS,
  RAPID_TAP_WINDOW_MS,
  ROTATION_PROMPT_SEC,
  SEL_MISS_THRESHOLD,
  SOFT_WARNING_SEC,
  TIER_UNLOCK_RATIO,
  applyTeacherSpotCheck,
  evaluateTapBehavior,
  getDailyTechState,
  getUnlockedMaxTier,
  recordSkillSession,
} from '../src/engines/masteryEngine';
import { buildClassroomTarlGroups, classifyChildTarlGroup } from '../src/engines/tarlEngine';
import { getLanguagePack } from '../src/data/languagePacks';
import type { AssessmentRecord, ChildProfile, SkillProgress } from '../src/types/domain';

describe('mastery state machine and TaRL engine', () => {
  it('exports the exact mandated constants', () => {
    expect(ROTATION_PROMPT_SEC).toBe(1200);
    expect(SOFT_WARNING_SEC).toBe(2700);
    expect(HARD_LOCK_SEC).toBe(3600);
    expect(MASTERY_ACCURACY_MIN).toBe(0.8);
    expect(MIN_CONSTRUCTIVE_ITEMS).toBe(4);
    expect(TIER_UNLOCK_RATIO).toBe(0.7);
    expect(RAPID_TAP_WINDOW_MS).toBe(600);
    expect(SEL_MISS_THRESHOLD).toBe(2);
  });

  it('blocks same-day promotion to needs_oral_check, allows >=2 distinct days or Demo Spaced Mode >=60s, and requires teacher approval for mastered', () => {
    const s1 = recordSkillSession(undefined, {
      childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: true, nowIso: '2026-12-10T09:00:00Z', demoSpacedMode: false,
    });
    expect(s1.status).toBe('practicing');

    // Same day again still practicing in normal mode
    const s2SameDay = recordSkillSession(s1, {
      childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: true, nowIso: '2026-12-10T10:00:00Z', demoSpacedMode: false,
    });
    expect(s2SameDay.status).toBe('practicing');

    // Next day promotes to needs_oral_check (never directly to mastered!)
    const s3NextDay = recordSkillSession(s2SameDay, {
      childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 4, totalCount: 5, oralAttemptRecorded: true, nowIso: '2026-12-11T09:00:00Z', demoSpacedMode: false,
    });
    expect(s3NextDay.status).toBe('needs_oral_check');

    // Demo spaced mode allows >=60s apart on same day
    const sDemo = recordSkillSession(s1, {
      childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: true, nowIso: '2026-12-10T09:02:00Z', demoSpacedMode: true,
    });
    expect(sDemo.status).toBe('needs_oral_check');

    const mastered = applyTeacherSpotCheck(s3NextDay, 'mastered', '2026-12-11T10:00:00Z');
    expect(mastered.status).toBe('mastered');
    expect(mastered.teacherDecision).toBe('mastered');
    expect(mastered.teacherVerifiedAt).toBe('2026-12-11T10:00:00Z');

    const retried = applyTeacherSpotCheck(mastered, 'retry', '2026-12-11T10:05:00Z');
    expect(retried.status).toBe('practicing');
    expect(retried.teacherDecision).toBe('retry');
    expect(retried.oralAttemptRecorded).toBe(false);
  });

  it('requires >=80% accuracy, >=4 items, and oral attempt before promoting; preserves mastered status', () => {
    // Low accuracy does not add practice day or lastDemoSessionAt
    const lowAcc = recordSkillSession(undefined, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 3, totalCount: 4, oralAttemptRecorded: true, nowIso: '2026-12-10T09:00:00Z', demoSpacedMode: false,
    });
    expect(lowAcc.distinctPracticeDays).toEqual([]);
    expect(lowAcc.lastDemoSessionAt).toBeUndefined();
    expect(lowAcc.status).toBe('practicing');

    // Too few items (< 4) even with 100% does not add practice day
    const tooFew = recordSkillSession(lowAcc, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.01', tier: 0,
      correctCount: 3, totalCount: 3, oralAttemptRecorded: true, nowIso: '2026-12-11T09:00:00Z', demoSpacedMode: false,
    });
    expect(tooFew.distinctPracticeDays).toEqual([]);
    expect(tooFew.status).toBe('practicing');

    // Two passing days without oralAttemptRecorded stays practicing
    const d1NoOral = recordSkillSession(undefined, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.02', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: false, nowIso: '2026-12-10T09:00:00Z', demoSpacedMode: false,
    });
    const d2NoOral = recordSkillSession(d1NoOral, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.02', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: false, nowIso: '2026-12-11T09:00:00Z', demoSpacedMode: false,
    });
    expect(d2NoOral.distinctPracticeDays).toEqual(['2026-12-10', '2026-12-11']);
    expect(d2NoOral.status).toBe('practicing');

    // Oral attempt recorded on third day promotes
    const d3WithOral = recordSkillSession(d2NoOral, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.02', tier: 0,
      correctCount: 4, totalCount: 4, oralAttemptRecorded: true, oralFallbackNoMic: true, nowIso: '2026-12-12T09:00:00Z', demoSpacedMode: false,
    });
    expect(d3WithOral.status).toBe('needs_oral_check');
    expect(d3WithOral.oralFallbackNoMic).toBe(true);

    // Mastered stays mastered on further sessions
    const approved = applyTeacherSpotCheck(d3WithOral, 'mastered', '2026-12-12T10:00:00Z');
    const practicedAfterMastery = recordSkillSession(approved, {
      childId: 'CL1-02', domain: 'literacy', languageCode: 'en-NG', skillId: 'lit.L0.02', tier: 0,
      correctCount: 1, totalCount: 4, oralAttemptRecorded: false, nowIso: '2026-12-13T09:00:00Z', demoSpacedMode: false,
    });
    expect(practicedAfterMastery.status).toBe('mastered');
  });

  it('enforces 20m rotation, 45m warning, 60m hard lock and midnight date rollover', () => {
    const child: ChildProfile = {
      id: 'CL1-01', displayName: 'Ada', podId: 'POD-1', badgeAnimal: 'lion', badgeColor: 'crimson',
      preferredLanguage: 'en-NG',
      dailyTechSeconds: {
        '2026-12-08': 1199,
        '2026-12-09': 1200,
        '2026-12-10': 3600,
        '2026-12-12': 2700,
      },
      createdAt: '2026-12-01T00:00:00Z',
    };
    expect(getDailyTechState(child, '2026-12-08')).toEqual({
      secondsUsed: 1199, status: 'ok', remainingSeconds: 2401,
    });
    expect(getDailyTechState(child, '2026-12-09')).toEqual({
      secondsUsed: 1200, status: 'rotation_prompt', remainingSeconds: 2400,
    });
    expect(getDailyTechState(child, '2026-12-12')).toEqual({
      secondsUsed: 2700, status: 'soft_warning', remainingSeconds: 900,
    });
    expect(getDailyTechState(child, '2026-12-10')).toEqual({
      secondsUsed: 3600, status: 'hard_locked', remainingSeconds: 0,
    });
    expect(getDailyTechState(child, '2026-12-11')).toEqual({
      secondsUsed: 0, status: 'ok', remainingSeconds: 3600,
    });
  });

  it('triggers anti-spam cooldown on 3 rapid taps (<600ms) and SEL breath reset on 2 consecutive misses', () => {
    expect(evaluateTapBehavior([1000, 1200, 1450], 1)).toEqual({ triggerCooldown: true, triggerSelReset: false });
    expect(evaluateTapBehavior([1000, 5000], 2)).toEqual({ triggerCooldown: false, triggerSelReset: true });
    expect(evaluateTapBehavior([1000, 1600, 2200], 0)).toEqual({ triggerCooldown: false, triggerSelReset: false });
  });

  it('isolates literacy across languages, shares numeracy universally, unlocks Tier 1 at >=70% Tier 0 mastered, and honors EGRA demotion override', () => {
    const packEn = getLanguagePack('en-NG');
    const packYo = getLanguagePack('yo-NG');
    const prog: SkillProgress[] = [0, 1, 2].map((i) => ({
      key: `CL1-01::en-NG::lit.L0.0${i + 1}`, childId: 'CL1-01', languageScope: 'en-NG',
      skillId: `lit.L0.0${i + 1}`, domain: 'literacy', tier: 0, status: 'mastered',
      attempts: 8, correctAttempts: 8, distinctPracticeDays: ['2026-12-09', '2026-12-10'],
      oralAttemptRecorded: true, updatedAt: '2026-12-10T08:00:00Z',
    }));
    expect(getUnlockedMaxTier(prog, 'literacy', 'en-NG', packEn)).toBe(1); // 3/4 = 75% >= 70%
    expect(getUnlockedMaxTier(prog, 'literacy', 'yo-NG', packYo)).toBe(0); // isolated!

    expect(classifyChildTarlGroup({ childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', progress: prog, assessments: [], pack: packEn }).group).toBe('level_1_builders');

    const lowEgra: AssessmentRecord = {
      id: 'a1', childId: 'CL1-01', languageCode: 'en-NG', snapshot: 'midline', recordedAt: '2026-12-10T12:00:00Z',
      literacy: { letterCorrect: 4, letterElapsedSec: 60, clpm: 4, wordCorrect: 0, wordElapsedSec: 60, cwpm: 0, comprehensionCorrect: 0, mastered: false },
      numeracy: { numberIdCorrect: 14, quantityCorrect: 6, operationsCorrect: 8, mastered: true },
    };
    const overridden = classifyChildTarlGroup({ childId: 'CL1-01', domain: 'literacy', languageCode: 'en-NG', progress: prog, assessments: [lowEgra], pack: packEn });
    expect(overridden).toEqual({ group: 'level_0_foundations', source: 'egra_override', masteredTierCount: 0 });

    // Numeracy is universal across language packs and uses EGMA override when newer
    const numOverridden = classifyChildTarlGroup({ childId: 'CL1-01', domain: 'numeracy', languageCode: 'yo-NG', progress: prog, assessments: [lowEgra], pack: packYo });
    expect(numOverridden).toEqual({ group: 'level_2_readers_solvers', source: 'egra_override', masteredTierCount: 3 });

    // Numeracy progress saved universally unlocks across languages
    const numProg: SkillProgress[] = [0, 1, 2].map((i) => ({
      key: `CL1-01::universal::num.L0.0${i + 1}`, childId: 'CL1-01', languageScope: 'universal',
      skillId: `num.L0.0${i + 1}`, domain: 'numeracy', tier: 0, status: 'mastered',
      attempts: 8, correctAttempts: 8, distinctPracticeDays: ['2026-12-09', '2026-12-10'],
      oralAttemptRecorded: true, updatedAt: '2026-12-10T14:00:00Z',
    }));
    expect(getUnlockedMaxTier(numProg, 'numeracy', 'yo-NG', packYo)).toBe(1);
    expect(getUnlockedMaxTier(numProg, 'numeracy', 'ha-NG', getLanguagePack('ha-NG'))).toBe(1);
    // When pod mastery is newer than assessment, pod_mastery wins
    const numAfterPod = classifyChildTarlGroup({ childId: 'CL1-01', domain: 'numeracy', languageCode: 'yo-NG', progress: numProg, assessments: [lowEgra], pack: packYo });
    expect(numAfterPod).toEqual({ group: 'level_1_builders', source: 'pod_mastery', masteredTierCount: 1 });
  });

  it('builds 3 classroom TaRL groups with matched language-pack mini-lessons', () => {
    const packEn = getLanguagePack('en-NG');
    const c1: ChildProfile = {
      id: 'CL1-01', displayName: 'Ada', podId: 'POD-1', badgeAnimal: 'lion', badgeColor: 'crimson',
      preferredLanguage: 'en-NG', dailyTechSeconds: {}, createdAt: '2026-12-01T00:00:00Z',
    };
    const c2: ChildProfile = {
      id: 'CL1-02', displayName: 'Tobi', podId: 'POD-1', badgeAnimal: 'turtle', badgeColor: 'cobalt',
      preferredLanguage: 'en-NG', dailyTechSeconds: {}, createdAt: '2026-12-01T00:00:00Z',
    };
    const prog: SkillProgress[] = [0, 1, 2].map((i) => ({
      key: `CL1-01::en-NG::lit.L0.0${i + 1}`, childId: 'CL1-01', languageScope: 'en-NG',
      skillId: `lit.L0.0${i + 1}`, domain: 'literacy', tier: 0, status: 'mastered',
      attempts: 8, correctAttempts: 8, distinctPracticeDays: ['2026-12-09', '2026-12-10'],
      oralAttemptRecorded: true, updatedAt: '2026-12-10T08:00:00Z',
    }));

    const groups = buildClassroomTarlGroups({
      children: [c1, c2],
      domain: 'literacy',
      languageCode: 'en-NG',
      progress: prog,
      assessments: [],
      pack: packEn,
    });
    expect(groups.map((g) => g.group)).toEqual([
      'level_0_foundations',
      'level_1_builders',
      'level_2_readers_solvers',
    ]);
    expect(groups[0].lesson.domain).toBe('literacy');
    expect(groups[0].lesson.group).toBe('level_0_foundations');
    expect(groups[0].children.map((x) => x.child.id)).toEqual(['CL1-02']);
    expect(groups[1].children.map((x) => x.child.id)).toEqual(['CL1-01']);
    expect(groups[2].children).toEqual([]);
  });
});
