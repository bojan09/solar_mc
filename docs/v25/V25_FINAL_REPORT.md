# V2.5 Final Report

**Date:** 2026-12-05 · **Scope:** `docs/v25/PROMPT_V25.md` (phases P1–P7) · **Status:** functionally complete as a browser-only prototype. **Not production-ready** (no backend).

## 1. What was done, and why
| Phase | Delivered | Why this way |
|---|---|---|
| P1 Audit | Mapping of the prompt to the code; decisions list (`P1-audit.md`) | Much of the prompt already existed (QR, imports, document library, hierarchy). Building only the gaps kept V2 intact. |
| P2a Roles | Owner / Technician / Viewer; migration v17 | Requested by the user. Users on retired roles moved to the nearest role without losing history; access lists only ever shrink. |
| P2 Stations | List, profile, registration, association, QR landing | A station is a flagged device position, not a new collection, so maintenance, documents, warranty, QR and history work for it at once and no migration risk was added. |
| P3 Diagrams | Viewer, markers, maintenance info, reverse lookup | Diagrams stay documents (versions, roles, links already worked). Markers belong to a version; a new version starts with copies marked for checking. PDFs list references because the browser draws the page and exposes no coordinates. |
| P4 Import / export / reports | Operations log, xlsx writer, 13 datasets, PDF writer with Cyrillic font, 7 reports, 3 import kinds | No dependencies: own writers, checked against LibreOffice and poppler. Every file export passes one gate that checks the permission and writes the log entry before the file is handed over. |
| P5 Backup / restore / histories | Verified, optionally encrypted backups; Owner-only restore; two histories | "Verified" means re-read from the file's own bytes, migrated and integrity-checked in a scratch store. Restore needs PIN, typed confirmation and a restorable safety backup; logs and numbering survive it. |
| P6 Permissions and field | Enforcement tests; scheduler actions restricted; phone workflow tests | Evidence that access is enforced at the data-operation level; two real gaps found and fixed. No offline mode was built because none existed (nothing to preserve; a new write path would risk losing records). |
| P7 Regression | Full suite, scale test, docs, version | One last cross-module check plus the documentation deliverables. |

## 2. Acceptance tests (§17) and evidence
| Area | Required | Evidence |
|---|---|---|
| Equipment | Register a station; QR opens it; several inverters; inverter profiles; MPPTs, strings, panels; 150–200 panels per inverter; relationships survive updates | `p2-stations` (unit, browser), `p7-scale` (11,400 panels), V2 structure and import suites, QR landing tests |
| Diagrams | Upload, associate with site and station, open, navigate to equipment, maintenance info, versions | `p3-diagrams` (unit, browser), `v214-documents`, `v218-workflows` (links) |
| Import / export | Excel and CSV import; duplicates; relationship validation; preview; export all, by site, block, category; relationships; PDF registers and reports; accuracy | `v26-import`, `p4-import-kinds`, `p4-exports` (every dataset compared with the records), `p4-xlsx`, `p4-reports`, browser `p4-*` |
| Audit | Entries for import, export, backup; counts; details; no edits | `p4-operations` (hash chain, no edit action), `p5-backups`, browser `p5-backup` history tests |
| Backup / restore | Complete backup; integrity; restore in a safe environment; relationships, history and attachments recoverable | `p5-backup` (scratch-store restore, damage detection, older version migrated), `p5-backups` (full restore, rollback source), browser restore flow |
| Permissions | Owner full; technician assigned; viewer read-only; no export by default; no bypass | `p6-permissions` (direct calls, empty-payload sweep, grants and overrides), `permissions`, browser `p6-field` |
| Regression | Equipment, maintenance, work orders, inspections, inventory, procurement, suppliers, QR, dashboards, notifications, reports, users, navigation | All V2 unit and browser suites; the role × route sweep covers every route for three roles in two languages and two viewports |

## 3. Test results
- Unit tests: 295 passing at the P6 run (`npm test`).
- Browser tests: 132 of 132 passing in the full run after P6; the scale test (1), the smoke and integration suites (16) were re-run after the version change and pass. Run with `npm run test:e2e` (about 20 minutes).

## 4. Deliverables (§18)
Source code; migrations 17–21 (`docs/v25/TECHNICAL.md`); stations and station QR; diagram references; improved import; Data Export; backup and restore; Import & Export History and Backup History; updated permissions; English and Macedonian text for every new screen, report and message; phone-width layouts tested; `CHANGELOG.md`; version 2.5.0 (footer, `package.json`, README).

## 5. Known issues and limits
1. **No backend.** Data, sign-in, permission checks, logs and backups live in the browser. A person with developer tools can bypass the interface; the hash chains make tampering detectable, not impossible. Retained files and stored backup copies disappear with browser data.
2. **"Mass" and "Static"** (§15) were left unresolved as instructed; nothing was built for them.
3. PDF diagrams show a reference list, not positioned markers.
4. No offline mode or synchronisation (none existed).
5. Backups are manual; no schedule.
6. Each PDF embeds both fonts whole (about 430 KB).
7. Migration v17 (role consolidation) cannot be reversed; take a backup before upgrading real data.
8. Demo data is synthetic. Reliability and cost figures stay illustrative.

## 6. Needs attention in V3
Backend with server-side authentication and authorisation, file storage with access control, scheduled and off-site backups, offline operation with conflict handling, PDF page rendering for positioned markers on PDF diagrams, runtime/production data for availability, and meaning of "Mass" and "Static" once confirmed.

## 7. What was preserved
All V2 modules, routes and data. The only deliberate behaviour changes: roles (three), exports now need a permission, document access lists can be owner-only, and scheduler actions run only as the system.
