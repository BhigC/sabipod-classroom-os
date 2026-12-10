# SomaLoop Classroom OS — Product & Deployment Specifications (Framework 2)

**Submission Track:** XPRIZE Accelerate Learning — Last Mile Moonshot (Sub-Saharan Africa)  
**Team:** Team SomaLoop (Headquarters: Nigeria, Sub-Saharan Africa — \$0 Fee-Waiver Eligible)  
**Role Contacts (Confirm on `pop.xprize.org`):** Team Lead · Designated Safeguarding Officer · Data Protection Officer  
**Document Version:** 1.0 (December 10, 2026)  
**Target Learners:** Grade 1 (ages 6–7) in public and community primary schools across Nigeria, Rwanda, and Kenya  
**Primary Runtime:** Offline-first Android Chrome PWA (`dist/`, Workbox Service Worker + IndexedDB `somaloop_db_v1`)  

---

## 1. Executive Summary & Classroom Problem

Across Sub-Saharan Africa, Grade 1 teachers routinely instruct 50 to 80 children aged 6 and 7 inside a single room with erratic or zero grid electricity, no school Wi-Fi, and insufficient printed readers. Chorus-chanting at the chalkboard masks early skill gaps: children who miss letter-sound correspondence or counting in Term 1 remain behind for years while whole-class pacing moves on.

Existing single-modality interventions fail at two predictable points:
- **Pure offline tablet apps** plateau when learners guess through 2-choice quizzes, hit multi-day blackouts on central charging carts, or spend hours tapping screens disconnected from what the teacher teaches the rest of the day.
- **Paper-only Teaching at the Right Level (TaRL)** delivers strong gains (+0.40 to +0.85 SD in Zambia and northern Nigeria RCTs), yet stalls at scale when a single teacher cannot diagnose 60 children weekly or run three differentiated lessons without costly in-person coaching workshops.

**SomaLoop Classroom OS** closes that loop inside the XPRIZE Moonshot ceiling of **$\le$1 hour/day of student screen time** and **\$18.43/child/year** (strictly under the \$40.00 Moonshot cap):

1. **20-Minute Anti-Guessing Child Pods:** Eight shared \$65 7-inch Android Go tablets (`POD-1` through `POD-8`, 8–10 learners each) run offline constructive Literacy, Concrete-Representational-Abstract (CRA) Numeracy, and micro-SEL tasks with zero reading required at login.
2. **2-Second Zero-Wi-Fi Bidirectional QR Sync (`somaloop:v1`):** At the end of a pod rotation, the teacher's smartphone scans a single sub-900-byte QR code off each tablet (`pod_to_teacher`) and beams updated mastery verifications back (`teacher_to_pod`)—no router, SIM data, or cloud server involved.
3. **PIN-Locked Teacher TaRL Copilot:** Automatically sorts all 60 learners into three skill-matched TaRL circles for Literacy and Numeracy, surfaces a prioritized 15-second live oral Spot-Check Queue, and opens 5-minute scripted mother-tongue lessons for the remaining 4 hours of daily instruction.
4. **1-Minute Oral EGRA/EGMA Assessor & Teacher Voice Studio:** Provides standardized timed fluency checks (`CLPM`, `CWPM`, 5-consecutive-miss early stop), printable stimulus sheets, and a 10-minute offline audio recorder so local teachers record authentic regional phonemes and stories in their own voices.

---

## 2. Point-by-Point Alignment with the 7 XPRIZE Judging Criteria

