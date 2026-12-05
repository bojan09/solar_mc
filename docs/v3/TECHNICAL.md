# V3.0 technical notes

## Architecture in one paragraph
Same app, same write path. Everything new is data in the existing store (IndexedDB version 17) and actions through `dispatch`. Content (documentation, learning paths, assessments, release notes) ships as code in `js/content/` and is imported into the store as ordinary records, so the Owner edits it in the app; a content version in the data refreshes the starter records without touching what the Owner changed.

## Collections (added in V3)
| Area | Collections |
|---|---|
| Onboarding and tours | `onboarding`, `tourProgress` |
| Documentation | `kbCategories`, `kbArticles`, `kbRevisions`, `kbImages`, `kbFeedback` |
| Learning | `lrnPaths`, `lrnModules`, `lrnLessons`, `lrnProgress`, `lrnAssignments`, `lrnAttempts`, `lrnAssessments`, `lrnQuizAttempts`, `lrnCertificates` |
| Support and news | `supportRequests`, `announcements`, `announcementReads` |
All are included in backups and restores (`BACKUP_COLLECTIONS` follows `COLLECTIONS`) and covered by the integrity checker.

## Migrations (22 → 28)
| Version | Change |
|---|---|
| 22 | Technician loses `editRecords`, `managePlans`, `uploadDocs` |
| 23 | Documentation categories; `manageKnowledge` added to the Owner, stripped from any other role |
| 24 | Starter manuals imported |
| 25–27 | Learning structure; practice modules; assessments and final-assessment modules (each adds only missing records) |
| 28 | Release notes |
Content changes after that go through `CONTENT_VERSION` (`js/seed/content.js`), run at start.

## Permissions
- `manageKnowledge`: Owner only, **not delegable** (like `restoreBackup`). Guards every `kb.*` write except reader feedback, learning assignments, lesson settings, certificate revocation and publishing announcements.
- Self-service actions use capability `view` and derive the record id from the actor (`onboarding.*`, `tour.progress`, `academy.complete`, `academy.exerciseResult`, `academy.quizSubmit`, `academy.certificateIssue`, `support.*`, `kb.feedback`, `news.read`).
- Learning dashboard: `viewEmployees`; its export: `exportData`, through `export.record` (numbered, logged).
- Read rules (`canRead`): published and audience includes the role; the Owner always. Drafts, unpublished and Owner-only articles never reach other roles. A test classifies every V3 action and fails when a new one is not in the matrix.

## Documentation model
Article (metadata, status, `draftRev`, `publishedRev`) plus immutable revisions (`kbr_<article>_<n>`) with Macedonian and English title, summary and body. Own Markdown subset: the whole input is escaped first; only `#/…` and `https://…` links; images only from the article's own PNG/JPEG/WebP uploads. Publishing needs Macedonian. `FEATURE_VERSIONS` in code is bumped when a feature changes; articles remember the versions they were reviewed against.

## Training sandbox
`createSandbox` builds a separate in-memory repo from the seed generator with its own dispatcher and bus and **no persistence adapter**. While active, `app.repo`, `app.dispatcher` and `app.clock` are getters over the sandbox; reset-data is refused, PM and notification jobs ignore sandbox events. The result goes to the live store through the live dispatcher (`academy.exerciseResult`). Leaving, signing out or reloading drops the sandbox.

## Assessments and certificates
Graded in dispatch from the stored answer key. A certificate is issued only for a fully completed path, numbered `CRT-000001…`, snapshots name and path, and can be revoked with a reason.

## Known limits
- **No backend.** Permissions are enforced at `dispatch` in the browser and tested there. A person with developer tools can read the local store (including the assessment answer key) or write to it directly.
- Exercise results are the person's own recorded attempt; certificates are internal training records, not qualifications.
- Local search has no stemming; Macedonian word forms need a shared stem.
- The Macedonian text was written by the assistant; a native speaker should review it.
- Screenshots on the landing page are generated (`node tools/screenshots.mjs`) and must be regenerated after interface changes.
