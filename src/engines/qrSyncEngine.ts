import {
  BADGE_ANIMALS,
  BADGE_COLORS,
  EPOCH_DATE_ISO,
  POD_IDS,
  makeSkillProgressKey,
  type ChildProfile,
  type Domain,
  type LanguageCode,
  type LanguageScope,
  type MasteryStatus,
  type SkillProgress,
} from '../types/domain';

export const DEFAULT_MAX_CHUNK_BYTES = 900;
const MIN_CHUNK_BYTES = 64;
const MAX_SYNC_CHUNKS = 1024;
const MS_PER_DAY = 86_400_000;
const WIRE_VERSION = 1;

const LANGUAGE_CODES: readonly LanguageCode[] = ['en-NG', 'yo-NG', 'ha-NG', 'rw-RW', 'sw-KE'];
const LANGUAGE_SCOPES: readonly LanguageScope[] = [
  'en-NG',
  'yo-NG',
  'ha-NG',
  'rw-RW',
  'sw-KE',
  'universal',
];
const DOMAINS: readonly Domain[] = ['literacy', 'numeracy'];
const MASTERY_STATUSES: readonly MasteryStatus[] = [
  'unseen',
  'practicing',
  'needs_oral_check',
  'mastered',
];
const STATUS_RANK: Record<MasteryStatus, number> = {
  unseen: 0,
  practicing: 1,
  needs_oral_check: 2,
  mastered: 3,
};

const ANIMAL_INDEX = new Map(BADGE_ANIMALS.map((a, idx) => [a.id, idx]));
const COLOR_INDEX = new Map(BADGE_COLORS.map((c, idx) => [c.id, idx]));
const POD_INDEX = new Map((POD_IDS as readonly string[]).map((p, idx) => [p, idx]));
const LANGUAGE_INDEX = new Map(LANGUAGE_CODES.map((l, idx) => [l, idx]));
const SCOPE_INDEX = new Map(LANGUAGE_SCOPES.map((s, idx) => [s, idx]));
const DOMAIN_INDEX = new Map(DOMAINS.map((d, idx) => [d, idx]));
const STATUS_INDEX = new Map(MASTERY_STATUSES.map((s, idx) => [s, idx]));

const CHUNK_HEADER_RE = /^somaloop:v1:(p2t|t2p):(\d+)\/(\d+):([A-Za-z0-9_-]+)$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const EPOCH_UTC_MS = parseIsoDateUtcMs(EPOCH_DATE_ISO);

export type SyncDirection = 'p2t' | 't2p';

export type DecodeSyncResult =
  | {
      ok: true;
      direction: SyncDirection;
      podId: string;
      children: ChildProfile[];
      progress: SkillProgress[];
    }
  | {
      ok: false;
      error: string;
      missingParts?: number[];
    };

type CompactChildTuple = [
  id: string,
  displayName: string,
  podRef: number | string,
  animalRef: number | string,
  colorRef: number | string,
  langIdx: number,
  dailyTechFlat: number[],
  createdAtMs: number,
];

type CompactProgressOptional = [
  teacherDecisionCode?: 1 | 2 | null,
  teacherVerifiedAtMs?: number | null,
  oralFallbackFlag?: 0 | 1 | null,
  lastDemoSessionAtMs?: number | null,
];

type CompactProgressTuple =
  | [
      childRef: number | string,
      scopeIdx: number,
      skillId: string,
      domainIdx: number,
      tier: 0 | 1 | 2 | 3,
      statusIdx: number,
      attempts: number,
      correctAttempts: number,
      dayOffsets: number[],
      oralFlag: 0 | 1,
      updatedAtMs: number,
    ]
  | [
      childRef: number | string,
      scopeIdx: number,
      skillId: string,
      domainIdx: number,
      tier: 0 | 1 | 2 | 3,
      statusIdx: number,
      attempts: number,
      correctAttempts: number,
      dayOffsets: number[],
      oralFlag: 0 | 1,
      updatedAtMs: number,
      opt: CompactProgressOptional,
    ];

type CompactWirePayload = [
  version: number,
  podRef: number | string,
  children: CompactChildTuple[],
  progress: CompactProgressTuple[],
];

