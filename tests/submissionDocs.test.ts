import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REQUIRED_DOCS = [
  'docs/submission/product-and-deployment-spec.md',
  'docs/submission/tea-cost-model-and-scaling.md',
  'docs/submission/child-safeguarding-policy.md',
  'docs/submission/data-protection-policy.md',
  'docs/submission/january-pilot-protocol.md',
  'docs/capacitor-android-packaging.md',
  'README.md',
];

describe('XPRIZE submission pack integrity', () => {
  it('ships all 6 submission/packaging docs + README with zero placeholders and consistent Team SomaLoop facts', () => {
    for (const rel of REQUIRED_DOCS) {
      const abs = resolve(process.cwd(), rel);
      expect(existsSync(abs), `missing ${rel}`).toBe(true);
      const body = readFileSync(abs, 'utf8');
      expect(body.length, `${rel} too short`).toBeGreaterThan(800);
      expect(body, `${rel} contains placeholder`).not.toMatch(
        /\b(TODO|TBD|FIXME)\b|<fill in>|\[insert[^\]]*\]|\[fill[^\]]*\]/i,
      );
    }

    const productDoc = readFileSync(
      resolve(process.cwd(), 'docs/submission/product-and-deployment-spec.md'),
      'utf8',
    );
    expect(productDoc).toContain('Team SomaLoop');
    expect(productDoc).toContain('somaloop:v1');

    const teaDoc = readFileSync(
      resolve(process.cwd(), 'docs/submission/tea-cost-model-and-scaling.md'),
      'utf8',
    );
    expect(teaDoc).toContain('$18.43');
    expect(teaDoc).toContain('$6.91');

    const safeguardingDoc = readFileSync(
      resolve(process.cwd(), 'docs/submission/child-safeguarding-policy.md'),
      'utf8',
    );
    expect(safeguardingDoc).toContain('Designated Safeguarding Officer');
    expect(safeguardingDoc).toContain('pop.xprize.org');

    const privacyDoc = readFileSync(
      resolve(process.cwd(), 'docs/submission/data-protection-policy.md'),
      'utf8',
    );
    expect(privacyDoc).toMatch(/RAM-only|transient RAM/i);
    expect(privacyDoc).toContain('Team SomaLoop');
    expect(privacyDoc).toContain('somaloop_db_v1');

    const pilotDoc = readFileSync(
      resolve(process.cwd(), 'docs/submission/january-pilot-protocol.md'),
      'utf8',
    );
    expect(pilotDoc).toContain('December 24, 2026');
    expect(pilotDoc).toContain('January 20, 2027');

    const capacitorDoc = readFileSync(
      resolve(process.cwd(), 'docs/capacitor-android-packaging.md'),
      'utf8',
    );
    expect(capacitorDoc).toContain('@capacitor/filesystem');
    expect(capacitorDoc).toContain('@capacitor/share');
  });
});
