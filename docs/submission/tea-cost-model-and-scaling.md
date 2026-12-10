# SomaLoop Classroom OS — Appendix C TEA Cost Model & Scaling Plan (Framework 1)

**Submission Track:** XPRIZE Accelerate Learning — Last Mile Moonshot (Sub-Saharan Africa)  
**Secondary Compatibility:** Core Track ("Design for Scale") via `core_hardware_light` preset  
**Team:** Team SomaLoop (Headquarters: Nigeria, Sub-Saharan Africa — \$0 Fee-Waiver Eligible)  
**Verified Engine Source:** `src/engines/teaEngine.ts` + interactive `TEA Judge Hub` in the live PWA  
**Document Version:** 1.0 (December 10, 2026)  

---

## 1. Mandatory XPRIZE Appendix C Declarations

Per XPRIZE Accelerate Learning Framework 1 (Techno-Economic Analysis / Levelized Cost of Product — LCOP) guidelines, Team SomaLoop declares every modeling basis explicitly:

1. **Deployment Scale (Unit & Trajectory):**
   - **Unit Classroom Basis:** **60 Grade 1 learners per classroom** (typical Nigerian/East African public primary Grade 1 class size), served by 8 shared learner tablets + 1 teacher smartphone + 1 solar lockbox + 8 headsets + 1 laminated print kit.
   - **Scale Trajectory:** 2 Nigerian pilot classrooms (Jan 2027) -> 10 schools / ~20 classrooms / ~1,200 learners (Mid-2027 Moonshot Semifinals) -> 100 schools / ~6,000–12,000 learners (2028 Finalist RCT & regional expansion) -> 1,000+ schools / ~60,000–120,000 learners (2029+ Ministry/SUBEB scale).
2. **Hardware Amortization Period:** **3 years** baseline across tablets, teacher device, solar lockbox, headsets, and laminated print kit (stress-tested at **2 years** in Section 3).
3. **Learner Utilization Basis:** **60 active Grade 1 learners/classroom**, rotating in 20-minute bursts (`1,200s`) across 8 shared tablets (~7.5 learners per tablet across a 2.5-hour pod window), capped programmatically at **$\le$60 minutes/day** (`3,600s` hard lock) across ~185 school days/year.
4. **Cost Basis Year & Currency:** **2026 USD (\$)**. Procurement prices reflect landed 2026 wholesale West/East African electronics and local print rates (including customs/delivery buffer).
5. **Declared Free-at-Source Infrastructure:** Public/community school classroom space, chalkboard, salaried Grade 1 teacher, and student school attendance. **Nothing else is assumed free:** grid electricity, internet connectivity, school Wi-Fi routers, desktop labs, and paper workbooks are all excluded from dependencies or explicitly priced inside classroom CapEx/OpEx.
6. **R&D vs. Delivery Separation:** One-time software engineering and competition travel are excluded from per-child unit delivery LCOP per Appendix C rules. Ongoing content localization, teacher coaching stipends, safeguarding audits, field repair logistics, and 15%/yr hardware replacement **are** fully priced into annual classroom OpEx.

---

## 2. Default Moonshot Appendix C Cost Table (\$18.43 / child / year)

All figures match `TEA_PRESETS.moonshot_60` and `calculateTeaLcop()` in `src/engines/teaEngine.ts` verbatim. Each displayed per-child line item is rounded to 2 decimal places so visible lines sum cleanly to Total LCOP.

### 2.1 Classroom CapEx (Upfront Hardware & Materials — 60-Learner Classroom)

| Line Item | Quantity | Unit Cost (USD) | Total CapEx (USD) | Amortization Life | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Rugged 7" Android Go Tablets (2 GB RAM) | 8 | \$65.00 | \$520.00 | 3 years | Includes silicone drop bumper & screen protector |
| Teacher Assessment & Copilot Smartphone | 1 | \$80.00 | \$80.00 | 3 years | Mid-tier Android Go/Lite with rear camera for QR sync |
| Solar Panel + LiFePO4 Charging Lockbox | 1 | \$120.00 | \$120.00 | 3 years | 5V USB-only BMS lockbox; zero grid AC dependency |
| Rugged Oral Boom-Mic Headsets (85 dB cap) | 8 | \$10.00 | \$80.00 | 3 years | Noise-reducing mic for 80 dB classrooms |
| Laminated Phonics, Ten-Frame & Badge Kit | 1 | \$60.00 | \$60.00 | 3 years | Printed EGRA/EGMA stimulus sheets + 80 badges |
| **Total Classroom CapEx** | — | — | **\$860.00** | **3 years** | **\$14.33 CapEx/learner upfront (\$4.78/yr amortized)** |

