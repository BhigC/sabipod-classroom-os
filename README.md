# SomaLoop Classroom OS

**Team SomaLoop** (Headquarters: Nigeria, Sub-Saharan Africa)  
**Target Competition:** XPRIZE Accelerate Learning — Last Mile Moonshot (Sub-Saharan Africa)  
**Unit Cost (Verified TEA/LCOP):** **\$18.43 / child / year** (Moonshot Default, `< $40` ceiling with \$21.57 buffer) · **\$6.91 / child / year** (Core Hardware-Light preset, `< $10` ceiling)  
**Runtime:** 100% Offline-First React 19 + TypeScript + Vite 6 + IndexedDB (`somaloop_db_v1`) + Workbox PWA (`dist/sw.js`)

SomaLoop Classroom OS turns overcrowded (50–80 learner), zero-internet Grade 1 classrooms into high-velocity Teaching at the Right Level (TaRL) learning ecosystems inside the XPRIZE Moonshot ceiling of **$\le$1 hour/day** of child technology use. It links **20-minute offline anti-guessing Child Pods**, **2-second zero-Wi-Fi bidirectional QR sync (`somaloop:v1`)**, a **PIN-locked Teacher TaRL Copilot**, a **1-Minute Oral EGRA/EGMA Assessor**, a **Teacher Voice Pack Studio**, and an interactive **Appendix C TEA/LCOP Simulator**.

---

## 1. Quickstart (Local Verification & Production PWA Build)

Requirements: **Node.js >= 20** and **npm**.

```bash
# Install dependencies
npm install

# Run full Vitest suite (engines, IndexedDB storage, RAM-only audio VAD, QR sync, 5 language packs, UI, submission docs)
npm test

# Typecheck + build offline production bundle (generates dist/sw.js and Web App Manifest)
npm run build

# Optional: preview production PWA locally
npm run preview
```

Development server (hot reload):

```bash
npm run dev
```

---

## 2. Android Chrome Offline Installation ("Add to Home Screen")

For Phase 1 classroom pilots (Dec 24, 2026 – Jan 20, 2027) and XPRIZE judge evaluation on a **\$65 2GB-RAM Android Go tablet** or Android smartphone:

1. Serve `dist/` over HTTPS (e.g., static hosting or `vite preview` over local tunnel) and open the URL in **Android Chrome**.
2. Wait 3–5 seconds until the top utility strip shows `● Offline Ready` (Workbox has precached JS, CSS, HTML, SVG icons, and all 5 JSON language packs).
3. Tap **Chrome Menu (`⋮`) -> Add to Home Screen -> Install** (`SomaLoop`).
4. Turn on **Airplane Mode** on the tablet and launch **SomaLoop** from the Android Home Screen:
   - The top pill switches cleanly to `● Offline Mode` (`100% On-Device IndexedDB · Zero Cloud Tracking`).
   - Grant **Microphone** (for oral echo practice & Voice Studio) and **Camera** (for QR sync) when prompted; **No-Mic Mode** and **Paste/JSON sync fallbacks** remain available if hardware permissions are declined.
5. For Semifinals multi-school fleet sideloading via `.apk`, see [docs/capacitor-android-packaging.md](docs/capacitor-android-packaging.md).

---

## 3. Three-Minute XPRIZE Judge Demo Walkthrough

Everything below works offline in any desktop or mobile browser using the built-in seed classroom:

### 0:00–0:25 — Load Sample Classroom & 3-Second Child Badge Login
1. On the welcome card, click **`Load Sample 12-Child Nigerian Classroom`** (loads `CL1-01`..`CL1-12` across `POD-1` and `POD-2` with baseline + midline EGRA/EGMA scores and pending spot-checks).
2. Notice the single-screen **1-tap Picture-Badge Grid** in `POD-1` (`Amina` 🦁 Crimson Red, `Chidi` 🐢 Cobalt Blue, `Tunde`, `Zainab`, `Emeka`, `Kemi`)—zero reading required to log in. Switch the pod dropdown to `All Class` or switch language across **English (Nigeria)**, **Yorùbá**, **Hausa**, **Kinyarwanda**, and **Kiswahili**.

### 0:25–1:05 — Child Pod: Anti-Guessing Tasks, SEL Breath & RAM-Only Oral Echo
1. Tap **`Amina`** (`POD-1`) to enter `ChildSessionView`.
2. Practice a Literacy item (`audio_to_grapheme`, tile assembly, or micro-story), then switch top tab to **`🔢 Numeracy`** (dot subitizing, basket counting, quantity bowls, 10-frames, and visual market problems).
3. Intentionally tap **two wrong answers in a row** to trigger **`☀️ Calm Sun Breath`** (`SelBreathOverlay`: non-punitive 15-second pulsing-sun inhale/exhale reset + scaffolded hint).
4. Scroll to **`🗣️ Say It Aloud`** (`OralEchoBar`): record with **`🎙 Tap & Say Aloud`** + **`▶ Hear Myself (RAM)`** (stays strictly in transient RAM—never written to IndexedDB) or tap **`🙋 I Said It Aloud (No-Mic Mode)`**. Notice the daily timer pill (`⏱ ... / 20:00`) tracking toward the 20m rotation celebration, 45m warning, and 60m hard lock.

