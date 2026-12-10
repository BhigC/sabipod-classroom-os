import { describe, expect, it } from 'vitest';
import {
  decodeSyncChunks,
  encodePodToTeacherChunks,
  encodeTeacherToPodChunks,
  mergeSyncState,
} from '../src/engines/qrSyncEngine';
import type { ChildProfile, SkillProgress } from '../src/types/domain';

describe('bidirectional somaloop:v1 QR sync engine', () => {
  const makeChild = (i: number): ChildProfile => ({
    id: `CL1-${String(i).padStart(2, '0')}`,
    displayName: `Kid${i}`,
    podId: 'POD-1',
    badgeAnimal: 'lion',
    badgeColor: 'crimson',
    preferredLanguage: 'en-NG',
    dailyTechSeconds: { '2026-12-10': 900 },
    createdAt: '2026-12-01T00:00:00Z',
  });

  it('encodes a 10-child pod delta in compact chunks (<900 bytes each) and roundtrips cleanly', () => {
    const kids = Array.from({ length: 10 }, (_, i) => makeChild(i + 1));
    const prog: SkillProgress[] = kids.map((k) => ({
      key: `${k.id}::en-NG::lit.L0.01`,
      childId: k.id,
      languageScope: 'en-NG',
      skillId: 'lit.L0.01',
      domain: 'literacy',
      tier: 0,
      status: 'needs_oral_check',
      attempts: 5,
      correctAttempts: 5,
      distinctPracticeDays: ['2026-12-09', '2026-12-10'],
      oralAttemptRecorded: true,
      updatedAt: '2026-12-10T09:00:00Z',
    }));
    const chunks = encodePodToTeacherChunks({ podId: 'POD-1', children: kids, progress: prog });
    expect(chunks.length).toBeLessThanOrEqual(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(900);

    const decoded = decodeSyncChunks(chunks);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.direction).toBe('p2t');
      expect(decoded.podId).toBe('POD-1');
      expect(decoded.children).toHaveLength(10);
      expect(decoded.progress[0].distinctPracticeDays).toEqual(['2026-12-09', '2026-12-10']);
    }
  });

  it('rejects corrupt, truncated, or missing-chunk QR tokens safely without throwing', () => {
    expect(decodeSyncChunks(['garbage-qr-text']).ok).toBe(false);
    expect(decodeSyncChunks(['somaloop:v1:p2t:1/2:e30=']).ok).toBe(false);
  });

  it('merges dates via union, tech seconds via max, and honors fresher teacher retry reset', () => {
    const cLocal = makeChild(1);
    const cIncoming = { ...cLocal, dailyTechSeconds: { '2026-12-10': 1400, '2026-12-11': 600 } };
    const pLocal: SkillProgress = {
      key: 'CL1-01::en-NG::lit.L0.01',
      childId: 'CL1-01',
      languageScope: 'en-NG',
      skillId: 'lit.L0.01',
      domain: 'literacy',
      tier: 0,
      status: 'needs_oral_check',
      attempts: 5,
      correctAttempts: 4,
      distinctPracticeDays: ['2026-12-09'],
      oralAttemptRecorded: true,
      updatedAt: '2026-12-10T08:00:00Z',
    };
    const t2pChunks = encodeTeacherToPodChunks({
      podId: 'POD-1',
      children: [cIncoming],
      teacherDecisions: [
        {
          ...pLocal,
          status: 'practicing',
          distinctPracticeDays: ['2026-12-10'],
          teacherDecision: 'retry',
          teacherVerifiedAt: '2026-12-10T11:00:00Z',
          updatedAt: '2026-12-10T11:00:00Z',
        },
      ],
    });
    const decoded = decodeSyncChunks(t2pChunks);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.direction).toBe('t2p');
    const merged = mergeSyncState(
      { children: [cLocal], progress: [pLocal] },
      { children: decoded.children, progress: decoded.progress },
    );
    expect(merged.children[0].dailyTechSeconds).toEqual({ '2026-12-10': 1400, '2026-12-11': 600 });
    expect(merged.progress[0].status).toBe('practicing');
    expect(merged.progress[0].oralAttemptRecorded).toBe(false);
    expect(merged.progress[0].distinctPracticeDays).toEqual(['2026-12-09', '2026-12-10']);
  });

  it('handles out-of-order, whitespace-padded, and duplicate identical chunks', () => {
    const kids = Array.from({ length: 10 }, (_, i) => makeChild(i + 1));
    const prog: SkillProgress[] = kids.map((k) => ({
      key: `${k.id}::universal::num.L1.02`,
      childId: k.id,
      languageScope: 'universal',
      skillId: 'num.L1.02',
      domain: 'numeracy',
      tier: 1,
      status: 'practicing',
      attempts: 4,
      correctAttempts: 3,
      distinctPracticeDays: ['2026-12-05'],
      oralAttemptRecorded: false,
      oralFallbackNoMic: true,
      lastDemoSessionAt: '2026-12-05T10:15:30.250Z',
      updatedAt: '2026-12-05T10:15:30.250Z',
    }));

    const chunks = encodePodToTeacherChunks({
      podId: 'POD-1',
      children: kids,
      progress: prog,
      maxChunkBytes: 400,
    });
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(400);

    const shuffledWithDupes = [
      `  ${chunks[chunks.length - 1]}  `,
      chunks[0],
      chunks[chunks.length - 1],
      ...chunks.slice(1, -1).reverse(),
    ];
    const decoded = decodeSyncChunks(shuffledWithDupes);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.children).toHaveLength(10);
    expect(decoded.progress[0].languageScope).toBe('universal');
    expect(decoded.progress[0].oralFallbackNoMic).toBe(true);
    expect(decoded.progress[0].lastDemoSessionAt).toBe('2026-12-05T10:15:30.250Z');
  });

  it('handles UTF-8 names and multi-digit chunk headers within maxChunkBytes', () => {
    const utf8Child: ChildProfile = {
      ...makeChild(1),
      displayName: 'Ọlájídé 🌟',
      preferredLanguage: 'yo-NG',
      badgeAnimal: 'sunbird',
      badgeColor: 'emerald',
    };
    const prog: SkillProgress[] = [
      {
        key: `${utf8Child.id}::yo-NG::lit.L0.01`,
        childId: utf8Child.id,
        languageScope: 'yo-NG',
        skillId: 'lit.L0.01',
        domain: 'literacy',
        tier: 0,
        status: 'needs_oral_check',
        attempts: 6,
        correctAttempts: 5,
        distinctPracticeDays: ['2026-12-01', '2026-12-03'],
        oralAttemptRecorded: true,
        updatedAt: '2026-12-03T12:00:00.000Z',
      },
    ];
    const kids = [utf8Child, ...Array.from({ length: 7 }, (_, i) => makeChild(i + 2))];
    const chunks = encodePodToTeacherChunks({
      podId: 'POD-1',
      children: kids,
      progress: prog,
      maxChunkBytes: 64,
    });
    expect(chunks.length).toBeGreaterThanOrEqual(10);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(64);

    const decoded = decodeSyncChunks(chunks);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.children).toHaveLength(8);
    expect(decoded.children[0].displayName).toBe('Ọlájídé 🌟');
    expect(decoded.children[0].badgeAnimal).toBe('sunbird');
    expect(decoded.children[0].badgeColor).toBe('emerald');
    expect(decoded.children[0].preferredLanguage).toBe('yo-NG');
  });

  it('rejects maxChunkBytes below 64', () => {
    expect(() =>
      encodePodToTeacherChunks({
        podId: 'POD-1',
        children: [makeChild(1)],
        progress: [],
        maxChunkBytes: 63,
      }),
    ).toThrow();
  });

  it('validates all malformed chunk inputs without throwing and reports missingParts', () => {
    expect(decodeSyncChunks([]).ok).toBe(false);
    expect(decodeSyncChunks(['   ']).ok).toBe(false);
    expect(decodeSyncChunks(['somaloop:v2:p2t:1/1:abc']).ok).toBe(false);

    const valid2Parts = encodePodToTeacherChunks({
      podId: 'POD-1',
      children: [makeChild(1), makeChild(2), makeChild(3), makeChild(4)],
      progress: [],
      maxChunkBytes: 120,
    });
    expect(valid2Parts.length).toBeGreaterThanOrEqual(2);

    const missingOne = decodeSyncChunks(valid2Parts.slice(1));
    expect(missingOne.ok).toBe(false);
    if (!missingOne.ok) {
      expect(missingOne.missingParts).toEqual([1]);
    }

    // Mixed directions
    const t2p = encodeTeacherToPodChunks({
      podId: 'POD-1',
      children: [makeChild(1)],
      teacherDecisions: [],
      maxChunkBytes: 120,
    });
    expect(decodeSyncChunks([valid2Parts[0], t2p[0]]).ok).toBe(false);

    // Duplicate conflicting parts
    const conflict = valid2Parts[0].replace(/:([^:]+)$/, ':AAAA');
    expect(decodeSyncChunks([valid2Parts[0], conflict]).ok).toBe(false);

    // Invalid base64url / invalid JSON / invalid payload shape / absurd total
    expect(decodeSyncChunks(['somaloop:v1:p2t:1/1:%%%']).ok).toBe(false);
    expect(decodeSyncChunks(['somaloop:v1:p2t:1/1:bm90LWpzb24']).ok).toBe(false);
    expect(decodeSyncChunks(['somaloop:v1:p2t:1/1:e30']).ok).toBe(false); // "{}"
    expect(decodeSyncChunks(['somaloop:v1:p2t:1/999999999:e30']).ok).toBe(false);
  });

  it('enforces monotonic status, fresher teacher mastered override, stale retry protection, and attempt resolution', () => {
    const cLocal = makeChild(1);
    const pUnseen: SkillProgress = {
      key: 'CL1-01::en-NG::lit.L0.01',
      childId: 'CL1-01',
      languageScope: 'en-NG',
      skillId: 'lit.L0.01',
      domain: 'literacy',
      tier: 0,
      status: 'practicing',
      attempts: 4,
      correctAttempts: 3,
      distinctPracticeDays: ['2026-12-08'],
      oralAttemptRecorded: false,
      updatedAt: '2026-12-08T10:00:00Z',
    };
    const pNeedsCheck: SkillProgress = {
      ...pUnseen,
      status: 'needs_oral_check',
      attempts: 8,
      correctAttempts: 7,
      distinctPracticeDays: ['2026-12-09'],
      oralAttemptRecorded: true,
      updatedAt: '2026-12-09T10:00:00Z',
    };

    // Monotonic upward when local is fresher than stale practicing incoming, or vice versa
    const up = mergeSyncState(
      { children: [cLocal], progress: [pUnseen] },
      { children: [cLocal], progress: [pNeedsCheck] },
    );
    expect(up.progress[0].status).toBe('needs_oral_check');
    expect(up.progress[0].attempts).toBe(8);
    expect(up.progress[0].correctAttempts).toBe(7);
    expect(up.progress[0].oralAttemptRecorded).toBe(true);
    expect(up.progress[0].distinctPracticeDays).toEqual(['2026-12-08', '2026-12-09']);
    expect(up.mergedCount).toBe(1);

    // Idempotent re-merge produces mergedCount === 0
    const idem = mergeSyncState(
      { children: up.children, progress: up.progress },
      { children: up.children, progress: up.progress },
    );
    expect(idem.mergedCount).toBe(0);

    // Fresher teacher mastered overrides local needs_oral_check
    const pMastered: SkillProgress = {
      ...pNeedsCheck,
      status: 'mastered',
      teacherDecision: 'mastered',
      teacherVerifiedAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    };
    const masteredMerge = mergeSyncState(
      { children: [cLocal], progress: [pNeedsCheck] },
      { children: [cLocal], progress: [pMastered] },
    );
    expect(masteredMerge.progress[0].status).toBe('mastered');
    expect(masteredMerge.progress[0].teacherDecision).toBe('mastered');

    // Stale teacher retry (11:00) must NOT override newer child practice (14:00)
    const pStaleRetry: SkillProgress = {
      ...pNeedsCheck,
      status: 'practicing',
      teacherDecision: 'retry',
      teacherVerifiedAt: '2026-12-10T11:00:00Z',
      oralAttemptRecorded: false,
      updatedAt: '2026-12-10T11:00:00Z',
    };
    const pNewerPractice: SkillProgress = {
      ...pNeedsCheck,
      status: 'needs_oral_check',
      oralAttemptRecorded: true,
      attempts: 12,
      correctAttempts: 11,
      updatedAt: '2026-12-10T14:00:00Z',
    };
    const protectedMerge = mergeSyncState(
      { children: [cLocal], progress: [pNewerPractice] },
      { children: [cLocal], progress: [pStaleRetry] },
    );
    expect(protectedMerge.progress[0].status).toBe('needs_oral_check');
    expect(protectedMerge.progress[0].oralAttemptRecorded).toBe(true);
    expect(protectedMerge.progress[0].attempts).toBe(12);
  });

  it('does not let historical teacher retry demote post-retry recovered progress when merged with an older pre-retry snapshot', () => {
    const cLocal = makeChild(1);
    const pPreRetry: SkillProgress = {
      key: 'CL1-01::en-NG::lit.L0.01',
      childId: 'CL1-01',
      languageScope: 'en-NG',
      skillId: 'lit.L0.01',
      domain: 'literacy',
      tier: 0,
      status: 'practicing',
      attempts: 5,
      correctAttempts: 4,
      distinctPracticeDays: ['2026-12-09'],
      oralAttemptRecorded: false,
      updatedAt: '2026-12-10T09:00:00Z',
    };
    const pPostRetryRecovered: SkillProgress = {
      ...pPreRetry,
      status: 'needs_oral_check',
      attempts: 10,
      correctAttempts: 9,
      distinctPracticeDays: ['2026-12-09', '2026-12-10'],
      oralAttemptRecorded: true,
      teacherDecision: 'retry',
      teacherVerifiedAt: '2026-12-10T11:00:00Z',
      updatedAt: '2026-12-10T14:00:00Z',
    };

    const recoveredLocalMerge = mergeSyncState(
      { children: [cLocal], progress: [pPostRetryRecovered] },
      { children: [cLocal], progress: [pPreRetry] },
    );
    expect(recoveredLocalMerge.progress[0].status).toBe('needs_oral_check');
    expect(recoveredLocalMerge.progress[0].oralAttemptRecorded).toBe(true);
    expect(recoveredLocalMerge.progress[0].attempts).toBe(10);

    const recoveredIncomingMerge = mergeSyncState(
      { children: [cLocal], progress: [pPreRetry] },
      { children: [cLocal], progress: [pPostRetryRecovered] },
    );
    expect(recoveredIncomingMerge.progress[0].status).toBe('needs_oral_check');
    expect(recoveredIncomingMerge.progress[0].oralAttemptRecorded).toBe(true);
    expect(recoveredIncomingMerge.progress[0].attempts).toBe(10);
  });
});