| XPRIZE Judging Criterion | SomaLoop Design Mechanism & Verifiable Evidence |
| :--- | :--- |
| **1. Community-Specific / Child-Ecosystem Centered** | Co-designed for overcrowded SSA classrooms (`50–80` learners). Ships 5 regional starter language packs (`en-NG`, `yo-NG`, `ha-NG`, `rw-RW`, `sw-KE`) with culturally familiar contexts (market word problems, local learner names). **Teacher Voice Pack Studio** allows any local teacher to record authentic dialect phoneme and story clips in 10 minutes offline and share them across pod tablets as a single `.json` bundle (`somaloop-voicepack:v1`). |
| **2. Personalized / Learner-Centered** | Tracks mastery individually per `(childId, languageScope, skillId)` across 32 skills (16 language-scoped Literacy + 16 universal Numeracy). Uses non-blocking progression: learners waiting on teacher verification continue parallel Tier $N$ drills, and Tier $N+1$ unlocks automatically once $\ge$70% of Tier $N$ skills reach `mastered`. Teacher TaRL groups update dynamically from synced pod mastery and override cleanly whenever formal oral EGRA/EGMA scores indicate a learner needs review. |
| **3. Resilient** | Runs 100% offline after initial PWA precache (`vite-plugin-pwa` Workbox `dist/sw.js`) inside IndexedDB (`somaloop_db_v1`). Three-tier audio fallback (`teacher_blob` -> OS Web Speech -> gentle Web Audio chime + phoneme mouth/visual cue) prevents crashes on silent or low-voice tablets without giving away answers. Hardware-independent fallbacks include **No-Mic Mode** (`"I Said It Aloud"`) for 80 dB tin-roof rooms and copy/paste token + `.json` file exchange when a tablet camera is damaged or lighting is dim. |
| **4. District-Scale Deployment** | Supports up to **80 learners per class** via 8 pod-pinned tablets and 80 unique colorblind-safe badges (`16` animals × `5` hues with distinct border patterns: stripes, dots, solid, checks, waves). Requires zero typing or reading at child login (`1-tap` pod grid for $\le$12 children; `2-step Color -> Animal` picker when >12). Daily timers display a gentle rotation banner at **20 min** (`1,200s`), a soft badge at **45 min** (`2,700s`), and an automatic hard lock at **60 min** (`3,600s`). |
| **5. Effective** | Combines spaced retrieval, constructive production tasks, and live adult verification to eliminate tap-spam false mastery. Promotion to `needs_oral_check` requires $\ge$80% accuracy on $\ge$4 constructive items across **$\ge$2 distinct ISO calendar days** plus an oral speech attempt ($\ge$350ms RAM-only RMS Voice Activity Detection or explicit No-Mic self-check). Final `mastered` certification requires live 15-second Teacher Spot-Check or EGRA/EGMA pass. Built-in baseline/midline/endline assessor tracks `+X pp` mastery against the **$\ge$50pp Moonshot bar**. |
| **6. Sustainably Scalable** | Zero recurring SaaS, cloud LLM, or per-seat licensing fees. Static client-side architecture (`dist/` < 350 KB gzipped main bundle) deploys via Android Chrome PWA ("Add to Home Screen") in Phase 1 and Capacitor `.apk` sideloading in Phase 2. Automated 5-minute scripted TaRL circles replace costly external residential teacher workshops, allowing government supervisors to adopt SomaLoop within existing termly budgets. |
| **7. Equitable Cost** | Verified in `src/engines/teaEngine.ts` at **\$18.43 / child / year** under default Moonshot assumptions (60 kids, 8 tablets, 3-year life, 15% annual breakage, \$360/yr teacher support, \$330/yr field ops)—leaving a **\$21.57/child/year safety buffer** under XPRIZE's \$40 ceiling. Also includes a **Core Hardware-Light** configuration (**\$6.91 / child / year**, strictly under the \$10 Core cap) using one teacher smartphone and laminated print kits. |

---

## 3. Alignment with the XPRIZE Foundational Skills Framework

### 3.1 Literacy Pillar (Formally Measured — EGRA-Aligned)
Literacy progress is scoped per language (`en-NG`, `yo-NG`, `ha-NG`, `rw-RW`, `sw-KE`). Every pack ships 16 progressive skills (`lit.L0.01` through `lit.L3.04`) using constructive input formats only:

| Tier | Task Type (`schema.ts`) | Pedagogical Focus | Anti-Guessing Guardrail |
| :--- | :--- | :--- | :--- |
| **Tier 0** (`L0.01–L0.04`) | `audio_to_grapheme` | Phonemic awareness & letter-sound mapping (4–5 choices) | Target letter/sound is never printed verbatim in `visualPromptLabel` or `phonemeCue`; schema validator fails build on leaks. |
| **Tier 1** (`L1.01–L1.04`) | `syllable_build` | Ordered CV/VC syllable assembly from tile bank (`>= 5` tiles) | Requires ordered multi-tile construction with at least one distractor tile. |
| **Tier 2** (`L2.01–L2.04`) | `word_build` | Decodable familiar word building with picture cue (`>= 4` tiles) | Must build full target word sequentially rather than picking a pre-spelled card. |
| **Tier 3** (`L3.01–L3.04`) | `micro_story` | 3-sentence decodable story + oral comprehension (`>= 3` picture choices) | Sentence-by-sentence teacher audio playback + picture comprehension verification. |

**Formal 1-Minute EGRA Mastery Gate (`src/engines/egraEngine.ts`):**  
- **Letter Sounds (`CLPM`):** 20 letters timed at 60s (`round(letterCorrect * 60 / max(elapsedSec, 1))`), mastery requires $\ge$16/20 (80%).
- **Familiar Words (`CWPM`):** 10 decodable words timed at 60s, mastery requires **$\ge$20 CWPM**.
- **Listening/Reading Comprehension:** 3 story questions, mastery requires **$\ge$2/3** correct.
- Includes automated **5-consecutive-miss early-stop detection** (`shouldTriggerEarlyStop`) matching standard EGRA administration rules.

