# Team SomaLoop — Child Safeguarding & Physical Equipment Safety Policy

**Organization:** Team SomaLoop (Headquarters: Nigeria, Sub-Saharan Africa)  
**Competition:** XPRIZE Accelerate Learning — Last Mile Moonshot (Sub-Saharan Africa)  
**Governing Statutes:** Nigeria Child's Rights Act (2003); Rwanda Law No. 71/2018 Relating to the Protection of the Child; Kenya Children Act (2022); XPRIZE Safety & Ethics Requirements  
**Policy Owner:** Designated Safeguarding Officer  
**Document Version:** 1.0 (December 10, 2026)  

---

## Pre-Upload POP Confirmation Checklist

Before uploading this policy to `pop.xprize.org`, the **Team Lead** must verify all three portal fields match Team SomaLoop's submitted registration survey:

| Portal Check Item on `pop.xprize.org` | Verification Action Before Upload | Accountable Role |
| :--- | :--- | :--- |
| **1. Registered Entity / Individual Name** | Confirm the legal entity or lead individual name on the POP Team Profile matches the Competitor Agreement exactly. | Team Lead |
| **2. Safeguarding Lead Full Name + Phone/Email** | Confirm the named individual holding the `Designated Safeguarding Officer` role has an active phone number and email entered in POP's Safeguarding Lead contact block. | Designated Safeguarding Officer |
| **3. Local School Partner Consent Sign-Off** | Confirm signed school headteacher/proprietor authorization is filed locally prior to any December 24, 2026 or January 2027 classroom visit. | Team Lead & Designated Safeguarding Officer |

---

## 1. Purpose & Zero-Tolerance Principle

Every child aged 6–7 participating in SomaLoop classroom co-design, pilot testing, or RCT evaluation has an absolute right to physical safety, emotional dignity, and protection from abuse, neglect, or exploitation. Compliance with this policy is a binding condition of participation for every Team SomaLoop member, volunteer, local enumerator, contractor, and school visitor.

Team SomaLoop enforces **zero tolerance** for physical punishment, emotional humiliation, sexual exploitation or abuse, unsafe hardware conditions, or unvetted adult contact with children.

---

## 2. Safeguarding Governance & Designated Roles

| Role | Mandatory Responsibilities |
| :--- | :--- |
| **Team Lead** | Ensures budget and time are allocated for background checks, solar lockbox safety equipment, and daily hygiene supplies; co-signs all school deployment agreements; suspends any site activity that breaches safety gates. |
| **Designated Safeguarding Officer (DSO)** | Serves as Team SomaLoop's Safeguarding Lead registered on `pop.xprize.org`; verifies criminal background checks before site access; inspects classroom electrical/charging equipment prior to deployment; logs and escalates any safeguarding concern within 24 hours; acts as liaison to XPRIZE's **Safety & Ethics Committee** and national child-protection authorities. |
| **Classroom Teacher Champion** | Retains primary classroom authority during school hours; enforces the Two-Adult Rule during all observations and 1-Minute EGRA/EGMA sessions; inspects headsets and tablet bumpers daily before passing pods to learners. |

---

## 3. Personnel Vetting & Background Check Procedure

No Team SomaLoop team member, software engineer, researcher, or contractor may enter a school site or interact with learners until the **Designated Safeguarding Officer** verifies and files all four requirements:

1. **Government Photo ID Verification:** National ID, Nigerian NIN slip/card, voter card, or international passport matched against the deployment roster.
2. **Criminal & Background Clearance:** Clean Police Character Certificate (Nigeria Police Force) or equivalent national criminal record check in Rwanda (Rwanda Investigation Bureau / Irembo clearance) or Kenya (DCI Certificate of Good Conduct), renewed every 12 months.
3. **Reference Verification:** Two independent professional or community character references contacted directly by the DSO.
4. **Signed Code of Conduct & Briefing:** Signed acknowledgment of this policy plus a pre-visit briefing on classroom conduct, non-punitive feedback, and incident escalation.

---

## 4. Classroom & Testing Conduct Rules