### 2.2 Annualized LCOP Summary (Per Child Per Year)

| Cost Component | Cost Type | Annual Class Cost | Per-Child / Year (USD) | Share of LCOP |
| :--- | :--- | :---: | :---: | :---: |
| Amortized Classroom CapEx (\$860 ÷ 3 yrs ÷ 60 kids) | Amortized CapEx | \$286.67 | **\$4.78** | 25.9% |
| Hardware Breakage & Replacement Reserve (15%/yr of \$860) | Variable OpEx | \$129.00 | **\$2.15** | 11.7% |
| Teacher Co-Design, Coaching & Termly Refreshers | Classroom-Fixed OpEx | \$360.00 | **\$6.00** | 32.6% |
| Local Field Ops, Localization QA & Safeguarding Audits | Classroom-Fixed OpEx | \$330.00 | **\$5.50** | 29.8% |
| **Total Annualized LCOP** | **All-In Delivery** | **\$1,105.67** | **\$18.43** | **100.0%** |
| **XPRIZE Moonshot Hard Ceiling** | Ceiling | — | **\$40.00** | — |
| **Safety Margin Under Moonshot Cap** | **Buffer** | — | **\$21.57** | **53.9% headroom** |

---

## 3. Fixed-vs-Variable Cost Sensitivity Analysis

A common cost-model error is treating teacher coaching (`$360/class/yr`) and field operations (`$330/class/yr`) as purely variable per-child numbers—hiding how small rural classrooms push per-child costs upward. `calculateTeaLcop()` keeps fixed classroom OpEx explicitly anchored per classroom so judges can stress-test class size, breakage, and hardware lifespan in real time.

| Scenario (`teaEngine.ts` Verified) | Class Size | Tablets | Amort. (Yrs) | Breakage (%/yr) | Total CapEx | CapEx / Child / Yr | Breakage / Child / Yr | Teacher Support / Child / Yr | Field Ops / Child / Yr | **Total LCOP / Child / Yr** | **Moonshot (\$40)** | **Core (\$10)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Moonshot Default (`moonshot_60`)** | 60 | 8 | 3 | 15% | \$860.00 | \$4.78 | \$2.15 | \$6.00 | \$5.50 | **\$18.43** | **PASS** (\$21.57 buffer) | Fail |
| **2. Small Rural Class (`small_rural_35`)** | 35 | 6 | 3 | 15% | \$710.00 | \$6.76 | \$3.04 | \$10.29 | \$9.43 | **\$29.52** | **PASS** (\$10.48 buffer) | Fail |
| **3. High Breakage Stress (30%/yr)** | 60 | 8 | 3 | 30% | \$860.00 | \$4.78 | \$4.30 | \$6.00 | \$5.50 | **\$20.58** | **PASS** (\$19.42 buffer) | Fail |
| **4. Short 2-Year Hardware Life** | 60 | 8 | 2 | 15% | \$860.00 | \$7.17 | \$2.15 | \$6.00 | \$5.50 | **\$20.82** | **PASS** (\$19.18 buffer) | Fail |
| **5. Combined Worst-Case Rural** | 35 | 6 | 2 | 30% | \$710.00 | \$10.14 | \$6.09 | \$10.29 | \$9.43 | **\$35.95** | **PASS** (\$4.05 buffer) | Fail |
| **6. Core Hardware-Light (`core_hardware_light`)** | 60 | 0 | 3 | 10% | \$195.00 | \$1.08 | \$0.33 | \$3.00 | \$2.50 | **\$6.91** | **PASS** (\$33.09 buffer) | **PASS** (\$3.09 buffer) |

### Key Takeaways from Sensitivity Testing
- Even under **simultaneous worst-case rural shocks** (35 students instead of 60, 2-year hardware write-off instead of 3 years, and 30% annual hardware breakage—double normal wear), SomaLoop lands at **\$35.95 / child / year**, clearing XPRIZE's \$40.00 ceiling without cutting teacher coaching or field QA.
- In `core_hardware_light` (**\$6.91 / child / year**), student pods drop to \$0 while the teacher still runs the full Android Copilot, QR/CSV/EGRA/EGMA scorer, 5-minute scripted TaRL circles, and laminated phonics/math cards (`$90` kit + `$80` teacher phone + `$25` solar powerbank + `$180/yr` support + `$150/yr` ops = `$6.91/child/yr`), providing ministries a **sub-\$10 Core Track scaling tier**.