### 3.2 Numeracy Pillar (Formally Measured — EGMA-Aligned CRA)
Numeracy skills share the `'universal'` scope so quantitative mastery transfers across mother-tongue and English transitions (`num.L0.01` through `num.L3.04`):

| Tier | Task Type (`schema.ts`) | CRA Representation | Anti-Guessing Guardrail |
| :--- | :--- | :--- | :--- |
| **Tier 0** (`L0.01–L0.04`) | `subitize_or_count` | Visual dot flash (subitizing) & tap-to-basket bean counting (1–10) | Four distinct numeric options; learners actively add counters in basket mode. |
| **Tier 1** (`L1.01–L1.04`) | `quantity_compare` | Two side-by-side bowls of concrete counters (`1–20`) | Requires discrimination across `left`, `right`, or `equal` bowls rather than numeral guessing. |
| **Tier 2** (`L2.01–L2.04`) | `ten_frame_bond` | Interactive 5-frame and 10-frame grid completion | Child taps empty cells to build exact missing number bond to 5 or 10. |
| **Tier 3** (`L3.01–L3.04`) | `visual_operation` | Addition & subtraction within 20 + 3-sentence market story problems | Concrete manipulatives rendered below story lines + 4 distinct integer choices. |

**Formal EGMA Mastery Gate:** Number identification $\ge$12/15 (80%), quantity discrimination $\ge$5/6, and operations within 20 $\ge$7/10.

### 3.3 Socio-Emotional Learning (SEL — Force Multiplier)
- **Zero Shame Loops:** Incorrect taps display a calm neutral message (*"Listen again and try another choice"*), never harsh buzzers or red X overlays.
- **15-Second Calm Sun Breath (`SelBreathOverlay.tsx`):** Two consecutive errors automatically open a pulsing-sun breathing reset (`Breathe in slowly...` 3s / `Breathe out softly...` 3s) paired with a gentle sine chime and a concrete scaffolded hint specific to the active item.
- **Peer Sharing Norms:** At 20 minutes (`1,200s`), `RotationCelebrationBanner` celebrates completion (*"Great work! Pass tablet to your friend"*) to build turn-taking in shared-device classrooms.

### 3.4 Executive Function (EF — Force Multiplier)
- **Working Memory:** Learners hold spoken phonemes, 3-sentence stories, and multi-step market problems in mind while assembling ordered syllable/word tiles or recording oral self-echoes.
- **Inhibitory Control:** Rapid random tapping (3 wrong taps within `600ms`, evaluated by `evaluateTapBehavior`) triggers a gentle 1.5-second visual pause (`"Pause a moment — listen carefully before tapping"`) so impulsive guessing never pays off.
- **Cognitive Flexibility:** Switching between concrete manipulatives, symbolic equations, and cross-domain Literacy/Numeracy tabs builds adaptive attention control.

---

## 4. Classroom Operational Workflow & Closed-Loop Architecture

```text
[1. CHILD POD (8x $65 Android Go Tablets)]
    3-sec picture-badge login (Pod-pinned 8-10 kids/tablet)
    -> 20-min Constructive Practice + RAM-only Oral Echo + 15s SEL Breath
    -> "somaloop:v1:p2t" QR code (1 frame <= 900 bytes)
                    |
                    v  (2-sec camera scan or paste/.json fallback)
[2. TEACHER TARL COPILOT (Teacher Smartphone)]
    -> Prioritized 15-sec Live Oral Spot-Check Queue ("Mastered" / "Practice More")
    -> Auto-grouped 3-Level TaRL Rosters (Literacy + Numeracy)
    -> 5-min Scripted Daily Lesson per group (4 hours/day classroom impact)
    -> 1-Min EGRA/EGMA Assessor + Printable Stimulus & Cut-Out Badge Kit
                    |
                    v  (teacher decisions beamed back via "somaloop:v1:t2p" QR)
[3. POD TABLET UPDATED]
    -> Verified skills unlock Tier N+1 (>=70% rule); retry items reopen cleanly.
```

### 4.1 Bidirectional Zero-Wi-Fi Sync (`src/engines/qrSyncEngine.ts`)
- **Compact Wire Tuple:** Encodes `EPOCH_DATE_ISO` (`2026-12-01`) day offsets, pod/animal/color integer indices, daily tech seconds, attempt counts, oral flags, and teacher verification timestamps into base64url frames prefixed `somaloop:v1:<p2t|t2p>:<part>/<total>:<payload>`.
- **Single-Frame Efficiency:** An 8–10 child pod sync fits inside **one <=900-byte QR frame**, automatically chunking cleanly only if payloads grow larger.
- **Deterministic Merge Authority:**
  - `distinctPracticeDays`: set union across devices (never loses verified multi-day spacing).
  - `dailyTechSeconds[date]`: `Math.max(local, incoming)` (prevents bypassing the 60-minute daily cap across tablets).
  - `status`: monotonic upward (`mastered` > `needs_oral_check` > `practicing` > `unseen`), except when a fresher `teacherVerifiedAt` timestamp carries `teacherDecision === 'retry'`, which cleanly resets status to `practicing` and clears `oralAttemptRecorded` so the learner re-attempts the skill.

