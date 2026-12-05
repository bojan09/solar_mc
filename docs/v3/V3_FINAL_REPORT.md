# V3.0 final report

## What was built (phases)
| Phase | Result |
|---|---|
| V3.0 | Permission alignment: Technician narrowed to maintenance work (migration v22) |
| V3.1 | Landing page in front of sign-in, real generated previews, Macedonian default |
| V3.2 | Role-based onboarding, saved progress, banner, Owner team view |
| V3.3 | 6 guided tours (spotlight, keyboard, saved completion), Help menu |
| V3.6 | Documentation model: drafts, immutable revisions, restore, images, tags, stale-feature flags (Owner only) |
| V3.4 / V3.5 | 31 bilingual articles: employee, Viewer and Owner-only manuals, FAQ, troubleshooting; reader, local search, PDF |
| V3.7 | Help Center: quick-answer accordions, highlighted search |
| V3.8 | Contextual help on every screen, data-driven, coverage guard test |
| V3.9 | Training Academy: 3 role paths, modules with locking, assignments, saved progress |
| V3.10 | Hands-on exercises in an isolated in-memory training sandbox (7 exercises) |
| V3.11 | Graded assessments, PDF certificates, revocation |
| V3.12 | Learning dashboard, filters, gated CSV/Excel export, no scoring |
| V3.13 | Support requests, article feedback, release notes and announcements, starter-content refresh |
| V3.14 | Final validation: permission matrix, integrity checks, backup round trip, language parity, crawl of every screen for every role in both languages and on a phone |

## Why the main decisions
- **Permissions first (V3.0):** the V3 text and V2.5 contradicted on the Technician; aligning once avoided teaching steps the role cannot do. Onboarding, articles, lessons and tours are tested against the role's real capabilities.
- **Content as data:** the Owner edits manuals, so they live in the store; starter content refreshes by content version without overwriting edits.
- **One source of text:** lessons point at articles and tours instead of duplicating them.
- **Whole-app sandbox:** practice on real screens against a separate in-memory copy with no persistence adapter; exercises check outcomes, not clicks.
- **Grade in dispatch:** assessments are graded from the stored key, not a client-sent score.
- **No scoring:** the learning dashboard holds status, progress and dates only; a test fails if a score or rank column appears.
- **Owner-only, not delegable** `manageKnowledge`, same pattern as restore.

## Evidence
Unit tests: 365 passing at the last run. New E2E files for every phase plus a crawl of all routes for Owner, Technician and Viewer. The crawl found a real older bug (catalogue showed "Accuracy class: NaN"), fixed. Writing the articles found another (technician manual omitted the mandatory permit to work), fixed. Full E2E run: 165 passed, 2 stale expectations (landing counts, field menu entries) fixed and re-run green.

## Limits you should know
- No backend: permissions are enforced in the browser at the write path and tested there; developer tools can read or change the local store (including the assessment answer key).
- Exercise results are self-recorded; certificates are internal records, not qualifications.
- Local search has no stemming.
- **Macedonian text was written by me and needs review by a native speaker.**
- Landing screenshots must be regenerated after UI changes (`node tools/screenshots.mjs`).

## Your actions
1. Review the Macedonian text (articles, lessons, quiz questions, UI strings).
2. Delete the remote branch `ccr-ea0799a0-7whc3n` manually (work is on `main`).
3. Take a backup before upgrading any real data (migrations are forward only).
