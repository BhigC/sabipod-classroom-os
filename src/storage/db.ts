import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { SUPPORTED_LANGUAGE_CODES } from '../data/languagePacks/schema';
import {
  DEFAULT_TEACHER_PIN,
  type AppSettings,
  type AssessmentRecord,
  type ChildProfile,
  type LanguageCode,
  type SkillProgress,
  type TeacherVoiceClip,
} from '../types/domain';

export const SOMALOOP_DB_NAME = 'somaloop_db_v1';
const SOMALOOP_DB_VERSION = 1;
const SETTINGS_KEY = 'app';

export const TEACHER_VOICE_LIMITS = {
  single: { maxBytes: 120 * 1024, maxBytesLabel: '120 KB', maxDurationMs: 4000 },
  sentence: { maxBytes: 150 * 1024, maxBytesLabel: '150 KB', maxDurationMs: 5000 },
} as const;

export const VOICE_PACK_FORMAT = 'somaloop-voicepack:v1' as const;

interface StoredTeacherVoiceRecord {
  promptKey: string;
  languageCode: LanguageCode;
  kind: 'single' | 'sentence';
  durationMs: number;
  mimeType: string;
  bytes: Uint8Array<ArrayBuffer>;
  updatedAt: string;
}

interface SomaLoopDBSchema extends DBSchema {
  children: {
    key: string;
    value: ChildProfile;
  };
  skillProgress: {
    key: string;
    value: SkillProgress;
    indexes: { 'by-child': string };
  };
  assessments: {
    key: string;
    value: AssessmentRecord;
    indexes: { 'by-child': string };
  };
  teacherVoiceBlobs: {
    key: string;
    value: StoredTeacherVoiceRecord;
    indexes: { 'by-language': LanguageCode };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

export interface SerializedVoiceClip {
  promptKey: string;
  kind: 'single' | 'sentence';
  durationMs: number;
  mimeType: string;
  base64: string;
  updatedAt: string;
}

export interface ExportedTeacherVoicePack {
  format: typeof VOICE_PACK_FORMAT;
  languageCode: LanguageCode;
  clips: SerializedVoiceClip[];
}

export interface SomaLoopStore {
  listChildren(): Promise<ChildProfile[]>;
  saveChild(child: ChildProfile): Promise<void>;
  deleteChild(id: string): Promise<void>;
  listSkillProgress(): Promise<SkillProgress[]>;
  getSkillProgress(key: string): Promise<SkillProgress | undefined>;
  putSkillProgress(record: SkillProgress): Promise<void>;
  bulkPutSkillProgress(records: SkillProgress[]): Promise<void>;
  listAssessments(): Promise<AssessmentRecord[]>;
  saveAssessment(record: AssessmentRecord): Promise<void>;
  saveTeacherVoiceBlob(clip: TeacherVoiceClip): Promise<void>;
  getTeacherVoiceBlob(promptKey: string): Promise<TeacherVoiceClip | undefined>;
  listTeacherVoiceKeys(languageCode: LanguageCode): Promise<string[]>;
  exportTeacherVoicePack(languageCode: LanguageCode): Promise<string>;
  importTeacherVoicePack(json: string): Promise<{ importedCount: number }>;
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;
  clearAllData(): Promise<void>;
}

function getDefaultSettings(): AppSettings {
  return {
    teacherPin: DEFAULT_TEACHER_PIN,
    pinCustomized: false,
    demoSpacedMode: false,
    activeLanguage: 'en-NG',
    activePodId: 'POD-1',
  };
}

function validateTeacherVoiceClip(clip: TeacherVoiceClip): void {
  if (!clip.promptKey || clip.promptKey.trim().length === 0) {
    throw new Error('Teacher voice clip promptKey must be non-empty');
  }
  const limits = TEACHER_VOICE_LIMITS[clip.kind];
  if (!limits) {
    throw new Error(`Unsupported teacher voice clip kind: ${String(clip.kind)}`);
  }
  if (clip.blob.size > limits.maxBytes) {
    throw new Error(
      `Teacher voice clip "${clip.promptKey}" (${clip.blob.size} bytes) exceeds ${limits.maxBytesLabel} limit for "${clip.kind}" prompts`,
    );
  }
  if (!Number.isFinite(clip.durationMs) || clip.durationMs < 0 || clip.durationMs > limits.maxDurationMs) {
    throw new Error(
      `Teacher voice clip "${clip.promptKey}" (${clip.durationMs}ms) exceeds ${limits.maxDurationMs}ms duration limit for "${clip.kind}" prompts`,
    );
  }
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    return new Uint8Array(buffer);
  }
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Failed to read audio Blob as ArrayBuffer'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read audio Blob'));
    reader.readAsArrayBuffer(blob);
  });
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSupportedLanguage(code: unknown): code is LanguageCode {
  return typeof code === 'string' && SUPPORTED_LANGUAGE_CODES.includes(code as LanguageCode);
}

