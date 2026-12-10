# Team SomaLoop — Data Protection, Child Privacy & Consent Policy

**Organization:** Team SomaLoop (Headquarters: Nigeria, Sub-Saharan Africa)  
**Competition:** XPRIZE Accelerate Learning — Last Mile Moonshot (Sub-Saharan Africa)  
**Governing Statutes:** Nigeria Data Protection Act (NDPA 2023, including Section 31 child data protections); Rwanda Law No. 058/2021 Relating to the Protection of Personal Data and Privacy; Kenya Data Protection Act (2019)  
**Policy Owner:** Data Protection Officer  
**Document Version:** 1.0 (December 10, 2026)  

---

## Pre-Upload POP Confirmation Checklist

Before uploading this policy to `pop.xprize.org`, the **Team Lead** and **Data Protection Officer** confirm these three portal fields match Team SomaLoop's active submission record:

| Portal Check Item on `pop.xprize.org` | Verification Action Before Upload | Accountable Role |
| :--- | :--- | :--- |
| **1. Registered Entity / Individual Name** | Confirm the exact organization or lead applicant name on POP matches Team SomaLoop's registration record. | Team Lead |
| **2. Safeguarding Lead Full Name + Phone/Email** | Confirm the registered Safeguarding Lead contact (and Data Protection Officer escalation contact) is current on POP. | Designated Safeguarding Officer & Data Protection Officer |
| **3. Local School & Guardian Consent Sign-Off** | Confirm the signed school principal agreement and guardian consent template log are ready prior to pilot start. | Data Protection Officer |

---

## 1. Privacy-by-Design Architecture (Offline-Only, Zero Cloud)

SomaLoop Classroom OS is built so that sensitive child personal data **never exists in the software in the first place**.

- **Zero Cloud Servers:** The application makes zero HTTP API calls after offline PWA precaching (`dist/sw.js`). There are no cloud user accounts, no third-party analytics SDKs, no crash-reporting beacons, and no remote tracking cookies.
- **Zero Child Voice PII on Disk (Verified Code Guarantee):** In `src/audio/audioEngine.ts` (`createRamOnlyChildRecorder()`), when a 6-year-old taps `"🎙 Tap & Say Aloud"` for oral practice and instant `"▶ Hear Myself (RAM)"` playback, microphone audio stays **strictly in transient RAM** (`MediaRecorder` blobs and `Float32Array` PCM frames used exclusively for deterministic 20ms RMS Voice Activity Detection $\ge$350ms). The temporary `URL.createObjectURL(blob)` is revoked immediately upon advancing to the next item, starting a new clip, or unmounting (`dispose()`). **No child audio blob is ever written to IndexedDB, localStorage, SD card, or QR packets.** Only a single boolean flag (`oralAttemptRecorded: true/false`) persists to storage.

---

## 2. Exact On-Device IndexedDB Schema (`somaloop_db_v1`)

All local application state resides inside the browser's single origin-isolated IndexedDB database `somaloop_db_v1` (`src/storage/db.ts`), containing exactly **five object stores**:

| IndexedDB Object Store | Data Stored | Strict Data-Minimization Rule |
| :--- | :--- | :--- |
| **`children`** | Pseudonymous learner ID (`CL1-01`..`CL1-80`), `displayName` (first name or classroom nickname only), `podId` (`POD-1`..`POD-8`), `badgeAnimal`, `badgeColor`, `preferredLanguage`, `dailyTechSeconds`, `createdAt`. | **Zero surnames, zero birthdates, zero gender/medical records, zero guardian phone numbers, zero home addresses, and zero photographs.** Roster UI explicitly warns teachers never to enter surnames. |
| **`skillProgress`** | Composite key (`childId::languageScope::skillId`), `status`, `attempts`, `correctAttempts`, `distinctPracticeDays`, boolean `oralAttemptRecorded`, `teacherDecision`, timestamps. | Tracks Grade 1 FLN mastery only; contains zero free-text notes about children. |
| **`assessments`** | Pseudonymous EGRA/EGMA numeric counts (`letterCorrect`, `clpm`, `wordCorrect`, `cwpm`, `comprehensionCorrect`, `numberIdCorrect`, `quantityCorrect`, `operationsCorrect`, `mastered`). | Contains `childId` (`CL1-XX`) and numeric scores only—never child names or audio. |
| **`teacherVoiceBlobs`** | Adult teacher instructional audio clips (`promptKey`, `languageCode`, `kind`, `durationMs`, `bytes`). | **Stores ONLY adult teacher recordings** via Teacher Voice Pack Studio, capped at **4s / 120 KB** (`single`) and **5s / 150 KB** (`sentence`). |
| **`settings`** | `teacherPin` (4–8 digits), `pinCustomized`, `demoSpacedMode`, `activeLanguage`, `activePodId`. | Local classroom configuration only. |

