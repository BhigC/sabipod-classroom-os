# SomaLoop Classroom OS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build SomaLoop Classroom OS — a 100% offline-first Android Chrome PWA (Child Learning Pod, Teacher TaRL Copilot + 1-Min EGRA/EGMA Assessor, 5-Language Pack & Teacher Voice Studio, and Interactive Appendix C TEA/LCOP Simulator) plus the complete zero-placeholder XPRIZE Accelerate Learning Moonshot submission pack.

**Architecture:** Modular React 19 + TypeScript 5 + Vite 6 PWA backed by a single typed IndexedDB store (`somaloop_db_v1`) and Workbox offline precaching. All pedagogical logic (anti-guessing mastery, 60-min daily tech cap, 3-group TaRL classification, EGRA/EGMA scoring, bidirectional `somaloop:v1` QR sync, TEA/LCOP unit-cost math) lives in pure deterministic TypeScript engines under `src/engines/`, cleanly decoupled from UI components under `src/components/`. Child voice recordings remain strictly in transient RAM (never written to IndexedDB), while `teacherVoiceBlobs` stores adult teacher instructional recordings only.

**Tech Stack:** React 19, TypeScript 5 (strict), Vite 6, `vite-plugin-pwa`, `idb`, `qrcode`, `jsqr`, Vitest, React Testing Library, `fake-indexeddb`, jsdom.

**Spec:** `docs/superpowers/specs/2026-12-10-somaloop-classroom-os-design.md`

## Global Constraints

- **Offline-Only Runtime:** Zero cloud APIs, zero external CDNs, zero Google Fonts, zero backend servers; full Workbox PWA precache.
- **Device & Layout Floor:** Smooth on \$65 2GB-RAM Android Go tablets (`800×480` landscape) and teacher Android phones (`360×740` portrait); initial JS bundle `< 350 KB` gzipped; minimum `56×56px` child touch targets; high-contrast daylight-readable palette with icons + text labels (never color alone).
- **Pod & Badge Capacity:** 8 pods (`POD-1`..`POD-8`), 16 animals × 5 colorblind-safe hues = 80 unique visual badges; 1-tap grid when $\le$12 children visible, 2-step Color -> Animal picker when >12 children visible.
- **Privacy-By-Design:** Zero child biometric voice audio written to IndexedDB or disk. Child mic clips stay strictly in transient RAM (`URL.createObjectURL` revoked on exit/next item); only `oralAttemptRecorded: boolean` persists. `teacherVoiceBlobs` enforces `<= 4s / 120 KB` (single phonemes/words) and `<= 5s / 150 KB` per sentence slot (3 slots max).
- **Teacher PIN & Modes:** Default PIN `1234` (customizable in Teacher Settings with first-run reminder banner); explicit `Demo Spaced Mode` toggle allowing 2 sessions $\ge$60s apart (clearly labeled) alongside default 2-distinct-ISO-days spaced mastery.
- **Daily Tech Cap:** 20 min (`1200s`) gentle rotation celebration, 45 min (`2700s`) soft warning, 60 min (`3600s`) hard child-pod lock for that ISO calendar date (unlockable only via Teacher PIN).
- **Anti-Guessing Mastery:** $\ge$80% accuracy on $\ge$4 constructive items across $\ge$2 distinct ISO days (or 2 sessions $\ge$60s in Demo Spaced Mode) + `oralAttemptRecorded === true` -> `needs_oral_check`. Tier N+1 unlocks at $\ge$70% Tier N `mastered` (non-blocking within Tier N). `mastered` requires Teacher Spot-Check or EGRA/EGMA pass. 3 rapid wrong taps (`<600ms` apart) trigger a 1.5s calm cooldown; 2 consecutive misses trigger a 15-second SEL Calm-Breath & Working-Memory Echo Reset.
- **Audio Anti-Cheating Rule:** Target answer text is NEVER printed verbatim as a giveaway on letter/syllable identification prompts when audio is missing.
- **Language Scope & Packs:** 5 bundled packs (`en-NG`, `yo-NG`, `ha-NG`, `rw-RW`, `sw-KE`), each with 16 Literacy skills (4×4 tiers) + 16 Numeracy skills (4×4 tiers) + 6 daily 5-min TaRL scripts + full EGRA/EGMA stimulus grids. `SkillProgress` PK is `${childId}::${languageScope}::${skillId}` (`languageCode` for literacy, `'universal'` for numeracy).
- **TEA/LCOP Default Exact Values:** 60 students, 8 tablets @ \$65, 1 teacher phone @ \$80, solar lockbox @ \$120, 8 headsets @ \$10, printed kit @ \$60 (\$860 CapEx / 3 yrs = \$4.78/child/yr) + 15% breakage (\$2.15/child/yr) + fixed classroom Teacher Support \$360/yr (\$6.00/child) + fixed classroom Ops/QA \$330/yr (\$5.50/child) = **\$18.43/child/year** (`PASS` under \$40 Moonshot cap).
- **Submission Docs Identity:** **Team SomaLoop** (Nigeria HQ), zero `TODO` / `<fill in>` / `TBD` placeholders.

## Review Focus

1. **Corrupted, truncated, or mismatched-chunk QR sync tokens** -> `decodeSyncPacket` must return a structured error result and never mutate IndexedDB or throw unhandled exceptions *(pinned in Task 5)*.
2. **Missing microphone, denied permissions, or missing Web Speech voices** -> Child Pod oral check must seamlessly offer `"Speak Aloud + Self-Check"` fallback (`oralFallbackNoMic: true`) and never crash or stall *(pinned in Tasks 3 & 7)*.
3. **60-minute daily tech cap hit mid-session and across ISO date rollover** -> active child session locks cleanly at `3600s` (bypassable only via Teacher PIN) and unlocks automatically on the next calendar date *(pinned in Tasks 4 & 7)*.
4. **Zero-second elapsed timer or zero-student class size in EGRA/EGMA and TEA/LCOP** -> must clamp denominators (`>=1`) so `CLPM`, `CWPM`, and `LCOP` never return `NaN` or `Infinity` *(pinned in Task 6)*.
5. **Multilingual switching (`en-NG` <-> `yo-NG` <-> `rw-RW`) + authoritative EGRA demotion override** -> literacy mastery stays isolated per language, numeracy stays universal across languages, and a fresher low EGRA score demotes `TarlGroup` without erasing raw pod attempts *(pinned in Task 4)*.

---

## File Structure Map

```text
xprize-accelerate-learning/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── README.md
├── public/
│   ├── manifest-icon-192.svg
│   └── manifest-icon-512.svg
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css
│   │   └── global.css
│   ├── types/
│   │   └── domain.ts
│   ├── data/
│   │   └── languagePacks/
│   │       ├── schema.ts
│   │       ├── index.ts
│   │       ├── en-NG.json
│   │       ├── yo-NG.json
│   │       ├── ha-NG.json
│   │       ├── rw-RW.json
│   │       └── sw-KE.json
│   ├── storage/
│   │   ├── db.ts
│   │   └── seed.ts
│   ├── audio/
│   │   └── audioEngine.ts
│   ├── engines/
│   │   ├── masteryEngine.ts
│   │   ├── tarlEngine.ts
│   │   ├── qrSyncEngine.ts
│   │   ├── egraEngine.ts
│   │   └── teaEngine.ts
│   └── components/
│       ├── child/
│       │   ├── ChildPodLogin.tsx
│       │   ├── ChildSessionView.tsx
│       │   ├── LiteracyActivity.tsx
│       │   ├── NumeracyActivity.tsx
│       │   ├── OralEchoBar.tsx
│       │   └── SelBreathOverlay.tsx
│       ├── teacher/
│       │   ├── TeacherShell.tsx
│       │   ├── TarlDashboard.tsx
│       │   ├── SpotCheckQueue.tsx
│       │   ├── QrSyncPanel.tsx
│       │   ├── RosterManager.tsx
│       │   ├── EgraAssessor.tsx
│       │   ├── PrintKitView.tsx
│       │   └── VoicePackStudio.tsx
│       └── judge/
│           └── TeaSimulator.tsx
├── tests/
│   ├── setup.ts
│   ├── domain.test.ts
│   ├── languagePacks.test.ts
│   ├── storageAndAudio.test.ts
│   ├── masteryAndTarl.test.ts
│   ├── qrSync.test.ts
│   ├── egraAndTea.test.ts
│   ├── childPodUi.test.tsx
│   ├── teacherCopilotUi.test.tsx
│   ├── assessorVoiceTeaUi.test.tsx
│   └── submissionDocs.test.ts
└── docs/
    ├── capacitor-android-packaging.md
    └── submission/
        ├── product-and-deployment-spec.md
        ├── tea-cost-model-and-scaling.md
        ├── child-safeguarding-policy.md
        ├── data-protection-policy.md
        └── january-pilot-protocol.md
```

