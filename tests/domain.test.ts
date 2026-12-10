import { describe, expect, it } from 'vitest';
import {
  BADGE_ANIMALS,
  BADGE_COLORS,
  POD_IDS,
  getAllBadgeCombinations,
  isValidPodId,
  makeSkillProgressKey,
  resolveLanguageScope,
} from '../src/types/domain';

describe('domain types and helpers', () => {
  it('provides exactly 80 unique visual badge combinations across 16 animals and 5 colors', () => {
    expect(BADGE_ANIMALS).toHaveLength(16);
    expect(BADGE_COLORS).toHaveLength(5);
    const combos = getAllBadgeCombinations();
    expect(combos).toHaveLength(80);
    const unique = new Set(combos.map((c) => `${c.animal.id}:${c.color.id}`));
    expect(unique.size).toBe(80);
  });

  it('scopes literacy keys by language and numeracy keys universally', () => {
    expect(resolveLanguageScope('literacy', 'yo-NG')).toBe('yo-NG');
    expect(resolveLanguageScope('numeracy', 'yo-NG')).toBe('universal');
    expect(makeSkillProgressKey('CL1-04', 'yo-NG', 'lit.L0.01')).toBe('CL1-04::yo-NG::lit.L0.01');
    expect(makeSkillProgressKey('CL1-04', 'universal', 'num.L0.01')).toBe('CL1-04::universal::num.L0.01');
  });

  it('validates POD-1 through POD-8 only', () => {
    expect(POD_IDS).toHaveLength(8);
    expect(isValidPodId('POD-1')).toBe(true);
    expect(isValidPodId('POD-8')).toBe(true);
    expect(isValidPodId('POD-9')).toBe(false);
  });
});