---

## 3. Device Access Controls, QR Sync & Anonymized Research Exports

1. **PIN-Locked Teacher Copilot (`TeacherShell.tsx`):** Opening the roster, EGRA/EGMA records, CSV exports, or QR sync requires entering the Teacher PIN (`1234` out of the box, with a persistent reminder banner until customized to a private 4–8 digit teacher PIN in `Roster` settings). Children cannot reach learner records, CSV exports, or delete actions from Pod Mode.
2. **Local Optical QR Sync (`somaloop:v1`):** `pod_to_teacher` (`p2t`) and `teacher_to_pod` (`t2p`) QR frames pass exclusively within the physical classroom between pod tablets and the teacher's phone. Payloads contain pseudonymous tuples (`id`, first name/nickname, badge reference, daily tech seconds, and numeric skill progress).
3. **Strict Anonymized Research Exports (`egraEngine.ts`):** Exporting `somaloop-assessments-anonymized.csv` generates an RFC-4180 CSV containing **only pseudonymous `child_id` (`CL1-01`), language code, snapshot (`baseline`/`midline`/`endline`), ISO date, and numeric EGRA/EGMA scores**—even child first names/nicknames are omitted from assessment exports shared with IDinsight or evaluators.
4. **Device Lockscreens:** Every classroom tablet and teacher smartphone uses an OS PIN/pattern lock when stored overnight inside the teacher-locked charging chest.

---

## 4. Guardian Informed Consent & Data Subject Rights Workflow

Under the **Nigeria Data Protection Act (NDPA 2023)**, **Rwanda Law No. 058/2021**, and **Kenya Data Protection Act (2019)**, processing educational data for minors under age 18 requires verifiable parent/guardian informed consent:

1. **Plain-Language Orientation & Oral Explanation:** Before adding any Grade 1 learner to SomaLoop, the school headteacher, Grade 1 teacher, and Team SomaLoop **Data Protection Officer** (or vetted field lead) present the tool in the community's spoken language at a parent/PTA briefing—demonstrating the picture-badge login, RAM-only oral self-echo (confirming no child voice is saved), and zero-internet operation.
2. **Written / Thumbprint Consent Record:** Guardians sign (or apply witnessed thumbprint where literacy varies) a paper Consent Form retained securely at the school office—**never uploaded or typed into the tablet**. A child whose guardian declines consent still participates fully in classroom TaRL instruction and paper/oral lessons with zero exclusion, and no digital record is created for that child.
3. **Right of Access, Correction & Instant Deletion:** Guardians or school leaders may request deletion of a child's local profile at any time. Using **Roster -> Delete -> Confirm Delete** triggers `store.deleteChild(id)` (`src/storage/db.ts`), atomically erasing the child's record across all three learner stores (`children`, `skillProgress`, and `assessments`) in a single IndexedDB read/write transaction.
4. **Data Retention & End-of-Term Wipe:** Local tablet data is retained strictly during the active academic pilot or XPRIZE RCT window. Once anonymized CSV summaries are handed to the school/IDinsight evaluator at endline, `store.clearAllData()` (or `Start Empty Class`) wipes all learner stores before devices are reassigned to a new cohort.

---

## 5. Lost-Device & Incident Response Protocol

- **Lost or Stolen Classroom Device:** Because `somaloop_db_v1` holds zero surnames, contact details, addresses, photos, or child voice recordings, exposure risk from physical theft is strictly bounded to first-name classroom nicknames and Grade 1 letter/number counts. Regardless, the classroom teacher reports any missing tablet immediately to the **Data Protection Officer** and school headteacher, triggers Android Find My Device wipe if the device was provisioned with managed MDM in Phase 2, and logs the incident.
- **Data Breach Escalation:** Any unauthorized access, accidental non-anonymized export, or privacy policy violation is reported to the **Data Protection Officer** within **12 hours**, remediated immediately, and reported within **72 hours** to the Nigeria Data Protection Commission (NDPC) / relevant national authority and **XPRIZE** where legally required.