---

### Task 1: Project Scaffolding, Offline PWA Config & Core Domain Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `public/manifest-icon-192.svg`, `public/manifest-icon-512.svg`
- Create: `src/styles/tokens.css`, `src/styles/global.css`, `src/types/domain.ts`, `tests/setup.ts`
- Test: `tests/domain.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `src/types/domain.ts`: types `LanguageCode`, `LanguageScope`, `Domain`, `MasteryStatus`, `TarlGroup`, `BadgeAnimal`, `BadgeColor`, `ChildProfile`, `SkillProgress`, `AssessmentRecord`, `AppSettings`, `TeacherVoiceClip`
  - Constants: `BADGE_ANIMALS` (16 entries), `BADGE_COLORS` (5 high-contrast colorblind-safe entries), `POD_IDS` (`'POD-1'`..`'POD-8'`), `EPOCH_DATE_ISO = '2026-12-01'`, `DEFAULT_TEACHER_PIN = '1234'`
  - Pure helpers: `makeSkillProgressKey(childId: string, languageScope: LanguageScope, skillId: string): string`, `resolveLanguageScope(domain: Domain, languageCode: LanguageCode): LanguageScope`, `getAllBadgeCombinations(): Array<{ animal: BadgeAnimal; color: BadgeColor }>`, `isValidPodId(podId: string): boolean`

- [ ] **Step 1: Scaffold Vite + React 19 + TS 5 + PWA + Vitest config and install dependencies**
  Create `package.json` with dependencies `react`, `react-dom`, `idb`, `qrcode`, `jsqr` and devDependencies `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `typescript`, `@types/react`, `@types/react-dom`, `@types/qrcode`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `fake-indexeddb`. Configure `vite.config.ts` with `VitePWA` (`registerType: 'autoUpdate'`, Workbox `globPatterns: ['**/*.{js,css,html,svg,json}']`, manifest name `"SomaLoop Classroom OS"`, standalone display, local SVG icons). Configure `vitest.config.ts` (`environment: 'jsdom'`, `setupFiles: ['./tests/setup.ts']`) and `src/styles/tokens.css` / `global.css` (warm daylight-readable palette, zero external fonts, `>=56px` child touch targets, `@media print` rules). Add `.gitignore` (`node_modules`, `dist`, `.superpowers`).
  Run: `npm install`
  Expected: exits 0 with lockfile created.

- [ ] **Step 2: Write the failing test `tests/domain.test.ts`**
```ts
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
```

- [ ] **Step 3: Run test to verify it fails**
  Run: `npx vitest run tests/domain.test.ts`
  Expected: FAIL (`Cannot find module '../src/types/domain'`).

- [ ] **Step 4: Implement `src/types/domain.ts`**
  Define all exported types, constants (`BADGE_ANIMALS` with emoji/SVG icon + label, `BADGE_COLORS` with hex + accessible text label + pattern name), and pure helpers matching the `Interfaces` block.

- [ ] **Step 5: Run test and TypeScript check to verify they pass**
  Run: `npx vitest run tests/domain.test.ts && npx tsc --noEmit`
  Expected: PASS (3 tests passing, 0 TS errors).

- [ ] **Step 6: Commit**
```bash
git add .gitignore package.json package-lock.json tsconfig.json vite.config.ts vitest.config.ts index.html public src/styles src/types tests/setup.ts tests/domain.test.ts
git commit -m "feat: scaffold offline PWA config and core domain types"
```

---

### Task 2: Five Modular Grade 1 Language Packs & Schema Validator

**Files:**
- Create: `src/data/languagePacks/schema.ts`, `src/data/languagePacks/index.ts`
- Create: `src/data/languagePacks/en-NG.json`, `src/data/languagePacks/yo-NG.json`, `src/data/languagePacks/ha-NG.json`, `src/data/languagePacks/rw-RW.json`, `src/data/languagePacks/sw-KE.json`
- Test: `tests/languagePacks.test.ts`

**Interfaces:**
- Consumes: `LanguageCode`, `Domain`, `TarlGroup` from `src/types/domain.ts`
- Produces:
  - `src/data/languagePacks/schema.ts`: interfaces `LiteracyItem`, `NumeracyItem`, `SkillDefinition`, `TarlMiniLesson`, `EgraStimulusGrid`, `LanguagePack`, and `validateLanguagePack(pack: unknown): { valid: boolean; errors: string[] }`
  - `src/data/languagePacks/index.ts`: `LANGUAGE_PACKS: Record<LanguageCode, LanguagePack>`, `getLanguagePack(code: LanguageCode): LanguagePack`, `listLanguagePacks(): LanguagePack[]`

- [ ] **Step 1: Write the failing test `tests/languagePacks.test.ts`**
```ts
import { describe, expect, it } from 'vitest';
import { LANGUAGE_PACKS, listLanguagePacks } from '../src/data/languagePacks';
import { validateLanguagePack } from '../src/data/languagePacks/schema';
import type { LanguageCode } from '../src/types/domain';

const EXPECTED_CODES: LanguageCode[] = ['en-NG', 'yo-NG', 'ha-NG', 'rw-RW', 'sw-KE'];

describe('5 modular Grade 1 language packs', () => {
  it('registers all 5 target African language packs and validates schema', () => {
    expect(listLanguagePacks().map((p) => p.code).sort()).toEqual([...EXPECTED_CODES].sort());
    for (const code of EXPECTED_CODES) {
      const result = validateLanguagePack(LANGUAGE_PACKS[code]);
      expect(result.errors, `${code} errors`).toEqual([]);
      expect(result.valid).toBe(true);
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
        }
      }
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/languagePacks.test.ts`
  Expected: FAIL (`Cannot find module '../src/data/languagePacks'`).

- [ ] **Step 3: Implement `schema.ts`, all 5 JSON packs, and `index.ts`**
  - Author authentic, pedagogically structured Grade 1 content in all 5 packs:
    - `en-NG.json` (Nigeria Grade 1 phonics `s,a,t,p,i,n` -> CV/CVC -> Nigerian context 3-sentence micro-stories; CRA numeracy 1–20 + Naira/mango market stories; `reviewStatus: 'pilot_primary'`)
    - `yo-NG.json` (Yoruba vowel tones & CV syllables `ba,be,bi,bo,bu`, decodable words `bàbá, ìyá, ọmọ, ilé, ajá`; `reviewStatus: 'starter_community_review'`)
    - `ha-NG.json` (Hausa phonetic syllables & words `gida, ruwa, yaro, mama, littafi`; `reviewStatus: 'starter_community_review'`)
    - `rw-RW.json` (Kinyarwanda Rwanda XPRIZE Partner pack: `a,e,i,o,u`, `ba,ma,ka,ta`, `amazi, inzu, umwana, isoko`; `reviewStatus: 'starter_community_review'`)
    - `sw-KE.json` (Kiswahili Kenya pack: `ba,be,bi,bo,bu`, `baba, mama, kaka, maji, nyumba`; `reviewStatus: 'starter_community_review'`)
  - Ensure every skill has `>=4` constructive items (each with a stable `audioPromptId` key for Voice Pack Studio recording; stories/word problems use 3 sentence slots `audioSentenceIds`).
  - Ensure `visualPromptLabel` on `audio_to_grapheme` and `syllable_build` NEVER leaks the target grapheme/syllable string.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/languagePacks.test.ts`
  Expected: PASS (3 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/data/languagePacks tests/languagePacks.test.ts
git commit -m "feat: add 5 modular African Grade 1 language packs and schema validator"
```