### 1:05–1:35 — PIN-Locked Teacher TaRL Copilot & 15s Spot-Check Queue
1. Tap **`🔒 Teacher Mode`** (or **`Teacher / Judge Hub`** in the top bar) and unlock with default Teacher PIN **`1234`**.
2. On the **`TaRL`** tab, inspect the auto-grouped 3-level circles (`Level 0 — Foundations`, `Level 1 — Builders`, `Level 2 — Readers & Solvers`) showing **`Pod`** vs **`EGRA`** placement badges; toggle **`📖 Literacy`** / **`🔢 Numeracy`** and expand any **`📋 5-Min Script`**.
3. Open the **`Spot-Check`** tab and tap **`✓ Mastered`** or **`↺ Practice More`** on a child's `needs_oral_check` card (persists immediately to IndexedDB).

### 1:35–2:05 — Bidirectional Zero-Wi-Fi QR Sync (`somaloop:v1`)
1. Open the **`QR Sync`** tab.
2. Toggle **`Pod -> Teacher QR`** (`p2t`) and **`Teacher -> Pod QR`** (`t2p`): an entire 6-child pod fits in a **single compact `< 900`-byte `somaloop:v1` QR frame** rendered with `qrcode`.
3. Inspect **`📷 Scan QR with Camera`** (`jsqr`), **`📋 Copy Token`**, **`⬇ Download .json`**, and **`Paste Sync Token`** / **`Import Sync JSON File`** fallbacks.

### 2:05–2:35 — 1-Minute EGRA/EGMA Assessor & Printable Classroom Kit
1. Open **`EGRA/EGMA`** to view the Cohort Progress card comparing `% Baseline Mastered` vs `% Latest Mastered` (`+pp` gain toward the `+50pp` Moonshot target) and **`⬇ Export Anonymized CSV`** (`somaloop-assessments-anonymized.csv`).
2. Inspect the 60-second Letter Sounds (`CLPM`) and Familiar Words (`CWPM`) timers, 5-consecutive-miss early-stop detection, and **`👁️ Child Stimulus View`**.
3. Open **`Print Kit`** to preview the 1-page offline EGRA/EGMA Child Stimulus Sheet and cut-out Picture-Badge cards ready for `window.print()`.

### 2:35–3:00 — Teacher Voice Pack Studio & Appendix C TEA Judge Hub
1. Open **`Voice Studio`** to see recordable phoneme/word prompts (`<= 4s / 120 KB`) and story sentence slots (`<= 5s / 150 KB`) plus single-bundle `.json` Voice Pack export/import.
2. Open **`TEA Judge Hub`** (`TeaSimulator`):
   - **`Moonshot Default (60 Kids)`**: **\$18.43 / child / year** (`$4.78` amortized CapEx + `$2.15` 15% breakage + `$6.00` fixed teacher support + `$5.50` fixed field ops; **\$21.57 buffer** under \$40 cap).
   - **`Small Rural (35 Kids)`**: **\$29.52 / child / year** (fixed classroom OpEx honestly scaled up per learner; still passes `< $40`).
   - **`Core Hardware-Light`**: **\$6.91 / child / year** (passes `< $10` Core ceiling).
   - Click **`⬇ Export Appendix C CSV`** (`somaloop-tea-appendix-c.csv`).

---

## 4. Architecture & Language Packs

- **5 Bundled Language Packs (`src/data/languagePacks/`):**
  - `en-NG` (`English (Nigeria)` — `pilot_primary`)
  - `yo-NG` (`Yorùbá (Nigeria)` — `starter_community_review`)
  - `ha-NG` (`Hausa (Nigeria)` — `starter_community_review`)
  - `rw-RW` (`Kinyarwanda (Rwanda)` — `starter_community_review`)
  - `sw-KE` (`Kiswahili (Kenya)` — `starter_community_review`)
- **Offline Storage (`src/storage/db.ts`):** `somaloop_db_v1` (`children`, `skillProgress`, `assessments`, `teacherVoiceBlobs`, `settings`) with zero child audio saved to disk.

---

## 5. XPRIZE Submission & Packaging Documentation

- [Product & Deployment Specifications (Framework 2)](docs/submission/product-and-deployment-spec.md) — Point-by-point alignment with all 7 XPRIZE judging criteria, Foundational Skills Framework, anti-guessing mastery, QR sync, and 5-language architecture.
- [TEA Cost Model & Scaling Plan (Framework 1)](docs/submission/tea-cost-model-and-scaling.md) — Appendix C assumptions, `$18.43/child/yr` breakdown, sensitivity table (`$29.52` 35-kid rural, 30% breakage, 2-yr life, `$6.91` Core Hardware-Light), and 10 -> 1,000 school rollout.
- [Child Safeguarding & Physical Equipment Safety Policy](docs/submission/child-safeguarding-policy.md) — Nigeria Child's Rights Act + Rwanda/Kenya governance, Designated Safeguarding Officer duties, 5V USB / LiFePO4 solar lockbox safety, background checks, 24h escalation, and POP pre-upload checklist.
- [Data Protection, Child Privacy & Consent Policy](docs/submission/data-protection-policy.md) — Offline zero-cloud architecture, RAM-only child voice self-echo, verified `somaloop_db_v1` schema, Nigeria NDPA Section 31 consent workflow, and anonymized IDinsight CSV exports.
- [January 2027 Nigerian Pilot & Co-Design Protocol](docs/submission/january-pilot-protocol.md) — Dec 24 first-visit check through Jan 20 kill/continue gate, Voice Studio 10-minute recording checklist, 1-Min EGRA/EGMA SOP, and silent observation friction log.
- [Capacitor Android `.apk` Packaging Guide (Semifinals)](docs/capacitor-android-packaging.md) — Native WebView bridge (`@capacitor/filesystem`, `@capacitor/share`), `RECORD_AUDIO`/`CAMERA` manifest setup, and zero-internet USB/SD tablet provisioning.