function parseIsoDateUtcMs(isoDate: string): number {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar ISO date: ${isoDate}`);
  }
  return utcMs;
}

function isoDateToDayOffset(isoDate: string): number {
  return Math.round((parseIsoDateUtcMs(isoDate) - EPOCH_UTC_MS) / MS_PER_DAY);
}

function dayOffsetToIsoDate(offset: number): string {
  if (!Number.isInteger(offset)) {
    throw new Error(`Invalid day offset: ${offset}`);
  }
  return new Date(EPOCH_UTC_MS + offset * MS_PER_DAY).toISOString().slice(0, 10);
}

function isoTimestampToOffsetMs(iso: string): number {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid ISO timestamp: ${iso}`);
  }
  return parsed - EPOCH_UTC_MS;
}

function offsetMsToIsoTimestamp(offsetMs: number): string {
  return new Date(EPOCH_UTC_MS + offsetMs).toISOString();
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const stride = 0x8000;
  for (let i = 0; i < bytes.length; i += stride) {
    binary += String.fromCharCode(...bytes.subarray(i, i + stride));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(b64url: string): string | null {
  if (b64url.length === 0 || b64url.length % 4 === 1 || !/^[A-Za-z0-9_-]+$/.test(b64url)) {
    return null;
  }
  const base64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padLen);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function encodeChildTuple(child: ChildProfile): CompactChildTuple {
  const langIdx = LANGUAGE_INDEX.get(child.preferredLanguage);
  if (langIdx === undefined) {
    throw new Error(`Unsupported language code: ${child.preferredLanguage}`);
  }

  const dailyTechPairs = Object.entries(child.dailyTechSeconds)
    .map(([date, sec]) => [isoDateToDayOffset(date), Math.max(0, Math.round(sec))] as const)
    .sort((a, b) => a[0] - b[0]);

  const dailyTechFlat: number[] = [];
  for (const [dayOffset, sec] of dailyTechPairs) {
    dailyTechFlat.push(dayOffset, sec);
  }

  return [
    child.id,
    child.displayName,
    POD_INDEX.get(child.podId) ?? child.podId,
    ANIMAL_INDEX.get(child.badgeAnimal) ?? child.badgeAnimal,
    COLOR_INDEX.get(child.badgeColor) ?? child.badgeColor,
    langIdx,
    dailyTechFlat,
    isoTimestampToOffsetMs(child.createdAt),
  ];
}

function encodeProgressTuple(
  record: SkillProgress,
  childIndexMap: Map<string, number>,
): CompactProgressTuple {
  const scopeIdx = SCOPE_INDEX.get(record.languageScope);
  if (scopeIdx === undefined) {
    throw new Error(`Unsupported language scope: ${record.languageScope}`);
  }
  const domainIdx = DOMAIN_INDEX.get(record.domain);
  if (domainIdx === undefined) {
    throw new Error(`Unsupported domain: ${record.domain}`);
  }
  const statusIdx = STATUS_INDEX.get(record.status);
  if (statusIdx === undefined) {
    throw new Error(`Unsupported status: ${record.status}`);
  }

  const dayOffsets = Array.from(new Set(record.distinctPracticeDays))
    .map(isoDateToDayOffset)
    .sort((a, b) => a - b);

  const childRef = childIndexMap.get(record.childId) ?? record.childId;
  const updatedAtMs = isoTimestampToOffsetMs(record.updatedAt);

  const optRaw: [1 | 2 | null, number | null, 0 | 1 | null, number | null] = [
    record.teacherDecision === 'mastered' ? 1 : record.teacherDecision === 'retry' ? 2 : null,
    record.teacherVerifiedAt !== undefined ? isoTimestampToOffsetMs(record.teacherVerifiedAt) : null,
    record.oralFallbackNoMic !== undefined ? (record.oralFallbackNoMic ? 1 : 0) : null,
    record.lastDemoSessionAt !== undefined ? isoTimestampToOffsetMs(record.lastDemoSessionAt) : null,
  ];

  let lastNonNull = -1;
  for (let i = optRaw.length - 1; i >= 0; i -= 1) {
    if (optRaw[i] !== null) {
      lastNonNull = i;
      break;
    }
  }

  const base: CompactProgressTuple = [
    childRef,
    scopeIdx,
    record.skillId,
    domainIdx,
    record.tier,
    statusIdx,
    record.attempts,
    record.correctAttempts,
    dayOffsets,
    record.oralAttemptRecorded ? 1 : 0,
    updatedAtMs,
  ];

  if (lastNonNull >= 0) {
    return [...base, optRaw.slice(0, lastNonNull + 1) as CompactProgressOptional];
  }
  return base;
}

function sliceBase64IntoChunks(
  direction: SyncDirection,
  b64url: string,
  maxChunkBytes: number,
): string[] {
  if (!Number.isFinite(maxChunkBytes) || maxChunkBytes < MIN_CHUNK_BYTES) {
    throw new Error(`maxChunkBytes must be at least ${MIN_CHUNK_BYTES}`);
  }
  const limit = Math.floor(maxChunkBytes);

  let estimatedTotal = 1;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const chunks: string[] = [];
    let offset = 0;
    let part = 1;

    while (offset < b64url.length) {
      const prefix = `somaloop:v1:${direction}:${part}/${estimatedTotal}:`;
      const capacity = limit - prefix.length;
      if (capacity <= 0) {
        throw new Error(`maxChunkBytes (${limit}) is too small for chunk framing`);
      }
      const slice = b64url.slice(offset, offset + capacity);
      chunks.push(`${prefix}${slice}`);
      offset += slice.length;
      part += 1;
    }

    if (chunks.length === estimatedTotal) {
      return chunks;
    }
    estimatedTotal = chunks.length;
  }

  throw new Error('Failed to converge QR chunk count within maxChunkBytes limit');
}

function encodeSyncChunks(
  direction: SyncDirection,
  podId: string,
  children: ChildProfile[],
  progress: SkillProgress[],
  maxChunkBytes = DEFAULT_MAX_CHUNK_BYTES,
): string[] {
  const childIndexMap = new Map<string, number>();
  children.forEach((child, idx) => childIndexMap.set(child.id, idx));

  const payload: CompactWirePayload = [
    WIRE_VERSION,
    POD_INDEX.get(podId) ?? podId,
    children.map(encodeChildTuple),
    progress.map((record) => encodeProgressTuple(record, childIndexMap)),
  ];

  const b64url = encodeBase64Url(JSON.stringify(payload));
  return sliceBase64IntoChunks(direction, b64url, maxChunkBytes);
}

/** Encodes a student tablet pod's children and skill progress into <=900B somaloop:v1 QR chunks. */
export function encodePodToTeacherChunks(opts: {
  podId: string;
  children: ChildProfile[];
  progress: SkillProgress[];
  maxChunkBytes?: number;
}): string[] {
  return encodeSyncChunks('p2t', opts.podId, opts.children, opts.progress, opts.maxChunkBytes);
}

/** Encodes teacher spot-check decisions and pod updates into <=900B somaloop:v1 QR chunks. */
export function encodeTeacherToPodChunks(opts: {
  podId: string;
  children: ChildProfile[];
  teacherDecisions: SkillProgress[];
  maxChunkBytes?: number;
}): string[] {
  return encodeSyncChunks(
    't2p',
    opts.podId,
    opts.children,
    opts.teacherDecisions,
    opts.maxChunkBytes,
  );
}

function resolvePodRef(ref: unknown): string | null {
  if (typeof ref === 'number') {
    if (!Number.isInteger(ref) || ref < 0 || ref >= POD_IDS.length) return null;
    return POD_IDS[ref];
  }
  if (typeof ref === 'string' && ref.length > 0) {
    return ref;
  }
  return null;
}

function resolveAnimalRef(ref: unknown): string | null {
  if (typeof ref === 'number') {
    if (!Number.isInteger(ref) || ref < 0 || ref >= BADGE_ANIMALS.length) return null;
    return BADGE_ANIMALS[ref].id;
  }
  if (typeof ref === 'string' && ref.length > 0) {
    return ref;
  }
  return null;
}

function resolveColorRef(ref: unknown): string | null {
  if (typeof ref === 'number') {
    if (!Number.isInteger(ref) || ref < 0 || ref >= BADGE_COLORS.length) return null;
    return BADGE_COLORS[ref].id;
  }
  if (typeof ref === 'string' && ref.length > 0) {
    return ref;
  }
  return null;
}

function decodeChildTuple(raw: unknown): ChildProfile | null {
  if (!Array.isArray(raw) || raw.length !== 8) return null;
  const [id, displayName, podRef, animalRef, colorRef, langIdx, dailyTechFlat, createdAtMs] = raw;

  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof displayName !== 'string') return null;

  const podId = resolvePodRef(podRef);
  const badgeAnimal = resolveAnimalRef(animalRef);
  const badgeColor = resolveColorRef(colorRef);
  if (!podId || !badgeAnimal || !badgeColor) return null;

  if (typeof langIdx !== 'number' || !Number.isInteger(langIdx) || langIdx < 0 || langIdx >= LANGUAGE_CODES.length) {
    return null;
  }
  if (!Array.isArray(dailyTechFlat) || dailyTechFlat.length % 2 !== 0) return null;

  const dailyTechSeconds: Record<string, number> = {};
  for (let i = 0; i < dailyTechFlat.length; i += 2) {
    const dayOffset = dailyTechFlat[i];
    const seconds = dailyTechFlat[i + 1];
    if (
      typeof dayOffset !== 'number' ||
      !Number.isInteger(dayOffset) ||
      typeof seconds !== 'number' ||
      !Number.isFinite(seconds) ||
      seconds < 0
    ) {
      return null;
    }
    dailyTechSeconds[dayOffsetToIsoDate(dayOffset)] = seconds;
  }

  if (typeof createdAtMs !== 'number' || !Number.isFinite(createdAtMs)) return null;

  return {
    id,
    displayName,
    podId,
    badgeAnimal,
    badgeColor,
    preferredLanguage: LANGUAGE_CODES[langIdx],
    dailyTechSeconds,
    createdAt: offsetMsToIsoTimestamp(createdAtMs),
  };
}

