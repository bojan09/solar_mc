# V3 Master Prompt (condensed record)

Source: the user's V3 prompt (sections 1–8), supplied in the session. Every requirement is kept, shortened.

**Objective:** turn the V2/V2.5 platform into a complete employee onboarding, knowledge, documentation and training platform, integrated into the same application (same authentication, employees, roles, settings). Preserve V2 and V2.5; reuse before adding; real functionality only (no mock buttons); loading, empty, success and error states; migrations; test each phase; compact professional interface.

## Roles (exactly three)
- **Owner:** everything, plus all documentation, help, training, assignments, announcements and release notes.
- **Technician:** view permitted plant and equipment; view assigned work orders; create work orders; update maintenance progress and status; submit maintenance and inspection updates; comment; upload maintenance photos and attachments as part of permitted updates. Cannot: delete anything; manage employees, permissions, settings; register or modify equipment; change plant structure or topology; manage documentation or training; publish announcements; use Owner administration; modify unrelated records. Updates and comments keep history and audit.
- **Viewer:** strictly read-only (plants, equipment, topology, maintenance records, work orders and comments, dashboards, reports, documentation, permitted help and learning).
- Enforcement at three levels (interface, backend, storage); test every role against every relevant operation, including direct requests. Onboarding and training must reflect the exact permissions.

## Phases
V3.1 landing page (real screenshots, workflows, login entry, language). V3.2 role-based onboarding with progress. V3.3 interactive tours (highlight, next/previous, skip, restart, completion, permission-aware, kept in sync with the interface). V3.4 employee manuals (searchable, categories, mk and en, step-by-step, related articles, PDF). V3.5 Owner manual (Owner only). V3.6 documentation management and versioning (drafts, publish, unpublish, revisions, tags, images, "may need updating" mechanism). V3.7 searchable Help Center (categories, FAQ, guides, troubleshooting). V3.8 contextual in-app help linked to documentation. V3.9 Training Academy (role learning paths, modules, lessons, duration, prerequisites, completion). V3.10 practical exercises in isolated training data. V3.11 assessments and certificates (internal completion only). V3.12 learning dashboards (learning visibility only, no performance scoring; filters; export). V3.13 support, feedback and release notes (lightweight, internal). V3.14 final validation (functional, permissions, integrity, language, quality).

## Design
V2 identity, compact, restrained animation, light and dark, Macedonian first. No separate-website feel. No oversized cards, heavy gradients, glass effects, decorative illustrations.

## Data
Extend the existing store and conventions; conceptual structures: documentation categories, articles, revisions, translations, help articles, onboarding and tour progress, learning paths, modules, lessons, assignments, lesson progress, exercises and attempts, assessments, questions and attempts, certificates, support requests and responses, announcements, release notes. Reuse employees and roles. Keep training data isolated from production.

## Workflow
Per phase: inspect, implement, connect, test functionality, permissions, database, both languages, fix, completion report. No claim of completion, commit, push or deployment unless actually done and verified.

## Decisions confirmed in session (2026-12-05)
1. V3.0 permission alignment first: the technician loses `editRecords`, `managePlans`, `uploadDocs` (migration v22).
2. Browser-only model stays; permissions are enforced and tested at the `dispatch` layer; the limit is stated in the report.
3. I write the Macedonian and English content; a native speaker should review the Macedonian.
4. Training sandbox = a separate in-memory store from the demo seed, never persisted to the real store.
5. Tours are data; a test walks every tour for every role.
6. Content is data the Owner edits; an article lists the features it covers and is flagged when a feature's version moves.
7. Screenshots are generated from the real app and stored as JPEG; search is local; dashboards measure learning only.