### 4.2 Automatic 3-Group TaRL & EGRA/EGMA Override (`src/engines/tarlEngine.ts`)
- **Pod-Based Grouping:**
  - `level_0_foundations`: $< 70\%$ of Tier 0 mastered.
  - `level_1_builders`: $\ge 70\%$ of Tier 0 mastered, $< 70\%$ of Tier 1 mastered.
  - `level_2_readers_solvers`: $\ge 70\%$ of Tier 1 mastered.
- **Formal Assessment Authority:** Whenever a child has a saved `AssessmentRecord` newer than their last `SkillProgress.updatedAt`, `classifyChildTarlGroup()` switches the child's source tag to `EGRA` and places them strictly by verified oral EGRA/EGMA performance—including demoting a learner if pod practice masked weak live reading fluency.

---

## 5. Modular 5-Language Architecture & Voice Pack Studio

Every JSON file in `src/data/languagePacks/` is validated in CI by `validateLanguagePack()` (`tests/languagePacks.test.ts`), enforcing unique `audioPromptId` keys, zero visual answer leaks, 16 Literacy + 16 Numeracy skills, 6 TaRL mini-lessons (3 Literacy + 3 Numeracy), and complete EGRA/EGMA stimulus grids.

| Code | Language & Region | Review Status (`schema.ts`) | Contents per Pack |
| :--- | :--- | :--- | :--- |
| `en-NG` | English (Nigeria) | `pilot_primary` | 32 skills + 6 TaRL lessons + 20-letter/10-word/3-story EGRA + 15-num/6-pair/10-op EGMA |
| `yo-NG` | Yorùbá (Nigeria) | `starter_community_review` | Complete 32-skill vertical slice + 6 TaRL scripts + diacritic-accurate Yoruba EGRA/EGMA grids |
| `ha-NG` | Hausa (Nigeria) | `starter_community_review` | Complete 32-skill vertical slice + 6 TaRL scripts + Hausa EGRA/EGMA grids |
| `rw-RW` | Kinyarwanda (Rwanda) | `starter_community_review` | Complete 32-skill vertical slice + 6 TaRL scripts + Kinyarwanda EGRA/EGMA grids |
| `sw-KE` | Kiswahili (Kenya) | `starter_community_review` | Complete 32-skill vertical slice + 6 TaRL scripts + Kiswahili EGRA/EGMA grids |

**Teacher Voice Pack Studio (`src/components/teacher/VoicePackStudio.tsx`):**
- Teachers record native prompts offline directly into IndexedDB store `teacherVoiceBlobs` (strictly capped at **4s / 120 KB** for single phonemes/words and **5s / 150 KB** per sentence slot for stories).
- One click exports `somaloop-voicepack-<lang>.json` (`somaloop-voicepack:v1`) for offline file import across all 8 classroom pod tablets via OTG USB, Bluetooth file drop, or SD card.

---

## 6. Deployment Readiness, Performance Floor & Honest Pilot Plan

- **Current Status (December 10, 2026):** Software v0.1.0 is functionally built and unit/UI-tested across every deterministic engine, language pack schema, IndexedDB persistence layer, and offline PWA bundle (`< 350 KB` gzipped main JS chunk). A pre-loaded **12-Child Nigerian Sample Classroom** (`CL1-01`..`CL1-12` in `src/storage/seed.ts`) lets judges inspect realistic 3-group TaRL rosters, pending spot-checks, and baseline-to-midline curves immediately.
- **No Fabricated Field Data:** As of December 10, 2026, zero external school learners have been tested yet. Real classroom evidence with at least **2 Nigerian Grade 1 teachers and $\ge$10 Grade 1 learners** is scheduled between **December 24, 2026 and January 20, 2027** under `docs/submission/january-pilot-protocol.md` prior to the **February 15, 2027 (19:00 UTC)** Qualifying Submission deadline.
- **Semifinals Hardware/Native Path:** Phase 1 runs as an Android Chrome PWA ("Add to Home Screen"). Phase 2 Semifinals (10-school cohort, mid-2027) adds a Capacitor Android `.apk` wrapper documented in `docs/capacitor-android-packaging.md`.