function decodeProgressTuple(raw: unknown, children: ChildProfile[]): SkillProgress | null {
  if (!Array.isArray(raw) || (raw.length !== 11 && raw.length !== 12)) return null;
  const [
    childRef,
    scopeIdx,
    skillId,
    domainIdx,
    tier,
    statusIdx,
    attempts,
    correctAttempts,
    dayOffsets,
    oralFlag,
    updatedAtMs,
    opt,
  ] = raw;

  let childId: string;
  if (typeof childRef === 'number') {
    if (!Number.isInteger(childRef) || childRef < 0 || childRef >= children.length) return null;
    childId = children[childRef].id;
  } else if (typeof childRef === 'string' && childRef.length > 0) {
    childId = childRef;
  } else {
    return null;
  }

  if (
    typeof scopeIdx !== 'number' ||
    !Number.isInteger(scopeIdx) ||
    scopeIdx < 0 ||
    scopeIdx >= LANGUAGE_SCOPES.length
  ) {
    return null;
  }
  if (typeof skillId !== 'string' || skillId.length === 0) return null;
  if (
    typeof domainIdx !== 'number' ||
    !Number.isInteger(domainIdx) ||
    domainIdx < 0 ||
    domainIdx >= DOMAINS.length
  ) {
    return null;
  }
  if (tier !== 0 && tier !== 1 && tier !== 2 && tier !== 3) return null;
  if (
    typeof statusIdx !== 'number' ||
    !Number.isInteger(statusIdx) ||
    statusIdx < 0 ||
    statusIdx >= MASTERY_STATUSES.length
  ) {
    return null;
  }
  if (
    typeof attempts !== 'number' ||
    !Number.isInteger(attempts) ||
    attempts < 0 ||
    typeof correctAttempts !== 'number' ||
    !Number.isInteger(correctAttempts) ||
    correctAttempts < 0
  ) {
    return null;
  }
  if (!Array.isArray(dayOffsets)) return null;
  const distinctPracticeDays: string[] = [];
  for (const offset of dayOffsets) {
    if (typeof offset !== 'number' || !Number.isInteger(offset)) return null;
    distinctPracticeDays.push(dayOffsetToIsoDate(offset));
  }
  distinctPracticeDays.sort();

  if (oralFlag !== 0 && oralFlag !== 1) return null;
  if (typeof updatedAtMs !== 'number' || !Number.isFinite(updatedAtMs)) return null;

  const languageScope = LANGUAGE_SCOPES[scopeIdx];
  const progress: SkillProgress = {
    key: makeSkillProgressKey(childId, languageScope, skillId),
    childId,
    languageScope,
    skillId,
    domain: DOMAINS[domainIdx],
    tier,
    status: MASTERY_STATUSES[statusIdx],
    attempts,
    correctAttempts,
    distinctPracticeDays,
    oralAttemptRecorded: oralFlag === 1,
    updatedAt: offsetMsToIsoTimestamp(updatedAtMs),
  };

  if (opt !== undefined) {
    if (!Array.isArray(opt) || opt.length > 4) return null;
    const [teacherDecisionCode, teacherVerifiedAtMs, oralFallbackFlag, lastDemoSessionAtMs] = opt;

    if (teacherDecisionCode !== undefined && teacherDecisionCode !== null) {
      if (teacherDecisionCode === 1) progress.teacherDecision = 'mastered';
      else if (teacherDecisionCode === 2) progress.teacherDecision = 'retry';
      else return null;
    }
    if (teacherVerifiedAtMs !== undefined && teacherVerifiedAtMs !== null) {
      if (typeof teacherVerifiedAtMs !== 'number' || !Number.isFinite(teacherVerifiedAtMs)) {
        return null;
      }
      progress.teacherVerifiedAt = offsetMsToIsoTimestamp(teacherVerifiedAtMs);
    }
    if (oralFallbackFlag !== undefined && oralFallbackFlag !== null) {
      if (oralFallbackFlag !== 0 && oralFallbackFlag !== 1) return null;
      progress.oralFallbackNoMic = oralFallbackFlag === 1;
    }
    if (lastDemoSessionAtMs !== undefined && lastDemoSessionAtMs !== null) {
      if (typeof lastDemoSessionAtMs !== 'number' || !Number.isFinite(lastDemoSessionAtMs)) {
        return null;
      }
      progress.lastDemoSessionAt = offsetMsToIsoTimestamp(lastDemoSessionAtMs);
    }
  }

  return progress;
}