---

### Task 3: Offline IndexedDB Store, RAM-Only Audio Service & Seed Classroom

**Files:**
- Create: `src/storage/db.ts`, `src/storage/seed.ts`, `src/audio/audioEngine.ts`
- Test: `tests/storageAndAudio.test.ts`

**Interfaces:**
- Consumes: `src/types/domain.ts`, `src/data/languagePacks/index.ts`
- Produces:
  - `src/storage/db.ts`: `createSomaLoopStore(dbName?: string): Promise<SomaLoopStore>`, `SomaLoopStore` methods: `listChildren()`, `saveChild(child)`, `deleteChild(id)`, `listSkillProgress()`, `getSkillProgress(key)`, `putSkillProgress(record)`, `bulkPutSkillProgress(records)`, `listAssessments()`, `saveAssessment(record)`, `saveTeacherVoiceBlob(clip: TeacherVoiceClip): Promise<void>` (rejects >120KB for `'single'` and >150KB for `'sentence'`), `getTeacherVoiceBlob(promptKey: string)`, `listTeacherVoiceKeys(languageCode: LanguageCode)`, `exportTeacherVoicePack(languageCode: LanguageCode)`, `importTeacherVoicePack(json: string)`, `getSettings()`, `saveSettings(settings)`, `clearAllData()`
  - `src/storage/seed.ts`: `buildSampleNigerianClassroom(todayIso?: string): { children: ChildProfile[]; progress: SkillProgress[]; assessments: AssessmentRecord[] }` (12 children across POD-1 & POD-2 spanning Level 0/1/2, pending oral spot-checks, baseline & midline EGRA/EGMA records)
  - `src/audio/audioEngine.ts`: `analyzeVoiceActivityMs(samples: Float32Array, sampleRate: number, rmsThreshold?: number): number`, `meetsOralVadThreshold(activeMs: number): boolean` (`>= 350`), `playPromptAudio(opts: { promptKey: string; spokenText: string; languageCode: LanguageCode; store: SomaLoopStore }): Promise<'teacher_blob' | 'speech_synthesis' | 'chime_fallback'>`, `createRamOnlyChildRecorder()` (returns `{ start, stop, playLastEcho, dispose, isSupported }` — strictly RAM `ObjectURL`, revokes on next record or `dispose()`, never calls `store.saveTeacherVoiceBlob`)

