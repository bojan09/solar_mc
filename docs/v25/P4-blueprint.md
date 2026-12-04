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