/** Validates, reorders, deduplicates, and decodes somaloop:v1 QR chunks without throwing. */
export function decodeSyncChunks(chunks: string[]): DecodeSyncResult {
  try {
    if (!Array.isArray(chunks) || chunks.length === 0) {
      return { ok: false, error: 'No QR chunks provided.' };
    }

    const uniqueTrimmed = Array.from(
      new Set(chunks.map((c) => (typeof c === 'string' ? c.trim() : ''))),
    );
    if (uniqueTrimmed.every((c) => c.length === 0)) {
      return { ok: false, error: 'No valid QR chunks provided.' };
    }

    let direction: SyncDirection | null = null;
    let totalParts: number | null = null;
    const partMap = new Map<number, string>();

    for (const chunk of uniqueTrimmed) {
      const match = CHUNK_HEADER_RE.exec(chunk);
      if (!match) {
        return { ok: false, error: 'Invalid SomaLoop QR chunk format.' };
      }

      const chunkDir = match[1] as SyncDirection;
      const partStr = match[2];
      const totalStr = match[3];
      const slice = match[4];

      const part = Number(partStr);
      const total = Number(totalStr);
      if (
        String(part) !== partStr ||
        String(total) !== totalStr ||
        part < 1 ||
        total < 1 ||
        total > MAX_SYNC_CHUNKS ||
        part > total
      ) {
        return { ok: false, error: 'Invalid QR chunk part/total numbering.' };
      }

      if (direction === null) {
        direction = chunkDir;
      } else if (direction !== chunkDir) {
        return { ok: false, error: 'Mixed sync directions across QR chunks.' };
      }

      if (totalParts === null) {
        totalParts = total;
      } else if (totalParts !== total) {
        return { ok: false, error: 'Inconsistent chunk totals across QR chunks.' };
      }

      if (partMap.has(part)) {
        return { ok: false, error: `Conflicting duplicate data for chunk ${part}/${total}.` };
      }
      partMap.set(part, slice);
    }

    if (direction === null || totalParts === null) {
      return { ok: false, error: 'No valid QR chunks provided.' };
    }

    const missingParts: number[] = [];
    for (let i = 1; i <= totalParts; i += 1) {
      if (!partMap.has(i)) {
        missingParts.push(i);
      }
    }
    if (missingParts.length > 0) {
      return {
        ok: false,
        error: `Missing ${missingParts.length} QR chunk(s): ${missingParts.join(', ')}.`,
        missingParts,
      };
    }

    const combinedB64Url = Array.from(
      { length: totalParts },
      (_, idx) => partMap.get(idx + 1)!,
    ).join('');
    const jsonText = decodeBase64Url(combinedB64Url);
    if (jsonText === null) {
      return { ok: false, error: 'Corrupt base64url payload in QR chunks.' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: 'Corrupt JSON payload in QR chunks.' };
    }

    if (!Array.isArray(parsed) || parsed.length !== 4) {
      return { ok: false, error: 'Invalid SomaLoop sync payload structure.' };
    }

    const [version, podRef, rawChildren, rawProgress] = parsed;
    if (version !== WIRE_VERSION) {
      return { ok: false, error: 'Unsupported SomaLoop sync payload version.' };
    }
    const podId = resolvePodRef(podRef);
    if (!podId || !Array.isArray(rawChildren) || !Array.isArray(rawProgress)) {
      return { ok: false, error: 'Invalid SomaLoop sync payload fields.' };
    }

    const children: ChildProfile[] = [];
    for (const rawChild of rawChildren) {
      const child = decodeChildTuple(rawChild);
      if (!child) {
        return { ok: false, error: 'Invalid child profile entry in QR payload.' };
      }
      children.push(child);
    }

    const progress: SkillProgress[] = [];
    for (const rawProg of rawProgress) {
      const entry = decodeProgressTuple(rawProg, children);
      if (!entry) {
        return { ok: false, error: 'Invalid skill progress entry in QR payload.' };
      }
      progress.push(entry);
    }

    return { ok: true, direction, podId, children, progress };
  } catch {
    return { ok: false, error: 'Failed to decode SomaLoop QR chunks.' };
  }
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return -Infinity;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : -Infinity;
}

