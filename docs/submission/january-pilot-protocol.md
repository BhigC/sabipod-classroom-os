# Team SomaLoop — January 2027 Grade 1 Nigerian Pilot & Co-Design Protocol

**Organization:** Team SomaLoop (Headquarters: Nigeria, Sub-Saharan Africa)  
**Target Site:** 1 Nigerian public or community primary school (2 Grade 1 teachers, $\ge$10 Grade 1 learners aged 6–7)  
**Pilot Window:** December 24, 2026 (First-Visit Check) through January 20, 2027 (Kill/Continue Gate)  
**Supporting Modules:** `ChildPodLogin`, `ChildSessionView`, `VoicePackStudio`, `PrintKitView`, `EgraAssessor`, `QrSyncPanel`, `TarlDashboard`, `SpotCheckQueue`  
**Document Version:** 1.0 (December 10, 2026)  

---

## 1. Purpose & Hard Kill/Continue Gate

Software built in isolation fails in real 60-child Grade 1 classrooms. This protocol puts SomaLoop Classroom OS into the hands of real Nigerian Grade 1 teachers and 6-to-7-year-old learners before the February 15, 2027 XPRIZE Qualifying Submission so every UI layout, voice prompt, and TaRL transition is refined from observed classroom friction—not guesses.

- **December 24, 2026 Milestone (First-Visit Field Check):** Load SomaLoop offline in Android Chrome on at least **2 Android devices**, sit silently while **1 real Nigerian Grade 1 teacher** records 10 local phoneme/word prompts in `Voice Studio`, and watch **3 real 6-year-olds** attempt the picture-badge login and first lesson with **zero verbal coaching**. Log the top 5 moments they hesitate or fail.
- **January 20, 2027 Milestone (Binary Kill/Continue Gate):** Team SomaLoop **will not** submit untested software as a completed Moonshot entry if, by January 20, 2027, the team lacks live co-design logs from **$\ge$2 Grade 1 teachers** and paired baseline/practice/oral-check evidence from **$\ge$10 Grade 1 learners**. Missing that gate triggers a mandatory pause to resolve classroom adoption blockers or partner directly with a local school NGO before committing to an RCT.

---

## 2. Pre-Pilot Readiness Kit (Complete Before Entering Classroom)

### 2.1 Offline Device Checklist (Minimum 2 Android Phones/Tablets; Target 4–8 Pod Devices + 1 Teacher Phone)
1. **Install PWA Offline:** Open the hosted HTTPS build in **Android Chrome**, wait for Workbox caching (`● Offline Ready` pill visible in utility strip), tap **Chrome Menu -> Add to Home Screen** (`SomaLoop`), then switch the device to **Airplane Mode** and reboot the Home Screen shortcut to confirm cold-boot offline launch.
2. **Pre-Grant Hardware Permissions:** Test microphone capture once in `Voice Studio` and camera QR scan once in `QR Sync` so Android Chrome stores persistent site permissions before students touch the tablet.
3. **Reset to Clean Pilot State:** Open `Teacher / Judge Hub` (PIN `1234`) -> `Roster` -> tap **Start Empty Class** -> customize Teacher PIN from `1234` -> toggle **Demo Spaced Mode OFF** (real multi-day spacing applies during the 2-week pilot!).
4. **Power & Physical Safety:** Verify 100% battery charge, attach silicone drop bumpers, sanitize headsets (`<= 85 dB` volume limit), and verify `Designated Safeguarding Officer` inspection log per `child-safeguarding-policy.md`.

### 2.2 Printed Classroom Kit & Consent Packets
Open `Teacher / Judge Hub -> Print Kit` (`PrintKitView.tsx`), select the school's pilot language (`en-NG`, `yo-NG`, or `ha-NG`), and click **🖨️ Print Stimulus & Badge Kit** to produce:
1. **Laminated Child Stimulus Sheets (2–4 copies):** Clean large-print 20-letter grid, 10 familiar words, 3-sentence micro-story, 15 numbers, 6 dot-quantity pairs, and 10 arithmetic operations.
2. **Cut-Out Picture Badges (1 set per learner):** Assigned pseudonymous IDs (`CL1-01`..`CL1-12+`), first name/nickname only, pod assignment (`POD-1`, `POD-2`), animal icon, and colorblind-safe pattern badge clipped or taped onto desk corners or laminated lanyard cards.
3. **Safeguarding & NDPA Consent File:** Signed headteacher authorization + signed/thumbprinted guardian consent forms filed securely with the school office (never typed into the tablet).

---

## 3. Teacher Voice Pack Studio — 10-Minute Recording Checklist

Conduct recording in an empty classroom or headteacher office before morning assembly (target ambient noise `< 55 dB`). Total recording budget: **10 minutes** for the Day 1–4 vertical slice.

