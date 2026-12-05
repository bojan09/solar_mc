# Changelog

## V2.5 — 2026-12-05
### Added
- Transformer stations: list, profile (overview, associated equipment, maintenance, documentation, history, QR), registration, inverter association, station QR landing.
- Electrical diagram viewer (images, DXF; PDF reference list) with equipment markers, maintenance information and reverse lookup from stations and units.
- Data export page: 13 datasets as Excel or CSV with plant, block, type, status and date filters and relationship columns.
- PDF reports with Macedonian and English text: equipment register, equipment profile, station profile, work order, inspection, maintenance, inventory.
- Import kinds: transformer stations, technical updates, inverter-to-station links.
- Backup and restore: verified backups, optional AES-256 passphrase, retention, Owner-only restore with PIN and a safety backup.
- Import & Export History and Backup History: append-only, hash-chained, with detail pages, retained-file download and error reports.
- Capabilities `exportData`, `exportReports`, `viewOpsHistory`, `createBackup`, `restoreBackup`.
### Changed
- Roles reduced to Owner, Technician and Viewer (migration v17). Technicians gained plan management and document upload; owner-only actions are unchanged.
- Costs overview redesigned as small-multiple charts; shared bar chart with axes for reliability and plant history.
- All file exports (including costs and stock CSV) need an export permission and are logged.
- Document access: an owner-only list is now representable; contracts default to owner-only.
- `pm.evaluate` and `notif.sweep` can be run only by the system.
### Fixed
- Content security policy now allows `blob:` objects so diagram PDFs display on the hosted site.
- Card headers and history rows no longer widen the page on phones.
### Migrations
17 (roles), 18 (station type), 19 (diagram markers), 20 (export capabilities), 21 (backup capabilities). Forward only: take a backup before upgrading real data.
### Known limits
No backend (see `docs/v25/TECHNICAL.md`); no offline mode; backups are manual; PDF diagrams cannot carry positioned markers.

## V2.0 — 2026-12-04
Phases V2.1–V2.18 (see `docs/v2/V2_FINAL_REPORT.md`).