- **Mandatory Two-Adult Rule:** Never conduct pod observations, troubleshooting, or 1-Minute EGRA/EGMA oral assessments behind closed doors or alone with a child. Every learner interaction must occur in open view of the classroom teacher or a second vetted adult.
- **No Unconsented Photography or Recordings:** Do not photograph, film, or record a child's face, voice, or uniform badge on personal phones. Any instructional walkthrough demonstration uses consenting adult actors or anonymized screen captures unless separate written guardian media consent is explicitly executed.
- **Non-Punitive Pedagogy & Respect:** Corporal punishment, shouting, shaming over slow reading, or withholding water/breaks is strictly forbidden. SomaLoop's software enforces this operationally: two consecutive errors trigger a calm 15-second breathing reset (`SelBreathOverlay`), never red-X buzzers.
- **Clear Professional Boundaries:** Team members never exchange personal phone numbers, transport children in private vehicles, or offer individual money/gifts to learners.

---

## 5. Hardware, Electrical, Thermal & Physical Safety Protocol

All SomaLoop classroom hardware (tablets, headsets, solar charging lockbox) must pass a documented physical inspection by the **Designated Safeguarding Officer** before classroom placement and monthly thereafter:

| Safety Domain | Mandatory SomaLoop Engineering & Field Specification |
| :--- | :--- |
| **Low-Voltage Charging Only (5V USB)** | Classroom charging inside the solar lockbox operates strictly at **5V DC USB output** (`<= 2.4A` per port). **Zero 220V–240V AC mains wiring** or bare high-voltage terminals are permitted inside child-accessible areas. |
| **Battery Chemistry & BMS Protection** | Solar lockboxes use **LiFePO4 (Lithium Iron Phosphate)** battery packs with an integrated Battery Management System (BMS) providing overcharge, over-discharge, short-circuit, and thermal cutoff protection. |
| **Inline Fuse & Enclosure Lock** | Battery positive leads require an inline **10A–15A DC blade fuse**. The lockbox uses a ventilated steel or reinforced wooden chest anchored off the floor with a padlock whose key remains strictly with the Classroom Teacher Champion. Children never touch solar cables, charge controllers, or battery terminals. |
| **Thermal & Fire Prevention** | Teachers perform a hand-touch thermal check before unlocking morning pods; any battery pack or charger casing feeling unusually hot (`> 45°C`), swollen, or emitting odor is disconnected immediately, moved outdoors away from structures, and replaced. Each deployment school keeps a serviced ABC dry-powder extinguisher or sand bucket at the headteacher office. |
| **Screen Shatter & Mechanical Safety** | Every 7" tablet sits inside a thick shock-absorbing silicone bumper fitted with a tempered/PET screen protector. Any cracked glass screen or swollen tablet battery is removed immediately from pod rotation and placed in the teacher lockbox for repair swap. |
| **Headset Volume & Hygiene** | Headsets used for oral phonics have hardware/software volume capped at **$\le$85 dB** to protect 6-year-old hearing. Ear cushions and microphone booms are wiped clean with mild non-toxic disinfectant wipes between morning/afternoon sessions, and learners are taught never to wrap cords around necks (shortened or velcro-tethered leads). |
| **Screen Time Cap** | SomaLoop enforces a software **60-minute daily hard lock** (`HARD_LOCK_SEC = 3600`) per child (`masteryEngine.ts`) to prevent prolonged screen exposure and protect vision. |

---

## 6. Incident Reporting & 24-Hour Escalation Workflow

If any adult observes, suspects, or receives a disclosure of child harm, inappropriate contact, electrical/fire hazard, or policy breach:

1. **Immediate Protection (0–30 Minutes):** Remove the child from immediate risk, secure medical first aid or school headteacher assistance if needed, and suspend access for any implicated person or defective hardware immediately.
2. **Internal Escalation (Within 2 Hours):** Notify the **Designated Safeguarding Officer** and **Team Lead** by voice call and encrypted incident summary (recording factual observations only, avoiding leading questioning of the child).
3. **Written Documentation (Within 12 Hours):** Complete a locked factual incident report stating date, time, location, pseudonymous child ID (`CL1-XX`), observed facts, actions taken, and external referrals made.
4. **External & XPRIZE Notification (Within 24 Hours):** Report mandatory child-protection concerns to the school leadership and relevant statutory authorities (Nigeria: State Child Protection / NAPTIP / Nigeria Police Juvenile Welfare Desk; Rwanda: RIB / National Child Development Agency; Kenya: Department of Children's Services / National Police Child Protection Unit) and formally notify the **XPRIZE Safety & Ethics Committee** via `pop.xprize.org` / official XPRIZE compliance contact within **24 hours**.
5. **Non-Retaliation:** Any team member, teacher, or parent reporting a concern in good faith is strictly protected from retaliation or dismissal.