function mergeChildRecords(local: ChildProfile, incoming: ChildProfile): ChildProfile {
  const dailyTechSeconds: Record<string, number> = { ...local.dailyTechSeconds };
  for (const [date, sec] of Object.entries(incoming.dailyTechSeconds)) {
    const prev = dailyTechSeconds[date] ?? 0;
    dailyTechSeconds[date] = Math.max(prev, sec);
  }

  const localCreatedMs = parseTimestampMs(local.createdAt);
  const incomingCreatedMs = parseTimestampMs(incoming.createdAt);
  const createdAt =
    Number.isFinite(incomingCreatedMs) && incomingCreatedMs < localCreatedMs
      ? incoming.createdAt
      : local.createdAt;

  return {
    id: local.id,
    displayName: incoming.displayName || local.displayName,
    podId: incoming.podId || local.podId,
    badgeAnimal: incoming.badgeAnimal || local.badgeAnimal,
    badgeColor: incoming.badgeColor || local.badgeColor,
    preferredLanguage: incoming.preferredLanguage || local.preferredLanguage,
    dailyTechSeconds,
    createdAt,
  };
}

function childrenEqual(a: ChildProfile, b: ChildProfile): boolean {
  if (
    a.id !== b.id ||
    a.displayName !== b.displayName ||
    a.podId !== b.podId ||
    a.badgeAnimal !== b.badgeAnimal ||
    a.badgeColor !== b.badgeColor ||
    a.preferredLanguage !== b.preferredLanguage ||
    a.createdAt !== b.createdAt
  ) {
    return false;
  }
  const aKeys = Object.keys(a.dailyTechSeconds);
  const bKeys = Object.keys(b.dailyTechSeconds);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((k) => a.dailyTechSeconds[k] === b.dailyTechSeconds[k]);
}