---

## 4. Phased Scaling Plan: 10 Schools -> 1,000 Schools

### Phase 1: Co-Design Pilot (Dec 24, 2026 – Jan 20, 2027)
- **Footprint:** 2 Nigerian Grade 1 classrooms (2 teachers, $\ge$10 tracked core learners + full classroom observation).
- **Delivery:** Android Chrome PWA ("Add to Home Screen") on existing pilot devices; local teacher records native voice pack (`en-NG` / regional tongue); 1-Minute baseline and progress EGRA/EGMA captured directly on device.
- **Purpose:** Retire UI friction before February 15, 2027 Qualifying Submission (`january-pilot-protocol.md`).

### Phase 2: Moonshot Semifinals Cluster (Mid-2027 — 10 Schools / ~1,200 Learners)
- **Footprint:** 10 assigned schools (~20 Grade 1 classrooms, ~1,200 learners) across Nigeria or XPRIZE-assigned partner sites in **Rwanda** (`rw-RW`) and **Kenya** (`sw-KE`).
- **Deployment Ops:**
  - Package offline bundle as a signed Capacitor Android `.apk` (`docs/capacitor-android-packaging.md`) pre-loaded onto 160 student tablets + 20 teacher smartphones before school delivery via local USB/SD provisioning.
  - Deploy 20 solar LiFePO4 lockboxes with pre-tested 5V USB harnesses and inline fuse protection (`child-safeguarding-policy.md`).
  - Conduct 1-day school-cluster onboarding: teachers record/verify regional Voice Packs, test QR sync between pod tablets and teacher phone, and administer baseline EGRA/EGMA across the first week.
  - **Capital Requirement (10 schools / 20 classrooms):** \$17,200 hardware CapEx + \$16,380 annual OpEx/breakage = **\$33,580 Year 1 total** (**\$27.98/child** Year 1 cash outlay; **\$18.43/child/yr** levelized over 3 years)—covered within the **\$33,333 Moonshot Milestone Award** plus local in-kind/partner support.

### Phase 3: Finalist Independent RCT Cohort (2028 — 100 Schools / ~6,000–12,000 Learners)
- **Footprint:** 50–100 treatment and control schools evaluated by **IDinsight** under randomized controlled conditions.
- **Operational Shifts:**
  - Transition tablet/lockbox assembly to regional wholesale bulk orders (reducing 7" tablet unit landed price from \$65 toward \$50–\$55 and solar lockboxes from \$120 toward \$95).
  - Embed one local cluster technician per 10 schools on a motorbike route with a 15% hot-swap buffer of pre-flashed tablets and replacement headsets so broken hardware never interrupts instruction for more than 48 hours.
  - Export standardized pseudonymous `somaloop-assessments-anonymized.csv` packets for external verification alongside IDinsight's independent enumerator tools.

### Phase 4: District & Ministry Scale (2029+ — 1,000 Schools / ~60,000–120,000 Learners)
- **Target Public Buyers & Governance Partners:** Nigerian State Universal Basic Education Boards (SUBEBs) & UBEC, Rwanda Ministry of Education (MINEDUC / REB), Kenya county education directorates, AUDA-NEPAD, and national NGO implementers.
- **Why Governments Adopt SomaLoop Without Permanent Philanthropy:**
  1. **Zero Cloud/Data Bills:** No recurring mobile data bundles, cloud API token costs, or per-seat foreign SaaS licenses—eliminating the #1 failure mode of African EdTech procurements once donor grants end.
  2. **Bulk Hardware + Embedded Supervision:** At 1,000-school volume (8,000+ tablets), volume CapEx + absorption of routine teacher coaching into existing government School Support Officer (SSO) visits lowers total steady-state Moonshot LCOP toward **\$13.50–\$15.00 / child / year**.
  3. **Modular Budget Flexibility:** Districts with existing literacy budgets can adopt **Core Hardware-Light (\$6.91/child/yr)** across every rural school immediately, upgrading priority remediation schools to full 8-tablet Moonshot pods (**\$18.43/child/yr**) as capital budgets allow.
