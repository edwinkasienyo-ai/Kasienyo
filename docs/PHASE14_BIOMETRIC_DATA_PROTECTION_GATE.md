# Phase 14 — Offline Biometric Data Protection Gate

**Status: BLOCKED — no implementation permitted until this gate is signed off.**

Offline biometric attendance for learners touches **children's biometric data** under Kenya's Data Protection Act. No code for local template storage, offline liveness, or biometric sync may be merged until the items below are documented and approved by the institution data controller / DPO.

## Required review checklist

- [ ] **Encryption at rest:** What algorithm and key management protects locally cached biometric templates on attendance devices?
- [ ] **Retention policy:** How long do offline templates persist on device? Are they purged immediately after successful sync?
- [ ] **Lawful basis:** Documented consent or legal basis for processing minors' biometric data.
- [ ] **Kenya DPA compliance:** Assessment against ODPC guidance for sensitive personal data (biometrics) of children.
- [ ] **Access control:** Who can export, view, or delete biometric templates locally and on server?
- [ ] **Breach procedure:** Incident response if device with cached templates is lost or stolen.
- [ ] **Parent/guardian notice:** Whether and how guardians are informed of biometric attendance collection.
- [ ] **Alternative:** Non-biometric attendance path remains available (no coercion).

## Approved scope (after sign-off only)

When approved, implementation may include:

- Local encrypted template storage on device
- Offline liveness check before match
- `pending_sync: true` queue with audit trail
- Conflict detection on sync (no silent overwrite)
- Server-side audit log entries for offline capture and sync events

## Explicitly out of scope until approved

- Storing raw biometric images offline without encryption review
- Syncing templates across institutions
- Using offline biometric data for purposes other than attendance verification

## Sign-off record

| Role | Name | Date | Signature / ticket |
|------|------|------|-------------------|
| Data Controller | | | |
| DPO / Legal | | | |
| System Developer | | | |

**Until the sign-off table is completed, Phase 14 remains BLOCKED.**