| Step | Tab / Filter in `Voice Studio` | Prompts to Record | Enforced Limits (`db.ts`) | Verification Step |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `Welcome` (`pod-welcome`) | Child Pod Login Welcome instruction in local accent | `single`: $\le$4s, $\le$120 KB | Tap `🔊 Play`; confirm clear volume |
| **2** | `Literacy -> Needs Voice` | Tier 0 Lesson 1–4 letter-sound prompts (`lit.L0.01`..`lit.L0.04`, first 4 items each = 16 clips) | `single`: $\le$4s, $\le$120 KB | Pronounce clipped phoneme sound (e.g., `/sss/`, not `"ess"`), avoiding saying the letter name if testing sound recognition |
| **3** | `Numeracy -> Needs Voice` | Tier 0 subitize/count prompts (`num.L0.01`..`num.L0.02`, 4–8 clips) | `single`: $\le$4s, $\le$120 KB | Tap `🔊 Play`; verify clear slow counting pace |
| **4** | `Literacy` (`Tier 3` sample) | 1 micro-story (3 sentence slots) | `sentence`: $\le$5s, $\le$150 KB each | Speak naturally; stop before auto-stop at 4.9s |
| **5** | Top Header -> `⬇ Export Voice Pack (.json)` | Save `somaloop-voicepack-<lang>.json` | Single JSON bundle | Copy onto each pod tablet via OTG USB or Bluetooth and click **Import Voice Pack JSON File** |

---

## 4. Day-by-Day 2-Week Co-Design & Pilot Schedule

| Pilot Window | Daily Focus | Exact Classroom Actions | Evidence Captured |
| :--- | :--- | :--- | :--- |
| **Dec 24, 2026** *(Visit 1 — Unassisted Friction Test)* | Teacher onboarding & zero-help child UX test | 1. Hand phone to 1 Grade 1 teacher; silently observe 10 Voice Studio recordings.<br>2. Hand offline tablet to 3 six-year-olds; silently watch picture-badge login + first Tier 0 Literacy & Numeracy round without pointing or translating. | Top-5 Friction Log; 10 teacher voice clips; UI bug list fixed before Jan 5. |
| **Jan 5–6, 2027** *(Days 2–3 — Consents & Baseline)* | Guardian briefing, Roster setup & Baseline EGRA/EGMA | 1. Complete PTA/guardian consent check.<br>2. Add $\ge$10 learners in `Roster` (first name/nickname only, auto-assign `CL1-01`..`CL1-12`, assign `POD-1`/`POD-2`).<br>3. Administer 1-Minute Oral `baseline` EGRA/EGMA individually in open classroom view using the printed Child Stimulus Sheet. | Baseline `AssessmentRecord` entries (`CLPM`, `CWPM`, Comprehension, Number ID, Quantity, Operations) exported to backup `.csv`. |
| **Jan 7–13, 2027** *(Days 4–8 — Daily Closed-Loop Routine)* | Rolling 20-min Child Pods + QR Sync + 3-Group TaRL | 1. Rotate pairs/groups of learners through 20-min Child Pod bursts (`<= 60m/day` limit).<br>2. After pod rotation, scan `Pod -> Teacher QR` (`somaloop:v1:p2t`) onto teacher phone.<br>3. Clear `Spot-Check` queue aloud (15s per skill).<br>4. Run the 3 auto-grouped 5-minute TaRL mini-lessons (`Level 0`, `Level 1`, `Level 2`) during Literacy and Numeracy blocks.<br>5. Beam `Teacher -> Pod QR` (`t2p`) back onto pod tablets every 2 days. | Daily tech seconds, `needs_oral_check` -> `mastered` conversions, multi-day spacing verification (`distinctPracticeDays >= 2`), friction log entries. |
| **Jan 14–16, 2027** *(Days 9–10 — Post-Test & Teacher Debrief)* | Endline/Midline EGRA/EGMA & Qualitative Review | 1. Re-administer 1-Minute Oral `endline` EGRA/EGMA for all baseline learners using the same Child Stimulus protocol.<br>2. Record Cohort Progress Card (`baselineLitPct`, `latestLitPct`, `litGainPp`, `numGainPp`, `bothGainPp`).<br>3. Export `somaloop-assessments-anonymized.csv`.<br>4. Conduct 20-min structured teacher debrief (what saved time, where children got stuck, TaRL script clarity). | Paired pre/post CSV dataset (`N >= 10`), teacher debrief transcript, final friction prioritization. |
| **Jan 17–20, 2027** *(Kill/Continue Gate)* | Verification & Submission Pack Update | 1. Patch high-severity UX friction uncovered in Jan classrooms.<br>2. Re-run `npm test && npm run build`.<br>3. Verify `>= 2` teachers and `>= 10` paired learner records exist before locking Feb 15 submission evidence. | Go/No-Go sign-off by Team Lead & DSO. |

---