- [ ] **Step 1: Write the failing test `tests/storageAndAudio.test.ts`**
```ts
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createSomaLoopStore } from '../src/storage/db';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import { analyzeVoiceActivityMs, meetsOralVadThreshold, playPromptAudio } from '../src/audio/audioEngine';

describe('offline IndexedDB store and RAM-only audio engine', () => {
  it('persists children, skillProgress, assessments, and enforces teacher voice size caps', async () => {
    const store = await createSomaLoopStore(`test-db-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    expect(seed.children).toHaveLength(12);
    for (const c of seed.children) await store.saveChild(c);
    await store.bulkPutSkillProgress(seed.progress);
    for (const a of seed.assessments) await store.saveAssessment(a);

    expect(await store.listChildren()).toHaveLength(12);
    expect((await store.listSkillProgress()).length).toBeGreaterThan(0);

    const oversized = new Blob([new Uint8Array(121 * 1024)], { type: 'audio/webm' });
    await expect(
      store.saveTeacherVoiceBlob({ promptKey: 'en-NG::lit.L0.01', languageCode: 'en-NG', kind: 'single', durationMs: 2000, blob: oversized, updatedAt: '2026-12-10T10:00:00Z' })
    ).rejects.toThrow(/120 KB/i);

    const validClip = new Blob([new Uint8Array(2048)], { type: 'audio/webm' });
    await store.saveTeacherVoiceBlob({ promptKey: 'en-NG::lit.L0.01', languageCode: 'en-NG', kind: 'single', durationMs: 1800, blob: validClip, updatedAt: '2026-12-10T10:00:00Z' });
    const exported = await store.exportTeacherVoicePack('en-NG');
    expect(exported).toContain('en-NG::lit.L0.01');
  });

  it('detects spoken voice activity >=350ms and rejects silence without crashing when TTS/mic unavailable', async () => {
    const sampleRate = 8000;
    const silence = new Float32Array(sampleRate); // 1s silence
    expect(meetsOralVadThreshold(analyzeVoiceActivityMs(silence, sampleRate))).toBe(false);

    const speech = new Float32Array(sampleRate);
    for (let i = 0; i < 4000; i++) speech[i] = Math.sin(i * 0.2) * 0.25; // 500ms active speech
    expect(meetsOralVadThreshold(analyzeVoiceActivityMs(speech, sampleRate))).toBe(true);

    const store = await createSomaLoopStore(`test-audio-${Date.now()}`);
    const source = await playPromptAudio({ promptKey: 'sw-KE::missing', spokenText: 'ba', languageCode: 'sw-KE', store });
    expect(['speech_synthesis', 'chime_fallback']).toContain(source);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/storageAndAudio.test.ts`
  Expected: FAIL (`Cannot find module '../src/storage/db'`).

- [ ] **Step 3: Implement `src/storage/db.ts`, `src/storage/seed.ts`, and `src/audio/audioEngine.ts`**
  - `db.ts`: opens `somaloop_db_v1` with stores `children`, `skillProgress`, `assessments`, `teacherVoiceBlobs`, `settings`. Never create a child audio object store. Enforce `120 * 1024` bytes (`single`) and `150 * 1024` bytes (`sentence`) caps on `saveTeacherVoiceBlob`. Implement base64 JSON voice-pack export/import (`somaloop-voicepack:v1`).
  - `seed.ts`: creates 12 authentic Nigerian Grade 1 learners (`CL1-01`..`CL1-12`, POD-1 & POD-2) covering Level 0, Level 1, Level 2, 3+ skills in `needs_oral_check`, plus baseline & midline EGRA/EGMA records.
  - `audioEngine.ts`: deterministic 20ms-frame RMS VAD (`>=350ms`), 3-tier audio cascade (teacher blob -> Web Speech -> Web Audio gentle chime), RAM-only recorder using `MediaRecorder` + `AudioContext` RMS metering with guaranteed `URL.revokeObjectURL` cleanup and safe fallback when `navigator.mediaDevices` is unavailable.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/storageAndAudio.test.ts`
  Expected: PASS (2 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/storage src/audio tests/storageAndAudio.test.ts
git commit -m "feat: add IndexedDB store, seed classroom, and RAM-only audio engine"
```

---

### Task 4: Anti-Guessing Mastery State Machine, Daily Tech Cap & 3-Group TaRL Engine

**Files:**
- Create: `src/engines/masteryEngine.ts`, `src/engines/tarlEngine.ts`
- Test: `tests/masteryAndTarl.test.ts`

**Interfaces:**
- Consumes: `src/types/domain.ts`, `src/data/languagePacks/index.ts`
- Produces:
  - `src/engines/masteryEngine.ts`:
    - Constants: `ROTATION_PROMPT_SEC = 1200`, `SOFT_WARNING_SEC = 2700`, `HARD_LOCK_SEC = 3600`, `MASTERY_ACCURACY_MIN = 0.8`, `MIN_CONSTRUCTIVE_ITEMS = 4`, `TIER_UNLOCK_RATIO = 0.7`, `RAPID_TAP_WINDOW_MS = 600`, `SEL_MISS_THRESHOLD = 2`
    - `getDailyTechState(child: ChildProfile, isoDate: string): { secondsUsed: number; status: 'ok' | 'rotation_prompt' | 'soft_warning' | 'hard_locked'; remainingSeconds: number }`
    - `recordSkillSession(existing: SkillProgress | undefined, input: { childId: string; domain: Domain; languageCode: LanguageCode; skillId: string; tier: 0|1|2|3; correctCount: number; totalCount: number; oralAttemptRecorded: boolean; oralFallbackNoMic?: boolean; nowIso: string; demoSpacedMode: boolean }): SkillProgress`
    - `applyTeacherSpotCheck(existing: SkillProgress, decision: 'mastered' | 'retry', nowIso: string): SkillProgress`
    - `getUnlockedMaxTier(childProgress: SkillProgress[], domain: Domain, languageCode: LanguageCode, pack: LanguagePack): 0 | 1 | 2 | 3`
    - `evaluateTapBehavior(wrongTimestampsMs: number[], consecutiveMisses: number): { triggerCooldown: boolean; triggerSelReset: boolean }`
  - `src/engines/tarlEngine.ts`:
    - `classifyChildTarlGroup(opts: { childId: string; domain: Domain; languageCode: LanguageCode; progress: SkillProgress[]; assessments: AssessmentRecord[]; pack: LanguagePack }): { group: TarlGroup; source: 'pod_mastery' | 'egra_override'; masteredTierCount: number }`
    - `buildClassroomTarlGroups(opts: { children: ChildProfile[]; domain: Domain; languageCode: LanguageCode; progress: SkillProgress[]; assessments: AssessmentRecord[]; pack: LanguagePack }): Array<{ group: TarlGroup; lesson: TarlMiniLesson; children: Array<{ child: ChildProfile; source: 'pod_mastery' | 'egra_override' }> }>`

- [ ] **Step 1: Write the failing test `tests/masteryAndTarl.test.ts`**
```ts
import { describe, expect, it } from 'vitest';
import {
  applyTeacherSpotCheck,
  evaluateTapBehavior,
  getDailyTechState,
  getUnlockedMaxTier,
  recordSkillSession,
} from '../src/engines/masteryEngine';
import { classifyChildTarlGroup } from '../src/engines/tarlEngine';
import { getLanguagePack } from '../src/data/languagePacks';
import type { AssessmentRecord, ChildProfile, SkillProgress } from '../src/types/domain';

describe('mastery state machine and TaRL engine', () => {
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
    const retried = applyTeacherSpotCheck(mastered, 'retry', '2026-12-11T10:05:00Z');
    expect(retried.status).toBe('practicing');
  });

  it('enforces 20m rotation, 45m warning, 60m hard lock and midnight date rollover', () => {
    const child: ChildProfile = {
      id: 'CL1-01', displayName: 'Ada', podId: 'POD-1', badgeAnimal: 'lion', badgeColor: 'crimson',
      preferredLanguage: 'en-NG', dailyTechSeconds: { '2026-12-10': 3600 }, createdAt: '2026-12-01T00:00:00Z',
    };
    expect(getDailyTechState(child, '2026-12-10').status).toBe('hard_locked');
    expect(getDailyTechState(child, '2026-12-11').status).toBe('ok');
  });

  it('triggers anti-spam cooldown on 3 rapid taps (<600ms) and SEL breath reset on 2 consecutive misses', () => {
    expect(evaluateTapBehavior([1000, 1200, 1450], 1)).toEqual({ triggerCooldown: true, triggerSelReset: false });
    expect(evaluateTapBehavior([1000, 5000], 2)).toEqual({ triggerCooldown: false, triggerSelReset: true });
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
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/masteryAndTarl.test.ts`
  Expected: FAIL (`Cannot find module '../src/engines/masteryEngine'`).

- [ ] **Step 3: Implement `src/engines/masteryEngine.ts` and `src/engines/tarlEngine.ts`**
  Implement exact thresholds, spaced-day/Demo-Spaced-Mode logic, 70% tier unlock, and EGRA authority override (for Literacy: `letterCorrect >= 16` -> Tier 0 passed, `cwpm >= 20` -> Tier 1–2 passed, `comprehensionCorrect >= 2` -> Tier 3 passed; for Numeracy: `numberIdCorrect >= 12` -> Tier 0, `quantityCorrect >= 5` -> Tier 1, `operationsCorrect >= 7` -> Tier 2–3).

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/masteryAndTarl.test.ts`
  Expected: PASS (4 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/engines/masteryEngine.ts src/engines/tarlEngine.ts tests/masteryAndTarl.test.ts
git commit -m "feat: add anti-guessing mastery engine, daily tech cap, and 3-group TaRL classifier"
```

---

### Task 5: Bidirectional Zero-Wi-Fi QR Sync Engine & Deterministic Merger

**Files:**
- Create: `src/engines/qrSyncEngine.ts`
- Test: `tests/qrSync.test.ts`

**Interfaces:**
- Consumes: `src/types/domain.ts` (`EPOCH_DATE_ISO`, `ChildProfile`, `SkillProgress`, `AssessmentRecord`)
- Produces:
  - `src/engines/qrSyncEngine.ts`:
    - `encodePodToTeacherChunks(opts: { podId: string; children: ChildProfile[]; progress: SkillProgress[]; maxChunkBytes?: number }): string[]` (compact `somaloop:v1:p2t:<part>/<total>:<base64url>` using integer day-offsets from `2026-12-01`, default `maxChunkBytes = 900`)
    - `encodeTeacherToPodChunks(opts: { podId: string; children: ChildProfile[]; teacherDecisions: SkillProgress[]; maxChunkBytes?: number }): string[]` (`somaloop:v1:t2p:<part>/<total>:<base64url>`)
    - `decodeSyncChunks(chunks: string[]): { ok: true; direction: 'p2t' | 't2p'; podId: string; children: ChildProfile[]; progress: SkillProgress[] } | { ok: false; error: string; missingParts?: number[] }`
    - `mergeSyncState(local: { children: ChildProfile[]; progress: SkillProgress[] }, incoming: { children: ChildProfile[]; progress: SkillProgress[] }): { children: ChildProfile[]; progress: SkillProgress[]; mergedCount: number }`

- [ ] **Step 1: Write the failing test `tests/qrSync.test.ts`**
```ts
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
    id: `CL1-${String(i).padStart(2, '0')}`, displayName: `Kid${i}`, podId: 'POD-1',
    badgeAnimal: 'lion', badgeColor: 'crimson', preferredLanguage: 'en-NG',
    dailyTechSeconds: { '2026-12-10': 900 }, createdAt: '2026-12-01T00:00:00Z',
  });

  it('encodes a 10-child pod delta in compact chunks (<900 bytes each) and roundtrips cleanly', () => {
    const kids = Array.from({ length: 10 }, (_, i) => makeChild(i + 1));
    const prog: SkillProgress[] = kids.map((k) => ({
      key: `${k.id}::en-NG::lit.L0.01`, childId: k.id, languageScope: 'en-NG', skillId: 'lit.L0.01',
      domain: 'literacy', tier: 0, status: 'needs_oral_check', attempts: 5, correctAttempts: 5,
      distinctPracticeDays: ['2026-12-09', '2026-12-10'], oralAttemptRecorded: true, updatedAt: '2026-12-10T09:00:00Z',
    }));
    const chunks = encodePodToTeacherChunks({ podId: 'POD-1', children: kids, progress: prog });
    expect(chunks.length).toBeLessThanOrEqual(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(900);

    const decoded = decodeSyncChunks(chunks);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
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
      key: 'CL1-01::en-NG::lit.L0.01', childId: 'CL1-01', languageScope: 'en-NG', skillId: 'lit.L0.01',
      domain: 'literacy', tier: 0, status: 'needs_oral_check', attempts: 5, correctAttempts: 4,
      distinctPracticeDays: ['2026-12-09'], oralAttemptRecorded: true, updatedAt: '2026-12-10T08:00:00Z',
    };
    const t2pChunks = encodeTeacherToPodChunks({
      podId: 'POD-1', children: [cIncoming],
      teacherDecisions: [{ ...pLocal, status: 'practicing', distinctPracticeDays: ['2026-12-10'], teacherDecision: 'retry', teacherVerifiedAt: '2026-12-10T11:00:00Z', updatedAt: '2026-12-10T11:00:00Z' }],
    });
    const decoded = decodeSyncChunks(t2pChunks);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    const merged = mergeSyncState({ children: [cLocal], progress: [pLocal] }, { children: decoded.children, progress: decoded.progress });
    expect(merged.children[0].dailyTechSeconds).toEqual({ '2026-12-10': 1400, '2026-12-11': 600 });
    expect(merged.progress[0].status).toBe('practicing');
    expect(merged.progress[0].distinctPracticeDays).toEqual(['2026-12-09', '2026-12-10']);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/qrSync.test.ts`
  Expected: FAIL (`Cannot find module '../src/engines/qrSyncEngine'`).

- [ ] **Step 3: Implement `src/engines/qrSyncEngine.ts`**
  Use compact tuple arrays, integer day offsets from `2026-12-01`, base64url encoding, automatic slicing at `<=900` bytes with `somaloop:v1:<dir>:<part>/<total>:<slice>` framing, strict validation on decode, and monotonic merge honoring fresher `teacherVerifiedAt` (`'mastered'` or `'retry'`).

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/qrSync.test.ts`
  Expected: PASS (3 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/engines/qrSyncEngine.ts tests/qrSync.test.ts
git commit -m "feat: add bidirectional zero-Wi-Fi QR sync engine and deterministic merger"
```

---

### Task 6: EGRA/EGMA Assessment Engine & Appendix C TEA/LCOP Cost Calculator

**Files:**
- Create: `src/engines/egraEngine.ts`, `src/engines/teaEngine.ts`
- Test: `tests/egraAndTea.test.ts`

**Interfaces:**
- Consumes: `src/types/domain.ts` (`AssessmentRecord`, `LanguageCode`)
- Produces:
  - `src/engines/egraEngine.ts`:
    - `scoreEgraLiteracy(input: { letterCorrect: number; letterElapsedSec: number; wordCorrect: number; wordElapsedSec: number; comprehensionCorrect: number }): AssessmentRecord['literacy']`
    - `scoreEgmaNumeracy(input: { numberIdCorrect: number; quantityCorrect: number; operationsCorrect: number }): AssessmentRecord['numeracy']`
    - `shouldTriggerEarlyStop(itemResults: Array<boolean | null>): boolean` (true when first 5 items are all `false`)
    - `computeCohortMasteryGain(assessments: AssessmentRecord[]): { baselineLitPct: number; latestLitPct: number; litGainPp: number; baselineNumPct: number; latestNumPct: number; numGainPp: number; bothGainPp: number; sampleSize: number }`
    - `exportAssessmentsCsv(assessments: AssessmentRecord[]): string` (anonymized pseudonymous `childId` only, RFC-4180 escaped)
  - `src/engines/teaEngine.ts`:
    - `TeaInputs`, `TeaBreakdown`, `TEA_PRESETS` (`moonshot_60`, `small_rural_35`, `core_hardware_light`)
    - `calculateTeaLcop(inputs: TeaInputs): TeaBreakdown` (exact CapEx amortization, breakage reserve, fixed classroom Teacher Support `$360/class/yr` & Field Ops `$330/class/yr`, `passesMoonshot` `< 40`, `passesCore` `< 10`, `moonshotBuffer`)
    - `exportTeaCsv(inputs: TeaInputs, breakdown: TeaBreakdown): string`

- [ ] **Step 1: Write the failing test `tests/egraAndTea.test.ts`**
```ts
import { describe, expect, it } from 'vitest';
import {
  computeCohortMasteryGain,
  exportAssessmentsCsv,
  scoreEgraLiteracy,
  scoreEgmaNumeracy,
  shouldTriggerEarlyStop,
} from '../src/engines/egraEngine';
import { TEA_PRESETS, calculateTeaLcop, exportTeaCsv } from '../src/engines/teaEngine';

describe('EGRA/EGMA scoring engine and TEA/LCOP unit-cost calculator', () => {
  it('computes CLPM/CWPM safely even at 0s elapsed, triggers 5-miss early stop, and computes cohort +pp gain', () => {
    const lit = scoreEgraLiteracy({ letterCorrect: 16, letterElapsedSec: 0, wordCorrect: 10, wordElapsedSec: 25, comprehensionCorrect: 2 });
    expect(Number.isFinite(lit.clpm)).toBe(true);
    expect(lit.cwpm).toBe(24);
    expect(lit.mastered).toBe(true);
    expect(shouldTriggerEarlyStop([false, false, false, false, false])).toBe(true);
    expect(shouldTriggerEarlyStop([false, true, false, false, false])).toBe(false);

    const num = scoreEgmaNumeracy({ numberIdCorrect: 12, quantityCorrect: 5, operationsCorrect: 7 });
    expect(num.mastered).toBe(true);

    const gain = computeCohortMasteryGain([
      { id: '1', childId: 'CL1-01', languageCode: 'en-NG', snapshot: 'baseline', recordedAt: '2026-12-10T08:00:00Z', literacy: { ...lit, mastered: false }, numeracy: { ...num, mastered: false } },
      { id: '2', childId: 'CL1-01', languageCode: 'en-NG', snapshot: 'endline', recordedAt: '2027-01-15T08:00:00Z', literacy: lit, numeracy: num },
    ]);
    expect(gain.litGainPp).toBe(100);
    expect(gain.bothGainPp).toBe(100);
    expect(exportAssessmentsCsv([]).startsWith('child_id,language,snapshot')).toBe(true);
  });

  it('produces exact $18.43/child/yr default Moonshot LCOP, scales fixed classroom OpEx honestly at 35 kids, guards 0 students, and passes Core preset <$10', () => {
    const def = calculateTeaLcop(TEA_PRESETS.moonshot_60.inputs);
    expect(def.totalCapEx).toBe(860);
    expect(def.capExPerChildYear).toBeCloseTo(4.78, 2);
    expect(def.breakagePerChildYear).toBeCloseTo(2.15, 2);
    expect(def.teacherSupportPerChildYear).toBeCloseTo(6.0, 2);
    expect(def.fieldOpsPerChildYear).toBeCloseTo(5.5, 2);
    expect(def.totalLcopPerChildYear).toBeCloseTo(18.43, 2);
    expect(def.passesMoonshot).toBe(true);
    expect(def.passesCore).toBe(false);

    const small = calculateTeaLcop(TEA_PRESETS.small_rural_35.inputs);
    expect(small.teacherSupportPerChildYear).toBeGreaterThan(def.teacherSupportPerChildYear);
    expect(small.passesMoonshot).toBe(true);

    const core = calculateTeaLcop(TEA_PRESETS.core_hardware_light.inputs);
    expect(core.totalLcopPerChildYear).toBeLessThan(10);
    expect(core.passesCore).toBe(true);

    const zeroGuard = calculateTeaLcop({ ...TEA_PRESETS.moonshot_60.inputs, studentsPerClass: 0, amortizationYears: 0 });
    expect(Number.isFinite(zeroGuard.totalLcopPerChildYear)).toBe(true);
    expect(exportTeaCsv(TEA_PRESETS.moonshot_60.inputs, def)).toContain('18.43');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/egraAndTea.test.ts`
  Expected: FAIL (`Cannot find module '../src/engines/egraEngine'`).

- [ ] **Step 3: Implement `src/engines/egraEngine.ts` and `src/engines/teaEngine.ts`**
  Pin exact formulas and defaults (`studentsPerClass = 60`, `sharedTablets = 8`, `tabletUnitCost = 65`, `teacherDeviceCost = 80`, `solarLockboxCost = 120`, `headsetsCount = 8`, `headsetUnitCost = 10`, `printedKitCost = 60`, `amortizationYears = 3`, `breakageRatePct = 15`, `teacherSupportClassYear = 360`, `fieldOpsClassYear = 330`). Clamp `studentsPerClass >= 1` and `amortizationYears >= 1`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/egraAndTea.test.ts`
  Expected: PASS (2 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/engines/egraEngine.ts src/engines/teaEngine.ts tests/egraAndTea.test.ts
git commit -m "feat: add EGRA/EGMA scoring engine and Appendix C TEA/LCOP calculator"
```

---

### Task 7: Child Learning Pod UI (Badge Login, Constructive Literacy & CRA Math, RAM Oral Echo, SEL Breath)

**Files:**
- Create: `src/components/child/ChildPodLogin.tsx`, `src/components/child/ChildSessionView.tsx`, `src/components/child/LiteracyActivity.tsx`, `src/components/child/NumeracyActivity.tsx`, `src/components/child/OralEchoBar.tsx`, `src/components/child/SelBreathOverlay.tsx`
- Test: `tests/childPodUi.test.tsx`

**Interfaces:**
- Consumes: `src/types/domain.ts`, `src/data/languagePacks/index.ts`, `src/storage/db.ts`, `src/audio/audioEngine.ts`, `src/engines/masteryEngine.ts`
- Produces:
  - `ChildPodLogin`: props `{ childrenList: ChildProfile[]; activePodId: string; activeLanguage: LanguageCode; todayIso: string; onSelectChild: (child: ChildProfile) => void; onChangePod: (podId: string) => void; onChangeLanguage: (lang: LanguageCode) => void; onRequestTeacherMode: () => void }` (1-tap grid for $\le$12 kids, 2-step Color -> Animal picker for >12 kids; shows locked pill at 60 min)
  - `ChildSessionView`: props `{ child: ChildProfile; languageCode: LanguageCode; progress: SkillProgress[]; demoSpacedMode: boolean; store: SomaLoopStore; todayIso: string; onProgressUpdated: (updated: SkillProgress) => void; onSecondsTick: (childId: string, addSeconds: number) => void; onExitChild: () => void }`

- [ ] **Step 1: Write the failing test `tests/childPodUi.test.tsx`**
```tsx
import 'fake-indexeddb/auto';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChildPodLogin } from '../src/components/child/ChildPodLogin';
import { ChildSessionView } from '../src/components/child/ChildSessionView';
import { createSomaLoopStore } from '../src/storage/db';
import type { ChildProfile } from '../src/types/domain';

const makeKid = (i: number, seconds = 0): ChildProfile => ({
  id: `CL1-${i}`, displayName: `Kid${i}`, podId: 'POD-1',
  badgeAnimal: ['lion', 'turtle', 'elephant', 'sunbird', 'goat'][i % 5],
  badgeColor: ['crimson', 'cobalt', 'ochre', 'emerald', 'plum'][Math.floor(i / 5) % 5],
  preferredLanguage: 'en-NG', dailyTechSeconds: { '2026-12-10': seconds }, createdAt: '2026-12-01T00:00:00Z',
});

describe('Child Learning Pod UI', () => {
  it('uses 1-tap grid for <=12 kids, 2-step Color->Animal picker for >12 kids, and blocks 60-min locked kids', () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <ChildPodLogin childrenList={[makeKid(0, 0), makeKid(1, 3600)]} activePodId="POD-1" activeLanguage="en-NG" todayIso="2026-12-10" onSelectChild={onSelect} onChangePod={vi.fn()} onChangeLanguage={vi.fn()} onRequestTeacherMode={vi.fn()} />
    );
    fireEvent.click(screen.getByRole('button', { name: /Kid1/i }));
    expect(onSelect).not.toHaveBeenCalled(); // 60-min locked!

    fireEvent.click(screen.getByRole('button', { name: /Kid0/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);

    const fifteenKids = Array.from({ length: 15 }, (_, i) => makeKid(i));
    rerender(
      <ChildPodLogin childrenList={fifteenKids} activePodId="ALL" activeLanguage="en-NG" todayIso="2026-12-10" onSelectChild={onSelect} onChangePod={vi.fn()} onChangeLanguage={vi.fn()} onRequestTeacherMode={vi.fn()} />
    );
    expect(screen.getByText(/Tap your color/i)).toBeInTheDocument();
  });

  it('triggers 15s SEL Calm-Breath overlay after 2 consecutive wrong answers and supports no-mic oral fallback', async () => {
    const store = await createSomaLoopStore(`child-ui-${Date.now()}`);
    render(
      <ChildSessionView child={makeKid(0)} languageCode="en-NG" progress={[]} demoSpacedMode={true} store={store} todayIso="2026-12-10" onProgressUpdated={vi.fn()} onSecondsTick={vi.fn()} onExitChild={vi.fn()} />
    );
    const wrongButtons = screen.getAllByTestId('choice-wrong');
    fireEvent.click(wrongButtons[0]);
    fireEvent.click(wrongButtons[0]);
    expect(screen.getByTestId('sel-breath-overlay')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ready to try again/i }));
    expect(screen.getByTestId('oral-fallback-btn')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/childPodUi.test.tsx`
  Expected: FAIL (`Cannot find module '../src/components/child/ChildPodLogin'`).

- [ ] **Step 3: Implement the 6 Child Pod components**
  - `ChildPodLogin.tsx`: daylight high-contrast 56×56px+ badge cards, auto audio welcome prompt, 2-step Color -> Animal picker when `filteredChildren.length > 12`, locked badge indicator at `>=3600s`.
  - `LiteracyActivity.tsx`: supports all 4 tiers (`audio_to_grapheme` with zero target text giveaway, `syllable_build` ordered tile assembly, `word_build`, `micro_story` 3-sentence reader + picture comprehension), `data-testid="choice-wrong"` / `"choice-correct"` hooks for reliable tests.
  - `NumeracyActivity.tsx`: supports all 4 CRA tiers (Subitizing dot flash, interactive tap-to-basket bean counter, visual quantity comparison bowls, interactive 10-frame number bonds, visual add/sub manipulatives + market story).
  - `OralEchoBar.tsx`: RAM-only hold-to-record + VAD check + `"Hear Myself"` playback + explicit `"I Said It Aloud (No-Mic Mode)"` fallback button (`data-testid="oral-fallback-btn"`) whenever mic is unavailable/denied.
  - `SelBreathOverlay.tsx`: pulsing sun inhale/exhale animation + gentle 20-minute rotation celebration banner (`>=1200s`).
  - `ChildSessionView.tsx`: Literacy/Numeracy tab switcher, non-blocking skill picker respecting `getUnlockedMaxTier`, session timer enforcing 20m prompt / 45m warning / 60m hard lock.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/childPodUi.test.tsx`
  Expected: PASS (2 tests passing).

- [ ] **Step 5: Commit**
```bash
git add src/components/child tests/childPodUi.test.tsx
git commit -m "feat: add Child Learning Pod UI with badge login, phonics/CRA math, RAM oral echo, and SEL reset"
```

---

### Task 8: Teacher TaRL Copilot, Live 15-Sec Spot-Check Queue, Bidirectional QR Sync & Roster Manager

**Files:**
- Create: `src/components/teacher/TeacherShell.tsx`, `src/components/teacher/TarlDashboard.tsx`, `src/components/teacher/SpotCheckQueue.tsx`, `src/components/teacher/QrSyncPanel.tsx`, `src/components/teacher/RosterManager.tsx`
- Test: `tests/teacherCopilotUi.test.tsx`

**Interfaces:**
- Consumes: `src/types/domain.ts`, `src/data/languagePacks/index.ts`, `src/storage/db.ts`, `src/storage/seed.ts`, `src/engines/masteryEngine.ts`, `src/engines/tarlEngine.ts`, `src/engines/qrSyncEngine.ts`
- Produces:
  - `TeacherShell`: PIN gate (verifies `settings.teacherPin`, shows customizable PIN reminder if still `'1234'`), tab bar (`TaRL`, `Spot-Check`, `QR Sync`, `EGRA/EGMA`, `Voice Studio`, `Roster`, `TEA Judge Hub`, `Print Kit`), accepts optional `onSaveAssessment?: (record: AssessmentRecord) => void` plus render slots for Task 9 tabs cleanly so Task 8 is independently testable.
  - `TarlDashboard`, `SpotCheckQueue`, `QrSyncPanel`, `RosterManager`.

- [ ] **Step 1: Write the failing test `tests/teacherCopilotUi.test.tsx`**
```tsx
import 'fake-indexeddb/auto';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TeacherShell } from '../src/components/teacher/TeacherShell';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import { createSomaLoopStore } from '../src/storage/db';
import { encodePodToTeacherChunks } from '../src/engines/qrSyncEngine';

describe('Teacher TaRL Copilot UI', () => {
  it('enforces Teacher PIN, lets teacher verify a 15s Spot-Check, and merges pasted Pod QR sync tokens', async () => {
    const store = await createSomaLoopStore(`teacher-ui-${Date.now()}`);
    const seed = buildSampleNigerianClassroom('2026-12-10');
    const onProgressChange = vi.fn();
    const onSyncMerged = vi.fn();

    render(
      <TeacherShell
        childrenList={seed.children}
        progress={seed.progress}
        assessments={seed.assessments}
        activeLanguage="en-NG"
        activePodId="POD-1"
        settings={{ teacherPin: '1234', pinCustomized: false, demoSpacedMode: false, activeLanguage: 'en-NG', activePodId: 'POD-1' }}
        store={store}
        onLanguageChange={vi.fn()}
        onPodChange={vi.fn()}
        onSettingsChange={vi.fn()}
        onChildrenChange={vi.fn()}
        onProgressChange={onProgressChange}
        onSyncMerged={onSyncMerged}
        onLoadSeedClassroom={vi.fn()}
        onClearClassroom={vi.fn()}
        onSwitchToChildPod={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/Teacher PIN/i), { target: { value: '9999' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));
    expect(screen.getByText(/Incorrect PIN/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Teacher PIN/i), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock/i }));
    expect(screen.getByText(/Level 0/i)).toBeInTheDocument();

    // Spot-check verification
    fireEvent.click(screen.getByRole('tab', { name: /Spot-Check/i }));
    const approveBtn = screen.getAllByRole('button', { name: /Mastered/i })[0];
    fireEvent.click(approveBtn);
    expect(onProgressChange).toHaveBeenCalled();

    // Bidirectional QR paste fallback
    fireEvent.click(screen.getByRole('tab', { name: /QR Sync/i }));
    const chunks = encodePodToTeacherChunks({ podId: 'POD-1', children: seed.children.slice(0, 2), progress: seed.progress.slice(0, 2) });
    fireEvent.change(screen.getByLabelText(/Paste Sync Token/i), { target: { value: chunks.join('\n') } });
    fireEvent.click(screen.getByRole('button', { name: /Import Sync Packet/i }));
    expect(onSyncMerged).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/teacherCopilotUi.test.tsx`
  Expected: FAIL (`Cannot find module '../src/components/teacher/TeacherShell'`).

- [ ] **Step 3: Implement `TeacherShell.tsx`, `TarlDashboard.tsx`, `SpotCheckQueue.tsx`, `QrSyncPanel.tsx`, and `RosterManager.tsx`**
  - `TarlDashboard`: Literacy/Numeracy toggle, 3-group circles showing student badges + source tag (`Pod` vs `EGRA`), expandable 5-minute scripted mini-lessons in active language.
  - `SpotCheckQueue`: lists all `needs_oral_check` skills with child badge, exact live prompt to ask the child aloud, 1-tap `✓ Mastered` and `↺ Practice More`.
  - `QrSyncPanel`: renders scannable `qrcode` canvas for `pod_to_teacher` AND `teacher_to_pod` chunks, camera scan via `jsqr` with safe fallback if camera denied, Paste Token textarea, and `.json` file import/export.
  - `RosterManager`: add/edit/delete child with auto-assigned unused animal+color badge & pod, change Teacher PIN, toggle `Demo Spaced Mode`, and 1-click `"Load Sample 12-Child Nigerian Classroom"` / `"Start Empty Class"`.

- [ ] **Step 4: Run test to verify it passes**
  Run: `npx vitest run tests/teacherCopilotUi.test.tsx`
  Expected: PASS (1 test passing).

- [ ] **Step 5: Commit**
```bash
git add src/components/teacher/TeacherShell.tsx src/components/teacher/TarlDashboard.tsx src/components/teacher/SpotCheckQueue.tsx src/components/teacher/QrSyncPanel.tsx src/components/teacher/RosterManager.tsx tests/teacherCopilotUi.test.tsx
git commit -m "feat: add Teacher TaRL Copilot, 15s Spot-Check Queue, bidirectional QR Sync, and Roster Manager"
```

---

### Task 9: 1-Min EGRA/EGMA Assessor, Print Stimulus Kit, Teacher Voice Pack Studio, TEA Simulator & Root App Shell

**Files:**
- Create: `src/components/teacher/EgraAssessor.tsx`, `src/components/teacher/PrintKitView.tsx`, `src/components/teacher/VoicePackStudio.tsx`, `src/components/judge/TeaSimulator.tsx`
- Create: `src/App.tsx`, `src/main.tsx`
- Modify: `src/components/teacher/TeacherShell.tsx` (wire in the 4 new tabs cleanly)
- Test: `tests/assessorVoiceTeaUi.test.tsx`

**Interfaces:**
- Consumes: `src/engines/egraEngine.ts`, `src/engines/teaEngine.ts`, `src/storage/db.ts`, `src/audio/audioEngine.ts`, `src/components/child/*`, `src/components/teacher/*`
- Produces: Complete runnable PWA mounted in `src/main.tsx` with Workbox Service Worker registration and offline badge.

- [ ] **Step 1: Write the failing test `tests/assessorVoiceTeaUi.test.tsx`**
```tsx
import 'fake-indexeddb/auto';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EgraAssessor } from '../src/components/teacher/EgraAssessor';
import { TeaSimulator } from '../src/components/judge/TeaSimulator';
import { VoicePackStudio } from '../src/components/teacher/VoicePackStudio';
import { buildSampleNigerianClassroom } from '../src/storage/seed';
import { createSomaLoopStore } from '../src/storage/db';

describe('EGRA Assessor, Voice Pack Studio, and TEA/LCOP Simulator UI', () => {
  it('shows 5-consecutive-miss early-stop warning in EGRA Assessor and displays cohort +pp gain', () => {
    const seed = buildSampleNigerianClassroom('2026-12-10');
    render(<EgraAssessor childrenList={seed.children} assessments={seed.assessments} activeLanguage="en-NG" onSaveAssessment={vi.fn()} />);
    expect(screen.getByText(/Moonshot Target/i)).toBeInTheDocument();
    const letterButtons = screen.getAllByTestId(/^egra-letter-/);
    for (let i = 0; i < 5; i++) fireEvent.click(letterButtons[i]); // mark first 5 missed
    expect(screen.getByText(/Early-Stop Rule/i)).toBeInTheDocument();
  });

  it('displays $18.43/yr default Moonshot PASS and switches to <$10 Core Hardware-Light preset', () => {
    render(<TeaSimulator />);
    expect(screen.getByText(/\$18\.43/)).toBeInTheDocument();
    expect(screen.getByText(/Moonshot.*PASS/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Core Hardware-Light/i }));
    expect(screen.getByText(/Core.*PASS/i)).toBeInTheDocument();
  });

  it('renders unrecorded Teacher Voice badges and supports offline Voice Pack JSON import', async () => {
    const store = await createSomaLoopStore(`voice-ui-${Date.now()}`);
    render(<VoicePackStudio activeLanguage="yo-NG" store={store} />);
    expect(screen.getAllByText(/Record Teacher Voice/i).length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/assessorVoiceTeaUi.test.tsx`
  Expected: FAIL (`Cannot find module '../src/components/teacher/EgraAssessor'`).

- [ ] **Step 3: Implement `EgraAssessor.tsx`, `PrintKitView.tsx`, `VoicePackStudio.tsx`, `TeaSimulator.tsx`, `src/App.tsx`, `src/main.tsx`, and wire into `TeacherShell.tsx`**
  - `EgraAssessor`: 60s countdown per timed sub-task, tap-to-mark-missed grids for all 20 letters / 10 words / 3 comprehension / 15 numbers / 6 pairs / 10 ops, 5-consecutive-miss early-stop banner, `"Child Stimulus View"` screen flip toggle, Cohort `+X pp` summary card, and anonymized CSV export button.
  - `PrintKitView`: clean print-ready (`window.print()`) 1-page Child Stimulus Sheet for the active language + printable cut-out Picture-Badge sheet.
  - `VoicePackStudio`: lists all prompts for active language (`single` 4s / `sentence` 5s×3 slots), `"🎙 Record Teacher Voice"` badge for unrecorded items, live mic record/replay/save to `teacherVoiceBlobs`, and 1-click JSON Voice Pack export/import.
  - `TeaSimulator`: interactive range sliders for every Appendix C parameter, 3 one-click presets (`Moonshot 60`, `Small Rural 35`, `Core Hardware-Light`), live `$18.43/child/yr ✅ PASS` card, itemized CapEx/OpEx table, and Appendix C CSV export.
  - `App.tsx`: loads persisted IndexedDB state on boot, defaults cleanly to Child Pod (or offers 1-click "Load Sample 12-Child Nigerian Classroom" welcome banner when empty), exposes offline status indicator (`navigator.onLine`), and connects all 4 modules seamlessly.

- [ ] **Step 4: Run full unit + UI test suite and production build**
  Run: `npx vitest run && npm run build`
  Expected: PASS (all test files pass, Vite + PWA build exits 0, `dist/sw.js` generated, main JS gzip `< 350 KB`).

- [ ] **Step 5: Commit**
```bash
git add src/components/teacher src/components/judge src/App.tsx src/main.tsx tests/assessorVoiceTeaUi.test.tsx
git commit -m "feat: add EGRA/EGMA Assessor, Print Kit, Voice Pack Studio, TEA Simulator, and root App"
```

---

### Task 10: Complete Zero-Placeholder XPRIZE Submission Pack, Packaging Guide & Final Verification

**Files:**
- Create: `docs/submission/product-and-deployment-spec.md`, `docs/submission/tea-cost-model-and-scaling.md`, `docs/submission/child-safeguarding-policy.md`, `docs/submission/data-protection-policy.md`, `docs/submission/january-pilot-protocol.md`, `docs/capacitor-android-packaging.md`, `README.md`
- Test: `tests/submissionDocs.test.ts`

**Interfaces:**
- Consumes: `docs/xprize-research-dossier.md`, `docs/superpowers/specs/2026-12-10-somaloop-classroom-os-design.md`, `src/engines/teaEngine.ts`
- Produces: 6 zero-placeholder submission/packaging documents for **Team SomaLoop (Nigeria HQ)** + root `README.md` + automated doc-integrity test.

- [ ] **Step 1: Write the failing test `tests/submissionDocs.test.ts`**
```ts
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
      expect(body, `${rel} contains placeholder`).not.toMatch(/\b(TODO|TBD|FIXME)\b|<fill in>/i);
    }
    const teaDoc = readFileSync(resolve(process.cwd(), 'docs/submission/tea-cost-model-and-scaling.md'), 'utf8');
    expect(teaDoc).toContain('$18.43');
    const privacyDoc = readFileSync(resolve(process.cwd(), 'docs/submission/data-protection-policy.md'), 'utf8');
    expect(privacyDoc).toMatch(/RAM-only|transient RAM/i);
    expect(privacyDoc).toContain('Team SomaLoop');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run tests/submissionDocs.test.ts`
  Expected: FAIL (`missing docs/submission/product-and-deployment-spec.md`).

- [ ] **Step 3: Write all 6 zero-placeholder documents + `README.md`**
  - `product-and-deployment-spec.md`: Framework 2 deliverable mapped point-by-point to all 7 XPRIZE judging pillars, Foundational Skills Framework (Literacy, Numeracy, SEL, EF), anti-guessing mastery, bidirectional QR sync, and 5-language modular architecture.
  - `tea-cost-model-and-scaling.md`: Framework 1 deliverable with exact Appendix C table (`$18.43/child/yr`), fixed-vs-variable sensitivity analysis (60 kids vs 35 kids vs 30% breakage vs 2-yr amortization), and 10-school -> 1,000-school scaling plan.
  - `child-safeguarding-policy.md`: Team SomaLoop Safeguarding Policy (Nigeria HQ, Child Rights Act + Rwanda/Kenya governance, Designated Safeguarding Officer role, solar lockbox electrical/physical safety, background checks, incident escalation, pre-upload POP confirmation checklist).
  - `data-protection-policy.md`: Offline-only zero-cloud architecture, pseudonymous IDs (`CL1-04`), RAM-only child voice self-echo (zero child audio written to IndexedDB), PIN-locked Teacher Copilot, Nigeria NDPA + guardian consent workflow.
  - `january-pilot-protocol.md`: 2-week Nigerian Grade 1 classroom co-design playbook (Dec 24 first-visit assignment, Voice Studio recording checklist, 10-child pre/post EGRA/EGMA administration, silent observation friction log template).
  - `docs/capacitor-android-packaging.md`: Semifinals Capacitor Android `.apk` packaging guide (`@capacitor/filesystem`, `@capacitor/share`, Android `RECORD_AUDIO`/`CAMERA` permissions, USB/SD sideloading).
  - `README.md`: Quickstart, `npm test`, `npm run build`, Android Chrome PWA offline installation guide, and 3-minute XPRIZE judge demo walkthrough.

- [ ] **Step 4: Run full verification suite (`vitest` + `tsc` + `vite build` + bundle size check)**
  Run: `npx vitest run && npx tsc --noEmit && npm run build`
  Expected: PASS (100% tests pass, 0 TS errors, clean PWA build with `< 350 KB` gzipped main JS bundle).

- [ ] **Step 5: Commit**
```bash
git add docs/submission docs/capacitor-android-packaging.md README.md tests/submissionDocs.test.ts
git commit -m "docs: add zero-placeholder XPRIZE submission pack, packaging guide, and README"
```