async function deleteByChildIndex(
  db: IDBPDatabase<SomaLoopDBSchema>,
  childId: string,
): Promise<void> {
  const tx = db.transaction(['children', 'skillProgress', 'assessments'], 'readwrite');
  await tx.objectStore('children').delete(childId);

  const progressIndex = tx.objectStore('skillProgress').index('by-child');
  let progressCursor = await progressIndex.openCursor(childId);
  while (progressCursor) {
    await progressCursor.delete();
    progressCursor = await progressCursor.continue();
  }

  const assessmentIndex = tx.objectStore('assessments').index('by-child');
  let assessmentCursor = await assessmentIndex.openCursor(childId);
  while (assessmentCursor) {
    await assessmentCursor.delete();
    assessmentCursor = await assessmentCursor.continue();
  }

  await tx.done;
}

/**
 * Opens the offline IndexedDB store (`somaloop_db_v1` by default).
 * Privacy-by-design: only learner progress, metadata, settings, and teacher clips are stored;
 * no child biometric voice audio store is ever created.
 */
export async function createSomaLoopStore(
  dbName: string = SOMALOOP_DB_NAME,
): Promise<SomaLoopStore> {
  const db = await openDB<SomaLoopDBSchema>(dbName, SOMALOOP_DB_VERSION, {
    upgrade(database) {
      if (!database.objectStoreNames.contains('children')) {
        database.createObjectStore('children', { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains('skillProgress')) {
        const progressStore = database.createObjectStore('skillProgress', { keyPath: 'key' });
        progressStore.createIndex('by-child', 'childId');
      }
      if (!database.objectStoreNames.contains('assessments')) {
        const assessmentStore = database.createObjectStore('assessments', { keyPath: 'id' });
        assessmentStore.createIndex('by-child', 'childId');
      }
      if (!database.objectStoreNames.contains('teacherVoiceBlobs')) {
        const voiceStore = database.createObjectStore('teacherVoiceBlobs', { keyPath: 'promptKey' });
        voiceStore.createIndex('by-language', 'languageCode');
      }
      if (!database.objectStoreNames.contains('settings')) {
        database.createObjectStore('settings');
      }
    },
  });

  const saveTeacherVoiceBlob = async (clip: TeacherVoiceClip): Promise<void> => {
    validateTeacherVoiceClip(clip);
    const bytes = await blobToUint8Array(clip.blob);
    const record: StoredTeacherVoiceRecord = {
      promptKey: clip.promptKey,
      languageCode: clip.languageCode,
      kind: clip.kind,
      durationMs: clip.durationMs,
      mimeType: clip.blob.type || 'audio/webm',
      bytes,
      updatedAt: clip.updatedAt,
    };
    await db.put('teacherVoiceBlobs', record);
  };

  return {
    async listChildren() {
      return db.getAll('children');
    },

    async saveChild(child) {
      await db.put('children', child);
    },

    async deleteChild(id) {
      await deleteByChildIndex(db, id);
    },

    async listSkillProgress() {
      return db.getAll('skillProgress');
    },

    async getSkillProgress(key) {
      return db.get('skillProgress', key);
    },

    async putSkillProgress(record) {
      await db.put('skillProgress', record);
    },

    async bulkPutSkillProgress(records) {
      if (records.length === 0) return;
      const tx = db.transaction('skillProgress', 'readwrite');
      await Promise.all([
        ...records.map((record) => tx.store.put(record)),
        tx.done,
      ]);
    },

    async listAssessments() {
      return db.getAll('assessments');
    },

    async saveAssessment(record) {
      await db.put('assessments', record);
    },

    saveTeacherVoiceBlob,

    async getTeacherVoiceBlob(promptKey) {
      const record = await db.get('teacherVoiceBlobs', promptKey);
      if (!record) return undefined;
      return {
        promptKey: record.promptKey,
        languageCode: record.languageCode,
        kind: record.kind,
        durationMs: record.durationMs,
        blob: new Blob([new Uint8Array(record.bytes)], { type: record.mimeType || 'audio/webm' }),
        updatedAt: record.updatedAt,
      };
    },

    async listTeacherVoiceKeys(languageCode) {
      const records = await db.getAllFromIndex('teacherVoiceBlobs', 'by-language', languageCode);
      return records.map((r) => r.promptKey).sort();
    },

    async exportTeacherVoicePack(languageCode) {
      const records = await db.getAllFromIndex('teacherVoiceBlobs', 'by-language', languageCode);
      const payload: ExportedTeacherVoicePack = {
        format: VOICE_PACK_FORMAT,
        languageCode,
        clips: records
          .slice()
          .sort((a, b) => a.promptKey.localeCompare(b.promptKey))
          .map((r) => ({
            promptKey: r.promptKey,
            kind: r.kind,
            durationMs: r.durationMs,
            mimeType: r.mimeType || 'audio/webm',
            base64: uint8ArrayToBase64(r.bytes),
            updatedAt: r.updatedAt,
          })),
      };
      return JSON.stringify(payload);
    },

    async importTeacherVoicePack(json) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(json);
      } catch {
        throw new Error('Invalid teacher voice pack JSON');
      }

      if (!isRecord(parsed) || parsed.format !== VOICE_PACK_FORMAT) {
        throw new Error(`Unsupported teacher voice pack format (expected "${VOICE_PACK_FORMAT}")`);
      }
      if (!isSupportedLanguage(parsed.languageCode)) {
        throw new Error(`Unsupported voice pack languageCode: ${String(parsed.languageCode)}`);
      }
      if (!Array.isArray(parsed.clips)) {
        throw new Error('Invalid teacher voice pack: clips must be an array');
      }

      const clipsToImport: TeacherVoiceClip[] = [];
      for (const item of parsed.clips) {
        if (!isRecord(item)) {
          throw new Error('Invalid voice pack clip entry');
        }
        const { promptKey, kind, durationMs, mimeType, base64, updatedAt } = item;
        if (typeof promptKey !== 'string' || promptKey.trim().length === 0) {
          throw new Error('Invalid voice pack clip: promptKey must be non-empty string');
        }
        if (kind !== 'single' && kind !== 'sentence') {
          throw new Error(`Invalid voice pack clip kind for "${promptKey}"`);
        }
        if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
          throw new Error(`Invalid voice pack clip durationMs for "${promptKey}"`);
        }
        if (typeof mimeType !== 'string' || mimeType.trim().length === 0) {
          throw new Error(`Invalid voice pack clip mimeType for "${promptKey}"`);
        }
        if (typeof base64 !== 'string') {
          throw new Error(`Invalid voice pack clip base64 for "${promptKey}"`);
        }
        if (typeof updatedAt !== 'string' || updatedAt.trim().length === 0) {
          throw new Error(`Invalid voice pack clip updatedAt for "${promptKey}"`);
        }

        const bytes = base64ToUint8Array(base64);
        const clip: TeacherVoiceClip = {
          promptKey,
          languageCode: parsed.languageCode,
          kind,
          durationMs,
          blob: new Blob([bytes], { type: mimeType }),
          updatedAt,
        };
        validateTeacherVoiceClip(clip);
        clipsToImport.push(clip);
      }

      for (const clip of clipsToImport) {
        await saveTeacherVoiceBlob(clip);
      }

      return { importedCount: clipsToImport.length };
    },

    async getSettings() {
      const stored = await db.get('settings', SETTINGS_KEY);
      if (!stored) return getDefaultSettings();
      return { ...getDefaultSettings(), ...stored };
    },

    async saveSettings(settings) {
      await db.put('settings', settings, SETTINGS_KEY);
    },

    async clearAllData() {
      const tx = db.transaction(
        ['children', 'skillProgress', 'assessments', 'teacherVoiceBlobs', 'settings'],
        'readwrite',
      );
      await Promise.all([
        tx.objectStore('children').clear(),
        tx.objectStore('skillProgress').clear(),
        tx.objectStore('assessments').clear(),
        tx.objectStore('teacherVoiceBlobs').clear(),
        tx.objectStore('settings').clear(),
        tx.done,
      ]);
    },
  };
}
