# V3 audit of V2 / V2.5 (2026-12-05)

## Reusable
Authentication and sessions (PIN, lockout), employees and departments, three roles with a capability matrix and per-person overrides, the `dispatch` write path (capability, validation, audit, notifications), the audit log and append-only operations log, the document library (kinds, versions, roles), the PDF, xlsx, csv and zip writers, notifications, global search, i18n (Macedonian default), the phone-width layout work, the role × route sweep and permission enforcement tests.

## Gaps
No help or documentation system, onboarding, tours, learning, exercises, assessments, certificates, support or release notes. No landing page (signed-out users see the sign-in form). No sandboxed data environment. No image support in the PDF writer. The app and dispatcher are bound to one store, so a sandbox needs a swappable store.

## Conflicts with V3
1. **Technician:** V3 forbids equipment changes, topology changes, documentation management. The V2.5 technician holds `editRecords` (topology, equipment status, station links, QR generation), `managePlans` and `uploadDocs`. Resolved by V3.0 (migration v22).
2. **Backend:** V3 asks for backend enforcement and direct backend tests. There is no backend; enforcement stays in `dispatch` and tests call it directly. The limit is stated, as in V2.5.

## Risks
Content volume in two languages; sandbox isolation (must never write to the real store); tours breaking when screens change; articles going stale; screenshots going stale.