## 5. Pre/Post 1-Minute EGRA/EGMA Administration SOP

Follow this standardized workflow inside `Teacher / Judge Hub -> EGRA/EGMA` (`EgraAssessor.tsx`) so baseline and endline scores remain comparable to IDinsight RCT methods:

1. **Setting & Safeguarding:** Seat the learner beside the teacher/assessor in clear view of the classroom (Two-Adult Rule). Place the **printed Child Stimulus Sheet** in front of the child (or toggle **👁️ Child Stimulus View** if sharing one device before entering scores).
2. **Select Child & Snapshot:** Choose the learner (`CL1-XX`), set snapshot (`baseline`, `midline`, or `endline`), and set active language (`en-NG`, `yo-NG`, or `ha-NG`).
3. **Subtask 1 — 60s Letter Sounds (`CLPM`):** Point to the first row of 20 letters, say *"Tell me the sound each letter makes; go as fast and carefully as you can,"* and tap **Start 60s Timer**. As the child reads left-to-right, tap any missed or skipped letter to mark it missed.
   - **Early-Stop Rule:** If the child misses the first 5 letters consecutively, the assessor shows the **Early-Stop Alert (`5 consecutive misses`)**; stop Subtask 1 gently and encourage the child before moving to Subtask 2.
   - **Early Completion:** If the child finishes all 20 letters before 60s expires, pause/stop the timer immediately so `clpm = round(letterCorrect * 60 / elapsedSec)` captures true fluency.
4. **Subtask 2 — 60s Familiar Words (`CWPM`):** Repeat the exact same 60-second timer and 5-consecutive-miss early-stop workflow across the 10 decodable words.
5. **Subtask 3 — Oral Comprehension (3 Questions):** Read the 3-sentence micro-story (or let fluent learners read aloud) and mark each of the 3 comprehension responses (`0–3`).
6. **Subtask 4 — Untimed EGMA Numeracy:** Point to the 15 numbers (`Number Identification`), 6 dot-quantity bowls (`Which side has more?`), and 10 arithmetic problems (`Operations within 20`) on the stimulus sheet, tapping missed items, then tap **Save EGRA/EGMA Record** and **⬇ Export Anonymized CSV**.

---

## 6. Silent Observation Friction Log Template

Observers must sit quietly during child pod sessions and teacher workflows—**never reach over a child's shoulder to tap the screen for them**. Record objective facts immediately in the table below:

| Log ID | Date & Time | Observer Role | Device / Pod | Actor (`Teacher` or `CL1-XX`) | Screen / Step | Observed Event (Factual Action Only — No Guessing) | Category (`Audio` / `Touch` / `Badge` / `QR` / `TaRL` / `Power`) | Severity (`P0 Blocker` / `P1 Friction` / `P2 Polish`) | Resolution Shipped & Commit / Date |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `FR-01` | Dec 24 example slot — log real timestamp during visit | Team Lead | `POD-1` Android Go | `CL1-01` | `ChildPodLogin` | Observer logs exact hesitation time, mis-taps, glare issue, or audio retry observed during unassisted run | `Badge` | `P1 Friction` | Record exact UI adjustment or physical sticker fix verified in follow-up test |
| `FR-02` | Dec 24 example slot — log real timestamp during visit | Team Lead | Teacher Phone | `Teacher 1` | `VoicePackStudio` | Observer logs mic stop timing, ambient background interruption, or prompt clarity slip during silent recording | `Audio` | `P1 Friction` | Record prompt re-wording or UI cue shipped before Jan 5 |
| `FR-03` | Jan 7+ example slot — log real timestamp during visit | DSO / Observer | `POD-2` + Phone | `Teacher 1` | `QrSyncPanel` | Observer logs scan distance, screen brightness glare, or fallback token/JSON switch timing during transition | `QR` | `P2 Polish` | Record screen brightness guidance or camera framing aid deployed |
| `FR-04` | Jan 7+ example slot — log real timestamp during visit | Observer | `POD-1` | `CL1-04` | `OralEchoBar` | Observer logs whether 80 dB classroom chatter triggers false VAD or prompts use of No-Mic Mode | `Audio` | `P1 Friction` | Record VAD threshold or headset placement adjustment verified |

### End-of-Pilot Decision Summary Criteria (Evaluated January 20, 2027)
- **CONTINUE to Feb 15 Qualifying Submission** when all 4 conditions hold: (1) $\ge$2 teachers independently ran Voice Studio + TaRL Copilot + QR Sync without researcher intervention; (2) $\ge$10 learners completed baseline + multi-day practice/oral check + post-check; (3) zero unresolved `P0 Blocker` crashes or safeguarding failures; (4) anonymized CSV and teacher feedback are verified and archived.
- **PAUSE / FIX BEFORE COMMITTING** if any of the 4 conditions above fails on January 20, 2027.
