# THE-IMIS — Phase 2 Security Hardening
## Cursor Directive (Gated, Sequenced from ZAP Baseline Report)

**Context for Cursor:** A passive OWASP ZAP scan (2.17.0, 21 Jul 2026) of `https://www.theimis.com` found 9 findings — 0 High, 3 Medium, 4 Low, 2 Informational — across 28 unauthenticated GET endpoints on the public site. No authenticated flows, APIs, or role-based logic were scanned. This directive is split into tiers so that "fix known issues" and "hunt for new ones" don't get mixed into one unsupervised pass.

**Ground rules (unchanged from existing THE-IMIS practice):**
- STOP and report after each tier before starting the next.
- Any active/authenticated scanning (fuzzing, injection payloads, auth-flow abuse) runs against a **staging clone with seeded test data only** — never production. Production gets passive/header checks only until a fix is verified safe.
- `institution_id`/role scoping is derived from JWT only; any RBAC test that requires a client-supplied role or ID is itself a finding, not a valid test case.
- Every fix ships with the specific file(s) changed, before/after evidence, and a rollback note.

---

## TIER 1 — Fix the 9 Confirmed ZAP Findings (Production-Safe)

| Finding | Fix |
|---|---|
| CSP: `script-src unsafe-inline` (institution-application.html) | Move inline scripts to external files or add nonces/hashes; remove `unsafe-inline`. |
| CSP: `style-src unsafe-inline` (institution-application.html) | Same — externalize or nonce/hash inline styles. |
| Sub Resource Integrity Attribute Missing (homepage) | Add `integrity` + `crossorigin` attributes to any externally-hosted script/style tags. |
| Server header leaks version (icon.svg) | Suppress/generalize the `Server` header at Nginx level (`server_tokens off;`). |
| Strict-Transport-Security not set (uploads/index-hero.jpg) | Add HSTS header at Nginx for all responses, not just HTML routes. |
| HSTS multiple/non-compliant header entries (icon.svg) | Ensure HSTS is set exactly once per response (check for duplicate config blocks in Nginx/static asset serving). |
| X-Content-Type-Options missing (uploads/index-hero.jpg) | Add `X-Content-Type-Options: nosniff` globally, including static/uploads path. |
| Suspicious comment in `main.js?v=574-otp-email-restore` | Review and strip the comment — the version string itself references OTP/email-restore internals; confirm no logic, tokens, or endpoint names are exposed in comments shipped to the client. |
| Cache-Control on `site.webmanifest` | Set an explicit, appropriate Cache-Control directive rather than relying on defaults. |

Apply all 9 as one reviewable commit, then re-run the passive ZAP scan to confirm 0 findings before Tier 2.

---

## TIER 2–8

See full tier descriptions in repository `security/README.md`. Active scanning (Tiers 3–6) requires staging only.
