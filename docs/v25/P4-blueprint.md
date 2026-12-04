# Implementation Plan — V2.5 P4 Import, Export and Reports

**Status:** Approved for execution 2026-12-04 (decisions from the phase plan).

## What we are building
Operations log foundation, Excel export of every register with filters and relationships, PDF reports with Cyrillic text, a Data Export page, gating and logging of every file export, and import extensions (stations, bulk updates, relationship links).

## Language
- **Operation:** one import, export, backup or restore. Stored as an append-only, hash-chained record (`operations`); generated files live in `opFiles` under a retention policy (newest 25 files, 50 MB total, 25 MB each); history is never purged, only files, and the UI says when a file is gone.
- **Dataset:** a named table an export produces (equipment, stations, inverters, MPPTs, strings, panels, spare parts, inventory, maintenance, work orders, inspections), with relationship columns (plant, block, station, inverter, MPPT, string).

## Decisions
1. Capabilities `exportData` (Excel and CSV), `exportReports` (PDF), `viewOpsHistory`; Owner only by default, grantable per role or person. Migration v20.
2. Action `export.record` authorises, files and logs an export; the browser hands the file over only if it succeeds. All existing CSV downloads (costs, stock, consumption) move onto it. Import error reports stay under `importData` and are logged with the import.
3. Own minimal `.xlsx` writer on the existing zip writer (no dependency); tested by reading files back with the existing reader.
4. Own minimal text PDF writer with embedded Liberation Sans (SIL OFL, covers Macedonian Cyrillic), flate-compressed; reports share one layout (company header, title, date, filters, table, page numbers).
5. Page `#/export` (Administration, `exportData` or `exportReports`): dataset picker with filters (plant, block, equipment type, status, installation date, maintenance date), Excel download, PDF reports. The backup section joins it in P5.
6. Import kinds added to the existing wizard: `stations` (register stations), `updates` (bulk technical updates by asset ID or serial), `links` (inverter-to-station associations). Same flow as today: mapping, preview, duplicates, validation, all-or-nothing apply, error report.
7. Out of scope: backup and history screens (P5), scheduled exports, charts in PDFs.

## Risks
- Large registers (tens of thousands of panels): rows are generated lazily per dataset and capped by Excel's row limit; the page warns before a large export.
- Font size: about 400 KB per PDF unless subsetted; fonts load only when a PDF is generated.
- Browser-only: exports and the log live in the browser; an Owner with devtools can bypass the UI. Stated in the final report.

## Steps
1. Operations foundation (this step): collections, capabilities, record action, chain, migration, tests.
2. xlsx writer.
3. Datasets and filters (pure domain), export page, gating of existing CSVs.
4. PDF writer, reports.
5. Import kinds.
6. Tests, full browser run, completion report.

## Success criteria
- Every export writes a verifiable operation; a user without the permission cannot obtain a file.
- Exported equipment, relationships and counts match the records.
- PDFs contain selectable Macedonian text.
- Imports reject invalid relationships and leave data untouched on failure.

## Completion report (2026-12-04)

**Implemented**
- **Operations log foundation:** collections `operations` and `opFiles`; each record holds operation ID, type, user, role, time, original and generated file names, format, scope (plants, blocks, categories, datasets, filters), counts (processed, created, updated, skipped, failed), status, row errors, and the hash of the previous record. There is no action that edits or deletes a record; `verifyChain` detects edited or removed records. Generated files are retained (newest 25, 50 MB total, 25 MB each); history is never purged, and a purged file shows as expired.
- **Capabilities** `exportData` (Excel, CSV), `exportReports` (PDF), `viewOpsHistory`: Owner only by default, grantable per person or role (migration v20). Route and menu capabilities accept any-of lists.
- **Excel export:** own compressed `.xlsx` writer (typed columns, real dates, frozen header, filters, several sheets; checked by reading back and by opening it in LibreOffice). 13 datasets: all equipment, stations, inverters, MPPTs, strings, panels, plant hierarchy, electrical connections, spare parts, inventory by warehouse, preventive maintenance plan, work orders, inspections. Relationship columns (plant, block, station, inverter, MPPT, string) are in every table where they apply. Filters: plant, block, equipment type, status, installation dates, maintenance dates, combined. An "Export info" sheet records company, date, user, scope and counts.
- **Data export page** `#/export` (Administration): dataset choice with live row counts, filters that grey out when no selected dataset uses them, Excel or single-dataset CSV, PDF reports.
- **Gating and logging:** a file is handed to the user only after `export.record` succeeds; the existing costs and stock CSV downloads now go through it and their buttons need `exportData`.
- **PDF:** own text PDF writer (embedded Liberation Sans, SIL OFL, with Macedonian Cyrillic; selectable and searchable text; tables with repeated headers; page header, footer, page numbers). Seven reports: equipment register, equipment profile, transformer station profile, work order, inspection, maintenance report, inventory report. Profile reports have a PDF button on the unit, station, work order and inspection pages; the register, maintenance and inventory reports are on the export page. Panels are left out of the printed register unless the equipment type filter asks for them.
- **Import:** new kinds in the existing wizard: **stations** (plant, block, name, code, model, serial, installation date), **technical updates** (asset ID or serial, a unit-level field and value, commissioning and warranty dates, cost) and **inverter-to-station links**. Same flow as before: mapping, preview, duplicates, row-level validation of relationships, all-or-nothing apply, error report. Every import, including the earlier three kinds, writes an operations record; a file that still has errors is logged once as failed (with its row errors) when its error report is downloaded.
- **CSP:** the production policy now allows blob objects (`object-src blob:`), without which the diagram PDF viewer from P3 would have been blocked on the hosted site.

**Tested**
- Unit tests: 278. New: operations (permissions, scope and counts, hash chain, tamper detection, no edit or delete action, retention, migration), xlsx round trips, datasets and filters against the records, reports and translation keys in both languages, import kinds.
- Browser: export page (filtered download compared with the records, several sheets, CSV, permission denial and grant, costs CSV), PDF reports from every profile page and from the export page, wizard imports for the three kinds, failed-import logging. Earlier suites for documents, QR, stations, diagrams and integration re-ran green after each step; the full suite (120 browser tests) passed after the last step.

**Known limits**
- Everything runs in the browser: the Owner (or anyone with developer tools) can bypass the interface; the hash chain makes edits detectable, not impossible.
- Retained export files live in the browser store (IndexedDB) and disappear with it; the history screen and file download arrive in P5.
- PDF files embed whole fonts (about 430 KB per report).
- Updates by import change one field per row; status changes and serial corrections stay in the normal screens.