function mergeProgressRecords(local: SkillProgress, incoming: SkillProgress): SkillProgress {
  const distinctPracticeDays = Array.from(
    new Set([...local.distinctPracticeDays, ...incoming.distinctPracticeDays]),
  ).sort();

  const localUpdatedMs = parseTimestampMs(local.updatedAt);
  const incomingUpdatedMs = parseTimestampMs(incoming.updatedAt);
  const localVerifiedMs = parseTimestampMs(local.teacherVerifiedAt);
  const incomingVerifiedMs = parseTimestampMs(incoming.teacherVerifiedAt);

  const localHasFresherTeacher =
    local.teacherDecision !== undefined &&
    Number.isFinite(localVerifiedMs) &&
    localVerifiedMs >= localUpdatedMs &&
    localVerifiedMs > incomingVerifiedMs &&
    localVerifiedMs >= incomingUpdatedMs;

  const incomingHasFresherTeacher =
    incoming.teacherDecision !== undefined &&
    Number.isFinite(incomingVerifiedMs) &&
    incomingVerifiedMs >= incomingUpdatedMs &&
    incomingVerifiedMs > localVerifiedMs &&
    incomingVerifiedMs >= localUpdatedMs;

  let status: MasteryStatus;
  let oralAttemptRecorded: boolean;
  let teacherDecision: SkillProgress['teacherDecision'];
  let teacherVerifiedAt: string | undefined;

  if (localHasFresherTeacher) {
    status = local.teacherDecision === 'mastered' ? 'mastered' : 'practicing';
    oralAttemptRecorded =
      local.teacherDecision === 'retry'
        ? false
        : Boolean(local.oralAttemptRecorded || incoming.oralAttemptRecorded);
    teacherDecision = local.teacherDecision;
    teacherVerifiedAt = local.teacherVerifiedAt;
  } else if (incomingHasFresherTeacher) {
    status = incoming.teacherDecision === 'mastered' ? 'mastered' : 'practicing';
    oralAttemptRecorded =
      incoming.teacherDecision === 'retry'
        ? false
        : Boolean(local.oralAttemptRecorded || incoming.oralAttemptRecorded);
    teacherDecision = incoming.teacherDecision;
    teacherVerifiedAt = incoming.teacherVerifiedAt;
  } else {
    status = STATUS_RANK[incoming.status] > STATUS_RANK[local.status] ? incoming.status : local.status;
    oralAttemptRecorded = Boolean(local.oralAttemptRecorded || incoming.oralAttemptRecorded);

    if (incomingVerifiedMs > localVerifiedMs) {
      teacherDecision = incoming.teacherDecision;
      teacherVerifiedAt = incoming.teacherVerifiedAt;
    } else if (localVerifiedMs > incomingVerifiedMs) {
      teacherDecision = local.teacherDecision;
      teacherVerifiedAt = local.teacherVerifiedAt;
    } else if (Number.isFinite(localVerifiedMs)) {
      teacherVerifiedAt = local.teacherVerifiedAt;
      if (local.teacherDecision === 'mastered' || incoming.teacherDecision === 'mastered') {
        teacherDecision = 'mastered';
      } else {
        teacherDecision = incoming.teacherDecision ?? local.teacherDecision;
      }
    } else {
      teacherDecision = incoming.teacherDecision ?? local.teacherDecision;
    }
  }

  let attempts: number;
  let correctAttempts: number;
  if (incomingUpdatedMs > localUpdatedMs) {
    attempts = incoming.attempts;
    correctAttempts = incoming.correctAttempts;
  } else if (localUpdatedMs > incomingUpdatedMs) {
    attempts = local.attempts;
    correctAttempts = local.correctAttempts;
  } else {
    attempts = Math.max(local.attempts, incoming.attempts);
    correctAttempts = Math.max(local.correctAttempts, incoming.correctAttempts);
  }

  const updatedAt = incomingUpdatedMs > localUpdatedMs ? incoming.updatedAt : local.updatedAt;

  const localDemoMs = parseTimestampMs(local.lastDemoSessionAt);
  const incomingDemoMs = parseTimestampMs(incoming.lastDemoSessionAt);
  const lastDemoSessionAt =
    incomingDemoMs > localDemoMs
      ? incoming.lastDemoSessionAt
      : Number.isFinite(localDemoMs)
        ? local.lastDemoSessionAt
        : incoming.lastDemoSessionAt;

  const oralFallbackNoMic =
    incomingUpdatedMs > localUpdatedMs
      ? (incoming.oralFallbackNoMic ?? local.oralFallbackNoMic)
      : (local.oralFallbackNoMic ?? incoming.oralFallbackNoMic);

  const merged: SkillProgress = {
    key: local.key,
    childId: local.childId,
    languageScope: local.languageScope,
    skillId: local.skillId,
    domain: local.domain,
    tier: Math.max(local.tier, incoming.tier) as 0 | 1 | 2 | 3,
    status,
    attempts,
    correctAttempts,
    distinctPracticeDays,
    oralAttemptRecorded,
    updatedAt,
  };

  if (lastDemoSessionAt !== undefined) merged.lastDemoSessionAt = lastDemoSessionAt;
  if (oralFallbackNoMic !== undefined) merged.oralFallbackNoMic = oralFallbackNoMic;
  if (teacherDecision !== undefined) merged.teacherDecision = teacherDecision;
  if (teacherVerifiedAt !== undefined) merged.teacherVerifiedAt = teacherVerifiedAt;

  return merged;
}

