import { describe, expect, it } from 'vitest';
import { LANGUAGE_PACKS, getLanguagePack, listLanguagePacks } from '../src/data/languagePacks';
import { validateLanguagePack } from '../src/data/languagePacks/schema';
import type { LanguageCode } from '../src/types/domain';

const EXPECTED_CODES: LanguageCode[] = ['en-NG', 'yo-NG', 'ha-NG', 'rw-RW', 'sw-KE'];

const EXPECTED_LITERACY_IDS = [
  'lit.L0.01', 'lit.L0.02', 'lit.L0.03', 'lit.L0.04',
  'lit.L1.01', 'lit.L1.02', 'lit.L1.03', 'lit.L1.04',
  'lit.L2.01', 'lit.L2.02', 'lit.L2.03', 'lit.L2.04',
  'lit.L3.01', 'lit.L3.02', 'lit.L3.03', 'lit.L3.04',
];

const EXPECTED_NUMERACY_IDS = [
  'num.L0.01', 'num.L0.02', 'num.L0.03', 'num.L0.04',
  'num.L1.01', 'num.L1.02', 'num.L1.03', 'num.L1.04',
  'num.L2.01', 'num.L2.02', 'num.L2.03', 'num.L2.04',
  'num.L3.01', 'num.L3.02', 'num.L3.03', 'num.L3.04',
];

describe('5 modular Grade 1 language packs', () => {
  it('registers all 5 target African language packs and validates schema', () => {
    expect(listLanguagePacks().map((p) => p.code).sort()).toEqual([...EXPECTED_CODES].sort());
    for (const code of EXPECTED_CODES) {
      const result = validateLanguagePack(LANGUAGE_PACKS[code]);
      expect(result.errors, `${code} errors`).toEqual([]);
      expect(result.valid).toBe(true);
      expect(getLanguagePack(code).code).toBe(code);
    }
  });

  it('ships exactly 16 literacy + 16 numeracy skills (4 per tier), 6 TaRL scripts, and complete EGRA/EGMA grids per pack', () => {
    for (const code of EXPECTED_CODES) {
      const pack = LANGUAGE_PACKS[code];
      expect(pack.literacySkills).toHaveLength(16);
      expect(pack.numeracySkills).toHaveLength(16);
      for (const tier of [0, 1, 2, 3] as const) {
        expect(pack.literacySkills.filter((s) => s.tier === tier)).toHaveLength(4);
        expect(pack.numeracySkills.filter((s) => s.tier === tier)).toHaveLength(4);
      }
      expect(pack.tarlLessons.filter((l) => l.domain === 'literacy')).toHaveLength(3);
      expect(pack.tarlLessons.filter((l) => l.domain === 'numeracy')).toHaveLength(3);
      expect(pack.egraGrid.letterSounds).toHaveLength(20);
      expect(pack.egraGrid.familiarWords).toHaveLength(10);
      expect(pack.egraGrid.storySentences).toHaveLength(3);
      expect(pack.egraGrid.comprehensionQuestions).toHaveLength(3);
      expect(pack.egmaGrid.numbers).toHaveLength(15);
      expect(pack.egmaGrid.quantityPairs).toHaveLength(6);
      expect(pack.egmaGrid.operations).toHaveLength(10);
    }
  });

  it('enforces anti-guessing rules: >=4 options on ID tasks and no target text giveaway in audio prompt label', () => {
    for (const pack of listLanguagePacks()) {
      for (const skill of pack.literacySkills) {
        expect(skill.items.length).toBeGreaterThanOrEqual(4);
        for (const item of skill.items) {
          if (item.kind === 'audio_to_grapheme') {
            expect(item.choices.length).toBeGreaterThanOrEqual(4);
            expect(item.visualPromptLabel.toLowerCase()).not.toContain(`"${item.target.toLowerCase()}"`);
          }
          if (item.kind === 'syllable_build') {
            expect(item.tiles.length).toBeGreaterThanOrEqual(5);
            expect(item.visualPromptLabel.toLowerCase()).not.toContain(`"${item.target.toLowerCase()}"`);
          }
        }
      }
    }
  });

  it('pins deterministic skill IDs, unique audioPromptIds, and authentic review statuses across all packs', () => {
    expect(LANGUAGE_PACKS['en-NG'].reviewStatus).toBe('pilot_primary');
    for (const code of ['yo-NG', 'ha-NG', 'rw-RW', 'sw-KE'] as const) {
      expect(LANGUAGE_PACKS[code].reviewStatus).toBe('starter_community_review');
    }

    for (const pack of listLanguagePacks()) {
      expect(pack.literacySkills.map((s) => s.id)).toEqual(EXPECTED_LITERACY_IDS);
      expect(pack.numeracySkills.map((s) => s.id)).toEqual(EXPECTED_NUMERACY_IDS);

      const audioIds = new Set<string>();
      for (const skill of pack.literacySkills) {
        for (const item of skill.items) {
          expect(audioIds.has(item.audioPromptId), `${pack.code} duplicate ${item.audioPromptId}`).toBe(false);
          audioIds.add(item.audioPromptId);
          if (item.kind === 'micro_story') {
            for (const sid of item.audioSentenceIds) {
              expect(audioIds.has(sid), `${pack.code} duplicate sentence ${sid}`).toBe(false);
              audioIds.add(sid);
            }
          }
        }
      }
      for (const skill of pack.numeracySkills) {
        expect(skill.items.length).toBeGreaterThanOrEqual(4);
        for (const item of skill.items) {
          expect(audioIds.has(item.audioPromptId), `${pack.code} duplicate ${item.audioPromptId}`).toBe(false);
          audioIds.add(item.audioPromptId);
          if (item.kind === 'visual_operation') {
            for (const sid of item.audioSentenceIds) {
              expect(audioIds.has(sid), `${pack.code} duplicate sentence ${sid}`).toBe(false);
              audioIds.add(sid);
            }
          }
        }
      }
    }
  });

  it('rejects malformed packs, duplicate audioPromptIds, and target-leaking prompts in validateLanguagePack', () => {
    expect(validateLanguagePack(null).valid).toBe(false);
    const badCopy = structuredClone(LANGUAGE_PACKS['en-NG']);
    const firstItem = badCopy.literacySkills[0].items[0];
    if (firstItem.kind === 'audio_to_grapheme') {
      firstItem.visualPromptLabel = `Tap "${firstItem.target}" now`;
    }
    const res = validateLanguagePack(badCopy);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);

    const dupAudio = structuredClone(LANGUAGE_PACKS['en-NG']);
    dupAudio.numeracySkills[0].items[0].audioPromptId = dupAudio.literacySkills[0].items[0].audioPromptId;
    const dupRes = validateLanguagePack(dupAudio);
    expect(dupRes.valid).toBe(false);
    expect(dupRes.errors.some((e) => e.includes('duplicate audio id'))).toBe(true);
  });
});