function progressEqual(a: SkillProgress, b: SkillProgress): boolean {
  if (
    a.key !== b.key ||
    a.childId !== b.childId ||
    a.languageScope !== b.languageScope ||
    a.skillId !== b.skillId ||
    a.domain !== b.domain ||
    a.tier !== b.tier ||
    a.status !== b.status ||
    a.attempts !== b.attempts ||
    a.correctAttempts !== b.correctAttempts ||
    a.oralAttemptRecorded !== b.oralAttemptRecorded ||
    a.oralFallbackNoMic !== b.oralFallbackNoMic ||
    a.teacherDecision !== b.teacherDecision ||
    a.teacherVerifiedAt !== b.teacherVerifiedAt ||
    a.lastDemoSessionAt !== b.lastDemoSessionAt ||
    a.updatedAt !== b.updatedAt
  ) {
    return false;
  }
  if (a.distinctPracticeDays.length !== b.distinctPracticeDays.length) return false;
  return a.distinctPracticeDays.every((d, idx) => d === b.distinctPracticeDays[idx]);
}

/** Deterministically merges local and incoming classroom states across pod and teacher devices. */
export function mergeSyncState(
  local: { children: ChildProfile[]; progress: SkillProgress[] },
  incoming: { children: ChildProfile[]; progress: SkillProgress[] },
): { children: ChildProfile[]; progress: SkillProgress[]; mergedCount: number } {
  let mergedCount = 0;

  const childMap = new Map<string, ChildProfile>();
  for (const child of local.children) {
    const existing = childMap.get(child.id);
    childMap.set(child.id, existing ? mergeChildRecords(existing, child) : child);
  }
  for (const child of incoming.children) {
    const existing = childMap.get(child.id);
    if (!existing) {
      childMap.set(child.id, child);
      mergedCount += 1;
    } else {
      const merged = mergeChildRecords(existing, child);
      if (!childrenEqual(existing, merged)) {
        mergedCount += 1;
      }
      childMap.set(child.id, merged);
    }
  }

  const progressMap = new Map<string, SkillProgress>();
  for (const prog of local.progress) {
    const existing = progressMap.get(prog.key);
    progressMap.set(prog.key, existing ? mergeProgressRecords(existing, prog) : prog);
  }
  for (const prog of incoming.progress) {
    const existing = progressMap.get(prog.key);
    if (!existing) {
      progressMap.set(prog.key, prog);
      mergedCount += 1;
    } else {
      const merged = mergeProgressRecords(existing, prog);
      if (!progressEqual(existing, merged)) {
        mergedCount += 1;
      }
      progressMap.set(prog.key, merged);
    }
  }

  return {
    children: Array.from(childMap.values()),
    progress: Array.from(progressMap.values()),
    mergedCount,
  };
}
